import Foundation
import Observation
import SwiftUI
import UIKit
import UserNotifications
import WidgetKit

/// App-wide state the UI observes. The real data lives in the engine; `rev` ticks after every change
/// so screens reload their view models (asynchronously, off the main thread).
@MainActor
@Observable
final class AppStore {
    var rev = 0
    var lang = "en"
    var theme = "dark"
    var media = "real"
    var hasProfile = false
    var workoutActive = false
    var version = "0"
    /// Rest started from the lock screen (so the workout screen can show it when you come back).
    var remoteRest: (end: Date, label: String)?
    /// Arabic dictionary (English text is the key).
    @ObservationIgnored var dict: [String: String] = [:]
    @ObservationIgnored private var started = false

    var isArabic: Bool { lang == "ar" }
    var layoutDirection: LayoutDirection { isArabic ? .rightToLeft : .leftToRight }
    var colorScheme: ColorScheme? { theme == "light" ? .light : theme == "dark" ? .dark : nil }

    func start(stateOverride: String? = nil) {
        guard !started else { return }
        started = true
        let core = Core.shared
        core.onChange = { [weak self] in self?.changed() }
        core.onMessage = { msg in Native.handle(msg) }
        core.start(stateOverride: stateOverride)
        if let d = core.string("dictionary")?.data(using: .utf8), let m = try? JSONDecoder().decode([String: String].self, from: d) { dict = m }
        L10n.store = self
        refreshMeta()
        WorkoutRemote.handler = { [weak self] in await self?.completeFromLockScreen() }
        scheduleWidget()
    }

    /// Lock-screen "Done": tick the next set, start the rest timer, refresh the Live Activity.
    func completeFromLockScreen() async {
        guard let vm: WorkoutVM = await Core.shared.vm("workout"),
              let ex = vm.exercises.first(where: { !$0.allDone }), let si = ex.sets.firstIndex(where: { !$0.done }) else { return }
        await Core.shared.act("updateSet", Args.json(ex.index, si, ["done": true]))
        let label = si + 1 < ex.sets.count ? t("Next: {x} set {n}", ["x": ex.ex.name, "n": si + 2]) : t("Last set done!")
        let end = Date().addingTimeInterval(Double(ex.target.rest))
        remoteRest = (end, label)
        Native.notify(id: "forma.rest", seconds: Double(ex.target.rest), title: t("Rest over"), body: label)
        let fresh: WorkoutVM? = await Core.shared.vm("workout")
        LiveActivityBridge.update(workout: fresh, restEnd: end, label: label)
    }

    private func changed() {
        refreshMeta()
        rev &+= 1
        scheduleWidget()
    }

    // MARK: home-screen widget
    @ObservationIgnored private var widgetTask: Task<Void, Never>?
    func scheduleWidget() {
        widgetTask?.cancel()
        widgetTask = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(800))
            guard !Task.isCancelled, let self, self.hasProfile, let vm: TodayVM = await Core.shared.vm("today") else { return }
            let training = vm.session != nil && (vm.mode == "train" || vm.mode == "active" || vm.mode == "done")
            let snap = TodaySnapshot(
                title: vm.mode == "active" ? (vm.activeTitle ?? vm.session?.title ?? "") : training ? (vm.session?.title ?? "") : t("Rest day"),
                subtitle: training ? (vm.session?.focus ?? "") : (vm.nextText ?? t("Recover: walk, stretch, sleep 7–9 h.")),
                training: training, done: vm.mode == "done",
                exercises: Array((vm.session?.exercises ?? []).prefix(5).map(\.ex.name)),
                minutes: vm.session?.minutes ?? 0, protein: vm.protein, kcal: vm.kcal, streak: vm.streak,
                weekDone: vm.week.done, weekTotal: vm.week.total, arabic: self.isArabic,
                proteinText: t("{p} g protein", ["p": vm.protein]), minutesText: "\(vm.session?.minutes ?? 0) \(t("min"))", updated: Date())
            SharedStore.write(snap)
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    func refreshMeta() {
        guard let m: Meta = Core.shared.vmSync("meta") else { return }
        if lang != m.lang { lang = m.lang }
        if theme != m.theme { theme = m.theme }
        if media != m.media { media = m.media }
        if hasProfile != m.hasProfile { hasProfile = m.hasProfile }
        if workoutActive != m.active { workoutActive = m.active }
        version = m.version
    }

    // MARK: actions (thin wrappers; the engine does the work)
    func act(_ name: String, _ args: Any...) {
        let json = Args.list(args)
        Task { await Core.shared.act(name, json) }
    }
    @discardableResult
    func actAwait(_ name: String, _ args: Any...) async -> String? {
        await Core.shared.act(name, Args.list(args))
    }
}

/// Translation: English is the key, Egyptian Arabic from the engine's dictionary. Numbers are isolated in RTL.
enum L10n {
    @MainActor static weak var store: AppStore?
    @MainActor static func t(_ s: String, _ params: [String: Any] = [:]) -> String {
        guard let store else { return s }
        var out = store.isArabic ? (store.dict[s] ?? s) : s
        for (k, v) in params { out = out.replacingOccurrences(of: "{\(k)}", with: "\(v)") }
        return store.isArabic ? isolate(out) : out
    }
    private static let numRun = try! NSRegularExpression(pattern: #"(?:[+−-]?\d+(?:[.,:]\d+)*%?|kg|g/kg|kcal|min)(?:\s*(?:[–×→/]\s*)?(?:[+−-]?\d+(?:[.,:]\d+)*%?|kg|g/kg|kcal|min))+"#)
    static func isolate(_ s: String) -> String {
        let ns = s as NSString
        var out = ""
        var last = 0
        for m in numRun.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            out += ns.substring(with: NSRange(location: last, length: m.range.location - last))
            out += "\u{2066}" + ns.substring(with: m.range) + "\u{2069}"
            last = m.range.location + m.range.length
        }
        out += ns.substring(from: last)
        return out
    }
}

@MainActor func t(_ s: String, _ params: [String: Any] = [:]) -> String { L10n.t(s, params) }

/// Phone features the engine asks for.
@MainActor
enum Native {
    static func handle(_ m: [String: Any]) {
        switch m["type"] as? String {
        case "haptic": haptic(m["style"] as? String ?? "medium")
        case "keepAwake": UIApplication.shared.isIdleTimerDisabled = (m["on"] as? Bool) ?? false
        case "notify":
            notify(id: m["id"] as? String ?? "forma.rest", seconds: (m["seconds"] as? Double) ?? 90, title: m["title"] as? String ?? "", body: m["body"] as? String ?? "")
        case "cancelNotify":
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [m["id"] as? String ?? "forma.rest"])
        case "photoDelete": PhotoStore.delete(name: m["name"] as? String)
        case "photoDeleteAll": PhotoStore.deleteAll()
        default: break
        }
    }

    static func haptic(_ style: String) {
        switch style {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "light": UIImpactFeedbackGenerator(style: .light).impactOccurred()
        case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        default: UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
    }

    static func notify(id: String, seconds: Double, title: String, body: String) {
        if Launch.screen != nil { return } // automated screenshots: no permission prompt
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [id])
        center.requestAuthorization(options: [.alert, .sound]) { ok, _ in
            guard ok, seconds >= 1 else { return }
            let c = UNMutableNotificationContent()
            c.title = title; c.body = body; c.sound = .default
            if #available(iOS 15.0, *) { c.interruptionLevel = .timeSensitive }
            center.add(UNNotificationRequest(identifier: id, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)))
        }
    }
}

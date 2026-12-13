import SwiftUI

@main
struct FormaApp: App {
    @State private var store: AppStore
    @State private var updater = Updater.shared

    init() {
        // Load the engine before the first frame so the first screen is ready immediately.
        let s = AppStore()
        _store = State(initialValue: s)
        s.start()
        Launch.applyArguments(s)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(updater)
                .preferredColorScheme(store.colorScheme)
                .environment(\.layoutDirection, store.layoutDirection)
                .tint(Pulse.accentText)
                .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in Core.shared.flush() }
                .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
                    if Launch.screen == nil { updater.check(force: false) }
                }
        }
    }
}

/// Launch arguments used by the automated screenshot run (-FormaScreen today, -FormaLang ar, -FormaTheme light).
enum Launch {
    static var screen: String? { value(for: "-FormaScreen") }
    static func value(for key: String) -> String? {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: key), i + 1 < a.count else { return nil }
        return a[i + 1]
    }
    @MainActor static func applyArguments(_ store: AppStore) {
        if let l = value(for: "-FormaLang") { Task { await store.actAwait("setLang", l) } }
        if let th = value(for: "-FormaTheme") { Task { await store.actAwait("setTheme", th) } }
        if screen == "workout" || screen == "finish" || screen == "rest" { Task { await store.actAwait("startWorkout", "upperA"); await store.actAwait("updateSet", 0, 0, ["done": true]); await store.actAwait("updateSet", 0, 1, ["done": true]); await store.actAwait("updateSet", 1, 0, ["done": true]); await store.actAwait("updateSet", 1, 1, ["done": true]) } }
    }
}

struct RootView: View {
    @Environment(AppStore.self) private var store
    @State private var tab = Tab.today
    @State private var showWorkout = false
    @State private var showSettings = false
    @State private var summary: SummaryRoute?

    enum Tab: Hashable { case today, plan, food, progress, coach }

    var body: some View {
        ZStack {
            Pulse.bg.ignoresSafeArea()
            if store.hasProfile {
                TabView(selection: $tab) {
                    TodayScreen(openWorkout: { showWorkout = true }, openSettings: { showSettings = true }, goTab: { tab = $0 })
                        .tabItem { Label(t("Today"), systemImage: "figure.strengthtraining.traditional") }.tag(Tab.today)
                    PlanScreen()
                        .tabItem { Label(t("Plan"), systemImage: "calendar") }.tag(Tab.plan)
                    NutritionScreen()
                        .tabItem { Label(t("Food"), systemImage: "fork.knife") }.tag(Tab.food)
                    ProgressScreen()
                        .tabItem { Label(t("Progress"), systemImage: "chart.line.uptrend.xyaxis") }.tag(Tab.progress)
                    CoachScreen()
                        .tabItem { Label(t("Coach"), systemImage: "bubble.left.and.text.bubble.right.fill") }.tag(Tab.coach)
                }
                .fullScreenCover(isPresented: $showWorkout) {
                    WorkoutScreen(onClose: { showWorkout = false }, onSaved: { s in showWorkout = false; summary = s })
                        .environment(store)
                        .preferredColorScheme(store.colorScheme)
                        .environment(\.layoutDirection, store.layoutDirection)
                }
                .sheet(isPresented: $showSettings) {
                    SettingsScreen().environment(store).preferredColorScheme(store.colorScheme).environment(\.layoutDirection, store.layoutDirection)
                }
                .sheet(item: $summary) { s in
                    SummaryScreen(route: s).environment(store).preferredColorScheme(store.colorScheme).environment(\.layoutDirection, store.layoutDirection)
                        .presentationDetents([.large])
                }
            } else {
                OnboardingScreen(editing: false, onDone: {})
            }
            ToastHost()
        }
        .onAppear(perform: route)
    }

    private func route() {
        switch Launch.screen {
        case "plan": tab = .plan
        case "food": tab = .food
        case "progress", "photos", "strength", "history": tab = .progress
        case "bodymap": tab = .plan
        case "targets": tab = .food
        case "coach": tab = .coach
        case "settings": showSettings = true
        case "workout", "finish", "rest": DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { showWorkout = true }
        default: if store.workoutActive && Launch.screen == nil { showWorkout = false }
        }
    }
}

struct SummaryRoute: Identifiable, Hashable {
    let id: String
    let changes: String   // JSON from finishWorkout
    let joints: [String]
}

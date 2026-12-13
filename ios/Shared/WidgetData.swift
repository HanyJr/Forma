import Foundation

/// What the home-screen widget shows. The app writes it after every change; the widget only reads it.
struct TodaySnapshot: Codable, Hashable {
    var title: String          // "Upper A" or "Rest day"
    var subtitle: String       // focus or next session
    var training: Bool
    var done: Bool
    var exercises: [String]    // first few exercise names
    var minutes: Int
    var protein: Int
    var kcal: Int
    var streak: Int
    var weekDone: Int
    var weekTotal: Int
    var arabic: Bool
    var proteinText: String    // translated, e.g. "124 g protein"
    var minutesText: String    // translated, e.g. "70 min"
    var updated: Date

    static let placeholder = TodaySnapshot(title: "Upper A", subtitle: "Chest · back · shoulders · arms", training: true, done: false,
                                           exercises: ["Barbell Bench Press", "Barbell Bent-Over Row", "Seated Dumbbell Shoulder Press"],
                                           minutes: 70, protein: 124, kcal: 2840, streak: 3, weekDone: 2, weekTotal: 4, arabic: false,
                                           proteinText: "124 g protein", minutesText: "70 min", updated: Date())
}

enum SharedStore {
    static let group = "group.com.hanyjr.forma"
    /// App Group container; AltStore / SideStore rewrite the group id when they re-sign, so fall back gracefully.
    static var url: URL? {
        let fm = FileManager.default
        if let u = fm.containerURL(forSecurityApplicationGroupIdentifier: group) { return u.appendingPathComponent("today.json") }
        if let groups = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String], let g = groups.first,
           let u = fm.containerURL(forSecurityApplicationGroupIdentifier: g) { return u.appendingPathComponent("today.json") }
        return nil
    }
    static func write(_ s: TodaySnapshot) {
        guard let url, let d = try? JSONEncoder().encode(s) else { return }
        try? d.write(to: url, options: .atomic)
    }
    static func read() -> TodaySnapshot? {
        guard let url, let d = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(TodaySnapshot.self, from: d)
    }
}

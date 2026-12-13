import ActivityKit
import AppIntents
import Foundation

/// Shared between the app and the widget extension.
struct WorkoutActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var exercise: String
        var setText: String
        var restEnd: Date?
        var restLabel: String?
        var done: Int
        var total: Int
        var canComplete: Bool
    }
    var title: String
}

/// "Done" button on the lock screen: ticks the current set and starts the rest timer without opening the app.
struct CompleteSetIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Complete set"
    static var description = IntentDescription("Marks the current set as done and starts your rest timer.")
    init() {}
    func perform() async throws -> some IntentResult {
        await WorkoutRemote.completeCurrentSet()
        return .result()
    }
}

/// Implemented in the app target; the extension only references the intent type.
@MainActor
enum WorkoutRemote {
    static var handler: (() async -> Void)?
    static func completeCurrentSet() async { await handler?() }
}

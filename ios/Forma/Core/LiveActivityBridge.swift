import ActivityKit
import Foundation

/// Lock-screen / Dynamic Island workout: current exercise, next set and the rest countdown.
@MainActor
enum LiveActivityBridge {
    private static var current: Activity<WorkoutActivityAttributes>?

    static func update(workout vm: WorkoutVM?, restEnd: Date?, label: String?) {
        guard let vm, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let state = WorkoutActivityAttributes.ContentState.from(vm, restEnd: restEnd, restLabel: label)
        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(3 * 3600))
        if let a = current ?? Activity<WorkoutActivityAttributes>.activities.first {
            current = a
            Task { await a.update(content) }
        } else {
            do { current = try Activity.request(attributes: WorkoutActivityAttributes(title: vm.title), content: content, pushType: nil) } catch { }
        }
    }

    static func end() {
        let all = Activity<WorkoutActivityAttributes>.activities
        current = nil
        for a in all { Task { await a.end(nil, dismissalPolicy: .immediate) } }
    }
}

extension WorkoutActivityAttributes.ContentState {
    @MainActor static func from(_ vm: WorkoutVM, restEnd: Date?, restLabel: String?) -> Self {
        let cur = vm.exercises.first { !$0.allDone }
        let si = cur?.sets.firstIndex { !$0.done }
        let set = si.flatMap { cur?.sets[$0] }
        return .init(
            exercise: cur?.ex.name ?? t("Last exercise done — cool down and tap Finish."),
            setText: set.map { "\(t("Set")) \((si ?? 0) + 1)/\(cur?.sets.count ?? 0) · \($0.weight.kgText) × \($0.reps)" } ?? "",
            restEnd: restEnd.flatMap { $0 > Date() ? $0 : nil },
            restLabel: restLabel,
            done: vm.doneSets, total: vm.totalSets,
            canComplete: set != nil
        )
    }
}

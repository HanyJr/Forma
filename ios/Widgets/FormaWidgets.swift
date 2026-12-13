import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let orange = Color(red: 0.784, green: 0.945, blue: 0.208) // Forma volt #C8F135
private let ink = Color(red: 0.043, green: 0.047, blue: 0.039) // graphite #0B0C0A

@main
struct FormaWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        WorkoutLiveActivity()
    }
}

// MARK: - Live Activity (lock screen + Dynamic Island)

struct WorkoutLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WorkoutActivityAttributes.self) { ctx in
            LockScreenView(title: ctx.attributes.title, s: ctx.state)
                .activityBackgroundTint(ink.opacity(0.92))
                .activitySystemActionForegroundColor(orange)
        } dynamicIsland: { ctx in
            let s = ctx.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("\(s.done)/\(s.total)", systemImage: "dumbbell.fill").font(.caption.weight(.bold)).foregroundStyle(orange)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let end = s.restEnd, end > .now {
                        Text(timerInterval: Date.now...end, countsDown: true).font(.title3.monospacedDigit().weight(.bold)).foregroundStyle(orange).multilineTextAlignment(.trailing)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(s.exercise).font(.headline).lineLimit(1)
                        if !s.setText.isEmpty { Text(s.setText).font(.subheadline).foregroundStyle(.secondary) }
                        if s.canComplete {
                            Button(intent: CompleteSetIntent()) { Label("Set done", systemImage: "checkmark").frame(maxWidth: .infinity).foregroundStyle(ink) }
                                .tint(orange).buttonStyle(.borderedProminent)
                        }
                    }
                }
            } compactLeading: {
                Image(systemName: "dumbbell.fill").foregroundStyle(orange)
            } compactTrailing: {
                if let end = s.restEnd, end > .now {
                    Text(timerInterval: Date.now...end, countsDown: true).monospacedDigit().frame(maxWidth: 44).foregroundStyle(orange)
                } else {
                    Text("\(s.done)/\(s.total)").monospacedDigit().foregroundStyle(orange)
                }
            } minimal: {
                Image(systemName: "dumbbell.fill").foregroundStyle(orange)
            }
        }
    }
}

private struct LockScreenView: View {
    let title: String
    let s: WorkoutActivityAttributes.ContentState
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("FORMA · \(title)").font(.caption.weight(.heavy)).foregroundStyle(orange)
                Spacer()
                Text("\(s.done)/\(s.total)").font(.caption.weight(.bold).monospacedDigit()).foregroundStyle(.white.opacity(0.7))
            }
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(s.exercise).font(.headline).foregroundStyle(.white).lineLimit(2)
                    if !s.setText.isEmpty { Text(s.setText).font(.subheadline).foregroundStyle(.white.opacity(0.75)) }
                    if let l = s.restLabel, let end = s.restEnd, end > .now { Text(l).font(.caption).foregroundStyle(.white.opacity(0.6)).lineLimit(1) }
                }
                Spacer(minLength: 6)
                if let end = s.restEnd, end > .now {
                    VStack(spacing: 0) {
                        Text("REST").font(.caption2.weight(.heavy)).foregroundStyle(orange)
                        Text(timerInterval: Date.now...end, countsDown: true).font(.system(size: 34, weight: .heavy).monospacedDigit()).foregroundStyle(.white).frame(width: 96).multilineTextAlignment(.center)
                    }
                } else if s.canComplete {
                    Button(intent: CompleteSetIntent()) {
                        Image(systemName: "checkmark").font(.title2.weight(.heavy)).frame(width: 54, height: 54).background(orange, in: Circle()).foregroundStyle(ink)
                    }.buttonStyle(.plain).accessibilityLabel("Set done")
                }
            }
            ProgressView(value: Double(s.done), total: Double(max(1, s.total))).tint(orange)
        }
        .padding(16)
    }
}

// MARK: - Home-screen widget

struct TodayEntry: TimelineEntry { let date: Date; let snap: TodaySnapshot?; let preview: Bool }

struct TodayProvider: TimelineProvider {
    func placeholder(in context: Context) -> TodayEntry { TodayEntry(date: .now, snap: .placeholder, preview: true) }
    func getSnapshot(in context: Context, completion: @escaping (TodayEntry) -> Void) {
        completion(TodayEntry(date: .now, snap: SharedStore.read() ?? .placeholder, preview: context.isPreview))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<TodayEntry>) -> Void) {
        // The app refreshes the widget after every change; refresh after midnight for the new day.
        let next = Calendar.current.nextDate(after: .now, matching: DateComponents(hour: 0, minute: 5), matchingPolicy: .nextTime) ?? .now.addingTimeInterval(3600 * 6)
        completion(Timeline(entries: [TodayEntry(date: .now, snap: SharedStore.read(), preview: false)], policy: .after(next)))
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FormaToday", provider: TodayProvider()) { e in
            TodayWidgetView(e: e).containerBackground(for: .widget) { ink }
        }
        .configurationDisplayName("Today’s workout")
        .description("Your session, protein target and week at a glance.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular])
    }
}

struct TodayWidgetView: View {
    let e: TodayEntry
    @Environment(\.widgetFamily) private var family
    var body: some View {
        if let s = e.snap {
            switch family {
            case .accessoryCircular:
                Gauge(value: Double(s.weekDone), in: 0...Double(max(1, s.weekTotal))) { Image(systemName: "dumbbell.fill") } currentValueLabel: { Text("\(s.weekDone)") }
                    .gaugeStyle(.accessoryCircular)
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Text(s.title).font(.headline).widgetAccentable()
                    Text(s.training ? s.subtitle : s.proteinText).font(.caption).lineLimit(2)
                }
            case .systemMedium:
                HStack(alignment: .top, spacing: 14) {
                    small(s)
                    VStack(alignment: .leading, spacing: 5) {
                        ForEach(s.exercises.prefix(4), id: \.self) { x in
                            HStack(spacing: 6) { Circle().fill(orange).frame(width: 5, height: 5); Text(x).font(.caption).foregroundStyle(.white).lineLimit(1) }
                        }
                        if s.exercises.isEmpty { Text(s.subtitle).font(.caption).foregroundStyle(.white.opacity(0.7)) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            default:
                small(s)
            }
        } else {
            VStack(alignment: .leading, spacing: 6) {
                Text("FORMA").font(.caption.weight(.heavy)).foregroundStyle(orange)
                Text("Open Forma once to show today’s workout here.").font(.caption).foregroundStyle(.white)
            }
        }
    }

    private func small(_ s: TodaySnapshot) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("FORMA").font(.caption2.weight(.heavy)).foregroundStyle(orange)
                Spacer()
                if s.streak > 0 { Label("\(s.streak)", systemImage: "flame.fill").font(.caption2.weight(.bold)).foregroundStyle(orange) }
            }
            Spacer(minLength: 0)
            Text(s.done ? "✓ " + s.title : s.title).font(.title3.weight(.heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
            Text(s.training ? s.minutesText : s.subtitle).font(.caption).foregroundStyle(.white.opacity(0.7)).lineLimit(2)
            Spacer(minLength: 0)
            Text(s.proteinText).font(.caption.weight(.bold)).foregroundStyle(orange).lineLimit(1)
            ProgressView(value: Double(s.weekDone), total: Double(max(1, s.weekTotal))).tint(orange)
        }
        .environment(\.layoutDirection, s.arabic ? .rightToLeft : .leftToRight)
    }
}

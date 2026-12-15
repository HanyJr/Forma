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
            Aurora()
            if store.hasProfile {
                TabView(selection: $tab) {
                    TodayScreen(openWorkout: { showWorkout = true }, openSettings: { showSettings = true }, goTab: { tab = $0 })
                        .tabChrome().tag(Tab.today)
                    PlanScreen().tabChrome().tag(Tab.plan)
                    NutritionScreen().tabChrome().tag(Tab.food)
                    ProgressScreen().tabChrome().tag(Tab.progress)
                    CoachScreen().tabChrome().tag(Tab.coach)
                }
                .overlay(alignment: .bottom) { GlassTabBar(tab: $tab).padding(.horizontal, 18).padding(.bottom, 4) }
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

private extension View {
    /// Hide the system tab bar (Forma draws its own glass bar) and keep content clear of it.
    func tabChrome() -> some View { toolbar(.hidden, for: .tabBar).safeAreaPadding(.bottom, 74) }
}

/// Floating glass tab bar: the selected tab grows into a labelled pill.
struct GlassTabBar: View {
    @Binding var tab: RootView.Tab
    @Namespace private var ns
    private let items: [(RootView.Tab, String, String)] = [
        (.today, "Today", "house.fill"), (.plan, "Plan", "calendar"), (.food, "Food", "fork.knife"),
        (.progress, "Progress", "chart.line.uptrend.xyaxis"), (.coach, "Coach", "bubble.left.and.text.bubble.right.fill"),
    ]
    var body: some View {
        HStack(spacing: 4) {
            ForEach(items, id: \.0) { item in
                let on = tab == item.0
                Button {
                    guard !on else { return }
                    Native.haptic("light")
                    withAnimation(.spring(response: 0.4, dampingFraction: 0.82)) { tab = item.0 }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: item.2).font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(on ? Pulse.primaryIcon : Pulse.dim)
                            .symbolEffect(.bounce, value: on)
                        if on { Text(t(item.1)).font(.subheadline.weight(.heavy)).lineLimit(1).fixedSize().transition(.opacity.combined(with: .scale(scale: 0.8, anchor: .leading))) }
                    }
                    .foregroundStyle(on ? Pulse.primaryFg : Pulse.dim)
                    .frame(maxWidth: on ? nil : .infinity).frame(height: 48)
                    .padding(.horizontal, on ? 16 : 0)
                    .background { if on { Capsule().fill(Pulse.primaryBg).matchedGeometryEffect(id: "tab", in: ns) } }
                    .contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(t(item.1))
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(6)
        .background { GlassSurface(radius: 30, blur: true) }
        .frame(maxWidth: 440)
    }
}

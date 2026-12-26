import SwiftUI

// MARK: - After the workout

struct SummaryScreen: View {
    let route: SummaryRoute
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var vm: SummaryVM?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let vm {
                        VStack(spacing: 6) {
                            Image(systemName: "checkmark.seal.fill").font(.system(size: 54)).foregroundStyle(Pulse.accentText).symbolEffect(.bounce, value: vm.stats)
                            Text(t("Workout saved")).font(Typo.display(40)).displayCase()
                            Text(vm.stats).font(.subheadline).foregroundStyle(Pulse.dim).multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity).padding(.top, 8)
                        if !vm.prs.isEmpty {
                            Card(style: .hero) {
                                Text(t("New personal record")).font(Typo.title(22)).displayCase()
                                ForEach(vm.prs, id: \.self) { Text($0).font(.subheadline.weight(.semibold)).padding(.top, 4) }
                            }
                        }
                        if !vm.changes.isEmpty {
                            Card(style: .outlined) {
                                Text(t("Your plan adapted")).font(Typo.title(22)).displayCase()
                                Bullets(items: vm.changes).padding(.top, 8)
                            }
                        }
                        ForEach(vm.sensitive) { s in
                            Card(style: .warn) {
                                Text(s.text).font(.subheadline)
                                Button(t("Mark as sensitive")) { store.act("addLimitation", s.id); Toast.shared.show(t("Saved — gentler exercises from now on")) }.buttonStyle(.smallPrimary).padding(.top, 10)
                            }
                        }
                        SectionTitle(t("Next time"))
                        Card {
                            ForEach(vm.next, id: \.self) { n in
                                HStack {
                                    Text(n.name).font(.subheadline)
                                    Spacer()
                                    Text(n.text).font(Typo.numberSemi(17)).foregroundStyle(n.status == "increase" ? Pulse.accentText : n.status == "reduce" ? Pulse.warn : Pulse.text).environment(\.layoutDirection, .leftToRight)
                                }.padding(.vertical, 5)
                            }
                        }
                        Button(t("Done")) { dismiss() }.buttonStyle(.primary).fullWidth().padding(.top, 8)
                    } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
                }
                .padding(20)
            }
            .background { Aurora() }
        }
        .task {
            let changes = (try? JSONSerialization.jsonObject(with: Data(route.changes.utf8))) ?? []
            vm = await Core.shared.vm("summary", Args.json(route.id, changes, route.joints))
        }
    }
}

// MARK: - Exercise detail

struct ExerciseScreen: View {
    let route: ExerciseRoute
    var onSwap: ((AltEx) -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @Environment(AppStore.self) private var store
    @State private var vm: ExerciseVM?
    @State private var confirmRemove = false

    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm {
                    VStack(alignment: .leading, spacing: 14) {
                        Eyebrow(vm.eyebrow)
                        Text(vm.name).font(Typo.display(34)).displayCase()
                        ExerciseDemo(exId: vm.id, anim: vm.anim, muscles: vm.highlight, photos: vm.photos ?? [], yt: vm.video.yt, start: vm.video.start, end: vm.video.end, credit: vm.video.credit)
                        if let addTo = vm.addTo, !addTo.isEmpty { addToWorkout(vm, addTo) }
                        if let w = vm.warning {
                            Card(style: .warn) { Text(t("Heads up")).font(.headline).foregroundStyle(Pulse.warn); Text(w).font(.subheadline).padding(.top, 4) }
                        }
                        if let tip = vm.formTip {
                            HStack(alignment: .top, spacing: 10) {
                                Image(systemName: "lightbulb.fill").foregroundStyle(Pulse.accentText).padding(.top, 2)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(t("Most important form tip")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.accentText)
                                    Text(tip).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                                }
                            }
                            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Pulse.accentSoft, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        }
                        if let ms = vm.muscles, !ms.isEmpty {
                            MusclesCard(intro: vm.musclesIntro ?? "", muscles: ms)
                        } else {
                            Card {
                                HStack(alignment: .top) {
                                    VStack(alignment: .leading, spacing: 4) { Eyebrow(t("TARGET MUSCLES")); Text(vm.primary).font(.headline) }.frame(maxWidth: .infinity, alignment: .leading)
                                    VStack(alignment: .leading, spacing: 4) { Eyebrow(t("SECONDARY")); Text(vm.secondary).font(.subheadline).foregroundStyle(Pulse.dim) }.frame(maxWidth: .infinity, alignment: .leading)
                                }
                            }
                        }
                        Card {
                            Eyebrow(t("MUSCLE-BUILDING RATING"))
                            TierBadge(rating: vm.rating, showWhy: true).padding(.top, 6)
                        }
                        section(t("Starting position")) { Text(vm.setup).font(.subheadline) }
                        section(t("How to do it")) {
                            VStack(alignment: .leading, spacing: 10) {
                                ForEach(Array(vm.steps.enumerated()), id: \.offset) { i, s in
                                    HStack(alignment: .top, spacing: 10) {
                                        Text("\(i + 1)").font(Typo.number(16)).frame(width: 26, height: 26).background(Pulse.accentSoft, in: Circle()).foregroundStyle(Pulse.accentText)
                                        Text(s).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                            }
                        }
                        HStack(alignment: .top, spacing: 12) {
                            Card { Eyebrow(t("BREATHING")); Text(vm.breathing).font(.subheadline).padding(.top, 6) }
                            Card { Eyebrow(t("RANGE OF MOTION")); Text(vm.rom).font(.subheadline).padding(.top, 6) }
                        }
                        section(t("Common mistakes")) { Bullets(items: vm.mistakes) }
                        section(t("Safety")) { Bullets(items: vm.safety) }
                        Button(role: .destructive) { confirmRemove = true } label: {
                            Label(t("Remove from my plan"), systemImage: "minus.circle").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(PulseButtonStyle(kind: .ghost)).foregroundStyle(Pulse.bad)
                        .confirmationDialog(t("Remove {x} from your plan? Forma picks another exercise for the same muscles. You can bring it back in Settings.", ["x": vm.name]), isPresented: $confirmRemove, titleVisibility: .visible) {
                            Button(t("Remove"), role: .destructive) { store.act("blockExercise", vm.id); Toast.shared.show(t("{x} removed from your plan", ["x": vm.name])); dismiss() }
                        }
                        if vm.trend.count >= 2 {
                            section(t("Estimated 1-rep max")) {
                                TrendChart(points: vm.trend.enumerated().map { TrendChart.P(id: $0.offset, x: TrendChart.date($0.element.date), y: $0.element.y, series: "a") })
                            }
                        }
                        if !vm.history.isEmpty {
                            section(t("History")) {
                                ForEach(vm.history, id: \.self) { h in
                                    HStack { Text(h.date).font(.subheadline); Spacer(); Text(h.sets).font(Typo.numberSemi(16)).environment(\.layoutDirection, .leftToRight) }.padding(.vertical, 3)
                                }
                            }
                        }
                        if !vm.alts.isEmpty {
                            section(t("Alternatives")) {
                                ForEach(vm.alts) { a in
                                    HStack(spacing: 12) {
                                        AnimThumb(anim: a.anim)
                                        VStack(alignment: .leading, spacing: 3) {
                                            HStack(spacing: 6) { TierBadge(rating: a.rating); Text(a.name).font(.subheadline.weight(.semibold)) }
                                            if let d = a.diff, let l = a.diffLabel { Badge(text: l, kind: d == "easier" ? "accent" : d == "harder" ? "warn" : "plain") }
                                            Text(a.primary + (a.sensitive ? " · " + t("may bother a sensitive area") : "")).font(.footnote).foregroundStyle(Pulse.dim)
                                        }
                                        Spacer()
                                        if let onSwap { Button(t("Use")) { onSwap(a) }.buttonStyle(.smallSecondary) }
                                    }.padding(.vertical, 4)
                                }
                            }
                        }
                    }
                    .padding(16)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .background { Aurora() }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel(t("Close")) } }
        }
        .task { vm = await Core.shared.vm("exercise", Args.json(route.exId, route.type.orNull, route.slot.orNull)) }
    }

    /// Put this exercise into a day of the plan (e.g. the trainer asked for it), or take it out again.
    @ViewBuilder private func addToWorkout(_ vm: ExerciseVM, _ addTo: [IdLabel]) -> some View {
        let inPlan = vm.inPlan ?? []
        VStack(alignment: .leading, spacing: 8) {
            Menu {
                ForEach(addTo) { s in
                    if inPlan.contains(s.id) {
                        Button(role: .destructive) { store.act("removeExtra", s.id, vm.id); Toast.shared.show(t("Removed from {d}", ["d": s.label])) } label: { Label(t("Remove from {d}", ["d": s.label]), systemImage: "minus.circle") }
                    } else {
                        Button { store.act("addExtra", s.id, vm.id); Native.haptic("success"); Toast.shared.show(t("Added to {d}", ["d": s.label])) } label: { Label(s.label, systemImage: "plus.circle") }
                    }
                }
            } label: {
                Label(t("Add to a workout"), systemImage: "plus").frame(maxWidth: .infinity)
            }
            .buttonStyle(PulseButtonStyle(kind: .secondary))
            if !inPlan.isEmpty {
                Text(t("In your plan: {d}", ["d": addTo.filter { inPlan.contains($0.id) }.map(\.label).joined(separator: ", ")])).font(.footnote.weight(.semibold)).foregroundStyle(Pulse.accentText)
            }
            if vm.catalog == true {
                Text(t("From the full exercise library: instructions are in English, and the animation shows a similar movement.")).font(.caption).foregroundStyle(Pulse.dim)
            }
        }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        Card { Text(title).font(Typo.title(20)).displayCase().padding(.bottom, 8); c() }
    }
}

// MARK: - Warm-up / cool-down / posture routine

struct RoutineScreen: View {
    let route: RoutineRoute
    var onClose: () -> Void
    var onDone: () -> Void
    @Environment(AppStore.self) private var store
    @State private var vm: RoutineVM?
    @State private var i = 0
    @State private var left = 0
    @State private var running = false
    @State private var mode = "animated"
    @State private var failed = false
    @State private var muted = true
    @State private var playing = true
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm, !vm.moves.isEmpty {
                    let m = vm.moves[min(i, vm.moves.count - 1)]
                    VStack(alignment: .leading, spacing: 14) {
                        Eyebrow(vm.eyebrow)
                        Text(vm.title).font(Typo.display(32)).displayCase()
                        Seg(options: [("animated", t("Animated")), ("video", t("Video"))], value: $mode).frame(maxWidth: 220)
                        if mode == "video" && !failed {
                            YouTubePlayer(id: vm.video.yt, muted: $muted, playing: $playing, onFail: { failed = true })
                                .aspectRatio(16 / 9, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                            Text(t("Follow-along video") + " · " + vm.video.title).font(.caption).foregroundStyle(Pulse.dim)
                        } else {
                            AnimatedDemo(anim: m.anim, muscles: m.highlight).id(m.id)
                            if failed && mode == "video" { Text(t("Video unavailable — showing the animated demo instead.")).font(.caption).foregroundStyle(Pulse.warn) }
                        }
                        Card {
                            HStack(alignment: .firstTextBaseline) {
                                Text("\(i + 1)/\(vm.moves.count)").font(Typo.number(18)).foregroundStyle(Pulse.dim)
                                Text(m.name).font(.headline)
                                Spacer()
                                Text(m.dose).font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.accentText)
                            }
                            Text(m.cue).font(.subheadline).foregroundStyle(Pulse.dim).padding(.top, 6)
                            HStack(spacing: 10) {
                                Text(String(format: "%d:%02d", left / 60, left % 60)).font(Typo.number(44)).monospacedDigit().contentTransition(.numericText(countsDown: true)).environment(\.layoutDirection, .leftToRight)
                                Spacer()
                                Button { i = max(0, i - 1); reset() } label: { Image(systemName: "backward.fill").frame(width: 44, height: 44) }.buttonStyle(.secondary).disabled(i == 0).accessibilityLabel(t("Previous"))
                                Button { running.toggle(); Native.haptic("light") } label: { Image(systemName: running ? "pause.fill" : "play.fill").frame(width: 44, height: 44) }.buttonStyle(.primary).accessibilityLabel(running ? t("Pause") : t("Play"))
                                Button { next(vm) } label: { Image(systemName: "forward.fill").frame(width: 44, height: 44) }.buttonStyle(.secondary).accessibilityLabel(t("Next"))
                            }.padding(.top, 10)
                        }
                        if let why = vm.why { Text(why).font(.footnote).foregroundStyle(Pulse.dim) }
                        Card(padding: 8) {
                            ForEach(Array(vm.moves.enumerated()), id: \.offset) { k, mv in
                                Button { i = k; reset() } label: {
                                    HStack(spacing: 12) {
                                        AnimThumb(anim: mv.anim, muscles: mv.highlight, size: 44)
                                        Text(mv.name).font(.subheadline.weight(k == i ? .bold : .regular)).foregroundStyle(Pulse.text)
                                        Spacer()
                                        Text(mv.dose).font(.footnote).foregroundStyle(Pulse.dim)
                                    }.padding(6).background(k == i ? Pulse.accentSoft : .clear, in: RoundedRectangle(cornerRadius: 12))
                                }.buttonStyle(PressStyle())
                            }
                        }
                        Button(vm.doneLabel) { Native.haptic("success"); onDone() }.buttonStyle(.primary).fullWidth()
                    }
                    .padding(16)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .background { Aurora() }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { onClose() } label: { Image(systemName: "xmark") }.accessibilityLabel(t("Close")) } }
        }
        .task {
            vm = await Core.shared.vm("routine", Args.json(route.kind, route.type.orNull))
            mode = store.media == "video" ? "video" : "animated"
            reset()
        }
        .onReceive(tick) { _ in
            guard running, let vm else { return }
            if left > 1 { withAnimation { left -= 1 } } else {
                Native.haptic("success")
                if i < vm.moves.count - 1 { i += 1; reset(keepRunning: true) } else { running = false; left = 0 }
            }
        }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
    }

    private func reset(keepRunning: Bool = false) {
        if let vm, !vm.moves.isEmpty { left = vm.moves[min(i, vm.moves.count - 1)].seconds }
        if !keepRunning { running = false }
    }
    private func next(_ vm: RoutineVM) { if i < vm.moves.count - 1 { i += 1; reset() } }
}


// MARK: - Muscles worked (body drawing + plain explanation)

/// Front and back body with the exercise's main muscles in full colour and helpers lighter.
/// Tap a muscle (on the body or in the list) to read what it is, what it does and why it matters.
struct MusclesCard: View {
    let intro: String
    let muscles: [MuscleVM]
    @State private var selected: String?

    var body: some View {
        let levels = Dictionary(muscles.map { ($0.group, $0.role == "main" ? 1.0 : 0.35) }, uniquingKeysWith: { max($0, $1) })
        Card {
            Eyebrow(t("MUSCLES YOU TRAIN"))
            Text(intro).font(.subheadline).padding(.top, 6).fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .top, spacing: 18) {
                VStack(spacing: 6) {
                    BodyFigure(side: .front, levels: levels, selected: $selected)
                    Text(t("Front view")).font(.caption).foregroundStyle(Pulse.dim)
                }
                VStack(spacing: 6) {
                    BodyFigure(side: .back, levels: levels, selected: $selected)
                    Text(t("Back view")).font(.caption).foregroundStyle(Pulse.dim)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: 230)
            .environment(\.layoutDirection, .leftToRight)
            .padding(.top, 12)
            HStack(spacing: 14) {
                legend(Pulse.accent, t("Main muscle"))
                legend(Pulse.accent.opacity(0.4), t("Helper"))
            }
            .font(.caption).foregroundStyle(Pulse.dim).padding(.top, 8)
            ForEach(muscles) { m in
                let open = selected == m.group
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 10) {
                        Circle().fill(m.role == "main" ? Pulse.accent : Pulse.accent.opacity(0.4)).frame(width: 10, height: 10)
                        Text(m.label).font(.headline)
                        Badge(text: m.roleLabel, kind: m.role == "main" ? "accent" : "plain")
                        Spacer()
                        Image(systemName: "chevron.down").font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                            .rotationEffect(.degrees(open ? 180 : 0))
                    }
                    Text(m.location).font(.footnote).foregroundStyle(Pulse.dim).fixedSize(horizontal: false, vertical: true)
                    if open {
                        VStack(alignment: .leading, spacing: 6) {
                            (Text(t("What it does") + ": ").bold() + Text(m.job)).font(.subheadline)
                            (Text(t("Why it matters") + ": ").bold() + Text(m.look)).font(.subheadline)
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                }
                .padding(.vertical, 10)
                .contentShape(Rectangle())
                .onTapGesture { Native.haptic("light"); withAnimation(Pulse.snappy) { selected = open ? nil : m.group } }
                .accessibilityAddTraits(.isButton)
                if m.id != muscles.last?.id { Divider().overlay(Pulse.line) }
            }
        }
    }

    private func legend(_ c: Color, _ s: String) -> some View {
        HStack(spacing: 5) { RoundedRectangle(cornerRadius: 3).fill(c).frame(width: 12, height: 12); Text(s) }
    }
}

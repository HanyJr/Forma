import SwiftUI
import UserNotifications

struct WorkoutScreen: View {
    var onClose: () -> Void
    var onSaved: (SummaryRoute) -> Void
    @Environment(AppStore.self) private var store
    @State private var vm: WorkoutVM?
    @State private var open = 0
    @State private var rest: Rest?
    @State private var fail: SetRef?
    @State private var drop: Drop?
    @State private var pick: Int?
    @State private var swap: SwapRef?
    @State private var detail: ExerciseRoute?
    @State private var explain: GlossaryRoute?
    @State private var detailIndex: Int?
    @State private var finish = false
    @State private var routine: RoutineRoute?
    @State private var confirmDiscard = false
    @State private var confirmRestart = false

    struct Rest: Equatable { var end: Date; var total: Double; var label: String }
    struct SetRef: Identifiable, Hashable { var id: String { "\(ei)-\(si)" }; let ei: Int; let si: Int }
    struct Drop: Identifiable, Hashable { var id: String { "\(ei)-\(si)" }; let ei: Int; let si: Int; let to: Double; let repLo: Int }
    struct SwapRef: Identifiable, Hashable { var id: String { "\(ei)-\(to)" }; let ei: Int; let to: String; let name: String }

    var body: some View {
        NavigationStack { content.toolbar(.hidden, for: .navigationBar) }
    }

    private var content: some View {
        ZStack(alignment: .bottom) {
            Aurora()
            if let vm {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 12) {
                            header(vm)
                            if let rules = vm.techniqueRules, !rules.isEmpty { TechniqueRulesCard(rules: rules) }
                            routineButton(t("Warm-up"), t("5 min · light cardio + dynamic moves"), "figure.run", done: vm.warmupDone) { routine = RoutineRoute(kind: "warmup") }
                            ForEach(vm.exercises) { e in
                                ExerciseCard(e: e, open: open == e.index, actions: actions(for: e), onToggle: { withAnimation(Pulse.spring) { open = open == e.index ? -1 : e.index } })
                                    .id(e.index)
                            }
                            routineButton(t("Cool-down stretch"), t("5 min · for the muscles you trained"), "figure.cooldown", done: vm.cooldownDone, blue: true) { routine = RoutineRoute(kind: "cooldown") }
                            Button { finish = true } label: { Text(t("Finish workout")).frame(maxWidth: .infinity) }.buttonStyle(.primary).padding(.top, 12)
                            HStack(spacing: 10) {
                                Button { confirmRestart = true } label: { Label(t("Start over"), systemImage: "arrow.counterclockwise").frame(maxWidth: .infinity) }.buttonStyle(PulseButtonStyle(kind: .secondary))
                                Button(role: .destructive) { confirmDiscard = true } label: { Label(t("Discard"), systemImage: "trash").frame(maxWidth: .infinity) }.buttonStyle(PulseButtonStyle(kind: .ghost)).foregroundStyle(Pulse.bad)
                            }
                        }
                        .padding(.horizontal, 16).padding(.bottom, rest == nil ? 30 : 140)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .toolbar { ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(t("Done")) { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) } } }
                    .onChange(of: open) { _, v in withAnimation(Pulse.spring) { proxy.scrollTo(v, anchor: .top) } }
                }
            } else {
                ProgressView()
            }
            if let rest {
                RestBar(rest: rest, onDone: restOver, onAdd: { addRest(30) }, onSkip: { skipRest() })
                    .padding(.horizontal, 12).padding(.bottom, 8)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(Pulse.spring, value: rest)
        .task(id: store.rev) {
            let v: WorkoutVM? = await Core.shared.vm("workout")
            if v == nil && vm != nil { onClose() }
            vm = v
        }
        .onAppear {
            UIApplication.shared.isIdleTimerDisabled = true
            if let r = store.remoteRest, r.end > Date() { rest = Rest(end: r.end, total: r.end.timeIntervalSinceNow, label: r.label) }
            store.remoteRest = nil
            if Launch.screen == "finish" { DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { finish = true } }
            if Launch.screen == "rest" { DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { startRest(150, t("Next: {x} set {n}", ["x": "Barbell Bench Press", "n": 3])) } }
        }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .sheet(item: $fail) { f in FailSheet(e: vm?.exercises[f.ei], si: f.si) { reps in failed(f, reps) }.presentationDetents([.medium]) }
        .sheet(item: $drop) { d in dropSheet(d).presentationDetents([.height(300)]) }
        .sheet(item: Binding(get: { pick.map { SetRef(ei: $0, si: 0) } }, set: { pick = $0?.ei })) { r in
            SwapPicker(e: vm?.exercises[r.ei]) { alt in pick = nil; swap = SwapRef(ei: r.ei, to: alt.id, name: alt.name) }
                .presentationDetents([.medium, .large])
        }
        .confirmationDialog(swap.map { t("Swap to") + " " + $0.name } ?? "", isPresented: Binding(get: { swap != nil }, set: { if !$0 { swap = nil } }), titleVisibility: .visible) {
            if let s = swap {
                Button(t("Just today")) { store.act("swapInWorkout", s.ei, s.to, false); Toast.shared.show(t("Swapped for today")); detail = nil }
                Button(t("Always use this")) { store.act("swapInWorkout", s.ei, s.to, true); Toast.shared.show(t("Swapped in your plan")); detail = nil }
                if let oldEx = vm?.exercises[safe: s.ei]?.ex {
                    Button(t("Always, and never use {x} again", ["x": oldEx.name]), role: .destructive) {
                        store.act("swapInWorkout", s.ei, s.to, true); store.act("blockExercise", oldEx.id)
                        Toast.shared.show(t("{x} removed from your plan", ["x": oldEx.name])); detail = nil
                    }
                }
            }
        } message: { Text(t("Just for today, replace it in your plan, or remove the old exercise for good (for example, if your trainer said no)?")) }
        .sheet(item: $explain) { r in GlossaryScreen(focus: r.id).presentationDetents([.medium, .large]) }
        .sheet(item: $detail) { e in
            ExerciseScreen(route: e, onSwap: { alt in
                if let i = detailIndex { detail = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { swap = SwapRef(ei: i, to: alt.id, name: alt.name) } }
            })
        }
        .sheet(isPresented: $finish) {
            FinishSheet(onSave: { rating, checks, joints in save(rating: rating, checks: checks, joints: joints) })
                .presentationDetents([.large])
        }
        .fullScreenCover(item: $routine) { r in RoutineScreen(route: r, onClose: { routine = nil }, onDone: { store.act("markRoutine", r.kind); routine = nil }) }
        .confirmationDialog(t("Start this workout over? Every set you logged today will be cleared."), isPresented: $confirmRestart, titleVisibility: .visible) {
            Button(t("Start over"), role: .destructive) { Native.haptic("warning"); open = 0; store.act("restartWorkout"); Toast.shared.show(t("Workout reset")) }
        }
        .confirmationDialog(t("Discard this workout? Nothing will be saved."), isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button(t("Discard workout"), role: .destructive) { Task { await store.actAwait("discardWorkout"); onClose() } }
        }
    }

    // MARK: header

    private func header(_ vm: WorkoutVM) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Button(action: onClose) { Image(systemName: "xmark").font(.headline).frame(width: 44, height: 44).background(Pulse.card, in: Circle()) }
                    .buttonStyle(PressStyle()).foregroundStyle(Pulse.text).accessibilityLabel(t("Close workout"))
                VStack(alignment: .leading, spacing: 0) {
                    Text(vm.title).font(Typo.display(30)).displayCase()
                    HStack(spacing: 4) {
                        Text("\(min(vm.exercises.count, max(1, open + 1)))/\(vm.exercises.count) ·")
                        ElapsedClock(since: Date(timeIntervalSince1970: vm.startedAt / 1000))
                    }
                    .font(.footnote.monospacedDigit()).foregroundStyle(Pulse.dim).environment(\.layoutDirection, .leftToRight)
                }
                Spacer()
                Button(t("Finish")) { finish = true }.buttonStyle(PulseButtonStyle(kind: .secondary, small: true))
            }
            Bar(value: Double(vm.doneSets) / Double(max(1, vm.totalSets)))
            Text(vm.weekLabel).font(.footnote).foregroundStyle(Pulse.dim)
            Text(t("{d}/{n} sets · tap ✓ after each set — the rest timer starts automatically.", ["d": vm.doneSets, "n": vm.totalSets])).font(.footnote).foregroundStyle(Pulse.dim)
        }
        .padding(.top, 8)
    }

    private func routineButton(_ title: String, _ sub: String, _ icon: String, done: Bool, blue: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(.headline).frame(width: 40, height: 40)
                    .background((blue ? Pulse.blue.opacity(0.16) : Pulse.accentSoft), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .foregroundStyle(blue ? Pulse.blue : Pulse.accentText)
                VStack(alignment: .leading, spacing: 1) { Text(title).font(.headline); Text(sub).font(.footnote).foregroundStyle(Pulse.dim) }
                Spacer()
                if done { Badge(text: "✓", kind: "accent") } else { Text(t("Open")).font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.accentText) }
            }
            .padding(14).background(Pulse.card, in: RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
            .opacity(done ? 0.6 : 1)
        }
        .buttonStyle(PressStyle()).foregroundStyle(Pulse.text)
    }

    // MARK: actions

    private func actions(for e: WorkoutVM.Exercise) -> ExerciseCard.Actions {
        ExerciseCard.Actions(
            toggleSet: { si in completeSet(e, si) },
            update: { si, patch in store.act("updateSet", e.index, si, patch) },
            fail: { si in fail = SetRef(ei: e.index, si: si) },
            addSet: { store.act("addSet", e.index) },
            removeSet: { store.act("removeSet", e.index) },
            howTo: { detailIndex = e.index; detail = ExerciseRoute(id: e.ex.id) },
            swap: { pick = e.index },
            pain: { store.act("flagPain", e.index, !e.pain); if !e.pain { Toast.shared.show(t("Noted — weight will be reduced next time. Consider swapping.")) } },
            couldntLift: { w in store.act("tooHeavy", e.index, w); Toast.shared.show(t("Back to {w}. We’ll wait before trying again.", ["w": w.kgText])) },
            explain: { explain = GlossaryRoute(id: $0) }
        )
    }

    private func completeSet(_ e: WorkoutVM.Exercise, _ si: Int) {
        guard let vm else { return }
        let s = e.sets[si]
        let done = !s.done
        store.act("updateSet", e.index, si, ["done": done, "failed": done ? s.failed : false])
        if done {
            Native.haptic("light")
            let remaining = e.sets.enumerated().filter { $0.offset != si && !$0.element.done }.count
            let next = e.index + 1 < vm.exercises.count ? vm.exercises[e.index + 1] : nil
            let label = remaining > 0 ? t("Next: {x} set {n}", ["x": e.ex.name, "n": si + 2]) : next.map { t("Next: {x}", ["x": $0.ex.name]) } ?? t("Last set done!")
            startRest(Double(e.target.rest), label)
            if remaining == 0 {
                if next != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { withAnimation(Pulse.spring) { open = e.index + 1 } } }
                else { Toast.shared.show(t("Last exercise done — cool down and tap Finish.")) }
            }
        } else { skipRest() }
    }

    private func failed(_ f: SetRef, _ reps: Int) {
        guard let e = vm?.exercises[f.ei] else { return }
        fail = nil
        store.act("updateSet", f.ei, f.si, ["reps": reps, "failed": true, "done": true, "rir": 0])
        Native.haptic("warning")
        let pending = e.sets.enumerated().contains { $0.offset > f.si && !$0.element.done }
        if reps <= e.target.repLo - 2, pending, let steps = e.dropStep, !steps.isEmpty {
            let to = reps <= e.target.repLo - 4 && steps.count > 1 ? steps[1] : steps[0]
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { drop = Drop(ei: f.ei, si: f.si, to: to, repLo: e.target.repLo) }
        } else {
            startRest(Double(e.target.rest), t("Recover, then try the next set"))
        }
    }

    private func dropSheet(_ d: Drop) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(t("Lower the weight for the next sets?")).font(Typo.title(24)).displayCase()
            Text(t("You stopped well short of {lo} reps. Dropping to {w} lets you finish quality sets — that builds more muscle than grinding failed reps.", ["lo": d.repLo, "w": d.to.kgText])).font(.subheadline).foregroundStyle(Pulse.dim)
            HStack(spacing: 8) {
                Button(t("Keep weight")) { let r = vm?.exercises[d.ei].target.rest ?? 90; drop = nil; startRest(Double(r), t("Rest, then try again")) }.buttonStyle(.secondary).fullWidth()
                Button(t("Drop to {w}", ["w": d.to.kgText])) {
                    store.act("updateSet", d.ei, d.si + 1, ["weight": d.to])
                    let r = vm?.exercises[d.ei].target.rest ?? 90
                    drop = nil
                    startRest(Double(r), t("Next set at {w}", ["w": d.to.kgText]))
                }.buttonStyle(.primary).fullWidth()
            }
        }
        .padding(20)
    }

    // MARK: rest timer (system notification + lock-screen Live Activity)

    private func startRest(_ sec: Double, _ label: String) {
        let r = Rest(end: Date().addingTimeInterval(sec), total: sec, label: label)
        rest = r
        Native.notify(id: "forma.rest", seconds: sec, title: t("Rest over"), body: label)
        LiveActivityBridge.update(workout: vm, restEnd: r.end, label: label)
    }
    private func addRest(_ s: Double) {
        guard var r = rest else { return }
        r.end = r.end.addingTimeInterval(s); r.total += s
        rest = r
        Native.notify(id: "forma.rest", seconds: r.end.timeIntervalSinceNow, title: t("Rest over"), body: r.label)
        LiveActivityBridge.update(workout: vm, restEnd: r.end, label: r.label)
    }
    private func skipRest() {
        rest = nil
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["forma.rest"])
        LiveActivityBridge.update(workout: vm, restEnd: nil, label: nil)
    }
    private func restOver() {
        rest = nil
        Native.haptic("success")
        Toast.shared.show(t("Rest over — next set!"))
        LiveActivityBridge.update(workout: vm, restEnd: nil, label: nil)
    }

    private func save(rating: Int?, checks: [[String: Any]], joints: [String]) {
        guard let id = vm?.id else { return }
        finish = false
        Task {
            let changes = await store.actAwait("finishWorkout", rating.map { $0 as Any } ?? NSNull(), checks, joints) ?? "[]"
            Native.haptic("success")
            LiveActivityBridge.end()
            onSaved(SummaryRoute(id: id, changes: changes, joints: joints))
        }
    }
}

// MARK: - Exercise card

struct ExerciseCard: View {
    let e: WorkoutVM.Exercise
    let open: Bool
    let actions: Actions
    var onToggle: () -> Void = {}
    @State private var why = false
    struct Actions {
        let toggleSet: (Int) -> Void
        let update: (Int, [String: Any]) -> Void
        let fail: (Int) -> Void
        let addSet: () -> Void
        let removeSet: () -> Void
        let howTo: () -> Void
        let swap: () -> Void
        let pain: () -> Void
        let couldntLift: (Double) -> Void
        let explain: (String) -> Void
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if open {
                CompactDemo(e: e)
            }
            HStack(alignment: .top, spacing: 12) {
                if !open { AnimThumb(anim: e.ex.anim) }
                VStack(alignment: .leading, spacing: 4) {
                    Text(e.ex.name).font(open ? Typo.title(24) : .headline).foregroundStyle(Pulse.text)
                    Text(e.summary).font(.footnote).foregroundStyle(Pulse.dim)
                    FlowRow(spacing: 6) {
                        Badge(text: e.badge.text, kind: e.badge.kind)
                        if e.allDone { Badge(text: t("Done ✓"), kind: "teal") }
                    }
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 8) {
                    TierBadge(rating: e.ex.rating)
                    if !open && !e.allDone {
                        Button(action: actions.swap) {
                            Image(systemName: "arrow.left.arrow.right").font(.subheadline.weight(.bold))
                                .frame(width: 44, height: 44).background(Pulse.fill, in: Circle()).foregroundStyle(Pulse.text)
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityLabel(t("Swap") + " " + e.ex.name)
                    }
                }
            }
            .contentShape(Rectangle())
            .onTapGesture(perform: onToggle)
            .accessibilityAddTraits(.isButton)
            .accessibilityHint(open ? t("Collapse") : t("Expand"))
            if open { expanded }
        }
        .padding(14)
        .background(Pulse.card, in: RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
        .overlay { if open { RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous).strokeBorder(Pulse.accent, lineWidth: 2) } }
        .opacity(e.allDone && !open ? 0.7 : 1)
    }

    @ViewBuilder private var expanded: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let tip = e.formTip {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "lightbulb.fill").foregroundStyle(Pulse.accentText).padding(.top, 2)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(t("Form tip")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.accentText)
                        Text(tip).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(Pulse.accentSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            if let l = e.lastText { Text(l).font(.subheadline).foregroundStyle(Pulse.dim) }
            if let c = e.couldntLift { Button(c.text) { actions.couldntLift(c.backTo) }.buttonStyle(.smallSecondary) }
            if e.note != nil || e.warmupSets != nil {
                Button { withAnimation(Pulse.snappy) { why.toggle() } } label: {
                    HStack(spacing: 6) {
                        Text(t("Why this weight?")).font(.footnote.weight(.semibold))
                        Image(systemName: "chevron.down").font(.caption.weight(.bold)).rotationEffect(.degrees(why ? 180 : 0))
                    }
                    .foregroundStyle(Pulse.dim).frame(minHeight: 32)
                }
                .buttonStyle(.plain)
                if why {
                    if let n = e.note { Text(n).font(.footnote).foregroundStyle(Pulse.dim).fixedSize(horizontal: false, vertical: true) }
                    if let w = e.warmupSets { (Text(t("Warm-up sets first") + ": ").bold() + Text(w)).font(.footnote).foregroundStyle(Pulse.dim) }
                }
            }
            if let ask = e.askWeight, let first = e.sets.first {
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("What weight are you using?")).font(.headline)
                    Text(ask).font(.footnote).foregroundStyle(Pulse.dim)
                    NumStepper(value: Binding(get: { first.weight }, set: { actions.update(0, ["weight": $0]) }), step: e.weightStep, range: 0...400) { "\($0.clean) kg" }
                }
                .padding(12).background(Pulse.accentSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            HStack(spacing: 8) {
                Button(action: actions.howTo) { Label(t("How to"), systemImage: "play.circle") }.buttonStyle(.smallSecondary)
                Button(action: actions.swap) { Label(t("Swap"), systemImage: "arrow.left.arrow.right") }.buttonStyle(.smallSecondary)
                Button(action: actions.pain) { Text(e.pain ? t("Pain flagged") : t("Felt pain")) }.buttonStyle(PulseButtonStyle(kind: e.pain ? .danger : .secondary, small: true))
            }
            .labelStyle(.titleAndIcon)
            // sets
            HStack(spacing: 8) {
                Text(t("Set")).frame(width: 30)
                Text(e.weightHeader).frame(maxWidth: .infinity)
                Text(e.timed ? t("Seconds") : t("Reps")).frame(maxWidth: .infinity)
                Button { actions.explain("rir") } label: {
                    HStack(spacing: 2) { Text(t("Left")); Image(systemName: "questionmark.circle.fill") }
                }
                .frame(width: 56).accessibilityLabel(t("Reps left — what is this?"))
                Color.clear.frame(width: 48)
            }
            .font(.caption.weight(.bold)).foregroundStyle(Pulse.dim).padding(.top, 6)
            .environment(\.layoutDirection, .leftToRight)
            ForEach(Array(e.sets.enumerated()), id: \.offset) { si, s in
                SetRow(index: si, set: s, current: !s.done && e.sets.firstIndex(where: { !$0.done }) == si,
                       onToggle: { actions.toggleSet(si) }, onUpdate: { actions.update(si, $0) }, onFail: { actions.fail(si) })
            }
            if let p = e.plates {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Image(systemName: "circle.circle").foregroundStyle(Pulse.dim)
                    Text(p.label).font(.footnote).foregroundStyle(Pulse.dim)
                    Text(p.text).font(Typo.numberSemi(17)).environment(\.layoutDirection, .leftToRight)
                    if let c = p.closest { Text(c).font(.footnote).foregroundStyle(Pulse.warn) }
                }
                .padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .accessibilityElement(children: .combine)
            }
            HStack(spacing: 8) {
                Button(action: actions.addSet) { Label(t("Set"), systemImage: "plus") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Add set"))
                Button(action: actions.removeSet) { Label(t("Set"), systemImage: "minus") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Remove set"))
                Spacer()
                Button { actions.explain("rir") } label: {
                    Label(t("Left = reps you could still do"), systemImage: "questionmark.circle").font(.caption).foregroundStyle(Pulse.dim).multilineTextAlignment(.leading)
                }.buttonStyle(.plain)
            }
        }
    }
}

/// Compact demo inside the open exercise card (uses the Real/Animated default).
struct CompactDemo: View {
    let e: WorkoutVM.Exercise
    @State private var info: ExerciseVM?
    var body: some View {
        Group {
            if let info {
                ExerciseDemo(exId: info.id, anim: info.anim, muscles: info.highlight, yt: info.video.yt, start: info.video.start, end: info.video.end, compact: true)
            } else {
                AnimatedDemo(anim: e.ex.anim, muscles: [], compact: true)
            }
        }
        .task(id: e.ex.id) { info = await Core.shared.vm("exercise", Args.json(e.ex.id)) }
    }
}

struct SetRow: View {
    let index: Int
    let set: WorkoutVM.SetVM
    let current: Bool
    let onToggle: () -> Void
    let onUpdate: ([String: Any]) -> Void
    let onFail: () -> Void
    @State private var w = ""
    @State private var r = ""
    @FocusState private var focus: Field?
    enum Field { case w, r }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 8) {
                Text("\(index + 1)").font(Typo.number(18)).frame(width: 30, height: 30)
                    .background(current ? Pulse.accent : Pulse.fill, in: Circle()).foregroundStyle(current ? Pulse.accentInk : Pulse.text)
                field($w, .w, decimal: true)
                field($r, .r, decimal: false)
                Menu {
                    Section(t("How many more reps could you have done?")) {
                        Button(t("0 — couldn’t do one more")) { onUpdate(["rir": 0]) }
                        Button(t("1 more rep")) { onUpdate(["rir": 1]) }
                        Button(t("2 more reps")) { onUpdate(["rir": 2]) }
                        Button(t("3 more reps")) { onUpdate(["rir": 3]) }
                        Button(t("4+ — it was easy")) { onUpdate(["rir": 4]) }
                    }
                } label: {
                    Text(set.failed ? "✗" : set.rir.map { $0 >= 4 ? "4+" : "\($0)" } ?? t("Left")).font(.subheadline.weight(.bold)).frame(width: 56, height: 44)
                        .background(Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous)).foregroundStyle(set.rir == nil && !set.failed ? Pulse.dim : Pulse.text)
                }
                .accessibilityLabel(t("Reps in reserve"))
                Button(action: onToggle) {
                    Image(systemName: "checkmark").font(.headline.weight(.heavy)).frame(width: 48, height: 48)
                        .background(set.done ? Pulse.accent : .clear, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                        .overlay { if !set.done { RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(Pulse.card2, lineWidth: 2) } }
                        .foregroundStyle(set.done ? Pulse.accentInk : Pulse.dim2)
                        .symbolEffect(.bounce, value: set.done)
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(t("Set {n} done", ["n": index + 1])).accessibilityAddTraits(set.done ? .isSelected : [])
            }
            .environment(\.layoutDirection, .leftToRight)
            .opacity(set.done ? 0.75 : 1)
            if !set.done { Button(t("Couldn’t finish this set?"), action: onFail).font(.footnote).foregroundStyle(Pulse.accentText).padding(.leading, 38) }
            if set.failed { Text(t("Stopped at rep {r}", ["r": set.reps])).font(.footnote).foregroundStyle(Pulse.warn).padding(.leading, 38) }
        }
        .onAppear(perform: sync)
        .onChange(of: set) { _, _ in if focus == nil { sync() } }
    }

    private func field(_ text: Binding<String>, _ f: Field, decimal: Bool) -> some View {
        TextField("0", text: text)
            .keyboardType(decimal ? .decimalPad : .numberPad)
            .multilineTextAlignment(.center)
            .font(Typo.numberSemi(20))
            .focused($focus, equals: f)
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .onChange(of: focus) { old, new in if old == f && new != f { commit() } }
            .onSubmit(commit)
    }

    private func sync() { w = set.weight.clean; r = "\(set.reps)" }
    private func commit() {
        let wv = Double(w.replacingOccurrences(of: ",", with: ".")) ?? set.weight
        let rv = Int(r) ?? set.reps
        if wv != set.weight || rv != set.reps { onUpdate(["weight": wv, "reps": rv]) }
    }
}

struct ElapsedClock: View {
    let since: Date
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { tl in
            let s = max(0, Int(tl.date.timeIntervalSince(since)))
            Text(String(format: "%d:%02d", s / 60, s % 60))
        }
    }
}

/// Rest countdown. The text uses the system's own timer rendering; the drain bar is a GPU animation.
struct RestBar: View {
    let rest: WorkoutScreen.Rest
    let onDone: () -> Void
    let onAdd: () -> Void
    let onSkip: () -> Void
    @State private var drain = 1.0
    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 0) {
                Text(t("Rest")).font(.caption.weight(.heavy)).textCase(.uppercase).tracking(1)
                Text(timerInterval: Date()...rest.end, countsDown: true).font(Typo.number(46)).monospacedDigit().foregroundStyle(Pulse.accent).environment(\.layoutDirection, .leftToRight)
                Text(rest.label).font(.footnote.weight(.semibold)).opacity(0.75).lineLimit(1)
            }
            Spacer()
            Button("+30s", action: onAdd).buttonStyle(PulseButtonStyle(kind: .onHero, small: true))
            Button(t("Skip"), action: onSkip).buttonStyle(PulseButtonStyle(kind: .ink, small: true))
        }
        .foregroundStyle(Pulse.heroText)
        .padding(.vertical, 12).padding(.leading, 18).padding(.trailing, 12)
        .background {
            ZStack(alignment: .leading) {
                Pulse.hero
                Pulse.accent.opacity(0.14).scaleEffect(x: drain, y: 1, anchor: .leading)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Pulse.accent.opacity(0.35), lineWidth: 1))
        .shadow(color: .black.opacity(0.35), radius: 20, y: 10)
        .onAppear(perform: animate)
        .onChange(of: rest.end) { _, _ in animate() }
        .task(id: rest.end) {
            let wait = rest.end.timeIntervalSinceNow
            if wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
            if !Task.isCancelled { onDone() }
        }
        .accessibilityElement(children: .contain)
    }
    private func animate() {
        let left = max(0, rest.end.timeIntervalSinceNow)
        drain = left / max(1, rest.total)
        withAnimation(.linear(duration: left)) { drain = 0 }
    }
}

// MARK: - Sheets

struct FailSheet: View {
    let e: WorkoutVM.Exercise?
    let si: Int
    let onPick: (Int) -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(t("Where did you stop?")).font(Typo.title(24)).displayCase()
            Text(t("Tap the last rep you completed with good form. The app uses this to set your weight.")).font(.subheadline).foregroundStyle(Pulse.dim)
            let maxR = max(e?.target.repHi ?? 12, e?.sets[safe: si]?.reps ?? 0)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 8) {
                ForEach(0...maxR, id: \.self) { n in
                    Button { onPick(n) } label: { Text("\(n)").font(Typo.number(22)).frame(maxWidth: .infinity, minHeight: 50) }.buttonStyle(.secondary)
                }
            }
            .environment(\.layoutDirection, .leftToRight)
        }
        .padding(20)
    }
}

struct SwapPicker: View {
    let e: WorkoutVM.Exercise?
    let onPick: (AltEx) -> Void
    @State private var alts: [AltEx]?
    @State private var showAll = false
    @State private var query = ""
    var body: some View {
        NavigationStack {
            List {
                if let alts {
                    let words = query.lowercased().split(separator: " ").map(String.init)
                    let hit: (AltEx) -> Bool = { a in words.allSatisfy { w in a.name.lowercased().contains(w) || a.primary.lowercased().contains(w) } }
                    let same = alts.filter { $0.group != "other" && hit($0) }
                    let others = alts.filter { $0.group == "other" && hit($0) }
                    Section {
                        if same.isEmpty { Text(t("No alternatives with your current equipment.")).foregroundStyle(Pulse.dim) }
                        ForEach(same) { row($0) }
                    } header: { Text(t("Same main muscles · easiest first")) }
                    if !others.isEmpty {
                        Section {
                            if showAll || !query.isEmpty { ForEach(others.prefix(300)) { row($0) } }
                            else {
                                Button { withAnimation(Pulse.spring) { showAll = true } } label: {
                                    Label(t("Show all exercises ({n})", ["n": others.count]), systemImage: "list.bullet").font(.subheadline.weight(.semibold))
                                }
                            }
                        } header: { Text(t("Other exercises")) } footer: { Text(t("For an exercise your trainer picked that works other muscles.")) }
                    }
                } else { ProgressView() }
            }
            .searchable(text: $query, prompt: t("Search all exercises"))
            .navigationTitle(t("Swap for") + " " + (e?.ex.name ?? ""))
            .navigationBarTitleDisplayMode(.inline)
        }
        .task {
            guard let e else { return }
            alts = await Core.shared.vm("swapFor", Args.json(e.index))
        }
    }

    private func row(_ a: AltEx) -> some View {
        Button { onPick(a) } label: {
            HStack(spacing: 12) {
                AnimThumb(anim: a.anim)
                VStack(alignment: .leading, spacing: 3) {
                    Text(a.name).font(.headline).foregroundStyle(Pulse.text)
                    Text(a.primary + (a.sensitive ? " · " + t("may bother a sensitive area") : "")).font(.footnote).foregroundStyle(Pulse.dim)
                    HStack(spacing: 6) {
                        if let k = a.kit { Badge(text: k) }
                        if let d = a.diff, let l = a.diffLabel { Badge(text: l, kind: d == "easier" ? "accent" : d == "harder" ? "warn" : "plain") }
                        TierBadge(rating: a.rating)
                    }
                }
            }
        }
    }
}

/// After the workout: how hard, per-muscle check-ins (pump / soreness / workload) and joint pain.
struct FinishSheet: View {
    let onSave: (Int?, [[String: Any]], [String]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var vm: FinishVM?
    @State private var rating: Int?
    @State private var answers: [String: [String: Int]] = [:]
    @State private var joints: Set<String> = []
    @State private var pain = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let vm {
                        Text(t("{n} sets logged.", ["n": vm.doneSets])).font(.subheadline).foregroundStyle(Pulse.dim)
                        VStack(alignment: .leading, spacing: 8) {
                            Text(t("How hard was today overall?")).font(.headline)
                            HStack(spacing: 8) {
                                ForEach(Array(["😌", "🙂", "😤", "🥵", "💀"].enumerated()), id: \.offset) { i, em in
                                    Button { rating = i + 1; Native.haptic("light") } label: { Text(em).font(.title2).frame(maxWidth: .infinity, minHeight: 52) }
                                        .buttonStyle(PulseButtonStyle(kind: rating == i + 1 ? .primary : .secondary))
                                }
                            }
                        }
                        if !vm.muscles.isEmpty {
                            VStack(alignment: .leading, spacing: 6) {
                                Text(t("Muscle check-in")).font(Typo.title(22)).displayCase()
                                Text(vm.note).font(.footnote).foregroundStyle(Pulse.dim)
                            }
                            ForEach(vm.muscles) { m in muscleCard(m) }
                        }
                        VStack(alignment: .leading, spacing: 8) {
                            Toggle(t("Any joint pain today?"), isOn: $pain.animation(Pulse.spring)).font(.headline).tint(Pulse.accent)
                            if pain {
                                FlowRow(spacing: 8) {
                                    ForEach(vm.joints) { j in Chip(label: j.label, on: joints.contains(j.id)) { if joints.contains(j.id) { joints.remove(j.id) } else { joints.insert(j.id) } } }
                                }
                                Text(t("Lifts that load a sore joint get lighter for 10 days. Sharp or lasting pain: see a doctor or physio.")).font(.footnote).foregroundStyle(Pulse.dim)
                            }
                        }
                        .padding(16).background(Pulse.card, in: RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
                        Button {
                            let checks = vm.muscles.compactMap { m -> [String: Any]? in
                                guard let a = answers[m.group], !a.isEmpty else { return nil }
                                var d: [String: Any] = ["group": m.group]; for (k, v) in a { d[k] = v }; return d
                            }
                            onSave(rating, checks, pain ? Array(joints) : [])
                        } label: { Text(t("Save workout")).frame(maxWidth: .infinity) }
                        .buttonStyle(.primary).disabled(vm.doneSets == 0)
                    } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                }
                .padding(20)
            }
            .background { Aurora() }
            .navigationTitle(t("Finish workout?"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel(t("Keep training")) } }
        }
        .task { vm = await Core.shared.vm("finish") }
    }

    private func muscleCard(_ m: FinishVM.Muscle) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(m.label).font(.headline)
            question(m.group, "pump", t("Pump"), [t("Low"), t("Good"), t("Great")])
            if m.askSoreness { question(m.group, "sore", t("Soreness from last time"), [t("None"), t("Healed early"), t("Just in time"), t("Still sore")]) }
            question(m.group, "work", t("Workload"), [t("Easy"), t("Just right"), t("Hard"), t("Too much")])
        }
        .padding(16).background(Pulse.card, in: RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
    }

    private func question(_ g: String, _ key: String, _ title: String, _ labels: [String]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
            HStack(spacing: 6) {
                ForEach(labels.indices, id: \.self) { i in
                    let on = answers[g]?[key] == i + 1
                    Button {
                        Native.haptic("light")
                        withAnimation(Pulse.snappy) { answers[g, default: [:]][key] = i + 1 }
                    } label: {
                        Text(labels[i]).font(.footnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.75)
                            .frame(maxWidth: .infinity, minHeight: 38)
                            .background(on ? Pulse.accent : Pulse.fill, in: Capsule()).foregroundStyle(on ? Pulse.accentInk : Pulse.text)
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}


/// The technique-phase rules, folded to one line until tapped.
struct TechniqueRulesCard: View {
    let rules: [String]
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button { Native.haptic("light"); withAnimation(Pulse.spring) { open.toggle() } } label: {
                HStack(spacing: 12) {
                    Image(systemName: "checkmark.shield.fill").font(.headline).foregroundStyle(Pulse.accentText)
                        .frame(width: 40, height: 40).background(Pulse.accentSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(t("Technique first")).font(.headline).foregroundStyle(Pulse.text)
                        Text(t("{n} rules to train safely", ["n": rules.count])).font(.footnote).foregroundStyle(Pulse.dim)
                    }
                    Spacer()
                    Image(systemName: "chevron.down").font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim).rotationEffect(.degrees(open ? 180 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if open {
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(Array(rules.enumerated()), id: \.offset) { i, r in
                        HStack(alignment: .top, spacing: 10) {
                            Text("\(i + 1)").font(Typo.number(15)).frame(width: 24, height: 24).background(Pulse.accentSoft, in: Circle()).foregroundStyle(Pulse.accentText)
                            Text(r).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
        .padding(14)
        .background(Pulse.card, in: RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
    }
}

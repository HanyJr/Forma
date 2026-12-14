import SwiftUI

/// Setup (7 steps). The engine supplies the options and live recommendations; the draft profile lives here.
struct OnboardingScreen: View {
    let editing: Bool
    var startAt: String? = nil
    var onDone: () -> Void
    @Environment(AppStore.self) private var store
    @State private var vm: OnboardingVM?
    @State private var p: Profile?
    @State private var step = 0
    @State private var forward = true
    private let steps = ["you", "goal", "schedule", "gear", "health", "body", "food"]

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                if step > 0 || editing {
                    Button { go(step - 1) } label: {
                        Image(systemName: "chevron.backward").font(.body.weight(.bold)).frame(width: 44, height: 44).background(Pulse.fill, in: Circle())
                    }
                    .buttonStyle(PressStyle()).foregroundStyle(Pulse.text).accessibilityLabel(t("Go back"))
                }
                HStack(spacing: 5) {
                    ForEach(steps.indices, id: \.self) { i in
                        Capsule().fill(i <= step ? Pulse.accent : Pulse.fill).frame(height: 5)
                    }
                }
                .animation(Pulse.spring, value: step)
                .accessibilityElement().accessibilityLabel(t("Step {n} of {m}", ["n": step + 1, "m": steps.count]))
            }
            .padding(.horizontal, 20).padding(.top, 12).padding(.bottom, 8)

            ScrollView {
                if let vm, p != nil {
                    content(vm)
                        .id(step)
                        .transition(.asymmetric(insertion: .move(edge: forward ? .trailing : .leading).combined(with: .opacity), removal: .opacity))
                        .padding(.horizontal, 20).padding(.bottom, 30)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .scrollDismissesKeyboard(.interactively)

            VStack(spacing: 8) {
                if !valid { Text(t("Pick at least 2 training days.")).font(.footnote).foregroundStyle(Pulse.warn) }
                Button(step == steps.count - 1 ? (editing ? t("Save changes") : t("Create my plan")) : t("Continue")) { next() }
                    .buttonStyle(.primary).fullWidth().disabled(!valid)
            }
            .padding(.horizontal, 20).padding(.vertical, 12)
            .background(.bar)
        }
        .background { Aurora() }
        .task {
            let v: OnboardingVM? = await Core.shared.vm("onboarding")
            vm = v; p = v?.profile
            if let s = startAt, let i = steps.firstIndex(of: s) { step = i }
        }
        .onChange(of: p) { _, np in
            guard let np else { return }
            Task { if let v: OnboardingVM = await Core.shared.vm("onboarding", Args.json(Args.encode(np))) { vm = v } }
        }
    }

    private var valid: Bool { steps[step] != "schedule" || (p?.trainingDays.count ?? 0) >= 2 }

    private func go(_ i: Int) {
        if i < 0 { onDone(); return }
        forward = i > step
        withAnimation(Pulse.spring) { step = i }
    }

    private func next() {
        guard var np = p, valid else { return }
        if step < steps.count - 1 { go(step + 1); return }
        np.name = np.name.trimmingCharacters(in: .whitespaces)
        np.trainingDays.sort()
        Native.haptic("success")
        let json = Args.json(Args.encode(np))
        Task { await Core.shared.act("completeOnboarding", json); onDone() }
    }

    // MARK: bindings
    private func bind<V>(_ kp: WritableKeyPath<Profile, V>) -> Binding<V> {
        Binding(get: { p![keyPath: kp] }, set: { p![keyPath: kp] = $0 })
    }
    private func toggle(_ kp: WritableKeyPath<Profile, [String]>, _ v: String, max: Int = 99) {
        var arr = p![keyPath: kp]
        if let i = arr.firstIndex(of: v) { arr.remove(at: i) } else if arr.count < max { arr.append(v) }
        withAnimation(Pulse.snappy) { p![keyPath: kp] = arr }
    }

    @ViewBuilder private func content(_ vm: OnboardingVM) -> some View {
        let pr = p!
        VStack(alignment: .leading, spacing: 14) {
            switch steps[step] {
            case "you":
                if !editing {
                    HStack {
                        Spacer()
                        Seg(options: [("en", "English"), ("ar", "عربي")], value: Binding(get: { store.lang }, set: { store.act("setLang", $0) })).frame(width: 190)
                    }
                    VStack(spacing: 10) {
                        HStack(spacing: 14) {
                            Image("BrandMark").resizable().scaledToFit().frame(width: 66, height: 44).foregroundStyle(Pulse.accentText)
                            Image("Wordmark").resizable().scaledToFit().frame(height: 34).foregroundStyle(Pulse.text)
                        }
                        .environment(\.layoutDirection, .leftToRight).accessibilityElement().accessibilityLabel("Forma")
                        Text(t("Your free personal trainer")).font(.subheadline).foregroundStyle(Pulse.dim)
                    }.frame(maxWidth: .infinity).padding(.vertical, 8)
                }
                title(t("Let’s build your plan"), t("A few details so your trainer can personalise everything. You can change these anytime."))
                Card {
                    TextField(t("Your name"), text: bind(\.name)).textContentType(.givenName).font(.body.weight(.semibold))
                        .padding(12).background(Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    Seg(options: [("male", t("Male")), ("female", t("Female"))], value: bind(\.sex)).padding(.top, 12)
                    stepRow(t("Age"), Binding(get: { Double(pr.age) }, set: { p!.age = Int($0) }), 1, 14...90)
                    stepRow(t("Height (cm)"), bind(\.heightCm), 1, 120...230)
                    stepRow(t("Weight (kg)"), bind(\.weightKg), 0.5, 30...250)
                    Text(vm.bmiText).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6)
                }
                SectionTitle(t("Training experience"))
                Seg(options: [("beginner", t("Beginner")), ("intermediate", t("Intermediate")), ("advanced", t("Advanced"))], value: bind(\.experience))
                Text(vm.experienceText).font(.footnote).foregroundStyle(Pulse.dim)
            case "goal":
                title(t("Your goal"), nil)
                if let g = vm.gainHint { Card(style: .outlined) { Text(g.title).font(.headline); Text(g.text).font(.subheadline).foregroundStyle(Pulse.dim).padding(.top, 6) } }
                ForEach(vm.goals) { g in OptionRow(title: g.label, hint: g.hint, on: pr.goal == g.id) { p!.goal = g.id } }
            case "schedule":
                title(t("Your schedule"), t("Tap the days you can train."))
                HStack(spacing: 6) {
                    ForEach(vm.days) { d in
                        let on = pr.trainingDays.contains(d.id)
                        Button {
                            Native.haptic("light")
                            withAnimation(Pulse.snappy) { if on { p!.trainingDays.removeAll { $0 == d.id } } else { p!.trainingDays.append(d.id) } }
                        } label: {
                            Text(d.label).font(.footnote.weight(.bold)).frame(maxWidth: .infinity, minHeight: 48)
                                .background(on ? Pulse.accent : Pulse.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .foregroundStyle(on ? Pulse.accentInk : Pulse.text)
                        }.buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                Card { stepRow(t("Minutes per session"), Binding(get: { Double(pr.sessionMinutes) }, set: { p!.sessionMinutes = Int($0) }), 15, 30...120) }
                if pr.trainingDays.count >= 2 {
                    SectionTitle(t("Training split"))
                    Card(style: .outlined) {
                        Text(t("MY RECOMMENDATION")).font(.caption.weight(.heavy)).foregroundStyle(Pulse.accentText)
                        Text(vm.rec.title).font(.headline).padding(.top, 6)
                        Bullets(items: vm.rec.reasons).padding(.top, 8)
                    }
                    ForEach(vm.splits) { s in OptionRow(title: s.label, on: pr.splitPref == s.id) { p!.splitPref = s.id } }
                }
            case "gear":
                title(t("Equipment & body"), nil)
                SectionTitle(t("Where do you train?"))
                ForEach(vm.equipment) { e in
                    OptionRow(title: e.label, on: Set(e.items) == Set(pr.equipment)) { p!.equipment = e.items }
                }
                SectionTitle(t("Any pain or injuries? (optional)"))
                FlowRow(spacing: 8) { ForEach(vm.limits) { l in Chip(label: l.label, on: pr.limitations.contains(l.id)) { toggle(\.limitations, l.id) } } }
                note(t("The plan avoids exercises that commonly aggravate these areas. For real injuries, get checked by a doctor or physiotherapist."))
            case "health":
                title(t("Health"), t("So your plan is safe for you. Stays on this phone."))
                SectionTitle(t("Do you take any regular medicine?"))
                ForEach(vm.meds) { m in
                    OptionRow(title: m.label, hint: m.hint, on: pr.health.meds.contains(m.id)) { toggle(\.health.meds, m.id) }
                }
                if !pr.health.meds.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(t("Name and dose (optional)")).font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
                        TextField("Inderal 10 mg", text: bind(\.health.medNames)).padding(12).background(Pulse.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                }
                if pr.health.meds.contains("betaBlocker") {
                    note(t("Beta-blockers keep your heart rate lower, so Forma guides effort by reps in reserve and breathing, not heart rate, and gives you a longer warm-up."))
                }
                SectionTitle(t("Health check (answer honestly)"))
                ForEach(vm.screening) { f in OptionRow(title: f.label, on: pr.health.flags.contains(f.id)) { toggle(\.health.flags, f.id) } }
                if !pr.health.flags.isEmpty {
                    Card(style: .warn) {
                        Text(t("Please check with your doctor before training hard. Until then Forma keeps every set one extra rep away from failure.")).font(.subheadline)
                        Toggle(t("My doctor cleared me for normal training"), isOn: bind(\.health.cleared)).tint(Pulse.accent).padding(.top, 10)
                    }
                }
                note(t("Forma is not a doctor. Keep taking your medicine as prescribed."))
            case "body":
                title(t("Posture & priorities"), nil)
                SectionTitle(t("Posture (pick any that fit)"))
                ForEach(vm.posture) { x in OptionRow(title: x.label, hint: x.hint, on: pr.health.posture.contains(x.id)) { toggle(\.health.posture, x.id) } }
                if pr.health.posture.contains("roundShoulders") || pr.health.posture.contains("forwardHead") {
                    note(t("Your plan will add upper-back work to every workout, a chest stretch to every cool-down, and a 5-minute rest-day posture routine."))
                }
                SectionTitle(t("Muscles you most want to grow (up to 3)"))
                FlowRow(spacing: 8) {
                    ForEach(vm.priority) { x in
                        let on = pr.health.priority.contains(x.id)
                        Chip(label: x.label, on: on) { toggle(\.health.priority, x.id, max: 3) }.opacity(!on && pr.health.priority.count >= 3 ? 0.4 : 1)
                    }
                }
                note(t("These get an extra set. Everything else still gets enough to grow."))
                Card { stepRow(t("Sleep per night (hours)"), bind(\.health.sleepHours), 0.5, 3...12) }
            default:
                title(t("Food"), nil)
                SectionTitle(t("Daily activity (outside the gym)"))
                ForEach(vm.activities) { a in OptionRow(title: a.label, hint: a.hint, on: pr.activity == a.id) { p!.activity = a.id } }
                Card {
                    stepRow(t("Meals per day (plus your shake)"), Binding(get: { Double(pr.mealsPerDay) }, set: { p!.mealsPerDay = Int($0) }), 1, 3...5)
                    Toggle(t("Lactose intolerant"), isOn: bind(\.lactoseFree)).tint(Pulse.accent).padding(.top, 8)
                    Toggle(t("Post-gym shake"), isOn: Binding(get: { pr.shake.enabled }, set: { on in
                        p!.shake.enabled = on
                        if on && p!.shake.items.isEmpty { p!.shake.items = vm.defaultShake }
                    })).tint(Pulse.accent).padding(.top, 8)
                    if pr.shake.enabled { Text(vm.shakeText).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8) }
                }
            }
        }
        .padding(.top, 8)
    }

    private func title(_ s: String, _ sub: String?) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(s).font(Typo.display(36)).displayCase()
            if let sub { Text(sub).font(.subheadline).foregroundStyle(Pulse.dim) }
        }
    }
    private func note(_ s: String) -> some View { Text(s).font(.footnote).foregroundStyle(Pulse.dim) }
    private func stepRow(_ label: String, _ v: Binding<Double>, _ step: Double, _ r: ClosedRange<Double>) -> some View {
        HStack { Text(label).font(.subheadline); Spacer(); NumStepper(value: v, step: step, range: r) }.padding(.top, 10)
    }
}

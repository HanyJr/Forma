import SwiftUI

struct TodayScreen: View {
    var openWorkout: () -> Void
    var openSettings: () -> Void
    var goTab: (RootView.Tab) -> Void
    @Environment(AppStore.self) private var store
    @State private var moreOpen = false
    @State private var vm: TodayVM?
    @State private var weightSheet = false
    @State private var routine: RoutineRoute?
    @State private var readiness = false
    @State private var exercise: ExerciseRoute?
    @State private var notesOpen = false
    @State private var photos = false
    @State private var skipSheet = false
    @State private var confirmRestart = false
    @State private var confirmDiscard = false
    @State private var showAll = false

    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm {
                    LazyVStack(alignment: .leading, spacing: 16) {
                        header(vm).rise(0)
                        hero(vm)
                        if let e = vm.easyNext, vm.mode != "skipped" {
                            Card(style: .outlined) { Label(e, systemImage: "heart.text.square.fill").font(.subheadline.weight(.semibold)) }.rise(4)
                        }
                        ForEach(vm.notes.filter { $0.id == "clear" }) { n in
                            Card(style: .warn) {
                                Text(n.title).font(Typo.title(20)).displayCase()
                                Bullets(items: n.lines).padding(.top, 8)
                            }
                        }
                        if let tip = vm.tip { tipCard(tip).rise(5) }
                        week(vm).rise(6)
                        moreButton(vm).rise(7)
                        if moreOpen {
                            VStack(alignment: .leading, spacing: 16) {
                                tiles(vm)
                                if let sm = vm.smart, !sm.isEmpty { smartCard(sm) }
                                if !vm.proposals.isEmpty { proposals(vm) }
                                if vm.photos.due { photoCard(vm) }
                                if vm.posture { postureCard }
                                if let s = vm.session, !s.changes.isEmpty, vm.mode == "train" || vm.mode == "rest" { changesCard(s) }
                                nutrition(vm)
                                notes(vm)
                                checkIn(vm)
                            }
                            .transition(.opacity.combined(with: .move(edge: .top)))
                        }
                    }
                    .padding(.horizontal, 16).padding(.bottom, 24)
                } else {
                    ProgressView().frame(maxWidth: .infinity, minHeight: 300)
                }
            }
            .scrollIndicators(.hidden)
            .background { Aurora() }
            .toolbar(.hidden, for: .navigationBar)
        }
        .task(id: store.rev) { vm = await Core.shared.vm("today") }
        .sheet(isPresented: $weightSheet) { WeightSheet(initial: vm?.weight.today ?? vm?.weight.kg ?? 70).presentationDetents([.height(330)]) }
        .sheet(isPresented: $readiness) {
            ReadinessSheet { sleep, energy in
                readiness = false
                Task {
                    if let sleep, let energy { await store.actAwait("setReadiness", sleep, energy) }
                    if let type = vm?.session?.type { await store.actAwait("startWorkout", type) }
                    openWorkout()
                }
            }
            .presentationDetents([.medium])
        }
        .fullScreenCover(item: $routine) { r in RoutineScreen(route: r, onClose: { routine = nil }, onDone: { routine = nil; if r.kind == "warmup" { readiness = true } }) }
        .onAppear { if Launch.screen == "exercise" { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { exercise = ExerciseRoute(id: "bench-press") } } }
        .sheet(item: $exercise) { e in ExerciseScreen(route: e) }
        .sheet(isPresented: $photos) { NavigationStack { PhotosScreen() } }
        .sheet(isPresented: $skipSheet) {
            if let vm { SkipSheet(vm: vm.skip).presentationDetents([.large]).presentationCornerRadius(34) }
        }
    }

    // MARK: header & hero

    private func header(_ vm: TodayVM) -> some View {
        HStack(alignment: .center, spacing: 10) {
            Text(vm.eyebrow).font(.footnote.weight(.bold)).textCase(.uppercase).tracking(0.6).foregroundStyle(Pulse.dim).lineLimit(1)
            Spacer(minLength: 8)
            if vm.streak > 0 {
                GlassPill { Image(systemName: "flame.fill").foregroundStyle(.orange); Text("\(vm.streak)").monospacedDigit() }
                    .accessibilityElement(children: .combine).accessibilityLabel(t("{n} workout streak", ["n": vm.streak]))
            }
            Button(action: openSettings) {
                Image("BrandMark").resizable().scaledToFit().frame(width: 20, height: 14).foregroundStyle(Pulse.accentText)
                    .frame(width: 44, height: 44).background { GlassSurface(radius: 22) }
            }
            .buttonStyle(PressStyle()).accessibilityLabel(t("Settings"))
        }
        .padding(.top, 6)
    }

    @ViewBuilder private func hero(_ vm: TodayVM) -> some View {
        switch vm.mode {
        case "active":
            Card(style: .hero) {
                Eyebrow(t("In progress")).foregroundStyle(Pulse.accent)
                Text(vm.activeTitle ?? "").font(Typo.display(48)).displayCase().padding(.top, 2)
                Button(action: openWorkout) {
                    Label(t("Continue workout"), systemImage: "play.fill").frame(maxWidth: .infinity).font(.body.weight(.heavy))
                        .frame(minHeight: 56).background(Pulse.accent, in: Capsule()).foregroundStyle(Pulse.accentInk)
                }
                .buttonStyle(PressStyle()).padding(.top, 16)
                HStack(spacing: 10) {
                    Button { confirmRestart = true } label: { Label(t("Start over"), systemImage: "arrow.counterclockwise").frame(maxWidth: .infinity) }
                        .buttonStyle(PulseButtonStyle(kind: .onHero, small: true))
                    Button { confirmDiscard = true } label: { Label(t("Discard"), systemImage: "trash").frame(maxWidth: .infinity) }
                        .buttonStyle(PulseButtonStyle(kind: .onHero, small: true))
                }
                .padding(.top, 10)
            }
            .rise(1)
            .confirmationDialog(t("Start this workout over? Every set you logged today will be cleared."), isPresented: $confirmRestart, titleVisibility: .visible) {
                Button(t("Start over"), role: .destructive) { Native.haptic("warning"); store.act("restartWorkout"); Toast.shared.show(t("Workout reset")) }
            }
            .confirmationDialog(t("Discard this workout? Nothing will be saved."), isPresented: $confirmDiscard, titleVisibility: .visible) {
                Button(t("Discard workout"), role: .destructive) { Native.haptic("warning"); store.act("discardWorkout") }
            }
        case "done":
            Card(style: .hero) {
                Eyebrow(t("Workout done today ✓")).foregroundStyle(Pulse.accent)
                Text(t("Nice work")).font(Typo.display(48)).displayCase()
                Text(t("Great work. Eat your targets, sleep 7–9 hours — that is when the muscle is built.")).font(.subheadline).padding(.top, 6)
                if let n = vm.nextText { Text(n).font(.footnote).opacity(0.75).padding(.top, 6) }
                Button(t("Stretch now")) { routine = RoutineRoute(kind: "cooldown") }.buttonStyle(PulseButtonStyle(kind: .onHero, small: true)).padding(.top, 12)
            }
            .rise(1)
        case "skipped":
            if let d = vm.skip.done {
                Card {
                    HStack(spacing: 10) {
                        Image(systemName: icon(for: d.reasonId)).font(.title3.weight(.semibold)).frame(width: 44, height: 44)
                            .background(Pulse.accentSoft, in: Circle()).foregroundStyle(Pulse.accentText)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t("Skipped today")).font(Typo.title(22)).displayCase()
                            Text(d.reason + (d.note.map { " · " + $0 } ?? "")).font(.subheadline).foregroundStyle(Pulse.dim).lineLimit(2)
                        }
                    }
                    Text(d.text).font(.subheadline.weight(.semibold)).padding(.top, 12)
                    Button(t("Undo")) { Native.haptic("light"); store.act("undoSkip") }.buttonStyle(.smallSecondary).padding(.top, 12)
                }
                .rise(1)
            }
            if let s = vm.session { sessionBlock(vm, s, upcoming: true) }
        case "train", "rest":
            if let s = vm.session { sessionBlock(vm, s, upcoming: vm.mode == "rest") }
        default: EmptyView()
        }
    }

    /// Big title + week ring, info chips, the exercise list and the start row.
    @ViewBuilder private func sessionBlock(_ vm: TodayVM, _ s: TodayVM.Session, upcoming: Bool) -> some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(upcoming ? t("Next up") : vm.greeting).font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.dim).lineLimit(1)
                Text(s.title).font(Typo.display(72)).displayCase().lineLimit(2).minimumScaleFactor(0.55).fixedSize(horizontal: false, vertical: true)
                Text(s.focus).font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.dim)
            }
            Spacer(minLength: 0)
            Ring(value: vm.week.total > 0 ? Double(vm.week.done) / Double(vm.week.total) : 0, size: 112, line: 13, color: Pulse.text,
                 label: "\(vm.week.done)/\(vm.week.total)", sub: t("this week"))
                .accessibilityLabel(t("{d} of {n} workouts this week", ["d": vm.week.done, "n": vm.week.total]))
        }
        .rise(1)
        FlowRow(spacing: 8) {
            GlassPill { Image(systemName: "clock"); Text("\(s.minutes) \(t("min"))") }
            GlassPill { Image(systemName: "dumbbell.fill"); Text(t("{n} exercises", ["n": s.exercises.count])) }
            let ups = s.changes.filter(\.up).count
            if ups > 0 {
                HStack(spacing: 6) { Image(systemName: "bolt.fill"); Text(t("{n} weight ups", ["n": ups])) }
                    .font(.subheadline.weight(.heavy)).padding(.horizontal, 12).frame(minHeight: 36)
                    .background(Pulse.accent, in: Capsule()).foregroundStyle(Pulse.accentInk)
            }
        }
        .rise(2)
        VStack(spacing: 0) {
            let list = showAll ? s.exercises : Array(s.exercises.prefix(4))
            ForEach(Array(list.enumerated()), id: \.element.id) { i, e in
                Button { exercise = ExerciseRoute(id: e.ex.id, type: s.type, slot: String(e.slot.split(separator: ".").last ?? "")) } label: {
                    HStack(spacing: 12) {
                        ExThumb(id: e.ex.id, anim: e.ex.anim)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.ex.name).font(.subheadline.weight(.bold)).foregroundStyle(Pulse.text).lineLimit(1).environment(\.layoutDirection, .leftToRight)
                            Text("\(e.sets) × \(e.repLo)–\(e.repHi)\(e.timed ? "s" : "")").font(.footnote).foregroundStyle(Pulse.dim).environment(\.layoutDirection, .leftToRight)
                        }
                        Spacer(minLength: 6)
                        if e.status == "increase" { Image(systemName: "arrow.up").font(.caption.weight(.heavy)).foregroundStyle(Pulse.accentText) }
                        Text(e.weight > 0 ? e.weightText : t("Body")).font(Typo.number(17)).foregroundStyle(Pulse.text).environment(\.layoutDirection, .leftToRight)
                    }
                    .padding(.vertical, 8).padding(.horizontal, 10).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .transition(.opacity.combined(with: .move(edge: .top)))
                if i < list.count - 1 { Divider().overlay(Pulse.line).padding(.leading, 72) }
            }
            if s.exercises.count > 4 {
                Button { withAnimation(Pulse.spring) { showAll.toggle() } } label: {
                    HStack {
                        Text(showAll ? t("Show less") : t("+ {n} more", ["n": s.exercises.count - 4]))
                        Spacer()
                        Image(systemName: "chevron.down").rotationEffect(.degrees(showAll ? 180 : 0))
                    }
                    .font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim).padding(.horizontal, 12).frame(minHeight: 40).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
        }
        .padding(6)
        .background { GlassSurface() }
        .rise(3)
        if !upcoming {
            HStack(spacing: 10) {
                ShineButton(title: t("Start workout")) { startTapped(vm) }
                Menu {
                    Button { routine = RoutineRoute(kind: "warmup", type: s.type) } label: { Label(t("Warm-up first (5 min)"), systemImage: "figure.cooldown") }
                    Button { Native.haptic("light"); store.act("moveToTomorrow"); Toast.shared.show(t("Moved")) } label: { Label(vm.skip.tomorrowLabel, systemImage: "arrow.right.circle") }
                    Button(role: .destructive) { skipSheet = true } label: { Label(t("Skip today…"), systemImage: "forward.end") }
                } label: {
                    Image(systemName: "ellipsis").font(.title3.weight(.bold)).foregroundStyle(Pulse.text)
                        .frame(width: 58, height: 58).background { GlassSurface(radius: 29) }
                }
                .accessibilityLabel(t("More: warm-up, move or skip"))
            }
            .rise(4)
        } else if vm.mode == "rest" {
            HStack(spacing: 10) {
                Text(t("Rest day. Muscles grow while you recover — light walking is great.")).font(.footnote).foregroundStyle(Pulse.dim)
                Spacer(minLength: 4)
                Button(t("Train anyway")) { startTapped(vm) }.buttonStyle(.smallSecondary)
            }
            .rise(4)
        }
    }

    private func icon(for reason: String) -> String {
        switch reason { case "sick": "thermometer.medium"; case "pain": "bandage"; case "busy": "briefcase"; case "travel": "airplane"; case "tired": "battery.25percent"; case "moved": "arrow.right.circle"; default: "ellipsis.circle" }
    }

    private func startTapped(_ vm: TodayVM) {
        Native.haptic("medium")
        if vm.readinessAsked {
            Task { if let type = vm.session?.type { await store.actAwait("startWorkout", type) }; openWorkout() }
        } else { readiness = true }
    }

    private func heroChip(_ s: String) -> some View {
        Text(s).font(.footnote.weight(.semibold)).padding(.horizontal, 10).padding(.vertical, 6).background(Color.white.opacity(0.10), in: Capsule())
    }

    // MARK: tiles

    private func tiles(_ vm: TodayVM) -> some View {
        HStack(spacing: 12) {
            Button { goTab(.food) } label: {
                Card(style: .blue) {
                    Eyebrow(t("Protein")).foregroundStyle(Pulse.blue)
                    HStack(alignment: .firstTextBaseline, spacing: 2) {
                        Text("\(vm.protein)").font(Typo.number(40))
                        Text("+ g").font(Typo.numberSemi(18))
                    }.environment(\.layoutDirection, .leftToRight).padding(.top, 6)
                    Text("\(vm.kcal) \(t("kcal / day"))").font(.footnote).opacity(0.75)
                }
            }.buttonStyle(PressStyle())
            Button { weightSheet = true } label: {
                Card {
                    Eyebrow(t("Weight"))
                    HStack(alignment: .firstTextBaseline, spacing: 2) {
                        Text(vm.weight.kg.clean).font(Typo.number(40))
                        Text("kg").font(Typo.numberSemi(18))
                    }.environment(\.layoutDirection, .leftToRight).padding(.top, 6)
                    Group {
                        if let d = vm.weight.delta {
                            Text(L10n.isolate("\(d >= 0 ? "▲" : "▼") \(abs(d).clean) kg") + " " + t("this week"))
                        } else if let w = vm.weight.today { Text(t("Logged: {w} kg", ["w": w.clean])) } else { Text(t("Tap to log")) }
                    }
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(vm.weight.good == nil ? Pulse.dim : (vm.weight.good! ? Pulse.good : Pulse.warn))
                }
            }.buttonStyle(PressStyle())
        }
    }

    private func week(_ vm: TodayVM) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(t("This week")).font(Typo.title(20)).displayCase()
                Spacer()
                Text(t("{d} of {n} done", ["d": vm.week.done, "n": vm.week.total])).font(.footnote.weight(.semibold)).foregroundStyle(Pulse.dim)
            }
            WeekStrip(days: vm.week.days)
        }
        .padding(16)
        .background { GlassSurface() }
    }

    private var postureCard: some View {
        Card {
            HStack(spacing: 12) {
                IconTile(system: "figure.cooldown")
                VStack(alignment: .leading, spacing: 2) {
                    Text(t("Posture routine (5 min)")).font(.headline)
                    Text(t("For rounded shoulders · best on rest days")).font(.footnote).foregroundStyle(Pulse.dim)
                }
                Spacer()
                Button(t("Start")) { routine = RoutineRoute(kind: "posture") }.buttonStyle(.smallSecondary)
            }
        }
    }

    private func photoCard(_ vm: TodayVM) -> some View {
        Card {
            HStack(alignment: .top, spacing: 12) {
                IconTile(system: "camera.fill")
                VStack(alignment: .leading, spacing: 4) {
                    Text(vm.photos.first ? t("Take your starting photos") : t("Photo day")).font(.headline)
                    Text(vm.photos.text).font(.footnote).foregroundStyle(Pulse.dim)
                }
            }
            HStack(spacing: 8) {
                Button { photos = true } label: { Label(t("Take photos"), systemImage: "camera.fill").frame(maxWidth: .infinity) }.buttonStyle(.smallPrimary)
                Button(t("Later")) { store.act("snoozePhotos", 3) }.buttonStyle(.smallSecondary)
            }
            .padding(.top, 12)
        }
    }

    private func exercises(_ s: TodayVM.Session) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(t("Today’s exercises"))
            Card(padding: 8) {
                ForEach(s.exercises) { e in
                    Button { exercise = ExerciseRoute(id: e.ex.id, type: s.type, slot: String(e.slot.split(separator: ".").last ?? "")) } label: {
                        PlannedRow(e: e)
                    }
                    .buttonStyle(PressStyle())
                    if e.id != s.exercises.last?.id { Divider().overlay(Pulse.line).padding(.leading, 76) }
                }
            }
            if !s.changes.isEmpty {
                Card {
                    Text(t("Weight changes for this workout")).font(.headline)
                    ForEach(s.changes, id: \.self) { c in
                        HStack {
                            Text(c.name).font(.subheadline)
                            Spacer()
                            Text((c.up ? "↑ " : "↓ ") + c.text).font(Typo.numberSemi(17)).foregroundStyle(c.up ? Pulse.accentText : Pulse.warn).environment(\.layoutDirection, .leftToRight)
                        }.padding(.top, 8)
                    }
                    Text(t("Can’t manage the new weight? Tap “Couldn’t lift it” in the workout — the app goes back and waits.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
                }
                .padding(.top, 12)
            }
        }
    }

    /// One technique tip a day during the first 6 weeks.
    private func tipCard(_ tip: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "lightbulb.fill").font(.title3).foregroundStyle(Pulse.accentText)
                .frame(width: 40, height: 40).background(Pulse.accentSoft, in: Circle())
            VStack(alignment: .leading, spacing: 3) {
                Text(t("Technique tip")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim).textCase(.uppercase)
                Text(tip).font(.subheadline).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background { GlassSurface() }
    }

    /// Everything that isn't needed to train today lives behind this one row.
    private func moreButton(_ vm: TodayVM) -> some View {
        let news = (vm.smart?.count ?? 0) + vm.proposals.count + (vm.photos.due ? 1 : 0)
        return Button { Native.haptic("light"); withAnimation(Pulse.spring) { moreOpen.toggle() } } label: {
            HStack(spacing: 12) {
                Image(systemName: "square.grid.2x2.fill").font(.headline).foregroundStyle(Pulse.text)
                    .frame(width: 40, height: 40).background(Pulse.fill, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(t("More for today")).font(.headline).foregroundStyle(Pulse.text)
                    Text(t("Food, weight, check-in, notes")).font(.footnote).foregroundStyle(Pulse.dim)
                }
                Spacer()
                if news > 0 { Badge(text: t("{n} new", ["n": news]), kind: "accent") }
                Image(systemName: "chevron.down").font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                    .rotationEffect(.degrees(moreOpen ? 180 : 0))
            }
            .padding(14)
            .contentShape(Rectangle())
            .background { GlassSurface() }
        }
        .buttonStyle(PressStyle())
        .accessibilityHint(moreOpen ? t("Hide") : t("Show"))
    }

    private func changesCard(_ s: TodayVM.Session) -> some View {
        Card {
            Text(t("Weight changes for this workout")).font(.headline)
            ForEach(s.changes, id: \.self) { c in
                HStack {
                    Text(c.name).font(.subheadline)
                    Spacer()
                    Text((c.up ? "↑ " : "↓ ") + c.text).font(Typo.numberSemi(17)).foregroundStyle(c.up ? Pulse.accentText : Pulse.warn).environment(\.layoutDirection, .leftToRight)
                }.padding(.top, 8)
            }
        }
    }

    /// Automatic exercise changes: easier versions in force (with undo) and originals that came back.
    private func smartCard(_ items: [SmartVM]) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(t("Smart changes"))
            Card {
                ForEach(items) { m in
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(spacing: 10) {
                            Image(systemName: m.kind == "back" ? "arrow.up.circle.fill" : "arrow.down.right.circle.fill")
                                .font(.title3).foregroundStyle(m.kind == "back" ? Pulse.accentText : Pulse.warn)
                            Text(m.title).font(.headline).fixedSize(horizontal: false, vertical: true)
                        }
                        Text(m.text).font(.footnote).foregroundStyle(Pulse.dim).fixedSize(horizontal: false, vertical: true)
                        if let slot = m.undo, let label = m.undoLabel {
                            Button(label) { store.act("undoEasier", slot); Toast.shared.show(t("Done — back to your original exercise")) }
                                .buttonStyle(.smallSecondary).padding(.top, 4)
                        }
                    }
                    .padding(.vertical, 8)
                    if m.id != items.last?.id { Divider().overlay(Pulse.line) }
                }
            }
        }
    }

    private func proposals(_ vm: TodayVM) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(t("Suggestions waiting for you"))
            if !vm.review.isEmpty { Card { Text(t("Weekly review")).font(.headline); Bullets(items: vm.review).padding(.top, 8) } }
            ForEach(vm.proposals) { ProposalCard(p: $0) }
        }
    }

    private func nutrition(_ vm: TodayVM) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(t("Today’s nutrition"))
            Card {
                Button { goTab(.food) } label: {
                    HStack(spacing: 16) {
                        Stat(value: "\(vm.kcal)", label: t("kcal / day"))
                        Stat(value: "\(vm.protein)+ g", label: t("Protein"))
                        Stat(value: "\(vm.carbs) g", label: t("Carbs"))
                        Stat(value: "\(vm.fat) g", label: t("Fat"))
                    }
                }.buttonStyle(.plain)
                Divider().overlay(Pulse.line).padding(.vertical, 12)
                Text(t("Did you hit your targets today?")).font(.footnote).foregroundStyle(Pulse.dim)
                HStack(spacing: 8) {
                    ForEach([("yes", t("Yes")), ("partly", t("Partly")), ("no", t("No"))], id: \.0) { v, l in
                        Chip(label: l, on: vm.nutritionCheck == v) { store.act("check", ["nutrition": v]) }
                    }
                }.padding(.top, 8)
            }
        }
    }

    @ViewBuilder private func notes(_ vm: TodayVM) -> some View {
        let ns = vm.notes.filter { $0.id != "clear" }
        if !ns.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                SectionTitle(t("Your health & posture notes"))
                Card {
                    ForEach(Array(ns.enumerated()), id: \.element.id) { i, n in
                        VStack(alignment: .leading, spacing: 8) {
                            HStack {
                                Text(n.title).font(.headline)
                                Spacer()
                                if i == 0 { Image(systemName: "chevron.down").rotationEffect(.degrees(notesOpen ? 180 : 0)).foregroundStyle(Pulse.dim) }
                            }
                            if notesOpen { Bullets(items: n.lines).transition(.opacity.combined(with: .move(edge: .top))) }
                        }
                        .padding(.top, i == 0 ? 0 : 12)
                        if i < ns.count - 1 { Divider().overlay(Pulse.line).padding(.top, 12) }
                    }
                }
                .contentShape(Rectangle())
                .onTapGesture { withAnimation(Pulse.spring) { notesOpen.toggle() } }
                .accessibilityAddTraits(.isButton)
                .accessibilityHint(notesOpen ? t("Hide") : t("Show"))
            }
        }
    }

    private func checkIn(_ vm: TodayVM) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(t("Check-in"))
            Card {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t("Morning weight")).font(.headline)
                        Text(vm.weight.today.map { t("Logged: {w} kg", ["w": $0.clean]) } ?? t("Weigh in after waking, before eating")).font(.footnote).foregroundStyle(Pulse.dim)
                    }
                    Spacer()
                    Button(vm.weight.today == nil ? t("Log") : t("Edit")) { weightSheet = true }.buttonStyle(.smallSecondary)
                }
                Divider().overlay(Pulse.line).padding(.vertical, 12)
                ForEach([("sleep", t("Sleep quality"), vm.checks.sleep), ("energy", t("Energy"), vm.checks.energy), ("soreness", t("Muscle soreness"), vm.checks.soreness)], id: \.0) { key, label, value in
                    HStack {
                        Text(label).font(.subheadline)
                        Spacer()
                        HStack(spacing: 4) {
                            ForEach(1...5, id: \.self) { n in
                                Button { Native.haptic("light"); store.act("check", [key: n]) } label: {
                                    Text("\(n)").font(.subheadline.weight(.bold)).frame(width: 34, height: 34)
                                        .background(value == n ? Pulse.accent : Pulse.fill, in: Circle())
                                        .foregroundStyle(value == n ? Pulse.accentInk : Pulse.text)
                                }.buttonStyle(PressStyle())
                            }
                        }.environment(\.layoutDirection, .leftToRight)
                    }.padding(.vertical, 4)
                }
                Text(t("1 = bad, 5 = great (soreness: 5 = very sore). The weekly review uses this to adjust your plan.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6)
            }
        }
    }
}

// MARK: - Shared pieces

struct IconTile: View {
    let system: String
    var body: some View {
        Image(systemName: system).font(.title3.weight(.semibold)).frame(width: 44, height: 44)
            .background(Pulse.accentSoft, in: RoundedRectangle(cornerRadius: 14, style: .continuous)).foregroundStyle(Pulse.accentText)
            .accessibilityHidden(true)
    }
}

struct WeekStrip: View {
    let days: [DayVM]
    var onTap: ((DayVM) -> Void)? = nil
    var body: some View {
        HStack(spacing: 2) {
            ForEach(days) { d in
                VStack(spacing: 6) {
                    ZStack {
                        if d.done {
                            Circle().fill(Pulse.accent)
                            Image(systemName: "checkmark").font(.system(size: 13, weight: .black)).foregroundStyle(Pulse.accentInk)
                        } else if d.skipped {
                            Circle().fill(Pulse.fill)
                            Image(systemName: "forward.end.fill").font(.system(size: 11, weight: .bold)).foregroundStyle(Pulse.dim)
                        } else if d.isToday {
                            Circle().strokeBorder(Pulse.accentText, lineWidth: 2.5)
                            Circle().fill(Pulse.accentText).frame(width: 10, height: 10)
                        } else if d.train {
                            Circle().strokeBorder(Pulse.line, lineWidth: 1.5)
                            Text("\(d.day)").font(.caption.weight(.bold)).foregroundStyle(Pulse.text)
                        } else {
                            Circle().fill(Pulse.fill)
                            Capsule().fill(Pulse.dim2).frame(width: 8, height: 2)
                        }
                    }
                    .frame(width: 34, height: 34)
                    Text(d.dow).font(.caption2.weight(d.isToday ? .heavy : .semibold)).foregroundStyle(d.isToday ? Pulse.text : Pulse.dim)
                    Text(d.tag).font(.system(size: 9, weight: .semibold)).foregroundStyle(Pulse.dim).lineLimit(1).minimumScaleFactor(0.6)
                }
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
                .onTapGesture { onTap?(d) }
                .accessibilityElement(children: .combine)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
    }
}

/// Exercise thumbnail: the real demo photo when there is one, else the figure.
struct ExThumb: View {
    let id: String
    let anim: String
    var size: CGFloat = 52
    var body: some View {
        Group {
            if let img = DemoPhotos.image(id, 0) { Image(uiImage: img).resizable().scaledToFill() }
            else { AnimThumb(anim: anim, size: size) }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 15, style: .continuous))
        .accessibilityHidden(true)
    }
}

struct PlannedRow: View {
    let e: PlannedVM
    var showNumber = false
    var body: some View {
        HStack(spacing: 12) {
            AnimThumb(anim: e.ex.anim)
            VStack(alignment: .leading, spacing: 3) {
                Text("\(e.index). \(e.ex.name)").font(.subheadline.weight(.bold)).foregroundStyle(Pulse.text).environment(\.layoutDirection, .leftToRight)
                    .frame(maxWidth: .infinity, alignment: Typo.arabic ? .trailing : .leading)
                HStack(spacing: 6) {
                    Text("\(e.sets) × \(e.repLo)–\(e.repHi)\(e.timed ? "s" : "") · \(e.weightText)").font(.footnote).foregroundStyle(Pulse.dim).environment(\.layoutDirection, .leftToRight)
                    if let a = e.adjText { Badge(text: a, kind: e.adj > 0 ? "accent" : "warn") }
                }
            }
            Spacer(minLength: 4)
            TierBadge(rating: e.ex.rating)
            if e.status == "increase" { Badge(text: "↑", kind: "accent") }
            if e.status == "reduce" { Badge(text: "↓", kind: "warn") }
        }
        .padding(8)
        .contentShape(Rectangle())
    }
}

struct ProposalCard: View {
    let p: ProposalVM
    @Environment(AppStore.self) private var store
    var body: some View {
        Card(style: .outlined) {
            Text(p.label).font(.caption.weight(.heavy)).foregroundStyle(Pulse.accentText)
            Text(p.title).font(.headline).padding(.top, 6)
            Text(p.why).font(.subheadline).foregroundStyle(Pulse.dim).padding(.top, 4)
            if let e = p.evidence { Text(t("Why this works:") + " " + e).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6) }
            if p.status == "pending" {
                HStack(spacing: 8) {
                    Button(t("Not now")) { store.act("decide", p.id, false) }.buttonStyle(.smallSecondary).fullWidth()
                    Button(t("Approve")) { store.act("decide", p.id, true); Toast.shared.show(t("Applied ✓")) }.buttonStyle(.smallPrimary).fullWidth()
                }.padding(.top, 12)
            } else {
                Text(p.status == "approved" ? t("Approved ✓") : t("Dismissed")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
            }
        }
    }
}

/// Wrapping row layout (chips).
struct FlowRow: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, width: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > maxW { y += rowH + spacing; x = 0; rowH = 0 }
            x += s.width + spacing; rowH = max(rowH, s.height); width = max(width, x - spacing)
        }
        return CGSize(width: proposal.width ?? width, height: y + rowH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > bounds.width { y += rowH + spacing; x = 0; rowH = 0 }
            v.place(at: CGPoint(x: bounds.minX + x, y: bounds.minY + y), proposal: ProposedViewSize(s))
            x += s.width + spacing; rowH = max(rowH, s.height)
        }
    }
}

struct WeightSheet: View {
    let initial: Double
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var v = 70.0
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(t("Morning weight")).font(Typo.title(24)).displayCase()
            Text(t("Same time each day, after the bathroom, before food. Daily swings of 1–2 kg are normal — the app looks at the weekly average.")).font(.subheadline).foregroundStyle(Pulse.dim)
            HStack { Spacer(); NumStepper(value: $v, step: 0.1, range: 30...250) { String(format: "%.1f kg", $0) }; Spacer() }
            Button(t("Save")) { store.act("logWeight", (v * 10).rounded() / 10); Native.haptic("success"); dismiss() }.buttonStyle(.primary).fullWidth()
        }
        .padding(20)
        .onAppear { v = initial }
    }
}

/// Two taps before training: sleep + energy. A rough night makes today a little easier.
struct ReadinessSheet: View {
    var onStart: (Int?, Int?) -> Void
    @State private var sleep: Int?
    @State private var energy: Int?
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(t("How are you today?")).font(Typo.title(26)).displayCase()
            Text(t("Two taps. If you slept badly and feel flat, today gets a little easier — you’ll still progress.")).font(.subheadline).foregroundStyle(Pulse.dim)
            row(t("Sleep last night"), [t("Bad"), t("OK"), t("Great")], $sleep)
            row(t("Energy right now"), [t("Low"), t("OK"), t("High")], $energy)
            HStack(spacing: 8) {
                Button(t("Skip")) { onStart(nil, nil) }.buttonStyle(.secondary)
                Button { onStart(sleep ?? 2, energy ?? 2) } label: { Label(t("Start workout"), systemImage: "play.fill").frame(maxWidth: .infinity) }.buttonStyle(.primary)
            }
        }
        .padding(20)
    }
    private func row(_ title: String, _ labels: [String], _ v: Binding<Int?>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.headline)
            HStack(spacing: 8) {
                ForEach(0..<3, id: \.self) { i in
                    Chip(label: labels[i], on: v.wrappedValue == i + 1) { v.wrappedValue = i + 1 }.frame(maxWidth: .infinity)
                }
            }
        }
    }
}

struct RoutineRoute: Identifiable, Hashable { var id: String { kind + (type ?? "") }; let kind: String; var type: String? = nil }
struct ExerciseRoute: Identifiable, Hashable { var id: String { self.exId }; let exId: String; var type: String? = nil; var slot: String? = nil
    init(id: String, type: String? = nil, slot: String? = nil) { self.exId = id; self.type = type; self.slot = slot }
}

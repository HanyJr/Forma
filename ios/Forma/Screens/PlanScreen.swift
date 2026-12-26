import SwiftUI

struct PlanScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: PlanVM?
    @State private var sel: String?
    @State private var weekOffset = 0
    @State private var exercise: ExerciseRoute?
    @State private var editDays = false

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
            ScrollView {
                if let vm {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        Eyebrow(t("Your program")).padding(.top, 8)
                        Text(vm.split).font(Typo.display(38)).displayCase()
                        Text(vm.sub).font(.subheadline).foregroundStyle(Pulse.dim)
                        Text(vm.weekLabel).font(.footnote).foregroundStyle(Pulse.dim)
                        Card {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(t("Training days")).font(.headline)
                                    Text(vm.trainingDays.overrideText ?? vm.trainingDays.summary).font(.footnote).foregroundStyle(Pulse.dim)
                                }
                                Spacer()
                                Button { editDays = true } label: { Label(t("Edit"), systemImage: "pencil") }.buttonStyle(.smallPrimary)
                            }
                            HStack(spacing: 5) {
                                ForEach(vm.trainingDays.week) { d in
                                    Text(d.short).font(.caption.weight(.heavy)).lineLimit(1).minimumScaleFactor(0.7)
                                        .frame(maxWidth: .infinity, minHeight: 36)
                                        .background(d.thisWeek ? Pulse.accent : Pulse.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                        .foregroundStyle(d.thisWeek ? Pulse.accentInk : Pulse.dim)
                                }
                            }
                            .environment(\.layoutDirection, .leftToRight).padding(.top, 12)
                        }
                        HStack {
                            Text(t("Schedule")).font(Typo.title(24)).displayCase()
                            Spacer()
                            HStack(spacing: 6) {
                                Button { weekOffset -= 1 } label: { Image(systemName: "chevron.backward") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Previous week"))
                                Button { weekOffset = 0 } label: { Text(t("This week")).lineLimit(1).fixedSize() }.buttonStyle(.smallSecondary)
                                Button { weekOffset += 1 } label: { Image(systemName: "chevron.forward") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Next week"))
                            }
                        }.padding(.top, 14)
                        WeekStrip(days: vm.days) { d in if let ty = d.type { withAnimation(Pulse.spring) { sel = ty } } }
                        Text(t("The plan moves session by session: if you miss a day, the next training day picks up where you left off.")).font(.footnote).foregroundStyle(Pulse.dim)
                        SectionTitle(t("Sessions"))
                        FlowRow(spacing: 8) { ForEach(vm.sessions) { s in Chip(label: s.label, on: vm.selected == s.id) { withAnimation(Pulse.spring) { sel = s.id } } } }
                        Card(padding: 8) {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) { Text(vm.session.title).font(.headline); Text(vm.session.focus).font(.footnote).foregroundStyle(Pulse.dim) }
                                Spacer()
                                Badge(text: "~\(vm.session.minutes) \(t("min"))")
                            }.padding(8)
                            ForEach(vm.session.exercises) { e in
                                Button { exercise = ExerciseRoute(id: e.ex.id, type: vm.selected, slot: String(e.slot.split(separator: ".").last ?? "")) } label: {
                                    VStack(alignment: .leading, spacing: 0) {
                                        PlannedRow(e: e)
                                        Text("\(e.roleLabel) · \(t("rest")) \(e.restText)" + (e.lastText.map { " · " + $0 } ?? "")).font(.caption).foregroundStyle(Pulse.dim).padding(.leading, 76).padding(.bottom, 6)
                                    }
                                }.buttonStyle(PressStyle())
                            }
                            Text(t("Order: big multi-joint lifts first while you’re fresh, smaller isolation work last.")).font(.footnote).foregroundStyle(Pulse.dim).padding(8)
                        }
                        NavigationLink { LibraryScreen() } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "books.vertical.fill").font(.title3).foregroundStyle(Pulse.accentText).frame(width: 40, height: 40).background(Pulse.accentSoft, in: Circle())
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(t("Exercise library")).font(.headline).foregroundStyle(Pulse.text)
                                    Text(t("Search every exercise and add your trainer’s picks to your plan")).font(.footnote).foregroundStyle(Pulse.dim)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(Pulse.dim2)
                            }
                            .padding(16).background { GlassSurface() }
                        }
                        .buttonStyle(PressStyle())
                        Card(style: .outlined) {
                            Text(t("MY RECOMMENDATION")).font(.caption.weight(.heavy)).foregroundStyle(Pulse.accentText)
                            Text(vm.rec.title + (vm.rec.isCurrent ? " ✓" : "")).font(.headline).padding(.top, 6)
                            Bullets(items: vm.rec.reasons).padding(.top, 8)
                            Text(t("Choose your split")).font(.subheadline.weight(.semibold)).padding(.top, 14)
                            FlowRow(spacing: 8) {
                                ForEach(vm.splits) { sp in Chip(label: sp.label, on: vm.splitPref == sp.id) { store.act("updateProfile", ["splitPref": sp.id]) } }
                            }.padding(.top, 8)
                            if let n = vm.pplNote { Text(n).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8) }
                        }
                        SectionTitle(t("This week’s training"))
                        BodyMapCard().id("bodymap")
                        SectionTitle(t("Weekly sets per muscle"))
                        Card {
                            ForEach(vm.volume) { v in
                                VStack(alignment: .leading, spacing: 6) {
                                    HStack { Text(v.label).font(.subheadline); Spacer(); Text("\(v.sets.clean) \(t("sets"))").font(.footnote).foregroundStyle(Pulse.dim) }
                                    Bar(value: v.sets / 20, color: v.sets < 6 ? Pulse.warn : Pulse.accent)
                                }.padding(.vertical, 5)
                            }
                            Text(vm.volumeNote).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
                        }
                        Text(vm.started).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
                    }
                    .padding(.horizontal, 16).padding(.bottom, 24)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .background { Aurora() }
            .toolbar(.hidden, for: .navigationBar)
            .sheet(isPresented: $editDays) { if let vm { TrainingDaysSheet(vm: vm.trainingDays).presentationDetents([.large]).presentationCornerRadius(34) } }
            .onAppear { if Launch.screen == "bodymap" { DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { proxy.scrollTo("bodymap", anchor: .top) } } }
            }
        }
        .task(id: "\(store.rev)-\(sel ?? "")-\(weekOffset)") { vm = await Core.shared.vm("plan", Args.json(sel.orNull, weekOffset)) }
        .sheet(item: $exercise) { ExerciseScreen(route: $0) }
    }
}

// MARK: - Body map

struct BodyMapCard: View {
    @Environment(AppStore.self) private var store
    @State private var vm: BodyMapVM?
    @State private var selected: String?

    var body: some View {
        Card {
            if let vm {
                let by = Dictionary(uniqueKeysWithValues: vm.muscles.map { ($0.group, $0) })
                HStack(alignment: .top, spacing: 18) {
                    BodyFigure(side: .front, levels: by.mapValues(\.level), selected: $selected)
                    BodyFigure(side: .back, levels: by.mapValues(\.level), selected: $selected)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 250)
                .environment(\.layoutDirection, .leftToRight)
                HStack(spacing: 14) {
                    legend(Pulse.fill, vm.legend[safe: 0] ?? "")
                    legend(Pulse.accent.opacity(0.45), vm.legend[safe: 1] ?? "")
                    legend(Pulse.accent, vm.legend[safe: 2] ?? "")
                }
                .font(.caption).foregroundStyle(Pulse.dim).padding(.top, 10)
                if let s = selected, let m = by[s] {
                    HStack {
                        Text(m.label).font(.headline)
                        Spacer()
                        if m.adj != 0 { Badge(text: (m.adj > 0 ? "+" : "") + "\(m.adj) " + t("sets (check-ins)"), kind: m.adj > 0 ? "accent" : "warn") }
                    }.padding(.top, 10)
                    Text(m.text).font(.footnote).foregroundStyle(Pulse.dim)
                    Bar(value: m.level).padding(.top, 4)
                } else {
                    Text(t("Tap a muscle to see this week’s sets.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 10)
                }
            } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
        }
        .task(id: store.rev) { vm = await Core.shared.vm("bodyMap") }
    }

    private func legend(_ c: Color, _ s: String) -> some View {
        HStack(spacing: 5) { RoundedRectangle(cornerRadius: 3).fill(c).frame(width: 12, height: 12); Text(s) }
    }
}

/// Schematic front / back body. Each muscle region is coloured by how much of this week's target is done.
struct BodyFigure: View {
    enum Side { case front, back }
    let side: Side
    let levels: [String: Double]
    @Binding var selected: String?

    private struct Region { let group: String; let rects: [CGRect]; let corner: CGFloat }
    // Units: a 100 × 220 canvas.
    private var regions: [Region] {
        side == .front ? [
            Region(group: "sideDelts", rects: [CGRect(x: 18, y: 42, width: 13, height: 18), CGRect(x: 69, y: 42, width: 13, height: 18)], corner: 7),
            Region(group: "frontDelts", rects: [CGRect(x: 28, y: 44, width: 8, height: 14), CGRect(x: 64, y: 44, width: 8, height: 14)], corner: 4),
            Region(group: "chest", rects: [CGRect(x: 36, y: 46, width: 13.5, height: 22), CGRect(x: 50.5, y: 46, width: 13.5, height: 22)], corner: 6),
            Region(group: "biceps", rects: [CGRect(x: 16, y: 62, width: 11, height: 26), CGRect(x: 73, y: 62, width: 11, height: 26)], corner: 6),
            Region(group: "abs", rects: [CGRect(x: 40, y: 71, width: 20, height: 36)], corner: 6),
            Region(group: "quads", rects: [CGRect(x: 33, y: 116, width: 15, height: 46), CGRect(x: 52, y: 116, width: 15, height: 46)], corner: 7),
            Region(group: "calves", rects: [CGRect(x: 34, y: 170, width: 12, height: 34), CGRect(x: 54, y: 170, width: 12, height: 34)], corner: 6),
        ] : [
            Region(group: "rearDelts", rects: [CGRect(x: 18, y: 42, width: 13, height: 18), CGRect(x: 69, y: 42, width: 13, height: 18)], corner: 7),
            Region(group: "back", rects: [CGRect(x: 32, y: 44, width: 36, height: 50)], corner: 10),
            Region(group: "triceps", rects: [CGRect(x: 16, y: 62, width: 11, height: 26), CGRect(x: 73, y: 62, width: 11, height: 26)], corner: 6),
            Region(group: "glutes", rects: [CGRect(x: 33, y: 98, width: 16, height: 20), CGRect(x: 51, y: 98, width: 16, height: 20)], corner: 8),
            Region(group: "hamstrings", rects: [CGRect(x: 33, y: 120, width: 15, height: 42), CGRect(x: 52, y: 120, width: 15, height: 42)], corner: 7),
            Region(group: "calves", rects: [CGRect(x: 34, y: 170, width: 12, height: 34), CGRect(x: 54, y: 170, width: 12, height: 34)], corner: 6),
        ]
    }

    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width / 100, geo.size.height / 220)
            let ox = (geo.size.width - 100 * s) / 2
            ZStack(alignment: .topLeading) {
                silhouette(s).offset(x: ox)
                ForEach(regions, id: \.group) { r in
                    ForEach(Array(r.rects.enumerated()), id: \.offset) { _, rect in
                        RoundedRectangle(cornerRadius: r.corner * s, style: .continuous)
                            .fill(color(levels[r.group] ?? 0))
                            .overlay { if selected == r.group { RoundedRectangle(cornerRadius: r.corner * s, style: .continuous).strokeBorder(Pulse.text, lineWidth: 2) } }
                            .frame(width: rect.width * s, height: rect.height * s)
                            .offset(x: ox + rect.minX * s, y: rect.minY * s)
                            .onTapGesture { Native.haptic("light"); withAnimation(Pulse.snappy) { selected = selected == r.group ? nil : r.group } }
                    }
                }
            }
            .animation(Pulse.spring, value: levels)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(side == .front ? t("Front muscles") : t("Back muscles"))
    }

    private func color(_ v: Double) -> Color {
        v <= 0.001 ? Pulse.card2 : v >= 1 ? Pulse.accent : Pulse.accent.opacity(0.25 + 0.5 * v)
    }

    private func silhouette(_ s: CGFloat) -> some View {
        let fill = Pulse.fill
        return ZStack(alignment: .topLeading) {
            Circle().fill(fill).frame(width: 22 * s, height: 22 * s).offset(x: 39 * s, y: 8 * s)
            RoundedRectangle(cornerRadius: 14 * s).fill(fill).frame(width: 50 * s, height: 72 * s).offset(x: 25 * s, y: 40 * s)
            RoundedRectangle(cornerRadius: 8 * s).fill(fill).frame(width: 13 * s, height: 64 * s).offset(x: 14 * s, y: 44 * s)
            RoundedRectangle(cornerRadius: 8 * s).fill(fill).frame(width: 13 * s, height: 64 * s).offset(x: 73 * s, y: 44 * s)
            RoundedRectangle(cornerRadius: 9 * s).fill(fill).frame(width: 17 * s, height: 100 * s).offset(x: 32 * s, y: 108 * s)
            RoundedRectangle(cornerRadius: 9 * s).fill(fill).frame(width: 17 * s, height: 100 * s).offset(x: 51 * s, y: 108 * s)
        }
    }
}


// MARK: - Exercise library (search everything, add to the plan)

struct LibraryScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: LibraryVM?
    @State private var query = ""
    @State private var group: String?
    @State private var kit: String?
    @State private var exercise: ExerciseRoute?

    var body: some View {
        List {
            if let vm {
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Chip(label: t("All muscles"), on: group == nil) { group = nil }
                            ForEach(vm.groups) { g in Chip(label: g.label, on: group == g.id) { group = group == g.id ? nil : g.id } }
                        }
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Chip(label: t("Any equipment"), on: kit == nil) { kit = nil }
                            ForEach(vm.kits) { k in Chip(label: k.label, on: kit == k.id) { kit = kit == k.id ? nil : k.id } }
                        }
                    }
                }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                let items = filtered(vm.items)
                Section {
                    ForEach(items.prefix(300)) { e in
                        Button { exercise = ExerciseRoute(id: e.id) } label: {
                            HStack(spacing: 12) {
                                AnimThumb(anim: e.anim)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(e.name).font(.subheadline.weight(.semibold)).foregroundStyle(e.blocked ? Pulse.dim : Pulse.text)
                                    Text(e.primary).font(.caption).foregroundStyle(Pulse.dim).lineLimit(1)
                                    HStack(spacing: 6) {
                                        Badge(text: e.kitLabel)
                                        if e.curated { Badge(text: t("Forma pick"), kind: "accent") }
                                        if e.blocked { Badge(text: t("Removed"), kind: "warn") }
                                    }
                                }
                            }
                        }
                    }
                    if items.count > 300 { Text(t("Showing 300 of {n} — search or filter to narrow it down.", ["n": items.count])).font(.footnote).foregroundStyle(Pulse.dim) }
                    if items.isEmpty { Text(t("No exercise matches. Try another word, like “curl” or “press”.")).font(.footnote).foregroundStyle(Pulse.dim) }
                } header: { Text(t("{n} exercises", ["n": items.count])) }
            } else { ProgressView() }
        }
        .searchable(text: $query, prompt: t("Search exercises"))
        .navigationTitle(t("Exercise library"))
        .navigationBarTitleDisplayMode(.inline)
        .task(id: store.rev) { vm = await Core.shared.vm("library") }
        .sheet(item: $exercise) { ExerciseScreen(route: $0) }
    }

    private func filtered(_ all: [LibraryVM.Item]) -> [LibraryVM.Item] {
        let words = query.lowercased().split(separator: " ").map(String.init)
        return all.filter { e in
            (group == nil || e.group == group) && (kit == nil || e.kit == kit) &&
            words.allSatisfy { w in e.name.lowercased().contains(w) || e.primary.lowercased().contains(w) }
        }
    }
}

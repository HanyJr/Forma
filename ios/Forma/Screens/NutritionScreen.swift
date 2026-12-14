import SwiftUI

struct NutritionScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: NutritionVM?
    @State private var tab = "plan"
    @State private var day: Int?
    @State private var food: FoodRef?
    @State private var shake = false
    @State private var got: Set<String> = []
    struct FoodRef: Identifiable { var id: String { foodId }; let foodId: String; let g: Double }

    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        Eyebrow(vm.eyebrow).padding(.top, 8)
                        Text(t("Nutrition")).font(Typo.display(38)).displayCase()
                        Seg(options: [("plan", t("Meal plan")), ("targets", t("Targets")), ("grocery", t("Grocery"))], value: $tab)
                        switch tab {
                        case "targets": targets(vm)
                        case "grocery": grocery(vm)
                        default: plan(vm)
                        }
                    }
                    .padding(.horizontal, 16).padding(.bottom, 24)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
            }
            .background { Aurora() }
            .toolbar(.hidden, for: .navigationBar)
        }
        .task(id: store.rev) { vm = await Core.shared.vm("nutrition"); if day == nil { day = vm?.todayIndex } }
        .onAppear { if Launch.screen == "targets" { tab = "targets" } }
        .sheet(item: $food) { f in FoodSheet(foodId: f.foodId, g: f.g).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $shake) { ShakeSheet().presentationDetents([.large]) }
    }

    @ViewBuilder private func plan(_ vm: NutritionVM) -> some View {
        let di = min(day ?? vm.todayIndex, vm.days.count - 1)
        let d = vm.days[di]
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(Array(vm.days.enumerated()), id: \.offset) { i, x in
                    Button { withAnimation(Pulse.snappy) { day = i }; Native.haptic("light") } label: {
                        VStack(spacing: 2) {
                            Text(x.dow).font(.footnote.weight(.semibold))
                            Image(systemName: x.training ? "dumbbell.fill" : "circle.fill").font(.system(size: x.training ? 11 : 4))
                        }
                        .frame(width: 48, height: 52)
                        .background(i == di ? Pulse.accent : Pulse.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .foregroundStyle(i == di ? Pulse.accentInk : Pulse.text)
                    }.buttonStyle(PressStyle())
                }
            }
        }
        .padding(.top, 4)
        Card {
            HStack { Text(d.label).font(.headline); Spacer(); Badge(text: "\(Int(d.totals.kcal)) / \(vm.targets.kcal) kcal") }
            macro(t("Protein"), d.totals.p, Double(vm.targets.p), Pulse.accent, atLeast: true).padding(.top, 12)
            macro(t("Carbs"), d.totals.c, Double(vm.targets.c), Pulse.blue)
            macro(t("Fat"), d.totals.f, Double(vm.targets.f), Pulse.warn)
        }
        ForEach(Array(d.meals.enumerated()), id: \.offset) { _, m in
            Card {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) { Eyebrow(m.label); Text(m.title).font(.headline) }
                    Spacer()
                    Badge(text: "\(m.kcal) kcal · \(m.protein)g P")
                }
                ForEach(m.items) { it in
                    Button { if m.kind == "shake" { shake = true } else { food = FoodRef(foodId: it.food, g: it.g) } } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) { Text(it.name).font(.subheadline.weight(.medium)).foregroundStyle(Pulse.text); Text(it.detail).font(.footnote).foregroundStyle(Pulse.dim) }
                            Spacer()
                            Text("\(it.kcal) kcal").font(.footnote.monospacedDigit()).foregroundStyle(Pulse.dim)
                            Image(systemName: "chevron.forward").font(.caption).foregroundStyle(Pulse.dim2).flipsForRightToLeftLayoutDirection(true)
                        }.padding(.vertical, 8).contentShape(Rectangle())
                    }.buttonStyle(PressStyle())
                    Divider().overlay(Pulse.line)
                }
                if m.kind == "shake" { Button(t("Edit shake amounts")) { shake = true }.font(.subheadline.weight(.semibold)).foregroundStyle(Pulse.accentText).padding(.top, 8) }
            }
        }
        ForEach(vm.notes, id: \.self) { Text($0).font(.footnote).foregroundStyle(Pulse.dim) }
        Text(t("Tap any food to swap it or remove it — portions are recalculated so your totals stay on target.")).font(.footnote).foregroundStyle(Pulse.dim)
    }

    private func macro(_ name: String, _ v: Double, _ m: Double, _ c: Color, atLeast: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(name).font(.footnote)
                Spacer()
                Text(atLeast ? "\(v >= m ? "✓ " : "")\(Int(v)) g · " + t("at least {m} g", ["m": Int(m)]) : "\(Int(v)) / \(Int(m)) g").font(.footnote.monospacedDigit()).foregroundStyle(Pulse.dim)
            }
            Bar(value: m > 0 ? v / m : 0, color: c)
        }.padding(.vertical, 3)
    }

    @ViewBuilder private func targets(_ vm: NutritionVM) -> some View {
        Card {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 14) {
                Stat(value: "\(vm.targets.kcal)", label: t("kcal / day"))
                Stat(value: "\(vm.targets.p)+ g", label: t("Protein"))
                Stat(value: "\(vm.targets.c) g", label: t("Carbs"))
                Stat(value: "\(vm.targets.f) g", label: t("Fat"))
                Stat(value: "\(vm.targets.fiber) g", label: t("Fibre"))
                Stat(value: "\(vm.targets.water.clean) L", label: t("Water"))
            }
        }
        SectionTitle(t("How it’s calculated"))
        Card { Bullets(items: vm.targets.lines); Text(vm.targets.pace).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8) }
        SectionTitle(t("The evidence"))
        Card { Bullets(items: vm.evidence) }
        SectionTitle(t("Foods you don’t eat"))
        Card {
            if vm.excluded.isEmpty { Text(t("None. Tap a food in your meal plan to remove it.")).font(.footnote).foregroundStyle(Pulse.dim) }
            else {
                FlowRow(spacing: 8) {
                    ForEach(vm.excluded) { f in Chip(label: f.name + " ✕", on: false) { store.act("updateProfile", ["excludedFoods": vm.excluded.map(\.id).filter { $0 != f.id }]) } }
                }
            }
            Toggle(t("Lactose-free plan"), isOn: Binding(get: { vm.lactoseFree }, set: { store.act("updateProfile", ["lactoseFree": $0]) })).tint(Pulse.accent).padding(.top, 12)
            HStack {
                Text(t("Meals per day")).font(.subheadline)
                Spacer()
                NumStepper(value: Binding(get: { Double(vm.mealsPerDay) }, set: { store.act("updateProfile", ["mealsPerDay": Int(min(5, $0))]) }), step: 1, range: 3...5)
            }.padding(.top, 8)
        }
    }

    @ViewBuilder private func grocery(_ vm: NutritionVM) -> some View {
        Text(t("Everything for this week’s plan.")).font(.subheadline).foregroundStyle(Pulse.dim)
        ForEach(vm.grocery, id: \.aisle) { aisle in
            SectionTitle(aisle.aisle)
            Card {
                ForEach(aisle.items) { g in
                    Button {
                        withAnimation(Pulse.snappy) { if got.contains(g.food) { got.remove(g.food) } else { got.insert(g.food) } }
                        Native.haptic("light")
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: got.contains(g.food) ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(got.contains(g.food) ? Pulse.accent : Pulse.dim2)
                            Text(g.name).strikethrough(got.contains(g.food)).foregroundStyle(Pulse.text)
                            Spacer()
                            Text(g.label).font(.footnote).foregroundStyle(Pulse.dim)
                        }.padding(.vertical, 8).opacity(got.contains(g.food) ? 0.5 : 1).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
            }
        }
    }
}

struct FoodSheet: View {
    let foodId: String
    let g: Double
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var vm: FoodVM?
    var body: some View {
        NavigationStack {
            ScrollView {
                if let vm {
                    VStack(alignment: .leading, spacing: 14) {
                        FlowRow(spacing: 6) { ForEach(vm.pills, id: \.self) { Badge(text: $0) } }
                        SectionTitle(t("Swap for"))
                        Card {
                            if vm.alts.isEmpty { Text(t("No alternatives available.")).font(.footnote).foregroundStyle(Pulse.dim) }
                            ForEach(vm.alts) { a in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) { Text(a.name).font(.subheadline.weight(.medium)); Text(a.detail).font(.footnote).foregroundStyle(Pulse.dim) }
                                    Spacer()
                                    Button(t("Use")) { swapTo(a.id) }.buttonStyle(.smallSecondary)
                                }.padding(.vertical, 6)
                            }
                        }
                        Button(t("I don’t eat this — remove it"), role: .destructive) { exclude() }.buttonStyle(PulseButtonStyle(kind: .danger)).fullWidth()
                        if vm.swapped { Button(t("Reset swap")) { resetSwap() }.buttonStyle(.secondary).fullWidth() }
                    }.padding(16)
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            }
            .background { Aurora() }
            .navigationTitle(vm?.name ?? "")
            .navigationBarTitleDisplayMode(.inline)
        }
        .task { vm = await Core.shared.vm("food", Args.json(foodId, g)) }
    }
    private func profile() -> [String: Any] {
        guard let d = Core.shared.rawState().data(using: .utf8), let s = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return s["profile"] as? [String: Any] ?? [:]
    }
    private func swapTo(_ id: String) {
        var swaps = profile()["foodSwaps"] as? [String: String] ?? [:]
        swaps[foodId] = id
        store.act("updateProfile", ["foodSwaps": swaps]); Toast.shared.show(t("Swapped — plan recalculated")); dismiss()
    }
    private func exclude() {
        var ex = profile()["excludedFoods"] as? [String] ?? []
        if !ex.contains(foodId) { ex.append(foodId) }
        store.act("updateProfile", ["excludedFoods": ex]); Toast.shared.show(t("Removed — replaced with the closest match")); dismiss()
    }
    private func resetSwap() {
        var swaps = profile()["foodSwaps"] as? [String: String] ?? [:]
        swaps[foodId] = nil
        store.act("updateProfile", ["foodSwaps": swaps]); dismiss()
    }
}

struct ShakeSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var items: [ShakeItem] = []
    @State private var vm: ShakeVM?
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let vm {
                        FlowRow(spacing: 6) { ForEach(vm.pills, id: \.self) { Badge(text: $0, kind: "accent") } }
                        Card {
                            ForEach(Array(vm.items.enumerated()), id: \.offset) { k, it in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) { Text(it.name).font(.subheadline.weight(.medium)); Text(it.detail).font(.footnote).foregroundStyle(Pulse.dim) }
                                    Spacer()
                                    NumStepper(value: Binding(get: { items[safe: k]?.grams ?? it.grams }, set: { v in if items.indices.contains(k) { items[k].grams = v; reload() } }), step: it.step, range: 0...1000) { "\(Int($0))g" }
                                }.padding(.vertical, 4)
                            }
                        }
                        if !vm.addable.isEmpty {
                            FlowRow(spacing: 8) { ForEach(vm.addable, id: \.foodId) { a in Chip(label: "+ " + a.name, on: false) { items.append(ShakeItem(foodId: a.foodId, grams: a.grams)); reload() } } }
                        }
                        Text(t("NitroTech: 46 g scoop = 150 kcal, 30 g protein, 3 g carbs, 2.5 g fat, 3 g creatine (label). It contains some whey concentrate, so a little lactose.")).font(.footnote).foregroundStyle(Pulse.dim)
                        Button(t("Save shake")) {
                            let keep = items.filter { $0.grams > 0 }.map { ["foodId": $0.foodId, "grams": $0.grams] as [String: Any] }
                            var shake = (profileShake() ?? [:]); shake["items"] = keep
                            store.act("updateProfile", ["shake": shake]); dismiss()
                        }.buttonStyle(.primary).fullWidth()
                    } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                }.padding(16)
            }
            .background { Aurora() }
            .navigationTitle(t("Your post-gym shake")).navigationBarTitleDisplayMode(.inline)
        }
        .task {
            vm = await Core.shared.vm("shake")
            items = vm?.items.map { ShakeItem(foodId: $0.foodId, grams: $0.grams) } ?? []
        }
    }
    private func reload() {
        let arr = items.map { ["foodId": $0.foodId, "grams": $0.grams] as [String: Any] }
        Task { vm = await Core.shared.vm("shake", Args.json(arr)) }
    }
    private func profileShake() -> [String: Any]? {
        guard let d = Core.shared.rawState().data(using: .utf8), let s = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return nil }
        return (s["profile"] as? [String: Any])?["shake"] as? [String: Any]
    }
}

import SwiftUI

struct ProgressScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: ProgressVM?
    @State private var tab = "body"
    @State private var weightSheet = false
    @State private var measure = false
    @State private var exercise: ExerciseRoute?

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    Text(t("Progress")).font(Typo.display(38)).displayCase().padding(.top, 8)
                    Seg(options: [("body", t("Body")), ("photos", t("Photos")), ("strength", t("Strength")), ("history", t("History"))], value: $tab)
                    if tab == "photos" { PhotosScreen(embedded: true) }
                    else if let vm {
                        switch tab {
                        case "strength": strength(vm)
                        case "history": history(vm)
                        default: bodyTab(vm)
                        }
                    } else { ProgressView().frame(maxWidth: .infinity, minHeight: 300) }
                }
                .padding(.horizontal, 16).padding(.bottom, 24)
            }
            .background { Aurora() }
            .toolbar(.hidden, for: .navigationBar)
        }
        .task(id: store.rev) { vm = await Core.shared.vm("progress") }
        .onAppear { if let s = Launch.screen, ["photos", "strength", "history"].contains(s) { tab = s } }
        .sheet(isPresented: $weightSheet) { WeightSheet(initial: vm?.body.current ?? 70).presentationDetents([.height(330)]) }
        .sheet(isPresented: $measure) { MeasureSheet(last: vm?.body.lastMeasure).presentationDetents([.medium]) }
        .sheet(item: $exercise) { ExerciseScreen(route: $0) }
    }

    @ViewBuilder private func bodyTab(_ vm: ProgressVM) -> some View {
        Card {
            HStack { Text(t("Body weight")).font(.headline); Spacer(); Button(t("Log weight")) { weightSheet = true }.buttonStyle(.smallSecondary) }
            HStack {
                Stat(value: vm.body.current.clean, label: t("Current kg"))
                Stat(value: vm.body.avg.map { $0.clean } ?? "–", label: t("7-day avg"))
                Stat(value: vm.body.since.map { ($0 >= 0 ? "+" : "") + $0.clean } ?? "–", label: t("Since start"))
            }.padding(.top, 12)
            TrendChart(points: vm.body.trend.enumerated().flatMap { i, p in [TrendChart.P(id: i * 2, x: TrendChart.date(p.date), y: p.avg, series: "a"), TrendChart.P(id: i * 2 + 1, x: TrendChart.date(p.date), y: p.kg, series: "b")] }).padding(.top, 12)
            Text(vm.body.note).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
        }
        Card {
            HStack { Text(t("Measurements")).font(.headline); Spacer(); Button(t("Add")) { measure = true }.buttonStyle(.smallSecondary) }
            if vm.body.measures.isEmpty {
                Text(t("Measure chest, arm, waist and thigh every 2–4 weeks — great for seeing muscle gain the scale can’t show.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
            } else {
                ForEach(vm.body.measures, id: \.self) { m in HStack { Text(m.date).font(.subheadline); Spacer(); Text(m.text).font(.footnote).foregroundStyle(Pulse.dim) }.padding(.top, 8) }
            }
        }
        if !vm.body.reviews.isEmpty {
            SectionTitle(t("Weekly reviews"))
            ForEach(vm.body.reviews) { r in
                Card {
                    Text(r.title).font(.footnote).foregroundStyle(Pulse.dim)
                    Bullets(items: r.summary).padding(.top, 6)
                    ForEach(r.proposals) { ProposalCard(p: $0).padding(.top, 8) }
                }
            }
        }
        Button(t("Run weekly review now")) { store.act("forceReview") }.buttonStyle(.secondary).fullWidth().padding(.top, 8)
    }

    @ViewBuilder private func strength(_ vm: ProgressVM) -> some View {
        SectionTitle(t("Your weights"))
        Card {
            ForEach(vm.strength.weights) { w in
                Button { exercise = ExerciseRoute(id: w.id) } label: {
                    HStack {
                        Text(w.name).font(.subheadline).foregroundStyle(Pulse.text)
                        Spacer()
                        Text(w.text).font(Typo.numberSemi(16)).foregroundStyle(w.status == "increase" ? Pulse.accentText : w.status == "reduce" ? Pulse.warn : Pulse.text).environment(\.layoutDirection, .leftToRight)
                    }.padding(.vertical, 6).contentShape(Rectangle())
                }.buttonStyle(PressStyle())
            }
            Text(t("Left: what you lifted last time. Right: what to use next time.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 6)
        }
        if vm.strength.lifts.isEmpty { Card { Text(t("Finish your first workout to see strength charts and personal records.")).font(.footnote).foregroundStyle(Pulse.dim) } }
        ForEach(vm.strength.lifts) { l in
            Button { exercise = ExerciseRoute(id: l.id) } label: {
                Card {
                    HStack { Text(l.name).font(.headline); Spacer(); if let pr = l.pr { Badge(text: pr, kind: "accent") } }
                    Text("\(t("Estimated 1-rep max")): \(l.e1rm.map { "\(Int($0))" } ?? "–") kg").font(.footnote).foregroundStyle(Pulse.dim)
                    TrendChart(points: l.points.enumerated().map { TrendChart.P(id: $0.offset, x: TrendChart.date($0.element.date), y: $0.element.y, series: "a") }).padding(.top, 8)
                }
            }.buttonStyle(PressStyle())
        }
    }

    @ViewBuilder private func history(_ vm: ProgressVM) -> some View {
        HStack(spacing: 10) {
            Card { Stat(value: "\(vm.history.workouts)", label: t("Workouts")) }
            Card { Stat(value: "\(vm.history.sets)", label: t("Sets")) }
            Card { Stat(value: "\(vm.history.exercises)", label: t("Exercises")) }
        }
        if vm.history.items.isEmpty { Card { Text(t("No workouts yet.")).font(.footnote).foregroundStyle(Pulse.dim) } }
        ForEach(vm.history.items) { w in
            Card {
                HStack { Text(w.title).font(.headline); Spacer(); Text(w.meta).font(.footnote).foregroundStyle(Pulse.dim) }
                ForEach(w.rows, id: \.self) { r in
                    HStack(alignment: .top) { Text(r.name).font(.footnote); Spacer(); Text(r.sets).font(.footnote.monospacedDigit()).foregroundStyle(Pulse.dim).multilineTextAlignment(.trailing).environment(\.layoutDirection, .leftToRight) }.padding(.top, 6)
                }
            }
        }
    }
}

struct MeasureSheet: View {
    let last: ProgressVM.LastMeasure?
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var chest = 90.0
    @State private var arm = 28.0
    @State private var waist = 75.0
    @State private var thigh = 48.0
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(t("Measurements (cm)")).font(Typo.title(24)).displayCase()
            row(t("Chest"), $chest); row(t("Arm"), $arm); row(t("Waist"), $waist); row(t("Thigh"), $thigh)
            Button(t("Save")) {
                let d = Date(); let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
                store.act("logMeasure", ["date": f.string(from: d), "chest": chest, "arm": arm, "waist": waist, "thigh": thigh]); dismiss()
            }.buttonStyle(.primary).fullWidth()
        }
        .padding(20)
        .onAppear { chest = last?.chest ?? 90; arm = last?.arm ?? 28; waist = last?.waist ?? 75; thigh = last?.thigh ?? 48 }
    }
    private func row(_ l: String, _ v: Binding<Double>) -> some View {
        HStack { Text(l).font(.subheadline); Spacer(); NumStepper(value: v, step: 0.5, range: 10...250) }
    }
}

import SwiftUI
import PhotosUI
import Vision

struct ProgressScreen: View {
    @Environment(AppStore.self) private var store
    @State private var vm: ProgressVM?
    @State private var tab = "body"
    @State private var weightSheet = false
    @State private var measure = false
    @State private var exercise: ExerciseRoute?
    @State private var inbodySheet = false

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
        .sheet(isPresented: $inbodySheet) { InBodySheet() }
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
        if let ib = vm.inbody { inbodyCard(ib) }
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

    private func inbodyCard(_ ib: ProgressVM.InBody) -> some View {
        Card {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(t("InBody")).font(.headline)
                    if let d = ib.date { Text(d).font(.footnote).foregroundStyle(Pulse.dim) }
                }
                Spacer()
                Button(t("Add scan")) { inbodySheet = true }.buttonStyle(.smallSecondary)
            }
            if !ib.has {
                Text(t("Did an InBody scan? Add it and Forma sets your calories from your lean mass, checks if your gain is muscle or fat, and evens out a weaker side.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 8)
            } else {
                ForEach(ib.rows, id: \.self) { r in
                    HStack {
                        Text(r.label).font(.subheadline)
                        Spacer()
                        Text(r.value).font(Typo.numberSemi(16)).environment(\.layoutDirection, .leftToRight)
                        if let d = r.delta { Text(d).font(.caption.weight(.bold)).foregroundStyle(Pulse.dim).frame(minWidth: 40, alignment: .trailing).environment(\.layoutDirection, .leftToRight) }
                    }.padding(.top, 8)
                }
                if !ib.lines.isEmpty { Bullets(items: ib.lines).padding(.top, 10) }
                Text(ib.tips).font(.caption).foregroundStyle(Pulse.dim).padding(.top, 8)
            }
        }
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


/// Add an InBody scan: read the printed sheet from a photo (on the phone, nothing uploaded) or type the numbers.
struct InBodySheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var date = Date()
    @State private var f: [String: String] = [:]
    @State private var camera = false
    @State private var library = false
    @State private var item: PhotosPickerItem?
    @State private var reading = false
    @State private var readNote: String?
    private let main: [(String, String)] = [("weight", "Weight (kg)"), ("smm", "Skeletal muscle mass (kg)"), ("fatKg", "Body fat mass (kg)"), ("fatPct", "Body fat %"), ("bmr", "Basal metabolic rate (kcal)"), ("visceral", "Visceral fat level")]
    private let limbs: [(String, String)] = [("rightArm", "Right arm (kg)"), ("leftArm", "Left arm (kg)"), ("trunk", "Trunk (kg)"), ("rightLeg", "Right leg (kg)"), ("leftLeg", "Left leg (kg)")]

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 10) {
                        if UIImagePickerController.isSourceTypeAvailable(.camera) {
                            Button { camera = true } label: { Label(t("Photo of the sheet"), systemImage: "camera.fill").frame(maxWidth: .infinity) }.buttonStyle(.smallPrimary)
                        }
                        Button { library = true } label: { Label(t("From photos"), systemImage: "photo.on.rectangle").frame(maxWidth: .infinity) }.buttonStyle(.smallSecondary)
                    }
                    if reading { HStack { ProgressView(); Text(t("Reading the sheet…")).font(.footnote) } }
                    if let n = readNote { Text(n).font(.footnote).foregroundStyle(Pulse.dim) }
                } footer: { Text(t("Forma reads the numbers on your phone. Check them before saving.")) }
                Section {
                    DatePicker(t("Scan date"), selection: $date, displayedComponents: .date)
                    ForEach(main, id: \.0) { item in field(item.0, item.1) }
                }
                Section {
                    ForEach(limbs, id: \.0) { item in field(item.0, item.1) }
                } header: { Text(t("Segmental lean analysis (optional)")) } footer: { Text(t("Lean mass per arm and leg, from the middle of the sheet. Forma uses it to find a weaker side.")) }
            }
            .navigationTitle(t("InBody scan")).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(t("Save")) { save() }.disabled(num("smm") == nil && num("fatPct") == nil && num("fatKg") == nil) }
            }
        }
        .fullScreenCover(isPresented: $camera) { CameraPicker { img in camera = false; if let img { read(img) } }.ignoresSafeArea() }
        .photosPicker(isPresented: $library, selection: $item, matching: .images)
        .onChange(of: item) { _, it in
            guard let it else { return }
            Task { if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { read(img) }; item = nil }
        }
    }

    private func field(_ k: String, _ label: String) -> some View {
        HStack {
            Text(t(label)).font(.subheadline)
            Spacer()
            TextField("–", text: Binding(get: { f[k] ?? "" }, set: { f[k] = $0 }))
                .keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(width: 90)
                .environment(\.layoutDirection, .leftToRight)
        }
    }

    private func num(_ k: String) -> Double? {
        guard let s = f[k]?.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces), !s.isEmpty else { return nil }
        return Double(s)
    }

    private func read(_ img: UIImage) {
        reading = true; readNote = nil
        Task {
            let lines = await TextReader.lines(in: img)
            let r: InBodyParse? = await Core.shared.vm("parseInBody", Args.json(lines))
            await MainActor.run {
                reading = false
                guard let r else { readNote = t("Couldn’t read the sheet — type the numbers instead."); return }
                let found: [(String, Double?)] = [("weight", r.weight), ("smm", r.smm), ("fatKg", r.fatKg), ("fatPct", r.fatPct), ("bmr", r.bmr), ("visceral", r.visceral)]
                var n = 0
                for (k, v) in found { if let v { f[k] = v.clean; n += 1 } }
                readNote = n == 0 ? t("Couldn’t read the sheet — type the numbers instead.") : t("Found {n} numbers. Check them and fill in anything missing.", ["n": n])
                Native.haptic(n == 0 ? "warning" : "success")
            }
        }
    }

    private func save() {
        let df = DateFormatter(); df.dateFormat = "yyyy-MM-dd"; df.locale = Locale(identifier: "en_US_POSIX")
        var scan: [String: Any] = ["date": df.string(from: date)]
        for k in (main + limbs).map({ $0.0 }) { if let v = num(k) { scan[k] = v } }
        store.act("addInBody", scan)
        Toast.shared.show(t("InBody scan saved — plan updated"))
        dismiss()
    }
}

/// On-device text recognition (Vision). Returns the recognised lines top to bottom.
enum TextReader {
    static func lines(in image: UIImage) async -> [String] {
        guard let cg = image.cgImage else { return [] }
        return await withCheckedContinuation { cont in
            DispatchQueue.global(qos: .userInitiated).async {
                let req = VNRecognizeTextRequest()
                req.recognitionLevel = .accurate
                req.usesLanguageCorrection = false
                req.recognitionLanguages = ["en-US"]
                try? VNImageRequestHandler(cgImage: cg, orientation: CGImagePropertyOrientation(image.imageOrientation)).perform([req])
                // group words that sit on the same printed row (label and value are often separate), top to bottom, left to right
                let obs = (req.results ?? []).sorted { $0.boundingBox.midY > $1.boundingBox.midY }
                var rows: [[VNRecognizedTextObservation]] = []
                for o in obs {
                    if let last = rows.last?.first, abs(last.boundingBox.midY - o.boundingBox.midY) < max(last.boundingBox.height, o.boundingBox.height) * 0.6 {
                        rows[rows.count - 1].append(o)
                    } else { rows.append([o]) }
                }
                let lines = rows.map { r in r.sorted { $0.boundingBox.minX < $1.boundingBox.minX }.compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ") }
                cont.resume(returning: lines)
            }
        }
    }
}

extension CGImagePropertyOrientation {
    init(_ o: UIImage.Orientation) {
        switch o {
        case .up: self = .up; case .down: self = .down; case .left: self = .left; case .right: self = .right
        case .upMirrored: self = .upMirrored; case .downMirrored: self = .downMirrored; case .leftMirrored: self = .leftMirrored; case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

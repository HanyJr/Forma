import PhotosUI
import SwiftUI

/// Monthly progress photos: capture (front / side / back), timeline, before-after slider, share.
struct PhotosScreen: View {
    var embedded = false
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var vm: PhotosVM?
    @State private var capture: CaptureRoute?
    @State private var viewer: ViewerRoute?
    @State private var pose = "front"
    @State private var aId: String?
    @State private var bId: String?
    @State private var split = 0.5
    @State private var deleting: PhotosVM.PhotoSet?
    @State private var shareImage: UIImage?

    var body: some View {
        Group {
            if embedded { content } else {
                ScrollView { content.padding(16) }
                    .background(Pulse.bg)
                    .navigationTitle(t("Progress photos")).navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() }.fontWeight(.bold) } }
            }
        }
        .task(id: store.rev) {
            vm = await Core.shared.vm("photos")
            if let s = vm?.sets, s.count >= 2 {
                if aId == nil || !s.contains(where: { $0.id == aId }) { aId = s.first?.id }
                if bId == nil || !s.contains(where: { $0.id == bId }) { bId = s.last?.id }
            }
        }
        .sheet(item: $capture) { r in CaptureSheet(existing: r.set).environment(store) }
        .fullScreenCover(item: $viewer) { r in PhotoViewer(route: r) }
        .confirmationDialog(t("Delete these photos?"), isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible) {
            Button(t("Delete"), role: .destructive) {
                if let d = deleting {
                    for id in [d.shots.front, d.shots.side, d.shots.back].compactMap({ $0 }) { PhotoStore.delete(id: id) }
                    store.act("deletePhotoSet", d.id)
                }
                deleting = nil
            }
        }
    }

    @ViewBuilder private var content: some View {
        if let vm {
            VStack(alignment: .leading, spacing: 12) {
                Card(style: vm.status.due ? .hero : .plain) {
                    Text(vm.status.title).font(Typo.title(22)).displayCase()
                    Text(vm.status.text).font(.subheadline).opacity(0.85).padding(.top, 4)
                    HStack(spacing: 10) {
                        Button { capture = CaptureRoute(set: nil) } label: { Label(t("Take photos"), systemImage: "camera.fill") }
                            .buttonStyle(PulseButtonStyle(kind: vm.status.due ? .ink : .primary, small: true))
                        if vm.status.due && !vm.status.first {
                            Button(t("Remind me in a week")) { store.act("snoozePhotos", 7) }.buttonStyle(PulseButtonStyle(kind: .onHero, small: true))
                        }
                    }.padding(.top, 12)
                }
                if vm.sets.count >= 2, let a = vm.sets.first(where: { $0.id == aId }), let b = vm.sets.first(where: { $0.id == bId }) {
                    SectionTitle(t("Compare"))
                    Seg(options: vm.poses.map { ($0.id, $0.label) }, value: $pose)
                    CompareSlider(a: shot(a, pose), b: shot(b, pose), aLabel: a.short, bLabel: b.short, split: $split)
                    HStack {
                        Menu { ForEach(vm.sets) { s in Button(s.dateText) { aId = s.id } } } label: { pickLabel(t("Before"), a.short) }
                        Spacer()
                        Menu { ForEach(vm.sets) { s in Button(s.dateText) { bId = s.id } } } label: { pickLabel(t("After"), b.short) }
                    }
                    if let img = shareImage {
                        ShareLink(item: Image(uiImage: img), preview: SharePreview(t("My progress"), image: Image(uiImage: img))) {
                            Label(t("Share side by side"), systemImage: "square.and.arrow.up")
                        }.buttonStyle(.secondary).frame(maxWidth: .infinity)
                    }
                }
                Color.clear.frame(height: 0).task(id: "\(aId ?? "")-\(bId ?? "")-\(pose)-\(vm.sets.count)") { renderShare(vm) }
                if !vm.sets.isEmpty { SectionTitle(t("Timeline")) }
                ForEach(vm.sets.reversed()) { s in
                    Card(padding: 12) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.dateText).font(.headline)
                                if let w = s.weight { Text(w.kgText).font(.footnote).foregroundStyle(Pulse.dim) }
                            }
                            Spacer()
                            Menu {
                                Button { capture = CaptureRoute(set: s) } label: { Label(t("Edit"), systemImage: "pencil") }
                                Button(role: .destructive) { deleting = s } label: { Label(t("Delete"), systemImage: "trash") }
                            } label: { Image(systemName: "ellipsis").frame(width: 44, height: 44) }
                                .foregroundStyle(Pulse.dim).accessibilityLabel(t("More"))
                        }
                        HStack(spacing: 8) {
                            ForEach(vm.poses) { p in
                                let id = shot(s, p.id)
                                Button { if let id { viewer = ViewerRoute(id: id, title: "\(s.dateText) · \(p.label)") } } label: {
                                    ZStack {
                                        RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Pulse.fill)
                                        if let id, let img = PhotoStore.image(id: id, thumb: true) {
                                            Image(uiImage: img).resizable().scaledToFill()
                                        } else { Text(p.label).font(.caption).foregroundStyle(Pulse.dim) }
                                    }
                                    .aspectRatio(3 / 4, contentMode: .fit)
                                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                                }.buttonStyle(PressStyle()).disabled(id == nil).accessibilityLabel("\(s.dateText) \(p.label)")
                            }
                        }.padding(.top, 8)
                    }
                }
                Text(t("Photos stay on this iPhone (Files app → Forma → Photos). They aren’t uploaded anywhere.")).font(.footnote).foregroundStyle(Pulse.dim)
            }
        } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
    }

    private func renderShare(_ vm: PhotosVM) {
        guard let a = vm.sets.first(where: { $0.id == aId }), let b = vm.sets.first(where: { $0.id == bId }),
              let ia = shot(a, pose).flatMap({ PhotoStore.image(id: $0, thumb: false) }), let ib = shot(b, pose).flatMap({ PhotoStore.image(id: $0, thumb: false) }) else { shareImage = nil; return }
        shareImage = SideBySide.render(ia, ib, a.dateText, b.dateText, weightA: a.weight, weightB: b.weight)
    }
    private func shot(_ s: PhotosVM.PhotoSet, _ p: String) -> String? { p == "front" ? s.shots.front : p == "side" ? s.shots.side : s.shots.back }
    private func pickLabel(_ k: String, _ v: String) -> some View {
        HStack(spacing: 4) { Text(k).foregroundStyle(Pulse.dim); Text(v).fontWeight(.semibold); Image(systemName: "chevron.up.chevron.down").font(.caption) }
            .font(.footnote).padding(.horizontal, 12).frame(minHeight: 36).background(Pulse.fill, in: Capsule()).foregroundStyle(Pulse.text)
    }
}

struct CaptureRoute: Identifiable { let id = UUID(); let set: PhotosVM.PhotoSet? }
struct ViewerRoute: Identifiable { let id: String; let title: String }

// MARK: - Before / after slider

struct CompareSlider: View {
    let a: String?, b: String?
    let aLabel: String, bLabel: String
    @Binding var split: Double
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            ZStack(alignment: .topLeading) {
                photo(b)
                photo(a).mask(alignment: .leading) { Rectangle().frame(width: w * split) }
                Rectangle().fill(.white).frame(width: 3).shadow(radius: 3).offset(x: w * split - 1.5)
                Circle().fill(.white).frame(width: 34, height: 34).overlay(Image(systemName: "arrow.left.and.right").font(.footnote.weight(.bold)).foregroundStyle(.black))
                    .shadow(radius: 4).offset(x: w * split - 17, y: geo.size.height / 2 - 17)
                tag(aLabel).padding(10)
                tag(bLabel).padding(10).frame(maxWidth: .infinity, alignment: .trailing)
            }
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { v in split = min(1, max(0, v.location.x / w)) })
            .environment(\.layoutDirection, .leftToRight)
        }
        .aspectRatio(3 / 4, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous))
        .accessibilityElement()
        .accessibilityLabel(t("Before and after comparison"))
        .accessibilityValue("\(Int(split * 100))%")
        .accessibilityAdjustableAction { d in split = min(1, max(0, split + (d == .increment ? 0.1 : -0.1))) }
    }
    @ViewBuilder private func photo(_ id: String?) -> some View {
        if let id, let img = PhotoStore.image(id: id, thumb: false) {
            Color.black.overlay(Image(uiImage: img).resizable().scaledToFill()).clipped()
        } else { Pulse.card2.overlay(Text(t("No photo")).font(.footnote).foregroundStyle(Pulse.dim)) }
    }
    private func tag(_ s: String) -> some View {
        Text(s).font(.caption.weight(.bold)).padding(.horizontal, 9).padding(.vertical, 5).background(.black.opacity(0.55), in: Capsule()).foregroundStyle(.white)
    }
}

@MainActor
enum SideBySide {
    static func render(_ a: UIImage, _ b: UIImage, _ la: String, _ lb: String, weightA: Double?, weightB: Double?) -> UIImage {
        let h: CGFloat = 1200, pad: CGFloat = 24, band: CGFloat = 90
        let wa = a.size.width / a.size.height * h, wb = b.size.width / b.size.height * h
        let size = CGSize(width: wa + wb + pad * 3, height: h + pad * 2 + band)
        let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).image { ctx in
            UIColor(hex: 0x0C0A09).setFill(); ctx.fill(CGRect(origin: .zero, size: size))
            a.draw(in: CGRect(x: pad, y: pad, width: wa, height: h))
            b.draw(in: CGRect(x: pad * 2 + wa, y: pad, width: wb, height: h))
            let attr: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 34, weight: .bold), .foregroundColor: UIColor.white]
            let sub: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 26, weight: .medium), .foregroundColor: UIColor(hex: 0xFF6B2C)]
            (la as NSString).draw(at: CGPoint(x: pad, y: h + pad + 14), withAttributes: attr)
            (lb as NSString).draw(at: CGPoint(x: pad * 2 + wa, y: h + pad + 14), withAttributes: attr)
            if let w = weightA { (w.kgText as NSString).draw(at: CGPoint(x: pad, y: h + pad + 54), withAttributes: sub) }
            if let w = weightB { (w.kgText as NSString).draw(at: CGPoint(x: pad * 2 + wa, y: h + pad + 54), withAttributes: sub) }
            ("FORMA" as NSString).draw(at: CGPoint(x: size.width - pad - 120, y: h + pad + 30), withAttributes: [.font: UIFont.systemFont(ofSize: 28, weight: .heavy), .foregroundColor: UIColor(hex: 0xFF6B2C)])
        }
    }
}

// MARK: - Capture

struct CaptureSheet: View {
    let existing: PhotosVM.PhotoSet?
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var shots: [String: String] = [:]
    @State private var created: [String] = []
    @State private var cameraFor: String?
    @State private var libraryFor: String?
    @State private var item: PhotosPickerItem?
    private let poses = [("front", "Front", "Face the camera, arms relaxed by your sides."), ("side", "Side", "Turn right, arms relaxed, stand tall."), ("back", "Back", "Back to the camera, arms relaxed.")]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(t("Same place, same light, same time of day (morning, before eating). Phone at chest height, 2–3 m away — a timer or a friend helps.")).font(.subheadline).foregroundStyle(Pulse.dim)
                    ForEach(poses, id: \.0) { p in
                        Card(padding: 12) {
                            HStack(spacing: 14) {
                                ZStack {
                                    RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Pulse.fill)
                                    if let id = shots[p.0], let img = PhotoStore.image(id: id, thumb: true) { Image(uiImage: img).resizable().scaledToFill() }
                                    else { Image(systemName: "person.fill").font(.title).foregroundStyle(Pulse.dim2) }
                                }
                                .frame(width: 84, height: 112).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(t(p.1)).font(.headline)
                                    Text(t(p.2)).font(.footnote).foregroundStyle(Pulse.dim)
                                    HStack(spacing: 8) {
                                        if UIImagePickerController.isSourceTypeAvailable(.camera) {
                                            Button { cameraFor = p.0 } label: { Image(systemName: "camera.fill") }.buttonStyle(.smallPrimary).accessibilityLabel(t("Take photo"))
                                        }
                                        Button { libraryFor = p.0 } label: { Image(systemName: "photo.on.rectangle") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Choose from library"))
                                        if shots[p.0] != nil {
                                            Button { remove(p.0) } label: { Image(systemName: "xmark") }.buttonStyle(.smallSecondary).accessibilityLabel(t("Remove"))
                                        }
                                    }
                                }
                                Spacer(minLength: 0)
                            }
                        }
                    }
                }.padding(16)
            }
            .background(Pulse.bg)
            .navigationTitle(existing == nil ? t("New photos") : t("Edit photos")).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { cancel() } }
                ToolbarItem(placement: .confirmationAction) { Button(t("Save")) { save() }.fontWeight(.bold).disabled(shots.isEmpty) }
            }
        }
        .interactiveDismissDisabled(!created.isEmpty)
        .onAppear {
            if let e = existing { shots = ["front": e.shots.front, "side": e.shots.side, "back": e.shots.back].compactMapValues { $0 } }
        }
        .fullScreenCover(isPresented: Binding(get: { cameraFor != nil }, set: { if !$0 { cameraFor = nil } })) {
            CameraPicker { img in if let pose = cameraFor, let img { add(img, pose) }; cameraFor = nil }.ignoresSafeArea()
        }
        .photosPicker(isPresented: Binding(get: { libraryFor != nil }, set: { if !$0 && item == nil { libraryFor = nil } }), selection: $item, matching: .images)
        .onChange(of: item) { _, it in
            guard let it, let pose = libraryFor else { return }
            Task {
                if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { add(img, pose) }
                item = nil; libraryFor = nil
            }
        }
    }

    private func add(_ img: UIImage, _ pose: String) {
        guard let id = PhotoStore.save(img) else { Toast.shared.show(t("Couldn’t save the photo")); return }
        if let old = shots[pose], created.contains(old) { PhotoStore.delete(id: old); created.removeAll { $0 == old } }
        created.append(id)
        withAnimation(Pulse.spring) { shots[pose] = id }
        Native.haptic("success")
    }
    private func remove(_ pose: String) {
        if let old = shots[pose], created.contains(old) { PhotoStore.delete(id: old); created.removeAll { $0 == old } }
        withAnimation(Pulse.spring) { shots[pose] = nil }
    }
    private func cancel() { for id in created { PhotoStore.delete(id: id) }; dismiss() }
    private func save() {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        let date = existing?.date ?? f.string(from: Date())
        let id = existing?.id ?? String(UUID().uuidString.prefix(12)).lowercased()
        Task {
            var set: [String: Any] = ["id": id, "date": date, "shots": shots]
            if let w = existing?.weight { set["weight"] = w }
            else if let w: Double = await Core.shared.vm("photoWeight", Args.json(date)) { set["weight"] = w }
            // Old files replaced in an edit are removed by the engine (photoDelete).
            await Core.shared.act("savePhotoSet", Args.json(set))
            created = []
            Toast.shared.show(t("Photos saved"))
            dismiss()
        }
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    var done: (UIImage?) -> Void
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let c = UIImagePickerController()
        c.sourceType = .camera
        c.cameraDevice = .rear
        c.delegate = context.coordinator
        return c
    }
    func updateUIViewController(_ c: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coord { Coord(done: done) }
    final class Coord: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_ p: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { done(info[.originalImage] as? UIImage) }
        func imagePickerControllerDidCancel(_ p: UIImagePickerController) { done(nil) }
    }
}

struct PhotoViewer: View {
    let route: ViewerRoute
    @Environment(\.dismiss) private var dismiss
    @State private var scale = 1.0
    @State private var base = 1.0
    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            if let img = PhotoStore.image(id: route.id, thumb: false) {
                Image(uiImage: img).resizable().scaledToFit().scaleEffect(scale)
                    .gesture(MagnifyGesture().onChanged { v in scale = max(1, min(4, base * v.magnification)) }.onEnded { _ in base = scale })
                    .onTapGesture(count: 2) { withAnimation(Pulse.spring) { scale = scale > 1 ? 1 : 2; base = scale } }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            HStack {
                Text(route.title).font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark").font(.body.weight(.bold)).frame(width: 44, height: 44).background(.white.opacity(0.18), in: Circle()).foregroundStyle(.white) }
                    .accessibilityLabel(t("Close"))
            }.padding()
        }
    }
}

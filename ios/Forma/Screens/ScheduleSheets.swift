import SwiftUI

/// Skip today with a reason. The session moves to the next training day by default (nothing lost).
struct SkipSheet: View {
    let vm: SkipVM
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var note = ""
    @State private var move = true
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("Skip today?")).font(Typo.display(34)).displayCase()
                    Text("\(vm.session) · \(vm.dateText)").font(.subheadline).foregroundStyle(Pulse.dim)
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("Why are you skipping?")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                        ForEach(vm.reasons) { r in
                            let on = reason == r.id
                            Button {
                                Native.haptic("light")
                                withAnimation(Pulse.snappy) { reason = r.id }
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: r.icon).font(.body.weight(.semibold)).frame(width: 22)
                                    Text(r.label).font(.subheadline.weight(.bold)).lineLimit(1).minimumScaleFactor(0.8)
                                    Spacer(minLength: 0)
                                }
                                .padding(.horizontal, 14).frame(minHeight: 52)
                                .foregroundStyle(on ? Pulse.accentInk : Pulse.text)
                                .background { if on { RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Pulse.accent) } else { GlassSurface(radius: 18) } }
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("Note (optional)")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                    TextField(t("e.g. fever, work trip"), text: $note)
                        .padding(14).background { GlassSurface(radius: 16) }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("What happens to {s}?", ["s": vm.session])).font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                    choice(vm.moveTitle, vm.moveSub, on: move, best: true) { move = true }
                    choice(vm.dropTitle, vm.dropSub, on: !move) { move = false }
                }
                if reason == "sick" || reason == "pain" {
                    Label(reason == "sick" ? vm.sickNote : vm.painNote, systemImage: "exclamationmark.triangle.fill")
                        .font(.footnote.weight(.semibold)).foregroundStyle(Pulse.warn)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Pulse.warn.opacity(0.12), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
                Button {
                    Native.haptic("success")
                    store.act("skipToday", reason.isEmpty ? "other" : reason, note, move ? "move" : "drop")
                    Toast.shared.show(move ? t("Moved — nothing lost") : t("Skipped"))
                    dismiss()
                } label: { Text(t("Skip today")).frame(maxWidth: .infinity) }
                .buttonStyle(.primary)
                .disabled(reason.isEmpty)
            }
            .padding(20)
            .animation(Pulse.spring, value: reason)
        }
        .background { Aurora() }
    }
    private func choice(_ title: String, _ sub: String, on: Bool, best: Bool = false, _ tap: @escaping () -> Void) -> some View {
        Button { Native.haptic("light"); withAnimation(Pulse.snappy) { tap() } } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(title).font(.subheadline.weight(.bold))
                        if best { Text(t("BEST")).font(.caption2.weight(.heavy)).foregroundStyle(Pulse.accentText) }
                    }
                    Text(sub).font(.footnote).foregroundStyle(Pulse.dim).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                Image(systemName: on ? "largecircle.fill.circle" : "circle").font(.title2).foregroundStyle(on ? Pulse.accentText : Pulse.dim2)
            }
            .padding(14).foregroundStyle(Pulse.text)
            .background { GlassSurface(radius: 18) }
            .overlay { if on { RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Pulse.accentText, lineWidth: 2) } }
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Pick any training days — every week, or this week only.
struct TrainingDaysSheet: View {
    let vm: TrainingDaysVM
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var on: Set<Int> = []
    @State private var weekOnly = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("Training days")).font(Typo.display(34)).displayCase()
                    Text(t("Tap the days you go to the gym.")).font(.subheadline).foregroundStyle(Pulse.dim)
                }
                HStack(spacing: 6) {
                    ForEach(vm.week) { d in
                        let sel = on.contains(d.id)
                        Button {
                            Native.haptic("light")
                            withAnimation(.spring(response: 0.35, dampingFraction: 0.7)) { if sel { on.remove(d.id) } else { on.insert(d.id) } }
                        } label: {
                            VStack(spacing: 6) {
                                Text(d.short).font(.footnote.weight(.heavy)).lineLimit(1).minimumScaleFactor(0.7)
                                Image(systemName: sel ? "checkmark" : "moon.zzz").font(.caption.weight(.heavy)).opacity(sel ? 1 : 0.5)
                            }
                            .frame(maxWidth: .infinity, minHeight: 70)
                            .foregroundStyle(sel ? Pulse.accentInk : Pulse.dim)
                            .background { if sel { RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Pulse.accent) } else { GlassSurface(radius: 18) } }
                            .scaleEffect(sel ? 1 : 0.96)
                        }
                        .buttonStyle(PressStyle())
                        .accessibilityLabel(d.long).accessibilityAddTraits(sel ? .isSelected : [])
                    }
                }
                .environment(\.layoutDirection, .leftToRight)
                Card {
                    Text(t("{a} training · {b} rest", ["a": on.count, "b": 7 - on.count])).font(Typo.title(22)).contentTransition(.numericText())
                    HStack(spacing: 4) {
                        ForEach(vm.week) { d in Capsule().fill(on.contains(d.id) ? Pulse.accent : Pulse.fill).frame(height: 10) }
                    }
                    .environment(\.layoutDirection, .leftToRight).padding(.top, 10)
                    Text(hint).font(.footnote).foregroundStyle(Pulse.dim).padding(.top, 10)
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("Apply to")).font(.footnote.weight(.bold)).foregroundStyle(Pulse.dim)
                    Seg(options: [(false, t("Every week")), (true, t("This week only"))], value: $weekOnly)
                }
                Button {
                    Native.haptic("success")
                    store.act("setTrainingDays", Array(on).sorted(), weekOnly ? "week" : "always")
                    Toast.shared.show(t("Training days saved"))
                    dismiss()
                } label: { Text(t("Save training days")).frame(maxWidth: .infinity) }
                .buttonStyle(.primary)
                .disabled(on.count < 1)
            }
            .padding(20)
        }
        .background { Aurora() }
        .onAppear { on = Set(vm.week.filter { $0.on }.map(\.id)) }
    }
    private var hint: String {
        switch on.count {
        case 0: t("Pick at least one day.")
        case 1...2: t("Full-body sessions work best with 2–3 days.")
        case 3: t("3 days: full body, every muscle about 3× a week.")
        case 4: t("4 days: Upper / Lower. Back-to-back days are fine — upper and lower alternate.")
        default: t("5–6 days: more sessions, shorter each. Keep at least one full rest day.")
        }
    }
}

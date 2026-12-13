import SwiftUI

/// Animated exercise demo. TimelineView(.animation) redraws at the display's refresh rate (120 Hz on ProMotion).
struct AnimatedDemo: View {
    let anim: String
    let muscles: [String]
    var showLabel = true
    var compact = false
    @Environment(\.colorScheme) private var scheme
    @State private var paused = false
    @State private var speed = 1.0
    @State private var base = Date()
    @State private var offset = 0.0

    var body: some View {
        if let a = AnimLibrary.all[anim] {
            let r = FigureRenderer(anim: a, muscles: muscles, dark: scheme == .dark)
            ZStack(alignment: .top) {
                TimelineView(.animation(minimumInterval: nil, paused: paused)) { tl in
                    let time = offset + (paused ? 0 : tl.date.timeIntervalSince(base) * speed)
                    let s = Kin.sample(a, time)
                    ZStack(alignment: .top) {
                        Canvas(rendersAsynchronously: false) { g, size in
                            var gc = g
                            r.draw(&gc, size: size, time: time)
                        }
                        if showLabel, let label = s.label {
                            Text(t(label)).font(.footnote.weight(.semibold))
                                .padding(.horizontal, 14).padding(.vertical, 7)
                                .background(.ultraThinMaterial, in: Capsule())
                                .foregroundStyle(s.concentric ? Pulse.accent : Pulse.text)
                                .padding(.top, 10)
                                .animation(Pulse.snappy, value: label)
                        }
                    }
                }
                if !compact {
                    HStack(spacing: 8) {
                        Spacer()
                        Button { toggle() } label: { Image(systemName: paused ? "play.fill" : "pause.fill").frame(width: 40, height: 40) }
                            .accessibilityLabel(paused ? t("Play") : t("Pause"))
                        Button { setSpeed(speed == 1 ? 0.5 : 1) } label: { Text(speed == 1 ? "1×" : "½×").font(.subheadline.weight(.bold)).frame(width: 40, height: 40) }
                            .accessibilityLabel(t("Speed"))
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.white)
                    .background { Color.clear }
                    .padding(10)
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .labelStyle(.iconOnly)
                    .tint(.white)
                    .shadow(radius: 4)
                }
            }
            .aspectRatio(compact ? 16 / 10 : 4 / 3, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(t("Animated exercise demonstration"))
        } else {
            RoundedRectangle(cornerRadius: 20).fill(Pulse.card).aspectRatio(4 / 3, contentMode: .fit)
        }
    }

    private func toggle() {
        if paused { base = Date(); paused = false } else { offset += Date().timeIntervalSince(base) * speed; paused = true }
    }
    private func setSpeed(_ s: Double) {
        if !paused { offset += Date().timeIntervalSince(base) * speed; base = Date() }
        speed = s
    }
}

/// Static thumbnail (a mid-movement frame). Cheap: drawn once, no timeline.
struct AnimThumb: View {
    let anim: String
    var muscles: [String] = []
    var size: CGFloat = 56
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        Group {
            if let a = AnimLibrary.all[anim] {
                let r = FigureRenderer(anim: a, muscles: muscles, dark: scheme == .dark)
                let t0 = (a.frames.first?.t ?? 0) + (a.frames.count > 1 ? a.frames[1].t * 0.85 : 0)
                Canvas { g, sz in var gc = g; r.draw(&gc, size: sz, time: t0, pulse: false) }
            } else { Pulse.card }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityHidden(true)
    }
}

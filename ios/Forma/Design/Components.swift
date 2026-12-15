import Charts
import SwiftUI

// MARK: - Containers

struct Card<Content: View>: View {
    var style: Style = .plain
    var padding: CGFloat = 16
    @ViewBuilder var content: Content
    enum Style { case plain, hero, blue, outlined, warn }
    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(padding)
            .background { GlassSurface(radius: Pulse.radius, hero: style == .hero) }
            .overlay {
                if style == .outlined || style == .warn {
                    RoundedRectangle(cornerRadius: Pulse.radius, style: .continuous).strokeBorder(style == .warn ? Pulse.warn : Pulse.accent, lineWidth: 2)
                }
            }
            .foregroundStyle(style == .hero ? Pulse.heroText : Pulse.text)
    }
}

/// Frosted glass panel: blur material + tint + bright top edge + soft shadow.
struct GlassSurface: View {
    var radius: CGFloat = Pulse.radius
    var hero = false
    /// Live blur: only for things that float over scrolling content (tab bar), never for cards in a list.
    var blur = false
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        ZStack {
            if hero {
                shape.fill(Pulse.hero)
                shape.fill(RadialGradient(colors: [Pulse.accent.opacity(0.22), .clear], center: .bottomTrailing, startRadius: 0, endRadius: 260))
            } else {
                if blur { shape.fill(.regularMaterial) }
                shape.fill(Pulse.glass)
            }
        }
        .overlay(shape.strokeBorder(LinearGradient(colors: [hero ? Color.white.opacity(0.12) : Pulse.glassEdge, .clear], startPoint: .top, endPoint: .bottom), lineWidth: 1))
        .shadow(color: .black.opacity(scheme == .dark ? 0.22 : 0.05), radius: 8, y: 4)
    }
}

/// Soft drifting colour glows behind the glass (the "daylight").
struct Aurora: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var t = false
    var body: some View {
        GeometryReader { g in
            let w = g.size.width
            ZStack {
                Pulse.bg
                blob(Pulse.auroraLime, w * 0.95).offset(x: -w * 0.42 + (t ? 18 : -10), y: -g.size.height * 0.32 + (t ? 14 : -8))
                blob(Pulse.auroraSky, w * 1.0).offset(x: w * 0.45 + (t ? -16 : 10), y: -g.size.height * 0.02 + (t ? 10 : -12))
                blob(Pulse.auroraLilac, w * 0.9).offset(x: -w * 0.3 + (t ? 12 : -14), y: g.size.height * 0.36 + (t ? -10 : 12))
            }
            .frame(width: g.size.width, height: g.size.height)
            .drawingGroup()
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
    private func blob(_ c: Color, _ d: CGFloat) -> some View {
        Circle().fill(RadialGradient(colors: [c, c.opacity(0)], center: .center, startRadius: 0, endRadius: d * 0.5)).frame(width: d, height: d)
    }
}

struct SectionTitle: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(Typo.title(21)).displayCase().foregroundStyle(Pulse.text)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 22).padding(.bottom, 8).padding(.horizontal, 4)
            .accessibilityAddTraits(.isHeader)
    }
}

struct Eyebrow: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View { Text(text).font(.caption.weight(.bold)).textCase(.uppercase).tracking(0.8).foregroundStyle(Pulse.dim) }
}

// MARK: - Buttons

struct PulseButtonStyle: ButtonStyle {
    enum Kind { case primary, secondary, ink, ghost, danger, onHero }
    var kind: Kind = .secondary
    var small = false
    @Environment(\.isEnabled) private var enabled
    @Environment(\.pulseFullWidth) private var full
    init(kind: Kind = .secondary, small: Bool = false) { self.kind = kind; self.small = small }
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(maxWidth: full ? .infinity : nil)
            .font(small ? .subheadline.weight(.bold) : .body.weight(.bold))
            .padding(.horizontal, small ? 16 : 22)
            .frame(minHeight: small ? 40 : 56)
            .background(bg, in: Capsule())
            .foregroundStyle(fg)
            .opacity(enabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(Pulse.snappy, value: configuration.isPressed)
            .contentShape(Rectangle())
    }
    private var bg: Color {
        switch kind {
        case .primary: Pulse.primaryBg
        case .secondary: Pulse.fill
        case .ink: Pulse.accent
        case .ghost: .clear
        case .danger: Pulse.bad.opacity(0.14)
        case .onHero: Color.white.opacity(0.10)
        }
    }
    private var fg: Color {
        switch kind {
        case .primary: Pulse.primaryFg
        case .ink: Pulse.accentInk
        case .danger: Pulse.bad
        case .onHero: Pulse.heroText
        default: Pulse.text
        }
    }
}
extension ButtonStyle where Self == PulseButtonStyle {
    static var primary: PulseButtonStyle { PulseButtonStyle(kind: .primary) }
    static var secondary: PulseButtonStyle { PulseButtonStyle(kind: .secondary) }
    static var smallSecondary: PulseButtonStyle { PulseButtonStyle(kind: .secondary, small: true) }
    static var smallPrimary: PulseButtonStyle { PulseButtonStyle(kind: .primary, small: true) }
}

/// Press feedback for tappable cards / rows.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed ? 0.98 : 1).opacity(configuration.isPressed ? 0.9 : 1)
            .animation(Pulse.snappy, value: configuration.isPressed)
    }
}

struct Chip: View {
    let label: String
    var on = false
    var action: () -> Void
    var body: some View {
        Button(action: { Native.haptic("light"); action() }) {
            Text(label).font(.subheadline.weight(on ? .bold : .semibold))
                .padding(.horizontal, 14).frame(minHeight: 40)
                .background(on ? Pulse.accent : Pulse.fill, in: Capsule())
                .foregroundStyle(on ? Pulse.accentInk : Pulse.text)
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// A full-width selectable row (options in setup).
struct OptionRow: View {
    let title: String
    var hint: String? = nil
    let on: Bool
    var action: () -> Void
    var body: some View {
        Button(action: { Native.haptic("light"); action() }) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.body.weight(.semibold))
                    if let hint { Text(hint).font(.footnote).opacity(0.8) }
                }
                Spacer(minLength: 8)
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title3).symbolRenderingMode(.hierarchical)
            }
            .multilineTextAlignment(.leading)
            .padding(14)
            .background { if on { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Pulse.accent) } else { GlassSurface(radius: 20) } }
            .foregroundStyle(on ? Pulse.accentInk : Pulse.text)
        }
        .buttonStyle(PressStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Pill segmented control in Pulse style.
struct Seg<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var value: T
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 2) {
            ForEach(options.indices, id: \.self) { i in
                let (v, label) = options[i]
                Button {
                    withAnimation(Pulse.snappy) { value = v }
                    Native.haptic("light")
                } label: {
                    Text(label).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .foregroundStyle(value == v ? Pulse.accentInk : Pulse.text)
                        .background {
                            if value == v { Capsule().fill(Pulse.accent).matchedGeometryEffect(id: "seg", in: ns) }
                        }
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(value == v ? .isSelected : [])
            }
        }
        .padding(3)
        .background { GlassSurface(radius: 22) }
    }
}

struct Badge: View {
    let text: String
    var kind = "plain"
    var body: some View {
        Text(text).font(.caption.weight(.bold)).padding(.horizontal, 9).padding(.vertical, 5)
            .background(bg, in: Capsule()).foregroundStyle(fg)
    }
    private var bg: Color { switch kind { case "accent": Pulse.accentSoft; case "warn": Pulse.warn.opacity(0.16); case "bad": Pulse.bad.opacity(0.16); case "teal": Pulse.teal.opacity(0.16); default: Pulse.fill } }
    private var fg: Color { switch kind { case "accent": Pulse.accentText; case "warn": Pulse.warn; case "bad": Pulse.bad; case "teal": Pulse.teal; default: Pulse.dim } }
}

struct TierBadge: View {
    let rating: Rating
    var showWhy = false
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(rating.tier).font(Typo.number(14)).frame(width: 24, height: 24)
                .background(bg, in: RoundedRectangle(cornerRadius: 7, style: .continuous)).foregroundStyle(fg)
            if showWhy { Text(rating.why).font(.footnote).foregroundStyle(Pulse.dim) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(t("Muscle-building rating {r}", ["r": rating.tier]))
    }
    private var bg: Color { rating.tier == "S" ? Pulse.accent : rating.tier == "A" ? Pulse.accentSoft : Pulse.fill }
    private var fg: Color { rating.tier == "S" ? Pulse.accentInk : rating.tier == "A" ? Pulse.accentText : Pulse.dim }
}

/// Number stepper: − value +
struct NumStepper: View {
    @Binding var value: Double
    var step: Double = 1
    var range: ClosedRange<Double> = 0...999
    var format: (Double) -> String = { $0.truncatingRemainder(dividingBy: 1) == 0 ? String(Int($0)) : String(format: "%.1f", $0) }
    var body: some View {
        HStack(spacing: 6) {
            stepButton("minus", -step)
            Text(format(value)).font(Typo.numberSemi(20)).monospacedDigit().frame(minWidth: 62).environment(\.layoutDirection, .leftToRight)
                .contentTransition(.numericText(value: value))
            stepButton("plus", step)
        }
    }
    private func stepButton(_ icon: String, _ d: Double) -> some View {
        Button {
            withAnimation(Pulse.snappy) { value = min(range.upperBound, max(range.lowerBound, ((value + d) * 100).rounded() / 100)) }
            Native.haptic("light")
        } label: {
            Image(systemName: icon).font(.body.weight(.bold)).frame(width: 44, height: 44).background(Pulse.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).foregroundStyle(Pulse.text)
        .accessibilityLabel(icon == "minus" ? t("Decrease") : t("Increase"))
    }
}

struct Stat: View {
    let value: String
    let label: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(Typo.number(26)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).environment(\.layoutDirection, .leftToRight)
            Text(label).font(.caption.weight(.semibold)).foregroundStyle(Pulse.dim)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

struct Bullets: View {
    let items: [String]
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, s in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Circle().fill(Pulse.accentText).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                    Text(s).font(.subheadline).foregroundStyle(Pulse.text).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

/// Progress bar drawn with a scale transform (GPU only).
struct Bar: View {
    let value: Double
    var color: Color = Pulse.accent
    var body: some View {
        Capsule().fill(Pulse.fill).frame(height: 7)
            .overlay(alignment: .leading) {
                Capsule().fill(color).scaleEffect(x: max(0.001, min(1, value)), y: 1, anchor: .leading)
            }
            .clipShape(Capsule())
            .animation(Pulse.spring, value: value)
    }
}

struct Ring: View {
    let value: Double
    var size: CGFloat = 76
    var line: CGFloat = 10
    var color: Color = Pulse.accent
    var track: Color = Pulse.fill
    var label: String
    var sub: String? = nil
    var labelColor: Color = Pulse.text
    @State private var shown = 0.0
    var body: some View {
        ZStack {
            Circle().stroke(track, lineWidth: line)
            Circle().trim(from: 0, to: max(0.001, min(1, shown))).stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text(label).font(Typo.number(size * 0.28)).foregroundStyle(labelColor).contentTransition(.numericText())
                if let sub { Text(sub).font(.caption2.weight(.bold)).foregroundStyle(Pulse.dim) }
            }.environment(\.layoutDirection, .leftToRight)
        }
        .frame(width: size, height: size)
        .onAppear { withAnimation(.spring(response: 1.1, dampingFraction: 0.85).delay(0.15)) { shown = value } }
        .onChange(of: value) { _, v in withAnimation(Pulse.spring) { shown = v } }
    }
}

/// The main call to action: a pill with a light sweep and a breathing glow.
struct ShineButton: View {
    let title: String
    var icon = "play.fill"
    var action: () -> Void
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var sweep = false
    @State private var glow = false
    var body: some View {
        Button(action: { Native.haptic("medium"); action() }) {
            HStack(spacing: 10) {
                Image(systemName: icon).foregroundStyle(Pulse.primaryIcon)
                Text(title)
            }
            .font(.body.weight(.heavy))
            .frame(maxWidth: .infinity, minHeight: 58)
            .foregroundStyle(Pulse.primaryFg)
            .background {
                Capsule().fill(Pulse.primaryBg)
                    .overlay {
                        GeometryReader { g in
                            LinearGradient(colors: [.clear, Pulse.accent.opacity(0.45), .clear], startPoint: .leading, endPoint: .trailing)
                                .frame(width: 70).rotationEffect(.degrees(18))
                                .offset(x: sweep ? g.size.width + 80 : -120)
                        }
                        .clipShape(Capsule())
                    }
                    .background { Capsule().fill(Pulse.accent).blur(radius: 14).opacity(glow ? 0.45 : 0.08).padding(4) }
            }
        }
        .buttonStyle(PressStyle())
        .onAppear {
            guard !still else { return }
            withAnimation(.easeInOut(duration: 2.2).delay(0.8).repeatForever(autoreverses: false)) { sweep = true }
            withAnimation(.easeInOut(duration: 1.8).repeatForever(autoreverses: true)) { glow = true }
        }
    }
}

/// Small glass pill (info chips, icon buttons)
struct GlassPill<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        HStack(spacing: 6) { content }
            .font(.subheadline.weight(.bold))
            .padding(.horizontal, 12).frame(minHeight: 36)
            .background { GlassSurface(radius: 18) }
    }
}

/// Appear with a small rise + fade, staggered by index.
struct Rise: ViewModifier {
    var i: Int
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var still
    func body(content: Content) -> some View {
        content.opacity(on || still ? 1 : 0).offset(y: on || still ? 0 : 16)
            .onAppear { withAnimation(.spring(response: 0.6, dampingFraction: 0.85).delay(Double(i) * 0.06)) { on = true } }
    }
}
extension View { func rise(_ i: Int = 0) -> some View { modifier(Rise(i: i)) } }

/// Native line chart (Swift Charts).
struct TrendChart: View {
    struct P: Identifiable { let id: Int; let x: Date; let y: Double; let series: String }
    let points: [P]
    var body: some View {
        if points.filter({ $0.series == "a" }).count < 2 {
            Text(t("Not enough data yet — it fills in as you log.")).font(.footnote).foregroundStyle(Pulse.dim).padding(.vertical, 18)
        } else {
            Chart(points) { p in
                if p.series == "b" {
                    PointMark(x: .value("Date", p.x), y: .value("Value", p.y)).foregroundStyle(Pulse.dim2.opacity(0.7)).symbolSize(14)
                } else {
                    LineMark(x: .value("Date", p.x), y: .value("Value", p.y)).foregroundStyle(Pulse.accentText).lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round)).interpolationMethod(.catmullRom)
                }
            }
            .chartYScale(domain: .automatic(includesZero: false))
            .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in AxisValueLabel(format: .dateTime.day().month(.abbreviated)) } }
            .frame(height: 150)
            .environment(\.layoutDirection, .leftToRight)
        }
    }
    static func date(_ iso: String) -> Date {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        return f.date(from: iso) ?? Date()
    }
}

// MARK: - Toast

@MainActor
@Observable
final class Toast {
    static let shared = Toast()
    var message: String?
    private var task: Task<Void, Never>?
    func show(_ m: String) {
        task?.cancel()
        withAnimation(Pulse.spring) { message = m }
        task = Task { try? await Task.sleep(for: .seconds(2.2)); if !Task.isCancelled { withAnimation(Pulse.spring) { message = nil } } }
        UIAccessibility.post(notification: .announcement, argument: m)
    }
}

struct ToastHost: View {
    @State private var toast = Toast.shared
    var body: some View {
        VStack {
            if let m = toast.message {
                Text(m).font(.subheadline.weight(.bold)).padding(.horizontal, 18).padding(.vertical, 12)
                    .background(Pulse.text, in: Capsule()).foregroundStyle(Pulse.bg)
                    .shadow(color: .black.opacity(0.25), radius: 16, y: 6)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .padding(.top, 8)
            }
            Spacer()
        }
        .allowsHitTesting(false)
    }
}

extension Double {
    @MainActor var kgText: String { self == 0 ? t("Bodyweight") : (truncatingRemainder(dividingBy: 1) == 0 ? "\(Int(self)) kg" : String(format: "%.1f kg", self)) }
    var clean: String { truncatingRemainder(dividingBy: 1) == 0 ? String(Int(self)) : String(format: "%.1f", self) }
}

extension Optional {
    /// For engine arguments: the value, or JSON null.
    var orNull: Any { map { $0 as Any } ?? NSNull() }
}

extension EnvironmentValues {
    @Entry var pulseFullWidth = false
}
extension View {
    /// Stretch a Pulse-styled button across the available width.
    func fullWidth() -> some View { environment(\.pulseFullWidth, true).frame(maxWidth: .infinity) }
}

extension View {
    /// Liquid Glass for floating controls on iOS 26+, a quiet surface before that. (Glass is for controls, never content.)
    @ViewBuilder func controlGlass<S: Shape>(in shape: S) -> some View {
        if #available(iOS 26.0, *) { glassEffect(.regular.interactive(), in: shape) }
        else { background(Pulse.card, in: shape) }
    }
}

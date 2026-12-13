import SwiftUI
import UIKit

/// Pulse design system: dark-first, orange energy accent, condensed athletic display type.
/// Forma design tokens — "Signal": graphite surfaces, one volt accent, Apple system type.
/// (The enum keeps its old name so every screen picks the new system up from one place.)
enum Pulse {
    static func dyn(_ light: UInt32, _ dark: UInt32, _ la: CGFloat = 1, _ da: CGFloat = 1) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark, alpha: da) : UIColor(hex: light, alpha: la) })
    }
    // Surfaces
    static let bg = dyn(0xF3F3EF, 0x0B0C0A)
    static let card = dyn(0xFFFFFF, 0x161715)
    static let card2 = dyn(0xE8E8E3, 0x23241F)
    static let fill = dyn(0x0B0C0A, 0xFFFFFF, 0.055, 0.075)
    static let line = dyn(0x0B0C0A, 0xFFFFFF, 0.09, 0.09)
    // Text
    static let text = dyn(0x0B0C0A, 0xF3F4EF)
    static let dim = dyn(0x5B5D56, 0x9B9D95)
    static let dim2 = dyn(0x84867E, 0x6E7069)
    // Brand accent: volt. Always carries graphite text (15:1 contrast).
    static let accent = Color(UIColor(hex: 0xC8F135))
    static let accentInk = Color(UIColor(hex: 0x0B0C0A))
    /// Accent used as text/lines on surfaces (darker olive in light mode for contrast).
    static let accentText = dyn(0x4A6600, 0xC8F135)
    static let accentSoft = dyn(0x4A6600, 0xC8F135, 0.10, 0.13)
    // Hero surface: a graphite panel in both themes (the one "lit" object on a screen)
    static let hero = dyn(0x141512, 0x1C1E19)
    static let heroText = Color(UIColor(hex: 0xF3F4EF))
    // Information (nutrition) and status
    static let blue = dyn(0x2F5BD8, 0x6E96FF)
    static let blueInk = text
    static let good = dyn(0x15803D, 0x4ADE80)
    static let warn = dyn(0xB45309, 0xF5B841)
    static let bad = dyn(0xDC2626, 0xFF5A52)
    static let teal = dyn(0x0F766E, 0x2DD4BF)

    static let radius: CGFloat = 20
    static let spring = Animation.spring(response: 0.38, dampingFraction: 0.86)
    static let snappy = Animation.spring(response: 0.28, dampingFraction: 0.9)
}

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

/// Typography: Apple system fonts only (SF Pro, SF Arabic for Arabic) — native, legible, Dynamic Type.
/// Display text is bold capitals; numbers use tabular digits.
enum Typo {
    @MainActor static var arabic: Bool { L10n.store?.isArabic ?? false }
    @MainActor static func display(_ size: CGFloat) -> Font { .system(size: (size * 0.74).rounded(), weight: .bold) }
    @MainActor static func title(_ size: CGFloat = 22) -> Font { .system(size: (size * 0.86).rounded(), weight: .bold) }
    static func number(_ size: CGFloat) -> Font { .system(size: (size * 0.82).rounded(), weight: .bold).monospacedDigit() }
    static func numberSemi(_ size: CGFloat) -> Font { .system(size: (size * 0.86).rounded(), weight: .semibold).monospacedDigit() }
}

extension View {
    /// Display text: bold system grotesk in capitals with a little air (the "Ember" type Ian picked). Arabic has no case.
    @MainActor func displayCase() -> some View { textCase(Typo.arabic ? nil : .uppercase).tracking(Typo.arabic ? 0 : 0.3) }
}

import SwiftUI
import UIKit

/// Forma design tokens — "Daylight Glass": frosted glass cards over soft colour glows,
/// graphite + volt, huge tight numbers. Light and dark ("Night Glass") follow the system.
/// (The enum keeps its old name so every screen picks the new system up from one place.)
enum Pulse {
    static func dyn(_ light: UInt32, _ dark: UInt32, _ la: CGFloat = 1, _ da: CGFloat = 1) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark, alpha: da) : UIColor(hex: light, alpha: la) })
    }
    // Surfaces
    static let bg = dyn(0xEEF0EA, 0x0B0C0A)
    /// Glass tint laid over a blur material
    static let glass = dyn(0xFFFFFF, 0x1E201B, 0.70, 0.80)
    static let glassEdge = dyn(0xFFFFFF, 0xFFFFFF, 0.85, 0.09)
    static let card = dyn(0xFFFFFF, 0x1A1C18, 0.72, 0.85)
    static let card2 = dyn(0x0E100C, 0xFFFFFF, 0.06, 0.08)
    static let fill = dyn(0x0E100C, 0xFFFFFF, 0.06, 0.08)
    static let line = dyn(0x0E100C, 0xFFFFFF, 0.08, 0.09)
    // Text
    static let text = dyn(0x0E100C, 0xF2F4EE)
    static let dim = dyn(0x55594F, 0x9EA396)
    static let dim2 = dyn(0x7C8076, 0x6E7366)
    // Brand accent: volt. Always carries graphite text (15:1 contrast).
    static let accent = Color(UIColor(hex: 0xC8F135))
    static let accentInk = Color(UIColor(hex: 0x0B0C0A))
    /// Accent used as text/lines on surfaces (darker olive in light mode for contrast).
    static let accentText = dyn(0x4A6600, 0xC8F135)
    static let accentSoft = dyn(0x4A6600, 0xC8F135, 0.10, 0.13)
    /// Primary action: graphite pill with volt icon in light, volt pill in dark
    static let primaryBg = dyn(0x111210, 0xC8F135)
    static let primaryFg = dyn(0xF4F6EF, 0x0B0C0A)
    static let primaryIcon = dyn(0xC8F135, 0x0B0C0A)
    // Aurora glows behind the glass
    static let auroraLime = dyn(0xD9F99D, 0xC8F135, 1, 0.26)
    static let auroraSky = dyn(0xBAE6FD, 0x38BDF8, 1, 0.20)
    static let auroraLilac = dyn(0xE9D5FF, 0xA855F7, 1, 0.18)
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

    static let radius: CGFloat = 26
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
    @MainActor static func display(_ size: CGFloat) -> Font { .system(size: (size * 0.82).rounded(), weight: .black) }
    @MainActor static func title(_ size: CGFloat = 22) -> Font { .system(size: (size * 0.88).rounded(), weight: .heavy) }
    static func number(_ size: CGFloat) -> Font { .system(size: (size * 0.86).rounded(), weight: .heavy).monospacedDigit() }
    static func numberSemi(_ size: CGFloat) -> Font { .system(size: (size * 0.86).rounded(), weight: .semibold).monospacedDigit() }
}

extension View {
    /// Display text: heavy, tight, sentence case (Daylight Glass). Arabic keeps normal spacing.
    @MainActor func displayCase() -> some View { tracking(Typo.arabic ? 0 : -0.6) }
}

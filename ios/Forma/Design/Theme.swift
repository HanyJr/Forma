import SwiftUI
import UIKit

/// Pulse design system: dark-first, orange energy accent, condensed athletic display type.
enum Pulse {
    static func dyn(_ light: UInt32, _ dark: UInt32, _ la: CGFloat = 1, _ da: CGFloat = 1) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark, alpha: da) : UIColor(hex: light, alpha: la) })
    }
    static let bg = dyn(0xF4F3F1, 0x000000)
    static let card = dyn(0xFFFFFF, 0x1C1917)
    static let card2 = dyn(0xEDEBE8, 0x292524)
    static let fill = dyn(0x000000, 0xFFFFFF, 0.06, 0.08)
    static let line = dyn(0x000000, 0xFFFFFF, 0.08, 0.08)
    static let text = dyn(0x0C0A09, 0xF5F5F4)
    static let dim = dyn(0x57534E, 0xA8A29E)
    static let dim2 = dyn(0x78716C, 0x78716C)
    static let accent = Color(UIColor(hex: 0xFF6B2C))
    static let accentInk = Color(UIColor(hex: 0x0C0A09))
    static let accentText = dyn(0xC2410C, 0xFF8A55)
    static let accentSoft = dyn(0xFF6B2C, 0xFF6B2C, 0.12, 0.16)
    static let blue = Color(UIColor(hex: 0x3B82F6))
    static let blueInk = Color(UIColor(hex: 0x020617))
    static let good = dyn(0x15803D, 0x4ADE80)
    static let warn = dyn(0xB45309, 0xFBBF24)
    static let bad = dyn(0xDC2626, 0xF87171)
    static let teal = dyn(0x0F766E, 0x2DD4BF)

    static let radius: CGFloat = 22
    static let spring = Animation.spring(response: 0.38, dampingFraction: 0.86)
    static let snappy = Animation.spring(response: 0.28, dampingFraction: 0.9)
}

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

/// Typography. English headings use Barlow Condensed (uppercase, athletic); Arabic uses Cairo.
/// Body text is the system font (SF Pro / SF Arabic) for best legibility and Dynamic Type.
enum Typo {
    @MainActor static var arabic: Bool { L10n.store?.isArabic ?? false }
    @MainActor static func display(_ size: CGFloat) -> Font {
        arabic ? .custom("Cairo-Bold", size: size * 0.82, relativeTo: .largeTitle) : .custom("BarlowCondensed-ExtraBold", size: size, relativeTo: .largeTitle)
    }
    @MainActor static func title(_ size: CGFloat = 22) -> Font {
        arabic ? .custom("Cairo-Bold", size: size * 0.86, relativeTo: .title2) : .custom("BarlowCondensed-Bold", size: size, relativeTo: .title2)
    }
    static func number(_ size: CGFloat) -> Font { .custom("BarlowCondensed-ExtraBold", size: size, relativeTo: .title) }
    static func numberSemi(_ size: CGFloat) -> Font { .custom("BarlowCondensed-SemiBold", size: size, relativeTo: .body) }
}

extension View {
    /// English display text is uppercase; Arabic has no case.
    @MainActor func displayCase() -> some View { textCase(Typo.arabic ? nil : .uppercase) }
}

import SwiftUI

// Native port of the exercise-demo renderer (web/src/anim/figure.ts). Keyframes come from anims.json,
// generated from the same library at build time. Drawn with SwiftUI Canvas at the display's refresh rate.

// MARK: - Data

struct Solve: Decodable { let param: String; let joint: String; let y: Double; let lo: Double; let hi: Double }

/// A pose is a bag of numeric parameters (side or front view) plus a few non-numeric fields.
struct Pose: Decodable {
    var nums: [String: Double] = [:]
    var anchor: String?
    var solve: Solve?
    var solve2: Solve?
    init(nums: [String: Double], anchor: String?, solve: Solve?, solve2: Solve?) { self.nums = nums; self.anchor = anchor; self.solve = solve; self.solve2 = solve2 }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: AnyKey.self)
        for k in c.allKeys {
            switch k.stringValue {
            case "anchor": anchor = try c.decode(String.self, forKey: k)
            case "solve": solve = try c.decode(Solve.self, forKey: k)
            case "solve2": solve2 = try c.decode(Solve.self, forKey: k)
            default: if let v = try? c.decode(Double.self, forKey: k) { nums[k.stringValue] = v }
            }
        }
    }
    subscript(_ k: String) -> Double? { nums[k] }
    func n(_ k: String, _ d: Double = 0) -> Double { nums[k] ?? d }
}

struct AnyKey: CodingKey {
    var stringValue: String; var intValue: Int?
    init?(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { self.stringValue = String(intValue); self.intValue = intValue }
}

struct Keyframe: Decodable { let pose: Pose; let t: Double; let label: String?; let ease: String?; let con: Bool? }

struct Prop: Decodable {
    let kind: String
    let x, y, w, h, angle, dx, dy, back, backH: Double?
    let at, to, handle, a, b: String?
    let plates, ez, vertical: Bool?
    let side: Double?
    let from: [Double]?
}

struct FigureAnimation: Decodable {
    let view: String
    let frames: [Keyframe]
    let props: [Prop]?
    let floorY: Double?
    let bounds: [Double]?
    var total: Double { frames.reduce(0) { $0 + $1.t } }
}

enum AnimLibrary {
    static let all: [String: FigureAnimation] = {
        guard let url = Bundle.main.url(forResource: "anims", withExtension: "json"), let d = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: FigureAnimation].self, from: d)) ?? [:]
    }()
}

// MARK: - Kinematics

typealias P2 = CGPoint
let SEG: [String: Double] = ["torso": 54, "neck": 9, "head": 11, "thigh": 45, "shin": 43, "foot": 16, "upper": 31, "fore": 28]
private func rad(_ d: Double) -> Double { d * .pi / 180 }
private func dir(_ a: Double, _ len: Double) -> P2 { P2(x: cos(rad(a)) * len, y: sin(rad(a)) * len) }
private func add(_ a: P2, _ b: P2) -> P2 { P2(x: a.x + b.x, y: a.y + b.y) }
private func lerp2(_ a: P2, _ b: P2, _ k: Double) -> P2 { P2(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k) }

struct Joints {
    var p: [String: P2] = [:]
    subscript(_ k: String) -> P2 { get { p[k] ?? .zero } set { p[k] = newValue } }
}

enum Kin {
    static func fk(_ pose: Pose) -> Joints {
        var q = pose
        if let line = q["line"] {
            let v = q.n("torso") + 180 + line
            q.nums["thigh"] = v; q.nums["shin"] = v; q.nums["thigh2"] = v; q.nums["shin2"] = v
        }
        var j = Joints()
        j["hip"] = .zero
        j["knee"] = add(j["hip"], dir(q.n("thigh"), SEG["thigh"]!))
        j["ankle"] = add(j["knee"], dir(q.n("shin"), SEG["shin"]!))
        j["toe"] = add(j["ankle"], dir(q["foot"] ?? -20, SEG["foot"]!))
        j["knee2"] = add(j["hip"], dir(q["thigh2"] ?? q.n("thigh"), SEG["thigh"]!))
        j["ankle2"] = add(j["knee2"], dir(q["shin2"] ?? q.n("shin"), SEG["shin"]!))
        j["toe2"] = add(j["ankle2"], dir(q["foot2"] ?? q["foot"] ?? -20, SEG["foot"]!))
        j["shoulder"] = add(j["hip"], dir(q.n("torso"), SEG["torso"]!))
        j["head"] = add(j["shoulder"], dir(q["neck"] ?? q.n("torso"), SEG["neck"]! + SEG["head"]!))
        j["elbow"] = add(j["shoulder"], dir(q.n("upper"), SEG["upper"]!))
        j["wrist"] = add(j["elbow"], dir(q.n("fore"), SEG["fore"]!))
        j["elbow2"] = add(j["shoulder"], dir(q["upper2"] ?? q.n("upper"), SEG["upper"]!))
        j["wrist2"] = add(j["elbow2"], dir(q["fore2"] ?? q.n("fore"), SEG["fore"]!))
        let a = j[q.anchor ?? "ankle"]
        let dx = q.n("ax") - a.x, dy = q.n("ay") - a.y
        for k in j.p.keys { j.p[k] = P2(x: j.p[k]!.x + dx, y: j.p[k]!.y + dy) }
        let w = q["ik2w"] ?? 0
        if w > 0, let tx0 = q["ik2x"], let ty0 = q["ik2y"] {
            let hip = j["hip"]
            let tx = tx0 - hip.x, ty = ty0 - hip.y
            let l1 = SEG["thigh"]!, l2 = SEG["shin"]!
            let d = min(hypot(tx, ty), l1 + l2 - 0.01)
            let base = atan2(ty, tx)
            let ang = acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
            let kneeA = base + ang
            let knee = P2(x: hip.x + cos(kneeA) * l1, y: hip.y + sin(kneeA) * l1)
            let ankle = P2(x: hip.x + cos(base) * d, y: hip.y + sin(base) * d)
            j["knee2"] = lerp2(j["knee2"], knee, w)
            j["ankle2"] = lerp2(j["ankle2"], ankle, w)
            j["toe2"] = add(j["ankle2"], dir(q["foot2"] ?? q["foot"] ?? -20, SEG["foot"]!))
        }
        return j
    }

    static func applySolve(_ p: Pose, _ s: Solve) -> Pose {
        var lo = s.lo, hi = s.hi
        func f(_ v: Double) -> Double { var q = p; q.nums[s.param] = v; return fk(q)[s.joint].y - s.y }
        var flo = f(lo)
        for _ in 0..<40 {
            let mid = (lo + hi) / 2, fm = f(mid)
            if (fm < 0) == (flo < 0) { lo = mid; flo = fm } else { hi = mid }
        }
        var q = p; q.nums[s.param] = (lo + hi) / 2
        return q
    }

    static func solve(_ p: Pose) -> Joints {
        var q = p
        if let s = q.solve { q = applySolve(q, s) }
        if let s = q.solve2 { q = applySolve(q, s) }
        return fk(q)
    }

    static func ease(_ name: String?, _ t: Double) -> Double {
        switch name ?? "inout" {
        case "out": return 1 - (1 - t) * (1 - t)
        case "in": return t * t
        case "linear": return t
        default: return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2
        }
    }

    struct Sample { let pose: Pose; let label: String?; let concentric: Bool }
    static func sample(_ a: FigureAnimation, _ time: Double) -> Sample {
        let total = a.total
        guard total > 0, !a.frames.isEmpty else { return Sample(pose: a.frames.first?.pose ?? Pose(nums: [:], anchor: nil, solve: nil, solve2: nil), label: nil, concentric: false) }
        var t = (time.truncatingRemainder(dividingBy: total) + total).truncatingRemainder(dividingBy: total)
        let fr = a.frames
        for i in 0..<fr.count {
            if t <= fr[i].t {
                let prev = fr[(i - 1 + fr.count) % fr.count]
                let k = fr[i].t == 0 ? 1 : t / fr[i].t
                let e = ease(fr[i].ease, k)
                var out = fr[i].pose
                for (key, vb) in fr[i].pose.nums { if let va = prev.pose.nums[key] { out.nums[key] = va + (vb - va) * e } }
                return Sample(pose: out, label: fr[i].label ?? prev.label, concentric: fr[i].con ?? false)
            }
            t -= fr[i].t
        }
        return Sample(pose: fr[0].pose, label: fr[0].label, concentric: false)
    }
}

// MARK: - Theme

struct FigureTheme {
    let bg, bg2, floor, floorLine, body, bodyFar, skin, accent, accent2, metal, plate, pill, prop, prop2: Color
    let bodyRGB: (Double, Double, Double), skinRGB: (Double, Double, Double), accentRGB: (Double, Double, Double)
    static let dark = FigureTheme(bg: .init(hex: 0x0C0A09), bg2: .init(hex: 0x1C1917), floor: .white.opacity(0.06), floorLine: .white.opacity(0.16), body: .init(hex: 0xE7E5E4), bodyFar: .init(hex: 0x78716C), skin: .init(hex: 0xD6D3D1), accent: .init(hex: 0xFF6B2C), accent2: .init(hex: 0x60A5FA), metal: .init(hex: 0xA8A29E), plate: .init(hex: 0x44403C), pill: .black.opacity(0.55), prop: .init(hex: 0x292524), prop2: .init(hex: 0x44403C), bodyRGB: (231, 229, 228), skinRGB: (214, 211, 209), accentRGB: (255, 107, 44))
    static let light = FigureTheme(bg: .init(hex: 0xF4F3F1), bg2: .white, floor: .black.opacity(0.06), floorLine: .black.opacity(0.14), body: .init(hex: 0x292524), bodyFar: .init(hex: 0xA8A29E), skin: .init(hex: 0x44403C), accent: .init(hex: 0xF25A16), accent2: .init(hex: 0x2563EB), metal: .init(hex: 0x8A847E), plate: .init(hex: 0x292524), pill: .white.opacity(0.9), prop: .init(hex: 0xD6D3D1), prop2: .init(hex: 0xC4BFBA), bodyRGB: (41, 37, 36), skinRGB: (68, 64, 60), accentRGB: (242, 90, 22))
    func mixBody(_ k: Double, skin: Bool = false) -> Color {
        let a = skin ? skinRGB : bodyRGB
        return Color(red: (a.0 + (accentRGB.0 - a.0) * k) / 255, green: (a.1 + (accentRGB.1 - a.1) * k) / 255, blue: (a.2 + (accentRGB.2 - a.2) * k) / 255)
    }
}

extension Color {
    init(hex: UInt32) { self.init(UIColor(hex: hex)) }
}

let MUSCLE_SEGMENTS: [String: [String]] = [
    "chest": ["torsoFront"], "back": ["torsoBack"], "lats": ["torsoBack"], "traps": ["neck"], "frontDelts": ["shoulder"],
    "sideDelts": ["shoulder"], "rearDelts": ["shoulder"], "biceps": ["upper"], "triceps": ["upper"], "forearms": ["fore"],
    "quads": ["thigh"], "hamstrings": ["thigh"], "glutes": ["hip"], "calves": ["shin"], "abs": ["torsoFront"],
    "obliques": ["torsoFront"], "lowerBack": ["torsoBack"], "adductors": ["thigh"],
]

// MARK: - Renderer

struct FigureRenderer {
    let anim: FigureAnimation
    let active: Set<String>
    let theme: FigureTheme

    init(anim: FigureAnimation, muscles: [String], dark: Bool) {
        self.anim = anim
        self.active = Set(muscles.flatMap { MUSCLE_SEGMENTS[$0] ?? [] })
        self.theme = dark ? .dark : .light
    }

    /// Draws one frame. Returns the label to show for this moment of the rep.
    @discardableResult
    func draw(_ g: inout GraphicsContext, size: CGSize, time: Double, pulse: Bool = true, background: Bool = true) -> (label: String?, concentric: Bool) {
        let s = Kin.sample(anim, time)
        let w = size.width, h = size.height
        let b = anim.bounds ?? [-110, -10, 110, 200]
        let scale = min(w / (b[2] - b[0]), (h * 0.8) / (b[3] - b[1]))
        let ox = w / 2 - ((b[0] + b[2]) / 2) * scale
        let oy = h * 0.95 + b[1] * scale
        let X = { (x: Double) in ox + x * scale }
        let Y = { (y: Double) in oy - y * scale }
        let pt = { (p: P2) in CGPoint(x: X(p.x), y: Y(p.y)) }

        if background {
            g.fill(Path(CGRect(origin: .zero, size: size)), with: .radialGradient(Gradient(colors: [theme.bg2, theme.bg]), center: CGPoint(x: w / 2, y: h * 0.47), startRadius: 10, endRadius: max(w, h) * 0.75))
        }
        // floor
        let fy = Y(anim.floorY ?? 0)
        var floor = Path()
        for i in -12...12 {
            floor.move(to: CGPoint(x: w / 2 + Double(i) * 26 * (scale / 1.6), y: fy))
            floor.addLine(to: CGPoint(x: w / 2 + Double(i) * 60 * (scale / 1.6), y: h))
        }
        g.stroke(floor, with: .color(theme.floor), lineWidth: 1)
        var fl = Path(); fl.move(to: CGPoint(x: 0, y: fy)); fl.addLine(to: CGPoint(x: w, y: fy))
        g.stroke(fl, with: .color(theme.floorLine), lineWidth: 1)

        let intensity = !pulse ? 1 : (s.concentric ? 1 : 0.55)
        let props = anim.props ?? []

        if anim.view == "side" {
            let j = Kin.solve(s.pose)
            let minX = min(j["toe"].x, j["ankle"].x, j["toe2"].x, j["hip"].x)
            let maxX = max(j["toe"].x, j["ankle"].x, j["toe2"].x, j["hip"].x, j["head"].x)
            let rx = ((maxX - minX) / 2 + 18) * scale, ry = 5 * scale
            g.fill(Path(ellipseIn: CGRect(x: X((minX + maxX) / 2) - rx, y: fy + 3 - ry, width: rx * 2, height: ry * 2)), with: .color(.black.opacity(0.18)))

            staticProps(&g, props, j, X, Y, scale, back: true)
            limb(&g, pt(j["hip"]), pt(j["knee2"]), 12 * scale, theme.bodyFar)
            limb(&g, pt(j["knee2"]), pt(j["ankle2"]), 10 * scale, theme.bodyFar)
            limb(&g, pt(j["ankle2"]), pt(j["toe2"]), 6 * scale, theme.bodyFar)
            limb(&g, pt(j["shoulder"]), pt(j["elbow2"]), 9 * scale, theme.bodyFar)
            limb(&g, pt(j["elbow2"]), pt(j["wrist2"]), 7.5 * scale, theme.bodyFar)
            jointProps(&g, props, j, X, Y, scale, near: false)

            torso(&g, j, X, Y, front: active.contains("torsoFront") ? intensity : 0, back: active.contains("torsoBack") ? intensity : 0)
            limb(&g, pt(j["shoulder"]), pt(lerp2(j["shoulder"], j["head"], 0.45)), 8 * scale, active.contains("neck") ? theme.mixBody(intensity) : theme.body)
            g.fill(Path(ellipseIn: circle(pt(j["head"]), SEG["head"]! * scale)), with: .color(theme.skin))
            if active.contains("hip") { g.fill(Path(ellipseIn: circle(pt(j["hip"]), 14 * scale)), with: .color(theme.accent.opacity(0.5 * intensity))) }

            limb(&g, pt(j["hip"]), pt(j["knee"]), 13 * scale, active.contains("thigh") ? theme.mixBody(intensity) : theme.body)
            limb(&g, pt(j["knee"]), pt(j["ankle"]), 10.5 * scale, active.contains("shin") ? theme.mixBody(intensity) : theme.body)
            limb(&g, pt(j["ankle"]), pt(j["toe"]), 6.5 * scale, theme.skin)
            if active.contains("shoulder") { g.fill(Path(ellipseIn: circle(pt(j["shoulder"]), 11 * scale)), with: .color(theme.accent.opacity(0.65 * intensity))) }
            limb(&g, pt(j["shoulder"]), pt(j["elbow"]), 9.5 * scale, active.contains("upper") ? theme.mixBody(intensity) : theme.body)
            limb(&g, pt(j["elbow"]), pt(j["wrist"]), 8 * scale, active.contains("fore") ? theme.mixBody(intensity, skin: true) : theme.skin)
            jointProps(&g, props, j, X, Y, scale, near: true)
            staticProps(&g, props, j, X, Y, scale, back: false)
        } else {
            front(&g, s.pose, props, X, Y, scale, intensity)
        }
        return (s.label, s.concentric)
    }

    private func circle(_ c: CGPoint, _ r: Double) -> CGRect { CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2) }

    private func limb(_ g: inout GraphicsContext, _ a: CGPoint, _ b: CGPoint, _ width: Double, _ color: Color) {
        var p = Path(); p.move(to: a); p.addLine(to: b)
        g.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: .round))
    }

    private func roundRect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ r: Double) -> Path {
        Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: max(0, min(r, w / 2, h / 2)))
    }

    private func torso(_ g: inout GraphicsContext, _ j: Joints, _ X: (Double) -> Double, _ Y: (Double) -> Double, front: Double, back: Double) {
        let hp = j["hip"], sh = j["shoulder"]
        let ang = atan2(sh.y - hp.y, sh.x - hp.x)
        let fx = sin(ang), fy = -cos(ang)
        let wHip = 12.0, wSh = 15.0, chest = 5.0
        let pts = [
            P2(x: hp.x + fx * wHip, y: hp.y + fy * wHip),
            P2(x: sh.x + fx * (wSh + chest) * 0.85, y: sh.y + fy * (wSh + chest) * 0.85),
            P2(x: sh.x - fx * wSh * 0.75, y: sh.y - fy * wSh * 0.75),
            P2(x: hp.x - fx * wHip * 1.05, y: hp.y - fy * wHip * 1.05),
        ]
        var p = Path()
        p.move(to: CGPoint(x: X(pts[0].x), y: Y(pts[0].y)))
        let all = pts + [pts[0]]
        for i in 0..<(all.count - 1) {
            let m = lerp2(all[i], all[i + 1], 0.5)
            p.addQuadCurve(to: CGPoint(x: X(m.x), y: Y(m.y)), control: CGPoint(x: X(all[i].x), y: Y(all[i].y)))
        }
        p.closeSubpath()
        g.fill(p, with: .color(theme.body))
        func paint(_ side: Double, _ k: Double) {
            guard k > 0 else { return }
            let a1 = lerp2(hp, sh, side == 1 ? 0.35 : 0.2), a2 = lerp2(hp, sh, 0.92)
            var q = Path()
            q.move(to: CGPoint(x: X(a1.x + fx * side * 2), y: Y(a1.y + fy * side * 2)))
            q.addLine(to: CGPoint(x: X(a2.x + fx * side * 2), y: Y(a2.y + fy * side * 2)))
            q.addLine(to: CGPoint(x: X(a2.x + fx * side * 14), y: Y(a2.y + fy * side * 14)))
            q.addLine(to: CGPoint(x: X(a1.x + fx * side * 11), y: Y(a1.y + fy * side * 11)))
            q.closeSubpath()
            g.fill(q, with: .color(theme.accent.opacity(0.85 * k)))
        }
        paint(1, front)
        paint(-1, back)
    }

    private func line(_ g: inout GraphicsContext, _ a: CGPoint, _ b: CGPoint, _ color: Color, _ width: Double, cap: CGLineCap = .butt) {
        var p = Path(); p.move(to: a); p.addLine(to: b)
        g.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: cap))
    }

    private func staticProps(_ g: inout GraphicsContext, _ props: [Prop], _ j: Joints, _ X: (Double) -> Double, _ Y: (Double) -> Double, _ scale: Double, back: Bool) {
        for p in props {
            if back {
                switch p.kind {
                case "bench":
                    let x = p.x ?? 0, y = p.y ?? 0, w = p.w ?? 60
                    var c = g
                    c.translateBy(x: X(x), y: Y(y))
                    c.rotate(by: .degrees(-(p.angle ?? 0)))
                    c.fill(roundRect(-w * scale / 2, -7 * scale, w * scale, 9 * scale, 4 * scale), with: .color(theme.prop))
                    line(&g, CGPoint(x: X(x), y: Y(y - 4)), CGPoint(x: X(x), y: Y(0)), theme.prop2, 4 * scale)
                    if (p.angle ?? 0) != 0 { line(&g, CGPoint(x: X(x - w * 0.35), y: Y(y - 4)), CGPoint(x: X(x - w * 0.35), y: Y(0)), theme.prop2, 4 * scale) }
                case "box":
                    g.fill(roundRect(X(p.x ?? 0), Y((p.y ?? 0) + (p.h ?? 0)), (p.w ?? 0) * scale, (p.h ?? 0) * scale, 3 * scale), with: .color(theme.prop))
                case "seat":
                    let x = p.x ?? 0, y = p.y ?? 0, w = p.w ?? 40
                    g.fill(roundRect(X(x - w / 2), Y(y + 2), w * scale, 8 * scale, 4 * scale), with: .color(theme.prop))
                    line(&g, CGPoint(x: X(x), y: Y(y - 6)), CGPoint(x: X(x), y: Y(0)), theme.prop2, 4 * scale)
                    if let bk = p.back {
                        let bx = x - w / 2
                        let d = dir(bk, p.backH ?? 60)
                        line(&g, CGPoint(x: X(bx), y: Y(y)), CGPoint(x: X(bx + d.x), y: Y(y + d.y)), theme.prop, 9 * scale, cap: .round)
                    }
                case "pullbar":
                    let x = p.x ?? 0, y = p.y ?? 0
                    line(&g, CGPoint(x: X(x - 40), y: Y(y)), CGPoint(x: X(x + 40), y: Y(y)), theme.metal, 4 * scale, cap: .round)
                    line(&g, CGPoint(x: X(x + 40), y: Y(y)), CGPoint(x: X(x + 40), y: Y(0)), theme.prop2, 5 * scale, cap: .round)
                case "post":
                    line(&g, CGPoint(x: X(p.x ?? 0), y: Y(0)), CGPoint(x: X(p.x ?? 0), y: Y(p.h ?? 0)), theme.prop2, 7 * scale)
                case "cable":
                    guard let f = p.from, f.count == 2, let toName = p.to else { break }
                    let to = j[toName]
                    line(&g, CGPoint(x: X(f[0]), y: Y(f[1])), CGPoint(x: X(to.x), y: Y(to.y)), theme.metal, 1.5 * scale)
                    g.fill(Path(ellipseIn: circle(CGPoint(x: X(f[0]), y: Y(f[1])), 4 * scale)), with: .color(theme.metal))
                    let sx = f[0] + 6 * (f[0] == 0 ? 1 : (f[0] > 0 ? 1 : -1))
                    line(&g, CGPoint(x: X(sx), y: Y(0)), CGPoint(x: X(sx), y: Y(max(f[1] + 10, 150))), theme.prop2, 7 * scale)
                default: break
                }
            } else if p.kind == "band", let a = p.a, let b = p.b {
                line(&g, CGPoint(x: X(j[a].x), y: Y(j[a].y)), CGPoint(x: X(j[b].x), y: Y(j[b].y)), theme.accent2, 3 * scale)
            }
        }
    }

    private func jointProps(_ g: inout GraphicsContext, _ props: [Prop], _ j: Joints, _ X: (Double) -> Double, _ Y: (Double) -> Double, _ scale: Double, near: Bool) {
        for p in props {
            switch p.kind {
            case "dumbbell":
                guard let at = p.at else { continue }
                let isFar = at.hasSuffix("2")
                if near == isFar { continue }
                let pt = j[at]
                if p.vertical == true {
                    g.fill(roundRect(X(pt.x) - 3 * scale, Y(pt.y + 11), 6 * scale, 22 * scale, 2 * scale), with: .color(theme.metal))
                    g.fill(roundRect(X(pt.x) - 7 * scale, Y(pt.y + 14), 14 * scale, 6 * scale, 2 * scale), with: .color(theme.plate))
                    g.fill(roundRect(X(pt.x) - 7 * scale, Y(pt.y - 8), 14 * scale, 6 * scale, 2 * scale), with: .color(theme.plate))
                } else {
                    let c = Path(ellipseIn: circle(CGPoint(x: X(pt.x), y: Y(pt.y)), 8.5 * scale))
                    g.fill(c, with: .color(theme.plate))
                    g.stroke(c, with: .color(theme.metal), lineWidth: 2 * scale)
                }
            case "kettle" where near:
                guard let at = p.at else { continue }
                let pt = j[at]
                let c = Path(ellipseIn: circle(CGPoint(x: X(pt.x + 4), y: Y(pt.y - 6)), 9 * scale))
                g.fill(c, with: .color(theme.plate)); g.stroke(c, with: .color(theme.metal), lineWidth: 2 * scale)
            case "bar" where near, "barOn" where near:
                guard let at = p.at else { continue }
                let base = j[at]
                let x = base.x + (p.kind == "barOn" ? (p.dx ?? 0) : 0), y = base.y + (p.kind == "barOn" ? (p.dy ?? 0) : 0)
                let c = CGPoint(x: X(x), y: Y(y))
                if p.plates != false {
                    let outer = Path(ellipseIn: circle(c, 21 * scale))
                    g.fill(outer, with: .color(theme.plate)); g.stroke(outer, with: .color(theme.metal), lineWidth: 2 * scale)
                    g.stroke(Path(ellipseIn: circle(c, 13 * scale)), with: .color(theme.metal), lineWidth: 2 * scale)
                }
                g.fill(Path(ellipseIn: circle(c, 3.5 * scale)), with: .color(theme.metal))
            case "pad" where near:
                guard let at = p.at else { continue }
                let pt = j[at]
                g.fill(Path(ellipseIn: circle(CGPoint(x: X(pt.x), y: Y(pt.y)), 7 * scale)), with: .color(theme.prop))
            case "sled" where near:
                guard let at = p.at else { continue }
                let pt = j[at]
                var c = g
                c.translateBy(x: X(pt.x + 4), y: Y(pt.y))
                c.rotate(by: .degrees(-(p.angle ?? 0)))
                c.fill(roundRect(-3 * scale, -26 * scale, 8 * scale, 52 * scale, 3 * scale), with: .color(theme.prop))
            case "cable" where near && p.handle != nil:
                guard let to = p.to else { continue }
                let pt = j[to]
                g.fill(Path(ellipseIn: circle(CGPoint(x: X(pt.x), y: Y(pt.y)), 3.5 * scale)), with: .color(theme.metal))
            default: break
            }
        }
    }

    private func front(_ g0: inout GraphicsContext, _ p: Pose, _ props: [Prop], _ X: (Double) -> Double, _ Y: (Double) -> Double, _ S: Double, _ intensity: Double) {
        var g = g0
        g.translateBy(x: X(p.n("cx")), y: Y(p.n("cy", 95)))
        g.rotate(by: .degrees(-p.n("tilt")))
        let torsoLen = SEG["torso"]! * (1 - 0.55 * p.n("lean"))
        let shW = 21.0, hipW = 12.0
        let legBend = p.n("squat")
        let thighL = SEG["thigh"]! * (1 - 0.35 * legBend), shinL = SEG["shin"]!
        func col(_ seg: String, skin: Bool = false) -> Color { active.contains(seg) ? theme.mixBody(intensity, skin: skin) : (skin ? theme.skin : theme.body) }
        let spread = p.n("legSpread")
        for side in [-1.0, 1.0] {
            let hx = side * hipW * 0.8
            let kx = hx + side * (6 * legBend + 10 * spread)
            line(&g, CGPoint(x: hx * S, y: 0), CGPoint(x: kx * S, y: thighL * S), col("thigh"), 13 * S, cap: .round)
            line(&g, CGPoint(x: kx * S, y: thighL * S), CGPoint(x: (hx + side * 22 * spread) * S, y: (thighL + shinL - 3 * spread) * S), col("shin"), 10.5 * S, cap: .round)
        }
        var tp = Path()
        tp.move(to: CGPoint(x: -hipW * S, y: 0))
        tp.addQuadCurve(to: CGPoint(x: -shW * S, y: -torsoLen * S), control: CGPoint(x: -shW * 1.05 * S, y: -torsoLen * 0.55 * S))
        tp.addLine(to: CGPoint(x: shW * S, y: -torsoLen * S))
        tp.addQuadCurve(to: CGPoint(x: hipW * S, y: 0), control: CGPoint(x: shW * 1.05 * S, y: -torsoLen * 0.55 * S))
        tp.closeSubpath()
        g.fill(tp, with: .color(theme.body))
        if active.contains("torsoFront") || active.contains("torsoBack") {
            var e = Path()
            e.addEllipse(in: CGRect(x: -16 * S, y: (-torsoLen * 0.78 - 6) * S, width: 16 * S, height: 12 * S))
            e.addEllipse(in: CGRect(x: 0, y: (-torsoLen * 0.78 - 6) * S, width: 16 * S, height: 12 * S))
            g.fill(e, with: .color(theme.accent.opacity(0.7 * intensity)))
        }
        g.fill(Path(ellipseIn: circle(CGPoint(x: 0, y: -(torsoLen + SEG["neck"]! + SEG["head"]! * 0.8) * S), SEG["head"]! * S)), with: .color(theme.skin))
        var bandL: CGPoint?, bandR: CGPoint?
        for side in [-1.0, 1.0] {
            let ab = side == -1 ? p.n("armL", 6) : p.n("armR", 6)
            let fb = side == -1 ? p.n("foreL") : p.n("foreR")
            let hz = rad((side == -1 ? p["horizL"] : p["horizR"]) ?? p.n("reach") * 90)
            let sx = side * shW, sy = -torsoLen + 4
            let a = rad(-90 + ab)
            let ex = sx + side * cos(a) * cos(hz) * SEG["upper"]!
            let ey = sy - sin(a) * SEG["upper"]!
            let a2 = a + rad(fb)
            let wx = ex + side * cos(a2) * cos(hz) * SEG["fore"]!
            let wy = ey - sin(a2) * SEG["fore"]!
            if active.contains("shoulder") { g.fill(Path(ellipseIn: circle(CGPoint(x: sx * S, y: sy * S), 11 * S)), with: .color(theme.accent.opacity(0.7 * intensity))) }
            line(&g, CGPoint(x: sx * S, y: sy * S), CGPoint(x: ex * S, y: ey * S), col("upper"), 9.5 * S, cap: .round)
            line(&g, CGPoint(x: ex * S, y: ey * S), CGPoint(x: wx * S, y: wy * S), theme.skin, 8 * S, cap: .round)
            for pr in props {
                if (pr.kind == "dumbbell" || pr.kind == "cable"), let ps = pr.side, ps != side { continue }
                if pr.kind == "dumbbell" {
                    var c = g
                    c.translateBy(x: wx * S, y: wy * S)
                    c.rotate(by: .radians(a2 * -side))
                    c.fill(roundRect(-11 * S, -4 * S, 22 * S, 8 * S, 3 * S), with: .color(theme.plate))
                } else if pr.kind == "cable", let f = pr.from, f.count == 2 {
                    let fx = f[0] * side, fy = -f[1]
                    line(&g, CGPoint(x: fx * S, y: fy * S), CGPoint(x: wx * S, y: wy * S), theme.metal, 1.5 * S)
                    g.fill(Path(ellipseIn: circle(CGPoint(x: fx * S, y: fy * S), 4 * S)), with: .color(theme.metal))
                }
            }
            if side == -1 { bandL = CGPoint(x: wx, y: wy) } else { bandR = CGPoint(x: wx, y: wy) }
        }
        if props.contains(where: { $0.kind == "band" }), let l = bandL, let r = bandR {
            line(&g, CGPoint(x: l.x * S, y: l.y * S), CGPoint(x: r.x * S, y: r.y * S), theme.accent2, 3 * S)
        }
    }
}

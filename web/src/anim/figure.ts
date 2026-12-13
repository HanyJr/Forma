// Procedural exercise demonstration renderer.
// A 2D mannequin is posed with world-space segment angles (degrees, 0 = facing right, 90 = up),
// keyframes are interpolated with easing, and props (bars, benches, cables) follow the joints.

export type JointName =
  | 'hip' | 'knee' | 'ankle' | 'toe' | 'shoulder' | 'head' | 'elbow' | 'wrist'
  | 'knee2' | 'ankle2' | 'toe2' | 'elbow2' | 'wrist2';

export interface SidePose {
  anchor: JointName;
  ax: number; ay: number;
  torso: number; neck?: number;
  thigh: number; shin: number; foot?: number;
  upper: number; fore: number;
  thigh2?: number; shin2?: number; foot2?: number;
  upper2?: number; fore2?: number;
  ik2x?: number; ik2y?: number; ik2w?: number; // far-leg IK target for the ankle (world coords) + blend weight
  line?: number; // if set, legs continue the torso line (thigh = shin = torso + 180 + line)
  // optional constraint: adjust one angle so a joint lands at a y value
  solve?: { param: keyof SidePose; joint: JointName; y: number; lo: number; hi: number };
  solve2?: { param: keyof SidePose; joint: JointName; y: number; lo: number; hi: number };
}

export interface FrontPose {
  // front-facing figure (for lateral raises, flys, pull-aparts, side planks)
  cx: number; cy: number;     // pelvis centre
  lean: number;               // 0 upright, 1 fully bent over (foreshortens torso)
  tilt: number;               // whole-body rotation in degrees (side plank)
  armL: number; foreL: number; // left arm elevation from hanging (0 = down, 90 = horizontal), forearm relative bend
  armR: number; foreR: number;
  horizL?: number; horizR?: number; // horizontal adduction: 0 = out to the side, 90 = straight at camera, >90 crosses midline
  reach: number;              // 0..1 how much the arms point toward the camera (foreshortening)
  squat: number;              // 0..1 knee bend
  legSpread?: number;         // 0..1 feet apart (jumping jacks)
}

export const SEG = { torso: 54, neck: 9, head: 11, thigh: 45, shin: 43, foot: 16, upper: 31, fore: 28 };

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (a: number, len: number): [number, number] => [Math.cos(rad(a)) * len, Math.sin(rad(a)) * len];

export type Joints = Record<JointName, [number, number]>;

function fk(p: SidePose): Joints {
  const j: Partial<Joints> = {};
  const add = (a: [number, number], b: [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];
  j.hip = [0, 0];
  if (p.line !== undefined) p = { ...p, thigh: p.torso + 180 + p.line, shin: p.torso + 180 + p.line, thigh2: p.torso + 180 + p.line, shin2: p.torso + 180 + p.line };
  j.knee = add(j.hip, dir(p.thigh, SEG.thigh));
  j.ankle = add(j.knee, dir(p.shin, SEG.shin));
  j.toe = add(j.ankle, dir(p.foot ?? -20, SEG.foot));
  j.knee2 = add(j.hip, dir(p.thigh2 ?? p.thigh, SEG.thigh));
  j.ankle2 = add(j.knee2, dir(p.shin2 ?? p.shin, SEG.shin));
  j.toe2 = add(j.ankle2, dir(p.foot2 ?? p.foot ?? -20, SEG.foot));
  j.shoulder = add(j.hip, dir(p.torso, SEG.torso));
  j.head = add(j.shoulder, dir(p.neck ?? p.torso, SEG.neck + SEG.head));
  j.elbow = add(j.shoulder, dir(p.upper, SEG.upper));
  j.wrist = add(j.elbow, dir(p.fore, SEG.fore));
  j.elbow2 = add(j.shoulder, dir(p.upper2 ?? p.upper, SEG.upper));
  j.wrist2 = add(j.elbow2, dir(p.fore2 ?? p.fore, SEG.fore));
  const a = j[p.anchor]!;
  const dx = p.ax - a[0], dy = p.ay - a[1];
  for (const k of Object.keys(j) as JointName[]) j[k] = [j[k]![0] + dx, j[k]![1] + dy];
  const w = p.ik2w ?? 0;
  if (w > 0 && p.ik2x !== undefined && p.ik2y !== undefined) {
    const hip = j.hip!;
    const tx = p.ik2x - hip[0], ty = p.ik2y - hip[1];
    let d = Math.hypot(tx, ty);
    const l1 = SEG.thigh, l2 = SEG.shin;
    d = Math.min(d, l1 + l2 - 0.01);
    const base = Math.atan2(ty, tx);
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const kneeAng = base + a; // knee bends forward (+x)
    const knee: [number, number] = [hip[0] + Math.cos(kneeAng) * l1, hip[1] + Math.sin(kneeAng) * l1];
    const ankle: [number, number] = [hip[0] + Math.cos(base) * d, hip[1] + Math.sin(base) * d];
    const L = (u: [number, number], v: [number, number]): [number, number] => [u[0] + (v[0] - u[0]) * w, u[1] + (v[1] - u[1]) * w];
    j.knee2 = L(j.knee2!, knee);
    j.ankle2 = L(j.ankle2!, ankle);
    j.toe2 = add(j.ankle2, dir(p.foot2 ?? p.foot ?? -20, SEG.foot));
  }
  return j as Joints;
}

function applySolve(p: SidePose, s: NonNullable<SidePose['solve']>): SidePose {
  let lo = s.lo, hi = s.hi;
  const f = (v: number) => fk({ ...p, [s.param]: v } as SidePose)[s.joint][1] - s.y;
  let flo = f(lo);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
  }
  return { ...p, [s.param]: (lo + hi) / 2 } as SidePose;
}

export function solvePose(p: SidePose): Joints {
  let q = p;
  if (q.solve) q = applySolve(q, q.solve);
  if (q.solve2) q = applySolve(q, q.solve2);
  return fk(q);
}

// ---------- props ----------
export type Prop =
  | { kind: 'bench'; x: number; y: number; w: number; angle?: number; h?: number }
  | { kind: 'box'; x: number; y: number; w: number; h: number }
  | { kind: 'bar'; at: JointName; plates?: boolean; ez?: boolean }
  | { kind: 'barOn'; at: JointName; dx?: number; dy?: number; plates?: boolean }
  | { kind: 'dumbbell'; at: JointName; vertical?: boolean; side?: 1 | -1 }
  | { kind: 'kettle'; at: JointName }
  | { kind: 'cable'; from: [number, number]; to: JointName; handle?: 'rope' | 'bar' | 'single'; side?: 1 | -1 }
  | { kind: 'pullbar'; x: number; y: number }
  | { kind: 'post'; x: number; y: number; h: number }
  | { kind: 'pad'; at: JointName }
  | { kind: 'sled'; at: JointName; angle: number }
  | { kind: 'seat'; x: number; y: number; w: number; back?: number; backH?: number }
  | { kind: 'band'; a: JointName; b: JointName };

export type Muscle =
  | 'chest' | 'back' | 'lats' | 'traps' | 'frontDelts' | 'sideDelts' | 'rearDelts' | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs' | 'obliques' | 'lowerBack' | 'adductors';

export interface Keyframe { pose: SidePose | FrontPose; t: number; label?: string; ease?: 'inout' | 'out' | 'in' | 'linear'; con?: boolean }

export interface Animation {
  view: 'side' | 'front';
  frames: Keyframe[];   // t = seconds to reach this frame from previous (first frame t = hold)
  props?: Prop[];
  floorY?: number;
  muscles: Muscle[];
  note?: string;
  bounds?: [number, number, number, number]; // x0,y0,x1,y1 in figure units
}

const easeFns = {
  inout: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t: number) => 1 - (1 - t) * (1 - t),
  in: (t: number) => t * t,
  linear: (t: number) => t,
};

function lerpPose<T extends object>(a: T, b: T, k: number): T {
  const out: any = { ...b };
  for (const key of Object.keys(b) as (keyof T)[]) {
    const va = (a as any)[key], vb = (b as any)[key];
    if (typeof va === 'number' && typeof vb === 'number') {
      let d = vb - va;
      out[key] = va + d * k;
    }
  }
  return out;
}

export function totalDuration(anim: Animation) {
  return anim.frames.reduce((s, f) => s + f.t, 0);
}

export function sample(anim: Animation, time: number): { pose: SidePose | FrontPose; label?: string; phase: number; concentric: boolean } {
  const total = totalDuration(anim);
  let t = ((time % total) + total) % total;
  const fr = anim.frames;
  // frames are a loop: frame i is reached after fr[i].t seconds from frame i-1 (wrapping)
  for (let i = 0; i < fr.length; i++) {
    if (t <= fr[i].t) {
      const prev = fr[(i - 1 + fr.length) % fr.length];
      const k = fr[i].t === 0 ? 1 : t / fr[i].t;
      const e = easeFns[fr[i].ease ?? 'inout'](k);
      const same = JSON.stringify(prev.pose) === JSON.stringify(fr[i].pose);
      return {
        pose: lerpPose(prev.pose as any, fr[i].pose as any, e),
        label: fr[i].label ?? prev.label,
        phase: i,
        concentric: !!fr[i].con,
      };
    }
    t -= fr[i].t;
  }
  return { pose: fr[0].pose, label: fr[0].label, phase: 0, concentric: false };
}

// ---------- drawing ----------
export interface Theme { bg: string; bg2: string; floor: string; floorLine: string; body: string; bodyFar: string; skin: string; accent: string; accent2: string; metal: string; plate: string; text: string; pill: string; prop: string; prop2: string }
export const DARK_THEME: Theme = {
  bg: '#0C0A09', bg2: '#1C1917', floor: 'rgba(255,255,255,0.06)', floorLine: 'rgba(255,255,255,0.16)', body: '#E7E5E4', bodyFar: '#78716C', skin: '#D6D3D1',
  accent: '#FF6B2C', accent2: '#60A5FA', metal: '#A8A29E', plate: '#44403C', text: '#ffffff', pill: 'rgba(0,0,0,0.55)', prop: '#292524', prop2: '#44403C',
};
export const LIGHT_THEME: Theme = {
  bg: '#F4F3F1', bg2: '#ffffff', floor: 'rgba(0,0,0,0.06)', floorLine: 'rgba(0,0,0,0.14)', body: '#292524', bodyFar: '#A8A29E', skin: '#44403C',
  accent: '#F25A16', accent2: '#2563EB', metal: '#8A847E', plate: '#292524', text: '#0C0A09', pill: 'rgba(255,255,255,0.9)', prop: '#D6D3D1', prop2: '#C4BFBA',
};
let ACTIVE: Theme = DARK_THEME;
export function setAnimTheme(mode: 'light' | 'dark') { ACTIVE = mode === 'light' ? LIGHT_THEME : DARK_THEME; }
let TR: (s: string) => string = (s) => s;
let RTL = false;
export function setAnimLabels(tr: (s: string) => string, rtl: boolean) { TR = tr; RTL = rtl; }
export const DEFAULT_THEME = DARK_THEME;

const MUSCLE_SEGMENTS: Record<Muscle, string[]> = {
  chest: ['torsoFront'], back: ['torsoBack'], lats: ['torsoBack'], traps: ['neck'], frontDelts: ['shoulder'],
  sideDelts: ['shoulder'], rearDelts: ['shoulder'], biceps: ['upper'], triceps: ['upper'], forearms: ['fore'],
  quads: ['thigh'], hamstrings: ['thigh'], glutes: ['hip'], calves: ['shin'], abs: ['torsoFront'],
  obliques: ['torsoFront'], lowerBack: ['torsoBack'], adductors: ['thigh'],
};

export function drawFrame(ctx: CanvasRenderingContext2D, anim: Animation, time: number, w: number, h: number, themeIn?: Theme, opts: { showLabel?: boolean; pulse?: boolean } = {}) {
  const theme = themeIn ?? ACTIVE;
  const s = sample(anim, time);
  const [bx0, by0, bx1, by1] = anim.bounds ?? [-110, -10, 110, 200];
  const scale = Math.min(w / (bx1 - bx0), (h * 0.8) / (by1 - by0));
  const ox = w / 2 - ((bx0 + bx1) / 2) * scale;
  const oy = h * 0.95 + by0 * scale;
  const X = (x: number) => ox + x * scale;
  const Y = (y: number) => oy - y * scale;

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, theme.bg2);
  g.addColorStop(1, theme.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // floor
  const fy = Y(anim.floorY ?? 0);
  ctx.strokeStyle = theme.floor;
  ctx.lineWidth = 1;
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + i * 26 * (scale / 1.6), fy);
    ctx.lineTo(w / 2 + i * 60 * (scale / 1.6), h);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.floorLine;
  ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(w, fy); ctx.stroke();

  const glow = (on: boolean) => (on ? theme.accent : null);
  const active = new Set(anim.muscles.flatMap((m) => MUSCLE_SEGMENTS[m]));
  const intensity = opts.pulse === false ? 1 : s.concentric ? 1 : 0.55;

  if (anim.view === 'side') {
    const j = solvePose(s.pose as SidePose);
    // shadow
    const minX = Math.min(j.toe[0], j.ankle[0], j.toe2[0], j.hip[0]);
    const maxX = Math.max(j.toe[0], j.ankle[0], j.toe2[0], j.hip[0], j.head[0]);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(X((minX + maxX) / 2), fy + 3, ((maxX - minX) / 2 + 18) * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    drawStaticProps(ctx, anim.props ?? [], j, X, Y, scale, theme, 'back');
    // far limbs
    limb(ctx, j.hip, j.knee2, 12, theme.bodyFar, X, Y, scale);
    limb(ctx, j.knee2, j.ankle2, 10, theme.bodyFar, X, Y, scale);
    limb(ctx, j.ankle2, j.toe2, 6, theme.bodyFar, X, Y, scale);
    limb(ctx, j.shoulder, j.elbow2, 9, theme.bodyFar, X, Y, scale);
    limb(ctx, j.elbow2, j.wrist2, 7.5, theme.bodyFar, X, Y, scale);
    drawJointProps(ctx, anim.props ?? [], j, X, Y, scale, theme, 'far');

    // torso
    torsoShape(ctx, j, X, Y, scale, theme, active.has('torsoFront') ? intensity : 0, active.has('torsoBack') ? intensity : 0);
    // neck + head
    limb(ctx, j.shoulder, lerp2(j.shoulder, j.head, 0.45), 8, active.has('neck') ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
    ctx.fillStyle = theme.skin;
    ctx.beginPath(); ctx.arc(X(j.head[0]), Y(j.head[1]), SEG.head * scale, 0, Math.PI * 2); ctx.fill();
    // hip glute
    if (active.has('hip')) { ctx.fillStyle = withAlpha(theme.accent, 0.5 * intensity); ctx.beginPath(); ctx.arc(X(j.hip[0]), Y(j.hip[1]), 14 * scale, 0, Math.PI * 2); ctx.fill(); }

    // near legs
    limb(ctx, j.hip, j.knee, 13, active.has('thigh') ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
    limb(ctx, j.knee, j.ankle, 10.5, active.has('shin') ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
    limb(ctx, j.ankle, j.toe, 6.5, theme.skin, X, Y, scale);
    // near arm
    if (active.has('shoulder')) { ctx.fillStyle = withAlpha(theme.accent, 0.65 * intensity); ctx.beginPath(); ctx.arc(X(j.shoulder[0]), Y(j.shoulder[1]), 11 * scale, 0, Math.PI * 2); ctx.fill(); }
    limb(ctx, j.shoulder, j.elbow, 9.5, active.has('upper') ? mix(theme.body, theme.accent, intensity) : theme.body, X, Y, scale);
    limb(ctx, j.elbow, j.wrist, 8, active.has('fore') ? mix(theme.body, theme.accent, intensity) : theme.skin, X, Y, scale);
    drawJointProps(ctx, anim.props ?? [], j, X, Y, scale, theme, 'near');
    drawStaticProps(ctx, anim.props ?? [], j, X, Y, scale, theme, 'front');
  } else {
    drawFront(ctx, s.pose as FrontPose, anim, X, Y, scale, theme, active, intensity);
  }

  if (opts.showLabel !== false && s.label) {
    const label = TR(s.label);
    ctx.font = `600 ${Math.max(12, Math.round(w / 30))}px -apple-system, 'SF Arabic', 'Geeza Pro', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    (ctx as any).direction = RTL ? 'rtl' : 'ltr';
    ctx.fillStyle = theme.pill;
    const tw = ctx.measureText(label).width + 28;
    const bh = Math.max(28, h * 0.075);
    roundRect(ctx, w / 2 - tw / 2, 10, tw, bh, bh / 2);
    ctx.fill();
    ctx.fillStyle = s.concentric ? theme.accent : theme.text;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, 10 + bh / 2 + 1);
  }
  void glow;
  ctx.restore();
}

function lerp2(a: [number, number], b: [number, number], k: number): [number, number] { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function limb(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number], width: number, color: string, X: (n: number) => number, Y: (n: number) => number, scale: number) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = width * scale;
  ctx.beginPath();
  ctx.moveTo(X(a[0]), Y(a[1]));
  ctx.lineTo(X(b[0]), Y(b[1]));
  ctx.stroke();
}

function torsoShape(ctx: CanvasRenderingContext2D, j: Joints, X: (n: number) => number, Y: (n: number) => number, scale: number, theme: Theme, front: number, back: number) {
  const [hx, hy] = j.hip, [sx, sy] = j.shoulder;
  const ang = Math.atan2(sy - hy, sx - hx);
  const nx = -Math.sin(ang), ny = Math.cos(ang); // normal pointing "front" when facing right & upright -> left? choose sign below
  // front of body = direction the figure faces: rotate torso vector by -90deg
  const fx = Math.sin(ang), fy = -Math.cos(ang);
  const wHip = 12, wSh = 15, chest = 5;
  const pts: [number, number][] = [
    [hx + fx * wHip, hy + fy * wHip],
    [sx + fx * (wSh + chest) * 0.85, sy + fy * (wSh + chest) * 0.85],
    [sx - fx * wSh * 0.75, sy - fy * wSh * 0.75],
    [hx - fx * wHip * 1.05, hy - fy * wHip * 1.05],
  ];
  ctx.fillStyle = theme.body;
  ctx.beginPath();
  ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
  // smooth outline
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const all = [...pts, pts[0]];
  for (let i = 0; i < all.length - 1; i++) {
    const m = mid(all[i], all[i + 1]);
    ctx.quadraticCurveTo(X(all[i][0]), Y(all[i][1]), X(m[0]), Y(m[1]));
  }
  ctx.closePath();
  ctx.fill();
  void nx; void ny;
  const paint = (side: 1 | -1, k: number) => {
    if (k <= 0) return;
    ctx.fillStyle = withAlpha(theme.accent, 0.85 * k);
    ctx.beginPath();
    const a1 = lerp2(j.hip, j.shoulder, side === 1 ? 0.35 : 0.2);
    const a2 = lerp2(j.hip, j.shoulder, 0.92);
    const off = side === 1 ? 1 : -1;
    ctx.moveTo(X(a1[0] + fx * off * 2), Y(a1[1] + fy * off * 2));
    ctx.lineTo(X(a2[0] + fx * off * 2), Y(a2[1] + fy * off * 2));
    ctx.lineTo(X(a2[0] + fx * off * 14), Y(a2[1] + fy * off * 14));
    ctx.lineTo(X(a1[0] + fx * off * 11), Y(a1[1] + fy * off * 11));
    ctx.closePath();
    ctx.fill();
  };
  paint(1, front);
  paint(-1, back);
}

function drawStaticProps(ctx: CanvasRenderingContext2D, props: Prop[], j: Joints, X: (n: number) => number, Y: (n: number) => number, scale: number, theme: Theme, layer: 'back' | 'front') {
  for (const p of props) {
    if (layer === 'back') {
      if (p.kind === 'bench') {
        ctx.save();
        ctx.translate(X(p.x), Y(p.y));
        ctx.rotate(-rad(p.angle ?? 0));
        ctx.fillStyle = theme.prop;
        roundRect(ctx, -p.w * scale / 2, -7 * scale, p.w * scale, 9 * scale, 4 * scale);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = theme.prop2;
        ctx.lineWidth = 4 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y - 4)); ctx.lineTo(X(p.x), Y(0)); ctx.stroke();
        if (p.angle) { ctx.beginPath(); ctx.moveTo(X(p.x - p.w * 0.35), Y(p.y - 4)); ctx.lineTo(X(p.x - p.w * 0.35), Y(0)); ctx.stroke(); }
      } else if (p.kind === 'box') {
        ctx.fillStyle = theme.prop;
        roundRect(ctx, X(p.x), Y(p.y + p.h), p.w * scale, p.h * scale, 3 * scale); ctx.fill();
      } else if (p.kind === 'seat') {
        ctx.fillStyle = theme.prop;
        roundRect(ctx, X(p.x - p.w / 2), Y(p.y + 2), p.w * scale, 8 * scale, 4 * scale); ctx.fill();
        ctx.strokeStyle = theme.prop2; ctx.lineWidth = 4 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.x), Y(p.y - 6)); ctx.lineTo(X(p.x), Y(0)); ctx.stroke();
        if (p.back !== undefined) {
          const bx = p.x - p.w / 2;
          const d = dir(p.back, p.backH ?? 60);
          ctx.lineWidth = 9 * scale; ctx.strokeStyle = theme.prop; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(X(bx), Y(p.y)); ctx.lineTo(X(bx + d[0]), Y(p.y + d[1])); ctx.stroke();
        }
      } else if (p.kind === 'pullbar') {
        ctx.strokeStyle = theme.metal; ctx.lineWidth = 4 * scale; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(X(p.x - 40), Y(p.y)); ctx.lineTo(X(p.x + 40), Y(p.y)); ctx.stroke();
        ctx.strokeStyle = theme.prop2; ctx.lineWidth = 5 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.x + 40), Y(p.y)); ctx.lineTo(X(p.x + 40), Y(0)); ctx.stroke();
      } else if (p.kind === 'post') {
        ctx.strokeStyle = theme.prop2; ctx.lineWidth = 7 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.x), Y(0)); ctx.lineTo(X(p.x), Y(p.h)); ctx.stroke();
      } else if (p.kind === 'cable') {
        const to = j[p.to];
        ctx.strokeStyle = theme.metal; ctx.lineWidth = 1.5 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.from[0]), Y(p.from[1])); ctx.lineTo(X(to[0]), Y(to[1])); ctx.stroke();
        ctx.fillStyle = theme.metal;
        ctx.beginPath(); ctx.arc(X(p.from[0]), Y(p.from[1]), 4 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = theme.prop2; ctx.lineWidth = 7 * scale;
        ctx.beginPath(); ctx.moveTo(X(p.from[0] + 6 * Math.sign(p.from[0] || 1)), Y(0)); ctx.lineTo(X(p.from[0] + 6 * Math.sign(p.from[0] || 1)), Y(Math.max(p.from[1] + 10, 150))); ctx.stroke();
      }
    } else {
      if (p.kind === 'band') {
        const a = j[p.a], b = j[p.b];
        ctx.strokeStyle = theme.accent2; ctx.lineWidth = 3 * scale;
        ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[1])); ctx.lineTo(X(b[0]), Y(b[1])); ctx.stroke();
      }
    }
  }
}

function drawJointProps(ctx: CanvasRenderingContext2D, props: Prop[], j: Joints, X: (n: number) => number, Y: (n: number) => number, scale: number, theme: Theme, layer: 'near' | 'far') {
  for (const p of props) {
    if (p.kind === 'dumbbell') {
      const isFar = p.at.endsWith('2');
      if ((layer === 'far') !== isFar) continue;
      const [x, y] = j[p.at];
      ctx.fillStyle = theme.metal;
      if (p.vertical) {
        roundRect(ctx, X(x) - 3 * scale, Y(y + 11), 6 * scale, 22 * scale, 2 * scale); ctx.fill();
        ctx.fillStyle = theme.plate;
        roundRect(ctx, X(x) - 7 * scale, Y(y + 14), 14 * scale, 6 * scale, 2 * scale); ctx.fill();
        roundRect(ctx, X(x) - 7 * scale, Y(y - 8), 14 * scale, 6 * scale, 2 * scale); ctx.fill();
      } else {
        ctx.fillStyle = theme.plate;
        ctx.beginPath(); ctx.arc(X(x), Y(y), 8.5 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = theme.metal; ctx.lineWidth = 2 * scale; ctx.stroke();
      }
    } else if (p.kind === 'kettle' && layer === 'near') {
      const [x, y] = j[p.at];
      ctx.fillStyle = theme.plate;
      ctx.beginPath(); ctx.arc(X(x + 4), Y(y - 6), 9 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = theme.metal; ctx.lineWidth = 2 * scale; ctx.stroke();
    } else if ((p.kind === 'bar' || p.kind === 'barOn') && layer === 'near') {
      const base = j[p.at];
      const x = base[0] + (p.kind === 'barOn' ? p.dx ?? 0 : 0);
      const y = base[1] + (p.kind === 'barOn' ? p.dy ?? 0 : 0);
      const plates = p.plates !== false;
      if (plates) {
        ctx.fillStyle = theme.plate;
        ctx.beginPath(); ctx.arc(X(x), Y(y), 21 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = theme.metal; ctx.lineWidth = 2 * scale; ctx.stroke();
        ctx.beginPath(); ctx.arc(X(x), Y(y), 13 * scale, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = theme.metal;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 3.5 * scale, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'pad' && layer === 'near') {
      const [x, y] = j[p.at];
      ctx.fillStyle = theme.prop;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 7 * scale, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'sled' && layer === 'near') {
      const [x, y] = j[p.at];
      ctx.save(); ctx.translate(X(x + 4), Y(y)); ctx.rotate(-rad(p.angle));
      ctx.fillStyle = theme.prop; roundRect(ctx, -3 * scale, -26 * scale, 8 * scale, 52 * scale, 3 * scale); ctx.fill();
      ctx.restore();
    } else if (p.kind === 'cable' && layer === 'near' && p.handle) {
      const [x, y] = j[p.to];
      ctx.fillStyle = theme.metal;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 3.5 * scale, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawFront(ctx: CanvasRenderingContext2D, p: FrontPose, anim: Animation, X: (n: number) => number, Y: (n: number) => number, scale: number, theme: Theme, active: Set<string>, intensity: number) {
  ctx.save();
  ctx.translate(X(p.cx), Y(p.cy));
  ctx.rotate(-rad(p.tilt));
  const S = scale;
  const torsoLen = SEG.torso * (1 - 0.55 * p.lean);
  const shW = 21, hipW = 12;
  const legBend = p.squat;
  const thighL = SEG.thigh * (1 - 0.35 * legBend), shinL = SEG.shin;
  // shadow handled by floor
  const col = (seg: string, base: string) => (active.has(seg) ? mix(base, theme.accent, intensity) : base);
  // legs
  const spread = p.legSpread ?? 0;
  for (const side of [-1, 1]) {
    const hx = side * hipW * 0.8;
    const kx = hx + side * (6 * legBend + 10 * spread);
    ctx.strokeStyle = col('thigh', theme.body); ctx.lineWidth = 13 * S; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx * S, 0); ctx.lineTo(kx * S, thighL * S); ctx.stroke();
    ctx.strokeStyle = col('shin', theme.body); ctx.lineWidth = 10.5 * S;
    ctx.beginPath(); ctx.moveTo(kx * S, thighL * S); ctx.lineTo((hx + side * 22 * spread) * S, (thighL + shinL - 3 * spread) * S); ctx.stroke();
  }
  // torso
  ctx.fillStyle = theme.body;
  ctx.beginPath();
  ctx.moveTo(-hipW * S, 0);
  ctx.quadraticCurveTo(-shW * 1.05 * S, -torsoLen * 0.55 * S, -shW * S, -torsoLen * S);
  ctx.lineTo(shW * S, -torsoLen * S);
  ctx.quadraticCurveTo(shW * 1.05 * S, -torsoLen * 0.55 * S, hipW * S, 0);
  ctx.closePath();
  ctx.fill();
  if (active.has('torsoFront') || active.has('torsoBack')) {
    ctx.fillStyle = withAlpha(theme.accent, 0.7 * intensity);
    ctx.beginPath(); ctx.ellipse(-8 * S, -torsoLen * 0.78 * S, 8 * S, 6 * S, 0, 0, Math.PI * 2); ctx.ellipse(8 * S, -torsoLen * 0.78 * S, 8 * S, 6 * S, 0, 0, Math.PI * 2); ctx.fill();
  }
  // head
  ctx.fillStyle = theme.skin;
  ctx.beginPath(); ctx.arc(0, -(torsoLen + SEG.neck + SEG.head * 0.8) * S, SEG.head * S, 0, Math.PI * 2); ctx.fill();
  // arms
  const props = anim.props ?? [];
  for (const side of [-1, 1] as const) {
    const ab = side === -1 ? p.armL : p.armR;
    const fb = side === -1 ? p.foreL : p.foreR;
    const hz = rad((side === -1 ? p.horizL : p.horizR) ?? p.reach * 90);
    const sx = side * shW, sy = -torsoLen + 4;
    const a = rad(-90 + ab * 1); // 0 abduction -> pointing down
    const ex = sx + side * Math.cos(a) * Math.cos(hz) * SEG.upper;
    const ey = sy - Math.sin(a) * SEG.upper;
    const a2 = a + rad(fb);
    const wx = ex + side * Math.cos(a2) * Math.cos(hz) * SEG.fore;
    const wy = ey - Math.sin(a2) * SEG.fore;
    if (active.has('shoulder')) { ctx.fillStyle = withAlpha(theme.accent, 0.7 * intensity); ctx.beginPath(); ctx.arc(sx * S, sy * S, 11 * S, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = col('upper', theme.body); ctx.lineWidth = 9.5 * S;
    ctx.beginPath(); ctx.moveTo(sx * S, sy * S); ctx.lineTo(ex * S, ey * S); ctx.stroke();
    ctx.strokeStyle = theme.skin; ctx.lineWidth = 8 * S;
    ctx.beginPath(); ctx.moveTo(ex * S, ey * S); ctx.lineTo(wx * S, wy * S); ctx.stroke();
    for (const pr of props) {
      if ((pr.kind === 'dumbbell' || pr.kind === 'cable') && pr.side && pr.side !== side) continue;
      if (pr.kind === 'dumbbell') {
        ctx.fillStyle = theme.plate;
        ctx.save(); ctx.translate(wx * S, wy * S); ctx.rotate(a2 * -side);
        roundRect(ctx, -11 * S, -4 * S, 22 * S, 8 * S, 3 * S); ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'cable') {
        const fx = pr.from[0] * side, fy = -pr.from[1];
        ctx.strokeStyle = theme.metal; ctx.lineWidth = 1.5 * S;
        ctx.beginPath(); ctx.moveTo(fx * S, fy * S); ctx.lineTo(wx * S, wy * S); ctx.stroke();
        ctx.fillStyle = theme.metal; ctx.beginPath(); ctx.arc(fx * S, fy * S, 4 * S, 0, Math.PI * 2); ctx.fill();
      }
    }
    (side === -1 ? (bandL = [wx, wy]) : (bandR = [wx, wy]));
  }
  if (props.some((pr) => pr.kind === 'band') && bandL && bandR) {
    ctx.strokeStyle = theme.accent2; ctx.lineWidth = 3 * S;
    ctx.beginPath(); ctx.moveTo(bandL[0] * S, bandL[1] * S); ctx.lineTo(bandR[0] * S, bandR[1] * S); ctx.stroke();
  }
  ctx.restore();
}
let bandL: [number, number] | null = null;
let bandR: [number, number] | null = null;

function hexToRgb(h: string): [number, number, number] {
  const v = h.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function mix(a: string, b: string, k: number) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`;
}
function withAlpha(h: string, a: number) {
  const [r, g, b] = hexToRgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------- player ----------
export class DemoPlayer {
  private raf = 0;
  private start = 0;
  private offset = 0;
  private w = 0;
  private h = 0;
  private visible = true;
  private ro?: ResizeObserver;
  private io?: IntersectionObserver;
  private ctx: CanvasRenderingContext2D | null;
  speed = 1;
  playing = false;
  constructor(private canvas: HTMLCanvasElement, private anim: Animation) {
    this.ctx = canvas.getContext('2d');
    // Measure the canvas only when its size changes (never inside the frame loop — that forces a layout every frame).
    this.measure();
    if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => { this.measure(); if (!this.playing) this.draw(this.offset); }); this.ro.observe(canvas); }
    // Stop drawing while the demo is scrolled off-screen.
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver((es) => {
        const v = es[es.length - 1]?.isIntersecting ?? true;
        if (v === this.visible) return;
        this.visible = v;
        if (this.playing) { if (v) { this.start = performance.now(); this.loop(); } else { this.offset += ((performance.now() - this.start) / 1000) * this.speed; cancelAnimationFrame(this.raf); } }
      });
      this.io.observe(canvas);
    }
  }
  setAnim(a: Animation) { this.anim = a; this.offset = 0; this.start = performance.now(); this.draw(0); }
  private measure() {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(10, Math.round(r.width * dpr)); this.h = Math.max(10, Math.round(r.height * dpr));
    if (this.canvas.width !== this.w || this.canvas.height !== this.h) { this.canvas.width = this.w; this.canvas.height = this.h; }
  }
  draw(t: number) {
    if (!this.ctx) return;
    drawFrame(this.ctx, this.anim, t, this.w, this.h);
  }
  private loop() {
    const step = (now: number) => {
      if (!this.playing || !this.visible) return;
      this.draw(this.offset + ((now - this.start) / 1000) * this.speed);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  play() {
    if (this.playing) return;
    this.playing = true;
    this.start = performance.now();
    if (this.visible) this.loop();
  }
  pause() {
    if (!this.playing) return;
    if (this.visible) this.offset += ((performance.now() - this.start) / 1000) * this.speed;
    this.playing = false;
    cancelAnimationFrame(this.raf);
  }
  restart() { this.offset = 0; this.start = performance.now(); if (!this.playing) this.draw(0); }
  setSpeed(s: number) { if (this.playing) { this.pause(); this.speed = s; this.play(); } else this.speed = s; }
  destroy() { this.playing = false; cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.io?.disconnect(); }
}

import type { Animation, FrontPose, Keyframe, Muscle, Prop, SidePose } from './figure';
import { solvePose, sample, totalDuration } from './figure';

// ---------------------------------------------------------------------------
// Pose helpers
// ---------------------------------------------------------------------------
const STAND: SidePose = { anchor: 'ankle', ax: 0, ay: 7, torso: 90, thigh: -90, shin: -90, foot: -20, upper: -90, fore: -90 };
const P = (base: SidePose, o: Partial<SidePose>): SidePose => ({ ...base, ...o });
const F = (o: Partial<FrontPose>): FrontPose => ({ cx: 0, cy: 95, lean: 0, tilt: 0, armL: 6, foreL: 0, armR: 6, foreR: 0, reach: 0, squat: 0, ...o });

interface Tempo { top?: number; down?: number; bottom?: number; up?: number; downLabel?: string; upLabel?: string; topLabel?: string; bottomLabel?: string }
// A rep: start (A) -> eccentric to B -> pause -> concentric back to A.
function rep(A: SidePose | FrontPose, B: SidePose | FrontPose, t: Tempo = {}): Keyframe[] {
  return [
    { pose: A, t: t.top ?? 0.6, label: t.topLabel ?? 'Set up · brace' },
    { pose: B, t: t.down ?? 2.2, label: t.downLabel ?? 'Lower slowly · 2–3 s' },
    { pose: B, t: t.bottom ?? 0.3, label: t.bottomLabel ?? t.downLabel ?? 'Lower slowly · 2–3 s' },
    { pose: A, t: t.up ?? 1.1, label: t.upLabel ?? 'Drive up · exhale', ease: 'inout', con: true },
  ];
}
// A rep that starts at the stretched position and works toward the contracted one (pulls, curls)
function pull(A: SidePose | FrontPose, B: SidePose | FrontPose, t: Tempo = {}): Keyframe[] {
  return [
    { pose: A, t: t.top ?? 0.6, label: t.topLabel ?? 'Start stretched · brace' },
    { pose: B, t: t.up ?? 1.1, label: t.upLabel ?? 'Pull · exhale', con: true },
    { pose: B, t: t.bottom ?? 0.5, label: t.bottomLabel ?? 'Squeeze', con: true },
    { pose: A, t: t.down ?? 2.2, label: t.downLabel ?? 'Return slowly · 2–3 s' },
  ];
}
function hold(A: SidePose | FrontPose, B: SidePose | FrontPose, label = 'Hold · brace & breathe'): Keyframe[] {
  return [
    { pose: A, t: 1.6, label },
    { pose: B, t: 1.6, label },
  ];
}

// Floor-contact solvers
const toeDown = (param: keyof SidePose, lo: number, hi: number, y = 1): SidePose['solve'] => ({ param, joint: 'toe', y, lo, hi });

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------
export type AnimKey =
  | 'squat-back' | 'squat-front' | 'squat-goblet' | 'squat-bw' | 'leg-press'
  | 'rdl-bar' | 'rdl-db' | 'deadlift'
  | 'bench-bar' | 'bench-db' | 'bench-close' | 'incline-db' | 'machine-press' | 'pushup' | 'dips' | 'pike-pushup'
  | 'ohp' | 'db-shoulder-press' | 'lateral-raise' | 'cable-lateral' | 'rear-delt-fly' | 'cable-fly' | 'band-pull-apart' | 'face-pull'
  | 'row-bar' | 'row-db' | 'row-chest' | 'row-cable' | 'pulldown' | 'pullup' | 'chinup' | 'inverted-row' | 'straight-arm'
  | 'curl-bar' | 'curl-db' | 'curl-hammer' | 'curl-incline' | 'pushdown' | 'oh-triceps' | 'skullcrusher'
  | 'lunge' | 'split-squat-bss' | 'step-up' | 'hip-thrust' | 'glute-bridge' | 'leg-ext' | 'leg-curl-lying' | 'leg-curl-seated'
  | 'calf-standing' | 'calf-seated'
  | 'plank' | 'side-plank' | 'dead-bug' | 'bird-dog' | 'hanging-knee' | 'cable-crunch' | 'pallof'
  | 'jumping-jacks' | 'arm-circles' | 'cat-cow' | 'leg-swings' | 'bw-hinge' | 'incline-pushup'
  | 'st-chest' | 'st-lat' | 'st-crossbody' | 'st-triceps' | 'st-quad' | 'st-hamstring' | 'st-hipflexor' | 'st-knees' | 'st-calf' | 'st-child';

type Builder = () => Omit<Animation, 'muscles'>;

const squat = (variant: 'back' | 'front' | 'goblet' | 'bw'): Builder => () => {
  const armsTop: Partial<SidePose> =
    variant === 'back' ? { upper: -128, fore: 62 } :
    variant === 'front' ? { upper: -8, fore: 132 } :
    variant === 'goblet' ? { upper: -62, fore: 100 } : { upper: -20, fore: -5 };
  const armsBot: Partial<SidePose> =
    variant === 'back' ? { upper: -150, fore: 45 } :
    variant === 'front' ? { upper: 8, fore: 150 } :
    variant === 'goblet' ? { upper: -55, fore: 105 } : { upper: 2, fore: 2 };
  const torsoBot = variant === 'back' ? 56 : variant === 'front' ? 74 : variant === 'goblet' ? 68 : 62;
  const A = P(STAND, armsTop);
  const B = P(STAND, { thigh: -6, shin: -116, torso: torsoBot, neck: torsoBot + 20, ...armsBot });
  const props: Prop[] =
    variant === 'back' ? [{ kind: 'barOn', at: 'shoulder', dx: -7, dy: 5 }] :
    variant === 'front' ? [{ kind: 'barOn', at: 'shoulder', dx: 9, dy: 3 }] :
    variant === 'goblet' ? [{ kind: 'dumbbell', at: 'wrist', vertical: true }] : [];
  return { view: 'side', frames: rep(A, B, { downLabel: 'Sit down & back · 2–3 s', upLabel: 'Drive up through mid-foot' }), props };
};

const hinge = (variant: 'bar' | 'db' | 'deadlift'): Builder => () => {
  const A = P(STAND, { thigh: -93, shin: -88 });
  const B = variant === 'deadlift'
    ? P(STAND, { torso: 32, neck: 45, thigh: -28, shin: -106, upper: -92, fore: -92 })
    : P(STAND, { torso: 24, neck: 35, thigh: -68, shin: -97, upper: -92, fore: -92 });
  const props: Prop[] = variant === 'db' ? [{ kind: 'dumbbell', at: 'wrist', vertical: true }] : [{ kind: 'bar', at: 'wrist' }];
  if (variant === 'deadlift') {
    return { view: 'side', frames: pull(B, A, { topLabel: 'Bar over mid-foot · brace', upLabel: 'Push the floor away', bottomLabel: 'Stand tall · glutes', downLabel: 'Hips back · bar close' }), props };
  }
  return { view: 'side', frames: rep(A, B, { downLabel: 'Push hips back · soft knees', upLabel: 'Squeeze glutes to stand' }), props };
};

const BENCH_Y = 46;
const lying = (o: Partial<SidePose>): SidePose => ({
  anchor: 'hip', ax: 18, ay: BENCH_Y + 8, torso: 180, neck: 180, thigh: -20, shin: -92, foot: -15, upper: 90, fore: 90,
  solve: toeDown('thigh', -70, 15), ...o,
});
const bench = (variant: 'bar' | 'db' | 'close'): Builder => () => {
  const A = lying({ upper: 92, fore: 90 });
  const B = variant === 'close' ? lying({ upper: -52, fore: 108 }) : variant === 'db' ? lying({ upper: -66, fore: 98 }) : lying({ upper: -60, fore: 104 });
  const props: Prop[] = [{ kind: 'bench', x: -10, y: BENCH_Y, w: 110 }, variant === 'db' ? { kind: 'dumbbell', at: 'wrist' } : { kind: 'bar', at: 'wrist' }];
  return { view: 'side', frames: rep(A, B, { downLabel: 'Lower to chest · 2–3 s', upLabel: 'Press up · exhale', topLabel: 'Shoulder blades back & down' }), props };
};
const inclineDb: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 10, ay: 52, torso: 148, neck: 140, thigh: -2, shin: -98, foot: -15, upper: 88, fore: 92, solve: toeDown('shin', -130, -60) };
  const A = P(base, { upper: 82, fore: 88 });
  const B = P(base, { upper: -78, fore: 96 });
  return { view: 'side', frames: rep(A, B, { downLabel: 'Lower to upper chest', upLabel: 'Press up · exhale', topLabel: 'Bench at 30–45°' }), props: [{ kind: 'seat', x: 10, y: 44, w: 26, back: 148, backH: 70 }, { kind: 'dumbbell', at: 'wrist' }] };
};
const seatedUpright = (o: Partial<SidePose>): SidePose => ({ anchor: 'hip', ax: 0, ay: 52, torso: 95, neck: 92, thigh: -2, shin: -94, foot: -15, upper: -90, fore: -90, solve: toeDown('shin', -130, -60), ...o });
const machinePress: Builder = () => {
  const A = seatedUpright({ upper: -164, fore: 2 });
  const B = seatedUpright({ upper: 2, fore: 0 });
  return { view: 'side', frames: pull(A, B, { topLabel: 'Handles at mid-chest', upLabel: 'Press forward · exhale', bottomLabel: 'Arms long, no lockout slam', downLabel: 'Return slowly · 2–3 s' }), props: [{ kind: 'seat', x: 0, y: 44, w: 26, back: 98, backH: 72 }, { kind: 'pad', at: 'wrist' }] };
};
const pushup: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 30, ay: 3, torso: 10, neck: 12, thigh: 190, shin: 190, line: 0, foot: -105, upper: -92, fore: -90, solve: toeDown('torso', -20, 40, 1) };
  const A = P(base, {});
  const B = P(base, { upper: -166, fore: -50 });
  return { view: 'side', frames: rep(A, B, { downLabel: 'Chest to floor · body straight', upLabel: 'Push the floor away', topLabel: 'Plank: glutes & abs tight' }), props: [] };
};
const pikePushup: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 40, ay: 3, torso: -50, neck: -60, thigh: -118, shin: -118, foot: -150, upper: -62, fore: -66, solve: toeDown('torso', -75, -25, 1) };
  const A = P(base, {});
  const B = P(base, { upper: -138, fore: -38, neck: -75 });
  return { view: 'side', frames: rep(A, B, { downLabel: 'Head toward floor', upLabel: 'Press back up', topLabel: 'Hips high, inverted V' }), props: [] };
};
const dips: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 10, ay: 112, torso: 84, neck: 86, thigh: -105, shin: -155, foot: -120, upper: -94, fore: -88 };
  const A = P(base, {});
  const B = P(base, { torso: 70, neck: 74, upper: -150, fore: -72 });
  return { view: 'side', frames: rep(A, B, { downLabel: 'Lower until upper arm ≈ parallel', upLabel: 'Press up · exhale', topLabel: 'Shoulders down, slight lean' }), props: [{ kind: 'post', x: 10, y: 0, h: 108 }] };
};
const ohp: Builder = () => {
  const A = P(STAND, { upper: -72, fore: 100 });
  const B = P(STAND, { upper: 93, fore: 91 });
  return { view: 'side', frames: pull(A, B, { topLabel: 'Bar on front delts · brace', upLabel: 'Press overhead · head through', bottomLabel: 'Lockout over mid-foot', downLabel: 'Lower to chin · 2 s' }), props: [{ kind: 'bar', at: 'wrist' }] };
};
const dbShoulderPress: Builder = () => {
  const A = seatedUpright({ upper: -68, fore: 92 });
  const B = seatedUpright({ upper: 93, fore: 90 });
  return { view: 'side', frames: pull(A, B, { topLabel: 'Dumbbells at ear height', upLabel: 'Press overhead · exhale', bottomLabel: 'Arms long', downLabel: 'Lower to ears · 2 s' }), props: [{ kind: 'seat', x: 0, y: 44, w: 26, back: 95, backH: 75 }, { kind: 'dumbbell', at: 'wrist' }] };
};

// ---- front-view shoulder & chest isolation ----
const lateralRaise: Builder = () => ({
  view: 'front',
  frames: pull(F({ armL: 8, armR: 8, foreL: 6, foreR: 6 }), F({ armL: 84, armR: 84, foreL: 8, foreR: 8 }), { topLabel: 'Slight elbow bend', upLabel: 'Raise to shoulder height', bottomLabel: 'Lead with elbows', downLabel: 'Lower slowly · 2–3 s' }),
  props: [{ kind: 'dumbbell', at: 'wrist' }],
});
const cableLateral: Builder = () => ({
  view: 'front',
  frames: pull(F({ armR: 12, foreR: 6, armL: 8, foreL: 0 }), F({ armR: 84, foreR: 8, armL: 8, foreL: 0 }), { topLabel: 'Cable from the low pulley', upLabel: 'Raise out to the side', bottomLabel: 'Pause at shoulder height', downLabel: 'Lower slowly · 2–3 s' }),
  props: [{ kind: 'cable', from: [-30, 8], to: 'wrist', side: 1 }],
});
const rearDeltFly: Builder = () => ({
  view: 'front',
  frames: pull(F({ lean: 0.75, armL: 6, armR: 6, foreL: 10, foreR: 10, squat: 0.25 }), F({ lean: 0.75, armL: 82, armR: 82, foreL: 10, foreR: 10, squat: 0.25 }), { topLabel: 'Hinge forward, flat back', upLabel: 'Sweep arms out wide', bottomLabel: 'Squeeze rear delts', downLabel: 'Return slowly' }),
  props: [{ kind: 'dumbbell', at: 'wrist' }],
});
const cableFly: Builder = () => ({
  view: 'front',
  frames: pull(F({ armL: 86, armR: 86, foreL: 10, foreR: 10, horizL: 0, horizR: 0 }), F({ armL: 80, armR: 80, foreL: 6, foreR: 6, horizL: 112, horizR: 112 }), { topLabel: 'Chest up, slight elbow bend', upLabel: 'Hug the hands together', bottomLabel: 'Squeeze chest', downLabel: 'Open slowly · feel the stretch' }),
  props: [{ kind: 'cable', from: [85, 135], to: 'wrist' }],
});
const bandPullApart: Builder = () => ({
  view: 'front',
  frames: pull(F({ armL: 82, armR: 82, reach: 1, foreL: 0, foreR: 0 }), F({ armL: 88, armR: 88, reach: 0, foreL: 0, foreR: 0 }), { topLabel: 'Arms straight in front', upLabel: 'Pull band to chest', bottomLabel: 'Squeeze shoulder blades', downLabel: 'Return with control' }),
  props: [{ kind: 'band', a: 'wrist', b: 'wrist2' }],
});
const facePull: Builder = () => ({
  view: 'front',
  frames: pull(F({ armL: 92, armR: 92, reach: 1, foreL: 0, foreR: 0 }), F({ armL: 98, armR: 98, reach: 0, foreL: -95, foreR: -95 }), { topLabel: 'Rope at face height, arms long', upLabel: 'Pull to face · elbows high', bottomLabel: 'Hands by ears · squeeze', downLabel: 'Return slowly' }),
  props: [],
});

// ---- rows & pulls ----
const rowBar: Builder = () => {
  const base = P(STAND, { torso: 32, neck: 42, thigh: -70, shin: -100 });
  return { view: 'side', frames: pull(P(base, { upper: -92, fore: -90 }), P(base, { upper: -158, fore: -98 }), { topLabel: 'Hinge ~45°, flat back', upLabel: 'Row to lower ribs', bottomLabel: 'Squeeze shoulder blades', downLabel: 'Lower slowly · 2 s' }), props: [{ kind: 'bar', at: 'wrist' }] };
};
const rowDb: Builder = () => {
  const base: SidePose = { anchor: 'ankle', ax: 0, ay: 7, torso: 14, neck: 20, thigh: -82, shin: -96, thigh2: -112, shin2: -100, upper: -92, fore: -90, upper2: -78, fore2: -90 };
  return { view: 'side', frames: pull(base, P(base, { upper: -165, fore: -100 }), { topLabel: 'Free hand on the bench', upLabel: 'Row to the hip', bottomLabel: 'Elbow past torso', downLabel: 'Lower to full stretch' }), props: [{ kind: 'box', x: 18, y: 0, w: 60, h: 46 }, { kind: 'dumbbell', at: 'wrist', vertical: true }] };
};
const rowChest: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 52, torso: 42, neck: 45, thigh: -118, shin: -95, foot: -20, upper: -92, fore: -90, solve: toeDown('thigh', -160, -95) };
  return { view: 'side', frames: pull(base, P(base, { upper: -160, fore: -98 }), { topLabel: 'Chest on the pad', upLabel: 'Row elbows back', bottomLabel: 'Squeeze mid-back', downLabel: 'Lower to stretch' }), props: [{ kind: 'seat', x: 20, y: 34, w: 14, back: 42, backH: 78 }, { kind: 'dumbbell', at: 'wrist', vertical: true }] };
};
const rowCable: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 36, torso: 90, neck: 90, thigh: 6, shin: -22, foot: 60, upper: -4, fore: -2 };
  return { view: 'side', frames: pull(P(base, { torso: 78 }), P(base, { torso: 94, upper: -158, fore: -6 }), { topLabel: 'Tall chest, arms long', upLabel: 'Pull to belly button', bottomLabel: 'Squeeze shoulder blades', downLabel: 'Reach forward slowly' }), props: [{ kind: 'seat', x: 0, y: 28, w: 40 }, { kind: 'cable', from: [150, 34], to: 'wrist', handle: 'single' }, { kind: 'box', x: 92, y: 0, w: 8, h: 44 }] };
};
const pulldown: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 52, torso: 100, neck: 96, thigh: 0, shin: -92, foot: -15, upper: 98, fore: 94, solve: toeDown('shin', -130, -60) };
  return { view: 'side', frames: pull(base, P(base, { torso: 104, upper: -122, fore: 76 }), { topLabel: 'Thighs locked under pad', upLabel: 'Pull bar to upper chest', bottomLabel: 'Elbows down & back', downLabel: 'Let arms rise slowly' }), props: [{ kind: 'seat', x: 0, y: 44, w: 30 }, { kind: 'pad', at: 'knee' }, { kind: 'cable', from: [8, 210], to: 'wrist', handle: 'bar' }] };
};
const pullup = (chin: boolean): Builder => () => {
  const base: SidePose = { anchor: 'wrist', ax: 0, ay: 196, torso: 90, neck: 90, thigh: -96, shin: -104, foot: -60, upper: 92, fore: 90 };
  return { view: 'side', frames: pull(base, P(base, { torso: 98, neck: 92, upper: chin ? -64 : -56, fore: chin ? 78 : 84, thigh: -100 }), { topLabel: chin ? 'Palms facing you, dead hang' : 'Overhand, dead hang', upLabel: 'Chest to bar · elbows down', bottomLabel: 'Chin over bar', downLabel: 'Lower all the way · 2–3 s' }), props: [{ kind: 'pullbar', x: 0, y: 196 }] };
};
const invertedRow: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 40, ay: 100, torso: 20, neck: 20, thigh: 200, shin: 200, line: 0, foot: -70, upper: 92, fore: 88, solve: { param: 'torso', joint: 'ankle', y: 7, lo: -10, hi: 70 } };
  return { view: 'side', frames: pull(base, P(base, { upper: 205, fore: 62 }), { topLabel: 'Body straight as a plank', upLabel: 'Pull chest to bar', bottomLabel: 'Squeeze shoulder blades', downLabel: 'Lower slowly' }), props: [{ kind: 'post', x: 52, y: 0, h: 100 }, { kind: 'pullbar', x: 12, y: 100 }] };
};
const straightArm: Builder = () => {
  const base = P(STAND, { torso: 70, neck: 72, thigh: -98, shin: -86 });
  return { view: 'side', frames: pull(P(base, { upper: 58, fore: 56 }), P(base, { upper: -98, fore: -98 }), { topLabel: 'Slight hinge, arms long', upLabel: 'Sweep bar to thighs', bottomLabel: 'Squeeze lats', downLabel: 'Return slowly' }), props: [{ kind: 'cable', from: [110, 196], to: 'wrist', handle: 'bar' }] };
};

// ---- arms ----
const curl = (variant: 'bar' | 'db' | 'hammer'): Builder => () => {
  const base = P(STAND, { upper: -86, fore: -86 });
  const props: Prop[] = variant === 'bar' ? [{ kind: 'bar', at: 'wrist', plates: true }] : variant === 'hammer' ? [{ kind: 'dumbbell', at: 'wrist', vertical: true }] : [{ kind: 'dumbbell', at: 'wrist' }];
  return { view: 'side', frames: pull(base, P(base, { upper: -78, fore: 78 }), { topLabel: 'Elbows pinned at your sides', upLabel: 'Curl up · no swinging', bottomLabel: 'Squeeze biceps', downLabel: 'Lower slowly · 2–3 s' }), props };
};
const curlIncline: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 10, ay: 52, torso: 124, neck: 112, thigh: -2, shin: -98, foot: -15, upper: -96, fore: -94, solve: toeDown('shin', -130, -60) };
  return { view: 'side', frames: pull(base, P(base, { fore: 56 }), { topLabel: 'Arms hang straight down', upLabel: 'Curl · elbows still', bottomLabel: 'Squeeze', downLabel: 'Lower to full stretch' }), props: [{ kind: 'seat', x: 10, y: 44, w: 26, back: 124, backH: 72 }, { kind: 'dumbbell', at: 'wrist' }] };
};
const pushdown: Builder = () => {
  const base = P(STAND, { torso: 82, neck: 86, upper: -96 });
  return { view: 'side', frames: pull(P(base, { fore: 58 }), P(base, { fore: -92 }), { topLabel: 'Elbows tucked at sides', upLabel: 'Push down to lockout', bottomLabel: 'Squeeze triceps', downLabel: 'Return slowly · elbows still' }), props: [{ kind: 'cable', from: [36, 205], to: 'wrist', handle: 'rope' }] };
};
const ohTriceps: Builder = () => {
  const base: SidePose = { anchor: 'ankle', ax: 0, ay: 7, torso: 72, neck: 76, thigh: -80, shin: -96, thigh2: -112, shin2: -100, upper: 104, fore: 104 };
  return { view: 'side', frames: pull(P(base, { fore: 205 }), P(base, { fore: 106 }), { topLabel: 'Face away, elbows by ears', upLabel: 'Extend overhead', bottomLabel: 'Squeeze triceps', downLabel: 'Lower behind head · stretch' }), props: [{ kind: 'cable', from: [-70, 40], to: 'wrist', handle: 'rope' }] };
};
const skullcrusher: Builder = () => {
  const A = lying({ upper: 102, fore: 100 });
  const B = lying({ upper: 108, fore: 196 });
  return { view: 'side', frames: rep(A, B, { downLabel: 'Lower bar toward forehead', upLabel: 'Extend · elbows still', topLabel: 'Arms angled slightly back' }), props: [{ kind: 'bench', x: -10, y: BENCH_Y, w: 110 }, { kind: 'bar', at: 'wrist' }] };
};

// ---- legs: single-leg, hips, machines ----
const lunge: Builder = () => {
  const base: SidePose = { anchor: 'ankle', ax: 30, ay: 7, torso: 88, neck: 90, thigh: -80, shin: -98, foot: -20, foot2: -58, ik2x: -42, ik2y: 15, ik2w: 1, upper: -90, fore: -90 };
  const B: SidePose = { ...base, thigh: -6, shin: -104 };
  return { view: 'side', frames: rep(base, B, { downLabel: 'Back knee toward floor', upLabel: 'Drive through front heel', topLabel: 'Long split stance, tall chest' }), props: [{ kind: 'dumbbell', at: 'wrist', vertical: true }] };
};
const bss: Builder = () => {
  const base: SidePose = { anchor: 'ankle', ax: 30, ay: 7, torso: 84, neck: 88, thigh: -76, shin: -98, foot: -20, foot2: 178, ik2x: -62, ik2y: 52, ik2w: 1, upper: -92, fore: -92 };
  const B: SidePose = { ...base, torso: 76, thigh: -10, shin: -106 };
  return { view: 'side', frames: rep(base, B, { downLabel: 'Drop straight down', upLabel: 'Drive up through front foot', topLabel: 'Rear foot laces-down on bench' }), props: [{ kind: 'box', x: -96, y: 0, w: 46, h: 44 }, { kind: 'dumbbell', at: 'wrist', vertical: true }] };
};
const stepUp: Builder = () => {
  const A: SidePose = { anchor: 'ankle', ax: 22, ay: 49, torso: 80, neck: 84, thigh: -14, shin: -106, foot: -20, foot2: -20, ik2x: -22, ik2y: 7, ik2w: 1, thigh2: -40, shin2: -112, upper: -92, fore: -92 };
  const B: SidePose = { ...A, torso: 90, neck: 90, thigh: -90, shin: -90, ik2w: 0, foot2: -40 };
  return { view: 'side', frames: pull(A, B, { topLabel: 'Whole foot on the box', upLabel: 'Step up through the heel', bottomLabel: 'Stand tall', downLabel: 'Lower slowly · control' }), props: [{ kind: 'box', x: 0, y: 0, w: 60, h: 42 }, { kind: 'dumbbell', at: 'wrist', vertical: true }] };
};
const hipThrust = (bridge: boolean): Builder => () => {
  const y = bridge ? 9 : 50;
  const base: SidePose = { anchor: 'ankle', ax: 60, ay: 7, torso: 180, neck: 182, thigh: 0, shin: -96, foot: -10, upper: bridge ? -8 : 200, fore: bridge ? -4 : -40, solve: { param: 'torso', joint: 'shoulder', y, lo: 120, hi: 215 } };
  const A = P(base, { thigh: 36, shin: -64 });
  const B = P(base, { thigh: 2, shin: -96 });
  const props: Prop[] = bridge ? [] : [{ kind: 'box', x: -88, y: 0, w: 42, h: 44 }, { kind: 'barOn', at: 'hip', dx: 2, dy: 12 }];
  return { view: 'side', frames: pull(A, B, { topLabel: bridge ? 'Feet flat, knees bent' : 'Upper back on bench edge', upLabel: 'Drive hips up', bottomLabel: 'Squeeze glutes · ribs down', downLabel: 'Lower with control' }), props };
};
const legExt: Builder = () => {
  const base = seatedUpright({ torso: 100, upper: -80, fore: -10, solve: undefined, shin: -100, foot: -40 });
  return { view: 'side', frames: pull(base, P(base, { shin: 4, foot: 60 }), { topLabel: 'Knee lined up with pivot', upLabel: 'Extend fully', bottomLabel: 'Squeeze quads', downLabel: 'Lower slowly · 2–3 s' }), props: [{ kind: 'seat', x: 0, y: 44, w: 30, back: 100, backH: 66 }, { kind: 'pad', at: 'ankle' }] };
};
const legCurlLying: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 56, torso: 180, neck: 172, thigh: 0, shin: 0, foot: -80, upper: 205, fore: 182 };
  return { view: 'side', frames: pull(base, P(base, { shin: 104, foot: 20 }), { topLabel: 'Hips pressed into the pad', upLabel: 'Curl heels to glutes', bottomLabel: 'Squeeze hamstrings', downLabel: 'Lower slowly · 2–3 s' }), props: [{ kind: 'bench', x: -10, y: 47, w: 140 }, { kind: 'pad', at: 'ankle' }] };
};
const legCurlSeated: Builder = () => {
  const base = seatedUpright({ torso: 102, upper: -80, fore: -10, solve: undefined, thigh: 0, shin: -12, foot: 70 });
  return { view: 'side', frames: pull(base, P(base, { shin: -118, foot: -30 }), { topLabel: 'Thigh pad locked down', upLabel: 'Curl heels under', bottomLabel: 'Squeeze hamstrings', downLabel: 'Return slowly' }), props: [{ kind: 'seat', x: 0, y: 44, w: 30, back: 102, backH: 66 }, { kind: 'pad', at: 'ankle' }, { kind: 'pad', at: 'knee' }] };
};
const legPress: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 36, torso: 140, neck: 132, thigh: 58, shin: -18, foot: 70, upper: -56, fore: -10 };
  return { view: 'side', frames: rep(P(base, { thigh: 36, shin: 30 }), base, { topLabel: 'Feet shoulder-width on platform', downLabel: 'Knees toward chest · 2–3 s', upLabel: 'Press · don\'t lock knees' }), props: [{ kind: 'seat', x: 0, y: 28, w: 26, back: 140, backH: 70 }, { kind: 'sled', at: 'ankle', angle: 40 }] };
};
const calfStanding: Builder = () => {
  const base: SidePose = { anchor: 'toe', ax: 18, ay: 16, torso: 90, thigh: -90, shin: -90, foot: 18, upper: -90, fore: -90 };
  return { view: 'side', frames: rep(P(base, { foot: -52 }), base, { topLabel: 'Balls of feet on the edge', downLabel: 'Heels down · deep stretch', upLabel: 'Rise as high as possible', bottomLabel: 'Pause in the stretch' }), props: [{ kind: 'box', x: 0, y: 0, w: 28, h: 14 }, { kind: 'barOn', at: 'shoulder', dx: -6, dy: 5, plates: false }] };
};
const calfSeated: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 0, ay: 58, torso: 92, neck: 90, thigh: 0, shin: -90, foot: 14, upper: -60, fore: 0, solve: { param: 'thigh', joint: 'toe', y: 16, lo: -40, hi: 40 } };
  return { view: 'side', frames: rep(P(base, { foot: -45 }), base, { topLabel: 'Pad snug on lower thighs', downLabel: 'Heels down · stretch', upLabel: 'Press up on toes' }), props: [{ kind: 'seat', x: 0, y: 50, w: 30 }, { kind: 'box', x: 34, y: 0, w: 26, h: 14 }, { kind: 'pad', at: 'knee' }] };
};

// ---- core ----
const plank: Builder = () => {
  const base: SidePose = { anchor: 'elbow', ax: 40, ay: 6, torso: 8, neck: 4, thigh: 188, shin: 188, line: 0, foot: -100, upper: -90, fore: 0, solve: toeDown('torso', -15, 40, 1) };
  return { view: 'side', frames: hold(base, P(base, { torso: 9 })), props: [] };
};
const sidePlank: Builder = () => ({
  view: 'front',
  frames: hold(F({ cy: 30, cx: -10, tilt: -68, armR: 112, foreR: -100, armL: 20, foreL: 140 }), F({ cy: 31, cx: -10, tilt: -69, armR: 112, foreR: -100, armL: 20, foreL: 140 }), 'Hold · hips high, body straight'),
  props: [],
  floorY: 0,
});
const deadBug: Builder = () => {
  const base: SidePose = { anchor: 'hip', ax: 10, ay: 12, torso: 180, neck: 178, thigh: 90, shin: 0, foot: 30, upper: 90, fore: 90 };
  return { view: 'side', frames: rep(base, P(base, { upper: 170, fore: 172, thigh2: 8, shin2: 6, foot2: 10 }), { topLabel: 'Low back pressed to floor', downLabel: 'Opposite arm & leg reach long', upLabel: 'Return · then switch sides', bottomLabel: 'Exhale fully' }), props: [] };
};
const birdDog: Builder = () => {
  const base: SidePose = { anchor: 'knee', ax: -25, ay: 6, torso: 2, neck: 0, thigh: -90, shin: 180, foot: 182, upper: -90, fore: -90, solve: { param: 'torso', joint: 'wrist2', y: 3, lo: -20, hi: 25 } };
  return { view: 'side', frames: rep(base, P(base, { upper: 4, fore: 4, thigh2: 182, shin2: 182, foot2: 182 }), { topLabel: 'Hands under shoulders, flat back', downLabel: 'Reach opposite arm & leg', upLabel: 'Return · switch sides', bottomLabel: 'Hold 2 s · hips level' }), props: [] };
};
const hangingKnee: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 0, ay: 196, torso: 90, neck: 90, thigh: -94, shin: -98, foot: -60, upper: 92, fore: 90 };
  return { view: 'side', frames: pull(base, P(base, { torso: 98, thigh: 12, shin: -78, foot: -20 }), { topLabel: 'Dead hang, shoulders active', upLabel: 'Curl knees up · tilt pelvis', bottomLabel: 'Squeeze abs', downLabel: 'Lower slowly · no swing' }), props: [{ kind: 'pullbar', x: 0, y: 196 }] };
};
const cableCrunch: Builder = () => {
  const base: SidePose = { anchor: 'knee', ax: 10, ay: 6, torso: 96, neck: 96, thigh: -90, shin: 180, foot: 178, upper: 60, fore: -120 };
  const B: SidePose = { ...base, torso: 22, neck: 0, upper: -14, fore: -194 };
  return { view: 'side', frames: pull(base, B, { topLabel: 'Kneel, rope by your head', upLabel: 'Crunch ribs to hips', bottomLabel: 'Squeeze abs', downLabel: 'Return slowly · stretch' }), props: [{ kind: 'cable', from: [-26, 200], to: 'wrist', handle: 'rope' }] };
};
const pallof: Builder = () => {
  const base = P(STAND, { thigh: -80, shin: -100, upper: -112, fore: 22 });
  return { view: 'side', frames: pull(base, P(base, { upper: -6, fore: -4 }), { topLabel: 'Cable pulls from your side', upLabel: 'Press straight out', bottomLabel: 'Hold 2 s · don\'t rotate', downLabel: 'Return to chest' }), props: [{ kind: 'cable', from: [-30, 110], to: 'wrist', handle: 'single' }] };
};


// ---- warm-up (dynamic) ----
const dyn = (A: SidePose | FrontPose, B: SidePose | FrontPose, a = 'Smooth & controlled', b = a, t = 0.9): Keyframe[] => [
  { pose: A, t: 0.15, label: a }, { pose: B, t, label: b, con: true }, { pose: B, t: 0.1, label: b }, { pose: A, t, label: a },
];
const jumpingJacks: Builder = () => ({ view: 'front', frames: dyn(F({ armL: 12, armR: 12, legSpread: 0 }), F({ armL: 165, armR: 165, legSpread: 1, cy: 98 }), 'Light & springy', 'Arms up, feet out', 0.35), props: [] });
const armCircles: Builder = () => ({ view: 'front', frames: [
  { pose: F({ armL: 85, armR: 85, foreL: 0, foreR: 0 }), t: 0.2, label: 'Small circles, arms long' },
  { pose: F({ armL: 100, armR: 100, horizL: 30, horizR: 30 }), t: 0.35, label: 'Small circles, arms long' },
  { pose: F({ armL: 85, armR: 85, horizL: 60, horizR: 60 }), t: 0.35, label: 'Small circles, arms long' },
  { pose: F({ armL: 70, armR: 70, horizL: 30, horizR: 30 }), t: 0.35, label: 'Small circles, arms long' },
  { pose: F({ armL: 85, armR: 85, foreL: 0, foreR: 0 }), t: 0.35, label: 'Small circles, arms long' },
], props: [] });
const QUAD: SidePose = { anchor: 'knee', ax: -25, ay: 6, torso: 2, neck: 0, thigh: -90, shin: 180, foot: 182, upper: -90, fore: -90, solve: { param: 'torso', joint: 'wrist', y: 3, lo: -20, hi: 25 } };
const catCow: Builder = () => ({ view: 'side', frames: dyn(P(QUAD, { neck: 25 }), P(QUAD, { neck: -45 }), 'Cow: chest forward, look up', 'Cat: round the back, chin in', 1.4), props: [] });
const legSwings: Builder = () => {
  const base: SidePose = { ...STAND, upper: -40, fore: -20, thigh2: -55, shin2: -70 };
  return { view: 'side', frames: dyn(base, { ...base, thigh2: -128, shin2: -120 }, 'Swing forward', 'Swing back · stay tall', 0.7), props: [{ kind: 'post', x: 34, y: 0, h: 110 }] };
};
const bwHinge: Builder = () => {
  const A = P(STAND, { upper: -115, fore: 60 });
  const B = P(STAND, { torso: 24, neck: 35, thigh: -68, shin: -97, upper: -40, fore: 110 });
  return { view: 'side', frames: dyn(A, B, 'Hands on hips, tall', 'Push hips back, flat back', 1.2), props: [] };
};
const inclinePushup: Builder = () => {
  const base: SidePose = { anchor: 'wrist', ax: 40, ay: 48, torso: 32, neck: 34, thigh: 212, shin: 212, line: 0, foot: -100, upper: -92, fore: -92, solve: toeDown('torso', 10, 70, 1) };
  return { view: 'side', frames: dyn(base, P(base, { upper: -165, fore: -60 }), 'Hands on a bench', 'Chest to bench', 1.0), props: [{ kind: 'box', x: 24, y: 0, w: 46, h: 44 }] };
};

// ---- cool-down (static holds) ----
const breathe = (A: SidePose | FrontPose, B: SidePose | FrontPose, label: string): Keyframe[] => [{ pose: A, t: 2.2, label }, { pose: B, t: 2.2, label }];
const stChest: Builder = () => {
  const A = P(STAND, { torso: 86, neck: 88, thigh: -84, shin: -95, thigh2: -100, upper: 182, fore: 92 });
  return { view: 'side', frames: breathe(A, P(A, { torso: 82, upper: 186 }), 'Forearm on the doorframe · lean through'), props: [{ kind: 'post', x: -38, y: 0, h: 175 }] };
};
const stLat: Builder = () => ({ view: 'front', frames: breathe(F({ armL: 172, armR: 165, foreL: 0, foreR: 10, tilt: 10 }), F({ armL: 172, armR: 165, foreL: 0, foreR: 10, tilt: 15 }), 'Reach up & over · feel the side'), props: [] });
const stCross: Builder = () => ({ view: 'front', frames: breathe(F({ armR: 90, horizR: 118, foreR: 0, armL: 70, horizL: 100, foreL: 60 }), F({ armR: 90, horizR: 124, foreR: 0, armL: 70, horizL: 104, foreL: 62 }), 'Pull arm across the chest'), props: [] });
const stTriceps: Builder = () => ({ view: 'front', frames: breathe(F({ armR: 172, foreR: 150, armL: 150, foreL: 110 }), F({ armR: 176, foreR: 152, armL: 152, foreL: 112 }), 'Elbow up, hand down the back'), props: [] });
const stQuad: Builder = () => {
  const A: SidePose = { ...STAND, upper: 4, fore: 14, upper2: -118, fore2: -96, thigh2: -94, shin2: 104, foot2: 150 };
  return { view: 'side', frames: breathe(A, { ...A, thigh2: -98 }, 'Heel to glute · knees together'), props: [{ kind: 'post', x: 44, y: 0, h: 170 }] };
};
const stHam: Builder = () => {
  const A = P(STAND, { torso: 30, neck: 20, thigh: -88, shin: -92, upper: -82, fore: -82 });
  return { view: 'side', frames: breathe(A, P(A, { torso: 26, upper: -80, fore: -80 }), 'Hinge, legs nearly straight · reach'), props: [] };
};
const stHipFlexor: Builder = () => {
  const A: SidePose = { anchor: 'ankle', ax: 30, ay: 7, torso: 92, neck: 92, thigh: -12, shin: -100, foot: -20, foot2: 178, ik2x: -60, ik2y: 6, ik2w: 1, upper: -110, fore: 60 };
  return { view: 'side', frames: breathe(A, { ...A, thigh: -8, shin: -106 }, 'Back knee down · hips forward'), props: [] };
};
const stKnees: Builder = () => {
  const A: SidePose = { anchor: 'hip', ax: 10, ay: 12, torso: 180, neck: 172, thigh: 118, shin: 62, foot: 80, upper: 64, fore: 12 };
  return { view: 'side', frames: breathe(A, { ...A, thigh: 135, shin: 26 }, 'Hug knees to chest · relax the back'), props: [] };
};
const stCalf: Builder = () => {
  const A: SidePose = { anchor: 'ankle', ax: 20, ay: 7, torso: 62, neck: 66, thigh: -60, shin: -105, foot: -20, foot2: -8, ik2x: -62, ik2y: 7, ik2w: 1, upper: 22, fore: 30 };
  return { view: 'side', frames: breathe(A, { ...A, thigh: -55 }, 'Back heel down · lean into the wall'), props: [{ kind: 'post', x: 66, y: 0, h: 170 }] };
};
const stChild: Builder = () => {
  const A: SidePose = { anchor: 'knee', ax: 20, ay: 6, torso: -14, neck: -20, thigh: -22, shin: 180, foot: 182, upper: -4, fore: 0 };
  return { view: 'side', frames: breathe(A, { ...A, torso: -16 }, 'Sit back on heels · arms long · breathe'), props: [] };
};

const BUILDERS: Record<AnimKey, Builder> = {
  'squat-back': squat('back'), 'squat-front': squat('front'), 'squat-goblet': squat('goblet'), 'squat-bw': squat('bw'), 'leg-press': legPress,
  'rdl-bar': hinge('bar'), 'rdl-db': hinge('db'), deadlift: hinge('deadlift'),
  'bench-bar': bench('bar'), 'bench-db': bench('db'), 'bench-close': bench('close'), 'incline-db': inclineDb, 'machine-press': machinePress,
  pushup, dips, 'pike-pushup': pikePushup,
  ohp, 'db-shoulder-press': dbShoulderPress, 'lateral-raise': lateralRaise, 'cable-lateral': cableLateral, 'rear-delt-fly': rearDeltFly,
  'cable-fly': cableFly, 'band-pull-apart': bandPullApart, 'face-pull': facePull,
  'row-bar': rowBar, 'row-db': rowDb, 'row-chest': rowChest, 'row-cable': rowCable, pulldown, pullup: pullup(false), chinup: pullup(true),
  'inverted-row': invertedRow, 'straight-arm': straightArm,
  'curl-bar': curl('bar'), 'curl-db': curl('db'), 'curl-hammer': curl('hammer'), 'curl-incline': curlIncline, pushdown, 'oh-triceps': ohTriceps, skullcrusher,
  lunge, 'split-squat-bss': bss, 'step-up': stepUp, 'hip-thrust': hipThrust(false), 'glute-bridge': hipThrust(true), 'leg-ext': legExt,
  'leg-curl-lying': legCurlLying, 'leg-curl-seated': legCurlSeated, 'calf-standing': calfStanding, 'calf-seated': calfSeated,
  plank, 'side-plank': sidePlank, 'dead-bug': deadBug, 'bird-dog': birdDog, 'hanging-knee': hangingKnee, 'cable-crunch': cableCrunch, pallof,
  'jumping-jacks': jumpingJacks, 'arm-circles': armCircles, 'cat-cow': catCow, 'leg-swings': legSwings, 'bw-hinge': bwHinge, 'incline-pushup': inclinePushup,
  'st-chest': stChest, 'st-lat': stLat, 'st-crossbody': stCross, 'st-triceps': stTriceps, 'st-quad': stQuad, 'st-hamstring': stHam, 'st-hipflexor': stHipFlexor,
  'st-knees': stKnees, 'st-calf': stCalf, 'st-child': stChild,
};

export const ANIM_KEYS = Object.keys(BUILDERS) as AnimKey[];

const cache = new Map<string, Animation>();
export function getAnimation(key: AnimKey, muscles: Muscle[]): Animation {
  const id = key + '|' + muscles.join(',');
  const hit = cache.get(id);
  if (hit) return hit;
  const base = BUILDERS[key]();
  const anim: Animation = { ...base, muscles };
  anim.bounds = autoBounds(anim);
  cache.set(id, anim);
  return anim;
}

function autoBounds(anim: Animation): [number, number, number, number] {
  let x0 = Infinity, y0 = 0, x1 = -Infinity, y1 = -Infinity;
  const total = totalDuration(anim);
  const add = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); y0 = Math.min(y0, y); };
  if (anim.view === 'front') {
    return [-95, -5, 95, 205];
  }
  for (let i = 0; i < 24; i++) {
    const s = sample(anim, (i / 24) * total);
    const j = solvePose(s.pose as SidePose);
    for (const v of Object.values(j)) add(v[0], v[1]);
  }
  for (const p of anim.props ?? []) {
    if (p.kind === 'cable') add(p.from[0], p.from[1]);
    if (p.kind === 'box') { add(p.x, p.y + p.h); add(p.x + p.w, 0); }
    if (p.kind === 'bench') { add(p.x - p.w / 2, p.y); add(p.x + p.w / 2, p.y); }
    if (p.kind === 'pullbar') add(p.x, p.y + 6);
  }
  const padX = 32, padY = 26;
  let w = x1 - x0 + padX * 2, h = y1 - y0 + padY + 18;
  // keep a pleasant aspect (≈ 4:3 landscape .. 3:4 portrait)
  const cx = (x0 + x1) / 2;
  if (w < h * 0.9) w = h * 0.9;
  if (h < w * 0.62) h = w * 0.62;
  return [cx - w / 2, Math.min(y0, 0) - 4, cx + w / 2, Math.min(y0, 0) - 4 + h];
}

/** Every animation (without muscle highlights) for the native renderer: keyframes, props and framing. */
export function ANIMATIONS(): Record<string, Omit<Animation, 'muscles'>> {
  const out: Record<string, Omit<Animation, 'muscles'>> = {};
  for (const k of ANIM_KEYS) { const a = getAnimation(k, []); out[k] = { view: a.view, frames: a.frames, props: a.props, floorY: a.floorY, bounds: a.bounds }; }
  return out;
}

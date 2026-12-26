// The full exercise library (897 moves from free-exercise-db, public domain) as Forma exercises.
// They are searchable and can be added to a plan by hand, but Forma never picks them on its own:
// the curated exercises (with ratings, Arabic text, real-photo demos and form tips) stay the defaults.
import type { AnimKey } from '../anim/library';
import type { Muscle } from '../anim/figure';
import { CATALOG_RAW } from './catalog.data';
import type { Equip, Exercise, Group, LoadKind, Pattern } from './exercises';

export const CATALOG_PHOTO_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

const GROUP: Record<string, Group | undefined> = {
  abdominals: 'abs', biceps: 'biceps', calves: 'calves', chest: 'chest', glutes: 'glutes', hamstrings: 'hamstrings',
  lats: 'back', 'middle back': 'back', 'lower back': 'back', traps: 'back', quadriceps: 'quads', triceps: 'triceps',
  abductors: 'glutes', adductors: 'quads', forearms: undefined, neck: undefined, shoulders: undefined,
};
const MUSCLE: Record<string, Muscle | undefined> = {
  abdominals: 'abs', biceps: 'biceps', calves: 'calves', chest: 'chest', glutes: 'glutes', hamstrings: 'hamstrings', lats: 'lats',
  'middle back': 'back', 'lower back': 'lowerBack', traps: 'traps', quadriceps: 'quads', triceps: 'triceps', forearms: 'forearms',
  adductors: 'adductors', abductors: 'glutes',
};

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

function shoulderGroup(name: string): Group {
  const n = name.toLowerCase();
  if (/rear|reverse fly|face pull|bent.over.*(raise|fly)|pull.apart/.test(n)) return 'rearDelts';
  if (/lateral|side raise|upright row/.test(n)) return 'sideDelts';
  return 'frontDelts';
}
function groups(list: string[], name: string): Group[] {
  const out: Group[] = [];
  for (const m of list) {
    const g = m === 'shoulders' ? shoulderGroup(name) : GROUP[m];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

function equipment(e: string): Equip[] {
  switch (e) {
    case 'barbell': return ['barbell'];
    case 'dumbbell': case 'kettlebells': return ['dumbbell'];
    case 'cable': return ['cable'];
    case 'machine': return ['machine'];
    case 'bands': return ['band'];
    case 'e-z curl bar': return ['ezbar'];
    default: return [];
  }
}
function loadKind(e: string): LoadKind {
  return e === 'barbell' || e === 'e-z curl bar' ? 'barbell' : e === 'dumbbell' || e === 'kettlebells' ? 'dumbbell' : e === 'cable' ? 'cable' : e === 'machine' ? 'machine' : 'bodyweight';
}

function pattern(name: string, g: Group | undefined, force: string, mech: string): Pattern {
  const n = name.toLowerCase();
  const compound = mech === 'c';
  switch (g) {
    case 'chest': return /fly|flye|crossover|pec deck/.test(n) ? 'chestIso' : 'hpush';
    case 'frontDelts': return /raise/.test(n) ? 'sideDelt' : 'vpush';
    case 'sideDelts': return 'sideDelt';
    case 'rearDelts': return 'rearDelt';
    case 'back': return /pull.?up|chin|pulldown|pull-down|pullover/.test(n) ? 'vpull' : /deadlift|good morning|hyperextension|back extension/.test(n) ? 'hinge' : 'hpull';
    case 'biceps': return 'biceps';
    case 'triceps': return /press|dip/.test(n) && compound ? 'hpush' : 'triceps';
    case 'quads': return /lunge|split|step.?up/.test(n) ? 'lunge' : /extension/.test(n) ? 'quadIso' : compound || force === 'push' ? 'squat' : 'quadIso';
    case 'hamstrings': return /curl/.test(n) ? 'hamIso' : 'hinge';
    case 'glutes': return /lunge|split|step/.test(n) ? 'lunge' : 'glute';
    case 'calves': return 'calf';
    default: return 'core';
  }
}

function anim(p: Pattern, name: string, e: string): AnimKey {
  const n = name.toLowerCase();
  const db = e === 'dumbbell' || e === 'kettlebells', bar = e === 'barbell' || e === 'e-z curl bar', body = e === 'body only';
  switch (p) {
    case 'hpush': return body ? (/dip/.test(n) ? 'dips' : 'pushup') : e === 'machine' ? 'machine-press' : /incline/.test(n) && db ? 'incline-db' : db ? 'bench-db' : /close/.test(n) ? 'bench-close' : 'bench-bar';
    case 'chestIso': return 'cable-fly';
    case 'vpush': return body ? 'pike-pushup' : bar ? 'ohp' : 'db-shoulder-press';
    case 'sideDelt': return e === 'cable' ? 'cable-lateral' : 'lateral-raise';
    case 'rearDelt': return /face/.test(n) ? 'face-pull' : e === 'bands' ? 'band-pull-apart' : 'rear-delt-fly';
    case 'vpull': return /chin/.test(n) ? 'chinup' : body ? 'pullup' : /straight/.test(n) ? 'straight-arm' : 'pulldown';
    case 'hpull': return body ? 'inverted-row' : bar ? 'row-bar' : e === 'cable' ? 'row-cable' : db ? 'row-db' : 'row-chest';
    case 'biceps': return /hammer/.test(n) ? 'curl-hammer' : /incline/.test(n) ? 'curl-incline' : bar ? 'curl-bar' : 'curl-db';
    case 'triceps': return /overhead|french/.test(n) ? 'oh-triceps' : e === 'cable' ? 'pushdown' : 'skullcrusher';
    case 'squat': return e === 'machine' ? 'leg-press' : /front/.test(n) ? 'squat-front' : bar ? 'squat-back' : db ? 'squat-goblet' : 'squat-bw';
    case 'hinge': return /deadlift/.test(n) && !/romanian|stiff/.test(n) ? 'deadlift' : db ? 'rdl-db' : 'rdl-bar';
    case 'lunge': return /split|bulgarian/.test(n) ? 'split-squat-bss' : /step/.test(n) ? 'step-up' : 'lunge';
    case 'glute': return /bridge/.test(n) ? 'glute-bridge' : 'hip-thrust';
    case 'quadIso': return 'leg-ext';
    case 'hamIso': return /seated/.test(n) ? 'leg-curl-seated' : 'leg-curl-lying';
    case 'calf': return /seated/.test(n) ? 'calf-seated' : 'calf-standing';
    default: return /plank/.test(n) ? 'plank' : /crunch/.test(n) && e === 'cable' ? 'cable-crunch' : /knee|leg raise/.test(n) ? 'hanging-knee' : 'dead-bug';
  }
}

const BW: Record<LoadKind, number> = { barbell: 0.3, dumbbell: 0.08, cable: 0.15, machine: 0.25, bodyweight: 0 };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Every catalog move, skipping ones that duplicate a curated exercise by name. */
export function catalogExercises(curated: Exercise[]): Exercise[] {
  const names = new Set(curated.map((e) => norm(e.name)));
  const out: Exercise[] = [];
  for (const [id, name, category, level, mech, force, eq, prim, sec, steps, images] of CATALOG_RAW) {
    if (names.has(norm(name))) continue;
    const primary = groups(prim, name);
    const secondary = groups(sec, name).filter((g) => !primary.includes(g));
    const p = pattern(name, primary[0], force, mech);
    const kind = loadKind(eq);
    const timed = /plank|hold|stretch|wall sit/i.test(name) || category === 'stretching';
    out.push({
      id: 'x-' + id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      name, anim: anim(p, name, eq), pattern: p, equipment: equipment(eq), level: Math.min(3, Math.max(1, level)) as 1 | 2 | 3,
      compound: mech === 'c', primary: primary.length ? primary : ['abs'], secondary,
      highlight: [...new Set([...prim, ...sec].map((m) => MUSCLE[m]).filter((m): m is Muscle => !!m))],
      setup: steps[0] ?? '', steps: steps.slice(1),
      breathing: 'Breathe in before the hard part, out as you push or pull.',
      rom: 'Use the full range you can control without pain.',
      mistakes: [], safety: ['Start light and learn the movement before adding weight.'],
      alts: [], avoid: /good morning|deadlift|hyperextension/i.test(name) ? ['lowerBack'] : [],
      load: { kind, bw: BW[kind], perHand: kind === 'dumbbell' },
      video: { yt: '', source: '' },
      timed, unilateral: /single|one.arm|one.leg|alternat/i.test(name) || undefined,
      musclesText: { primary: cap(prim.join(', ')), secondary: cap(sec.join(', ')) },
      catalog: true, category, photos: images.map((i) => CATALOG_PHOTO_BASE + i),
    });
  }
  return out;
}

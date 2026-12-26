import { ratingOf, TIER_ORDER } from '../data/ratings';
import { EX_BY_ID, type Exercise, type Group, type Pattern } from '../data/exercises';
import type { AppState, Goal, Profile, SessionType, SplitKind } from '../types';
import { addDays, dayDiff, isoDate, startOfWeek } from './dates';
import { t } from '../i18n';

// ---------------------------------------------------------------------------
// Split selection
// ---------------------------------------------------------------------------
export interface SplitChoice { split: SplitKind; title: string; reasons: string[]; perMuscle: number }

export const SPLIT_TITLE: Record<SplitKind, string> = {
  fullBody: 'Full Body', upperLower: 'Upper / Lower', ppl: 'Push / Pull / Legs', ulppl: 'Upper / Lower + Push / Pull / Legs',
};

export function recommendSplit(p: Pick<Profile, 'trainingDays' | 'experience' | 'sessionMinutes'>): SplitChoice {
  const n = p.trainingDays.length;
  if (n <= 3) {
    return {
      split: 'fullBody', title: SPLIT_TITLE.fullBody, perMuscle: n,
      reasons: [
        t('With {n} training days, full-body sessions are the only way to hit every muscle {n}× a week.', { n }),
        t('Research favours training each muscle at least twice a week.'),
        t('Each session starts with a big lift for legs, a push and a pull, so nothing gets skipped.'),
      ],
    };
  }
  if (n === 4) {
    return {
      split: 'upperLower', title: SPLIT_TITLE.upperLower, perMuscle: 2,
      reasons: [
        t('Four days split perfectly into Upper · Lower · Upper · Lower — every muscle is trained twice a week.'),
        t('Upper and lower days alternate, so the same muscles never work on back-to-back days.'),
        t('Sessions stay a manageable length while weekly sets per muscle hit the ~10+ range linked to the best growth.'),
        t('Push/Pull/Legs on 4 days only hits each muscle about 1.3× a week.'),
      ],
    };
  }
  if (n === 5) {
    return {
      split: 'ulppl', title: SPLIT_TITLE.ulppl, perMuscle: 2,
      reasons: [
        t('Upper · Lower · Push · Pull · Legs trains every muscle twice in 5 days.'),
        t('Push and Pull days give extra focus to chest, shoulders, back and arms.'),
      ],
    };
  }
  return {
    split: 'ppl', title: SPLIT_TITLE.ppl, perMuscle: 2,
    reasons: [
      t('With 6 days, Push · Pull · Legs runs twice a week — every muscle twice, with lots of recovery between hits.'),
    ],
  };
}

export function effectiveSplit(p: Profile): SplitKind {
  if (p.splitPref === 'recommended') return recommendSplit(p).split;
  return p.splitPref;
}

export function sequenceFor(split: SplitKind, nDays: number): SessionType[] {
  switch (split) {
    case 'fullBody': return nDays >= 3 ? ['fullA', 'fullB', 'fullC'] : ['fullA', 'fullB'];
    case 'upperLower': return ['upperA', 'lowerA', 'upperB', 'lowerB'];
    case 'ppl': return ['push', 'pull', 'legs'];
    case 'ulppl': return ['upperA', 'lowerA', 'push', 'pull', 'legs'];
  }
}

export function perMuscleFrequency(split: SplitKind, nDays: number): number {
  if (split === 'ppl') return Math.round((nDays / 3) * 10) / 10;
  if (split === 'upperLower') return Math.round((nDays / 2) * 10) / 10;
  if (split === 'fullBody') return nDays;
  return 2;
}

export const SESSION_TITLE: Record<SessionType, string> = {
  upperA: 'Upper A', upperB: 'Upper B', lowerA: 'Lower A', lowerB: 'Lower B',
  push: 'Push', pull: 'Pull', legs: 'Legs', fullA: 'Full Body A', fullB: 'Full Body B', fullC: 'Full Body C',
};
export const SESSION_FOCUS: Record<SessionType, string> = {
  upperA: 'Chest · Back · Shoulders · Arms — strength focus', upperB: 'Back · Upper chest · Shoulders · Arms',
  lowerA: 'Quads · Hamstrings · Glutes · Calves · Core', lowerB: 'Hips · Glutes · Hamstrings · Quads · Core',
  push: 'Chest · Shoulders · Triceps', pull: 'Back · Rear delts · Biceps', legs: 'Quads · Hamstrings · Glutes · Calves · Core',
  fullA: 'Squat · Press · Row', fullB: 'Hinge · Pull-down · Incline press', fullC: 'Leg press · Press · Row · Glutes',
};

// ---------------------------------------------------------------------------
// Session templates (slots in the order they are performed: big → small)
// ---------------------------------------------------------------------------
export type Role = 'main' | 'secondary' | 'accessory';
// focus: a muscle that matters most for looking bigger (chest, side delts, arms, calves) gets an extra set
interface Slot { key: string; role: Role; options: string[]; focus?: boolean; keep?: boolean }

const SLOTS: Record<SessionType, Slot[]> = {
  upperA: [
    { key: 'hpush', role: 'main', options: ['bench-press', 'db-bench', 'machine-press', 'push-up'], focus: true },
    { key: 'hpull', role: 'main', options: ['barbell-row', 'chest-supported-row', 'seated-cable-row', 'db-row', 'inverted-row'] },
    { key: 'vpush', role: 'secondary', options: ['db-shoulder-press', 'ohp', 'pike-push-up'] },
    { key: 'vpull', role: 'secondary', options: ['lat-pulldown', 'pull-up', 'chin-up', 'inverted-row'] },
    { key: 'side', role: 'accessory', options: ['lateral-raise', 'cable-lateral-raise'], focus: true },
    { key: 'triceps', role: 'accessory', options: ['overhead-triceps', 'skull-crusher', 'triceps-pushdown', 'close-grip-bench', 'dips'], focus: true },
    { key: 'biceps', role: 'accessory', options: ['db-curl', 'barbell-curl', 'hammer-curl'], focus: true },
  ],
  upperB: [
    { key: 'vpull', role: 'main', options: ['pull-up', 'lat-pulldown', 'chin-up', 'inverted-row'] },
    { key: 'hpush', role: 'main', options: ['incline-db-press', 'machine-press', 'db-bench', 'push-up'] },
    { key: 'hpull', role: 'secondary', options: ['seated-cable-row', 'chest-supported-row', 'db-row', 'inverted-row'] },
    { key: 'chest', role: 'accessory', options: ['cable-fly', 'dips', 'push-up'], focus: true },
    { key: 'side', role: 'accessory', options: ['cable-lateral-raise', 'lateral-raise'], focus: true },
    { key: 'rear', role: 'accessory', options: ['face-pull', 'rear-delt-fly', 'band-pull-apart'] },
    { key: 'triceps', role: 'accessory', options: ['skull-crusher', 'overhead-triceps', 'triceps-pushdown'], focus: true },
    { key: 'biceps', role: 'accessory', options: ['incline-curl', 'hammer-curl', 'db-curl'], focus: true },
  ],
  lowerA: [
    { key: 'squat', role: 'main', options: ['back-squat', 'goblet-squat', 'leg-press', 'front-squat', 'bodyweight-squat'] },
    { key: 'hinge', role: 'main', options: ['rdl', 'db-rdl', 'hip-thrust', 'glute-bridge'] },
    { key: 'lunge', role: 'secondary', options: ['bulgarian-split-squat', 'walking-lunge', 'reverse-lunge', 'step-up', 'leg-press'] },
    { key: 'ham', role: 'accessory', options: ['leg-curl-seated', 'leg-curl-lying', 'db-rdl'] },
    { key: 'calf', role: 'accessory', options: ['standing-calf-raise', 'seated-calf-raise'], focus: true },
    { key: 'side', role: 'accessory', options: ['lateral-raise', 'cable-lateral-raise'], focus: true },
    { key: 'core', role: 'accessory', options: ['hanging-knee-raise', 'cable-crunch', 'dead-bug', 'plank'] },
  ],
  lowerB: [
    // squat pattern first: lower A already opens with the hip hinge
    { key: 'squat', role: 'main', options: ['leg-press', 'back-squat', 'front-squat', 'goblet-squat', 'bodyweight-squat'] },
    { key: 'glute', role: 'secondary', options: ['hip-thrust', 'glute-bridge'] },
    { key: 'quad', role: 'accessory', options: ['leg-extension', 'reverse-lunge', 'step-up'] },
    { key: 'ham', role: 'accessory', options: ['leg-curl-seated', 'leg-curl-lying'] },
    { key: 'calf', role: 'accessory', options: ['seated-calf-raise', 'standing-calf-raise'], focus: true },
    { key: 'core', role: 'accessory', options: ['pallof-press', 'plank', 'side-plank', 'dead-bug'] },
  ],
  push: [
    { key: 'hpush', role: 'main', options: ['bench-press', 'db-bench', 'machine-press', 'push-up'] },
    { key: 'vpush', role: 'secondary', options: ['db-shoulder-press', 'ohp', 'pike-push-up'] },
    { key: 'hpush2', role: 'secondary', options: ['incline-db-press', 'machine-press', 'dips', 'push-up'] },
    { key: 'chest', role: 'accessory', options: ['cable-fly', 'dips', 'push-up'] },
    { key: 'side', role: 'accessory', options: ['lateral-raise', 'cable-lateral-raise'] },
    { key: 'triceps', role: 'accessory', options: ['overhead-triceps', 'triceps-pushdown', 'skull-crusher', 'close-grip-bench'] },
    { key: 'triceps2', role: 'accessory', options: ['overhead-triceps', 'triceps-pushdown', 'skull-crusher'] },
  ],
  pull: [
    { key: 'vpull', role: 'main', options: ['pull-up', 'lat-pulldown', 'chin-up', 'inverted-row'] },
    { key: 'hpull', role: 'main', options: ['barbell-row', 'chest-supported-row', 'db-row', 'inverted-row'] },
    { key: 'hpull2', role: 'secondary', options: ['seated-cable-row', 'db-row', 'chest-supported-row'] },
    { key: 'lats', role: 'accessory', options: ['straight-arm-pulldown', 'lat-pulldown'] },
    { key: 'rear', role: 'accessory', options: ['face-pull', 'rear-delt-fly', 'band-pull-apart'] },
    { key: 'biceps', role: 'accessory', options: ['db-curl', 'barbell-curl'] },
    { key: 'biceps2', role: 'accessory', options: ['hammer-curl', 'incline-curl'] },
  ],
  legs: [
    { key: 'squat', role: 'main', options: ['back-squat', 'goblet-squat', 'leg-press', 'front-squat', 'bodyweight-squat'] },
    { key: 'hinge', role: 'main', options: ['rdl', 'db-rdl', 'hip-thrust'] },
    { key: 'squat2', role: 'secondary', options: ['leg-press', 'bulgarian-split-squat', 'goblet-squat', 'walking-lunge'] },
    { key: 'ham', role: 'accessory', options: ['leg-curl-seated', 'leg-curl-lying'] },
    { key: 'quad', role: 'accessory', options: ['leg-extension', 'walking-lunge', 'reverse-lunge'] },
    { key: 'calf', role: 'accessory', options: ['standing-calf-raise', 'seated-calf-raise'] },
    { key: 'core', role: 'accessory', options: ['hanging-knee-raise', 'cable-crunch', 'plank'] },
  ],
  fullA: [
    { key: 'squat', role: 'main', options: ['back-squat', 'goblet-squat', 'leg-press', 'bodyweight-squat'] },
    { key: 'hpush', role: 'main', options: ['bench-press', 'db-bench', 'machine-press', 'push-up'] },
    { key: 'hpull', role: 'secondary', options: ['seated-cable-row', 'chest-supported-row', 'db-row', 'inverted-row'] },
    { key: 'ham', role: 'secondary', options: ['leg-curl-seated', 'db-rdl', 'glute-bridge'] },
    { key: 'side', role: 'accessory', options: ['lateral-raise', 'cable-lateral-raise'] },
    { key: 'biceps', role: 'accessory', options: ['db-curl', 'hammer-curl'] },
    { key: 'core', role: 'accessory', options: ['plank', 'dead-bug'] },
  ],
  fullB: [
    { key: 'hinge', role: 'main', options: ['rdl', 'db-rdl', 'hip-thrust'] },
    { key: 'vpull', role: 'main', options: ['lat-pulldown', 'pull-up', 'chin-up', 'inverted-row'] },
    { key: 'hpush', role: 'secondary', options: ['incline-db-press', 'db-bench', 'push-up'] },
    { key: 'lunge', role: 'secondary', options: ['bulgarian-split-squat', 'reverse-lunge', 'step-up'] },
    { key: 'rear', role: 'accessory', options: ['face-pull', 'rear-delt-fly', 'band-pull-apart'] },
    { key: 'triceps', role: 'accessory', options: ['overhead-triceps', 'triceps-pushdown', 'skull-crusher'] },
    { key: 'calf', role: 'accessory', options: ['standing-calf-raise', 'seated-calf-raise'] },
  ],
  fullC: [
    { key: 'squat', role: 'main', options: ['leg-press', 'goblet-squat', 'front-squat', 'bodyweight-squat'] },
    { key: 'hpush', role: 'main', options: ['machine-press', 'db-bench', 'bench-press', 'push-up'] },
    { key: 'hpull', role: 'secondary', options: ['chest-supported-row', 'barbell-row', 'db-row', 'inverted-row'] },
    { key: 'glute', role: 'secondary', options: ['hip-thrust', 'glute-bridge'] },
    { key: 'vpush', role: 'accessory', options: ['db-shoulder-press', 'lateral-raise', 'pike-push-up'] },
    { key: 'biceps', role: 'accessory', options: ['hammer-curl', 'db-curl'] },
    { key: 'core', role: 'accessory', options: ['hanging-knee-raise', 'cable-crunch', 'pallof-press', 'dead-bug'] },
  ],
};

export function slotKey(type: SessionType, key: string) { return `${type}.${key}`; }

// Which slots a "bring this up" priority adds a set to
const PRIORITY_SLOTS: Record<string, string[]> = {
  chest: ['hpush', 'hpush2', 'chest'], back: ['hpull', 'hpull2', 'vpull', 'lats'], shoulders: ['side', 'vpush', 'rear'],
  arms: ['biceps', 'biceps2', 'triceps', 'triceps2'], legs: ['squat', 'squat2', 'lunge', 'quad', 'ham', 'calf'], glutes: ['glute', 'hinge', 'lunge'], abs: ['core'],
};
const POSTURE_PULL = ['face-pull', 'band-pull-apart', 'rear-delt-fly'];

export function hasPostureWork(p: Profile) {
  const ps = p.health?.posture ?? [];
  return ps.includes('roundShoulders') || ps.includes('forwardHead');
}

/** The session template, adjusted for this person: posture work for rounded shoulders, extra sets for priority muscles. */
/** Exercises the user added to this session (e.g. from the trainer). Kept even when time is short. */
function extraSlots(state: Pick<AppState, 'extras'>, type: SessionType): Slot[] {
  return (state.extras?.[type] ?? []).filter((id) => EX_BY_ID[id]).map((id) => ({
    key: 'extra-' + id, role: EX_BY_ID[id].compound ? 'secondary' as Role : 'accessory' as Role, options: [id], keep: true,
  }));
}

export function slotsFor(type: SessionType, p: Profile): Slot[] {
  let slots = SLOTS[type].map((x) => ({ ...x }));
  if (hasPostureWork(p)) {
    // Rounded shoulders: strengthen the muscles that pull the shoulder blades back and down (rear delts, mid/lower traps,
    // rotator cuff) in every session, and keep them when time is short. Stretching the chest is added to the cool-down.
    const rear = slots.find((x) => x.key === 'rear');
    if (rear) Object.assign(rear, { options: POSTURE_PULL, focus: true, keep: true });
    else {
      const isUpperDay = ['upperA', 'push'].includes(type);
      const slot: Slot = { key: 'posture', role: 'accessory', options: isUpperDay ? POSTURE_PULL : ['band-pull-apart', 'face-pull', 'rear-delt-fly'], focus: isUpperDay, keep: true };
      const after = slots.findIndex((x) => x.key === (type === 'push' ? 'side' : 'vpull'));
      if (isUpperDay && after >= 0) slots.splice(after + 1, 0, slot); else slots.push(slot);
    }
  }
  const pri = p.health?.priority ?? [];
  if (pri.length) {
    const keys = new Set(pri.flatMap((x) => PRIORITY_SLOTS[x] ?? []));
    slots = slots.map((x) => (keys.has(x.key) ? { ...x, focus: true } : x));
  }
  return slots;
}

const BODYWEIGHT_GATED = ['pull-up', 'chin-up', 'dips'];

export function exerciseAllowed(ex: Exercise, p: Profile, strict = true): boolean {
  if (p.blockedExercises?.includes(ex.id)) return false;
  if (!ex.equipment.every((e) => p.equipment.includes(e))) return false;
  if (strict && ex.avoid.some((l) => p.limitations.includes(l))) return false;
  if (strict && p.experience === 'beginner' && ex.level === 3) return false;
  // most beginners can't do strict bodyweight pull-ups or dips yet: start with the machine versions
  if (strict && p.experience === 'beginner' && BODYWEIGHT_GATED.includes(ex.id)) return false;
  return true;
}

export function slotOptions(type: SessionType, key: string): string[] {
  return (SLOTS[type].find((s) => s.key === key) ?? (key === 'posture' ? { options: POSTURE_PULL } : undefined))?.options ?? [];
}

// Alternatives for a swap: same slot options + listed alts + same pattern
export function alternativesFor(exId: string, p: Profile, type?: SessionType, key?: string): Exercise[] {
  const ex = EX_BY_ID[exId];
  const ids = new Set<string>();
  if (type && key) slotOptions(type, key).forEach((i) => ids.add(i));
  ex?.alts.forEach((i) => ids.add(i));
  Object.values(EX_BY_ID).forEach((e) => { if (ex && !e.catalog && e.pattern === ex.pattern) ids.add(e.id); });
  ids.delete(exId);
  return [...ids].map((i) => EX_BY_ID[i]).filter((e) => e && exerciseAllowed(e, p, false))
    .sort((a, b) => Number(exerciseAllowed(b, p)) - Number(exerciseAllowed(a, p)) || TIER_ORDER[ratingOf(a.id).tier] - TIER_ORDER[ratingOf(b.id).tier]);
}

export type SwapDiff = 'easier' | 'similar' | 'harder';
export interface SwapChoice { ex: Exercise; diff: SwapDiff; allowed: boolean }

/** How hard an exercise is to do well: skill level, then free weights / bodyweight over machines and cables. */
function difficulty(e: Exercise): number {
  const eq = e.equipment;
  const kit = eq.includes('machine') || eq.includes('cable') ? 0 : eq.includes('dumbbell') ? 0.3 : eq.includes('barbell') ? 0.6 : 0.4;
  return e.level + kit;
}

const bw = (e: Exercise) => e.load.kind === 'bodyweight';

/** Replacements for the Swap button: only exercises that train the same main muscles,
 *  labelled easier / similar / harder than the current one, easier first. */
export function swapChoices(exId: string, p: Profile, type?: SessionType, key?: string): SwapChoice[] {
  const ex = EX_BY_ID[exId];
  if (!ex) return [];
  const main = ex.primary;
  const sameMuscles = (e: Exercise) => {
    const shared = e.primary.filter((m) => main.includes(m)).length;
    // same main muscle, or the same movement hitting most of the same main muscles (deadlift → RDL)
    return shared >= Math.ceil(main.length / 2) && (e.primary[0] === main[0] || e.pattern === ex.pattern);
  };
  const ids = new Set<string>();
  if (type && key) slotOptions(type, key).forEach((i) => ids.add(i));
  ex.alts.forEach((i) => ids.add(i));
  Object.values(EX_BY_ID).forEach((e) => { if (!e.catalog && (e.pattern === ex.pattern || e.primary.some((m) => main.includes(m)))) ids.add(e.id); });
  ids.delete(exId);
  const base = difficulty(ex);
  const rank: Record<SwapDiff, number> = { easier: 0, similar: 1, harder: 2 };
  return [...ids].map((i) => EX_BY_ID[i])
    .filter((e) => e && sameMuscles(e) && exerciseAllowed(e, p, false))
    .map((e): SwapChoice => {
      const d = difficulty(e) - base;
      return { ex: e, diff: d <= -0.5 ? 'easier' : d >= 0.5 ? 'harder' : 'similar', allowed: exerciseAllowed(e, p) };
    })
    .sort((a, b) => Number(b.allowed) - Number(a.allowed) || rank[a.diff] - rank[b.diff] ||
      Number(b.ex.pattern === ex.pattern) - Number(a.ex.pattern === ex.pattern) ||
      Number(bw(b.ex) === bw(ex)) - Number(bw(a.ex) === bw(ex)) || difficulty(b.ex) - difficulty(a.ex) || TIER_ORDER[ratingOf(a.ex.id).tier] - TIER_ORDER[ratingOf(b.ex.id).tier]);
}

// ---------------------------------------------------------------------------
// Mesocycle / week
// ---------------------------------------------------------------------------
export interface WeekInfo { block: number; week: number; blockWeek: number; blockLen: number; isDeload: boolean; rir: number; label: string; technique: boolean }

/** Beginners: the first 6 weeks are a technique phase — 10–15 reps on everything, lighter loads, form first. */
export const TECHNIQUE_WEEKS = 6;

export function weekInfo(state: Pick<AppState, 'programStart' | 'forceDeloadWeek'>, p: Profile, date: string): WeekInfo {
  const week = Math.max(1, Math.floor(dayDiff(startOfWeek(state.programStart), startOfWeek(date)) / 7) + 1);
  // beginners recover fast and a mid-programme week off doesn't add muscle (Coleman 2024), so their planned easy week comes every 8 weeks
  const blockLen = p.experience === 'beginner' ? 8 : 5;
  const blockWeek = ((week - 1) % blockLen) + 1;
  const isDeload = blockWeek === blockLen || state.forceDeloadWeek === week;
  // beginners: the very first two weeks are a learning phase — lighter, smooth reps, technique first
  const learning = p.experience === 'beginner' && week <= 2;
  const rirByWeek = p.experience === 'beginner' ? [3, 3, 2, 2, 2, 2, 2] : [3, 2, 2, 1];
  const technique = p.experience === 'beginner' && week <= TECHNIQUE_WEEKS;
  const rir = isDeload ? 4 : learning ? 4 : technique ? 3 : rirByWeek[Math.min(blockWeek - 1, rirByWeek.length - 1)];
  const label = isDeload ? 'Deload week — lighter on purpose' : learning ? 'Learning week {n} of 2 · smooth reps, stop {rir} short'
    : technique ? 'Technique phase · week {w} of 6 · 10–15 reps, perfect form' : 'Week {n} of {m} · stop {rir} reps short of failure';
  return { block: Math.floor((week - 1) / blockLen), week, blockWeek, blockLen, isDeload, rir, label, technique };
}

// ---------------------------------------------------------------------------
// Prescriptions
// ---------------------------------------------------------------------------
export interface Prescription { repLo: number; repHi: number; rest: number }

export function prescription(goal: Goal, role: Role, ex: Exercise): Prescription {
  if (ex.timed) return { repLo: 20, repHi: 45, rest: 60 };   // seconds
  if (ex.pattern === 'core') return { repLo: 8, repHi: 15, rest: 60 };
  if (ex.pattern === 'calf') return { repLo: 8, repHi: 15, rest: 90 };
  const table: Record<string, Record<Role, Prescription>> = {
    strength: { main: { repLo: 3, repHi: 6, rest: 210 }, secondary: { repLo: 6, repHi: 10, rest: 150 }, accessory: { repLo: 8, repHi: 12, rest: 90 } },
    hyper: { main: { repLo: 6, repHi: 10, rest: 150 }, secondary: { repLo: 8, repHi: 12, rest: 120 }, accessory: { repLo: 10, repHi: 15, rest: 90 } },
    general: { main: { repLo: 8, repHi: 12, rest: 120 }, secondary: { repLo: 10, repHi: 15, rest: 90 }, accessory: { repLo: 12, repHi: 15, rest: 60 } },
  };
  const key = goal === 'strength' ? 'strength' : goal === 'general' ? 'general' : 'hyper';
  let r = table[key][role];
  if (!ex.compound && role === 'main') r = table[key].secondary;
  if (ex.load.kind === 'bodyweight' && ex.compound && r.repHi < 8) r = { ...r, repLo: 5, repHi: 10 };
  return r;
}

function baseSets(role: Role, p: Profile, split: SplitKind, focus = false): number {
  const exp = p.experience;
  let s = role === 'main' ? (exp === 'beginner' ? 3 : 4) : role === 'secondary' ? 3 : exp === 'beginner' ? 2 : 3;
  // PPL on fewer than 6 days hits each muscle less often, so each session carries a little more volume
  if (split === 'ppl' && p.trainingDays.length < 6 && role !== 'main') s += 1;
  if (focus && (role === 'accessory' || exp === 'beginner')) s += 1;
  return Math.min(s, 4);
}

// ---------------------------------------------------------------------------
// Starting loads
// ---------------------------------------------------------------------------
const DB_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50];
const UPPER: Pattern[] = ['hpush', 'vpush', 'hpull', 'vpull', 'chestIso', 'sideDelt', 'rearDelt', 'biceps', 'triceps'];
export const isUpper = (ex: Exercise) => UPPER.includes(ex.pattern);

export function roundLoad(ex: Exercise, kg: number): number {
  if (ex.load.kind === 'bodyweight') return 0;
  if (ex.load.kind === 'dumbbell') {
    let best = DB_STEPS[0];
    for (const s of DB_STEPS) if (Math.abs(s - kg) < Math.abs(best - kg)) best = s;
    return best;
  }
  if (ex.load.kind === 'barbell') {
    // curls / extensions use fixed or EZ bars that start lighter than a 20 kg Olympic bar
    const min = ex.equipment.includes('ezbar') || !ex.compound ? 10 : 20;
    return Math.max(min, Math.round(kg / 2.5) * 2.5);
  }
  return Math.max(2.5, Math.round(kg / 2.5) * 2.5);
}

export function nextLoadStep(ex: Exercise, kg: number, dir: 1 | -1 = 1, steps = 1): number {
  if (ex.load.kind === 'bodyweight') return 0;
  if (ex.load.kind === 'dumbbell') {
    let i = DB_STEPS.findIndex((s) => s >= kg - 0.01);
    if (i < 0) i = DB_STEPS.length - 1;
    return DB_STEPS[Math.max(0, Math.min(DB_STEPS.length - 1, i + dir * steps))];
  }
  const lower = !isUpper(ex);
  const inc = ex.load.kind === 'barbell' ? (lower && kg >= 60 ? 5 : 2.5) : ex.compound && lower ? 5 : 2.5;
  return roundLoad(ex, kg + dir * inc * steps);
}

/** Why the first weight is what it is (shown on the first session). */
export function startLoadFactors(ex: Exercise, p: Profile) {
  // Experience: a beginner's first loads are lighter; years of training move you up smoothly.
  const yrs = Math.max(0, p.trainingYears || 0);
  const expF = p.experience === 'beginner' ? 1 + Math.min(yrs, 1) * 0.2 : p.experience === 'intermediate' ? 1.25 + Math.min(Math.max(yrs - 1, 0), 2) * 0.1 : 1.6 + Math.min(Math.max(yrs - 3, 0), 3) * 0.05;
  const sexF = p.sex === 'male' ? 1 : isUpper(ex) ? 0.55 : 0.72;
  const ageF = p.age >= 60 ? 0.75 : p.age >= 50 ? 0.85 : p.age < 18 ? 0.8 : 1;
  const h = p.health;
  const unclearedF = h && h.flags?.length && !h.cleared ? 0.85 : 1;          // doctor check pending: start lighter
  const jointF = (ex.avoid ?? []).some((j) => p.limitations.includes(j)) ? 0.85 : 1; // sensitive joint under load
  return { expF, sexF, ageF, unclearedF, jointF };
}

export function estimateStartLoad(ex: Exercise, p: Profile, reps: number, rir: number): number {
  if (ex.load.kind === 'bodyweight') return 0;
  const f = startLoadFactors(ex, p);
  const base = ex.load.bw * p.weightKg * f.expF * f.sexF * f.ageF * f.unclearedF * f.jointF; // ≈ 10 reps with 3 in reserve
  const e1rm = base * (1 + 13 / 30);
  return roundLoad(ex, e1rm / (1 + (reps + rir) / 30));
}

export function e1rm(weight: number, reps: number, rir = 0) {
  if (weight <= 0 || reps <= 0) return 0;
  return weight * (1 + (reps + rir) / 30);
}

// ---------------------------------------------------------------------------
// Build a session
// ---------------------------------------------------------------------------
export interface PlannedExercise {
  adj?: number;           // sets added (+) or removed (−) by your muscle check-ins
  slot: string;           // slotKey
  slotLocal: string;
  role: Role;
  exercise: Exercise;
  sets: number;
  repLo: number; repHi: number;
  rir: number;
  rest: number;
  weight: number;         // suggested load (0 = bodyweight)
  repTargets: number[];
  note: string;
  status: 'first' | 'increase' | 'hold' | 'reduce' | 'deload' | 'pain' | 'easy';
  last?: { weight: number; reps: number[]; date: string };
}
export interface PlannedSession { type: SessionType; title: string; focus: string; exercises: PlannedExercise[]; minutes: number; week: WeekInfo }

import { progressionFor } from './progression';
import { STRONG_NEEDED, strongCount } from './smart';
import { analyzeInBody } from './inbody';
const UPPER_MUSCLES: Group[] = ['chest', 'back', 'frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps'];
/** One limb at a time, or dumbbells where each side works on its own */
const isUnilateral = (ex: Exercise) => ex.equipment.includes('dumbbell') || /single|one-arm|split|lunge|step-up/i.test(ex.name);
export const JOINT_LABEL: Record<string, string> = { shoulder: 'Shoulder', knee: 'Knee', lowerBack: 'Lower back', wrist: 'Wrist', elbow: 'Elbow', hip: 'Hip' };
import { activeJoints, applyReadiness, applySetAdjust, currentAdj, readinessMode } from './feedback';

export function buildSession(type: SessionType, state: AppState, date: string): PlannedSession {
  const p = state.profile!;
  const split = effectiveSplit(p);
  const wk = weekInfo(state, p, date);
  const used = new Set<string>();
  const out: PlannedExercise[] = [];
  const keep = new Set<string>();
  const sore = activeJoints(state.joints, date, dayDiff);
  for (const slot of [...slotsFor(type, p), ...extraSlots(state, type)]) {
    const sk = slotKey(type, slot.key);
    let exId = state.swaps[sk];
    // technique phase: the main lifts start on dumbbells / machines (no bar to balance), barbell versions come after
    const opts = wk.technique && slot.role === 'main'
      ? [...slot.options.filter((o) => !EX_BY_ID[o]?.equipment.includes('barbell')), ...slot.options.filter((o) => EX_BY_ID[o]?.equipment.includes('barbell'))]
      : slot.options;
    if (!exId || used.has(exId) || !EX_BY_ID[exId] || !exerciseAllowed(EX_BY_ID[exId], p, false)) {
      exId = opts.find((o) => EX_BY_ID[o] && !used.has(o) && exerciseAllowed(EX_BY_ID[o], p)) ??
        opts.find((o) => EX_BY_ID[o] && !used.has(o) && exerciseAllowed(EX_BY_ID[o], p, false)) ?? '';
    }
    if (!exId) continue;
    used.add(exId);
    if (slot.keep) keep.add(sk);
    const ex = EX_BY_ID[exId];
    let pr = prescription(p.goal, slot.role, ex);
    if (wk.technique && !ex.timed) pr = { repLo: 10, repHi: 15, rest: Math.min(pr.rest, 120) };
    let sets = Math.max(1, Math.round(baseSets(slot.role, p, split, slot.focus) * (p.volumeAdjust || 1)));
    if (wk.isDeload) sets = Math.max(1, Math.ceil(sets / 2));
    // Isolation lifts are low-risk, so they go one rep closer to failure than the big lifts (not in learning or deload weeks)
    const iso = slot.role === 'accessory' && !ex.compound && wk.rir <= 3;
    let rir = slot.role === 'main' && p.goal === 'strength' ? Math.max(1, wk.rir) : iso ? Math.max(0, wk.rir - 1) : wk.rir;
    // health screening not cleared yet: stay one more rep away from failure
    if ((p.health?.flags.length ?? 0) > 0 && !p.health?.cleared) rir = Math.min(4, rir + 1);
    const prog = progressionFor(ex, state, { sets, repLo: pr.repLo, repHi: pr.repHi, rir }, wk.isDeload);
    const ib = analyzeInBody(state).imbalance;
    if (ib && isUnilateral(ex) && ((ib.limb === 'arms' && UPPER_MUSCLES.includes(ex.primary[0])) || (ib.limb === 'legs' && !UPPER_MUSCLES.includes(ex.primary[0])))) {
      prog.note = t('Start with your {side} side, then match its reps on the other side (your InBody showed it’s weaker).', { side: t(ib.weak) }) + ' ' + prog.note;
    }
    const step = state.easier?.[sk];
    if (step && step.to === ex.id && EX_BY_ID[step.from]) {
      const n = strongCount(state, sk, step);
      prog.note = t(step.reason === 'pain'
        ? 'Easier version for now: {from} caused pain twice. {from} comes back after {k} strong sessions here (every set at {hi} reps, pain-free) — {n} of {k} done.'
        : 'Easier version for now: {from} was too hard twice in a row. {from} comes back after {k} strong sessions here (every set at {hi} reps) — {n} of {k} done.',
      { from: EX_BY_ID[step.from].name, k: STRONG_NEEDED, hi: pr.repHi, n: Math.min(n, STRONG_NEEDED) }) + ' ' + prog.note;
    }
    const pe: PlannedExercise = {
      slot: sk, slotLocal: slot.key, role: slot.role, exercise: ex, sets, repLo: pr.repLo, repHi: pr.repHi, rir, rest: pr.rest,
      weight: prog.weight, repTargets: prog.repTargets, note: prog.note, status: prog.status, last: prog.last,
    };
    // you reported pain in a joint this lift loads: ~10% lighter and further from failure for 10 days
    const hit = sore.find((j) => ex.avoid.includes(j));
    if (hit && prog.status !== 'pain') {
      if (pe.weight > 0) pe.weight = roundLoad(ex, pe.weight * 0.9);
      pe.rir = Math.min(4, pe.rir + 1);
      pe.status = 'pain';
      pe.note = t('You reported {j} pain, so this is about 10% lighter and easier for a few days. Smooth reps only — swap it if it still hurts.', { j: t(JOINT_LABEL[hit]) });
    }
    // first session back after being sick or hurt: ~10% lighter, further from failure
    if (state.easyNext && date > state.easyNext.from && !hit && prog.status !== 'pain') {
      if (pe.weight > 0) pe.weight = roundLoad(ex, pe.weight * 0.9);
      pe.rir = Math.min(4, pe.rir + 1);
      pe.status = 'easy';
      pe.note = state.easyNext.reason === 'sick' ? t('First session back after being sick: about 10% lighter. If you still feel unwell, stop and rest.') : t('First session back after pain: about 10% lighter. Stop any exercise that hurts.');
    }
    out.push(pe);
  }
  // fit the time budget: trim accessory sets, then drop the last accessories
  const minutes = () => estimateMinutes(out);
  let guard = 0;
  while (minutes() > p.sessionMinutes && guard++ < 40) {
    const acc = [...out].reverse().find((e) => e.role === 'accessory' && e.sets > 2);
    if (acc) { acc.sets--; acc.repTargets = acc.repTargets.slice(0, acc.sets); continue; }
    const idx = out.map((e) => (e.role === 'accessory' && !keep.has(e.slot) ? 'accessory' : '')).lastIndexOf('accessory');
    if (idx >= 0 && out.length > 4) { out.splice(idx, 1); continue; }
    const sec = [...out].reverse().find((e) => e.role !== 'accessory' && e.sets > 2);
    if (sec) { sec.sets--; sec.repTargets = sec.repTargets.slice(0, sec.sets); continue; }
    break;
  }
  // Muscle check-ins: add or remove sets per muscle (after the time fit — your recovery feedback wins)
  if (!wk.isDeload) applySetAdjust(out, currentAdj(state, wk));
  // How you feel today (sleep + energy): an easier day if both are low
  applyReadiness(out, readinessMode(state.readiness, date));
  return { type, title: SESSION_TITLE[type], focus: SESSION_FOCUS[type], exercises: out, minutes: Math.round(minutes()), week: wk };
}

export function estimateMinutes(list: Pick<PlannedExercise, 'sets' | 'rest' | 'exercise'>[]): number {
  let sec = 6 * 60; // warm-up
  for (const e of list) {
    const work = e.exercise.timed ? 40 : e.exercise.unilateral ? 70 : 40;
    sec += e.sets * work + Math.max(0, e.sets - 1) * e.rest + 120; // set-up + warm-up sets
  }
  return sec / 60;
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------
export function trainingDaysForWeek(state: AppState, weekStart: string): number[] {
  if (state.weekOverride && state.weekOverride.weekStart === weekStart) return state.weekOverride.days;
  return state.profile!.trainingDays;
}

export interface DayPlan { date: string; dow: number; type: SessionType | null; done?: boolean; skipped?: boolean; isToday: boolean; past: boolean }

// The rotation advances per completed (or skipped) session, not per calendar day.
// Missing a day therefore never drops a session: the next training day picks it up.
export function weekSchedule(state: AppState, anyDate: string, today: string): DayPlan[] {
  const p = state.profile!;
  const split = effectiveSplit(p);
  const seq = sequenceFor(split, p.trainingDays.length);
  const ws = startOfWeek(anyDate);
  const days = trainingDaysForWeek(state, ws);
  const out: DayPlan[] = [];
  let pointer = state.seq;
  // sessions already done today should not shift today's slot
  const doneToday = state.workouts.find((w) => w.date === today && !w.skipped);
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const dow = new Date(date + 'T12:00:00').getDay();
    const log = state.workouts.find((w) => w.date === date);
    const past = date < today;
    const isToday = date === today;
    if (log) { out.push({ date, dow, type: log.sessionType, done: !log.skipped, skipped: log.skipped, isToday, past }); continue; }
    if (!days.includes(dow)) { out.push({ date, dow, type: null, isToday, past }); continue; }
    if (past) { out.push({ date, dow, type: null, isToday, past }); continue; }
    if (isToday && doneToday) { out.push({ date, dow, type: doneToday.sessionType, done: true, isToday, past }); continue; }
    out.push({ date, dow, type: seq[pointer % seq.length], isToday, past });
    pointer++;
  }
  return out;
}

export function nextSessionType(state: AppState): SessionType {
  const p = state.profile!;
  const seq = sequenceFor(effectiveSplit(p), p.trainingDays.length);
  return seq[state.seq % seq.length];
}

export function todayPlan(state: AppState, today: string): { type: SessionType | null; isTrainingDay: boolean; doneToday: boolean } {
  const sched = weekSchedule(state, today, today);
  const d = sched.find((x) => x.date === today)!;
  return { type: d.type, isTrainingDay: !!d.type && !d.done && !d.skipped, doneToday: !!d.done };
}

// ---------------------------------------------------------------------------
// Weekly volume per muscle group (hard sets; secondary muscles count half)
// ---------------------------------------------------------------------------
export function weeklyVolume(state: AppState, date: string): Record<Group, number> {
  const p = state.profile!;
  const vol = { chest: 0, back: 0, frontDelts: 0, sideDelts: 0, rearDelts: 0, biceps: 0, triceps: 0, quads: 0, hamstrings: 0, glutes: 0, calves: 0, abs: 0 } as Record<Group, number>;
  const seq = sequenceFor(effectiveSplit(p), p.trainingDays.length);
  const nDays = p.trainingDays.length;
  // average over a full rotation, scaled to sessions per week
  const sessions = seq.map((t) => buildSession(t, { ...state, active: null }, date));
  const scale = nDays / seq.length;
  for (const s of sessions) for (const e of s.exercises) {
    for (const g of e.exercise.primary) vol[g] += e.sets * scale;
    for (const g of e.exercise.secondary) vol[g] += e.sets * 0.5 * scale;
  }
  for (const k of Object.keys(vol) as Group[]) vol[k] = Math.round(vol[k] * 10) / 10;
  return vol;
}

export { isoDate };

/** Training streak: workouts in a row without missing a planned training day (rest days never break it). */
export function trainingStreak(state: AppState, today: string): number {
  const p = state.profile;
  if (!p) return 0;
  const doneDates = new Set(state.workouts.filter((w) => !w.skipped).map((w) => w.date));
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, -i);
    const dow = new Date(d + 'T12:00:00').getDay();
    if (doneDates.has(d)) { streak++; continue; }
    if (i === 0) continue; // today isn't over yet
    if (p.trainingDays.includes(dow)) break;
    if (state.programStart && d < state.programStart) break;
  }
  return streak;
}

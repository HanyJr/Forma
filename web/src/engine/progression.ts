import type { Exercise } from '../data/exercises';
import type { AppState, ExerciseLog, WorkoutLog } from '../types';
import { e1rm, estimateStartLoad, nextLoadStep, roundLoad } from './program';
import { t as tr } from '../i18n';

export interface ProgTarget { sets: number; repLo: number; repHi: number; rir: number }
export interface ProgResult {
  weight: number;
  repTargets: number[];
  note: string;
  status: 'first' | 'increase' | 'hold' | 'reduce' | 'deload' | 'pain' | 'easy';
  last?: { weight: number; reps: number[]; date: string };
}

export function historyFor(exId: string, workouts: WorkoutLog[]): { log: ExerciseLog; date: string }[] {
  const out: { log: ExerciseLog; date: string }[] = [];
  for (const w of workouts) {
    if (w.skipped || !w.finishedAt) continue;
    for (const e of w.exercises) if (e.exerciseId === exId && e.sets.some((s) => s.done)) out.push({ log: e, date: w.date });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); // newest first
}

const done = (l: ExerciseLog) => l.sets.filter((s) => s.done && s.reps > 0);

export function progressionFor(ex: Exercise, state: AppState, t: ProgTarget, deload: boolean): ProgResult {
  const p = state.profile!;
  const hist = historyFor(ex.id, state.workouts);
  const fill = (n: number) => Array.from({ length: t.sets }, () => n);

  if (!hist.length) {
    const reps = Math.round((t.repLo + t.repHi) / 2);
    const w = estimateStartLoad(ex, p, reps, t.rir);
    return {
      weight: w, repTargets: fill(ex.timed ? t.repLo : reps), status: 'first',
      note: ex.load.kind === 'bodyweight'
        ? (ex.timed ? tr('First time: hold for {lo}–{hi} seconds. Stop before your form breaks.', { lo: t.repLo, hi: t.repHi }) : tr('First time: do {lo}–{hi} clean reps. Stop {rir} reps short of failure.', { lo: t.repLo, hi: t.repHi, rir: t.rir }))
        : tr('Starting weight is an estimate. If set 1 feels too easy or too hard, adjust so you finish each set with about {rir} reps left.', { rir: t.rir }),
    };
  }

  const last = hist[0];
  const allSets = done(last.log);
  // After "Couldn't lift it", judge the session on the weight you went back to, not the failed attempt
  const backW = last.log.tooHeavy && allSets.length ? allSets[allSets.length - 1].weight : null;
  const sets = backW !== null ? allSets.filter((s) => s.weight <= backW) : allSets;
  const lastW = backW ?? Math.max(...sets.map((s) => s.weight), 0);
  const lastReps = sets.map((s) => s.reps);
  const lastInfo = { weight: lastW, reps: lastReps, date: last.date };

  if (deload) {
    const w = ex.load.kind === 'bodyweight' ? 0 : roundLoad(ex, lastW * 0.9);
    return { weight: w, repTargets: fill(t.repLo), status: 'deload', last: lastInfo, note: tr('Deload: about 10% lighter and half the sets. Leave {rir} reps in the tank — this recovery sets up next week\'s progress.', { rir: t.rir }) };
  }

  if (last.log.pain) {
    const w = ex.load.kind === 'bodyweight' ? 0 : roundLoad(ex, lastW * 0.9);
    return { weight: w, repTargets: fill(t.repLo), status: 'pain', last: lastInfo, note: tr('You flagged pain last time, so the weight is reduced about 10%. If it still hurts, tap Swap for a pain-free alternative — never push through joint pain.') };
  }

  const working = sets.slice(0, Math.max(1, Math.min(sets.length, t.sets)));
  const allTop = working.length >= Math.min(t.sets, last.log.target.sets) && working.every((s) => s.reps >= t.repHi);
  const anyBelow = working.some((s) => s.reps < t.repLo);
  const rirs = working.map((s) => (s.failed ? 0 : s.rir)).filter((r): r is number => typeof r === 'number');
  const failedShort = working.some((s) => s.failed && s.reps <= t.repLo - 2);
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : undefined;

  // bodyweight: progress reps, then suggest a harder variation / load
  if (ex.load.kind === 'bodyweight') {
    if (allTop) return { weight: 0, repTargets: fill(t.repHi), status: 'increase', last: lastInfo, note: tr('You hit the top of the range ({hi}) on every set. Make it harder: slow the lowering to 3–4 s, add a pause, add weight (vest or backpack) or swap to a harder variation.', { hi: t.repHi }) };
    const targets = working.map((s) => Math.min(t.repHi, s.reps + 1));
    while (targets.length < t.sets) targets.push(targets[targets.length - 1] ?? t.repLo);
    return { weight: 0, repTargets: targets.slice(0, t.sets), status: 'hold', last: lastInfo, note: tr('Beat last time by one rep per set if your form stays clean.') };
  }

  // "Couldn't lift it" last session → stay at the weight you went back to for one more session before the next jump
  if (last.log.tooHeavy && !anyBelow) {
    return { weight: lastW, repTargets: fill(t.repHi), status: 'hold', last: lastInfo, note: tr('The last jump was too heavy, so we wait: hit {hi} reps on every set at {w} kg one more session, then try the next weight.', { hi: t.repHi, w: lastW }) };
  }
  if (allTop && (avgRir === undefined || avgRir >= t.rir - 1)) {
    const steps = avgRir !== undefined && avgRir >= t.rir + 2 ? 2 : 1;
    const w = nextLoadStep(ex, lastW, 1, steps);
    return {
      weight: w, repTargets: fill(t.repLo), status: 'increase', last: lastInfo,
      note: tr('All sets reached {hi} reps → +{inc} kg. Aim for {lo}+ reps per set, then build back up.', { hi: t.repHi, inc: Math.round((w - lastW) * 10) / 10, lo: t.repLo }),
    };
  }
  if (allTop) {
    return { weight: lastW, repTargets: fill(t.repHi), status: 'hold', last: lastInfo, note: tr('You hit {hi} reps but rated it very hard. Repeat {w} kg until it feels like {rir} reps in reserve, then add weight.', { hi: t.repHi, w: lastW, rir: t.rir }) };
  }

  if (anyBelow && failedShort) {
    const w = nextLoadStep(ex, lastW, -1, 1);
    const stop = working.find((s) => s.failed)!;
    return { weight: w, repTargets: fill(t.repLo), status: 'reduce', last: lastInfo, note: tr('Last time you had to stop at rep {r} (target {lo}–{hi}). Dropping to {w} kg so you can complete clean sets, then we build back up.', { r: stop.reps, lo: t.repLo, hi: t.repHi, w }) };
  }
  if (anyBelow) {
    // two sessions in a row below the range → reduce
    const prev = hist[1];
    const prevBelow = prev ? done(prev.log).some((s) => s.reps < t.repLo) : false;
    if (prevBelow) {
      const w = nextLoadStep(ex, lastW, -1, 1);
      return { weight: w, repTargets: fill(t.repLo + 1), status: 'reduce', last: lastInfo, note: tr('Two sessions below {lo} reps → drop to {w} kg and rebuild. Check sleep, food and that your rest periods are long enough.', { lo: t.repLo, w }) };
    }
    return { weight: lastW, repTargets: fill(t.repLo), status: 'hold', last: lastInfo, note: tr('Last time some sets fell below {lo} reps. Same weight — rest the full time between sets and aim for {lo}+.', { lo: t.repLo }) };
  }

  const targets = working.map((s) => Math.min(t.repHi, s.reps + 1));
  while (targets.length < t.sets) targets.push(targets[targets.length - 1] ?? t.repLo);
  return { weight: lastW, repTargets: targets.slice(0, t.sets), status: 'hold', last: lastInfo, note: tr('Same weight, add a rep per set (target {targets}). Once every set hits {hi}, the weight goes up.', { targets: targets.slice(0, t.sets).join(' / '), hi: t.repHi }) };
}

// Personal records
export interface PR { exerciseId: string; bestE1rm: number; bestWeight: number; bestWeightReps: number; date: string }
export function personalRecords(workouts: WorkoutLog[]): Record<string, PR> {
  const out: Record<string, PR> = {};
  const sorted = [...workouts].filter((w) => w.finishedAt && !w.skipped).sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const w of sorted) for (const e of w.exercises) for (const s of e.sets) {
    if (!s.done || s.reps <= 0) continue;
    const est = e1rm(s.weight, s.reps);
    const cur = out[e.exerciseId];
    if (!cur) { out[e.exerciseId] = { exerciseId: e.exerciseId, bestE1rm: est, bestWeight: s.weight, bestWeightReps: s.reps, date: w.date }; continue; }
    if (est > cur.bestE1rm) { cur.bestE1rm = est; cur.date = w.date; }
    if (s.weight > cur.bestWeight || (s.weight === cur.bestWeight && s.reps > cur.bestWeightReps)) { cur.bestWeight = s.weight; cur.bestWeightReps = s.reps; }
  }
  return out;
}

// PRs set inside one workout compared with everything before it
export function prsInWorkout(w: WorkoutLog, all: WorkoutLog[]): string[] {
  const before = personalRecords(all.filter((x) => x.id !== w.id && x.date <= w.date));
  const msgs: string[] = [];
  for (const e of w.exercises) {
    const best = Math.max(0, ...e.sets.filter((s) => s.done).map((s) => e1rm(s.weight, s.reps)));
    const prev = before[e.exerciseId];
    if (best > 0 && prev && best > prev.bestE1rm + 0.01) msgs.push(e.exerciseId);
  }
  return msgs;
}

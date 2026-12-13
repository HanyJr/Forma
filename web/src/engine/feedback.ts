// The "smart" part: your answers before and after each workout change the plan.
// Rules, not AI — modelled on how evidence-based coaches (e.g. RP's pump / soreness / workload check-ins) adjust volume:
//   • recovered early + workload easy  → that muscle can handle more: +1 set (+2 if pump was low too)
//   • still sore by the next session or workload "too much" → −1 set
//   • otherwise → keep it the same
// Adjustments last for the current training block and reset after the deload (a fresh start near the minimum).
import type { Group } from '../data/exercises';
import type { Limitation } from '../data/exercises';
import type { AppState, MuscleCheck, WorkoutLog } from '../types';
import { EX_BY_ID } from '../data/exercises';
import type { PlannedExercise, WeekInfo } from './program';

export const ADJ_MIN = -2;
export const ADJ_MAX = 4;
const MAX_SETS = 5;

/** Muscles worth asking about after this workout: the main target of each exercise with ≥2 finished sets, most-trained first. */
export function musclesToCheck(w: Pick<WorkoutLog, 'exercises'>, max = 4): Group[] {
  const sets = new Map<Group, number>();
  for (const e of w.exercises) {
    const ex = EX_BY_ID[e.exerciseId];
    const n = e.sets.filter((s) => s.done).length;
    if (!ex || n < 2) continue;
    const g = ex.primary[0];
    sets.set(g, (sets.get(g) ?? 0) + n);
  }
  return [...sets.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([g]) => g);
}

/** Set change suggested by one check-in. */
export function deltaFor(c: MuscleCheck): number {
  if (c.sore === undefined && c.work === undefined) return 0;
  if (c.sore === 4 || c.work === 4) return -1;
  const recovered = c.sore === undefined || c.sore <= 2;
  const easy = c.work === undefined || c.work <= 2;
  if (recovered && easy && (c.sore !== undefined || c.work !== undefined)) return c.pump === 1 && c.work === 1 ? 2 : 1;
  return 0;
}

/** New per-muscle adjustments after a check-in (resets when a new block starts; no changes in learning / deload weeks). */
export function nextAdj(state: Pick<AppState, 'setAdj'>, checks: MuscleCheck[], wk: WeekInfo, learning: boolean) {
  const base = state.setAdj?.block === wk.block ? { ...state.setAdj.adj } : {};
  const changes: { group: Group; delta: number }[] = [];
  if (!wk.isDeload && !learning) {
    for (const c of checks) {
      const d = deltaFor(c);
      const cur = base[c.group] ?? 0;
      const nv = Math.max(ADJ_MIN, Math.min(ADJ_MAX, cur + d));
      if (nv !== cur) { base[c.group] = nv; changes.push({ group: c.group, delta: nv - cur }); }
    }
  }
  return { setAdj: { block: wk.block, adj: base }, changes };
}

export function currentAdj(state: Pick<AppState, 'setAdj'>, wk: WeekInfo): Partial<Record<Group, number>> {
  return state.setAdj?.block === wk.block ? state.setAdj.adj : {};
}

/** Spread each muscle's extra / fewer sets over the exercises that target it (isolation first, 1–5 sets each). */
export function applySetAdjust(out: PlannedExercise[], adj: Partial<Record<Group, number>>) {
  for (const [g, n] of Object.entries(adj) as [Group, number][]) {
    if (!n) continue;
    const targets = out.filter((e) => e.exercise.primary[0] === g);
    if (!targets.length) continue;
    // accessories (later in the session) take changes first
    const order = [...targets].sort((a, b) => (a.role === 'accessory' ? 0 : 1) - (b.role === 'accessory' ? 0 : 1) || out.indexOf(b) - out.indexOf(a));
    let left = Math.abs(n);
    const step = n > 0 ? 1 : -1;
    let guard = 0;
    while (left > 0 && guard++ < 20) {
      let moved = false;
      for (const e of order) {
        if (left <= 0) break;
        if (step > 0 && e.sets >= MAX_SETS) continue;
        if (step < 0 && e.sets <= (e.role === 'main' ? 2 : 1)) continue;
        e.sets += step;
        e.adj = (e.adj ?? 0) + step;
        e.repTargets = step > 0 ? [...e.repTargets, e.repTargets[e.repTargets.length - 1] ?? e.repLo] : e.repTargets.slice(0, e.sets);
        left--; moved = true;
      }
      if (!moved) break;
    }
  }
}

// ---------------------------------------------------------------------------
// Before the workout: readiness (sleep + energy) → today's session
// ---------------------------------------------------------------------------
export interface Readiness { date: string; sleep: 1 | 2 | 3; energy: 1 | 2 | 3 }
/** 'easy' = slept badly AND low energy: one set fewer on accessories and one more rep in reserve today. */
export function readinessMode(r: Readiness | undefined, date: string): 'easy' | 'normal' | 'push' {
  if (!r || r.date !== date) return 'normal';
  if (r.sleep === 1 && r.energy === 1) return 'easy';
  if (r.sleep + r.energy <= 3) return 'easy';
  if (r.sleep === 3 && r.energy === 3) return 'push';
  return 'normal';
}
export function applyReadiness(out: PlannedExercise[], mode: 'easy' | 'normal' | 'push') {
  if (mode !== 'easy') return;
  for (const e of out) {
    if (e.role === 'accessory' && e.sets > 2) { e.sets--; e.repTargets = e.repTargets.slice(0, e.sets); }
    e.rir = Math.min(4, e.rir + 1);
  }
}

// ---------------------------------------------------------------------------
// Joint pain reported after a workout → go easier on lifts that load that joint for 10 days
// ---------------------------------------------------------------------------
export interface JointReport { date: string; joint: Limitation }
export const JOINT_DAYS = 10;
export function activeJoints(reports: JointReport[] | undefined, date: string, dayDiff: (a: string, b: string) => number): Limitation[] {
  return [...new Set((reports ?? []).filter((r) => dayDiff(r.date, date) >= 0 && dayDiff(r.date, date) < JOINT_DAYS).map((r) => r.joint))];
}

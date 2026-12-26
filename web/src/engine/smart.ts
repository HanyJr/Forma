// Smart exercise steps: when an exercise is clearly too hard, step down to an easier one for the
// same muscles, then bring the original back once the easier version has been mastered.
// Runs after every finished workout, using only what the user logged (failed sets, "couldn't lift it",
// pain flags, reps below the range). Weight changes inside one exercise stay with progression.ts.
import { EX_BY_ID } from '../data/exercises';
import type { AppState, EasierStep, ExerciseLog, SmartEvent, WorkoutLog } from '../types';
import { swapChoices } from './program';

/** Strong sessions on the easier exercise needed before the original comes back */
export const STRONG_NEEDED = 2;

const working = (l: ExerciseLog) => l.sets.filter((s) => s.done && s.reps > 0);

/** The set felt too hard: couldn't lift it, pain, a failed set below the range, or most sets short of the range */
export function struggled(l: ExerciseLog): boolean {
  if (l.tooHeavy || l.pain) return true;
  const w = working(l);
  if (!w.length) return false;
  const lo = l.target.repLo;
  return w.some((s) => s.failed && s.reps < lo) || w.filter((s) => s.reps < lo).length * 2 > w.length;
}

/** Every planned set reached the top of the range, cleanly */
export function strong(l: ExerciseLog): boolean {
  if (l.tooHeavy || l.pain) return false;
  const w = working(l);
  return w.length >= l.target.sets && w.every((s) => s.reps >= l.target.repHi);
}

/** Logs of one exercise in one slot, newest first (finished, not skipped) */
function slotHistory(workouts: WorkoutLog[], slot: string, exId: string, since?: string) {
  const out: { log: ExerciseLog; date: string }[] = [];
  for (const w of workouts) {
    if (w.skipped || !w.finishedAt || w.deload || (since && w.date < since)) continue;
    for (const e of w.exercises) if (e.slot === slot && e.exerciseId === exId && working(e).length) out.push({ log: e, date: w.date });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Strong sessions logged on the easier exercise since the step was taken */
export function strongCount(s: AppState, slot: string, step: EasierStep): number {
  return slotHistory(s.workouts, slot, step.to, step.since).filter((h) => strong(h.log)).length;
}

function easierFor(s: AppState, done: WorkoutLog, e: ExerciseLog): string | undefined {
  const p = s.profile!;
  const inSession = new Set(done.exercises.map((x) => x.exerciseId));
  const key = e.slot.split('.')[1];
  return swapChoices(e.exerciseId, p, done.sessionType, key).find((c) => c.diff === 'easier' && c.allowed && !inSession.has(c.ex.id))?.ex.id;
}

/** Decide easier steps / returns for the workout that was just finished. `s.workouts` already contains it. */
export function applySmartSteps(s: AppState, done: WorkoutLog): AppState {
  const p = s.profile;
  if (!p || p.smartSteps === false || done.deload || done.skipped) return s;
  const easier = { ...(s.easier ?? {}) };
  const swaps = { ...s.swaps };
  const events: SmartEvent[] = [];
  for (const e of done.exercises) {
    const ex = EX_BY_ID[e.exerciseId];
    if (!ex || ex.timed || !working(e).length) continue;
    const slot = e.slot;
    const step = easier[slot];
    const hist = slotHistory(s.workouts, slot, e.exerciseId);
    if (step && step.to === e.exerciseId) {
      // on the easier exercise: come back once it is mastered, or step down again if it is still too hard
      if (!struggled(e) && strongCount(s, slot, step) >= STRONG_NEEDED && EX_BY_ID[step.from]) {
        swaps[slot] = step.from;
        delete easier[slot];
        events.push({ date: done.date, slot, from: step.to, to: step.from, kind: 'back' });
        continue;
      }
      if (hist[0] && hist[1] && struggled(hist[0].log) && struggled(hist[1].log) && hist[1].date >= step.since) {
        const to = easierFor(s, done, e);
        if (to) {
          swaps[slot] = to;
          easier[slot] = { ...step, to, since: done.date };
          events.push({ date: done.date, slot, from: e.exerciseId, to, kind: 'easier', reason: 'hard' });
        }
      }
      continue;
    }
    if (step) delete easier[slot]; // the user moved on to something else in this slot
    if (s.declined?.[slot] === e.exerciseId) continue;
    const recent = hist.slice(0, 3);
    const pain = recent.filter((h) => h.log.pain).length >= 2;
    const twice = !!(hist[0] && hist[1] && struggled(hist[0].log) && struggled(hist[1].log));
    // bodyweight moves can't be made lighter, so one clearly-too-hard session is enough
    const bwHard = ex.load.kind === 'bodyweight' && struggled(e) && Math.max(...working(e).map((x) => x.reps)) <= e.target.repLo - 2;
    if (!pain && !twice && !bwHard) continue;
    const to = easierFor(s, done, e);
    if (!to) continue;
    swaps[slot] = to;
    easier[slot] = { from: e.exerciseId, to, since: done.date, reason: pain ? 'pain' : 'hard' };
    events.push({ date: done.date, slot, from: e.exerciseId, to, kind: 'easier', reason: pain ? 'pain' : 'hard' });
  }
  if (!events.length && Object.keys(easier).length === Object.keys(s.easier ?? {}).length) return s;
  return { ...s, swaps, easier, smartLog: [...(s.smartLog ?? []), ...events].slice(-30) };
}

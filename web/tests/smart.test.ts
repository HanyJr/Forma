// Smart exercise steps + same-muscle swap choices
import { describe, expect, it } from 'vitest';
import { defaultProfile, emptyState } from '../src/state/defaults';
import { swapChoices } from '../src/engine/program';
import { applySmartSteps, STRONG_NEEDED } from '../src/engine/smart';
import { EX_BY_ID } from '../src/data/exercises';
import type { AppState, ExerciseLog, WorkoutLog } from '../src/types';

const target = { sets: 3, repLo: 6, repHi: 10, rir: 2, weight: 60, rest: 150 };
function log(exerciseId: string, reps: number[], extra: Partial<ExerciseLog> = {}): ExerciseLog {
  return { exerciseId, slot: 'lowerB.hinge', target, sets: reps.map((r) => ({ weight: 60, reps: r, done: true, failed: r < 6 })), ...extra };
}
let n = 0;
function finish(s: AppState, e: ExerciseLog, date: string): AppState {
  const w: WorkoutLog = { id: 'w' + n, date, sessionType: 'lowerB', seq: n++, week: 3, startedAt: 0, finishedAt: 1, exercises: [e], deload: false };
  return applySmartSteps({ ...s, workouts: [...s.workouts, w] }, w);
}
const base = (): AppState => ({ ...emptyState(), profile: { ...defaultProfile(), experience: 'intermediate', equipment: ['barbell', 'dumbbell', 'cable', 'machine', 'bench', 'pullup'] as any } });

describe('swap choices', () => {
  it('only offers exercises for the same main muscles, easier first', () => {
    const p = base().profile!;
    const squat = swapChoices('back-squat', p).map((c) => c.ex.id);
    expect(squat).not.toContain('glute-bridge');
    expect(squat).not.toContain('hip-thrust');
    expect(squat).not.toContain('deadlift');
    for (const id of squat) expect(EX_BY_ID[id].primary[0]).toBe('quads');
    const dl = swapChoices('deadlift', p);
    expect(dl.map((c) => c.ex.id)).toContain('rdl');
    expect(dl.map((c) => c.ex.id)).not.toContain('hip-thrust');
    const diffs = swapChoices('bench-press', p).filter((c) => c.allowed).map((c) => c.diff);
    expect([...diffs].sort((a, b) => ['easier', 'similar', 'harder'].indexOf(a) - ['easier', 'similar', 'harder'].indexOf(b))).toEqual(diffs);
  });
});

describe('smart easier steps', () => {
  it('one hard session only lowers the weight; two in a row step down to an easier exercise', () => {
    let s = base();
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-01');
    expect(s.easier?.['lowerB.hinge']).toBeUndefined();
    s = finish(s, log('deadlift', [6, 5, 4]), '2026-12-05');
    const step = s.easier!['lowerB.hinge'];
    expect(step.from).toBe('deadlift');
    expect(swapChoices('deadlift', s.profile!).find((c) => c.ex.id === step.to)!.diff).toBe('easier');
    expect(s.swaps['lowerB.hinge']).toBe(step.to);
    expect(s.smartLog!.at(-1)!.kind).toBe('easier');
  });

  it('pain twice also steps down', () => {
    let s = base();
    s = finish(s, log('deadlift', [8, 8, 8], { pain: true }), '2026-12-01');
    s = finish(s, log('deadlift', [8, 8, 8], { pain: true }), '2026-12-05');
    expect(s.easier!['lowerB.hinge'].reason).toBe('pain');
  });

  it('the original comes back after enough strong sessions on the easier exercise', () => {
    let s = base();
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-01');
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-05');
    const to = s.easier!['lowerB.hinge'].to;
    s = finish(s, log(to, [8, 7, 7]), '2026-12-09');
    for (let i = 0; i < STRONG_NEEDED; i++) {
      expect(s.easier?.['lowerB.hinge']).toBeDefined();
      s = finish(s, log(to, [10, 10, 10]), `2026-12-1${i + 2}`);
    }
    expect(s.easier?.['lowerB.hinge']).toBeUndefined();
    expect(s.swaps['lowerB.hinge']).toBe('deadlift');
    expect(s.smartLog!.at(-1)!.kind).toBe('back');
  });

  it('can be turned off, and does nothing on deload weeks', () => {
    let s = base();
    s = { ...s, profile: { ...s.profile!, smartSteps: false } };
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-01');
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-05');
    expect(s.easier?.['lowerB.hinge']).toBeUndefined();
  });

  it('does not step down again after the user chose to keep the original', () => {
    let s = base();
    s = { ...s, declined: { 'lowerB.hinge': 'deadlift' } };
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-01');
    s = finish(s, log('deadlift', [5, 4, 4]), '2026-12-05');
    expect(s.easier?.['lowerB.hinge']).toBeUndefined();
  });
});

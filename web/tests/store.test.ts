// Store actions as the UI uses them (localStorage stubbed).
import { defaultProfile as _dp } from '../src/state/defaults';
import { beforeAll, describe, expect, it } from 'vitest';
(globalThis as any).window = globalThis;
const mem: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
let store: typeof import('../src/state/store');
let defaults: typeof import('../src/state/defaults');
beforeAll(async () => { store = await import('../src/state/store'); defaults = await import('../src/state/defaults'); });

// Reference scenario: tall, underweight complete beginner gaining weight, lactose-free diet
const refProfile = () => ({ ..._dp(), heightCm: 189, weightKg: 56, goal: 'weightGain' as const, lactoseFree: true });

describe('workout flow through the store', () => {
  it('onboard → start → swap just today → finish saves the log and advances the plan', () => {
    const { actions, getState } = store;
    actions.completeOnboarding(refProfile());
    const type = 'upperA';
    actions.startWorkout(type as any);
    const a = getState().active!;
    expect(a.exercises.length).toBeGreaterThan(3);
    // swap the first exercise for an alternative only for today — weight must not be 0
    const alt = 'db-bench';
    actions.swapInWorkout(0, alt, false);
    const swapped = getState().active!.exercises[0];
    expect(swapped.exerciseId).toBe(alt);
    expect(swapped.sets[0].weight).toBeGreaterThan(0);
    expect(getState().swaps[swapped.slot]).toBeUndefined();
    // log sets, including a failed one
    actions.updateSet(0, 0, { done: true });
    actions.updateSet(0, 1, { reps: 4, failed: true, done: true });
    actions.updateSet(0, 2, { weight: swapped.sets[0].weight - 2, done: true });
    actions.flagPain(1, true);
    const seq0 = getState().seq;
    actions.finishWorkout(3);
    const st = getState();
    expect(st.active).toBeNull();
    expect(st.workouts.length).toBe(1);
    expect(st.workouts[0].exercises[0].sets[1].failed).toBe(true);
    expect(st.seq).toBe(seq0 + 1);
  });
  it('“Couldn’t lift it” resets remaining sets to the old weight', () => {
    const { actions, getState } = store;
    actions.startWorkout('lowerA' as any);
    actions.updateSet(0, 0, { weight: 50, done: true });
    actions.tooHeavy(0, 40);
    const ex = getState().active!.exercises[0];
    expect(ex.tooHeavy).toBe(true);
    expect(ex.sets[0].weight).toBe(50); // done set unchanged
    expect(ex.sets.slice(1).every((s) => s.weight === 40)).toBe(true);
    actions.discardWorkout();
    expect(getState().active).toBeNull();
  });
  it('backup → reset → restore round-trips everything', () => {
    const { actions, getState, exportJson } = store;
    actions.logWeight(56.4, '2026-12-12');
    const json = exportJson();
    actions.resetAll();
    expect(getState().workouts.length).toBe(0);
    actions.importState(json);
    expect(getState().workouts.length).toBe(1);
    expect(getState().weights.some((w) => w.kg === 56.4)).toBe(true);
  });
  it('rejects an invalid backup file', () => {
    const { actions } = store;
    expect(() => actions.importState('{"nope":1}')).toThrow();
  });
});

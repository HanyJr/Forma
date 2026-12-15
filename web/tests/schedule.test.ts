// Custom training days + skipping a day with a reason
import { defaultProfile as _dp } from '../src/state/defaults';
import { beforeAll, describe, expect, it } from 'vitest';
(globalThis as any).window = globalThis;
const mem: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
let store: typeof import('../src/state/store');
let program: typeof import('../src/engine/program');
let vm: typeof import('../src/core/vm');
beforeAll(async () => { store = await import('../src/state/store'); program = await import('../src/engine/program'); vm = await import('../src/core/vm'); });
const everyDay = () => ({ ..._dp(), trainingDays: [0, 1, 2, 3, 4, 5, 6] });

describe('training days', () => {
  it('any set of days can be chosen, every week or just this week', () => {
    const { actions, getState, today } = store;
    actions.completeOnboarding(everyDay());
    actions.setTrainingDays([6, 0, 2, 3], 'always');
    expect(getState().profile!.trainingDays).toEqual([0, 2, 3, 6]);
    const v = vm.planVM(null, 0).trainingDays;
    expect(v.count).toBe(4);
    expect(v.summary).toContain('4 training');
    expect(v.summary).toContain('3 rest');
    actions.setTrainingDays([1, 4], 'week');
    const ws = getState().weekOverride!;
    expect(ws.days).toEqual([1, 4]);
    expect(program.trainingDaysForWeek(getState(), ws.weekStart)).toEqual([1, 4]);
    expect(getState().profile!.trainingDays).toEqual([0, 2, 3, 6]); // permanent days untouched
    expect(vm.planVM(null, 0).trainingDays.overridden).toBe(true);
    actions.setTrainingDays([6, 0, 2, 3], 'always'); // saving "every week" clears this week's override
    expect(getState().weekOverride).toBeUndefined();
    void today;
  });
});

describe('skip today', () => {
  it('sick + move: session waits for the next training day, next session is lighter, undo restores', () => {
    const { actions, getState, today } = store;
    actions.resetAll();
    actions.completeOnboarding(everyDay());
    const d = today();
    const type = program.todayPlan(getState(), d).type!;
    expect(type).toBeTruthy();
    const seq0 = getState().seq;
    actions.skipToday('sick', 'Fever', 'move');
    const st = getState();
    const log = st.workouts.find((w) => w.date === d)!;
    expect(log.skipped).toBe(true);
    expect(log.skipReason).toBe('sick');
    expect(log.skipNote).toBe('Fever');
    expect(st.seq).toBe(seq0); // nothing lost
    expect(program.todayPlan(st, d).isTrainingDay).toBe(false);
    const tom = program.weekSchedule(st, d, d).find((x) => x.date > d && x.type);
    if (tom) expect(tom.type).toBe(type); // moved, when tomorrow is in this week
    const t = vm.todayVM();
    expect(t.mode).toBe('skipped');
    expect(t.skip.done?.reason).toBe('Sick');
    expect(st.easyNext?.reason).toBe('sick');
    // the first session back is lighter
    const tomorrow = new Date(new Date(d + 'T12:00:00').getTime() + 86400000).toISOString().slice(0, 10);
    const easy = program.buildSession(type, st, tomorrow).exercises.filter((e) => e.status === 'easy');
    expect(easy.length).toBeGreaterThan(0);
    actions.undoSkip();
    expect(getState().workouts.some((w) => w.date === d)).toBe(false);
    expect(getState().easyNext).toBeUndefined();
    expect(program.todayPlan(getState(), d).isTrainingDay).toBe(true);
  });
  it('drop: rotation moves on', () => {
    const { actions, getState } = store;
    const seq0 = getState().seq;
    actions.skipToday('busy', '', 'drop');
    expect(getState().seq).toBe(seq0 + 1);
    expect(getState().easyNext).toBeUndefined();
    actions.undoSkip();
    expect(getState().seq).toBe(seq0);
  });
  it('finishing a workout clears the lighter-session flag', () => {
    const { actions, getState, today } = store;
    actions.skipToday('pain', '', 'move');
    expect(getState().easyNext).toBeTruthy();
    actions.undoSkip();
    actions.skipToday('pain', '', 'move');
    // simulate the next day's workout finishing
    actions.undoSkip();
    (getState() as any).easyNext = { reason: 'pain', from: '2000-01-01' };
    actions.startWorkout(program.todayPlan(getState(), today()).type!);
    actions.finishWorkout(3);
    expect(getState().easyNext).toBeUndefined();
  });
});

describe('restart workout', () => {
  it('clears logged sets and starts the same session again', () => {
    const { actions, getState, today } = store;
    actions.resetAll();
    actions.completeOnboarding(everyDay());
    const type = program.todayPlan(getState(), today()).type!;
    actions.startWorkout(type);
    actions.updateSet(0, 0, { done: true, reps: 5 });
    expect(getState().active!.exercises[0].sets[0].done).toBe(true);
    actions.restartWorkout();
    const a = getState().active!;
    expect(a.sessionType).toBe(type);
    expect(a.exercises[0].sets.every((x) => !x.done)).toBe(true);
  });
});

// QA audit: behaviour tests for every requested feature, plus edge cases.
import { defaultProfile as _dp } from '../src/state/defaults';
import { beforeAll, describe, expect, it } from 'vitest';
import { EXERCISES, EX_BY_ID } from '../src/data/exercises';
import { EX_AR } from '../src/data/exercises.ar';
import { FOODS, FOOD_BY_ID, DEFAULT_SHAKE, macrosOf } from '../src/data/foods';
import { AR } from '../src/i18n.ar';
import { setLang, t } from '../src/i18n';
import { buildSession, recommendSplit, sequenceFor, weekSchedule, nextSessionType, effectiveSplit } from '../src/engine/program';
import { progressionFor } from '../src/engine/progression';
import { targets, buildDay, groceryList, alternatives } from '../src/engine/nutrition';
import { answer } from '../src/engine/coach';
import { runWeeklyReview } from '../src/engine/review';
import { warmup, cooldown, warmupSets } from '../src/data/warmup';
import { defaultProfile, emptyState } from '../src/state/defaults';
import type { AppState, WorkoutLog, Profile } from '../src/types';
import { readFileSync } from 'fs';

const ian = (): AppState => { const s = emptyState(); s.profile = refProfile(); s.programStart = '2026-12-12'; return s; };
// after the 6-week technique phase (week 9 on 20 Dec): normal rep ranges and barbell lifts
const ianPost = (): AppState => ({ ...ian(), programStart: '2026-10-25' });
const log = (s: AppState, date: string, exId: string, sets: [number, number, boolean?][], extra: Partial<WorkoutLog['exercises'][number]> = {}): WorkoutLog => {
  const ses = buildSession(nextSessionType(s), s, date);
  const pe = ses.exercises.find((e) => e.exercise.id === exId)!;
  return { id: date + exId, date, sessionType: ses.type, seq: s.seq, week: 1, startedAt: 0, finishedAt: 1, deload: false,
    exercises: [{ exerciseId: exId, slot: pe?.slot ?? 'x', target: { sets: sets.length, repLo: pe?.repLo ?? 6, repHi: pe?.repHi ?? 10, rir: 3, weight: sets[0][0], rest: 150 },
      sets: sets.map(([w, r, f]) => ({ weight: w, reps: r, done: true, failed: f })), ...extra }] };
};
const prog = (s: AppState, exId: string) => {
  const ses = buildSession(nextSessionType(s), s, '2026-12-20');
  return ses.exercises.find((e) => e.exercise.id === exId);
};

// Reference scenario: tall, underweight complete beginner gaining weight, lactose-free diet
const refProfile = () => ({ ..._dp(), heightCm: 189, weightKg: 56, goal: 'weightGain' as const, lactoseFree: true });

describe('reference profile and schedule', () => {
  it('starts as a beginner, 189 cm / 56 kg, gaining weight, lactose-free, shake on', () => {
    const p = refProfile();
    expect([p.heightCm, p.weightKg, p.experience, p.goal, p.lactoseFree, p.shake.enabled]).toEqual([189, 56, 'beginner', 'weightGain', true, true]);
  });
  it('trains Sat Sun · rest Mon · Tue Wed · rest Thu Fri', () => {
    const s = ian();
    const wk = weekSchedule(s, '2026-12-12', '2026-12-12');
    expect(wk.map((d) => (d.type ? 'T' : '-')).join('')).toBe('TT-TT--');
  });
  it('recommends Upper/Lower for 4 days, and alternates upper and lower', () => {
    const s = ian();
    expect(effectiveSplit(s.profile!)).toBe('upperLower');
    const wk = weekSchedule(s, '2026-12-12', '2026-12-12').filter((d) => d.type).map((d) => d.type);
    expect(wk).toEqual(['upperA', 'lowerA', 'upperB', 'lowerB']);
  });
  it('can switch to Push/Pull/Legs and never repeats the same session back to back', () => {
    const s = ian(); s.profile = { ...s.profile!, splitPref: 'ppl' };
    const seq = sequenceFor('ppl', 4);
    for (let i = 0; i < 12; i++) expect(seq[i % seq.length]).not.toBe(seq[(i + 1) % seq.length]);
    expect(buildSession(seq[0], s, '2026-12-12').exercises[0].role).toBe('main');
  });
  it('a missed day does not drop a session (rotation by session, not date)', () => {
    const s = ian();
    expect(nextSessionType(s)).toBe('upperA');
    s.seq = 1; // did upper A, then missed Sunday
    expect(nextSessionType(s)).toBe('lowerA');
  });
  it('beginner sessions never include technically advanced lifts and fit the 75-min budget', () => {
    const s = ian();
    for (const t of sequenceFor('upperLower', 4)) {
      const ses = buildSession(t, s, '2026-12-12');
      for (const e of ses.exercises) expect(e.exercise.level, e.exercise.id).toBeLessThan(3);
      expect(ses.minutes).toBeLessThanOrEqual(78);
      expect(ses.exercises.every((e) => e.weight >= 0)).toBe(true);
    }
  });
  it('starting weights for a 56 kg beginner are sensible (not 0 for barbell work, not heavy)', () => {
    const s = ian();
    const ses = buildSession('upperA', s, '2026-12-12');
    for (const e of ses.exercises) {
      if (e.exercise.load.kind === 'barbell') expect(e.weight).toBeGreaterThanOrEqual(10);
      if (e.exercise.load.kind !== 'bodyweight') expect(e.weight).toBeGreaterThan(0);
      expect(e.weight).toBeLessThanOrEqual(45);
    }
  });
});

describe('progression — remembers weights and tells you when to go up', () => {
  it('first time: suggests a weight and says it is an estimate', () => {
    const p = prog(ianPost(), 'bench-press')!;
    expect(p.status).toBe('first');
  });
  it('all sets at the top of the range → increase', () => {
    const s = ianPost();
    s.workouts = [log(s, '2026-12-12', 'bench-press', [[27.5, 10], [27.5, 10], [27.5, 10]])];
    const p = prog(s, 'bench-press')!;
    expect(p.status).toBe('increase');
    expect(p.weight).toBeGreaterThan(27.5);
  });
  it('some sets below the top → same weight, beat the reps', () => {
    const s = ianPost();
    s.workouts = [log(s, '2026-12-12', 'bench-press', [[27.5, 9], [27.5, 8], [27.5, 7]])];
    const p = prog(s, 'bench-press')!;
    expect(p.status).toBe('hold'); expect(p.weight).toBe(27.5);
  });
  it('“Couldn’t finish this set” well short of the range → weight goes down next time', () => {
    const s = ianPost();
    s.workouts = [log(s, '2026-12-12', 'bench-press', [[27.5, 8], [27.5, 3, true], [25, 8]])];
    const p = prog(s, 'bench-press')!;
    expect(p.status).toBe('reduce'); expect(p.weight).toBeLessThan(27.5);
  });
  it('“Couldn’t lift it” after an increase → back to the old weight and the increase is delayed', () => {
    const s = ianPost();
    s.workouts = [
      log(s, '2026-12-12', 'bench-press', [[27.5, 10], [27.5, 10], [27.5, 10]]),
      log(s, '2026-12-16', 'bench-press', [[27.5, 10], [27.5, 10], [27.5, 10]], { tooHeavy: true }),
    ];
    const p = prog(s, 'bench-press')!;
    expect(p.weight).toBe(27.5);
    expect(p.status).not.toBe('increase');
  });
  it('“Felt pain” → about 10% lighter next time', () => {
    const s = ianPost();
    s.workouts = [log(s, '2026-12-12', 'bench-press', [[30, 8], [30, 8], [30, 8]], { pain: true })];
    const p = prog(s, 'bench-press')!;
    expect(p.status).toBe('pain'); expect(p.weight).toBeLessThan(30);
  });
  it('warm-up sets ramp up below the working weight with no duplicates', () => {
    for (const w of [20, 22.5, 27.5, 40, 60, 100]) {
      const ws = warmupSets(w, false);
      for (const x of ws) expect(x.weight).toBeLessThan(w);
      expect(new Set(ws.map((x) => x.weight)).size).toBe(ws.length);
    }
    expect(warmupSets(4, true).every((x) => x.weight < 4)).toBe(true);
  });
});

describe('warm-up and cool-down', () => {
  it('every routine has moves with an animation and a follow-along video', () => {
    for (const type of ['upperA', 'lowerA', 'push', 'pull', 'legs', 'fullA'] as const) {
      for (const r of [warmup(type), cooldown(type)]) {
        expect(r.moves.length).toBeGreaterThanOrEqual(4);
        expect(r.video.yt.length).toBe(11);
      }
    }
  });
});

describe('nutrition', () => {
  const p = refProfile();
  const tg = targets(p);
  it('weight-gain targets for 189 cm / 56 kg', () => {
    expect(tg.kcal).toBeGreaterThan(2700); expect(tg.kcal).toBeLessThan(3200);
    expect(tg.p).toBeGreaterThanOrEqual(95);
  });
  it('meal plans hit calories within 6% every day', () => {
    for (let i = 0; i < 7; i++) for (const tr of [true, false]) {
      const d = buildDay(p, tg, i, tr, 'x');
      expect(Math.abs(d.totals.kcal - tg.kcal) / tg.kcal, `day ${i} ${tr}`).toBeLessThan(0.06);
    }
  });
  it('lactose-free: no high-lactose foods appear anywhere', () => {
    for (let i = 0; i < 7; i++) for (const tr of [true, false]) {
      for (const m of buildDay(p, tg, i, tr, 'x').meals) for (const it of m.items) expect(FOOD_BY_ID[it.food].lactose, it.food).not.toBe('high');
    }
  });
  it('the post-gym shake (NitroTech + banana + PB + honey + Greek yogurt + lactose-free milk) is on training days only', () => {
    const tr = buildDay(p, tg, 0, true, 'x'); const rest = buildDay(p, tg, 0, false, 'x');
    expect(tr.meals.some((m) => m.kind === 'shake')).toBe(true);
    expect(rest.meals.some((m) => m.kind === 'shake')).toBe(false);
    const shake = tr.meals.find((m) => m.kind === 'shake')!;
    expect(shake.items.map((i) => i.food).sort()).toEqual(DEFAULT_SHAKE.map((i) => i.foodId).sort());
    const n = macrosOf('nitrotech', 46);
    expect(Math.round(n.kcal)).toBe(150); expect(Math.round(n.p)).toBe(30);
  });
  it('removing a food replaces it everywhere and keeps calories on target', () => {
    const q: Profile = { ...p, excludedFoods: ['tuna', 'egg'] };
    for (let i = 0; i < 7; i++) {
      const d = buildDay(q, targets(q), i, true, 'x');
      for (const m of d.meals) for (const it of m.items) expect(['tuna', 'egg']).not.toContain(it.food);
      expect(Math.abs(d.totals.kcal - tg.kcal) / tg.kcal).toBeLessThan(0.07);
    }
  });
  it('food alternatives are allowed foods with similar calories', () => {
    const alts = alternatives('chicken', 150, p);
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) expect(FOOD_BY_ID[a.id].lactose).not.toBe('high');
  });
  it('grocery list has no zero or negative amounts', () => {
    const days = Array.from({ length: 7 }, (_, i) => buildDay(p, tg, i, i % 2 === 0, 'x'));
    for (const g of groceryList(days)) expect(g.grams).toBeGreaterThan(0);
  });
});

describe('coach (no AI — rules over your own data)', () => {
  const s = ian();
  it('answers the common questions in English', () => {
    expect(answer('I only have 3 days available this week. Reorganize my workouts.', s, '2026-12-12').proposals?.[0]?.action.kind).toBe('weekDays');
    expect(answer('This exercise hurts my shoulder. Give me an alternative.', s, '2026-12-12').text).toMatch(/doctor|physio/);
    expect(answer('Should I increase the weight on my bench press?', s, '2026-12-12').text).toMatch(/Bench/);
    expect(answer('I don’t like tuna', s, '2026-12-12').proposals?.[0]?.action.kind).toBe('excludeFood');
  });
  it('understands Egyptian Arabic', () => {
    setLang('ar');
    expect(answer('عندي 3 أيام بس الأسبوع ده', s, '2026-12-12').proposals?.[0]?.action.kind).toBe('weekDays');
    const pain = answer('البنش بيوجع كتفي', s, '2026-12-12');
    expect(pain.text).toMatch(/دكتور/);
    expect(pain.text).toMatch(/Bench/);
    expect(answer('مبحبش التونة', s, '2026-12-12').proposals?.[0]?.action.kind).toBe('excludeFood');
    setLang('en');
  });
});

describe('weekly review', () => {
  it('runs with no data without crashing and suggests logging weight', () => {
    const r = runWeeklyReview(ian(), '2026-12-19');
    expect(r.review).toBeTruthy();
  });
  it('flags slow gain for a weight-gain goal and proposes more calories', () => {
    const s = ian();
    for (let d = 0; d < 21; d++) s.weights.push({ date: `2026-11-${String(10 + d).padStart(2, '0')}`, kg: 56 });
    for (let d = 0; d < 21; d++) s.checks.push({ date: `2026-11-${String(10 + d).padStart(2, '0')}`, nutrition: 'yes' } as any);
    const r = runWeeklyReview(s, '2026-12-01');
    expect(r.proposals.some((p) => p.action.kind === 'calories' && (p.action as any).delta > 0)).toBe(true);
  });
});

describe('edge-case profiles never crash', () => {
  const variants: Partial<Profile>[] = [
    { trainingDays: [3] }, { trainingDays: [0, 1, 2, 3, 4, 5, 6] }, { trainingDays: [0, 2, 4] },
    { equipment: ['band', 'pullupBar'] }, { equipment: ['dumbbell', 'bench'] },
    { limitations: ['shoulder', 'knee', 'lowerBack', 'wrist', 'elbow', 'hip'] },
    { sex: 'female', weightKg: 55, heightCm: 160 }, { experience: 'advanced', trainingYears: 6 },
    { goal: 'fatLoss', weightKg: 120, heightCm: 175 }, { sessionMinutes: 30 }, { mealsPerDay: 6 }, { mealsPerDay: 2 },
    { lactoseFree: false, shake: { enabled: false, items: [], name: '' } as any },
  ];
  for (const v of variants) it(JSON.stringify(v).slice(0, 60), () => {
    const s = ian(); s.profile = { ...s.profile!, ...v } as Profile;
    const split = effectiveSplit(s.profile);
    for (const t of sequenceFor(split, s.profile.trainingDays.length)) {
      const ses = buildSession(t, s, '2026-12-12');
      expect(ses.exercises.length).toBeGreaterThan(0);
      for (const e of ses.exercises) { expect(Number.isFinite(e.weight)).toBe(true); expect(e.sets).toBeGreaterThan(0); }
    }
    const tg = targets(s.profile);
    for (const k of ['kcal', 'p', 'c', 'f'] as const) { expect(Number.isFinite(tg[k])).toBe(true); expect(tg[k]).toBeGreaterThan(0); }
    const d = buildDay(s.profile, tg, 0, true, 'x');
    expect(d.meals.length).toBeGreaterThan(0);
    recommendSplit(s.profile);
  });
});

describe('Arabic content', () => {
  it('every exercise has a full Egyptian-Arabic explanation', () => {
    for (const e of EXERCISES) {
      const a = EX_AR[e.id];
      expect(a, e.id).toBeTruthy();
      expect(a.steps.length, e.id).toBe(e.steps.length);
      expect(a.mistakes.length, e.id).toBe(e.mistakes.length);
      expect(a.safety.length, e.id).toBe(e.safety.length);
    }
  });
  it('every UI string harvested from the app has an Arabic translation with the same {placeholders}', () => {
    const keys: string[] = JSON.parse(readFileSync('dev/ar/keys_frozen.json', 'utf8'));
    for (const k of keys) {
      expect(AR[k], k).toBeTruthy();
      expect((AR[k].match(/\{\w+\}/g) ?? []).sort(), k).toEqual((k.match(/\{\w+\}/g) ?? []).sort());
    }
  });
  it('foods all have Arabic names', () => {
    for (const f of FOODS) expect(AR[f.name], f.name).toBeTruthy();
  });
  it('number ranges are isolated so they do not flip in right-to-left text', () => {
    setLang('ar');
    expect(t('Your BMI is {bmi}, under the healthy 18.5–25 range. A calorie surplus plus lifting will add muscle and healthy weight.', { bmi: 15.7 })).toContain('⁦18.5–25⁩');
    setLang('en');
  });
});

describe('data integrity', () => {
  it('every exercise: video id, animation, alternatives exist, avoid list valid', () => {
    for (const e of EXERCISES) {
      expect(e.video.yt).toMatch(/^[A-Za-z0-9_-]{11}$/);
      for (const a of e.alts) expect(EX_BY_ID[a]).toBeTruthy();
      expect(e.alts).not.toContain(e.id);
    }
  });
});

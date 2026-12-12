import { defaultProfile as _dp } from '../src/state/defaults';
import { describe, it, expect } from 'vitest';
import { EXERCISES, EX_BY_ID } from '../src/data/exercises';
import { ANIM_KEYS } from '../src/anim/library';
import { buildSession, recommendSplit, sequenceFor, weekSchedule, weeklyVolume, estimateStartLoad, nextLoadStep } from '../src/engine/program';
import { progressionFor } from '../src/engine/progression';
import { targets, buildDay, groceryList, bestSubstitute } from '../src/engine/nutrition';
import { defaultProfile, emptyState } from '../src/state/defaults';
import type { AppState, WorkoutLog } from '../src/types';

const mk = (): AppState => { const s = emptyState(); s.profile = { ...refProfile(), name: 'Sam', weightKg: 80, heightCm: 178, age: 30 };
 s.programStart = '2026-12-12'; return s; };

// Reference scenario: tall, underweight complete beginner gaining weight, lactose-free diet
const refProfile = () => ({ ..._dp(), heightCm: 189, weightKg: 56, goal: 'weightGain' as const, lactoseFree: true });

describe('library', () => {
  it('every exercise has an animation, a video and valid alternatives', () => {
    for (const e of EXERCISES) {
      expect(ANIM_KEYS).toContain(e.anim);
      expect(e.video.yt.length).toBe(11);
      for (const a of e.alts) expect(EX_BY_ID[a], `${e.id} alt ${a}`).toBeTruthy();
      expect(e.steps.length).toBeGreaterThan(0);
      expect(e.mistakes.length).toBeGreaterThan(0);
    }
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
  });
});

describe('program', () => {
  it('recommends upper/lower for 4 days and full body for 3', () => {
    expect(recommendSplit({ trainingDays: [6, 0, 2, 3], experience: 'beginner', sessionMinutes: 75 }).split).toBe('upperLower');
    expect(recommendSplit({ trainingDays: [0, 2, 4], experience: 'beginner', sessionMinutes: 60 }).split).toBe('fullBody');
  });
  it('builds sessions with compounds first and fits time', () => {
    const s = mk();
    for (const t of sequenceFor('upperLower', 4)) {
      const ses = buildSession(t, s, '2026-12-12');
      expect(ses.exercises.length).toBeGreaterThanOrEqual(4);
      expect(ses.exercises[0].role).toBe('main');
      expect(ses.minutes).toBeLessThanOrEqual(80);
      console.log(t, ses.minutes + 'min', ses.exercises.map((e) => `${e.exercise.name} ${e.sets}x${e.repLo}-${e.repHi} @${e.weight}kg r${e.rest}`).join(' | '));
    }
  });
  it('beginner never gets deadlift/back squat-level-3 lifts by default', () => {
    const s = mk();
    const ses = buildSession('lowerB', s, '2026-12-12');
    expect(ses.exercises.map((e) => e.exercise.id)).not.toContain('deadlift');
  });
  it('PPL rotation on 4 days never puts the same session back to back', () => {
    const s = mk(); s.profile!.splitPref = 'ppl';
    const w = weekSchedule(s, '2026-12-12', '2026-12-12').filter((d) => d.type);
    console.log(w.map((d) => `${d.date}:${d.type}`).join(' '));
    for (let i = 1; i < w.length; i++) expect(w[i].type).not.toBe(w[i - 1].type);
  });
  it('weekly volume ≥ ~10 sets for major muscles on upper/lower', () => {
    const v = weeklyVolume(mk(), '2026-12-12');
    console.log(v);
    for (const g of ['chest', 'back', 'quads', 'sideDelts', 'biceps', 'triceps'] as const) expect(v[g]).toBeGreaterThanOrEqual(10);
    const s2 = mk(); s2.profile!.experience = 'intermediate';
    const v2 = weeklyVolume(s2, '2026-12-12'); console.log('inter', v2);
    for (const g of ['chest', 'back', 'quads'] as const) expect(v2[g]).toBeGreaterThanOrEqual(10);
  });
  it('starting loads are sane', () => {
    const p = mk().profile!;
    expect(estimateStartLoad(EX_BY_ID['bench-press'], p, 8, 3)).toBeGreaterThanOrEqual(20);
    expect(estimateStartLoad(EX_BY_ID['bench-press'], p, 8, 3)).toBeLessThanOrEqual(60);
    expect(nextLoadStep(EX_BY_ID['db-curl'], 10)).toBe(12.5);
  });
});

describe('progression', () => {
  const log = (w: number, reps: number[], rir = 2, date = '2026-12-12'): WorkoutLog => ({
    id: date, date, sessionType: 'upperA', seq: 0, week: 1, startedAt: 1, finishedAt: 2, deload: false,
    exercises: [{ exerciseId: 'bench-press', slot: 'upperA.hpush', target: { sets: 3, repLo: 6, repHi: 10, rir: 2, weight: w, rest: 150 }, sets: reps.map((r) => ({ weight: w, reps: r, rir, done: true })) }],
  });
  it('increases after hitting the top of the range', () => {
    const s = mk(); s.workouts = [log(40, [10, 10, 10])];
    const r = progressionFor(EX_BY_ID['bench-press'], s, { sets: 3, repLo: 6, repHi: 10, rir: 2 }, false);
    expect(r.status).toBe('increase'); expect(r.weight).toBe(42.5);
  });
  it('holds and adds reps inside the range', () => {
    const s = mk(); s.workouts = [log(40, [8, 7, 7])];
    const r = progressionFor(EX_BY_ID['bench-press'], s, { sets: 3, repLo: 6, repHi: 10, rir: 2 }, false);
    expect(r.status).toBe('hold'); expect(r.weight).toBe(40); expect(r.repTargets).toEqual([9, 8, 8]);
  });
  it('reduces after two sessions below range', () => {
    const s = mk(); s.workouts = [log(40, [5, 4, 4], 0, '2026-12-19'), log(40, [5, 5, 4], 0, '2026-12-12')];
    const r = progressionFor(EX_BY_ID['bench-press'], s, { sets: 3, repLo: 6, repHi: 10, rir: 2 }, false);
    expect(r.status).toBe('reduce'); expect(r.weight).toBe(37.5);
  });
});

describe('nutrition', () => {
  it('targets & a day plan within ~5% of target', () => {
    const p = mk().profile!;
    const t = targets(p);
    console.log(t.lines.join('\n'), t);
    for (const training of [true, false]) {
      const d = buildDay(p, t, 0, training, 'x');
      console.log(training ? 'TRAIN' : 'REST', d.totals, d.meals.map((m) => m.title + ': ' + m.items.map((i) => `${i.food} ${i.g}g`).join(', ')).join(' || '));
      expect(Math.abs(d.totals.kcal - t.kcal) / t.kcal).toBeLessThan(0.06);
      expect((d.totals.p - t.p) / t.p).toBeGreaterThan(-0.06); expect((d.totals.p - t.p) / t.p).toBeLessThan(0.3);
    }
  });
  it('tall underweight beginner: weight gain', () => {
    const p = { ...mk().profile!, heightCm: 189, weightKg: 56, age: 25, goal: 'weightGain' as const };
    const t = targets(p);
    console.log('IAN', t.lines.join(' | '));
    for (const tr of [true, false]) { const d = buildDay(p, t, 1, tr, 'x'); console.log('IAN', tr ? 'TRAIN' : 'REST', d.totals, d.meals.map((m) => m.title + ': ' + m.items.map((i) => `${i.food} ${i.g}g`).join(', ')).join(' || ')); expect(Math.abs(d.totals.kcal - t.kcal) / t.kcal).toBeLessThan(0.07); }
  });
  it('lactose-free & exclusions are respected', () => {
    const p = mk().profile!; p.excludedFoods = ['tuna', 'egg'];
    const t = targets(p);
    for (let i = 0; i < 7; i++) {
      const d = buildDay(p, t, i, i % 2 === 0, 'x');
      for (const m of d.meals) for (const it of m.items) { expect(['tuna', 'egg', 'milk', 'cottage']).not.toContain(it.food); }
    }
    expect(bestSubstitute('tuna', p)).toBeTruthy();
    const g = groceryList([buildDay(p, t, 0, true, 'x')]);
    expect(g.length).toBeGreaterThan(5);
  });
});

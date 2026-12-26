// InBody scans + following a trainer's plan (remove an exercise, full swap list)
import { describe, expect, it } from 'vitest';
import { defaultProfile, emptyState } from '../src/state/defaults';
import { analyzeInBody, leanBmr, parseInBody } from '../src/engine/inbody';
import { buildSession, exerciseAllowed, swapChoices } from '../src/engine/program';
import { targets } from '../src/engine/nutrition';
import { EX_BY_ID } from '../src/data/exercises';
import type { AppState } from '../src/types';

const SHEET = [
  'InBody 270', 'ID 12345  Height 189cm  Age 30', 'Body Composition Analysis',
  'Weight 56.4 kg', 'Skeletal Muscle Mass 26.1', 'Body Fat Mass 6.8', 'Percent Body Fat', '12.1',
  'Basal Metabolic Rate 1480 kcal', 'Visceral Fat Level 2',
];

describe('InBody', () => {
  it('reads the main numbers from the sheet text', () => {
    const r = parseInBody(SHEET);
    expect(r).toMatchObject({ weight: 56.4, smm: 26.1, fatKg: 6.8, fatPct: 12.1, bmr: 1480, visceral: 2 });
  });
  it('calories come from lean mass when body fat is known', () => {
    const p = { ...defaultProfile(), weightKg: 56, heightCm: 189 };
    expect(targets({ ...p, bodyFatPct: 12 }).bmr).toBe(leanBmr(56, 12));
    expect(targets(p).bmr).not.toBe(leanBmr(56, 12));
  });
  it('finds a weaker side and compares two scans', () => {
    const s = { profile: { ...defaultProfile(), goal: 'weightGain' as const }, inbody: [
      { id: 'a', date: '2027-01-01', smm: 26, fatKg: 7 },
      { id: 'b', date: '2027-03-15', smm: 26.1, fatKg: 9.5, leftArm: 2.6, rightArm: 2.9 },
    ] };
    const a = analyzeInBody(s);
    expect(a.imbalance).toMatchObject({ limb: 'arms', weak: 'left' });
    expect(a.kcalDelta).toBe(-150);
  });
});

describe("following the trainer's plan", () => {
  const base = (): AppState => ({ ...emptyState(), profile: { ...defaultProfile(), experience: 'intermediate' } });
  it('a removed exercise is never planned or offered again', () => {
    const s = base();
    s.profile = { ...s.profile!, blockedExercises: ['deadlift', 'rdl'] };
    for (const t of ['lowerA', 'lowerB'] as const) {
      const ids = buildSession(t, s, '2027-03-01').exercises.map((e) => e.exercise.id);
      expect(ids).not.toContain('deadlift');
      expect(ids).not.toContain('rdl');
    }
    expect(exerciseAllowed(EX_BY_ID.deadlift, s.profile!, false)).toBe(false);
    expect(swapChoices('db-rdl', s.profile!).map((c) => c.ex.id)).not.toContain('rdl');
  });
  it('the swap list covers machines, cables, dumbbells, barbells and bodyweight for the same muscle', () => {
    const ids = swapChoices('bench-press', base().profile!).map((c) => c.ex.id);
    for (const id of ['machine-press', 'cable-fly', 'db-bench', 'push-up']) expect(ids).toContain(id);
  });
});

describe('full exercise library', () => {
  it('has the whole catalog, never auto-picks it, and lets the user add any exercise to a day', async () => {
    const { CATALOG } = await import('../src/data/exercises');
    expect(CATALOG.length).toBeGreaterThan(800);
    const s = { ...emptyState(), profile: { ...defaultProfile(), experience: 'intermediate' as const } };
    const auto = ['upperA', 'lowerA', 'upperB', 'lowerB'].flatMap((t) => buildSession(t as any, s, '2027-03-01').exercises);
    expect(auto.some((e) => e.exercise.catalog)).toBe(false);
    expect(swapChoices('bench-press', s.profile!).some((c) => c.ex.catalog)).toBe(false);
    const pick = CATALOG.find((e) => /hack squat/i.test(e.name) && e.equipment.every((q) => s.profile!.equipment.includes(q)))!;
    expect(pick).toBeTruthy();
    const withExtra = { ...s, extras: { lowerA: [pick.id] } };
    const ids = buildSession('lowerA', withExtra, '2027-03-01').exercises.map((e) => e.exercise.id);
    expect(ids).toContain(pick.id);
    for (const e of CATALOG) { expect(e.primary.length).toBeGreaterThan(0); expect(e.name).toBeTruthy(); }
  });
});

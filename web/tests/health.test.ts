import { describe, expect, it } from 'vitest';
import { buildSession, effectiveSplit, sequenceFor } from '../src/engine/program';
import { healthNotes, routineOpts } from '../src/engine/health';
import { cooldown, warmup } from '../src/data/warmup';
import { answer } from '../src/engine/coach';
import { defaultProfile, emptyState } from '../src/state/defaults';
import type { AppState, Profile } from '../src/types';

const prof = (h: Partial<Profile['health']> = {}, extra: Partial<Profile> = {}): Profile => {
  const p = { ...defaultProfile(), heightCm: 189, weightKg: 56, ...extra };
  return { ...p, health: { ...p.health, ...h } };
};
const st = (p: Profile): AppState => ({ ...emptyState(), profile: p, programStart: '2026-12-01' });
const REAR = ['face-pull', 'band-pull-apart', 'rear-delt-fly'];

describe('rounded shoulders', () => {
  it('puts upper-back work in every session and keeps it when time is short', () => {
    for (const minutes of [75, 45]) {
      const p = prof({ posture: ['roundShoulders'] }, { sessionMinutes: minutes });
      for (const type of sequenceFor(effectiveSplit(p), p.trainingDays.length)) {
        const s = buildSession(type, st(p), '2026-12-13');
        expect(s.exercises.some((e) => REAR.includes(e.exercise.id)), `${type} @${minutes}min`).toBe(true);
      }
    }
  });
  it('without the posture answer, upper A has no extra rear-delt slot', () => {
    const s = buildSession('upperA', st(prof()), '2026-12-13');
    expect(s.exercises.some((e) => REAR.includes(e.exercise.id))).toBe(false);
  });
  it('adds a chest stretch to every cool-down and pull-aparts to the warm-up', () => {
    const o = routineOpts(prof({ posture: ['roundShoulders'] }));
    expect(cooldown('lowerA', o).moves[0].id).toBe('pecwall');
    expect(warmup('lowerA', o).moves.some((m) => m.id === 'pullapart')).toBe(true);
  });
});

describe('beta-blocker and screening', () => {
  it('lengthens the warm-up on a beta-blocker and explains heart rate', () => {
    const p = prof({ meds: ['betaBlocker'], medNames: 'Inderal 10 mg' });
    expect(warmup('upperA', routineOpts(p)).moves[0].seconds).toBe(300);
    expect(healthNotes(p).some((n) => n.id === 'beta')).toBe(true);
    expect(answer('I take inderal, what heart rate should I train at?', st(p), '2026-12-13').text).toMatch(/talk test/);
  });
  it('a yes on screening keeps sets one rep further from failure until cleared', () => {
    const base = buildSession('upperA', st(prof()), '2026-12-13').exercises[0].rir;
    const flagged = buildSession('upperA', st(prof({ flags: ['chestPain'] })), '2026-12-13').exercises[0].rir;
    const cleared = buildSession('upperA', st(prof({ flags: ['chestPain'], cleared: true })), '2026-12-13').exercises[0].rir;
    expect(flagged).toBe(Math.min(4, base + 1));
    expect(cleared).toBe(base);
  });
  it('chest pain in the coach gets a stop-and-see-a-doctor answer', () => {
    expect(answer('I felt chest pain during squats', st(prof()), '2026-12-13').text).toMatch(/Stop training/);
  });
  it('priority muscles get an extra set', () => {
    const a = buildSession('lowerA', st(prof()), '2026-12-13').exercises.find((e) => e.slotLocal === 'squat')!.sets;
    const b = buildSession('lowerA', st(prof({ priority: ['legs'] })), '2026-12-13').exercises.find((e) => e.slotLocal === 'squat')!.sets;
    expect(b).toBeGreaterThanOrEqual(a);
    const c = buildSession('upperA', st(prof({ priority: ['back'] }, { experience: 'beginner' })), '2026-12-13').exercises.find((e) => e.slotLocal === 'hpull')!.sets;
    expect(c).toBe(4);
  });
});

// A realistic month of training for the public web demo, produced by the app's own engine
// (same progression rules the real app uses), for a neutral sample person.
import { buildSession, nextSessionType } from '../engine/program';
import { addDays, isoDate } from '../engine/dates';
import { defaultProfile, emptyState } from '../state/defaults';
import type { AppState, WorkoutLog } from '../types';

export function sampleState(todayIso = isoDate()): AppState {
  const s = emptyState();
  s.profile = { ...defaultProfile(), name: 'Alex', age: 28, heightCm: 178, weightKg: 68 };
  const start = addDays(todayIso, -24);
  s.programStart = start;
  let kg = 68;
  for (let i = 0; i < 24; i++) {
    const d = addDays(start, i);
    const dow = new Date(d + 'T12:00:00').getDay();
    // morning weigh-ins most days: slow, noisy gain (~0.3 kg/week)
    if (i % 7 !== 3) { kg += 0.045; s.weights.push({ date: d, kg: Math.round((kg + Math.sin(i * 1.7) * 0.35) * 10) / 10 }); }
    s.checks.push({ date: d, nutrition: i % 9 === 4 ? 'partly' : 'yes', sleep: 4, energy: i % 6 === 5 ? 3 : 4, soreness: 2 });
    if (!s.profile.trainingDays.includes(dow)) continue;
    const type = nextSessionType(s);
    const plan = buildSession(type, s, d);
    const t0 = new Date(d + 'T18:00:00').getTime();
    const log: WorkoutLog = {
      id: 'sample-' + d, date: d, sessionType: type, seq: s.seq, week: plan.week.week, startedAt: t0, finishedAt: t0 + plan.minutes * 60000,
      deload: plan.week.isDeload, warmupDone: true, cooldownDone: i % 3 !== 0, rating: 3,
      exercises: plan.exercises.map((e, k) => ({
        exerciseId: e.exercise.id, slot: e.slot,
        target: { sets: e.sets, repLo: e.repLo, repHi: e.repHi, rir: e.rir, weight: e.weight, rest: e.rest },
        // beat last time by a rep on most sets — the double-progression the app coaches
        sets: Array.from({ length: e.sets }, (_, j) => ({ weight: e.weight, reps: Math.min(e.repHi, (e.repTargets[j] ?? e.repLo) + ((i + k + j) % 3 === 0 ? 0 : 1)), done: true, rir: 2 })),
      })),
    };
    s.workouts.push(log);
    s.seq += 1;
  }
  s.profile.weightKg = Math.round(kg * 10) / 10;
  return s;
}

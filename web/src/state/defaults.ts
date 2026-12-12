import { DEFAULT_SHAKE } from '../data/foods';
import type { AppState, Profile } from '../types';
import { isoDate } from '../engine/dates';

export const ALL_GYM = ['barbell', 'dumbbell', 'cable', 'machine', 'bench', 'rack', 'pullupBar', 'dipBars', 'band', 'box', 'ezbar'] as const;

export function defaultProfile(): Profile {
  return {
    // Neutral starting values — you enter your own details during setup (the web demo shows "Alex")
    ...(typeof __DEMO__ !== 'undefined' && __DEMO__
      ? { name: 'Alex', sex: 'male' as const, age: 28, heightCm: 178, weightKg: 68 }
      : { name: '', sex: 'male' as const, age: 25, heightCm: 175, weightKg: 70 }),
    experience: 'beginner', trainingYears: 0, goal: 'muscle',
    trainingDays: [6, 0, 2, 3], sessionMinutes: 75, equipment: [...ALL_GYM], limitations: [], splitPref: 'recommended',
    activity: 'moderate', mealsPerDay: 4, lactoseFree: false, excludedFoods: [], foodSwaps: {},
    shake: { enabled: true, items: DEFAULT_SHAKE.map((x) => ({ ...x })), name: 'Post-gym shake' },
    calorieAdjust: 0, volumeAdjust: 1, units: 'kg', weekStartsOn: 6,
    health: defaultHealth(),
  };
}

export function defaultHealth() { return { meds: [], medNames: '', flags: [], cleared: false, posture: [], sleepHours: 7, priority: [] } as Profile['health']; }

export function emptyState(): AppState {
  return {
    version: 1, profile: null, programStart: isoDate(), seq: 0, swaps: {}, workouts: [], active: null,
    weights: [], measures: [], checks: [], photos: [], proposals: [], reviews: [], chat: [], dismissedTips: [], media: 'real', theme: 'dark', lang: 'en', warmupPref: true,
  };
}

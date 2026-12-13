// How good each exercise is for building muscle (S best → C weakest), with the main reason.
// Based on the same research the plan uses: long-muscle-length loading (Maeo 2021/2023, Kassiano 2023),
// stability (easy to take close to failure safely), and fatigue cost per unit of growth.
export type Tier = 'S' | 'A' | 'B' | 'C';
export type Why = 'stretch' | 'stable' | 'both' | 'fatigue' | 'light' | 'short' | 'skill' | 'solid';

export const WHY_TEXT: Record<Why, string> = {
  stretch: 'Loads the muscle at long length — the position linked to the most growth',
  stable: 'Stable and easy to push close to failure safely',
  both: 'Long-length loading and very stable — top pick for growth',
  fatigue: 'Great lift, but tiring for the amount of growth it gives',
  light: 'Hard to load heavily enough to keep growing',
  short: 'Mostly loads the muscle when it’s short, so less stretch',
  skill: 'Takes practice before it builds much muscle',
  solid: 'Proven, solid muscle builder',
};

export const RATING: Record<string, { tier: Tier; why: Why }> = {
  // chest
  'bench-press': { tier: 'A', why: 'solid' }, 'db-bench': { tier: 'A', why: 'stretch' }, 'incline-db-press': { tier: 'S', why: 'both' },
  'machine-press': { tier: 'S', why: 'stable' }, 'cable-fly': { tier: 'S', why: 'both' }, 'push-up': { tier: 'B', why: 'light' }, dips: { tier: 'A', why: 'stretch' },
  // shoulders
  ohp: { tier: 'B', why: 'fatigue' }, 'db-shoulder-press': { tier: 'A', why: 'solid' }, 'pike-push-up': { tier: 'C', why: 'light' },
  'lateral-raise': { tier: 'A', why: 'solid' }, 'cable-lateral-raise': { tier: 'S', why: 'both' }, 'rear-delt-fly': { tier: 'A', why: 'stable' },
  'face-pull': { tier: 'A', why: 'solid' }, 'band-pull-apart': { tier: 'B', why: 'light' },
  // back
  'pull-up': { tier: 'A', why: 'stretch' }, 'chin-up': { tier: 'A', why: 'stretch' }, 'lat-pulldown': { tier: 'S', why: 'both' },
  'barbell-row': { tier: 'B', why: 'fatigue' }, 'db-row': { tier: 'A', why: 'stretch' }, 'chest-supported-row': { tier: 'S', why: 'stable' },
  'seated-cable-row': { tier: 'S', why: 'both' }, 'inverted-row': { tier: 'B', why: 'light' }, 'straight-arm-pulldown': { tier: 'A', why: 'stretch' },
  // arms
  'barbell-curl': { tier: 'A', why: 'solid' }, 'db-curl': { tier: 'A', why: 'solid' }, 'hammer-curl': { tier: 'A', why: 'solid' },
  'incline-curl': { tier: 'S', why: 'stretch' }, 'triceps-pushdown': { tier: 'A', why: 'short' }, 'overhead-triceps': { tier: 'S', why: 'both' },
  'skull-crusher': { tier: 'A', why: 'stretch' }, 'close-grip-bench': { tier: 'A', why: 'solid' },
  // legs
  'back-squat': { tier: 'A', why: 'fatigue' }, 'front-squat': { tier: 'A', why: 'skill' }, 'goblet-squat': { tier: 'B', why: 'light' },
  'bodyweight-squat': { tier: 'C', why: 'light' }, 'leg-press': { tier: 'S', why: 'stable' }, rdl: { tier: 'S', why: 'stretch' }, 'db-rdl': { tier: 'A', why: 'stretch' },
  deadlift: { tier: 'B', why: 'fatigue' }, 'bulgarian-split-squat': { tier: 'S', why: 'stretch' }, 'walking-lunge': { tier: 'A', why: 'stretch' },
  'reverse-lunge': { tier: 'A', why: 'solid' }, 'step-up': { tier: 'B', why: 'short' }, 'hip-thrust': { tier: 'A', why: 'short' }, 'glute-bridge': { tier: 'B', why: 'light' },
  'leg-extension': { tier: 'A', why: 'stable' }, 'leg-curl-lying': { tier: 'A', why: 'stable' }, 'leg-curl-seated': { tier: 'S', why: 'both' },
  'standing-calf-raise': { tier: 'S', why: 'stretch' }, 'seated-calf-raise': { tier: 'A', why: 'solid' },
  // core
  plank: { tier: 'B', why: 'light' }, 'side-plank': { tier: 'B', why: 'light' }, 'dead-bug': { tier: 'B', why: 'light' }, 'bird-dog': { tier: 'C', why: 'light' },
  'hanging-knee-raise': { tier: 'A', why: 'solid' }, 'cable-crunch': { tier: 'S', why: 'stable' }, 'pallof-press': { tier: 'B', why: 'light' },
};
export const TIER_ORDER: Record<Tier, number> = { S: 0, A: 1, B: 2, C: 3 };
export const ratingOf = (id: string) => RATING[id] ?? { tier: 'B' as Tier, why: 'solid' as Why };

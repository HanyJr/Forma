import type { AppState, MeasureEntry, PhotoSet, Pose } from '../types';
import { addDays, dayDiff } from './dates';

export const POSES: Pose[] = ['front', 'side', 'back'];
/** Photos every 4 weeks: often enough to see change, rare enough that change is visible. */
export const PHOTO_EVERY_DAYS = 28;

export function sortedSets(s: AppState): PhotoSet[] {
  return [...(s.photos ?? [])].filter((x) => Object.values(x.shots).some(Boolean)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function photoStatus(s: AppState, today: string) {
  const sets = sortedSets(s);
  const last = sets[sets.length - 1];
  const daysSince = last ? dayDiff(last.date, today) : null;
  const nextDate = last ? addDays(last.date, PHOTO_EVERY_DAYS) : today;
  const snoozed = !!s.photoSnooze && s.photoSnooze > today;
  const due = !snoozed && (daysSince === null || daysSince >= PHOTO_EVERY_DAYS);
  return { due, first: !last, daysSince, nextDate, last, count: sets.length };
}

/** Body weight closest to a date (within 10 days), for labelling a photo set. */
export function weightNear(s: AppState, date: string): number | undefined {
  let best: { kg: number; d: number } | null = null;
  for (const w of s.weights) {
    const d = Math.abs(dayDiff(w.date, date));
    if (d <= 10 && (!best || d < best.d)) best = { kg: w.kg, d };
  }
  return best?.kg;
}

/** Measurements closest to a date (within 14 days). */
export function measuresNear(s: AppState, date: string): MeasureEntry | undefined {
  let best: { m: MeasureEntry; d: number } | null = null;
  for (const m of s.measures) {
    const d = Math.abs(dayDiff(m.date, date));
    if (d <= 14 && (!best || d < best.d)) best = { m, d };
  }
  return best?.m;
}

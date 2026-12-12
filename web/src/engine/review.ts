import { EX_BY_ID } from '../data/exercises';
import type { AppState, Proposal, WeeklyReview } from '../types';
import { addDays, isoDate, startOfWeek } from './dates';
import { alternativesFor, e1rm, effectiveSplit, sequenceFor, trainingDaysForWeek } from './program';
import { GOAL_INFO, targets } from './nutrition';
import { t } from '../i18n';

const uid = () => Math.random().toString(36).slice(2, 10);

export function avgWeight(state: AppState, from: string, to: string): number | null {
  const xs = state.weights.filter((w) => w.date >= from && w.date <= to).map((w) => w.kg);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

// 7-day moving average series for charts
export function weightTrend(state: AppState): { date: string; kg: number; avg: number }[] {
  const ws = [...state.weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  return ws.map((w) => {
    const from = addDays(w.date, -6);
    const win = ws.filter((x) => x.date >= from && x.date <= w.date);
    return { date: w.date, kg: w.kg, avg: Math.round((win.reduce((a, b) => a + b.kg, 0) / win.length) * 10) / 10 };
  });
}

export function lastWeekRange(today: string) {
  const thisStart = startOfWeek(today);
  return { start: addDays(thisStart, -7), end: addDays(thisStart, -1), thisStart };
}

export function strengthTrend(state: AppState, exId: string): { date: string; e1rm: number }[] {
  const out: { date: string; e1rm: number }[] = [];
  for (const w of [...state.workouts].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (!w.finishedAt || w.skipped) continue;
    const e = w.exercises.find((x) => x.exerciseId === exId);
    if (!e) continue;
    const best = Math.max(0, ...e.sets.filter((s) => s.done).map((s) => e1rm(s.weight, s.reps)));
    if (best > 0) out.push({ date: w.date, e1rm: Math.round(best * 10) / 10 });
  }
  return out;
}

export function needsReview(state: AppState, today: string): boolean {
  if (!state.profile) return false;
  const { start, thisStart } = lastWeekRange(today);
  if (start < startOfWeek(state.programStart)) return false; // need one full week
  return !state.reviews.some((r) => r.weekStart === start) && today >= thisStart;
}

export function runWeeklyReview(state: AppState, today: string): { review: WeeklyReview; proposals: Proposal[] } {
  const p = state.profile!;
  const { start, end } = lastWeekRange(today);
  const prevStart = addDays(start, -7), prevEnd = addDays(start, -1);
  const summary: string[] = [];
  const metrics: Record<string, number | string> = {};
  const proposals: Proposal[] = [];
  const now = isoDate();
  const mk = (title: string, why: string, action: Proposal['action'], evidence?: string[]): Proposal => ({ id: uid(), createdAt: now, title, why, action, status: 'pending', source: 'weekly', evidence });

  // --- consistency
  const days = trainingDaysForWeek(state, start);
  const planned = days.length;
  const doneW = state.workouts.filter((w) => w.date >= start && w.date <= end && w.finishedAt && !w.skipped);
  metrics.sessions = `${doneW.length}/${planned}`;
  const consistency = planned ? doneW.length / planned : 1;
  summary.push(consistency >= 1 ? t('Workouts: {d}/{p} — perfect consistency. 💪', { d: doneW.length, p: planned }) : t('Workouts: {d}/{p} completed.', { d: doneW.length, p: planned }));

  // --- weight trend
  const a1 = avgWeight(state, start, end), a0 = avgWeight(state, prevStart, prevEnd);
  const [lo, hi] = targets(p).weeklyRate;
  if (a1 !== null && a0 !== null) {
    const delta = a1 - a0;
    const pct = (delta / a0) * 100;
    metrics.weightChange = Math.round(delta * 100) / 100;
    metrics.weightPct = Math.round(pct * 100) / 100;
    summary.push(t('Weight trend: {d} kg ({p}%/week). Goal: {g}.', { d: (delta >= 0 ? '+' : '') + delta.toFixed(2), p: (pct >= 0 ? '+' : '') + pct.toFixed(2), g: t(GOAL_INFO[p.goal].rate) }));
    const checks = state.checks.filter((c) => c.date >= start && c.date <= end && c.nutrition);
    const adherence = checks.length ? checks.reduce((s, c) => s + (c.nutrition === 'yes' ? 1 : c.nutrition === 'partly' ? 0.5 : 0), 0) / checks.length : null;
    if (adherence !== null) metrics.nutrition = `${Math.round(adherence * 100)}%`;
    const adherent = adherence === null || adherence >= 0.7;
    if (pct < lo - 0.1) {
      if (adherent) {
        const d = p.goal === 'fatLoss' ? -0 : 150;
        if (p.goal !== 'fatLoss') proposals.push(mk(t('Add {d} kcal per day', { d }), t('Your weight moved {p}%/week, below the {lo}% target. A small bump (≈ {d} kcal, e.g. an extra 40 g of rice + 1 tbsp peanut butter) should get you back on track.', { p: pct.toFixed(2), lo, d }), { kind: 'calories', delta: d }, ['gainRate', 'bmr']));
        else proposals.push(mk(t('Ease the deficit by 100 kcal'), t('You are losing {p}%/week — faster than the 1% ceiling that best protects muscle and strength.', { p: Math.abs(pct).toFixed(2) }), { kind: 'calories', delta: 100 }, ['lossRate']));
      } else summary.push(t('Nutrition check-ins were under 70% — hit your current targets more consistently before changing calories.'));
    } else if (pct > hi + 0.1) {
      if (adherent) {
        if (p.goal === 'fatLoss') proposals.push(mk(t('Reduce 150 kcal per day'), t('Weight changed {p}%/week, slower than the −0.5% target. Trimming ~150 kcal (mostly from carbs and fats) should restart progress.', { p: pct.toFixed(2) }), { kind: 'calories', delta: -150 }, ['lossRate']));
        else proposals.push(mk(t('Reduce 100 kcal per day'), t('You gained {p}%/week — above the {hi}% ceiling, so more of the gain is likely fat.', { p: pct.toFixed(2), hi }), { kind: 'calories', delta: -100 }, ['gainRate']));
      }
    } else summary.push(t('Weight is moving at the right pace — no calorie change needed.'));
  } else {
    summary.push(t('Log your weight 3–7 mornings a week (after the bathroom, before eating) so the weekly review can adjust calories.'));
  }

  // --- recovery
  const rec = state.checks.filter((c) => c.date >= start && c.date <= end);
  const avg = (k: 'sleep' | 'energy' | 'soreness' | 'stress') => { const v = rec.map((c) => c[k]).filter((x): x is number => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const sleep = avg('sleep'), energy = avg('energy'), sore = avg('soreness');
  if (sleep !== null) metrics.sleep = Math.round(sleep * 10) / 10;
  if (energy !== null) metrics.energy = Math.round(energy * 10) / 10;
  if (sore !== null) metrics.soreness = Math.round(sore * 10) / 10;

  // --- strength
  const mains = new Set<string>();
  for (const w of doneW) for (const e of w.exercises) if (EX_BY_ID[e.exerciseId]?.compound) mains.add(e.exerciseId);
  let improving = 0, stalled: string[] = [];
  for (const id of mains) {
    const t = strengthTrend(state, id);
    if (t.length < 2) continue;
    const recent = t.slice(-3);
    const best = Math.max(...t.slice(0, -1).map((x) => x.e1rm));
    if (recent[recent.length - 1].e1rm > best) improving++;
    else if (t.length >= 3 && recent.every((x) => x.e1rm <= best)) stalled.push(id);
  }
  metrics.liftsImproving = improving;
  if (improving) summary.push(t('{n} main lift(s) hit a new estimated max.', { n: improving }));

  const poorRecovery = (sleep !== null && sleep < 2.6) || (energy !== null && energy < 2.6) || (sore !== null && sore > 3.9);
  if (poorRecovery && stalled.length) {
    proposals.push(mk(t('Take a deload week now'), t('Recovery scores are low (sleep {s}/5, energy {e}/5, soreness {so}/5) and {n} lift(s) stalled. A lighter week (half the sets) lets fatigue clear.', { s: sleep?.toFixed(1) ?? '–', e: energy?.toFixed(1) ?? '–', so: sore?.toFixed(1) ?? '–', n: stalled.length }), { kind: 'deloadNow' }, ['deload']));
  } else if (poorRecovery) {
    proposals.push(mk(t('Reduce sets by ~20% for a week or two'), t('Recovery check-ins are low. Slightly less volume should help you recover while keeping progress.'), { kind: 'volume', factor: 0.8 }, ['volume']));
  } else if (stalled.length) {
    for (const id of stalled.slice(0, 2)) {
      const ex = EX_BY_ID[id];
      const slotEntry = Object.entries(state.swaps).find(([, v]) => v === id);
      const alt = alternativesFor(id, p)[0];
      if (alt) proposals.push(mk(t('Swap {a} → {b}', { a: ex.name, b: alt.name }), t('{a} has not improved for 3 sessions. A similar variation gives a fresh stimulus while you keep training the same muscles.', { a: ex.name }), { kind: 'swap', slot: slotEntry?.[0] ?? '', from: id, to: alt.id }, ['progressive']));
    }
  } else if (consistency >= 1 && improving >= 2 && (sore === null || sore < 3) && (p.volumeAdjust ?? 1) < 1.2 && p.experience !== 'beginner') {
    proposals.push(mk(t('Add one set to accessories'), t('Everything is progressing and recovery is good. A little more weekly volume tends to mean a little more growth.'), { kind: 'volume', factor: 1.1 }, ['volume']));
  }

  if (consistency < 0.6 && planned >= 4) {
    const fewer = days.slice(0, 3);
    proposals.push(mk(t('Try 3 training days'), t('You completed {d} of {p} sessions. A 3-day plan you can hit every week beats a 4-day plan you miss — consistency is the biggest driver of results.', { d: doneW.length, p: planned }), { kind: 'days', days: fewer }, ['consistency']));
  }

  if (!proposals.length) summary.push(t('No changes needed — keep following the plan.'));
  const review: WeeklyReview = { id: uid(), weekStart: start, createdAt: now, summary, metrics, proposalIds: proposals.map((x) => x.id) };
  void sequenceFor; void effectiveSplit;
  return { review, proposals };
}

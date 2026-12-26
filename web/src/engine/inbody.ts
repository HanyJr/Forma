// InBody (body-composition scan) support: read the printed sheet, compare scans, and turn the
// result into plan changes — calories from lean mass, muscle-vs-fat trend, left/right balance.
import type { AppState, InBodyScan } from '../types';
import { t } from '../i18n';

/** Labels on the InBody result sheet (English and the Arabic sheet) → field */
const LABELS: [keyof InBodyScan, RegExp][] = [
  ['smm', /skeletal\s*muscle\s*mass|كتلة\s*العضلات\s*الهيكلية|smm\b/i],
  ['fatKg', /body\s*fat\s*mass|كتلة\s*الدهون/i],
  ['fatPct', /percent\s*body\s*fat|pbf\b|body\s*fat\s*%|نسبة\s*الدهون/i],
  ['bmr', /basal\s*metabolic\s*rate|bmr\b|معدل\s*الأيض/i],
  ['visceral', /visceral\s*fat\s*level|visceral|الدهون\s*الحشوية/i],
  ['weight', /^\s*weight\b|الوزن/i],
];
/** Plausible ranges, so a stray number (date, height, % of normal) is not taken */
const RANGE: Partial<Record<keyof InBodyScan, [number, number]>> = {
  weight: [30, 250], smm: [10, 80], fatKg: [1, 150], fatPct: [2, 70], bmr: [800, 4000], visceral: [1, 30],
};

const nums = (s: string) => (s.replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** Pull the main numbers out of text recognised from a photo of the sheet. Anything missed is left for the user to type. */
export function parseInBody(lines: string[]): Partial<InBodyScan> {
  const out: Partial<InBodyScan> = {};
  for (let i = 0; i < lines.length; i++) {
    for (const [key, re] of LABELS) {
      if (out[key] !== undefined || !re.test(lines[i])) continue;
      if (key === 'weight' && /fat|muscle|lean|control|target|ideal/i.test(lines[i])) continue;
      const [lo, hi] = RANGE[key]!;
      // the value is on the same line after the label, or on the next line
      const after = lines[i].replace(re, ' ');
      const cand = [...nums(after), ...nums(lines[i + 1] ?? '')].find((n) => n >= lo && n <= hi);
      if (cand !== undefined) (out as Record<string, number>)[key] = cand;
    }
  }
  if (out.fatPct === undefined && out.fatKg && out.weight) out.fatPct = Math.round((out.fatKg / out.weight) * 1000) / 10;
  return out;
}

export interface InBodyAnalysis {
  lines: string[];
  imbalance?: { limb: 'arms' | 'legs'; weak: 'left' | 'right'; pct: number };
  kcalDelta?: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** What the latest scan means, compared with the one before. */
export function analyzeInBody(s: Pick<AppState, 'inbody' | 'profile'>): InBodyAnalysis {
  const scans = [...(s.inbody ?? [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = scans[scans.length - 1];
  const out: InBodyAnalysis = { lines: [] };
  if (!last) return out;
  // left / right balance (lean mass per limb)
  const pairs: ['arms' | 'legs', number | undefined, number | undefined][] = [['arms', last.leftArm, last.rightArm], ['legs', last.leftLeg, last.rightLeg]];
  for (const [limb, l, r] of pairs) {
    if (!l || !r) continue;
    const pct = Math.round((Math.abs(l - r) / Math.max(l, r)) * 100);
    if (pct >= 6 && (!out.imbalance || pct > out.imbalance.pct)) out.imbalance = { limb, weak: l < r ? 'left' : 'right', pct };
  }
  if (out.imbalance) {
    out.lines.push(t(out.imbalance.limb === 'arms'
      ? 'Your {side} arm has about {p}% less muscle than the other. One-arm exercises start with the {side} side, and you match its reps on the other side.'
      : 'Your {side} leg has about {p}% less muscle than the other. One-leg exercises start with the {side} side, and you match its reps on the other side.',
    { side: t(out.imbalance.weak === 'left' ? 'left' : 'right'), p: out.imbalance.pct }));
  }
  const prev = scans[scans.length - 2];
  if (!prev) {
    out.lines.push(t('This is your starting scan. Scan again in 8–12 weeks, same time of day and conditions, and Forma will tell you how much of your gain is muscle.'));
    return out;
  }
  const weeks = Math.max(1, (Date.parse(last.date) - Date.parse(prev.date)) / (7 * 864e5));
  const dM = last.smm !== undefined && prev.smm !== undefined ? last.smm - prev.smm : undefined;
  const dF = last.fatKg !== undefined && prev.fatKg !== undefined ? last.fatKg - prev.fatKg : undefined;
  if (dM !== undefined) out.lines.push(t('Muscle: {d} kg in {w} weeks.', { d: (dM >= 0 ? '+' : '') + r1(dM), w: Math.round(weeks) }));
  if (dF !== undefined) out.lines.push(t('Body fat: {d} kg in {w} weeks.', { d: (dF >= 0 ? '+' : '') + r1(dF), w: Math.round(weeks) }));
  const gaining = s.profile?.goal === 'weightGain' || s.profile?.goal === 'muscle';
  if (gaining && dM !== undefined && dF !== undefined) {
    if (dM < 0.2 && dF < 0.3) { out.kcalDelta = 150; out.lines.push(t('Hardly anything was gained — eat about 150 kcal more per day.')); }
    else if (dF > Math.max(1, dM * 2)) { out.kcalDelta = -150; out.lines.push(t('Most of the gain was fat — about 150 kcal less per day keeps the muscle coming with less fat.')); }
    else out.lines.push(t('Good balance — mostly muscle. Keep eating the same.'));
  }
  return out;
}

/** Resting burn from lean mass (Katch-McArdle) when a recent scan gives body fat. */
export function leanBmr(weightKg: number, fatPct: number): number {
  return Math.round(370 + 21.6 * weightKg * (1 - fatPct / 100));
}

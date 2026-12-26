import { FOOD_BY_ID, FOODS, macrosOf, type Food } from '../data/foods';
import type { Activity, Goal, Profile } from '../types';
import { t , isAr } from '../i18n';
import { leanBmr } from './inbody';

// ---------------------------------------------------------------------------
// Targets (deterministic)
// ---------------------------------------------------------------------------
export const ACTIVITY: Record<Activity, { f: number; label: string; hint: string }> = {
  sedentary: { f: 1.2, label: 'Sedentary', hint: 'Desk job, little walking (training counted separately is NOT included)' },
  light: { f: 1.375, label: 'Lightly active', hint: 'Desk job + 2–3 workouts a week' },
  moderate: { f: 1.55, label: 'Moderately active', hint: 'Desk job + 3–5 workouts a week, some walking' },
  active: { f: 1.725, label: 'Very active', hint: 'On your feet all day or 6+ hard sessions a week' },
};

export const GOAL_INFO: Record<Goal, { label: string; kcalPct: number; protein: number; rate: string; desc: string }> = {
  muscle: { label: 'Build muscle (lean bulk)', kcalPct: 0.1, protein: 1.8, rate: '+0.25–0.5% body weight / week', desc: 'Small surplus so most of the gain is muscle.' },
  weightGain: { label: 'Gain weight', kcalPct: 0.18, protein: 1.8, rate: '+0.5–0.75% body weight / week', desc: 'Bigger surplus for faster scale gain.' },
  fatLoss: { label: 'Lose fat', kcalPct: -0.2, protein: 2.2, rate: '−0.5–1% body weight / week', desc: 'Moderate deficit with high protein to keep muscle.' },
  recomp: { label: 'Body recomposition', kcalPct: -0.05, protein: 2.0, rate: 'Weight roughly stable', desc: 'Near maintenance, high protein, train hard.' },
  strength: { label: 'Get stronger', kcalPct: 0.05, protein: 1.8, rate: 'Stable to +0.25% / week', desc: 'Slight surplus to fuel heavy training.' },
  general: { label: 'General fitness', kcalPct: 0, protein: 1.6, rate: 'Weight stable', desc: 'Maintenance calories, balanced diet.' },
};

export interface Targets { bmr: number; tdee: number; kcal: number; p: number; c: number; f: number; fiber: number; waterL: number; lines: string[]; weeklyRate: [number, number] }

export function targets(p: Profile): Targets {
  const lean = p.bodyFatPct !== undefined && p.bodyFatPct > 2 && p.bodyFatPct < 70;
  const bmr = lean ? leanBmr(p.weightKg, p.bodyFatPct!) : 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY[p.activity].f;
  const g = GOAL_INFO[p.goal];
  const kcal = Math.round((tdee * (1 + g.kcalPct) + (p.calorieAdjust || 0)) / 10) * 10;
  // protein on reference weight (avoid inflated targets at high BMI)
  const bmi = p.weightKg / Math.pow(p.heightCm / 100, 2);
  const refW = bmi > 30 ? 25 * Math.pow(p.heightCm / 100, 2) : p.weightKg;
  const prot = Math.round(g.protein * refW);
  const fat = Math.round(Math.max(0.6 * p.weightKg, (kcal * (p.goal === 'fatLoss' ? 0.25 : 0.27)) / 9));
  const carb = Math.max(50, Math.round((kcal - prot * 4 - fat * 9) / 4));
  const rates: Record<Goal, [number, number]> = { muscle: [0.25, 0.5], weightGain: [0.5, 0.75], fatLoss: [-1, -0.5], recomp: [-0.25, 0.1], strength: [0, 0.25], general: [-0.15, 0.15] };
  return {
    bmr: Math.round(bmr), tdee: Math.round(tdee), kcal, p: prot, c: carb, f: fat,
    fiber: Math.round((14 * kcal) / 1000), waterL: Math.round(p.weightKg * 0.035 * 10) / 10,
    weeklyRate: rates[p.goal],
    lines: [
      lean ? t('Resting burn from your InBody lean mass (Katch-McArdle): {v} kcal', { v: Math.round(bmr) }) : t('Resting burn (Mifflin-St Jeor): {v} kcal', { v: Math.round(bmr) }),
      t('× {f} for activity ({a}) = {v} kcal maintenance', { f: ACTIVITY[p.activity].f, a: t(ACTIVITY[p.activity].label), v: Math.round(tdee) }),
      t('{pct}% for your goal ({g}){adj} = {v} kcal', { pct: (g.kcalPct >= 0 ? '+' : '') + Math.round(g.kcalPct * 100), g: t(g.label), adj: p.calorieAdjust ? t(' {d} kcal from weekly reviews', { d: (p.calorieAdjust > 0 ? '+' : '') + p.calorieAdjust }) : '', v: kcal }),
      t('Protein {g} g/kg × {w} kg = {p} g', { g: g.protein, w: Math.round(refW), p: prot }),
      t('Protein is a minimum: going over is fine and common when you eat this many calories.'),
      t('Fat ~{pct}% of calories = {f} g · Carbs fill the rest = {c} g', { pct: p.goal === 'fatLoss' ? 25 : 27, f: fat, c: carb }),
    ],
  };
}

// ---------------------------------------------------------------------------
// Meal templates (Egypt-friendly, lactose-aware)
// ---------------------------------------------------------------------------
interface TItem { food: string; g: number; fixed?: boolean }
interface Template { id: string; name: string; items: TItem[] }
type MealKind = 'breakfast' | 'lunch' | 'dinner' | 'snack';

const T: Record<MealKind, Template[]> = {
  breakfast: [
    { id: 'b1', name: 'Eggs, ful & baladi', items: [{ food: 'egg', g: 150 }, { food: 'ful', g: 150 }, { food: 'baladi', g: 90 }, { food: 'salad', g: 150, fixed: true }, { food: 'oliveoil', g: 7 }] },
    { id: 'b2', name: 'Oats protein bowl', items: [{ food: 'oats', g: 70 }, { food: 'milk-lf', g: 250 }, { food: 'gyogurt-lf', g: 150 }, { food: 'banana', g: 118 }, { food: 'pb', g: 16 }] },
    { id: 'b3', name: 'Omelette, cheese & bread', items: [{ food: 'egg', g: 150 }, { food: 'eggwhite', g: 99 }, { food: 'roumi', g: 20 }, { food: 'baladi', g: 90 }, { food: 'salad', g: 150, fixed: true }] },
  ],
  lunch: [
    { id: 'l1', name: 'Chicken, rice & salad', items: [{ food: 'chicken', g: 180 }, { food: 'rice', g: 250 }, { food: 'salad', g: 200, fixed: true }, { food: 'oliveoil', g: 10 }] },
    { id: 'l2', name: 'Beef pasta & vegetables', items: [{ food: 'beef', g: 150 }, { food: 'pasta', g: 220 }, { food: 'mixedveg', g: 150, fixed: true }] },
    { id: 'l3', name: 'Fish, potatoes & salad', items: [{ food: 'tilapia', g: 200 }, { food: 'potato', g: 300 }, { food: 'salad', g: 150, fixed: true }, { food: 'oliveoil', g: 10 }] },
    { id: 'l4', name: 'Chicken, sweet potato & broccoli', items: [{ food: 'chicken', g: 180 }, { food: 'sweetpotato', g: 250 }, { food: 'broccoli', g: 150, fixed: true }, { food: 'oliveoil', g: 10 }] },
  ],
  dinner: [
    { id: 'd1', name: 'Tuna, baladi & salad', items: [{ food: 'tuna', g: 120 }, { food: 'baladi', g: 90 }, { food: 'salad', g: 200, fixed: true }, { food: 'oliveoil', g: 10 }] },
    { id: 'd2', name: 'Lentils & rice (koshari-style)', items: [{ food: 'lentils', g: 250 }, { food: 'rice', g: 150 }, { food: 'eggwhite', g: 99 }, { food: 'salad', g: 150, fixed: true }, { food: 'oliveoil', g: 7 }] },
    { id: 'd3', name: 'Salmon, quinoa & broccoli', items: [{ food: 'salmon', g: 150 }, { food: 'quinoa', g: 200 }, { food: 'broccoli', g: 150, fixed: true }] },
    { id: 'd4', name: 'Ful, eggs & tahini', items: [{ food: 'ful', g: 200 }, { food: 'egg', g: 100 }, { food: 'baladi', g: 90 }, { food: 'tahini', g: 15 }, { food: 'salad', g: 150, fixed: true }] },
    { id: 'd5', name: 'Shrimp, rice & vegetables', items: [{ food: 'shrimp', g: 200 }, { food: 'rice', g: 200 }, { food: 'mixedveg', g: 150, fixed: true }, { food: 'oliveoil', g: 10 }] },
  ],
  snack: [
    { id: 's1', name: 'Yogurt, honey & almonds', items: [{ food: 'gyogurt-lf', g: 200 }, { food: 'honey', g: 15 }, { food: 'almonds', g: 20 }] },
    { id: 's2', name: 'Apple & peanut butter', items: [{ food: 'apple', g: 180 }, { food: 'pb', g: 16 }] },
    { id: 's3', name: 'Dates & almonds', items: [{ food: 'dates', g: 40 }, { food: 'almonds', g: 20 }] },
    { id: 's4', name: 'Hummus & baladi', items: [{ food: 'hummus', g: 60 }, { food: 'baladi', g: 45 }, { food: 'salad', g: 100, fixed: true }] },
  ],
};

export const MEAL_LABEL: Record<MealKind, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

export function mealKinds(n: number): MealKind[] {
  if (n <= 3) return ['breakfast', 'lunch', 'dinner'];
  if (n === 4) return ['breakfast', 'lunch', 'snack', 'dinner'];
  return ['breakfast', 'snack', 'lunch', 'snack', 'dinner'];
}

// ---------------------------------------------------------------------------
// Substitution
// ---------------------------------------------------------------------------
export function foodAllowed(f: Food, p: Profile) {
  if (p.excludedFoods.includes(f.id)) return false;
  if (p.lactoseFree && f.lactose === 'high') return false;
  return true;
}

function profileVec(f: Food) { const k = Math.max(1, f.kcal); return [f.p * 4 / k, f.c * 4 / k, f.f * 9 / k]; }

// Replacements that make sense in the same dish (e.g. eggs at breakfast → cheese or ful, not salmon)
const NATURAL_SWAPS: Record<string, string[]> = {
  egg: ['feta', 'roumi', 'gyogurt-lf', 'ful', 'eggwhite'],
  eggwhite: ['egg', 'gyogurt-lf', 'feta'],
  tuna: ['chicken', 'tilapia', 'shrimp'], chicken: ['tilapia', 'beef', 'shrimp', 'tuna'], beef: ['chicken', 'tilapia'],
  tilapia: ['chicken', 'shrimp', 'salmon'], salmon: ['tilapia', 'chicken'], shrimp: ['tilapia', 'chicken'],
  ful: ['chickpeas', 'lentils', 'egg'], lentils: ['chickpeas', 'ful'], chickpeas: ['ful', 'lentils'],
  baladi: ['oats', 'rice'], rice: ['brownrice', 'pasta', 'potato'], pasta: ['rice', 'potato'],
  'gyogurt-lf': ['gyogurt', 'milk-lf'], feta: ['roumi', 'hummus'], hummus: ['tahini', 'feta'],
};

export function bestSubstitute(foodId: string, p: Profile, avoid: Set<string> = new Set()): string | null {
  const f = FOOD_BY_ID[foodId];
  if (!f) return null;
  const pref = p.foodSwaps?.[foodId];
  if (pref && FOOD_BY_ID[pref] && foodAllowed(FOOD_BY_ID[pref], p) && !avoid.has(pref)) return pref;
  for (const c of NATURAL_SWAPS[foodId] ?? []) if (FOOD_BY_ID[c] && foodAllowed(FOOD_BY_ID[c], p) && !avoid.has(c)) return c;
  const v = profileVec(f);
  const roles = f.role === 'dairy' ? ['dairy', 'protein'] : f.role === 'sweet' ? ['sweet', 'fruit'] : [f.role];
  let best: string | null = null, bd = Infinity;
  for (const c of FOODS) {
    if (c.id === f.id || !roles.includes(c.role) || !foodAllowed(c, p) || avoid.has(c.id) || c.aisle === 'Supplements') continue;
    const w = profileVec(c);
    const d = Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]);
    if (d < bd) { bd = d; best = c.id; }
  }
  return best;
}

// Equivalent portions for the "alternatives" list
export function alternatives(foodId: string, grams: number, p: Profile, n = 4): { id: string; grams: number; kcalDiff: number }[] {
  const f = FOOD_BY_ID[foodId];
  const key: 'p' | 'c' | 'f' | 'g' = f.role === 'protein' || f.role === 'dairy' ? 'p' : f.role === 'carb' || f.role === 'fruit' || f.role === 'sweet' ? 'c' : f.role === 'fat' ? 'f' : 'g';
  const roles = f.role === 'dairy' ? ['dairy', 'protein'] : f.role === 'sweet' ? ['sweet', 'fruit'] : f.role === 'fruit' ? ['fruit', 'carb'] : [f.role];
  const amount = key === 'g' ? grams : (f[key] * grams) / 100;
  const base = macrosOf(foodId, grams).kcal;
  return FOODS.filter((c) => c.id !== foodId && roles.includes(c.role) && foodAllowed(c, p) && c.aisle !== 'Supplements')
    .map((c) => {
      let g = key === 'g' ? grams : c[key] > 0.5 ? (amount * 100) / c[key] : 0;
      if (c.max) g = Math.min(g, c.max * 1.5);
      g = Math.round(g / 5) * 5;
      return { id: c.id, grams: g, kcalDiff: Math.round(macrosOf(c.id, g).kcal - base) };
    })
    .filter((x) => x.grams > 0)
    .sort((a, b) => Math.abs(a.kcalDiff) - Math.abs(b.kcalDiff))
    .slice(0, n);
}

// ---------------------------------------------------------------------------
// Portion solver: scale grams so the day's totals hit the targets
// ---------------------------------------------------------------------------
export interface PlanItem { food: string; g: number; fixed?: boolean; swappedFrom?: string }
export interface PlanMeal { kind: MealKind | 'shake'; title: string; items: PlanItem[] }
export interface DayPlan { label: string; training: boolean; meals: PlanMeal[]; totals: { kcal: number; p: number; c: number; f: number; fiber: number } }

function totalsOf(meals: PlanMeal[]) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fiber: 0 };
  for (const m of meals) for (const it of m.items) { const x = macrosOf(it.food, it.g); t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.f += x.f; t.fiber += x.fiber; }
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f), fiber: Math.round(t.fiber) };
}

function solve(meals: PlanMeal[], tg: Targets) {
  // Proportional scaling: protein foods steer protein, carb foods steer carbs, fat foods steer fat.
  // Each group is scaled by one factor (keeps meals looking like real meals), clamped per food.
  type V = { it: PlanItem; f: Food; g: number; lo: number; hi: number; drv: 'p' | 'c' | 'f' };
  const vars: V[] = [];
  const fixed = { p: 0, c: 0, f: 0 };
  for (const m of meals) for (const it of m.items) {
    const f = FOOD_BY_ID[it.food];
    if (it.fixed || m.kind === 'shake') { const x = macrosOf(it.food, it.g); fixed.p += x.p; fixed.c += x.c; fixed.f += x.f; continue; }
    const drv = f.role === 'protein' || f.role === 'dairy' ? 'p' : f.role === 'fat' ? 'f' : 'c';
    vars.push({ it, f, g: it.g, lo: f.min ?? 0, hi: f.max ?? 500, drv });
  }
  const total = (k: 'p' | 'c' | 'f') => fixed[k] + vars.reduce((a, v) => a + (v.f[k] * v.g) / 100, 0);
  const target = { p: tg.p, c: tg.c, f: tg.f };
  for (let iter = 0; iter < 60; iter++) {
    for (const k of ['p', 'c', 'f'] as const) {
      const group = vars.filter((v) => v.drv === k);
      const D = group.reduce((a, v) => a + (v.f[k] * v.g) / 100, 0);
      if (D <= 0) continue;
      const rest = total(k) - D;
      const factor = Math.max(0.2, Math.min(4, (target[k] - rest) / D));
      for (const v of group) v.g = Math.min(v.hi, Math.max(v.lo, v.g * factor));
    }
  }
  // close any remaining calorie gap with carbs (protein overshoot from fixed items is fine)
  const kcalNow = () => vars.reduce((a, v) => a + (v.f.kcal * v.g) / 100, 0) + meals.flatMap((m) => m.items).filter((i) => i.fixed || meals.find((m) => m.items.includes(i))?.kind === 'shake').reduce((a, i) => a + macrosOf(i.food, i.g).kcal, 0);
  const carbs = vars.filter((v) => v.drv === 'c');
  for (let i = 0; i < 20; i++) {
    const gap = tg.kcal - kcalNow();
    const ck = carbs.reduce((a, v) => a + (v.f.kcal * v.g) / 100, 0);
    if (Math.abs(gap) < 20 || ck <= 0) break;
    const factor = Math.max(0.5, Math.min(1.6, (ck + gap) / ck));
    for (const v of carbs) v.g = Math.min(v.hi, Math.max(v.lo, v.g * factor));
  }
  for (const v of vars) v.it.g = roundPortion(v.f, v.g);
}

function roundPortion(f: Food, g: number): number {
  if (f.piece && (f.id === 'egg' || f.id === 'eggwhite' || f.id === 'banana' || f.id === 'apple' || f.id === 'orange' || f.id === 'dates' || f.id === 'tuna')) {
    const unit = f.id === 'banana' || f.id === 'apple' || f.id === 'orange' || f.id === 'tuna' ? f.piece.g / 2 : f.piece.g;
    return Math.max(f.min ? 0 : 0, Math.round(g / unit) * unit);
  }
  if (f.piece && f.id === 'baladi') return Math.round(g / (f.piece.g / 2)) * (f.piece.g / 2);
  if (f.role === 'fat' && f.kcal > 500) return Math.round(g / 2.5) * 2.5;
  if (f.id === 'honey') return Math.round(g / 5) * 5;
  return Math.round(g / 5) * 5;
}

export function shakeMeal(p: Profile): PlanMeal | null {
  if (!p.shake?.enabled) return null;
  const items: PlanItem[] = p.shake.items.map((i) => ({ food: i.foodId, g: i.grams, fixed: true }));
  return { kind: 'shake', title: p.shake.name || 'Post-workout shake', items };
}

function instantiate(t: Template, p: Profile): PlanItem[] {
  const used = new Set<string>();
  return t.items.map((i) => {
    let food = i.food;
    let swappedFrom: string | undefined;
    if (!foodAllowed(FOOD_BY_ID[food], p) || p.foodSwaps?.[food]) {
      const sub = bestSubstitute(food, p, used);
      if (sub) { swappedFrom = food; food = sub; }
    }
    used.add(food);
    const scale = swappedFrom ? (FOOD_BY_ID[swappedFrom].kcal / Math.max(1, FOOD_BY_ID[food].kcal)) : 1;
    return { food, g: Math.round(i.g * Math.min(3, Math.max(0.3, scale))), fixed: i.fixed, swappedFrom };
  });
}

export function buildDay(p: Profile, tg: Targets, dayIndex: number, training: boolean, label: string): DayPlan {
  const kinds = mealKinds(p.mealsPerDay);
  const counters: Record<string, number> = {};
  const meals: PlanMeal[] = kinds.map((k) => {
    const list = T[k];
    const c = (counters[k] = (counters[k] ?? -1) + 1);
    const t = list[(dayIndex + c * 2) % list.length];
    return { kind: k, title: t.name, items: instantiate(t, p) };
  });
  if (training) {
    const s = shakeMeal(p);
    if (s) {
      // the shake goes after the meal closest to an evening workout (before dinner)
      const di = meals.findIndex((m) => m.kind === 'dinner');
      meals.splice(di >= 0 ? di : meals.length, 0, s);
    }
  }
  solve(meals, tg);
  for (const m of meals) m.items = m.items.filter((i) => i.g >= 1); // the solver can scale optional extras to zero
  return { label, training, meals, totals: totalsOf(meals) };
}

export function buildWeek(p: Profile, tg: Targets, weekDates: { date: string; dow: number; label: string }[]): (DayPlan & { date: string })[] {
  return weekDates.map((d, i) => ({ ...buildDay(p, tg, i, p.trainingDays.includes(d.dow), d.label), date: d.date }));
}

export interface GroceryLine { food: string; grams: number; label: string; aisle: string }
export function groceryList(days: DayPlan[]): GroceryLine[] {
  const g: Record<string, number> = {};
  for (const d of days) for (const m of d.meals) for (const it of m.items) g[it.food] = (g[it.food] ?? 0) + it.g;
  return Object.entries(g).map(([food, grams]) => {
    const f = FOOD_BY_ID[food];
    let label: string;
    if (f.piece && ['egg', 'banana', 'apple', 'orange', 'baladi', 'tuna', 'nitrotech'].includes(food)) { const n = Math.ceil(grams / f.piece.g); label = `${n} ${isAr() ? t(f.piece.label) : f.piece.label + (n > 1 && !f.piece.label.endsWith('s') ? 's' : '')}`; }
    else if (grams >= 1000) label = `${(Math.ceil(grams / 100) / 10).toFixed(1)} kg`;
    else label = t('{n} g', { n: Math.ceil(grams / 10) * 10 });
    if (food === 'milk-lf' || food === 'milk') label = `${(Math.ceil(grams / 100) / 10).toFixed(1)} L`;
    return { food, grams, label, aisle: f.aisle };
  }).sort((a, b) => a.aisle.localeCompare(b.aisle) || b.grams - a.grams);
}

export function lactoseNotes(p: Profile, days: DayPlan[]): string[] {
  if (!p.lactoseFree) return [];
  const lows = new Set<string>();
  for (const d of days) for (const m of d.meals) for (const it of m.items) { const f = FOOD_BY_ID[it.food]; if (f.lactose === 'low') lows.add(f.name); }
  if (!lows.size) return [];
  return [t('Contains small amounts of lactose: {list}. Many lactose-intolerant people handle these fine; if you get symptoms, swap to the lactose-free yogurt or an isolate-only whey.', { list: [...lows].map((x) => t(x)).join(', ') })];
}

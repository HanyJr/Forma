import { isAr, t } from '../i18n';
// Nutrition values per 100 g (edible, as eaten), approximated from USDA FoodData Central.
// NitroTech values are from the product label (46 g scoop: 150 kcal, 30 g protein, 3 g carbs, 2.5 g fat, 3 g creatine).
export type Role = 'protein' | 'carb' | 'fat' | 'veg' | 'fruit' | 'dairy' | 'sweet';
export type Lactose = 'none' | 'trace' | 'low' | 'high';

export interface Food {
  id: string;
  name: string;
  role: Role;
  kcal: number; p: number; c: number; f: number; fiber?: number;
  lactose: Lactose;
  piece?: { g: number; label: string };   // natural unit
  min?: number; max?: number;              // sensible grams per meal
  aisle: 'Meat & fish' | 'Eggs & dairy' | 'Grains & bread' | 'Legumes' | 'Fruit & veg' | 'Pantry' | 'Supplements';
  tags?: string[];
}

export const FOODS: Food[] = [
  // protein
  { id: 'chicken', name: 'Chicken breast (cooked)', role: 'protein', kcal: 165, p: 31, c: 0, f: 3.6, lactose: 'none', min: 80, max: 280, aisle: 'Meat & fish' },
  { id: 'beef', name: 'Lean beef mince 90% (cooked)', role: 'protein', kcal: 217, p: 26.1, c: 0, f: 11.8, lactose: 'none', min: 100, max: 250, aisle: 'Meat & fish' },
  { id: 'tilapia', name: 'Tilapia / white fish (cooked)', role: 'protein', kcal: 128, p: 26.2, c: 0, f: 2.7, lactose: 'none', min: 100, max: 300, aisle: 'Meat & fish' },
  { id: 'salmon', name: 'Salmon (cooked)', role: 'protein', kcal: 206, p: 22.1, c: 0, f: 12.4, lactose: 'none', min: 100, max: 220, aisle: 'Meat & fish' },
  { id: 'tuna', name: 'Tuna in water (drained)', role: 'protein', kcal: 116, p: 25.5, c: 0, f: 0.8, lactose: 'none', piece: { g: 120, label: 'can' }, min: 60, max: 240, aisle: 'Meat & fish' },
  { id: 'shrimp', name: 'Shrimp (cooked)', role: 'protein', kcal: 99, p: 24, c: 0.2, f: 0.3, lactose: 'none', min: 100, max: 280, aisle: 'Meat & fish' },
  { id: 'egg', name: 'Whole eggs', role: 'protein', kcal: 143, p: 12.6, c: 0.7, f: 9.5, lactose: 'none', piece: { g: 50, label: 'egg' }, min: 50, max: 200, aisle: 'Eggs & dairy' },
  { id: 'eggwhite', name: 'Egg whites', role: 'protein', kcal: 52, p: 10.9, c: 0.7, f: 0.2, lactose: 'none', piece: { g: 33, label: 'white' }, min: 0, max: 200, aisle: 'Eggs & dairy' },
  { id: 'lentils', name: 'Lentils (cooked)', role: 'protein', kcal: 116, p: 9, c: 20.1, f: 0.4, fiber: 7.9, lactose: 'none', min: 100, max: 300, aisle: 'Legumes' },
  { id: 'ful', name: 'Ful medames (cooked fava beans)', role: 'protein', kcal: 110, p: 7.6, c: 19.7, f: 0.4, fiber: 5.4, lactose: 'none', min: 100, max: 300, aisle: 'Legumes' },
  { id: 'chickpeas', name: 'Chickpeas (cooked)', role: 'protein', kcal: 164, p: 8.9, c: 27.4, f: 2.6, fiber: 7.6, lactose: 'none', min: 80, max: 250, aisle: 'Legumes' },
  { id: 'gyogurt-lf', name: 'Greek yogurt, lactose-free (0–2%)', role: 'dairy', kcal: 62, p: 10, c: 3.8, f: 0.8, lactose: 'none', min: 100, max: 300, aisle: 'Eggs & dairy' },
  { id: 'gyogurt', name: 'Greek yogurt, plain (regular)', role: 'dairy', kcal: 59, p: 10.2, c: 3.6, f: 0.4, lactose: 'low', min: 100, max: 300, aisle: 'Eggs & dairy' },
  { id: 'milk-lf', name: 'Lactose-free milk (1.5%)', role: 'dairy', kcal: 47, p: 3.3, c: 4.9, f: 1.5, lactose: 'none', min: 100, max: 400, aisle: 'Eggs & dairy' },
  { id: 'milk', name: 'Milk (regular, 1.5%)', role: 'dairy', kcal: 47, p: 3.4, c: 4.9, f: 1.5, lactose: 'high', min: 100, max: 400, aisle: 'Eggs & dairy' },
  { id: 'roumi', name: 'Aged hard cheese (Roumi / cheddar)', role: 'fat', kcal: 403, p: 24.9, c: 1.3, f: 33.1, lactose: 'trace', min: 15, max: 50, aisle: 'Eggs & dairy' },
  { id: 'feta', name: 'White cheese / feta', role: 'fat', kcal: 264, p: 14.2, c: 3.9, f: 21.3, lactose: 'low', min: 20, max: 80, aisle: 'Eggs & dairy' },
  { id: 'cottage', name: 'Cottage cheese', role: 'dairy', kcal: 98, p: 11.1, c: 3.4, f: 4.3, lactose: 'high', min: 100, max: 250, aisle: 'Eggs & dairy' },
  { id: 'nitrotech', name: 'MuscleTech NitroTech (scoop)', role: 'protein', kcal: 326, p: 65.2, c: 6.5, f: 5.4, lactose: 'low', piece: { g: 46, label: 'scoop' }, min: 46, max: 92, aisle: 'Supplements', tags: ['contains whey concentrate'] },
  // carbs
  { id: 'rice', name: 'White rice (cooked)', role: 'carb', kcal: 130, p: 2.7, c: 28.2, f: 0.3, lactose: 'none', min: 80, max: 450, aisle: 'Grains & bread' },
  { id: 'brownrice', name: 'Brown rice (cooked)', role: 'carb', kcal: 123, p: 2.7, c: 25.6, f: 1, fiber: 1.6, lactose: 'none', min: 80, max: 450, aisle: 'Grains & bread' },
  { id: 'pasta', name: 'Pasta (cooked)', role: 'carb', kcal: 158, p: 5.8, c: 30.9, f: 0.9, fiber: 1.8, lactose: 'none', min: 80, max: 400, aisle: 'Grains & bread' },
  { id: 'oats', name: 'Oats (dry)', role: 'carb', kcal: 389, p: 16.9, c: 66.3, f: 6.9, fiber: 10.6, lactose: 'none', min: 30, max: 130, aisle: 'Grains & bread' },
  { id: 'baladi', name: 'Baladi / whole-wheat pita bread', role: 'carb', kcal: 262, p: 9.8, c: 55, f: 2.6, fiber: 7.4, lactose: 'none', piece: { g: 90, label: 'loaf' }, min: 45, max: 270, aisle: 'Grains & bread' },
  { id: 'potato', name: 'Potatoes (boiled)', role: 'carb', kcal: 87, p: 1.9, c: 20.1, f: 0.1, fiber: 1.8, lactose: 'none', min: 100, max: 500, aisle: 'Fruit & veg' },
  { id: 'sweetpotato', name: 'Sweet potato (baked)', role: 'carb', kcal: 90, p: 2, c: 20.7, f: 0.2, fiber: 3.3, lactose: 'none', min: 100, max: 450, aisle: 'Fruit & veg' },
  { id: 'quinoa', name: 'Quinoa (cooked)', role: 'carb', kcal: 120, p: 4.4, c: 21.3, f: 1.9, fiber: 2.8, lactose: 'none', min: 80, max: 400, aisle: 'Grains & bread' },
  // fruit & sweet
  { id: 'banana', name: 'Banana', role: 'fruit', kcal: 89, p: 1.1, c: 22.8, f: 0.3, fiber: 2.6, lactose: 'none', piece: { g: 118, label: 'medium banana' }, min: 60, max: 240, aisle: 'Fruit & veg' },
  { id: 'dates', name: 'Dates', role: 'fruit', kcal: 282, p: 2.5, c: 75, f: 0.4, fiber: 8, lactose: 'none', piece: { g: 8, label: 'date' }, min: 16, max: 80, aisle: 'Fruit & veg' },
  { id: 'apple', name: 'Apple', role: 'fruit', kcal: 52, p: 0.3, c: 13.8, f: 0.2, fiber: 2.4, lactose: 'none', piece: { g: 180, label: 'apple' }, min: 100, max: 360, aisle: 'Fruit & veg' },
  { id: 'orange', name: 'Orange', role: 'fruit', kcal: 47, p: 0.9, c: 11.8, f: 0.1, fiber: 2.4, lactose: 'none', piece: { g: 140, label: 'orange' }, min: 100, max: 280, aisle: 'Fruit & veg' },
  { id: 'honey', name: 'Honey', role: 'sweet', kcal: 304, p: 0.3, c: 82.4, f: 0, lactose: 'none', piece: { g: 21, label: 'tbsp' }, min: 0, max: 30, aisle: 'Pantry' },
  // fats
  { id: 'oliveoil', name: 'Olive oil', role: 'fat', kcal: 884, p: 0, c: 0, f: 100, lactose: 'none', piece: { g: 13.5, label: 'tbsp' }, min: 0, max: 25, aisle: 'Pantry' },
  { id: 'pb', name: 'Peanut butter', role: 'fat', kcal: 588, p: 25, c: 20, f: 50, fiber: 6, lactose: 'none', piece: { g: 16, label: 'tbsp' }, min: 10, max: 40, aisle: 'Pantry' },
  { id: 'tahini', name: 'Tahini', role: 'fat', kcal: 595, p: 17, c: 21, f: 54, fiber: 9.3, lactose: 'none', piece: { g: 15, label: 'tbsp' }, min: 10, max: 35, aisle: 'Pantry' },
  { id: 'almonds', name: 'Almonds', role: 'fat', kcal: 579, p: 21, c: 22, f: 50, fiber: 12.5, lactose: 'none', min: 10, max: 45, aisle: 'Pantry' },
  { id: 'avocado', name: 'Avocado', role: 'fat', kcal: 160, p: 2, c: 8.5, f: 14.7, fiber: 6.7, lactose: 'none', min: 40, max: 150, aisle: 'Fruit & veg' },
  { id: 'hummus', name: 'Hummus', role: 'fat', kcal: 166, p: 7.9, c: 14.3, f: 9.6, fiber: 6, lactose: 'none', min: 30, max: 120, aisle: 'Legumes' },
  // veg
  { id: 'salad', name: 'Mixed salad (cucumber, tomato, lettuce)', role: 'veg', kcal: 18, p: 0.9, c: 3.5, f: 0.2, fiber: 1.3, lactose: 'none', min: 100, max: 300, aisle: 'Fruit & veg' },
  { id: 'broccoli', name: 'Broccoli (cooked)', role: 'veg', kcal: 35, p: 2.4, c: 7.2, f: 0.4, fiber: 3.3, lactose: 'none', min: 80, max: 250, aisle: 'Fruit & veg' },
  { id: 'mixedveg', name: 'Mixed vegetables (cooked)', role: 'veg', kcal: 65, p: 2.9, c: 13, f: 0.2, fiber: 4.4, lactose: 'none', min: 80, max: 250, aisle: 'Fruit & veg' },
];

export const FOOD_BY_ID: Record<string, Food> = Object.fromEntries(FOODS.map((f) => [f.id, f]));

export function macrosOf(id: string, g: number) {
  const f = FOOD_BY_ID[id];
  const k = g / 100;
  return { kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k, fiber: (f.fiber ?? 0) * k };
}

export function portionLabel(id: string, g: number): string {
  const f = FOOD_BY_ID[id];
  if (f.piece) {
    const n = g / f.piece.g;
    const r = Math.round(n * 2) / 2;
    if (Math.abs(n - r) < 0.15 && r > 0) {
      const num = r % 1 ? r.toFixed(1) : String(r);
      const unit = isAr() ? t(f.piece.label) : `${f.piece.label}${r > 1 && !f.piece.label.endsWith('s') ? 's' : ''}`;
      return `${num} ${unit} (${t('{n} g', { n: Math.round(g) })})`;
    }
  }
  return t('{n} g', { n: Math.round(g) });
}

// The user's post-workout shake (defaults — amounts are editable in the app)
export const DEFAULT_SHAKE = [
  { foodId: 'nitrotech', grams: 46 },
  { foodId: 'banana', grams: 118 },
  { foodId: 'pb', grams: 16 },
  { foodId: 'honey', grams: 21 },
  { foodId: 'gyogurt', grams: 100 },
  { foodId: 'milk-lf', grams: 250 },
];

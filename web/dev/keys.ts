// Harvests every user-facing English string so the Arabic dictionary can be checked for gaps.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join } from 'path';
import { FOODS } from '../src/data/foods';
import { MOVES, warmup, cooldown } from '../src/data/warmup';
import { ACTIVITY, GOAL_INFO, MEAL_LABEL, buildDay, targets } from '../src/engine/nutrition';
import { SPLIT_TITLE, SESSION_TITLE, SESSION_FOCUS } from '../src/engine/program';
import { RULES } from '../src/data/knowledge';
import { GROUP_LABEL } from '../src/data/exercises';
import { QUICK_QUESTIONS } from '../src/engine/coach';
import { DOW_LONG, DOW_SHORT } from '../src/engine/dates';
import { ANIM_KEYS, getAnimation } from '../src/anim/library';
import { defaultProfile } from '../src/state/defaults';
import { AR } from '../src/i18n.ar';

const keys = new Set<string>();
const add = (s?: string) => { if (s && /[A-Za-z]/.test(s)) keys.add(s); };

function walk(d: string): string[] { return readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
for (const f of walk('src')) {
  if (!/\.(ts|tsx)$/.test(f) || f.includes('.ar.')) continue;
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\b(?:t|tr)\(\s*'((?:[^'\\]|\\.)*)'/g)) add(m[1].replace(/\\'/g, "'"));
}
FOODS.forEach((f) => { add(f.name); add(f.aisle); add(f.piece?.label); });
Object.values(MOVES).forEach((m: any) => { add(m.name); add(m.dose); add(m.cue); });
(['upperA', 'lowerA', 'push', 'pull', 'legs', 'fullA'] as any[]).forEach((x) => { try { for (const r of [warmup(x), cooldown(x)]) { add(r.title); add(r.why); add(r.video.title); r.moves.forEach((m) => { add(m.name); add(m.dose); add(m.cue); }); } } catch { /* */ } });
Object.values(ACTIVITY).forEach((a) => { add(a.label); add(a.hint); });
Object.values(GOAL_INFO).forEach((g) => { add(g.label); add(g.rate); add(g.desc); });
Object.values(MEAL_LABEL).forEach(add);
Object.values(SPLIT_TITLE).forEach(add); Object.values(SESSION_TITLE).forEach(add); Object.values(SESSION_FOCUS).forEach(add);
RULES.forEach((r: any) => { add(r.text); add(r.title); });
Object.values(GROUP_LABEL).forEach(add);
QUICK_QUESTIONS.forEach(add);
DOW_LONG.forEach(add); DOW_SHORT.forEach(add);
ANIM_KEYS.forEach((k) => getAnimation(k, []).frames.forEach((fr: any) => add(fr.label)));
const p = defaultProfile();
for (const tr of [true, false]) for (let i = 0; i < 7; i++) buildDay(p, targets(p), i, tr, 'x').meals.forEach((m) => add(m.title));
// UI files: constant label tables
for (const f of ['src/ui/Onboarding.tsx', 'src/ui/Settings.tsx', 'src/engine/program.ts', 'src/engine/review.ts', 'src/engine/nutrition.ts']) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/label: '((?:[^'\\]|\\.)*)'/g)) add(m[1]);
}
const all = [...keys].sort();
const missing = all.filter((k) => !(k in AR));
writeFileSync('/tmp/keys_all.json', JSON.stringify(all, null, 1));
writeFileSync('/tmp/keys_missing.json', JSON.stringify(missing, null, 1));
console.log('total', all.length, 'missing', missing.length);

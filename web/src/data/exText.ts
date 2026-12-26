// Localised exercise explanations. Names always stay in English.
import type { Exercise } from './exercises';
import { EX_AR } from './exercises.ar';
import { isAr, isolateNumbers as iso, t } from '../i18n';

export interface ExText { primary: string; secondary: string; setup: string; steps: string[]; breathing: string; rom: string; mistakes: string[]; safety: string[] }
export function exText(ex: Exercise): ExText {
  const ar = isAr() ? EX_AR[ex.id] : undefined;
  if (ar) return { ...ar, setup: iso(ar.setup), steps: ar.steps.map(iso), breathing: iso(ar.breathing), rom: iso(ar.rom), mistakes: ar.mistakes.map(iso), safety: ar.safety.map(iso) };
  if (ex.catalog && isAr()) return { primary: ex.musclesText.primary, secondary: ex.musclesText.secondary, setup: ex.setup, steps: ex.steps, breathing: t(ex.breathing), rom: t(ex.rom), mistakes: ex.mistakes, safety: ex.safety.map((x) => t(x)) };
  return { primary: ex.musclesText.primary, secondary: ex.musclesText.secondary, setup: ex.setup, steps: ex.steps, breathing: ex.breathing, rom: ex.rom, mistakes: ex.mistakes, safety: ex.safety };
}

// Tiny i18n: English strings are the keys; Arabic (Egyptian dialect) lives in ./i18n.ar.ts.
// Exercise NAMES always stay in English (gym vocabulary); explanations are translated.
import { AR } from './i18n.ar';

export type Lang = 'en' | 'ar';
let LANG: Lang = 'en';
export function setLang(l: Lang) {
  LANG = l;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  }
}
export const getLang = () => LANG;
export const isAr = () => LANG === 'ar';

export function t(s: string, params?: Record<string, string | number>): string {
  let out = LANG === 'ar' ? AR[s] ?? s : s;
  if (params) for (const [k, v] of Object.entries(params)) out = out.split(`{${k}}`).join(String(v));
  return LANG === 'ar' ? isolateNumbers(out) : out;
}

// In right-to-left text, number ranges like "18.5–25" or "3 × 8" get visually reversed by the
// bidi algorithm. Wrap such runs in a left-to-right isolate (U+2066 … U+2069) so they read correctly.
const TOK = '(?:[+\\u2212-]?\\d+(?:[.,:]\\d+)*%?|kg|g/kg|kcal|min)';
const NUM_RUN = new RegExp(`${TOK}(?:\\s*(?:[–×→/]\\s*)?${TOK})+`, 'g');
export function isolateNumbers(s: string): string {
  return s.replace(NUM_RUN, (m) => '\u2066' + m + '\u2069');
}
export const ltr = (s: string) => (LANG === 'ar' ? '\u2066' + s + '\u2069' : s);

// list helper: "a, b and c"
export function list(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  const and = LANG === 'ar' ? ' و' : ' and ';
  return xs.slice(0, -1).join(LANG === 'ar' ? '، ' : ', ') + and + xs[xs.length - 1];
}
export function comma() {
  return LANG === 'ar' ? '، ' : ', ';
}

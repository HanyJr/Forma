import { isAr, t } from '../i18n';
// Local-date helpers (YYYY-MM-DD strings, no timezone surprises)
let WEEK_START = 6; // Saturday (Egypt). Configurable from settings.
export function setWeekStart(d: number) { WEEK_START = d; }
export function getWeekStart() { return WEEK_START; }

export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function parse(iso: string): Date { return new Date(iso + 'T12:00:00'); }
export function addDays(iso: string, n: number): string { const d = parse(iso); d.setDate(d.getDate() + n); return isoDate(d); }
export function dayDiff(a: string, b: string): number { return Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000); }
export function startOfWeek(iso: string): string {
  const d = parse(iso);
  const diff = (d.getDay() - WEEK_START + 7) % 7;
  return addDays(iso, -diff);
}
export const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function weekOrder(): number[] { return Array.from({ length: 7 }, (_, i) => (WEEK_START + i) % 7); }
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export function prettyDate(iso: string): string {
  const d = parse(iso);
  if (isAr()) return `${t(DOW_SHORT[d.getDay()])} ${d.getDate()} ${MONTHS_AR[d.getMonth()]}`;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "December 2026" / "ديسمبر 2026" */
export function monthYear(iso: string): string {
  const d = parse(iso);
  return `${isAr() ? MONTHS_AR[d.getMonth()] : MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`;
}
/** "13 Dec 2026" style, with the year */
export function longDate(iso: string): string {
  const d = parse(iso);
  if (isAr()) return `${d.getDate()} ${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

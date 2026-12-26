import { useEffect, useState } from 'preact/hooks';
import { EX_BY_ID, type Group, type Limitation } from '../data/exercises';
import { nextAdj } from '../engine/feedback';
import { addDays, dayDiff, isoDate, setWeekStart, startOfWeek } from '../engine/dates';
import { buildSession, effectiveSplit, nextSessionType, sequenceFor, todayPlan, trainingDaysForWeek, weekInfo } from '../engine/program';
import { needsReview, runWeeklyReview } from '../engine/review';
import { applySmartSteps } from '../engine/smart';
import { analyzeInBody } from '../engine/inbody';
import { t } from '../i18n';
import type { AppState, InBodyScan, ExerciseLog, MuscleCheck, PhotoSet, Profile, Proposal, SessionType, SkipReason, WorkoutLog } from '../types';
import { deleteAllPhotos, deletePhoto } from './photos';
import { defaultHealth, emptyState } from './defaults';
import { native } from './native';

const KEY = 'forma.state.v1';
type Listener = () => void;
let state: AppState = load();
const listeners = new Set<Listener>();

function migrate(s: any): AppState {
  const base = emptyState();
  const out = { ...base, ...s } as AppState;
  if (out.profile) out.profile = { ...defaultsFor(out.profile), ...out.profile, health: { ...defaultHealth(), ...(out.profile as any).health } };
  return out;
}
function defaultsFor(p: Profile): Partial<Profile> {
  void p;
  return { foodSwaps: {}, excludedFoods: [], calorieAdjust: 0, volumeAdjust: 1, weekStartsOn: 6 } as Partial<Profile>;
}

function load(): AppState {
  let best: { s: any; t: number } | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); best = { s, t: s.__savedAt ?? 0 }; }
  } catch { /* ignore */ }
  const nat = native.initialState();
  if (nat) {
    try { const s = JSON.parse(nat); if (!best || (s.__savedAt ?? 0) > best.t) best = { s, t: s.__savedAt ?? 0 }; } catch { /* ignore */ }
  }
  const st = best ? migrate(best.s) : emptyState();
  if (st.profile) setWeekStart(st.profile.weekStartsOn ?? 6);
  return st;
}

let saveTimer: any = 0;
let dirty = false;
export function writeNow() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  dirty = false;
  const json = JSON.stringify({ ...state, __savedAt: Date.now() });
  try { localStorage.setItem(KEY, json); } catch { /* storage full or blocked */ }
  native.save(json);
}
function persist() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 250);
}
// Save immediately when the app is backgrounded or closed, so the last tap is never lost
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') writeNow(); });
  window.addEventListener('pagehide', writeNow);
}

export function getState() { return state; }
export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  if (state.profile) setWeekStart(state.profile.weekStartsOn ?? 6);
  persist();
  listeners.forEach((l) => l());
}
export function useStore(): AppState {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((x) => x + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return state;
}

export const today = () => isoDate();
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function dropKey<T>(o: Record<string, T> | undefined, k: string): Record<string, T> | undefined {
  if (!o || !(k in o)) return o;
  const c = { ...o };
  delete c[k];
  return c;
}

export const actions = {
  completeOnboarding(p: Profile) {
    setState((s) => ({ ...s, profile: p, programStart: s.profile ? s.programStart : isoDate(), weights: s.weights.length ? s.weights : [{ date: isoDate(), kg: p.weightKg }] }));
  },
  updateProfile(patch: Partial<Profile>) {
    setState((s) => ({ ...s, profile: { ...s.profile!, ...patch } }));
  },
  setMedia(m: 'real' | 'animated' | 'video') { setState((s) => ({ ...s, media: m })); },
  setTheme(m: AppState['theme']) { setState((s) => ({ ...s, theme: m })); },
  setLang(l: AppState['lang']) { setState((s) => ({ ...s, lang: l })); },
  tooHeavy(ei: number, backTo: number) {
    setState((s) => {
      if (!s.active) return s;
      const a = structuredClone(s.active);
      a.exercises[ei].tooHeavy = true;
      a.exercises[ei].sets = a.exercises[ei].sets.map((x) => (x.done ? x : { ...x, weight: backTo }));
      return { ...s, active: a };
    });
  },
  markRoutine(kind: 'warmup' | 'cooldown') {
    setState((s) => (s.active ? { ...s, active: { ...s.active, [kind === 'warmup' ? 'warmupDone' : 'cooldownDone']: true } } : s));
  },

  startWorkout(type: SessionType) {
    const s = state;
    const d = today();
    const plan = buildSession(type, s, d);
    const log: WorkoutLog = {
      id: uid(), date: d, sessionType: type, seq: s.seq, week: plan.week.week, startedAt: Date.now(), deload: plan.week.isDeload,
      exercises: plan.exercises.map((e) => ({
        exerciseId: e.exercise.id, slot: e.slot,
        target: { sets: e.sets, repLo: e.repLo, repHi: e.repHi, rir: e.rir, weight: e.weight, rest: e.rest },
        sets: Array.from({ length: e.sets }, (_, i) => ({ weight: e.weight, reps: e.repTargets[i] ?? e.repLo, done: false })),
      })),
    };
    native.keepAwake(true);
    setState((st) => ({ ...st, active: log }));
  },
  updateSet(ei: number, si: number, patch: Partial<ExerciseLog['sets'][number]>) {
    setState((s) => {
      if (!s.active) return s;
      const a = structuredClone(s.active);
      a.exercises[ei].sets[si] = { ...a.exercises[ei].sets[si], ...patch };
      // carry a changed weight forward to later sets that are not done yet
      if (patch.weight !== undefined) for (let k = si + 1; k < a.exercises[ei].sets.length; k++) if (!a.exercises[ei].sets[k].done) a.exercises[ei].sets[k].weight = patch.weight;
      return { ...s, active: a };
    });
  },
  addSet(ei: number) {
    setState((s) => {
      if (!s.active) return s;
      const a = structuredClone(s.active);
      const last = a.exercises[ei].sets[a.exercises[ei].sets.length - 1];
      a.exercises[ei].sets.push({ weight: last?.weight ?? 0, reps: last?.reps ?? 8, done: false });
      return { ...s, active: a };
    });
  },
  removeSet(ei: number) {
    setState((s) => {
      if (!s.active) return s;
      const a = structuredClone(s.active);
      if (a.exercises[ei].sets.length > 1) a.exercises[ei].sets.pop();
      return { ...s, active: a };
    });
  },
  flagPain(ei: number, v: boolean) {
    setState((s) => { if (!s.active) return s; const a = structuredClone(s.active); a.exercises[ei].pain = v; return { ...s, active: a }; });
  },
  swapInWorkout(ei: number, newId: string, always: boolean) {
    setState((s) => {
      if (!s.active) return s;
      const a = structuredClone(s.active);
      const ex = a.exercises[ei];
      const nx = EX_BY_ID[newId];
      const st = { ...s, active: a, swaps: always ? { ...s.swaps, [ex.slot]: newId } : s.swaps, easier: always ? dropKey(s.easier, ex.slot) : s.easier };
      // recompute target weight for the new exercise
      // weight lookup always plans with the swap applied, even when it is only for today
      const plan = buildSession(a.sessionType, { ...st, swaps: { ...s.swaps, [ex.slot]: newId }, active: null }, a.date).exercises.find((e) => e.exercise.id === newId);
      const w = plan?.weight ?? 0;
      a.exercises[ei] = { ...ex, exerciseId: newId, target: { ...ex.target, weight: w }, sets: ex.sets.map((x) => (x.done ? x : { ...x, weight: nx.load.kind === 'bodyweight' ? 0 : w })) };
      return st;
    });
  },
  swapSlot(slot: string, newId: string) { setState((s) => ({ ...s, swaps: { ...s.swaps, [slot]: newId }, easier: dropKey(s.easier, slot) })); },
  /** Never use this exercise again (e.g. the trainer said no). Its slots fall back to the next exercise for the same muscles. */
  blockExercise(id: string) {
    setState((s) => {
      if (!s.profile) return s;
      const blocked = [...new Set([...(s.profile.blockedExercises ?? []), id])];
      const swaps = Object.fromEntries(Object.entries(s.swaps).filter(([, v]) => v !== id));
      const easier = Object.fromEntries(Object.entries(s.easier ?? {}).filter(([, v]) => v.to !== id && v.from !== id));
      return { ...s, swaps, easier, profile: { ...s.profile, blockedExercises: blocked } };
    });
  },
  /** Add any exercise (from the full library) to a session of the plan */
  addExtra(type: SessionType, id: string) {
    setState((s) => {
      const list = s.extras?.[type] ?? [];
      if (list.includes(id)) return s;
      const profile = s.profile && s.profile.blockedExercises?.includes(id) ? { ...s.profile, blockedExercises: s.profile.blockedExercises.filter((x) => x !== id) } : s.profile;
      return { ...s, profile, extras: { ...(s.extras ?? {}), [type]: [...list, id] } };
    });
  },
  removeExtra(type: SessionType, id: string) {
    setState((s) => ({ ...s, extras: { ...(s.extras ?? {}), [type]: (s.extras?.[type] ?? []).filter((x) => x !== id) } }));
  },
  unblockExercise(id: string) {
    setState((s) => (s.profile ? { ...s, profile: { ...s.profile, blockedExercises: (s.profile.blockedExercises ?? []).filter((x) => x !== id) } } : s));
  },
  /** Save an InBody scan: updates weight and body fat, and suggests a calorie change once there are two scans. */
  addInBody(scan: Omit<InBodyScan, 'id'>) {
    setState((s) => {
      if (!s.profile) return s;
      const sc: InBodyScan = { ...scan, id: uid() };
      const inbody = [...(s.inbody ?? []).filter((x) => x.date !== sc.date), sc].sort((a, b) => (a.date < b.date ? -1 : 1));
      const fatPct = sc.fatPct ?? (sc.fatKg && sc.weight ? Math.round((sc.fatKg / sc.weight) * 1000) / 10 : undefined);
      const latest = inbody[inbody.length - 1] === sc;
      const profile = latest ? { ...s.profile, ...(sc.weight ? { weightKg: sc.weight } : {}), ...(fatPct !== undefined ? { bodyFatPct: fatPct } : {}) } : s.profile;
      const weights = sc.weight ? [...s.weights.filter((w) => w.date !== sc.date), { date: sc.date, kg: sc.weight }].sort((a, b) => (a.date < b.date ? -1 : 1)) : s.weights;
      const next = { ...s, inbody, profile, weights };
      const a = analyzeInBody(next);
      const proposals = a.kcalDelta && latest
        ? [...s.proposals, { id: uid(), createdAt: today(), title: a.kcalDelta > 0 ? t('Add {d} kcal per day', { d: a.kcalDelta }) : t('Eat {d} kcal less per day', { d: -a.kcalDelta }), why: a.lines.join(' '), action: { kind: 'calories', delta: a.kcalDelta } as Proposal['action'], status: 'pending' as const, source: 'inbody' as const }]
        : s.proposals;
      return { ...next, proposals };
    });
  },
  deleteInBody(id: string) {
    setState((s) => {
      const inbody = (s.inbody ?? []).filter((x) => x.id !== id);
      const last = inbody[inbody.length - 1];
      return { ...s, inbody, profile: s.profile ? { ...s.profile, bodyFatPct: last?.fatPct } : s.profile };
    });
  },
  /** Undo an automatic easier step: go back to the original and don't step down again for it */
  undoEasier(slot: string) {
    setState((s) => {
      const step = s.easier?.[slot];
      if (!step) return s;
      return { ...s, swaps: { ...s.swaps, [slot]: step.from }, easier: dropKey(s.easier, slot), declined: { ...(s.declined ?? {}), [slot]: step.from } };
    });
  },
  finishWorkout(rating?: number, checks: MuscleCheck[] = [], joints: Limitation[] = []) {
    let changes: { group: Group; delta: number }[] = [];
    setState((s) => {
      if (!s.active) return s;
      const done: WorkoutLog = { ...s.active, finishedAt: Date.now(), rating, checks: checks.length ? checks : undefined };
      const seqType = nextSessionType(s);
      const wk = weekInfo(s, s.profile!, done.date);
      const learning = s.profile!.experience === 'beginner' && wk.week <= 2;
      const r = nextAdj(s, checks, wk, learning);
      changes = r.changes;
      const jr = joints.map((joint) => ({ date: done.date, joint }));
      return applySmartSteps({ ...s, active: null, workouts: [...s.workouts, done], seq: seqType === done.sessionType ? s.seq + 1 : s.seq, setAdj: r.setAdj, easyNext: undefined, joints: [...(s.joints ?? []).filter((x) => dayDiff(x.date, done.date) < 60), ...jr] }, done);
    });
    native.keepAwake(false);
    return changes;
  },
  setReadiness(sleep: 1 | 2 | 3, energy: 1 | 2 | 3) { setState((s) => ({ ...s, readiness: { date: today(), sleep, energy } })); },
  addLimitation(l: Limitation) { setState((s) => (s.profile && !s.profile.limitations.includes(l) ? { ...s, profile: { ...s.profile, limitations: [...s.profile.limitations, l] } } : s)); },
  discardWorkout() { setState((s) => ({ ...s, active: null })); native.keepAwake(false); },
  /** Throw away everything logged in the current workout and start the same session again from set 1. */
  restartWorkout() {
    const type = getState().active?.sessionType;
    if (!type) return;
    setState((s) => ({ ...s, active: null }));
    actions.startWorkout(type);
  },
  skipNext() { actions.skipToday('other', '', 'drop'); },
  /** Skip today's session with a reason. 'move' keeps the session for the next training day (nothing lost); 'drop' skips it. */
  skipToday(reason: SkipReason = 'other', note = '', mode: 'move' | 'drop' = 'move') {
    setState((s) => {
      const d = today();
      if (s.workouts.some((w) => w.date === d)) return s;
      const type = todayPlan(s, d).type ?? nextSessionType(s);
      const log: WorkoutLog = { id: uid(), date: d, sessionType: type, seq: s.seq, week: 0, startedAt: Date.now(), finishedAt: Date.now(), exercises: [], deload: false, skipped: true, skipReason: reason, skipNote: note.trim() || undefined, skipMode: mode };
      const easy = reason === 'sick' || reason === 'pain' ? { reason, from: d } : s.easyNext;
      return { ...s, active: null, workouts: [...s.workouts, log], seq: mode === 'drop' ? s.seq + 1 : s.seq, easyNext: easy };
    });
    native.keepAwake(false);
  },
  /** Undo today's skip */
  undoSkip() {
    setState((s) => {
      const d = today();
      const log = s.workouts.find((w) => w.date === d && w.skipped);
      if (!log) return s;
      return { ...s, workouts: s.workouts.filter((w) => w !== log), seq: log.skipMode === 'drop' ? Math.max(0, s.seq - 1) : s.seq, easyNext: s.easyNext?.from === d ? undefined : s.easyNext };
    });
  },
  /** Move today's session to tomorrow. If tomorrow is a rest day in this week, the two days swap; otherwise the session shifts to the next training day. */
  moveToTomorrow() {
    const s0 = getState();
    const d = today();
    const tm = addDays(d, 1);
    const ws = startOfWeek(d);
    const days = trainingDaysForWeek(s0, ws);
    const dow = new Date(d + 'T12:00:00').getDay();
    const tdow = new Date(tm + 'T12:00:00').getDay();
    if (startOfWeek(tm) === ws && !days.includes(tdow)) {
      setState((s) => ({ ...s, weekOverride: { weekStart: ws, days: [...days.filter((x) => x !== dow), tdow].sort() } }));
    } else actions.skipToday('moved', '', 'move');
  },
  /** Choose training days: every week (profile) or this week only (override). */
  setTrainingDays(days: number[], scope: 'always' | 'week' = 'always') {
    const clean = [...new Set(days.filter((x) => x >= 0 && x <= 6))].sort();
    if (clean.length < 1) return;
    setState((s) => {
      const ws = startOfWeek(today());
      if (scope === 'week') return { ...s, weekOverride: { weekStart: ws, days: clean } };
      return { ...s, profile: { ...s.profile!, trainingDays: clean }, weekOverride: s.weekOverride?.weekStart === ws ? undefined : s.weekOverride };
    });
  },
  logWeight(kg: number, date = today()) {
    setState((s) => ({ ...s, weights: [...s.weights.filter((w) => w.date !== date), { date, kg }].sort((a, b) => (a.date < b.date ? -1 : 1)), profile: s.profile && date === today() ? { ...s.profile, weightKg: kg } : s.profile }));
  },
  deleteWeight(date: string) { setState((s) => ({ ...s, weights: s.weights.filter((w) => w.date !== date) })); },
  logMeasure(m: AppState['measures'][number]) { setState((s) => ({ ...s, measures: [...s.measures.filter((x) => x.date !== m.date), m].sort((a, b) => (a.date < b.date ? -1 : 1)) })); },
  check(patch: Partial<AppState['checks'][number]>, date = today()) {
    setState((s) => {
      const cur = s.checks.find((c) => c.date === date) ?? { date };
      return { ...s, checks: [...s.checks.filter((c) => c.date !== date), { ...cur, ...patch }] };
    });
  },
  addProposals(ps: Proposal[]) { setState((s) => ({ ...s, proposals: [...s.proposals, ...ps] })); },
  decide(id: string, approve: boolean) {
    setState((s) => {
      const pr = s.proposals.find((p) => p.id === id);
      if (!pr || pr.status !== 'pending') return s;
      let st: AppState = { ...s, proposals: s.proposals.map((p) => (p.id === id ? { ...p, status: approve ? 'approved' : 'dismissed' } : p)) };
      if (approve) st = applyAction(st, pr);
      return st;
    });
  },
  runReviewIfDue() {
    const s = state;
    const d = today();
    if (!needsReview(s, d)) return;
    const { review, proposals } = runWeeklyReview(s, d);
    setState((st) => ({ ...st, reviews: [...st.reviews, review], proposals: [...st.proposals, ...proposals] }));
  },
  forceReview() {
    const { review, proposals } = runWeeklyReview(state, today());
    setState((st) => ({ ...st, reviews: [...st.reviews.filter((r) => r.weekStart !== review.weekStart), review], proposals: [...st.proposals, ...proposals] }));
  },
  chat(role: 'user' | 'coach', text: string, proposals?: Proposal[]) {
    setState((s) => ({ ...s, chat: [...s.chat, { role, text, at: Date.now(), proposals: proposals?.map((p) => p.id) }].slice(-200), proposals: proposals ? [...s.proposals, ...proposals] : s.proposals }));
  },
  clearChat() { setState((s) => ({ ...s, chat: [] })); },
  importState(json: string) {
    const raw = JSON.parse(json);
    // only accept real Forma backups — never replace your data with an unrelated file
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.workouts) || !('profile' in raw) || (raw.__app && raw.__app !== 'Forma')) throw new Error('Not a Forma backup');
    const s = migrate(raw);
    setState(() => s);
  },
  /** Add or replace a progress-photo session. Removes image files for shots that were replaced. */
  savePhotoSet(set: PhotoSet) {
    const old = state.photos.find((x) => x.id === set.id);
    if (old) for (const id of Object.values(old.shots)) if (id && !Object.values(set.shots).includes(id)) void deletePhoto(id);
    setState((s) => ({ ...s, photoSnooze: undefined, photos: [...s.photos.filter((x) => x.id !== set.id), set].sort((a, b) => (a.date < b.date ? -1 : 1)) }));
  },
  deletePhotoSet(id: string) {
    const old = state.photos.find((x) => x.id === id);
    if (old) for (const pid of Object.values(old.shots)) if (pid) void deletePhoto(pid);
    setState((s) => ({ ...s, photos: s.photos.filter((x) => x.id !== id) }));
  },
  snoozePhotos(days: number) { setState((s) => ({ ...s, photoSnooze: addDays(today(), days) })); },
  resetAll() { void deleteAllPhotos(); setState(() => emptyState()); },
};

function applyAction(s: AppState, pr: Proposal): AppState {
  const a = pr.action;
  const p = s.profile!;
  switch (a.kind) {
    case 'calories': return { ...s, profile: { ...p, calorieAdjust: (p.calorieAdjust || 0) + a.delta } };
    case 'volume': return { ...s, profile: { ...p, volumeAdjust: Math.max(0.6, Math.min(1.4, (p.volumeAdjust || 1) * a.factor)) } };
    case 'deloadNow': return { ...s, forceDeloadWeek: weekInfo(s, p, today()).week };
    case 'swap': {
      let slot = a.slot;
      if (!slot) {
        for (const t of sequenceFor(effectiveSplit(p), p.trainingDays.length)) {
          const e = buildSession(t, s, today()).exercises.find((x) => x.exercise.id === a.from);
          if (e) { slot = e.slot; break; }
        }
      }
      return slot ? { ...s, swaps: { ...s.swaps, [slot]: a.to }, easier: dropKey(s.easier, slot) } : s;
    }
    case 'days': return { ...s, profile: { ...p, trainingDays: a.days } };
    case 'weekDays': return { ...s, weekOverride: { weekStart: a.weekStart, days: a.days } };
    case 'split': return { ...s, profile: { ...p, splitPref: a.split } };
    case 'excludeFood': return { ...s, profile: { ...p, excludedFoods: [...new Set([...p.excludedFoods, a.food])] } };
    case 'limitation': return { ...s, profile: { ...p, limitations: [...new Set([...p.limitations, a.limitation as any])] } };
    default: return s;
  }
}

export function exportJson(): string { return JSON.stringify({ ...state, __savedAt: Date.now(), __app: 'Forma' }, null, 1); }
export { addDays, startOfWeek };

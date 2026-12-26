// View models for the native SwiftUI app. Each function returns plain JSON with every string already
// translated, so Swift only lays things out. All training / nutrition logic stays in the tested engine.
import { EX_BY_ID, GROUP_LABEL, type Exercise, type Group, type Limitation } from '../data/exercises';
import { exText } from '../data/exText';
import { FOOD_BY_ID, FOODS, macrosOf, portionLabel } from '../data/foods';
import { RULE_BY_ID, SOURCES } from '../data/knowledge';
import { ratingOf, WHY_TEXT } from '../data/ratings';
import { cooldown, postureRoutine, warmup, warmupSets, type Routine } from '../data/warmup';
import { addDays, dayDiff, DOW_LONG, DOW_SHORT, longDate, monthYear, prettyDate, startOfWeek } from '../engine/dates';
import { musclesToCheck } from '../engine/feedback';
import { healthNotes, routineOpts } from '../engine/health';
import { STRONG_NEEDED, strongCount } from '../engine/smart';
import { analyzeInBody, parseInBody } from '../engine/inbody';
import { MUSCLE_INFO } from '../data/muscles';
import { FORM_TIP, TECHNIQUE_RULES } from '../data/formTips';
import { alternatives, buildWeek, foodAllowed, GOAL_INFO, groceryList, lactoseNotes, targets } from '../engine/nutrition';
import { photoStatus, POSES, sortedSets, weightNear, measuresNear } from '../engine/photos';
import { platesPerSide, plateText } from '../engine/plates';
import {
  alternativesFor, swapChoices, exerciseAllowed, buildSession, e1rm, effectiveSplit, hasPostureWork, JOINT_LABEL, nextLoadStep, perMuscleFrequency, recommendSplit, SESSION_FOCUS, SESSION_TITLE,
  sequenceFor, SPLIT_TITLE, startLoadFactors, todayPlan, trainingDaysForWeek, trainingStreak, weekInfo, weeklyVolume, weekSchedule, type PlannedExercise,
} from '../engine/program';
import { historyFor, personalRecords, prsInWorkout } from '../engine/progression';
import { strengthTrend, weightTrend } from '../engine/review';
import { QUICK_QUESTIONS } from '../engine/coach';
import { isAr, list, t } from '../i18n';
import { getState, today } from '../state/store';
import type { AppState, Profile, SessionType, WorkoutLog } from '../types';

export const fmtKg = (w: number) => (w === 0 ? t('Bodyweight') : `${w % 1 ? w.toFixed(1) : w} kg`);
export const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${s}s`);
const dowShort = (d: number) => t(DOW_SHORT[d]);
const round1 = (x: number) => Math.round(x * 10) / 10;

function rating(id: string) {
  if (EX_BY_ID[id]?.catalog) return { tier: '·', why: t('Not rated — from the full exercise library') };
  const r = ratingOf(id);
  return { tier: r.tier, why: t(WHY_TEXT[r.why]) };
}
function exRef(ex: Exercise) {
  return { id: ex.id, name: ex.name, anim: ex.anim, primary: exText(ex).primary, rating: rating(ex.id) };
}
function schedVM(st: AppState, anyDate: string, d: string) {
  return weekSchedule(st, anyDate, d).map((x) => ({
    date: x.date, dow: dowShort(x.dow), day: Number(x.date.slice(8)), train: !!x.type, done: !!x.done, isToday: !!x.isToday, skipped: !!x.skipped,
    tag: x.skipped ? t('Skipped') : x.type ? t(SESSION_TITLE[x.type]) : t('Rest'), type: x.type ?? null,
  }));
}

const SKIP_REASONS = [
  { id: 'sick', label: 'Sick', icon: 'thermometer.medium' }, { id: 'pain', label: 'Pain or injury', icon: 'bandage' },
  { id: 'busy', label: 'Busy / work', icon: 'briefcase' }, { id: 'travel', label: 'Travelling', icon: 'airplane' },
  { id: 'tired', label: 'Too tired', icon: 'battery.25percent' }, { id: 'other', label: 'Other', icon: 'ellipsis' },
] as const;
const REASON_LABEL: Record<string, string> = { sick: 'Sick', pain: 'Pain or injury', busy: 'Busy / work', travel: 'Travelling', tired: 'Too tired', other: 'Other', moved: 'Moved' };
/** Days of the week in the user's week order, with training on/off */
function daysVM(st: AppState) {
  const p = st.profile!;
  const ws = startOfWeek(today());
  const cur = trainingDaysForWeek(st, ws);
  const order = Array.from({ length: 7 }, (_, i) => (p.weekStartsOn + i) % 7);
  const on = order.map((d) => p.trainingDays.includes(d));
  // pattern like "2 on · 1 off · 2 on · 2 off"
  const runs: string[] = []; let i = 0;
  while (i < 7) { let j = i; while (j < 7 && on[j] === on[i]) j++; runs.push(t(on[i] ? '{n} on' : '{n} off', { n: j - i })); i = j; }
  return {
    week: order.map((d) => ({ id: d, short: dowShort(d), long: t(DOW_LONG[d]), on: p.trainingDays.includes(d), thisWeek: cur.includes(d) })),
    count: p.trainingDays.length,
    summary: t('{a} training · {b} rest', { a: p.trainingDays.length, b: 7 - p.trainingDays.length }),
    pattern: runs.join(' · '),
    overridden: !!st.weekOverride && st.weekOverride.weekStart === ws,
    overrideText: st.weekOverride && st.weekOverride.weekStart === ws ? t('This week only: {d}', { d: order.filter((d) => cur.includes(d)).map((d) => dowShort(d)).join(' · ') }) : null,
  };
}
function plannedVM(e: PlannedExercise, i: number) {
  return {
    index: i + 1, slot: e.slot, role: e.role, roleLabel: t(e.role === 'main' ? 'Main lift' : e.role === 'secondary' ? 'Secondary' : 'Accessory'),
    ex: exRef(e.exercise), sets: e.sets, repLo: e.repLo, repHi: e.repHi, timed: !!e.exercise.timed, rir: e.rir, rest: e.rest, restText: fmtRest(e.rest),
    weight: e.weight, weightText: e.weight > 0 ? fmtKg(e.weight) : t('Bodyweight'), status: e.status, note: e.note,
    lastText: e.last ? t('last: {w} × {r}', { w: fmtKg(e.last.weight), r: e.last.reps.join(',') }) : null,
    lastWeightText: e.last ? fmtKg(e.last.weight) : null,
    adj: e.adj ?? 0, adjText: e.adj ? (e.adj > 0 ? t('+{n} set from your check-in', { n: e.adj }) : t('−{n} set from your check-in', { n: -e.adj })) : null,
  };
}
function weekLabel(w: { label: string; week: number; blockWeek: number; blockLen: number; rir: number }) {
  return t(w.label, { n: w.blockWeek, m: w.blockLen - 1, rir: w.rir, w: w.week });
}

// ---------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------
export function todayVM() {
  const st = getState();
  const p = st.profile!;
  const d = today();
  const tp = todayPlan(st, d);
  const sched = weekSchedule(st, d, d);
  const nextDay = sched.find((x) => x.type && !x.done && !x.skipped && x.date >= d);
  const skippedToday = st.workouts.some((w) => w.date === d && w.skipped);
  const type = (skippedToday ? null : tp.type) ?? nextDay?.type ?? (skippedToday ? nextSessionTypeOf(st) : null);
  const session = type ? buildSession(type, { ...st, active: null }, nextDay?.date ?? d) : null;
  const tg = targets(p);
  const check = st.checks.find((c) => c.date === d);
  const notes = healthNotes(p).map((n) => ({ id: n.id, tone: n.tone, title: t(n.title), lines: n.lines.map((l) => t(l)) }));
  const todayW = st.weights.find((w) => w.date === d);
  const hour = new Date().getHours();
  const trend = weightTrend(st);
  const lastW = trend[trend.length - 1];
  const weekAgo = trend.filter((x) => x.date <= addDays(d, -7)).pop();
  const wDelta = lastW && weekAgo ? round1(lastW.avg - weekAgo.avg) : null;
  const weekTrain = sched.filter((x) => x.type);
  const weekDone = weekTrain.filter((x) => x.done).length;
  const ps = photoStatus(st, d);
  const pending = st.proposals.filter((x) => x.status === 'pending');
  const lastReview = st.reviews[st.reviews.length - 1];
  const changes = session?.exercises.filter((e) => e.status === 'increase' || e.status === 'reduce' || e.status === 'pain') ?? [];
  return {
    eyebrow: `${t(DOW_LONG[new Date().getDay()])} · ${prettyDate(d)}`,
    greeting: (hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening')) + (p.name ? (isAr() ? '، ' : ', ') + p.name : ''),
    streak: trainingStreak(st, d),
    mode: st.active ? 'active' : tp.doneToday ? 'done' : skippedToday ? 'skipped' : session && type ? (tp.isTrainingDay ? 'train' : 'rest') : 'none',
    activeTitle: st.active ? t(SESSION_TITLE[st.active.sessionType]) : null,
    nextText: nextDay && nextDay.date > d ? t('Next: {s} on {d}', { s: t(SESSION_TITLE[nextDay.type!]), d: prettyDate(nextDay.date) }) : null,
    session: session && type ? {
      type, title: t(session.title), focus: t(SESSION_FOCUS[type]), minutes: session.minutes,
      eyebrow: (tp.isTrainingDay ? t('Today') : t('Rest day · next up {d}', { d: nextDay ? prettyDate(nextDay.date) : '' })) + ` · ${session.minutes} ${t('min')}`,
      weekLabel: weekLabel(session.week),
      chips: session.exercises.slice(0, 2).map((e) => `${e.exercise.name.replace(/^(Barbell|Dumbbell|Cable|Seated|Standing) /, '')} ${e.weight > 0 ? fmtKg(e.weight) : ''}`.trim()),
      more: Math.max(0, session.exercises.length - 2),
      exercises: session.exercises.map(plannedVM),
      changes: changes.map((e) => ({ name: e.exercise.name, up: e.status === 'increase', text: `${fmtKg(e.last?.weight ?? 0)} → ${fmtKg(e.weight)}` })),
    } : null,
    week: { done: weekDone, total: weekTrain.length, days: schedVM(st, d, d) },
    protein: tg.p, kcal: tg.kcal, carbs: tg.c, fat: tg.f,
    weight: { kg: lastW ? lastW.kg : p.weightKg, delta: wDelta, good: wDelta !== null ? (wDelta >= 0) === (p.goal !== 'fatLoss') : null, today: todayW?.kg ?? null },
    nutritionCheck: check?.nutrition ?? null,
    checks: { sleep: check?.sleep ?? null, energy: check?.energy ?? null, soreness: check?.soreness ?? null },
    notes,
    smart: smartVM(st, d),
    tip: session?.week.technique ? t(TECHNIQUE_RULES[Math.abs(dayDiff(st.programStart, d)) % TECHNIQUE_RULES.length]) : null,
    posture: hasPostureWork(p) && !st.active && (!tp.isTrainingDay || tp.doneToday),
    photos: { due: ps.due, first: ps.first, text: ps.first ? t('Front, side and back. In a few months you’ll see what the scale can’t show.') : ps.due ? t('It’s been {n} days since your last photos. Front, side and back — 2 minutes.', { n: ps.daysSince ?? 0 }) : '' },
    review: lastReview && pending.some((x) => x.source === 'weekly') ? lastReview.summary : [],
    proposals: pending.map(proposalVM),
    readinessAsked: st.readiness?.date === d,
    skip: skipVM(st, d, type),
    easyNext: st.easyNext && !st.active ? (st.easyNext.reason === 'sick' ? t('Welcome back. Your next session is about 10% lighter while you recover.') : t('Your next session is about 10% lighter so the pain can settle.')) : null,
  };
}

function nextSessionTypeOf(st: AppState): SessionType {
  const p = st.profile!;
  const seq = sequenceFor(effectiveSplit(p), p.trainingDays.length);
  return seq[st.seq % seq.length];
}

function skipVM(st: AppState, d: string, type: SessionType | null) {
  const log = st.workouts.find((w) => w.date === d && w.skipped);
  const sched = weekSchedule(st, d, d);
  const days = trainingDaysForWeek(st, startOfWeek(d));
  // next training day after today (this week or next)
  let nextDate: string | null = null;
  for (let i = 1; i <= 14; i++) {
    const x = addDays(d, i); const dow = new Date(x + 'T12:00:00').getDay();
    const wd = trainingDaysForWeek(st, startOfWeek(x));
    if (wd.includes(dow)) { nextDate = x; break; }
  }
  const tm = addDays(d, 1);
  const tmRest = startOfWeek(tm) === startOfWeek(d) && !days.includes(new Date(tm + 'T12:00:00').getDay());
  const nextName = nextDate ? t(DOW_LONG[new Date(nextDate + 'T12:00:00').getDay()]) : t('your next training day');
  const title = type ? t(SESSION_TITLE[type]) : '';
  void sched;
  return {
    done: log ? {
      reason: t(REASON_LABEL[log.skipReason ?? 'other']), note: log.skipNote ?? null,
      text: log.skipMode === 'drop' ? t('Skipped. Next up is your following session.') : t('{s} moved to {d}. Nothing is lost.', { s: t(SESSION_TITLE[log.sessionType]), d: nextName }),
      reasonId: log.skipReason ?? 'other',
    } : null,
    session: title, dateText: `${t(DOW_LONG[new Date(d + 'T12:00:00').getDay()])} ${prettyDate(d)}`,
    reasons: SKIP_REASONS.map((r) => ({ id: r.id, label: t(r.label), icon: r.icon })),
    moveTitle: t('Move it to {d}', { d: nextName }), moveSub: t('Nothing is lost. The rest of the week shifts by one session.'),
    dropTitle: t('Skip it this week'), dropSub: t('Go straight to the next session on {d}.', { d: nextName }),
    tomorrowLabel: tmRest ? t('Move to tomorrow') : t('Move to {d}', { d: nextName }),
    sickNote: t('Rest and drink plenty. Don’t train with a fever or chest symptoms. Your first session back will be about 10% lighter.'),
    painNote: t('Don’t train through sharp pain. Your first session back will be about 10% lighter. If it lasts more than a few days, see a doctor or physio.'),
  };
}

export function proposalVM(x: AppState['proposals'][number]) {
  return {
    id: x.id, source: x.source, label: x.source === 'weekly' ? t('WEEKLY REVIEW SUGGESTS') : t('COACH SUGGESTS'), title: x.title, why: x.why,
    evidence: x.evidence?.length ? x.evidence.map((e) => (RULE_BY_ID[e] ? t(RULE_BY_ID[e].text) : '')).join(' ') : null, status: x.status,
  };
}

// ---------------------------------------------------------------------------
// Workout
// ---------------------------------------------------------------------------
/** One line explaining a first-session weight from the setup answers. */
function startWhy(ex: Exercise, p: Profile): string {
  const f = startLoadFactors(ex, p);
  const bits = [t('{kg} kg body weight', { kg: p.weightKg }), t(p.experience === 'beginner' ? 'beginner' : p.experience === 'intermediate' ? 'intermediate' : 'advanced')];
  if (f.ageF !== 1) bits.push(t('age {a}', { a: p.age }));
  if (f.unclearedF !== 1) bits.push(t('waiting for your doctor’s OK'));
  if (f.jointF !== 1) bits.push(t('sensitive joint'));
  return t('Based on: {x}.', { x: bits.join(' · ') });
}

export function workoutVM() {
  const st = getState();
  const w = st.active;
  if (!w) return null;
  const p = st.profile!;
  const plan = buildSession(w.sessionType, { ...st, active: null }, w.date);
  const firstMain = w.exercises.findIndex((x) => plan.exercises.find((y) => y.exercise.id === x.exerciseId)?.role === 'main');
  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = w.exercises.reduce((a, e) => a + e.sets.length, 0);
  return {
    id: w.id, title: t(SESSION_TITLE[w.sessionType]), startedAt: w.startedAt, weekLabel: weekLabel(plan.week), doneSets, totalSets,
    warmupDone: !!w.warmupDone, cooldownDone: !!w.cooldownDone,
    technique: plan.week.technique, techniqueRules: plan.week.technique ? TECHNIQUE_RULES.map((r) => t(r)) : [],
    exercises: w.exercises.map((e, ei) => {
      const ex = EX_BY_ID[e.exerciseId];
      const pe = plan.exercises.find((x) => x.exercise.id === e.exerciseId);
      const status = pe?.status ?? 'first';
      const hist = historyFor(ex.id, st.workouts);
      const allDone = e.sets.every((s) => s.done);
      const badge = e.tooHeavy ? { kind: 'warn', text: t('Back to {w} · increase delayed', { w: fmtKg(e.sets.find((x) => !x.done)?.weight ?? e.target.weight) }) }
        : status === 'increase' ? { kind: 'accent', text: '↑ ' + t('Go up to {w}', { w: fmtKg(e.target.weight) }) }
          : status === 'reduce' ? { kind: 'warn', text: '↓ ' + t('Lower to {w}', { w: fmtKg(e.target.weight) }) }
            : status === 'deload' ? { kind: 'teal', text: t('Deload · lighter') }
              : status === 'pain' ? { kind: 'bad', text: t('Easy · pain last time') }
                : !hist.length ? { kind: 'plain', text: t('First time') } : { kind: 'plain', text: t('Same weight · beat your reps') };
      const cur = e.sets.find((x) => !x.done) ?? e.sets[e.sets.length - 1];
      const bar = ex.equipment.includes('ezbar') ? 10 : 20;
      const pl = ex.load.kind === 'barbell' && cur && cur.weight > bar ? platesPerSide(cur.weight, bar) : null;
      return {
        index: ei, ex: exRef(ex), kind: ex.load.kind, perHand: !!ex.load.perHand, timed: !!ex.timed,
        target: { ...e.target, restText: fmtRest(e.target.rest), weightText: fmtKg(e.target.weight) },
        summary: `${e.target.sets} × ${e.target.repLo}–${e.target.repHi}${ex.timed ? 's' : ''} · ${t('rest')} ${fmtRest(e.target.rest)} · ${t('leave {r} in reserve', { r: e.target.rir })}`,
        formTip: FORM_TIP[ex.id] ? t(FORM_TIP[ex.id]) : null,
        badge, allDone, tooHeavy: !!e.tooHeavy, pain: !!e.pain, firstTime: !hist.length,
        lastText: pe?.last ? `${t('Last time ({d})', { d: prettyDate(pe.last.date) })}: ${fmtKg(pe.last.weight)} × ${pe.last.reps.join(', ')}` : null,
        note: pe?.note || null,
        couldntLift: status === 'increase' && !e.tooHeavy && pe?.last && !allDone ? { backTo: pe.last.weight, text: t('Couldn’t lift it — go back to {w}', { w: fmtKg(pe.last.weight) }) } : null,
        warmupSets: pe?.role === 'main' && ei === firstMain && e.target.weight > 0 && !e.sets.some((x) => x.done)
          ? warmupSets(e.sets[0].weight, ex.load.kind === 'dumbbell').map((x) => `${fmtKg(x.weight)} × ${x.reps}`).join(' → ') : null,
        askWeight: !hist.length && ex.load.kind !== 'bodyweight' && !e.sets.some((s) => s.done)
          ? t('Suggested start: {w}{per}. Change it to what you actually lift — the app saves it and tells you when to go up.', { w: fmtKg(e.target.weight), per: ex.load.perHand ? t(' per dumbbell') : '' }) + ' ' + startWhy(ex, st.profile!) : null,
        weightStep: ex.load.kind === 'dumbbell' ? (e.sets[0].weight >= 10 ? 2.5 : 1) : 2.5,
        weightHeader: ex.load.kind === 'bodyweight' ? t('Extra kg') : ex.load.perHand ? t('kg / hand') : 'kg',
        plates: pl ? { label: t('Each side ({b} kg bar)', { b: bar }), text: plateText(pl.side), closest: pl.exact ? null : t('closest: {w} kg', { w: pl.loaded }) } : null,
        sets: e.sets.map((s) => ({ weight: s.weight, reps: s.reps, rir: s.rir ?? null, done: !!s.done, failed: !!s.failed })),
        dropStep: ex.load.kind !== 'bodyweight' ? [nextLoadStep(ex, cur?.weight ?? e.target.weight, -1, 1), nextLoadStep(ex, cur?.weight ?? e.target.weight, -1, 2)] : null,
      };
    }),
  };
}

const DIFF_LABEL = { easier: 'Easier', similar: 'Similar', harder: 'Harder' } as const;
/** Automatic exercise changes for the Today card: easier steps in force, and originals that came back this week. */
function smartVM(st: AppState, d: string) {
  const out: { id: string; kind: 'easier' | 'back'; title: string; text: string; undo: string | null; undoLabel: string | null }[] = [];
  for (const [slot, step] of Object.entries(st.easier ?? {})) {
    const from = EX_BY_ID[step.from], to = EX_BY_ID[step.to];
    if (!from || !to) continue;
    const n = Math.min(strongCount(st, slot, step), STRONG_NEEDED);
    out.push({
      id: slot, kind: 'easier', title: `${from.name} → ${to.name}`,
      text: t(step.reason === 'pain' ? '{from} caused pain twice, so you’re on an easier exercise for the same muscles.' : '{from} was too hard twice in a row, so you’re on an easier exercise for the same muscles.', { from: from.name }) + ' ' +
        t('It comes back by itself after {k} strong sessions on {to} — {n} of {k} done.', { k: STRONG_NEEDED, to: to.name, n }),
      undo: slot, undoLabel: t('Use {from} again', { from: from.name }),
    });
  }
  for (const ev of (st.smartLog ?? []).filter((x) => x.kind === 'back' && dayDiff(x.date, d) <= 7)) {
    const from = EX_BY_ID[ev.from], to = EX_BY_ID[ev.to];
    if (!from || !to || st.easier?.[ev.slot]) continue;
    out.push({ id: `back-${ev.slot}-${ev.date}`, kind: 'back', title: t('{to} is back', { to: to.name }), text: t('You got strong on {from}, so {to} returns to your plan. Start with clean, controlled reps.', { from: from.name, to: to.name }), undo: null, undoLabel: null });
  }
  return out;
}

export function alternativesVM(exId: string, type?: SessionType, slotKey?: string) {
  const p = getState().profile!;
  return swapChoices(exId, p, type, slotKey).slice(0, 8).map(({ ex: a, diff }) => ({ ...exRef(a), sensitive: a.avoid.some((l) => p.limitations.includes(l)), diff, diffLabel: t(DIFF_LABEL[diff]) }));
}

function kitRaw(ex: Exercise): string {
  const eq = ex.equipment;
  return eq.includes('machine') ? 'Machine' : eq.includes('cable') ? 'Cable' : eq.includes('barbell') || eq.includes('ezbar') ? 'Barbell' : eq.includes('dumbbell') ? 'Dumbbells' : eq.length === 0 || ex.load.kind === 'bodyweight' ? 'Bodyweight' : 'Other';
}
function kitLabel(ex: Exercise): string { return t(kitRaw(ex)); }

/** Swap list for exercise #ei of the workout in progress: every exercise for the same main muscles
 *  (machines, cables, dumbbells, barbells, bodyweight), easiest first; then every other exercise, for a trainer's own pick. */
export function swapForVM(ei: number) {
  const st = getState();
  const w = st.active;
  const e = w?.exercises[ei];
  if (!w || !e) return [];
  const p = st.profile!;
  const same = swapChoices(e.exerciseId, p, w.sessionType, e.slot.split('.')[1]);
  const sameIds = new Set(same.map((c) => c.ex.id));
  const inSession = new Set(w.exercises.map((x) => x.exerciseId));
  const others = Object.values(EX_BY_ID)
    .filter((x) => x.id !== e.exerciseId && !sameIds.has(x.id) && !inSession.has(x.id) && exerciseAllowed(x, p, false))
    .sort((a, b) => GROUP_ORDER.indexOf(a.primary[0]) - GROUP_ORDER.indexOf(b.primary[0]) || a.name.localeCompare(b.name));
  const ref = (a: Exercise) => ({ ...exRef(a), sensitive: a.avoid.some((l) => p.limitations.includes(l)), kit: kitLabel(a) });
  return [
    ...same.map(({ ex: a, diff }) => ({ ...ref(a), diff, diffLabel: t(DIFF_LABEL[diff]), group: 'same' })),
    ...others.map((a) => ({ ...ref(a), diff: null, diffLabel: null, group: 'other' })),
  ];
}
const GROUP_ORDER: Group[] = ['chest', 'back', 'frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];

/** InBody card on Progress: latest scan, change since the one before, and what Forma did with it. */
function inbodyVM(st: AppState) {
  const scans = st.inbody ?? [];
  const last = scans[scans.length - 1];
  const prev = scans[scans.length - 2];
  const a = analyzeInBody(st);
  const row = (label: string, v: number | undefined, unit: string, pv: number | undefined) =>
    v === undefined ? null : { label: t(label), value: `${v} ${unit}`.trim(), delta: pv !== undefined ? `${v - pv >= 0 ? '+' : ''}${Math.round((v - pv) * 10) / 10}` : null };
  return {
    has: !!last,
    date: last ? prettyDate(last.date) : null,
    rows: last ? [
      row('Weight', last.weight, 'kg', prev?.weight), row('Skeletal muscle', last.smm, 'kg', prev?.smm),
      row('Body fat', last.fatKg, 'kg', prev?.fatKg), row('Body fat %', last.fatPct, '%', prev?.fatPct),
      row('Visceral fat level', last.visceral, '', prev?.visceral),
    ].filter(Boolean) : [],
    lines: a.lines,
    history: [...scans].reverse().map((x) => ({ id: x.id, date: prettyDate(x.date), text: [x.smm && `${t('Muscle')} ${x.smm} kg`, x.fatPct && `${t('Fat')} ${x.fatPct}%`].filter(Boolean).join(' · ') })),
    tips: t('For comparable scans: morning, before eating or drinking much, after the toilet, not after training — same machine every 8–12 weeks.'),
  };
}

export const parseInBodyVM = (lines: string[]) => parseInBody(lines);

/** What to ask after the workout: the main muscles trained (with their soreness question only if trained before). */
export function finishVM() {
  const st = getState();
  const w = st.active;
  if (!w) return null;
  const groups = musclesToCheck(w);
  const before = (g: Group) => st.workouts.some((x) => !x.skipped && x.exercises.some((e) => EX_BY_ID[e.exerciseId]?.primary[0] === g && e.sets.some((s) => s.done)));
  const wk = weekInfo(st, st.profile!, w.date);
  const learning = st.profile!.experience === 'beginner' && wk.week <= 2;
  return {
    doneSets: w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0),
    muscles: groups.map((g) => ({ group: g, label: t(GROUP_LABEL[g]), askSoreness: before(g) })),
    note: wk.isDeload ? t('Deload week: your answers are saved, and the plan adjusts again from next week.')
      : learning ? t('Learning weeks: your answers are saved; set changes start in week 3.') : t('Your answers set next session’s sets for each muscle.'),
    joints: (['shoulder', 'elbow', 'wrist', 'lowerBack', 'knee', 'hip'] as Limitation[]).map((j) => ({ id: j, label: t(JOINT_LABEL[j]) })),
  };
}

export function summaryVM(id: string, changes: { group: Group; delta: number }[], joints: Limitation[]) {
  const st = getState();
  const saved = st.workouts.find((x) => x.id === id);
  if (!saved) return null;
  const done = saved.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const vol = saved.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).reduce((b, s) => b + s.weight * s.reps, 0), 0);
  const prs = prsInWorkout(saved, st.workouts);
  const next = buildSession(saved.sessionType, { ...st, active: null }, saved.date).exercises.filter((x) => saved.exercises.some((e) => e.exerciseId === x.exercise.id && e.sets.some((s) => s.done)));
  const repeated = joints.filter((j) => (st.joints ?? []).filter((r) => r.joint === j && dayDiff(r.date, saved.date) < 14).length >= 2 && !st.profile!.limitations.includes(j));
  return {
    stats: t('{s} sets · {v} kg total volume · {m} min', { s: done, v: Math.round(vol), m: Math.max(1, Math.round(((saved.finishedAt ?? Date.now()) - saved.startedAt) / 60000)) }),
    prs: prs.map((pid) => `${EX_BY_ID[pid].name} — ${t('est. max')} ${Math.round(Math.max(...saved.exercises.find((e) => e.exerciseId === pid)!.sets.filter((s) => s.done).map((s) => e1rm(s.weight, s.reps))))} kg`),
    changes: [
      ...changes.map((c) => (c.delta > 0 ? t('{m}: +{n} set next time — you recovered well', { m: t(GROUP_LABEL[c.group]), n: c.delta }) : t('{m}: −{n} set next time — more recovery needed', { m: t(GROUP_LABEL[c.group]), n: -c.delta }))),
      ...joints.map((j) => t('{j}: lifts that load it are ~10% lighter for 10 days', { j: t(JOINT_LABEL[j]) })),
    ],
    sensitive: repeated.map((j) => ({ id: j, text: t('{j} hurt twice in 2 weeks. Mark it as a sensitive area so Forma picks gentler exercises?', { j: t(JOINT_LABEL[j]) }) })),
    next: next.map((x) => ({ name: x.exercise.name, status: x.status, text: `${x.status === 'increase' ? '↑ ' : x.status === 'reduce' ? '↓ ' : ''}${fmtKg(x.weight)} × ${x.repTargets.join('/')}`, adj: x.adj ?? 0 })),
  };
}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------
export function planVM(sel: SessionType | null, weekOffset: number) {
  const st = getState();
  const p = st.profile!;
  const d = today();
  const split = effectiveSplit(p);
  const rec = recommendSplit(p);
  const seq = sequenceFor(split, p.trainingDays.length);
  const type = sel && seq.includes(sel) ? sel : seq[st.seq % seq.length];
  const session = buildSession(type, { ...st, active: null }, d);
  const vol = weeklyVolume(st, d);
  const wk = weekInfo(st, p, d);
  return {
    split: t(SPLIT_TITLE[split]), splitId: split,
    sub: t('{n} days a week · each muscle about {f}× a week', { n: p.trainingDays.length, f: perMuscleFrequency(split, p.trainingDays.length) }),
    weekLabel: weekLabel(wk),
    rec: { title: t(rec.title), isCurrent: split === rec.split, reasons: rec.reasons.map((r) => t(r)) },
    splitPref: p.splitPref,
    splits: (['recommended', 'upperLower', 'ppl', 'fullBody'] as const).map((sp) => ({ id: sp, label: sp === 'recommended' ? t('Recommended') : t(SPLIT_TITLE[sp]) })),
    pplNote: split === 'ppl' && p.trainingDays.length < 6 ? t('PPL on {n} days rotates Push → Pull → Legs across your days, so each muscle gets ~{f}× a week. Accessories get one extra set to make up for it.', { n: p.trainingDays.length, f: perMuscleFrequency('ppl', p.trainingDays.length) }) : null,
    days: schedVM(st, addDays(d, weekOffset * 7), d),
    sessions: seq.map((s) => ({ id: s, label: t(SESSION_TITLE[s]) })),
    selected: type,
    session: { title: t(session.title), focus: t(SESSION_FOCUS[type]), minutes: session.minutes, exercises: session.exercises.map(plannedVM) },
    volume: (Object.keys(vol) as Group[]).filter((g) => vol[g] > 0).map((g) => ({ group: g, label: t(GROUP_LABEL[g]), sets: vol[g] })),
    volumeNote: t(RULE_BY_ID.volume.text) + (p.experience === 'beginner' ? ' ' + t('Beginners grow well on the lower end — volume increases as you progress.') : ''),
    started: t('Program started {d}.', { d: prettyDate(st.programStart) }),
    trainingDays: daysVM(st),
  };
}

// ---------------------------------------------------------------------------
// Body map: weekly sets per muscle (done this week vs plan vs target)
// ---------------------------------------------------------------------------
const TARGET: Record<Group, number> = { chest: 10, back: 10, frontDelts: 4, sideDelts: 10, rearDelts: 6, biceps: 10, triceps: 10, quads: 10, hamstrings: 10, glutes: 8, calves: 6, abs: 6 };
export function bodyMapVM() {
  const st = getState();
  const d = today();
  const ws = startOfWeek(d);
  const done = Object.fromEntries(Object.keys(TARGET).map((g) => [g, 0])) as Record<Group, number>;
  for (const w of st.workouts) {
    if (w.skipped || w.date < ws || w.date > d) continue;
    for (const e of w.exercises) {
      const ex = EX_BY_ID[e.exerciseId]; if (!ex) continue;
      const n = e.sets.filter((s) => s.done).length;
      for (const g of ex.primary) done[g] += n;
      for (const g of ex.secondary) done[g] += n * 0.5;
    }
  }
  const plan = weeklyVolume(st, d);
  const adj = st.setAdj?.adj ?? {};
  return {
    title: t('This week’s training'),
    legend: [t('Not yet'), t('Started'), t('On target')],
    muscles: (Object.keys(TARGET) as Group[]).map((g) => ({
      group: g, label: t(GROUP_LABEL[g]), done: round1(done[g]), planned: plan[g], target: TARGET[g],
      level: Math.min(1, done[g] / TARGET[g]), adj: adj[g] ?? 0,
      text: t('{d} of {p} planned sets · target {t}+', { d: round1(done[g]), p: plan[g], t: TARGET[g] }),
    })),
  };
}

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------
export function nutritionVM() {
  const st = getState();
  const p = st.profile!;
  const tg = targets(p);
  const d = today();
  const ws = startOfWeek(d);
  const days = Array.from({ length: 7 }, (_, i) => { const date = addDays(ws, i); const dow = new Date(date + 'T12:00:00').getDay(); return { date, dow, label: date }; });
  const week = buildWeek(p, tg, days);
  const grocery = groceryList(week);
  const mealLabel = (k: string) => (k === 'shake' ? t('After the gym') : t(k === 'breakfast' ? 'Breakfast' : k === 'lunch' ? 'Lunch' : k === 'dinner' ? 'Dinner' : 'Snack'));
  return {
    eyebrow: t(GOAL_INFO[p.goal].label),
    todayIndex: Math.max(0, days.findIndex((x) => x.date === d)),
    targets: { kcal: tg.kcal, p: tg.p, c: tg.c, f: tg.f, fiber: tg.fiber, water: tg.waterL, lines: tg.lines, pace: t('Target pace: {r}', { r: t(GOAL_INFO[p.goal].rate) }) },
    days: week.map((w, i) => ({
      dow: dowShort(days[i].dow), training: w.training, label: w.training ? t('Training day') : t('Rest day'),
      totals: w.totals,
      meals: w.meals.map((m) => ({
        kind: m.kind, label: mealLabel(m.kind), title: t(m.title),
        kcal: Math.round(m.items.reduce((a, i) => a + macrosOf(i.food, i.g).kcal, 0)), protein: Math.round(m.items.reduce((a, i) => a + macrosOf(i.food, i.g).p, 0)),
        items: m.items.filter((i) => i.g > 0).map((it) => ({
          food: it.food, g: it.g, name: t(FOOD_BY_ID[it.food].name), kcal: Math.round(macrosOf(it.food, it.g).kcal),
          detail: portionLabel(it.food, it.g) + (it.swappedFrom ? ' · ' + t('instead of {f}', { f: t(FOOD_BY_ID[it.swappedFrom].name) }) : '') + (FOOD_BY_ID[it.food].lactose === 'low' && p.lactoseFree ? ' · ' + t('small amount of lactose') : ''),
        })),
      })),
    })),
    notes: lactoseNotes(p, week).map((n) => t(n)),
    evidence: [t(RULE_BY_ID.bmr.text), t(RULE_BY_ID.protein.text), t(p.goal === 'fatLoss' ? RULE_BY_ID.lossRate.text : RULE_BY_ID.gainRate.text), t(RULE_BY_ID.fat.text), ...(p.shake.enabled ? [t(RULE_BY_ID.creatine.text)] : []), ...(p.lactoseFree ? [t(RULE_BY_ID.lactose.text)] : [])],
    excluded: p.excludedFoods.map((f) => ({ id: f, name: t(FOOD_BY_ID[f]?.name ?? f) })),
    lactoseFree: p.lactoseFree, mealsPerDay: p.mealsPerDay,
    grocery: [...new Set(grocery.map((g) => g.aisle))].map((aisle) => ({ aisle: t(aisle), items: grocery.filter((g) => g.aisle === aisle).map((g) => ({ food: g.food, name: t(FOOD_BY_ID[g.food].name), label: g.label })) })),
  };
}

export function foodVM(id: string, g: number) {
  const p = getState().profile!;
  const f = FOOD_BY_ID[id];
  const m = macrosOf(id, g);
  return {
    id, name: t(f.name), pills: [portionLabel(id, g), `${Math.round(m.kcal)} kcal`, `P ${Math.round(m.p)}g`, `C ${Math.round(m.c)}g`, `F ${Math.round(m.f)}g`],
    alts: alternatives(id, g, p).map((a) => ({ id: a.id, name: t(FOOD_BY_ID[a.id].name), detail: `${portionLabel(a.id, a.grams)} · ${a.kcalDiff >= 0 ? '+' : ''}${a.kcalDiff} kcal` })),
    swapped: !!p.foodSwaps[id],
  };
}

export function shakeVM(items?: { foodId: string; grams: number }[]) {
  const p = getState().profile!;
  const its = items ?? p.shake.items;
  const tot = its.reduce((a, i) => { const m = macrosOf(i.foodId, i.grams); return { kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }; }, { kcal: 0, p: 0, c: 0, f: 0 });
  const addable = FOODS.filter((f) => !its.some((i) => i.foodId === f.id) && (f.role === 'fruit' || f.role === 'dairy' || f.role === 'sweet' || f.id === 'pb' || f.id === 'oats' || f.id === 'almonds' || f.id === 'nitrotech') && foodAllowed(f, p));
  return {
    pills: [`${Math.round(tot.kcal)} kcal`, `P ${Math.round(tot.p)}g`, `C ${Math.round(tot.c)}g`, `F ${Math.round(tot.f)}g`],
    items: its.map((it) => { const f = FOOD_BY_ID[it.foodId]; return { foodId: it.foodId, grams: it.grams, name: t(f.name), detail: portionLabel(it.foodId, it.grams), step: f.piece ? f.piece.g / (f.piece.g > 40 ? 2 : 1) : 10 }; }),
    addable: addable.slice(0, 6).map((f) => ({ foodId: f.id, name: t(f.name), grams: f.piece?.g ?? 100 })),
  };
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------
export function progressVM() {
  const st = getState();
  const p = st.profile!;
  const trend = weightTrend(st);
  const prs = personalRecords(st.workouts);
  const done = st.workouts.filter((w) => w.finishedAt && !w.skipped).sort((a, b) => (a.date < b.date ? 1 : -1));
  const mainLifts = [...new Set(done.flatMap((w) => w.exercises.map((e) => e.exerciseId)).filter((id) => EX_BY_ID[id]?.compound))];
  const tg = targets(p);
  const first = trend[0], last = trend[trend.length - 1];
  const plan = sequenceFor(effectiveSplit(p), p.trainingDays.length).flatMap((tp) => buildSession(tp, { ...st, active: null }, today()).exercises);
  const uniq = plan.filter((e, i) => plan.findIndex((x) => x.exercise.id === e.exercise.id) === i);
  return {
    inbody: inbodyVM(st),
    body: {
      current: last ? last.kg : p.weightKg, avg: last ? last.avg : null, since: first && last ? round1(last.avg - first.avg) : null,
      trend: trend.map((x) => ({ date: x.date, kg: x.kg, avg: x.avg })),
      note: t('Solid line = 7-day average (what matters). Dotted = daily weigh-ins.') + ' ' + t('Target pace: {r}%/week.', { r: `${tg.weeklyRate[0]} – ${tg.weeklyRate[1]}` }),
      measures: st.measures.slice(-5).reverse().map((m) => ({ date: prettyDate(m.date), text: [m.chest && `${t('Chest')} ${m.chest}`, m.arm && `${t('Arm')} ${m.arm}`, m.waist && `${t('Waist')} ${m.waist}`, m.thigh && `${t('Thigh')} ${m.thigh}`].filter(Boolean).join(' · ') + ' cm' })),
      lastMeasure: st.measures[st.measures.length - 1] ?? null,
      reviews: [...st.reviews].reverse().slice(0, 4).map((r) => ({ id: r.id, title: t('Week of {d}', { d: prettyDate(r.weekStart) }), summary: r.summary, proposals: st.proposals.filter((x) => r.proposalIds.includes(x.id)).map(proposalVM) })),
    },
    strength: {
      weights: uniq.map((e) => ({
        id: e.exercise.id, name: e.exercise.name, status: e.status,
        text: e.weight > 0 || (e.last && e.last.weight > 0) ? `${e.last ? `${fmtKg(e.last.weight)} → ` : ''}${fmtKg(e.weight)}${e.status === 'increase' ? ' ↑' : e.status === 'reduce' ? ' ↓' : ''}` : t('Bodyweight') + (e.status === 'increase' ? ' · ' + t('add reps') : ''),
      })),
      lifts: mainLifts.map((id) => { const pr = prs[id]; return { id, name: EX_BY_ID[id].name, pr: pr ? `PR ${fmtKg(pr.bestWeight)} × ${pr.bestWeightReps}` : null, e1rm: pr ? Math.round(pr.bestE1rm) : null, points: strengthTrend(st, id).map((x) => ({ date: x.date, y: x.e1rm })) }; }),
    },
    history: {
      workouts: done.length, sets: done.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.filter((s) => s.done).length, 0), 0), exercises: Object.keys(prs).length,
      items: done.slice(0, 60).map((w) => ({
        id: w.id, title: t(SESSION_TITLE[w.sessionType]), meta: `${prettyDate(w.date)} · ${Math.round(((w.finishedAt ?? w.startedAt) - w.startedAt) / 60000)} ${t('min')}`,
        rows: w.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => ({ name: EX_BY_ID[e.exerciseId]?.name ?? e.exerciseId, sets: e.sets.filter((s) => s.done).map((s) => `${s.weight || 'BW'}×${s.reps}${s.failed ? '✗' : ''}`).join('  ') })),
      })),
    },
  };
}

export function photosVM() {
  const st = getState();
  const d = today();
  const sets = sortedSets(st);
  const ps = photoStatus(st, d);
  const groups: { month: string; items: unknown[] }[] = [];
  for (const s of [...sets].reverse()) {
    const m = monthYear(s.date);
    const item = { id: s.id, date: s.date, dateText: longDate(s.date), short: prettyDate(s.date), weight: s.weight ?? null, shots: s.shots };
    const g = groups.find((x) => x.month === m); if (g) g.items.push(item); else groups.push({ month: m, items: [item] });
  }
  return {
    status: {
      due: ps.due, first: ps.first,
      title: ps.first ? t('Take your starting photos') : ps.due ? t('Photo day') : t('Next photos {d}', { d: prettyDate(ps.nextDate) }),
      text: ps.first ? t('The scale hides muscle gain. Photos every 4 weeks show it — in 3 months you’ll be glad you have day one.')
        : ps.due ? t('It’s been {n} days since your last photos. Front, side and back — 2 minutes.', { n: ps.daysSince ?? 0 })
          : (ps.daysSince ?? 0) <= 0 ? t('Every 4 weeks. Last photos: today.') : t('Every 4 weeks. Last: {d} ({n} days ago).', { d: prettyDate(ps.last!.date), n: ps.daysSince ?? 0 }),
      nextDate: ps.nextDate,
    },
    sets: sets.map((s) => ({ id: s.id, date: s.date, dateText: longDate(s.date), short: prettyDate(s.date), weight: s.weight ?? null, shots: s.shots, measures: measuresNear(st, s.date) ?? null })),
    groups,
    poses: POSES.map((p) => ({ id: p, label: t(p === 'front' ? 'Front' : p === 'side' ? 'Side' : 'Back') })),
  };
}
export const photoWeight = (date: string) => weightNear(getState(), date) ?? null;

// ---------------------------------------------------------------------------
// Exercise detail, routines, coach, settings
// ---------------------------------------------------------------------------
function listJoin(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return xs.slice(0, -1).join(', ') + ' ' + t('and') + ' ' + xs[xs.length - 1];
}

export function exerciseVM(id: string, type?: SessionType, slotKey?: string) {
  const st = getState();
  const ex = EX_BY_ID[id];
  const p = st.profile!;
  const tx = exText(ex);
  const hist = historyFor(ex.id, st.workouts).slice(0, 6);
  return {
    ...exRef(ex), eyebrow: `${t(ex.compound ? 'Compound' : 'Isolation')} · ${t(['', 'Beginner-friendly', 'Intermediate', 'Advanced technique'][ex.level])}`,
    secondary: tx.secondary, setup: tx.setup, steps: tx.steps, breathing: tx.breathing, rom: tx.rom, mistakes: tx.mistakes, safety: tx.safety,
    warning: ex.avoid.some((l) => p.limitations.includes(l)) ? t('This exercise often bothers an area you marked as sensitive. Use light weight and a pain-free range, or swap it.') : null,
    video: { yt: ex.video.yt, start: ex.video.start ?? 0, end: ex.video.end ?? null, short: !!ex.video.short, credit: t('Demo by {src} · plays in the app and loops until you stop it.', { src: ex.video.source }) },
    highlight: ex.highlight,
    formTip: FORM_TIP[ex.id] ? t(FORM_TIP[ex.id]) : null,
    musclesIntro: ex.secondary.length
      ? t('This exercise mainly builds your {main}. Your {help} help out.', { main: listJoin(ex.primary.map((g) => t(GROUP_LABEL[g]).toLowerCase())), help: listJoin(ex.secondary.map((g) => t(GROUP_LABEL[g]).toLowerCase())) })
      : t('This exercise mainly builds your {main}.', { main: listJoin(ex.primary.map((g) => t(GROUP_LABEL[g]).toLowerCase())) }),
    muscles: [...ex.primary.map((g) => [g, 'main'] as const), ...ex.secondary.filter((g) => !ex.primary.includes(g)).map((g) => [g, 'helper'] as const)]
      .map(([g, role]) => ({ group: g, label: t(GROUP_LABEL[g]), role, roleLabel: t(role === 'main' ? 'Main muscle' : 'Helper'), location: t(MUSCLE_INFO[g].where), job: t(MUSCLE_INFO[g].job), look: t(MUSCLE_INFO[g].look) })),
    history: hist.map((h) => ({ date: prettyDate(h.date), sets: h.log.sets.filter((s) => s.done).map((s) => `${s.weight || 'BW'}×${s.reps}`).join('  ') })),
    trend: strengthTrend(st, ex.id).map((x) => ({ date: x.date, y: x.e1rm })),
    alts: ex.catalog ? [] : alternativesVM(ex.id, type, slotKey).slice(0, 5),
    catalog: !!ex.catalog,
    photos: ex.photos ?? [],
    addTo: sessionChoices(p).map((tp) => ({ id: tp, label: t(SESSION_TITLE[tp]) })),
    inPlan: sessionChoices(p).filter((tp) => st.extras?.[tp]?.includes(ex.id)),
  };
}

/** The session types in the current plan (Upper A, Lower A, …) */
function sessionChoices(p: Profile): SessionType[] {
  return [...new Set(sequenceFor(effectiveSplit(p), p.trainingDays.length))];
}

/** The whole exercise library for search: curated first, then the full catalog. */
export function libraryVM() {
  const p = getState().profile;
  const all = Object.values(EX_BY_ID).sort((a, b) => Number(!!a.catalog) - Number(!!b.catalog) || a.name.localeCompare(b.name));
  return {
    groups: GROUP_ORDER.map((g) => ({ id: g, label: t(GROUP_LABEL[g]) })),
    kits: ['Machine', 'Cable', 'Dumbbells', 'Barbell', 'Bodyweight', 'Other'].map((k) => ({ id: k, label: t(k) })),
    items: all.map((e) => ({
      id: e.id, name: e.name, anim: e.anim, primary: exText(e).primary, group: e.primary[0], kit: kitRaw(e), kitLabel: kitLabel(e),
      curated: !e.catalog, blocked: !!p?.blockedExercises?.includes(e.id),
    })),
  };
}

function routineVM(r: Routine) {
  return {
    kind: r.kind, title: t(r.title),
    eyebrow: r.kind === 'warmup' ? t('Before you lift') : r.kind === 'posture' ? t('Rest-day routine') : t('After your workout'),
    video: { yt: r.video.yt, title: r.video.title }, why: r.why ? t(r.why) : null,
    moves: r.moves.map((m) => ({ id: m.id, name: t(m.name), anim: m.anim, dose: t(m.dose), seconds: m.seconds, cue: t(m.cue), highlight: m.highlight })),
    doneLabel: r.kind === 'warmup' ? t('Warm-up done — start lifting') : r.kind === 'posture' ? t('Done') : t('Done stretching'),
  };
}
export function routineByKind(kind: 'warmup' | 'cooldown' | 'posture', type?: SessionType) {
  const st = getState();
  const p = st.profile!;
  const ro = routineOpts(p);
  const ty = type ?? st.active?.sessionType ?? st.workouts[st.workouts.length - 1]?.sessionType ?? sequenceFor(effectiveSplit(p), p.trainingDays.length)[0];
  return routineVM(kind === 'posture' ? postureRoutine() : kind === 'warmup' ? warmup(ty, ro) : cooldown(ty, ro));
}

export function coachVM() {
  const st = getState();
  return {
    chat: st.chat.map((m) => ({ role: m.role, text: m.text, proposals: (m.proposals ?? []).map((id) => st.proposals.find((x) => x.id === id)).filter(Boolean).map((x) => proposalVM(x!)) })),
    quick: QUICK_QUESTIONS.map((x) => t(x)),
  };
}

export function settingsVM() {
  const st = getState();
  const p = st.profile!;
  return {
    theme: st.theme, lang: st.lang, media: st.media,
    name: p.name, body: `${p.heightCm} cm · ${p.weightKg} kg · ${p.age}`,
    level: t(p.experience === 'beginner' ? 'Beginner' : p.experience === 'intermediate' ? 'Intermediate' : 'Advanced'),
    days: [...p.trainingDays].sort((a, b) => ((a - p.weekStartsOn + 7) % 7) - ((b - p.weekStartsOn + 7) % 7)).map((d) => dowShort(d)).join(' · '),
    session: `${p.sessionMinutes} ${t('min')}`, calorieAdjust: p.calorieAdjust, weekStartsOn: p.weekStartsOn, smartSteps: p.smartSteps !== false, blocked: (p.blockedExercises ?? []).filter((id) => EX_BY_ID[id]).map((id) => ({ id, label: EX_BY_ID[id].name })),
    sources: SOURCES.map((s) => s.cite),
  };
}

/** Everything static the native app needs: translations, exercise animations, muscle names. */
export function staticData() {
  return {
    groups: Object.fromEntries(Object.entries(GROUP_LABEL).map(([k, v]) => [k, t(v)])),
    joints: Object.fromEntries(Object.entries(JOINT_LABEL).map(([k, v]) => [k, t(v)])),
    list: (xs: string[]) => list(xs),
  };
}
export type { Profile, WorkoutLog };

// ---------------------------------------------------------------------------
// Onboarding / profile editor: option lists (translated) + live recommendation for the profile being edited
// ---------------------------------------------------------------------------
import { ACTIVITY } from '../engine/nutrition';
import { ALL_GYM, defaultHealth, defaultProfile } from '../state/defaults';
import { DEFAULT_SHAKE } from '../data/foods';
import { weekOrder } from '../engine/dates';
export function onboardingVM(edit?: Profile) {
  const base = edit ?? getState().profile ?? defaultProfile();
  const p: Profile = { ...base, health: { ...defaultHealth(), ...base.health } };
  const rec = recommendSplit(p);
  const bmi = Math.round((p.weightKg / Math.pow(p.heightCm / 100, 2)) * 10) / 10;
  const under = bmi < 18.5, over = bmi >= 25;
  const opt = (id: string, label: string, hint?: string) => ({ id, label: t(label), hint: hint ? t(hint) : null });
  return {
    profile: p,
    hasProfile: !!getState().profile,
    lang: getState().lang,
    bmiText: `BMI ${bmi}` + (under ? ' · ' + t('below the healthy range (18.5–25) — gaining weight is recommended') : over ? ' · ' + t('above 25') : ' · ' + t('healthy range')),
    gainHint: under ? { title: t('My recommendation: Gain weight'), text: t('Your BMI is {bmi}, under the healthy 18.5–25 range. A calorie surplus plus lifting will add muscle and healthy weight.', { bmi }) } : null,
    experienceText: p.experience === 'beginner' ? t('Less than ~1 year of consistent lifting. You’ll get technique-friendly exercises and fast progress.') : p.experience === 'intermediate' ? t('1–3 years of consistent training; progress comes slower and needs more volume.') : t('3+ years, close to your genetic potential; needs more volume and careful fatigue management.'),
    rec: { title: t(rec.title), reasons: rec.reasons.map((r) => t(r)) },
    splits: (['recommended', 'upperLower', 'ppl', 'fullBody'] as const).map((sp) => ({ id: sp, label: sp === 'recommended' ? t('Use the recommendation ({s})', { s: t(rec.title) }) : t(SPLIT_TITLE[sp]) })),
    goals: (Object.keys(GOAL_INFO) as (keyof typeof GOAL_INFO)[]).map((g) => ({ id: g, label: t(GOAL_INFO[g].label), hint: `${t(GOAL_INFO[g].desc)} · ${t(GOAL_INFO[g].rate)}` })),
    activities: (Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[]).map((a) => opt(a, ACTIVITY[a].label, ACTIVITY[a].hint)),
    days: weekOrder().map((d) => ({ id: d, label: dowShort(d) })),
    equipment: [
      { id: 'gym', label: t('Full gym'), items: [...ALL_GYM] },
      { id: 'home', label: t('Home: dumbbells + bench'), items: ['dumbbell', 'bench', 'band', 'box', 'pullupBar'] },
      { id: 'bw', label: t('Bodyweight only'), items: ['band', 'pullupBar'] },
    ],
    limits: (['shoulder', 'knee', 'lowerBack', 'wrist', 'elbow', 'hip'] as const).map((l) => opt(l, JOINT_LABEL[l])),
    meds: [
      { id: 'betaBlocker', label: t('Beta-blocker for heart rate or blood pressure'), hint: 'e.g. Inderal (propranolol), Concor (bisoprolol), Tenormin (atenolol)' },
      opt('bpOther', 'Other blood-pressure medicine'), opt('asthma', 'Asthma inhaler'), opt('diabetes', 'Diabetes medicine or insulin'), opt('other', 'Something else'),
    ],
    screening: [
      opt('heart', 'A doctor has said I have a heart condition or high blood pressure'), opt('chestPain', 'I get chest pain or pressure during activity'),
      opt('dizzy', 'I lose balance from dizziness, or I have fainted in the last year'), opt('doctorLimit', 'A doctor told me to only do supervised or limited exercise'),
    ],
    posture: [
      opt('roundShoulders', 'Rounded shoulders', 'Shoulders sit forward; knuckles face forward when arms hang'),
      opt('forwardHead', 'Head pokes forward', 'Ears in front of the shoulders from the side'), opt('deskJob', 'I sit 6+ hours a day', 'Desk, car or phone time'),
    ],
    priority: (['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'abs'] as const).map((x) => opt(x, x === 'chest' ? 'Chest' : x === 'back' ? 'Back' : x === 'shoulders' ? 'Shoulders' : x === 'arms' ? 'Arms' : x === 'legs' ? 'Legs' : x === 'glutes' ? 'Glutes' : 'Abs')),
    shakeText: (p.shake.items.length ? p.shake.items : DEFAULT_SHAKE).map((i) => t(FOOD_BY_ID[i.foodId].name)).join(' · ') + ' — ' + t('edit amounts later in Nutrition.'),
    defaultShake: DEFAULT_SHAKE,
  };
}

/** Small header info the app needs on every change (language, theme, whether a workout is running). */
export function metaVM() {
  const st = getState();
  return { lang: st.lang, theme: st.theme, media: st.media, hasProfile: !!st.profile, active: !!st.active, version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : '0' };
}

// Built-in coach: answers common questions from the user's own data. No AI, works offline.
import { EXERCISES, EX_BY_ID, type Exercise, type Limitation } from '../data/exercises';
import { FOODS } from '../data/foods';
import { RULE_BY_ID } from '../data/knowledge';
import type { AppState, Proposal } from '../types';
import { addDays, DOW_LONG, isoDate, prettyDate, startOfWeek, weekOrder } from './dates';
import { bestSubstitute, GOAL_INFO, targets } from './nutrition';
import {
  alternativesFor, buildSession, effectiveSplit, nextSessionType, recommendSplit, SESSION_TITLE, sequenceFor, SPLIT_TITLE, weekSchedule,
} from './program';
import { historyFor, progressionFor } from './progression';
import { avgWeight } from './review';
import { t, list } from '../i18n';
import { healthNotes } from './health';
import { hasPostureWork } from './program';

export interface CoachReply { text: string; proposals: Proposal[]; fallback?: boolean }

const uid = () => Math.random().toString(36).slice(2, 10);
const prop = (title: string, why: string, action: Proposal['action']): Proposal => ({ id: uid(), createdAt: isoDate(), title, why, action, status: 'pending', source: 'coach' });

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, 'يوم': 1, 'يومين': 2, 'تلات': 3, 'ثلاث': 3, 'تلاته': 3, 'ثلاثة': 3, 'اربع': 4, 'أربع': 4, 'اربعه': 4, 'خمس': 5, 'ست': 6, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6 };
const PARTS: [RegExp, Limitation][] = [[/shoulder|كتف/, 'shoulder'], [/knee|ركب/, 'knee'], [/lower back|back pain|my back|ضهر|ظهر/, 'lowerBack'], [/wrist|رسغ|معصم/, 'wrist'], [/elbow|كوع/, 'elbow'], [/hip|حوض|ورك/, 'hip']];

function findExercise(q: string): Exercise | undefined {
  const t = q.toLowerCase();
  const aliases: [string, string][] = [['bench', 'bench-press'], ['squat', 'back-squat'], ['deadlift', 'deadlift'], ['rdl', 'rdl'], ['romanian', 'rdl'], ['ohp', 'ohp'], ['overhead press', 'ohp'], ['shoulder press', 'db-shoulder-press'], ['row', 'barbell-row'], ['pulldown', 'lat-pulldown'], ['pull-up', 'pull-up'], ['pull up', 'pull-up'], ['pullup', 'pull-up'], ['chin', 'chin-up'], ['curl', 'db-curl'], ['lateral', 'lateral-raise'], ['leg press', 'leg-press'], ['lunge', 'walking-lunge'], ['hip thrust', 'hip-thrust'], ['dip', 'dips'], ['push-up', 'push-up'], ['pushup', 'push-up'], ['pushdown', 'triceps-pushdown'], ['skull', 'skull-crusher'], ['fly', 'cable-fly'], ['face pull', 'face-pull'], ['calf', 'standing-calf-raise'], ['leg curl', 'leg-curl-seated'], ['leg extension', 'leg-extension'],
    // Egyptian Arabic gym words
    ['بنش', 'bench-press'], ['تجميع', 'bench-press'], ['سكوات', 'back-squat'], ['سكوت', 'back-squat'], ['ديدليفت', 'deadlift'], ['ديد ليفت', 'deadlift'], ['رومانيان', 'rdl'], ['شولدر', 'db-shoulder-press'], ['رفرفة', 'lateral-raise'], ['جانبي', 'lateral-raise'], ['بول داون', 'lat-pulldown'], ['عقلة', 'pull-up'], ['ترددي', 'barbell-row'], ['بايسبس', 'db-curl'], ['ترايسبس', 'triceps-pushdown'], ['ليج برس', 'leg-press'], ['دفع رجل', 'leg-press'], ['طعن', 'walking-lunge'], ['لانج', 'walking-lunge'], ['هيب ثرست', 'hip-thrust'], ['متوازي', 'dips'], ['ديبس', 'dips'], ['فلاي', 'cable-fly'], ['فيس بول', 'face-pull'], ['سمانة', 'standing-calf-raise'], ['ليج كيرل', 'leg-curl-seated'], ['ليج اكستنشن', 'leg-extension'], ['رفرفه', 'lateral-raise']];
  // longest exact name match first
  const byName = [...EXERCISES].sort((a, b) => b.name.length - a.name.length).find((e) => t.includes(e.name.toLowerCase()));
  if (byName) return byName;
  for (const [k, id] of [...aliases].sort((a, b) => b[0].length - a[0].length)) if (t.includes(k)) return EX_BY_ID[id];
  return undefined;
}

// Prefer the variant the user is actually doing (e.g. "squat" -> goblet squat if that's in their plan)
function resolveForUser(ex: Exercise | undefined, state: AppState, today: string): Exercise | undefined {
  if (!ex) return ex;
  const planIds = new Set(sequenceFor(effectiveSplit(state.profile!), state.profile!.trainingDays.length).flatMap((t) => buildSession(t, state, today).exercises.map((e) => e.exercise.id)));
  if (planIds.has(ex.id)) return ex;
  const same = [...planIds].map((i) => EX_BY_ID[i]).find((e) => e.pattern === ex.pattern && e.anim.split('-')[0] === ex.anim.split('-')[0]);
  return same ?? ex;
}

export const QUICK_QUESTIONS = [
  'I only have 3 days available this week. Reorganize my workouts.',
  'This exercise hurts my shoulder. Give me an alternative.',
  "I haven't gained weight in three weeks. Analyze my nutrition and progress.",
  'Should I increase the weight on my bench press?',
  'I missed leg day. How should I adjust my schedule?',
  'Why was this training split chosen for me?',
  'How do I fix rounded shoulders?',
  'I take Inderal. How should I train?',
];

export function answer(qRaw: string, state: AppState, today = isoDate()): CoachReply {
  const q = qRaw.replace(/[’‘`]/g, "'").toLowerCase().trim();
  const p = state.profile!;
  const split = effectiveSplit(p);

  // 0) safety first: warning signs during exercise
  if (/(chest pain|chest hurts|faint|passed out|blacked out|dizz|ألم في صدري|صدري بيوجع|وجع في صدري|دوخ|دايخ|اغمى|أغمى)/.test(q)) {
    return { text: t('Stop training now and sit down. Chest pain, fainting or strong dizziness during exercise need a doctor before your next workout — if the chest pain is severe or doesn’t ease with rest, call emergency services (123 in Egypt).'), proposals: [] };
  }
  // 0b) heart-rate medicine
  if (/(inderal|propranolol|beta.?blocker|heart rate|pulse|bpm|انديرال|اندرال|إندرال|بروبرانولول|نبض|ضربات القلب|دوا القلب|دواء القلب)/.test(q)) {
    const note = healthNotes(p).find((n) => n.id === 'beta');
    const lines = note ? note.lines.map((l) => '• ' + t(l)) : [
      '• ' + t('Beta-blockers such as Inderal keep your heart rate lower during exercise, so heart-rate zones don’t work. Judge effort by reps in reserve and the talk test instead.'),
      '• ' + t('If you take one, add it in Settings → Health, medicine & posture so Forma lengthens your warm-up.'),
    ];
    return { text: lines.join('\n') + '\n\n' + t('Your doctor knows your heart best — ask them before changing anything about the medicine.'), proposals: [] };
  }
  // 0c) posture
  if (/(round(ed)? shoulder|posture|hunch|slouch|forward head|كتافي مدورة|كتف مدور|اكتاف مدورة|أكتاف مدورة|انحناء|القعدة|وقفتي|محني)/.test(q)) {
    const on = hasPostureWork(p);
    return { text: (on ? t('Your plan already fixes this:') : t('Turn on “Rounded shoulders” in Settings → Health, medicine & posture and Forma will:')) + '\n' + [
      t('Every workout includes face pulls or band pull-aparts, and they are never cut when time is short.'),
      t('Cool-downs start with a doorway chest stretch for the small chest muscle that pulls the shoulders forward.'),
      t('On rest days, do the 5-minute posture routine from the Today screen.'),
    ].map((l) => '• ' + l).join('\n') + '\n\n' + t('Strengthening the upper back does more than stretching alone — consistency over weeks is what changes posture.'), proposals: [] };
  }

  // 1) fewer days this week
  const dayMatch = q.match(/(?:only|just|have|got)?\s*(one|two|three|four|five|six|[1-6])\s*(?:training\s*)?days?/) ?? q.match(/(يومين|تلاته|تلات|ثلاثة|ثلاث|اربعه|اربع|أربع|خمس|ست|[٢-٦]|[2-6])\s*(?:ايام|أيام|يوم)?/);
  if (dayMatch && /(week|available|only|just|reorgan|schedule|have|اسبوع|أسبوع|بس|ايام|أيام|يومين)/.test(q)) {
    const n = NUM[dayMatch[1]];
    const ws = startOfWeek(today);
    const remaining = weekOrder().map((d, i) => ({ d, date: addDays(ws, i) })).filter((x) => x.date >= today);
    const pref = remaining.filter((x) => p.trainingDays.includes(x.d));
    const others = remaining.filter((x) => !p.trainingDays.includes(x.d));
    let chosen = [...pref];
    // spread: if we need fewer days, drop from the end; if more, add free days
    while (chosen.length > n) chosen.pop();
    for (const o of others) { if (chosen.length >= n) break; chosen.push(o); }
    chosen.sort((a, b) => (a.date < b.date ? -1 : 1));
    const seq = sequenceFor(split, p.trainingDays.length);
    const lines = chosen.map((c, i) => `• ${prettyDate(c.date)} — ${t(SESSION_TITLE[seq[(state.seq + i) % seq.length]])}`);
    const doneThisWeek = state.workouts.filter((w) => w.date >= ws && w.date < today && !w.skipped).map((w) => w.date);
    const days = [...new Set([...chosen.map((c) => c.d), ...doneThisWeek.map((d) => new Date(d + 'T12:00:00').getDay())])];
    const back2back = chosen.some((c, i) => i > 0 && c.date === addDays(chosen[i - 1].date, 1));
    return {
      text: t('Here is this week with {n} training day(s):', { n }) + '\n' + (lines.join('\n') || t('• No days left this week — we pick up next week.')) + '\n\n' + t('The plan rotates by session, not by date, so nothing gets skipped — whatever you don’t reach this week simply comes next.') + (back2back ? ' ' + t('Two of these days are back-to-back; that is fine because they train different muscles.') : '') + (n < p.trainingDays.length ? '\n\n' + t('Keep the sessions as planned rather than cramming extra sets in — one lighter week does not cost you progress.') : ''),
      proposals: [prop(t('Use {n} days this week', { n }), t('Only for the week of {d}. Your normal schedule returns next week.', { d: prettyDate(ws) }), { kind: 'weekDays', weekStart: ws, days })],
    };
  }

  // 2) pain / injury
  if (/(hurt|pain|injur|ache|tweak|pinch|uncomfortable|bothers|بيوجع|يوجع|وجع|ألم|الم|اصابة|إصابة|مصاب)/.test(q)) {
    const part = PARTS.find(([r]) => r.test(q))?.[1];
    let ex = findExercise(q);
    const nextType = nextSessionType(state);
    const session = buildSession(nextType, state, today);
    if (!ex && part) ex = session.exercises.map((e) => e.exercise).find((e) => e.avoid.includes(part)) ?? undefined;
    if (!ex && state.active) ex = EX_BY_ID[state.active.exercises[0]?.exerciseId];
    const safety = '\n\n⚠️ ' + t('Sharp, worsening or lingering pain (more than a few days), swelling, numbness or pain at rest are signs to stop and see a doctor or physiotherapist. This app can’t diagnose injuries.');
    if (!ex) {
      return {
        text: t('Sorry about that. Which exercise causes it? Tell me like “Bench press hurts my shoulder” and I’ll swap it for an option that is usually easier on the joint.') + (part ? '\n\n' + t('I can also mark your {b} as sensitive so the plan avoids exercises that commonly aggravate it.', { b: t(partName(part)) }) : '') + safety,
        proposals: part ? [prop(t('Protect my {b}', { b: t(partName(part)) }), t('Rebuild the plan avoiding exercises that commonly aggravate it.'), { kind: 'limitation', limitation: part })] : [],
      };
    }
    ex = resolveForUser(ex, state, today)!;
    const alts = alternativesFor(ex.id, { ...p, limitations: part ? [...new Set([...p.limitations, part])] : p.limitations }).filter((a) => !part || !a.avoid.includes(part));
    const best = alts[0];
    const slot = Object.entries(state.swaps).find(([, v]) => v === ex!.id)?.[0] ?? findSlot(state, ex.id, today);
    const proposals: Proposal[] = [];
    if (best) proposals.push(prop(t('Swap {a} → {b}', { a: ex.name, b: best.name }), t('{b} trains similar muscles with less stress on that joint.', { b: best.name }), { kind: 'swap', slot: slot ?? '', from: ex.id, to: best.id }));
    if (part && !p.limitations.includes(part)) proposals.push(prop(t('Protect my {b} everywhere', { b: t(partName(part)) }), t('Avoid exercises that commonly aggravate it across the whole plan.'), { kind: 'limitation', limitation: part }));
    return {
      text: t('Let’s not train through that. Instead of {x}, try:', { x: ex.name }) + '\n' + (alts.slice(0, 3).map((a) => `• ${a.name}`).join('\n') || t('• (no pain-friendlier option with your equipment)')) + '\n\n' + t('Tips: lower the weight 20–30%, shorten the range to the pain-free part, and slow the lowering. If something hurts even when light, skip it today.') + safety,
      proposals,
    };
  }

  // 3) missed a session
  if (/(miss|skipp|didn't make|couldn't make|didn't go|didnt go|couldnt|فاتني|فوت|مروحتش|ماروحتش|مقدرتش اروح|غبت)/.test(q)) {
    const next = nextSessionType(state);
    const sched = weekSchedule(state, today, today).filter((d) => d.type && !d.done && d.date >= today);
    const nextDay = sched[0];
    return {
      text: t('No problem — nothing is lost. Your plan moves by session, not by calendar day, so the session you missed ({s}) is simply the next one you do{d}. Everything after it shifts by one.', { s: t(SESSION_TITLE[next]), d: nextDay ? ': ' + prettyDate(nextDay.date) : '' }) + '\n\n' + t('Don’t double up two sessions in one day, and don’t “make up” missed sets — just continue. One missed session has no meaningful effect on progress; consistency over months is what counts.'),
      proposals: [],
    };
  }

  // 4) increase weight?
  if (/(increase|add|go up|heavier|more weight|progress|ازود|أزود|زود|اتقل|أتقل|اعلي|أعلي)/.test(q) && findExercise(q)) {
    const ex = resolveForUser(findExercise(q), state, today)!;
    const hist = historyFor(ex.id, state.workouts);
    const slotSession = findSessionWith(state, ex.id, today);
    const pe = slotSession?.exercises.find((e) => e.exercise.id === ex.id);
    if (!hist.length || !pe) return { text: t('You haven’t logged {x} yet. Do your first session at the suggested weight — the app decides the next step from what you actually lift.', { x: ex.name }), proposals: [] };
    const r = progressionFor(ex, state, { sets: pe.sets, repLo: pe.repLo, repHi: pe.repHi, rir: pe.rir }, slotSession!.week.isDeload);
    const last = hist[0];
    const lastSets = last.log.sets.filter((s) => s.done).map((s) => `${s.weight}×${s.reps}${typeof s.rir === 'number' ? ` (RIR ${s.rir})` : ''}`).join(', ');
    const verdict = r.status === 'increase' ? t('Yes — go to {w} kg.', { w: r.weight }) : r.status === 'reduce' ? t('Not yet — drop to {w} kg for now.', { w: r.weight }) : t('Not yet — stay at {w} kg.', { w: r.weight });
    return { text: verdict + '\n\n' + t('Last {x} ({d}): {s}. Target range is {lo}–{hi} reps, about {rir} in reserve.', { x: ex.name, d: prettyDate(last.date), s: lastSets, lo: pe.repLo, hi: pe.repHi, rir: pe.rir }) + '\n' + r.note + '\n\n' + t('Rule:') + ' ' + t(RULE_BY_ID.doubleProg.text), proposals: [] };
  }

  // 5) weight not moving
  if ((/(gain|gaining|lose|losing|weight|scale|stuck|plateau|not changing)/.test(q) && /(week|not|haven|stuck|plateau|same|why)/.test(q)) || /(وزني|الوزن|بزيد|مبزيدش|مش بزيد|ثابت|بخس|مبخسش)/.test(q)) {
    const tg = targets(p);
    const w0 = avgWeight(state, addDays(today, -27), addDays(today, -21));
    const w1 = avgWeight(state, addDays(today, -6), today);
    const logs = state.weights.filter((w) => w.date >= addDays(today, -27)).length;
    const checks = state.checks.filter((c) => c.date >= addDays(today, -21) && c.nutrition);
    const adherence = checks.length ? checks.reduce((s, c) => s + (c.nutrition === 'yes' ? 1 : c.nutrition === 'partly' ? 0.5 : 0), 0) / checks.length : null;
    const sessions = state.workouts.filter((w) => w.date >= addDays(today, -21) && w.finishedAt && !w.skipped).length;
    const lines: string[] = [];
    if (w0 !== null && w1 !== null) lines.push(t('Weight: {a} → {b} kg over ~3 weeks ({d} kg). Target: {g}.', { a: w0.toFixed(1), b: w1.toFixed(1), d: (w1 - w0 >= 0 ? '+' : '') + (w1 - w0).toFixed(1), g: t(GOAL_INFO[p.goal].rate) }));
    else lines.push(t('I only have {n} weigh-in(s) in the last 4 weeks — log your morning weight at least 3×/week so I can measure the trend accurately.', { n: logs }));
    lines.push(adherence === null ? t('Nutrition check-ins: none logged — answer “Did you hit your targets?” on the Today screen daily.') : t('Nutrition check-ins: {p}% on target.', { p: Math.round(adherence * 100) }));
    lines.push(t('Training: {n} sessions in 3 weeks.', { n: sessions }));
    lines.push(t('Current target: {k} kcal · {p} g protein · {c} g carbs · {f} g fat.', { k: tg.kcal, p: tg.p, c: tg.c, f: tg.f }));
    const proposals: Proposal[] = [];
    const gaining = p.goal === 'muscle' || p.goal === 'weightGain' || p.goal === 'strength';
    if (w0 !== null && w1 !== null) {
      const weekly = ((w1 - w0) / 3 / w0) * 100;
      const [lo, hi] = tg.weeklyRate;
      if (weekly < lo && (adherence === null || adherence >= 0.7) && gaining) proposals.push(prop(t('Add {d} kcal per day', { d: 150 }), t('You are gaining {p}%/week vs the {lo}% minimum target. Easiest: +40 g rice at lunch and +1 tbsp peanut butter in your shake.', { p: weekly.toFixed(2), lo }), { kind: 'calories', delta: 150 }));
      if (weekly > hi && p.goal === 'fatLoss') proposals.push(prop(t('Reduce 150 kcal per day'), t('Weight is changing {p}%/week — slower than the target loss.', { p: weekly.toFixed(2) }), { kind: 'calories', delta: -150 }));
      if (weekly >= lo && weekly <= hi) lines.push(t('You are actually on target — weight naturally swings 1–2 kg day to day (water, salt, carbs), so judge the weekly average, not single weigh-ins.'));
    }
    if (adherence !== null && adherence < 0.7) lines.push(t('The most likely reason is eating below target on some days. Before changing anything, aim to hit the plan 6 of 7 days — the post-gym shake and an extra snack make it much easier.'));
    return { text: lines.join('\n'), proposals };
  }

  // 6) don't like a food
  if (/(don't like|dont like|hate|dislike|allergic|can't eat|cant eat|no more|remove|without|مش بحب|مبحبش|بكره|مش باكل|مباكلش|شيل)/.test(q)) {
    const f = FOODS.find((x) => q.includes(x.name.toLowerCase().split(' ')[0].replace(/[(),]/g, '')) || q.includes(x.id) || (t(x.name) !== x.name && q.includes(t(x.name).split(' ')[0])));
    if (f) {
      const sub = bestSubstitute(f.id, { ...p, excludedFoods: [...p.excludedFoods, f.id] });
      return { text: t('Okay — approve below and I’ll take {f} out of your meal plan.', { f: t(f.name) }) + (sub ? ' ' + t('The closest match is {s}; portions are recalculated so your calories and protein stay on target.', { s: t(FOODS.find((x) => x.id === sub)!.name) }) : ''), proposals: [prop(t('Remove {f}', { f: t(f.name) }), t('Replaced automatically with the closest nutritional match; totals recalculated.'), { kind: 'excludeFood', food: f.id })] };
    }
  }

  // 7) tired / deload
  if (/(tired|exhausted|fatigue|burn ?out|beat up|no energy|deload|تعبان|مرهق|مهدود|مفيش طاقة)/.test(q)) {
    return { text: t('If you feel run-down for more than a few sessions — weights feel heavy, sleep is poor, joints ache — a deload week helps: same exercises, about half the sets, ~10% lighter. Also check sleep (7–9 h) and that you are eating your targets.'), proposals: [prop(t('Start a deload week now'), t('Half the sets and lighter loads for this week; normal training resumes next week.'), { kind: 'deloadNow' })] };
  }

  // 8) why this split / exercise
  if (/why|ليه|لماذا/.test(q)) {
    const ex = findExercise(q);
    if (ex) {
      const s = findSessionWith(state, ex.id, today);
      const pe = s?.exercises.find((e) => e.exercise.id === ex.id);
      return { text: t('{x} is in your {s}. It trains: {m}.', { x: ex.name, s: s ? t(s.title) : t('plan'), m: t(ex.musclesText.primary) }) + ' ' + (pe?.role === 'main' ? t('Main lifts come first while you are fresh so you can load them heaviest.') : t('It adds targeted volume after the big lifts.')) + ' ' + t('It was picked because it fits your equipment, level and any sensitive areas.') + (pe ? '\n\n' + t('Prescription: {s} sets × {lo}–{hi} reps, ~{rir} reps in reserve, {r} min rest.', { s: pe.sets, lo: pe.repLo, hi: pe.repHi, rir: pe.rir, r: Math.round(pe.rest / 60 * 10) / 10 }) : ''), proposals: [] };
    }
    const rec = recommendSplit(p);
    return { text: t('Your plan: {s} on {d}.', { s: t(SPLIT_TITLE[split]), d: list(p.trainingDays.map((d) => t(DOW_LONG[d]))) }) + '\n\n' + (split === rec.split ? t('Why:') : t('You chose this. My recommendation would be {r} because:', { r: t(rec.title) })) + '\n' + rec.reasons.map((r) => '• ' + r).join('\n') + '\n\n' + t('Evidence:') + ' ' + t(RULE_BY_ID.freq2.text) + ' ' + t(RULE_BY_ID.volume.text), proposals: [] };
  }

  return {
    text: t('I can help with things like:') + '\n' + QUICK_QUESTIONS.map((x) => '• ' + t(x)).join('\n') + '\n• ' + t('“I don’t like tuna”') + '\n• ' + t('“I feel exhausted this week”') + '\n\n' + t('Every answer uses your own logged workouts, weights and check-ins.'),
    proposals: [],
    fallback: true,
  };
}

function partName(l: Limitation): string { return { shoulder: 'shoulder', knee: 'knee', lowerBack: 'lower back', wrist: 'wrist', elbow: 'elbow', hip: 'hip' }[l]; }

function findSessionWith(state: AppState, exId: string, today: string) {
  const p = state.profile!;
  for (const t of sequenceFor(effectiveSplit(p), p.trainingDays.length)) {
    const s = buildSession(t, state, today);
    if (s.exercises.some((e) => e.exercise.id === exId)) return s;
  }
  return null;
}
function findSlot(state: AppState, exId: string, today: string): string | undefined {
  return findSessionWith(state, exId, today)?.exercises.find((e) => e.exercise.id === exId)?.slot;
}
export { targets };

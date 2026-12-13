import { answer } from '../engine/coach';
import { EX_BY_ID } from '../data/exercises';
import { targets } from '../engine/nutrition';
import { effectiveSplit, SPLIT_TITLE } from '../engine/program';
import { actions, getState } from '../state/store';

/** Same flow as the Coach screen: log the question, answer from your own data, log the reply. */
export function coachReply(q: string) {
  const s = q.trim();
  if (!s) return null;
  actions.chat('user', s);
  const r = answer(s, getState());
  actions.chat('coach', r.text, r.proposals);
  return r.text;
}

/**
 * Native flow with optional AI. The rules answer first (safety, medicine, plan, weights, food swaps…).
 * Only when no rule matches — and the user has added an AI key — Swift asks a free AI model,
 * then stores the reply with `chat('coach', text)`. Plan, weight and safety changes stay rule-based.
 */
export function coachAsk(q: string, aiAvailable: boolean) {
  const s = q.trim();
  if (!s) return { handled: true, text: '' };
  actions.chat('user', s);
  const r = answer(s, getState());
  if (r.fallback && aiAvailable) return { handled: false, fallback: r.text, context: aiContext() };
  actions.chat('coach', r.text, r.proposals);
  return { handled: true, text: r.text };
}

/** A compact, English description of the user's own data for the AI (no names of other people). */
export function aiContext(): string {
  const st = getState();
  const p = st.profile;
  if (!p) return 'No profile yet.';
  const tg = targets(p);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lines: string[] = [];
  lines.push(`Person: ${p.sex}, ${p.age} y, ${p.heightCm} cm, ${p.weightKg} kg, ${p.experience} (${p.trainingYears} years training). Goal: ${p.goal}.`);
  lines.push(`Program: ${SPLIT_TITLE[effectiveSplit(p)]}, trains ${p.trainingDays.map((d) => days[d]).join(', ')}, ${p.sessionMinutes} min sessions.`);
  lines.push(`Daily targets: ${tg.kcal} kcal, protein ${tg.p} g, carbs ${tg.c} g, fat ${tg.f} g.${p.lactoseFree ? ' Lactose intolerant (lactose-free plan).' : ''}`);
  const h = p.health;
  const health: string[] = [];
  if (h.meds?.length) health.push('medicines: ' + h.meds.join(', ') + (h.medNames ? ` (${h.medNames})` : ''));
  if (h.flags?.length) health.push('health flags: ' + h.flags.join(', ') + (h.cleared ? ' (cleared by doctor)' : ''));
  if (h.posture?.length) health.push('posture: ' + h.posture.join(', '));
  if (p.limitations.length) health.push('sensitive joints: ' + p.limitations.join(', '));
  if (health.length) lines.push('Health: ' + health.join('; ') + '.');
  const w = [...st.weights].slice(-6).map((x) => `${x.date} ${x.kg}`).join(', ');
  if (w) lines.push(`Recent body weight (kg): ${w}.`);
  const recent = st.workouts.filter((x) => !x.skipped).slice(-4);
  for (const wo of recent) {
    const ex = wo.exercises.map((e) => {
      const done = e.sets.filter((s) => s.done);
      if (!done.length) return '';
      return `${EX_BY_ID[e.exerciseId]?.name ?? e.exerciseId} ${done.map((s) => `${s.weight}x${s.reps}`).join(' ')}`;
    }).filter(Boolean).join('; ');
    lines.push(`Workout ${wo.date} (${wo.sessionType}): ${ex || 'no sets logged'}.`);
  }
  const c = st.checks.slice(-3).map((x) => `${x.date} sleep ${x.sleep ?? '-'} energy ${x.energy ?? '-'} soreness ${x.soreness ?? '-'}`).join('; ');
  if (c) lines.push('Recent check-ins (1–5): ' + c + '.');
  const chat = st.chat.slice(-7, -1).map((m) => `${m.role}: ${m.text.slice(0, 300)}`).join('\n');
  if (chat) lines.push('Recent chat:\n' + chat);
  return lines.join('\n');
}

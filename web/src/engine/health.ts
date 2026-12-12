// Personal health & posture guidance. Forma is not a doctor: these notes adjust training conservatively
// and point to a professional where that is the right call.
import type { Profile } from '../types';
import type { RoutineOpts } from '../data/warmup';
import { hasPostureWork } from './program';

export const onBetaBlocker = (p: Profile) => !!p.health?.meds.includes('betaBlocker');
/** Answered yes to a screening question and has not marked "my doctor cleared me". */
export const needsClearance = (p: Profile) => (p.health?.flags.length ?? 0) > 0 && !p.health?.cleared;
export const routineOpts = (p: Profile): RoutineOpts => ({ betaBlocker: onBetaBlocker(p), posture: hasPostureWork(p) });

export interface HealthNote { id: string; title: string; lines: string[]; tone: 'info' | 'warn' }

export function healthNotes(p: Profile): HealthNote[] {
  const h = p.health;
  if (!h) return [];
  const out: HealthNote[] = [];
  if (needsClearance(p)) out.push({
    id: 'clear', tone: 'warn', title: 'Check with your doctor first',
    lines: [
      'You answered yes to a health screening question. Before training hard, ask your doctor what is safe for you.',
      'Until you mark yourself cleared in Settings, Forma keeps every set one extra rep away from failure.',
      'Stop and get help if you feel chest pain, faintness or unusual breathlessness.',
    ],
  });
  if (h.meds.includes('betaBlocker')) out.push({
    id: 'beta', tone: 'info', title: 'On a beta-blocker (e.g. Inderal)',
    lines: [
      'It keeps your heart rate lower, so heart-rate targets don’t apply to you. Forma judges effort by reps in reserve and the talk test instead.',
      'Warm-ups are 5 minutes instead of 2.',
      'Stand up slowly after lying or seated exercises; if you feel dizzy, sit down and rest.',
      'Breathe out as you push — avoid holding your breath through long, hard reps.',
      'Keep taking it as prescribed. Don’t stop it or change the dose without your doctor.',
    ],
  });
  if (h.meds.includes('betaBlocker') && h.meds.includes('diabetes')) out.push({
    id: 'betaSugar', tone: 'warn', title: 'Beta-blocker + diabetes medicine',
    lines: ['Beta-blockers can hide the shaking and fast heartbeat that warn of low blood sugar. Check your sugar around training and keep fast carbs in your bag.'],
  });
  else if (h.meds.includes('diabetes')) out.push({ id: 'sugar', tone: 'info', title: 'Diabetes medicine', lines: ['Check your blood sugar around training and keep fast carbs in your gym bag.'] });
  if (h.meds.includes('asthma')) out.push({ id: 'asthma', tone: 'info', title: 'Asthma', lines: ['Keep your inhaler with you at the gym and warm up gradually.'] });
  if (hasPostureWork(p)) out.push({
    id: 'posture', tone: 'info', title: 'Rounded shoulders',
    lines: [
      'Every workout includes face pulls or band pull-aparts, and they are never cut when time is short.',
      'Cool-downs start with a doorway chest stretch for the small chest muscle that pulls the shoulders forward.',
      'On rest days, do the 5-minute posture routine from the Today screen.',
      'Strengthening the upper back does more than stretching alone — consistency over weeks is what changes posture.',
    ],
  });
  if (h.posture.includes('deskJob')) out.push({ id: 'desk', tone: 'info', title: 'Long hours sitting', lines: ['Stand up and move for a minute every 30–60 minutes, and keep the screen at eye level.'] });
  if (h.sleepHours < 6) out.push({ id: 'sleep', tone: 'warn', title: 'Short sleep', lines: ['Under 6 hours a night slows recovery and muscle gain. Aim for 7–9 — it is part of the program.'] });
  return out;
}

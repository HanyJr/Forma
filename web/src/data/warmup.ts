import type { AnimKey } from '../anim/library';
import type { Muscle } from '../anim/figure';
import type { SessionType } from '../types';

export interface Move { id: string; name: string; anim: AnimKey; dose: string; seconds: number; cue: string; highlight: Muscle[] }
export interface Routine { kind: 'warmup' | 'cooldown' | 'posture'; title: string; video: { yt: string; title: string }; moves: Move[]; why: string }

const M: Record<string, Move> = {
  cardio: { id: 'cardio', name: 'Light cardio or jumping jacks', anim: 'jumping-jacks', dose: '2 min easy', seconds: 120, cue: 'Bike, rower, treadmill or jumping jacks — just get warm and slightly out of breath.', highlight: ['calves', 'sideDelts'] },
  circles: { id: 'circles', name: 'Arm circles', anim: 'arm-circles', dose: '20 s each way', seconds: 40, cue: 'Small to big circles, arms long, shoulders down.', highlight: ['sideDelts', 'frontDelts'] },
  catcow: { id: 'catcow', name: 'Cat–cow', anim: 'cat-cow', dose: '8 slow reps', seconds: 40, cue: 'Move the whole spine, slowly, with your breath.', highlight: ['back', 'abs'] },
  pullapart: { id: 'pullapart', name: 'Band pull-aparts (or arm swings)', anim: 'band-pull-apart', dose: '15 reps', seconds: 35, cue: 'Light band, squeeze the shoulder blades.', highlight: ['rearDelts', 'back'] },
  incline: { id: 'incline', name: 'Incline push-ups', anim: 'incline-pushup', dose: '10 easy reps', seconds: 35, cue: 'Hands on a bench, controlled reps — just waking the chest and shoulders up.', highlight: ['chest', 'triceps'] },
  swings: { id: 'swings', name: 'Leg swings', anim: 'leg-swings', dose: '10 each leg', seconds: 50, cue: 'Hold something for balance; swing front-to-back, gradually bigger.', highlight: ['hamstrings', 'quads'] },
  bwsquat: { id: 'bwsquat', name: 'Bodyweight squats', anim: 'squat-bw', dose: '10–12 reps', seconds: 40, cue: 'Full depth, slow down, quick up.', highlight: ['quads', 'glutes'] },
  hinge: { id: 'hinge', name: 'Hip hinges', anim: 'bw-hinge', dose: '10 reps', seconds: 35, cue: 'Hands on hips, push hips back with a flat back until you feel the hamstrings.', highlight: ['hamstrings', 'glutes'] },
  lunge: { id: 'lunge', name: 'Reverse lunges', anim: 'lunge', dose: '6 each leg', seconds: 50, cue: 'Bodyweight only, long step back, tall chest.', highlight: ['quads', 'glutes'] },
  bridge: { id: 'bridge', name: 'Glute bridges', anim: 'glute-bridge', dose: '12 reps', seconds: 35, cue: 'Squeeze glutes at the top for a second.', highlight: ['glutes'] },
  // static stretches
  cardioLong: { id: 'cardio', name: 'Light cardio or jumping jacks', anim: 'jumping-jacks', dose: '5 min easy', seconds: 300, cue: 'Your heart medicine keeps your heart rate lower, so warm up a bit longer. Judge effort by breathing: you should still be able to talk.', highlight: ['calves', 'sideDelts'] },
  pecwall: { id: 'pecwall', name: 'Doorway chest stretch (high elbow)', anim: 'st-chest', dose: '30 s each side × 2', seconds: 120, cue: 'Elbow a little above shoulder height on the door frame, step through and let the shoulder blade sink back and down. This targets the small chest muscle that pulls the shoulders forward.', highlight: ['chest', 'frontDelts'] },
  pullapart2: { id: 'pullapart2', name: 'Band pull-aparts', anim: 'band-pull-apart', dose: '2 × 15', seconds: 75, cue: 'Light band, arms straight. Squeeze the shoulder blades back and down — no shrugging.', highlight: ['rearDelts', 'back'] },
  catcow2: { id: 'catcow2', name: 'Cat–cow (upper back focus)', anim: 'cat-cow', dose: '10 slow reps', seconds: 50, cue: 'Push the floor away, then let the chest sink and lift the breastbone forward. Opens the upper back.', highlight: ['back'] },
  chest: { id: 'chest', name: 'Doorway chest stretch', anim: 'st-chest', dose: '30 s each side', seconds: 60, cue: 'Forearm on a frame at shoulder height, step through until you feel the chest.', highlight: ['chest', 'frontDelts'] },
  lat: { id: 'lat', name: 'Overhead side stretch', anim: 'st-lat', dose: '30 s each side', seconds: 60, cue: 'Reach up and over; feel it along the lats and side.', highlight: ['lats', 'obliques'] },
  cross: { id: 'cross', name: 'Cross-body shoulder stretch', anim: 'st-crossbody', dose: '30 s each side', seconds: 60, cue: 'Pull the straight arm across the chest, shoulder down.', highlight: ['rearDelts'] },
  triceps: { id: 'triceps', name: 'Overhead triceps stretch', anim: 'st-triceps', dose: '30 s each side', seconds: 60, cue: 'Elbow up by the ear, gently push it back with the other hand.', highlight: ['triceps'] },
  child: { id: 'child', name: "Child's pose", anim: 'st-child', dose: '45 s', seconds: 45, cue: 'Sit back on your heels, arms long, slow breaths.', highlight: ['lats', 'lowerBack'] },
  quad: { id: 'quad', name: 'Standing quad stretch', anim: 'st-quad', dose: '30 s each leg', seconds: 60, cue: 'Heel to glute, knees together, hips slightly forward.', highlight: ['quads'] },
  ham: { id: 'ham', name: 'Standing hamstring stretch', anim: 'st-hamstring', dose: '45 s', seconds: 45, cue: 'Hinge forward with nearly straight legs and a long back.', highlight: ['hamstrings'] },
  hipflex: { id: 'hipflex', name: 'Kneeling hip-flexor stretch', anim: 'st-hipflexor', dose: '30 s each side', seconds: 60, cue: 'Back knee down, squeeze that glute and shift hips forward.', highlight: ['quads', 'glutes'] },
  knees: { id: 'knees', name: 'Knees-to-chest', anim: 'st-knees', dose: '45 s', seconds: 45, cue: 'On your back, hug the knees in and let the lower back relax.', highlight: ['glutes', 'lowerBack'] },
  calf: { id: 'calf', name: 'Wall calf stretch', anim: 'st-calf', dose: '30 s each leg', seconds: 60, cue: 'Back leg straight, heel down, lean into the wall.', highlight: ['calves'] },
};

const kind = (t: SessionType): 'upper' | 'lower' | 'full' =>
  t === 'upperA' || t === 'upperB' || t === 'push' || t === 'pull' ? 'upper' : t === 'lowerA' || t === 'lowerB' || t === 'legs' ? 'lower' : 'full';

// Follow-along routine videos (same creator for a consistent style)
const VIDEOS = {
  warmUpper: { yt: 'k9MY1ijAvGo', title: '5 Min Upper Body Warm Up — follow along' },
  warmLower: { yt: 'QLkLKfL_7F0', title: '5 Min Lower Body Warm Up — follow along' },
  warmFull: { yt: '3qyWpJ34dWw', title: '5 Minute Full Body Dynamic Warm-Up' },
  coolUpper: { yt: '0ZkuKwjyWtI', title: '5 Min Upper Body Cool Down Stretch' },
  coolLower: { yt: 'myN0dGpJabc', title: '5 Min Lower Body Cool Down Stretch' },
  coolFull: { yt: 'HtJv4Gv5HTQ', title: '5 Min Full Body Post-Workout Stretch' },
};

/** Personal tweaks: longer warm-up on a beta-blocker; shoulder-blade work and chest stretching for rounded shoulders. */
export interface RoutineOpts { betaBlocker?: boolean; posture?: boolean }

export function warmup(t: SessionType, o: RoutineOpts = {}): Routine {
  const k = kind(t);
  const cardio = o.betaBlocker ? M.cardioLong : M.cardio;
  let moves = k === 'upper' ? [cardio, M.circles, M.catcow, M.pullapart, M.incline]
    : k === 'lower' ? [cardio, M.swings, M.bwsquat, M.hinge, M.lunge, M.bridge]
    : [cardio, M.circles, M.bwsquat, M.hinge, M.lunge, M.incline];
  if (o.posture && !moves.includes(M.pullapart)) moves = [...moves, M.pullapart];
  return { kind: 'warmup', title: k === 'upper' ? 'Upper-body warm-up' : k === 'lower' ? 'Lower-body warm-up' : 'Full-body warm-up', video: k === 'upper' ? VIDEOS.warmUpper : k === 'lower' ? VIDEOS.warmLower : VIDEOS.warmFull, moves,
    why: 'Dynamic moves raise muscle temperature and rehearse the movements. Save long static stretches for after — long holds right before lifting can slightly reduce strength.' };
}
export function cooldown(t: SessionType, o: RoutineOpts = {}): Routine {
  const k = kind(t);
  let moves = k === 'upper' ? [M.chest, M.lat, M.cross, M.triceps, M.child]
    : k === 'lower' ? [M.quad, M.ham, M.hipflex, M.knees, M.calf]
    : [M.chest, M.lat, M.ham, M.hipflex, M.quad];
  if (o.posture) moves = [M.pecwall, ...moves.filter((m) => m !== M.chest)];
  return { kind: 'cooldown', title: k === 'upper' ? 'Upper-body stretch' : k === 'lower' ? 'Lower-body stretch' : 'Full-body stretch', video: k === 'upper' ? VIDEOS.coolUpper : k === 'lower' ? VIDEOS.coolLower : VIDEOS.coolFull, moves,
    why: 'Gentle static stretching after training helps flexibility and winding down. It does not meaningfully reduce next-day soreness — so it is optional, but it feels good.' };
}

/** 5-minute rest-day routine for rounded shoulders: stretch the front, strengthen the back. */
export function postureRoutine(): Routine {
  return {
    kind: 'posture', title: 'Posture routine (5 min)', video: { yt: 'XWQvmh_INTQ', title: 'How To Improve Posture (In 5 Minutes) — Jeremy Ethier' },
    moves: [M.catcow2, M.pecwall, M.pullapart2, M.child],
    why: 'Rounded shoulders improve most when you strengthen the muscles that pull the shoulder blades back and down AND stretch the small chest muscle (pec minor) — not by stretching alone. Do this on rest days; your workouts already include face pulls or pull-aparts.',
  };
}

// Warm-up sets for the first heavy lift of the day
export function warmupSets(workWeight: number, isDumbbell: boolean, barMin = 20): { weight: number; reps: number }[] {
  if (workWeight <= 0) return [];
  const r = (x: number) => Math.max(isDumbbell ? 2 : barMin, Math.round(x / (isDumbbell ? 1 : 2.5)) * (isDumbbell ? 1 : 2.5));
  const raw = [{ weight: r(workWeight * 0.4), reps: 10 }, { weight: r(workWeight * 0.6), reps: 6 }, { weight: r(workWeight * 0.8), reps: 3 }];
  const out: { weight: number; reps: number }[] = [];
  for (const x of raw) {
    if (x.weight >= workWeight) continue;
    const prev = out[out.length - 1];
    if (prev && prev.weight === x.weight) continue; // no duplicate steps
    out.push(x);
  }
  return out.length ? out : [{ weight: r(workWeight * 0.5), reps: 10 }].filter((x) => x.weight < workWeight);
}
export const MOVES = M;

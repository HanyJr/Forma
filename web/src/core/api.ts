// JavaScriptCore has only the language itself — no web APIs. Polyfill the few the engine uses.
// (Must run before anything else; the state is plain JSON so a JSON clone is exact.)
if (typeof (globalThis as any).structuredClone !== 'function') (globalThis as any).structuredClone = (x: unknown) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

// Entry point of the headless core that runs inside the native app (JavaScriptCore — no web view).
// Swift calls FormaCore.vm(...) for screen data and FormaCore.act(...) for actions; the store persists
// through the native bridge exactly like before, so existing user data loads unchanged.
import { ANIMATIONS } from '../anim/library';
import { aiContext, coachAsk, coachReply } from './coachBridge';
import { AR } from '../i18n.ar';
import { isolateNumbers, setLang } from '../i18n';
import { setWeekStart } from '../engine/dates';
import { actions, getState, writeNow } from '../state/store';
import * as V from './vm';

type Fn = (...a: any[]) => unknown;
const VMS: Record<string, Fn> = {
  today: V.todayVM, workout: V.workoutVM, plan: V.planVM, bodyMap: V.bodyMapVM, nutrition: V.nutritionVM, food: V.foodVM, shake: V.shakeVM,
  progress: V.progressVM, photos: V.photosVM, exercise: V.exerciseVM, routine: V.routineByKind, coach: V.coachVM, settings: V.settingsVM,
  finish: V.finishVM, summary: V.summaryVM, alternatives: V.alternativesVM, swapFor: V.swapForVM, parseInBody: V.parseInBodyVM, library: V.libraryVM, photoWeight: V.photoWeight, onboarding: V.onboardingVM, meta: V.metaVM,
};

function sync() {
  const s = getState();
  setLang(s.lang);
  if (s.profile) setWeekStart(s.profile.weekStartsOn ?? 6);
}

const core = {
  version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : '0',
  /** Raw state (for the few places Swift needs it, e.g. onboarding defaults). */
  state(): string { return JSON.stringify(getState()); },
  hasProfile(): boolean { return !!getState().profile; },
  vm(name: string, argsJSON = '[]'): string {
    sync();
    const f = VMS[name];
    if (!f) throw new Error('unknown vm ' + name);
    return JSON.stringify(f(...JSON.parse(argsJSON)) ?? null);
  },
  act(name: string, argsJSON = '[]'): string {
    const f = (actions as Record<string, Fn>)[name];
    if (!f) throw new Error('unknown action ' + name);
    const r = f(...JSON.parse(argsJSON));
    sync();
    return JSON.stringify(r ?? null);
  },
  ask(q: string): string { sync(); const r = coachReply(q); sync(); return JSON.stringify(r); },
  /** Coach with optional AI: returns {handled:true,text} or {handled:false,fallback,context} for Swift to ask the AI. */
  coachAsk(q: string, ai: boolean): string { sync(); const r = coachAsk(q, ai); sync(); return JSON.stringify(r); },
  aiContext(): string { sync(); return aiContext(); },
  flush() { writeNow(); },
  boot() { sync(); try { actions.runReviewIfDue(); } catch { /* */ } sync(); },
  /** Static data: Arabic dictionary and all exercise animations (keyframes) for the native renderer. */
  dictionary(): string { return JSON.stringify(AR); },
  animations(): string { return JSON.stringify(ANIMATIONS()); },
  isolate(s: string): string { return isolateNumbers(s); },
};
(globalThis as any).FormaCore = core;

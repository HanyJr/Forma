// Runs the native engine bundle the way the iPhone app does: in a bare JavaScript context with
// only the shims Core.swift provides (no structuredClone, fetch, document, performance…).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';

let C: any;
const messages: any[] = [];

beforeAll(async () => {
  const r = await build({
    entryPoints: ['src/core/api.ts'], bundle: true, write: false, format: 'iife', target: ['safari16'],
    jsx: 'automatic', jsxImportSource: 'preact', define: { __DEMO__: 'false', __VERSION__: '"test"' },
  });
  const timers: (() => void)[] = [];
  const ctx: any = {
    console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: (fn: () => void) => { timers.push(fn); return timers.length; },
    clearTimeout() {},
    webkit: { messageHandlers: { forma: { postMessage: (m: any) => messages.push(m) } } },
    __FORMA_NATIVE__: true,
    __FORMA_NATIVE_STATE__: readFileSync('../ios/ci/sample-state.json', 'utf8'),
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  createContext(ctx);
  // JavaScriptCore has none of these
  runInContext('delete globalThis.structuredClone; delete globalThis.fetch; delete globalThis.performance; delete globalThis.queueMicrotask;', ctx);
  runInContext(r.outputFiles[0].text, ctx);
  C = ctx.FormaCore;
  C.boot();
});

const vm = (n: string, a: unknown[] = []) => JSON.parse(C.vm(n, JSON.stringify(a)));
const act = (n: string, a: unknown[] = []) => JSON.parse(C.act(n, JSON.stringify(a)));

describe('native engine in a bare JS context', () => {
  it('builds every screen', () => {
    for (const [n, a] of [['today', []], ['plan', [null, 0]], ['nutrition', []], ['progress', []], ['photos', []], ['coach', []], ['settings', []], ['bodyMap', []], ['onboarding', []], ['meta', []], ['exercise', ['bench-press']], ['routine', ['warmup']], ['shake', []]] as [string, unknown[]][]) {
      expect(vm(n, a), n).toBeTruthy();
    }
  });

  it('logs a full workout: start, tick sets, check-ins, finish', () => {
    act('startWorkout', ['upperA']);
    act('updateSet', [0, 0, { done: true }]);
    act('updateSet', [0, 1, { weight: 37.5, reps: 8, done: true }]);
    const w = vm('workout');
    expect(w.doneSets).toBe(2);
    expect(w.exercises[0].sets[1].weight).toBe(37.5);
    const f = vm('finish');
    expect(f.doneSets).toBe(2);
    const changes = act('finishWorkout', [3, [{ group: 'chest', pump: 1, sore: 1, work: 1 }], []]);
    expect(Array.isArray(changes)).toBe(true);
    expect(vm('meta').active).toBe(false);
  });

  it('coach: rules first, AI only for what rules cannot answer', () => {
    const safety = JSON.parse(C.coachAsk('I have chest pain', true));
    expect(safety.handled).toBe(true);
    const open = JSON.parse(C.coachAsk('what is creatine loading?', true));
    expect(open.handled).toBe(false);
    expect(open.context).toContain('Program:');
    const offline = JSON.parse(C.coachAsk('what is creatine loading?', false));
    expect(offline.handled).toBe(true);
  });

  it('saves through the native bridge', async () => {
    C.flush();
    expect(messages.some((m) => m.type === 'save' && m.json.includes('"workouts"'))).toBe(true);
  });
});

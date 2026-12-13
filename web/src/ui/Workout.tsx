import { platesPerSide, plateText } from '../engine/plates';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { EX_BY_ID } from '../data/exercises';
import { alternativesFor, buildSession, e1rm, nextLoadStep, SESSION_TITLE } from '../engine/program';
import { exText } from '../data/exText';
import { historyFor, prsInWorkout } from '../engine/progression';
import { prettyDate } from '../engine/dates';
import { native } from '../state/native';
import { actions, getState, useStore } from '../state/store';
import { routineOpts } from '../engine/health';
import type { WorkoutLog } from '../types';
import { AnimThumb, fmtKg, fmtRest, Icon, Sheet, Stepper, TierBadge, toast } from './common';
import { Demo } from './Demo';
import { ExerciseDetail } from './ExerciseDetail';
import { cooldown, warmup, warmupSets } from '../data/warmup';
import { t } from '../i18n';
import { RoutinePlayer } from './Routine';

function beep() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new AC();
    [0, 0.22, 0.44].forEach((t, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = i === 2 ? 1046 : 784; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
  } catch { /* */ }
}

export function WorkoutPlayer({ onClose, onSaved }: { onClose: () => void; onSaved: (w: WorkoutLog) => void }) {
  const st = useStore();
  const w = st.active!;
  const plan = useMemo(() => buildSession(w.sessionType, { ...st, active: null }, w.date), [w.sessionType, w.id]);
  const [open, setOpen] = useState(0);
  const [detail, setDetail] = useState<{ ei: number } | null>(null);
  const [fail, setFail] = useState<{ ei: number; si: number } | null>(null);
  const [drop, setDrop] = useState<{ ei: number; si: number; to: number } | null>(null);
  const [swap, setSwap] = useState<{ ei: number; to: string } | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [rest, setRest] = useState<{ end: number; total: number; label: string } | null>(null);
  const [finish, setFinish] = useState(false);
  const [routine, setRoutine] = useState<'warmup' | 'cooldown' | null>(null);
  const fired = useRef(false);
  // The countdown lives in <RestBar>, so the long exercise list doesn't re-render every tick.
  const restOver = () => { if (fired.current) return; fired.current = true; native.haptic('success'); beep(); toast(t('Rest over — next set!')); setRest(null); };

  const startRest = (sec: number, label: string) => {
    fired.current = false;
    setRest({ end: Date.now() + sec * 1000, total: sec, label });
    native.cancelRestEnd(); native.scheduleRestEnd(sec, label);
  };

  const completeSet = (ei: number, si: number) => {
    const e = w.exercises[ei];
    const s = e.sets[si];
    const done = !s.done;
    actions.updateSet(ei, si, { done, failed: done ? s.failed : false });
    if (done) {
      native.haptic('light');
      const remaining = e.sets.filter((x, i) => i !== si && !x.done).length;
      const nextEx = w.exercises[ei + 1];
      startRest(e.target.rest, remaining ? t('Next: {x} set {n}', { x: EX_BY_ID[e.exerciseId].name, n: si + 2 }) : nextEx ? t('Next: {x}', { x: EX_BY_ID[nextEx.exerciseId].name }) : t('Last set done!'));
      if (!remaining && ei + 1 < w.exercises.length) setOpen(ei + 1);
      if (!remaining && ei + 1 >= w.exercises.length) toast(t('Last exercise done — cool down and tap Finish.'));
    } else { setRest(null); native.cancelRestEnd(); }
  };

  const doneSets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const totalSets = w.exercises.reduce((a, e) => a + e.sets.length, 0);

  return (
    <div class="overlay">
      <div class="app-bg" />
      <div class="screen no-tabs" style={{ paddingBottom: rest ? '120px' : undefined }}>
        <div class="wo-head">
          <button class="icon-btn" aria-label={t('Close workout')} onClick={onClose}><Icon.close /></button>
          <div class="grow">
            <div class="wo-title">{t(SESSION_TITLE[w.sessionType])}</div>
            <div class="tiny"><span class="num">{Math.min(w.exercises.length, Math.max(1, open + 1))}/{w.exercises.length}</span> · <Elapsed since={w.startedAt} /></div>
          </div>
          <button class="btn small" style={{ background: 'var(--text)', color: 'var(--bg)' }} onClick={() => setFinish(true)}>{t('Finish')}</button>
        </div>
        <div class="wo-progress"><i style={{ transform: `scaleX(${doneSets / Math.max(1, totalSets)})` }} /></div>
        <div class="tiny">{t(plan.week.label, { n: plan.week.blockWeek, m: plan.week.blockLen - 1, rir: plan.week.rir })}</div>
        <div class="tiny">{t('{d}/{n} sets · tap ✓ after each set — the rest timer starts automatically.', { d: doneSets, n: totalSets })}</div>
        <button class="ex-card mt12 row between" style={{ width: '100%', textAlign: 'start', ...(w.warmupDone ? { opacity: 0.6 } : {}) }} onClick={() => setRoutine('warmup')}>
          <div class="row"><span class="num-dot" style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)' }}><Icon.flame /></span><div><div class="h3">{t('Warm-up')}</div><div class="tiny">{t('5 min · light cardio + dynamic moves')}</div></div></div>
          {w.warmupDone ? <span class="badge accent">✓</span> : <span class="link">{t('Open')}</span>}
        </button>

        {w.exercises.map((e, ei) => {
          const ex = EX_BY_ID[e.exerciseId];
          const pe = plan.exercises.find((x) => x.exercise.id === e.exerciseId);
          const status = pe?.status ?? 'first';
          const isOpen = open === ei;
          const allDone = e.sets.every((s) => s.done);
          const hist = historyFor(ex.id, getState().workouts);
          const isFirst = !hist.length;
          const badge =
            e.tooHeavy ? <span class="badge warn">{t('Back to {w} · increase delayed', { w: fmtKg(e.sets.find((x) => !x.done)?.weight ?? e.target.weight) })}</span> :
            status === 'increase' ? <span class="badge accent">↑ {t('Go up to {w}', { w: fmtKg(e.target.weight) })}</span> :
            status === 'reduce' ? <span class="badge warn">↓ {t('Lower to {w}', { w: fmtKg(e.target.weight) })}</span> :
            status === 'deload' ? <span class="badge teal">{t('Deload · lighter')}</span> :
            status === 'pain' ? <span class="badge bad">{t('Easy · pain last time')}</span> :
            isFirst ? <span class="badge">{t('First time')}</span> : <span class="badge">{t('Same weight · beat your reps')}</span>;
          return (
            <div class={`ex-card mt12 ${isOpen ? 'open' : ''}`} key={ei} style={allDone && !isOpen ? { opacity: 0.7 } : undefined}>
              {isOpen && <div style={{ marginBottom: '12px' }}><Demo ex={ex} compact /></div>}
              <div class="row" onClick={() => setOpen(isOpen ? -1 : ei)}>
                {!isOpen && <div class="ex-thumb"><AnimThumb ex={ex} /></div>}
                <div class="grow">
                  <div class={isOpen ? 'ex-name en' : 'en'} style={isOpen ? undefined : { fontWeight: 700 }}>{ex.name}</div>
                  <div class="tiny"><span class="num">{e.target.sets} × {e.target.repLo}–{e.target.repHi}{ex.timed ? 's' : ''}</span> · {t('rest')} <span class="num">{fmtRest(e.target.rest)}</span> · {t('leave {r} in reserve', { r: e.target.rir })}</div>
                  <div class="row mt8 wrap" style={{ gap: '6px' }}>{badge}{allDone && <span class="badge teal">{t('Done ✓')}</span>}</div>
                </div>
              </div>
              {isOpen && (
                <div class="mt12">
                  {pe?.last && <div class="sub" style={{ fontSize: '14px' }}>{t('Last time ({d})', { d: prettyDate(pe.last.date) })}: <b class="en" style={{ color: 'var(--text)' }}>{fmtKg(pe.last.weight)} × {pe.last.reps.join(', ')}</b></div>}
                  {pe?.note && <div class="tiny mt8">{pe.note}</div>}
                  {status === 'increase' && !e.tooHeavy && pe?.last && !e.sets.every((x) => x.done) && (
                    <button class="btn small mt8" onClick={() => { actions.tooHeavy(ei, pe.last!.weight); toast(t('Back to {w}. We’ll wait before trying again.', { w: fmtKg(pe.last!.weight) })); }}>{t('Couldn’t lift it — go back to {w}', { w: fmtKg(pe.last.weight) })}</button>
                  )}
                  {pe?.role === 'main' && ei === w.exercises.findIndex((x) => plan.exercises.find((y) => y.exercise.id === x.exerciseId)?.role === 'main') && e.target.weight > 0 && !e.sets.some((x) => x.done) && (
                    <div class="tiny mt8">{t('Warm-up sets first')}: <span class="num">{warmupSets(e.sets[0].weight, ex.load.kind === 'dumbbell').map((x) => `${fmtKg(x.weight)} × ${x.reps}`).join(' → ')}</span></div>
                  )}
                  {isFirst && ex.load.kind !== 'bodyweight' && !e.sets.some((s) => s.done) && (
                    <div class="card mt12" style={{ background: 'var(--accent-soft)' }}>
                      <div style={{ fontWeight: 700 }}>{t('What weight are you using?')}</div>
                      <div class="tiny mt8">{t('Suggested start: {w}{per}. Change it to what you actually lift — the app saves it and tells you when to go up.', { w: fmtKg(e.target.weight), per: ex.load.perHand ? t(' per dumbbell') : '' })}</div>
                      <div class="row between mt12">
                        <Stepper value={e.sets[0].weight} step={ex.load.kind === 'dumbbell' ? (e.sets[0].weight >= 10 ? 2.5 : 1) : 2.5} onChange={(v) => actions.updateSet(ei, 0, { weight: v })} fmt={(v) => `${v} kg`} />
                      </div>
                    </div>
                  )}
                  <div class="row mt12" style={{ gap: '8px' }}>
                    <button class="btn small" onClick={() => setDetail({ ei })}><Icon.play /> {t('How to')}</button>
                    <button class="btn small" onClick={() => setPick(ei)}><Icon.swap /> {t('Swap')}</button>
                    <button class={`btn small ${e.pain ? 'danger' : ''}`} onClick={() => { actions.flagPain(ei, !e.pain); if (!e.pain) toast(t('Noted — weight will be reduced next time. Consider swapping.')); }}>{e.pain ? t('Pain flagged') : t('Felt pain')}</button>
                  </div>
                  <div class="set-grid mt16">
                    <span class="hd">{t('Set')}</span><span class="hd">{ex.load.kind === 'bodyweight' ? t('Extra kg') : ex.load.perHand ? t('kg / hand') : 'kg'}</span><span class="hd">{ex.timed ? t('Seconds') : t('Reps')}</span><span class="hd">RIR</span><span />
                  </div>
                  {e.sets.map((s, si) => (
                    <div key={si}>
                      <div class={`set-grid set-row ${s.done ? 'done' : ''} ${!s.done && e.sets.findIndex((x) => !x.done) === si ? 'cur' : ''}`} style={{ marginTop: '6px' }}>
                        <span class="idx">{si + 1}</span>
                        <input class="num-in" inputMode="decimal" value={s.weight} onChange={(ev) => actions.updateSet(ei, si, { weight: parseFloat((ev.target as HTMLInputElement).value.replace(',', '.')) || 0 })} />
                        <input class="num-in" inputMode="numeric" value={s.reps} onChange={(ev) => actions.updateSet(ei, si, { reps: parseInt((ev.target as HTMLInputElement).value) || 0 })} />
                        <select class="rir-sel" value={s.failed ? 'F' : s.rir ?? ''} onChange={(ev) => { const v = (ev.target as HTMLSelectElement).value; actions.updateSet(ei, si, { rir: v === '' ? undefined : Number(v) }); }}>
                          <option value="">RIR</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4+</option>
                          {s.failed && <option value="F">✗</option>}
                        </select>
                        <button class={`check ${s.done ? 'on' : ''}`} aria-label={t('Set {n} done', { n: si + 1 })} aria-pressed={s.done} onClick={() => completeSet(ei, si)}><Icon.check /></button>
                      </div>
                      {!s.done && <button class="link" style={{ marginInlineStart: '36px', marginTop: '4px', fontSize: '13px' }} onClick={() => setFail({ ei, si })}>{t('Couldn’t finish this set?')}</button>}
                      {s.failed && <div class="tiny warn" style={{ marginInlineStart: '36px', marginTop: '4px' }}>{t('Stopped at rep {r}', { r: s.reps })}</div>}
                    </div>
                  ))}
                  {ex.load.kind === 'barbell' && (() => {
                    const cur = e.sets.find((x) => !x.done) ?? e.sets[e.sets.length - 1];
                    const bar = ex.equipment.includes('ezbar') ? 10 : 20;
                    if (!cur || cur.weight <= bar) return null;
                    const pl = platesPerSide(cur.weight, bar);
                    return <div class="plates mt12"><span class="tiny">{t('Each side ({b} kg bar)', { b: bar })}</span><span class="num" dir="ltr">{plateText(pl.side)}</span>{!pl.exact && <span class="tiny warn">{t('closest: {w} kg', { w: pl.loaded })}</span>}</div>;
                  })()}
                  <div class="row mt12" style={{ gap: '8px' }}>
                    <button class="btn small" aria-label={t('Add set')} onClick={() => actions.addSet(ei)}><Icon.plus /> {t('Set')}</button>
                    <button class="btn small" aria-label={t('Remove set')} onClick={() => actions.removeSet(ei)}><Icon.minus /> {t('Set')}</button>
                    <span class="tiny grow" style={{ textAlign: 'end' }}>{t('RIR = reps you could still do')}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <button class="ex-card mt12 row between" style={{ width: '100%', textAlign: 'start', ...(w.cooldownDone ? { opacity: 0.6 } : {}) }} onClick={() => setRoutine('cooldown')}>
          <div class="row"><span class="num-dot" style={{ background: 'rgba(59,130,246,.16)', color: 'var(--blue)' }}><Icon.stretch /></span><div><div class="h3">{t('Cool-down stretch')}</div><div class="tiny">{t('5 min · for the muscles you trained')}</div></div></div>
          {w.cooldownDone ? <span class="badge accent">✓</span> : <span class="link">{t('Open')}</span>}
        </button>
        <button class="btn block primary mt24" onClick={() => setFinish(true)}>{t('Finish workout')}</button>
        <button class="btn block ghost mt8 danger" onClick={() => { if (confirm(t('Discard this workout? Nothing will be saved.'))) { actions.discardWorkout(); onClose(); } }}>{t('Discard workout')}</button>
      </div>

      {rest && <RestBar rest={rest} onDone={restOver}
        onAdd={() => { const end = rest.end + 30000; setRest({ ...rest, end, total: rest.total + 30 }); native.scheduleRestEnd(Math.ceil((end - Date.now()) / 1000), rest.label); }}
        onSkip={() => { setRest(null); native.cancelRestEnd(); }} />}

      {fail && (() => {
        const e = w.exercises[fail.ei]; const ex = EX_BY_ID[e.exerciseId];
        const max = Math.max(e.target.repHi, e.sets[fail.si].reps);
        return (
          <Sheet onClose={() => setFail(null)}>
            <div class="h3">{t('Where did you stop?')}</div>
            <div class="sub mt8">{t('Tap the last rep you completed with good form. The app uses this to set your weight.')}</div>
            <div class="grid4 mt16" style={{ direction: 'ltr' }}>
              {Array.from({ length: max + 1 }, (_, n) => n).map((n) => (
                <button class="btn" key={n} onClick={() => {
                  actions.updateSet(fail.ei, fail.si, { reps: n, failed: true, done: true, rir: 0 });
                  native.haptic('warning');
                  const pending = e.sets.some((x, i) => i > fail.si && !x.done);
                  if (n <= e.target.repLo - 2 && pending && ex.load.kind !== 'bodyweight') setDrop({ ei: fail.ei, si: fail.si, to: nextLoadStep(ex, e.sets[fail.si].weight, -1, n <= e.target.repLo - 4 ? 2 : 1) });
                  else startRest(e.target.rest, t('Recover, then try the next set'));
                  setFail(null);
                }}>{n}</button>
              ))}
            </div>
          </Sheet>
        );
      })()}

      {drop && (
        <Sheet onClose={() => setDrop(null)}>
          <div class="h3">{t('Lower the weight for the next sets?')}</div>
          <div class="sub mt8">{t('You stopped well short of {lo} reps. Dropping to {w} lets you finish quality sets — that builds more muscle than grinding failed reps.', { lo: w.exercises[drop.ei].target.repLo, w: fmtKg(drop.to) })}</div>
          <div class="row mt16">
            <button class="btn grow" onClick={() => { setDrop(null); startRest(w.exercises[drop.ei].target.rest, t('Rest, then try again')); }}>{t('Keep weight')}</button>
            <button class="btn primary grow" onClick={() => { actions.updateSet(drop.ei, drop.si + 1, { weight: drop.to }); startRest(w.exercises[drop.ei].target.rest, t('Next set at {w}', { w: fmtKg(drop.to) })); setDrop(null); }}>{t('Drop to {w}', { w: fmtKg(drop.to) })}</button>
          </div>
        </Sheet>
      )}

      {detail && (
        <ExerciseDetail exId={w.exercises[detail.ei].exerciseId} onClose={() => setDetail(null)} slotType={w.sessionType} slotKey={w.exercises[detail.ei].slot.split('.')[1]}
          onSwap={(id) => { setSwap({ ei: detail.ei, to: id }); }} />
      )}
      {pick !== null && (
        <Sheet onClose={() => setPick(null)}>
          <div class="h3">{t('Swap for')} <span class="en">{EX_BY_ID[w.exercises[pick].exerciseId].name}</span></div>
          <div class="card mt12">
            {alternativesFor(w.exercises[pick].exerciseId, st.profile!, w.sessionType, w.exercises[pick].slot.split('.')[1]).slice(0, 6).map((a) => (
              <div class="ex-row" key={a.id}>
                <div class="ex-thumb"><AnimThumb ex={a} /></div>
                <div class="grow"><div class="row" style={{ gap: '6px' }}><TierBadge id={a.id} /><span class="en" style={{ fontWeight: 600 }}>{a.name}</span></div><div class="tiny">{exText(a).primary}{a.avoid.some((l) => st.profile!.limitations.includes(l)) ? ' · ' + t('may bother a sensitive area') : ''}</div></div>
                <button class="btn small" onClick={() => { const ei = pick; setPick(null); setSwap({ ei, to: a.id }); }}>{t('Use')}</button>
              </div>
            ))}
            {!alternativesFor(w.exercises[pick].exerciseId, st.profile!, w.sessionType, w.exercises[pick].slot.split('.')[1]).length && <div class="tiny">{t('No alternatives with your current equipment.')}</div>}
          </div>
        </Sheet>
      )}
      {swap && (
        <Sheet onClose={() => setSwap(null)}>
          <div class="h3">{t('Swap to')} <span class="en">{EX_BY_ID[swap.to].name}</span></div>
          <div class="sub mt8">{t('Just for today, or replace it in your plan from now on?')}</div>
          <div class="col mt16">
            <button class="btn" onClick={() => { actions.swapInWorkout(swap.ei, swap.to, false); setSwap(null); setDetail(null); toast(t('Swapped for today')); }}>{t('Just today')}</button>
            <button class="btn primary" onClick={() => { actions.swapInWorkout(swap.ei, swap.to, true); setSwap(null); setDetail(null); toast(t('Swapped in your plan')); }}>{t('Always use this')}</button>
          </div>
        </Sheet>
      )}
      {finish && <FinishSheet w={w} onCancel={() => setFinish(false)} onSaved={onSaved} />}
      {routine && <RoutinePlayer routine={routine === 'warmup' ? warmup(w.sessionType, routineOpts(getState().profile!)) : cooldown(w.sessionType, routineOpts(getState().profile!))} onClose={() => setRoutine(null)} onDone={() => { actions.markRoutine(routine); setRoutine(null); }} />}
    </div>
  );
}

/** Workout clock: re-renders only itself, once a second. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const sec = Math.max(0, Math.floor((now - since) / 1000));
  return <span class="num">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span>;
}

/** Rest countdown. The progress bar is a pure CSS (GPU) animation, so it stays smooth even while JavaScript is busy. */
function RestBar({ rest, onDone, onAdd, onSkip }: { rest: { end: number; total: number; label: string }; onDone: () => void; onAdd: () => void; onSkip: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, []);
  useEffect(() => { if (now >= rest.end) onDone(); }, [now, rest.end]);
  const sec = Math.max(0, Math.ceil((rest.end - now) / 1000));
  const left = Math.max(0, rest.end - Date.now());
  return (
    <div class="rest-bar" role="timer" aria-live="off">
      <i class="rest-fill" key={rest.end} style={{ animationDuration: `${left}ms`, transform: `scaleX(${left / (rest.total * 1000)})` }} />
      <div class="grow">
        <div class="lbl">{t('Rest')}</div>
        <div class="t">{`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}</div>
        <div class="tiny" style={{ fontWeight: 600, marginTop: '2px' }}>{rest.label}</div>
      </div>
      <button class="btn small" onClick={onAdd}>+30s</button>
      <button class="btn small dark" onClick={onSkip}>{t('Skip')}</button>
    </div>
  );
}

function FinishSheet({ w, onCancel, onSaved }: { w: WorkoutLog; onCancel: () => void; onSaved: (w: WorkoutLog) => void }) {
  const [rating, setRating] = useState<number | undefined>();
  const done = w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  return (
    <Sheet onClose={onCancel}>
      <div class="h3">{t('Finish workout?')}</div>
      <div class="sub mt8">{t('{n} sets logged.', { n: done })} {done === 0 ? t('Nothing logged yet — tick sets with ✓ first.') : ''}</div>
      <div class="tiny mt16">{t('How hard was today overall?')}</div>
      <div class="grid4 mt8" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
        {['😌', '🙂', '😤', '🥵', '💀'].map((em, i) => <button key={i} class={`btn ${rating === i + 1 ? 'primary' : ''}`} onClick={() => setRating(i + 1)}>{em}</button>)}
      </div>
      <div class="row mt16">
        <button class="btn grow" onClick={onCancel}>{t('Keep training')}</button>
        <button class="btn primary grow" disabled={done === 0} onClick={() => { const before = getState().active!; actions.finishWorkout(rating); native.haptic('success'); onSaved({ ...before, finishedAt: Date.now(), rating }); }}>{t('Save workout')}</button>
      </div>
    </Sheet>
  );
}

export function WorkoutSummary({ saved, onDone }: { saved: WorkoutLog; onDone: () => void }) {
  const st = getState();
  const done = saved.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
  const vol = saved.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).reduce((b, s) => b + s.weight * s.reps, 0), 0);
  const prs = prsInWorkout(saved, st.workouts);
  const next = buildSession(saved.sessionType, { ...st, active: null }, saved.date).exercises.filter((x) => saved.exercises.some((e) => e.exerciseId === x.exercise.id && e.sets.some((s) => s.done)));
  return (
    <Sheet onClose={onDone}>
      <div class="center"><div class="h1 pr-pop">{t('Workout saved')}</div><div class="sub">{t('{s} sets · {v} kg total volume · {m} min', { s: done, v: Math.round(vol), m: Math.max(1, Math.round(((saved.finishedAt ?? Date.now()) - saved.startedAt) / 60000)) })}</div></div>
      {prs.length > 0 && <div class="card hero mt16 pr-pop"><div class="h3">{t('New personal record')}</div><ul class="clean">{prs.map((id) => <li><span class="en">{EX_BY_ID[id].name}</span> — {t('est. max')} {Math.round(Math.max(...saved.exercises.find((e) => e.exerciseId === id)!.sets.filter((s) => s.done).map((s) => e1rm(s.weight, s.reps))))} kg</li>)}</ul></div>}
      <div class="h2">{t('Next time')}</div>
      <div class="card">
        {next.map((x) => (
          <div class="kv" key={x.exercise.id}><span class="en">{x.exercise.name}</span><span class={`num ${x.status === 'increase' ? 'accent' : x.status === 'reduce' ? 'warn' : ''}`}>{x.status === 'increase' ? '↑ ' : x.status === 'reduce' ? '↓ ' : ''}{fmtKg(x.weight)} × {x.repTargets.join('/')}</span></div>
        ))}
      </div>
      <button class="btn primary block mt16" onClick={onDone}>{t('Done')}</button>
    </Sheet>
  );
}

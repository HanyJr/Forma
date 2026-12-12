import { useMemo, useState } from 'preact/hooks';
import { EX_BY_ID } from '../data/exercises';
import { cooldown, warmup } from '../data/warmup';
import { DOW_LONG, prettyDate } from '../engine/dates';
import { targets } from '../engine/nutrition';
import { buildSession, SESSION_FOCUS, SESSION_TITLE, todayPlan, weekSchedule } from '../engine/program';
import { comma, t } from '../i18n';
import { actions, today, useStore } from '../state/store';
import { AnimThumb, fmtKg, Icon, Sheet, Stepper } from './common';
import { ProposalCard } from './Proposals';
import { RoutinePlayer } from './Routine';

export function Today({ openWorkout, openExercise, openSettings, goTab }: { openWorkout: () => void; openExercise: (id: string, slot?: string) => void; openSettings: () => void; goTab: (t: string) => void }) {
  const st = useStore();
  const p = st.profile!;
  const d = today();
  const tp = todayPlan(st, d);
  const sched = weekSchedule(st, d, d);
  const nextDay = sched.find((x) => x.type && !x.done && x.date >= d);
  const type = tp.type ?? nextDay?.type ?? null;
  const session = useMemo(() => (type ? buildSession(type, { ...st, active: null }, nextDay?.date ?? d) : null), [type, st.workouts.length, st.swaps, p, st.forceDeloadWeek]);
  const tg = targets(p);
  const check = st.checks.find((c) => c.date === d);
  const pending = st.proposals.filter((x) => x.status === 'pending');
  const lastReview = st.reviews[st.reviews.length - 1];
  const [weightSheet, setWeightSheet] = useState(false);
  const [routine, setRoutine] = useState<'warmup' | 'cooldown' | null>(null);
  const todayW = st.weights.find((w) => w.date === d);
  const changes = session?.exercises.filter((e) => e.status === 'increase' || e.status === 'reduce' || e.status === 'pain') ?? [];
  const hour = new Date().getHours();
  const greet = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');

  return (
    <div class="screen">
      <div class="row between">
        <div class="h-eyebrow">{t(DOW_LONG[new Date().getDay()])} · {prettyDate(d)}</div>
        <button class="icon-btn" onClick={openSettings} aria-label={t('Settings')}><Icon.gear /></button>
      </div>
      <div class="h1">{greet}{p.name ? comma() + p.name : ''}</div>

      {st.active ? (
        <div class="card hero mt12 tap" onClick={openWorkout}>
          <div class="h-eyebrow">{t('In progress')}</div>
          <div class="h3 mt8" style={{ fontSize: '20px' }}>{t(SESSION_TITLE[st.active.sessionType])}</div>
          <button class="btn primary block mt12">{t('Continue workout')}</button>
        </div>
      ) : tp.doneToday ? (
        <div class="card hero mt12">
          <div class="h3" style={{ fontSize: '20px' }}>{t('Workout done today ✓')}</div>
          <div class="sub mt8">{t('Great work. Eat your targets, sleep 7–9 hours — that is when the muscle is built.')}</div>
          {nextDay && nextDay.date > d && <div class="tiny mt8">{t('Next: {s} on {d}', { s: t(SESSION_TITLE[nextDay.type!]), d: prettyDate(nextDay.date) })}</div>}
          {st.workouts[st.workouts.length - 1] && <button class="btn small mt12" onClick={() => setRoutine('cooldown')}>{t('Stretch now')}</button>}
        </div>
      ) : session && type ? (
        <div class="card hero mt12">
          <div class="row between">
            <div class="h-eyebrow">{tp.isTrainingDay ? t('Today’s workout') : t('Rest day · next up {d}', { d: nextDay ? prettyDate(nextDay.date) : '' })}</div>
            <span class="badge">{session.minutes} {t('min')}</span>
          </div>
          <div class="h3 mt8" style={{ fontSize: '22px' }}>{t(session.title)}</div>
          <div class="tiny">{t(SESSION_FOCUS[type])}</div>
          <div class="tiny mt8">{t(session.week.label, { n: session.week.blockWeek, m: session.week.blockLen - 1, rir: session.week.rir })}</div>
          <div class="mt12">
            {session.exercises.map((e, i) => (
              <div class="ex-row" key={e.slot} onClick={() => openExercise(e.exercise.id, e.slot)}>
                <div class="ex-thumb"><AnimThumb ex={e.exercise} /></div>
                <div class="grow">
                  <div class="en" style={{ fontWeight: 600, fontSize: '15px' }}>{i + 1}. {e.exercise.name}</div>
                  <div class="tiny"><span class="num">{e.sets} × {e.repLo}–{e.repHi}</span> · <span class="num">{e.weight > 0 ? fmtKg(e.weight) : t('Bodyweight')}</span></div>
                </div>
                {e.status === 'increase' && <span class="badge accent">↑</span>}
                {e.status === 'reduce' && <span class="badge warn">↓</span>}
              </div>
            ))}
          </div>
          {tp.isTrainingDay ? (
            <>
              <button class="btn block mt12" onClick={() => setRoutine('warmup')}>{t('Warm-up first (5 min)')}</button>
              <button class="btn primary block mt8" onClick={() => { actions.startWorkout(type); openWorkout(); }}>{t('Start workout')}</button>
              <button class="link mt12" style={{ display: 'block', margin: '12px auto 0' }} onClick={() => { if (confirm(t('Skip this session? The plan moves to the next one.'))) actions.skipNext(); }}>{t('Skip this session')}</button>
            </>
          ) : (
            <>
              <div class="sub mt12">{t('Rest day. Muscles grow while you recover — light walking is great.')}</div>
              <button class="btn block mt12" onClick={() => { actions.startWorkout(type); openWorkout(); }}>{t('Train anyway')}</button>
            </>
          )}
        </div>
      ) : null}

      {changes.length > 0 && !st.active && !tp.doneToday && (
        <div class="card mt12">
          <div class="h3">{t('Weight changes for this workout')}</div>
          {changes.map((e) => (
            <div class="kv" key={e.slot}>
              <span class="en">{e.exercise.name}</span>
              <span class={e.status === 'increase' ? 'accent' : 'warn'}>{e.status === 'increase' ? '↑ ' : '↓ '}{fmtKg(e.last?.weight ?? 0)} → {fmtKg(e.weight)}</span>
            </div>
          ))}
          <div class="tiny mt8">{t('Can’t manage the new weight? Tap “Couldn’t lift it” in the workout — the app goes back and waits.')}</div>
        </div>
      )}

      {pending.length > 0 && (
        <>
          <div class="section-title">{t('Suggestions waiting for you')}</div>
          {lastReview && pending.some((x) => x.source === 'weekly') && <div class="card"><div class="h3">{t('Weekly review')}</div><ul class="clean">{lastReview.summary.map((s) => <li>{s}</li>)}</ul></div>}
          {pending.map((x) => <ProposalCard key={x.id} p={x} />)}
        </>
      )}

      <div class="section-title">{t('Today’s nutrition')}</div>
      <div class="card tap" onClick={() => goTab('food')}>
        <div class="row" style={{ gap: '16px' }}>
          <div class="stat"><b style={{ fontSize: '28px' }}>{tg.kcal}</b><span>{t('kcal / day')}</span></div>
          <div class="grid3 grow">
            <div class="stat"><b>{tg.p}+ g</b><span>{t('Protein')}</span></div>
            <div class="stat"><b>{tg.c}g</b><span>{t('Carbs')}</span></div>
            <div class="stat"><b>{tg.f}g</b><span>{t('Fat')}</span></div>
          </div>
        </div>
        <div class="divider" />
        <div class="tiny">{t('Did you hit your targets today?')}</div>
        <div class="row mt8" onClick={(e) => e.stopPropagation()}>
          {(['yes', 'partly', 'no'] as const).map((v) => <button class={`chip ${check?.nutrition === v ? 'on' : ''}`} onClick={() => actions.check({ nutrition: v })}>{t(v === 'yes' ? 'Yes' : v === 'partly' ? 'Partly' : 'No')}</button>)}
        </div>
      </div>

      <div class="section-title">{t('Check-in')}</div>
      <div class="card">
        <div class="row between">
          <div><div class="h3">{t('Morning weight')}</div><div class="tiny">{todayW ? t('Logged: {w} kg', { w: todayW.kg }) : t('Weigh in after waking, before eating')}</div></div>
          <button class="btn small" onClick={() => setWeightSheet(true)}>{todayW ? t('Edit') : t('Log')}</button>
        </div>
        <div class="divider" />
        {(['sleep', 'energy', 'soreness'] as const).map((k) => (
          <div class="row between" style={{ padding: '6px 0' }} key={k}>
            <span class="sub">{t(k === 'sleep' ? 'Sleep quality' : k === 'energy' ? 'Energy' : 'Muscle soreness')}</span>
            <div class="row" style={{ gap: '4px' }}>
              {[1, 2, 3, 4, 5].map((n) => <button key={n} class={`chip ${check?.[k] === n ? 'on' : ''}`} style={{ padding: '6px 10px' }} onClick={() => actions.check({ [k]: n })}>{n}</button>)}
            </div>
          </div>
        ))}
        <div class="tiny mt8">{t('1 = bad, 5 = great (soreness: 5 = very sore). The weekly review uses this to adjust your plan.')}</div>
      </div>

      <div class="section-title">{t('This week')}</div>
      <div class="week">
        {sched.map((x) => (
          <div class={`day ${x.type ? 'train' : ''} ${x.done ? 'done' : ''} ${x.isToday ? 'today' : ''}`} key={x.date}>
            <span class="dow">{t(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.dow])}</span>
            <span class="num">{Number(x.date.slice(8))}</span>
            <span class="tag">{x.skipped ? t('Skipped') : x.type ? t(SESSION_TITLE[x.type]) : t('Rest')}</span>
          </div>
        ))}
      </div>

      {weightSheet && <WeightSheet initial={todayW?.kg ?? p.weightKg} onClose={() => setWeightSheet(false)} />}
      {routine && type && <RoutinePlayer routine={routine === 'warmup' ? warmup(type) : cooldown(st.workouts[st.workouts.length - 1]?.sessionType ?? type)} onClose={() => setRoutine(null)} onDone={() => { const r = routine; setRoutine(null); if (r === 'warmup') { actions.startWorkout(type); actions.markRoutine('warmup'); openWorkout(); } }} />}
    </div>
  );
}

export function WeightSheet({ initial, onClose }: { initial: number; onClose: () => void }) {
  const [v, setV] = useState(initial);
  return (
    <Sheet onClose={onClose}>
      <div class="h3">{t('Morning weight')}</div>
      <div class="sub mt8">{t('Same time each day, after the bathroom, before food. Daily swings of 1–2 kg are normal — the app looks at the weekly average.')}</div>
      <div class="row mt16" style={{ justifyContent: 'center' }}><Stepper value={v} step={0.1} min={30} onChange={setV} fmt={(x) => `${x.toFixed(1)} kg`} /></div>
      <button class="btn primary block mt16" onClick={() => { actions.logWeight(Math.round(v * 10) / 10); onClose(); }}>{t('Save')}</button>
    </Sheet>
  );
}
void EX_BY_ID;

import { useState } from 'preact/hooks';
import { EX_BY_ID } from '../data/exercises';
import { prettyDate } from '../engine/dates';
import { targets } from '../engine/nutrition';
import { buildSession, effectiveSplit, SESSION_TITLE, sequenceFor } from '../engine/program';
import { personalRecords } from '../engine/progression';
import { strengthTrend, weightTrend } from '../engine/review';
import { t } from '../i18n';
import { actions, today, useStore } from '../state/store';
import { fmtKg, LineChart, Seg, Sheet, Stepper } from './common';
import { PhotosTab } from './Photos';
import { ProposalCard } from './Proposals';
import { WeightSheet } from './Today';

export function Progress({ openExercise }: { openExercise: (id: string) => void }) {
  const st = useStore();
  const p = st.profile!;
  const [tab, setTab] = useState<'body' | 'photos' | 'strength' | 'history'>('body');
  const [ws, setWs] = useState(false);
  const [ms, setMs] = useState(false);
  const trend = weightTrend(st);
  const prs = personalRecords(st.workouts);
  const done = st.workouts.filter((w) => w.finishedAt && !w.skipped).sort((a, b) => (a.date < b.date ? 1 : -1));
  const mainLifts = [...new Set(done.flatMap((w) => w.exercises.map((e) => e.exerciseId)).filter((id) => EX_BY_ID[id]?.compound))];
  const tg = targets(p);
  const first = trend[0], last = trend[trend.length - 1];
  // current working weights + next targets for every exercise in the plan
  const plan = sequenceFor(effectiveSplit(p), p.trainingDays.length).flatMap((tp) => buildSession(tp, { ...st, active: null }, today()).exercises);
  const uniq = plan.filter((e, i) => plan.findIndex((x) => x.exercise.id === e.exercise.id) === i);

  return (
    <div class="screen screen-anim">
      <div class="h1">{t('Progress')}</div>
      <Seg value={tab} options={[{ v: 'body', label: t('Body') }, { v: 'photos', label: t('Photos') }, { v: 'strength', label: t('Strength') }, { v: 'history', label: t('History') }]} onChange={setTab} />

      {tab === 'body' && (
        <>
          <div class="card mt16">
            <div class="row between"><div class="h3">{t('Body weight')}</div><button class="btn small" onClick={() => setWs(true)}>{t('Log weight')}</button></div>
            <div class="grid3 mt12">
              <div class="stat"><b>{last ? last.kg : p.weightKg}</b><span>{t('Current kg')}</span></div>
              <div class="stat"><b>{last ? last.avg : '–'}</b><span>{t('7-day avg')}</span></div>
              <div class="stat"><b>{first && last ? `${last.avg - first.avg >= 0 ? '+' : ''}${(last.avg - first.avg).toFixed(1)}` : '–'}</b><span>{t('Since start')}</span></div>
            </div>
            <div class="mt12"><LineChart points={trend.map((x) => ({ x: x.date, y: x.avg }))} points2={trend.map((x) => ({ x: x.date, y: x.kg }))} unit="" /></div>
            <div class="tiny">{t('Solid line = 7-day average (what matters). Dotted = daily weigh-ins.')} {t('Target pace: {r}%/week.', { r: `${tg.weeklyRate[0]} – ${tg.weeklyRate[1]}` })}</div>
          </div>
          <div class="card">
            <div class="row between"><div class="h3">{t('Measurements')}</div><button class="btn small" onClick={() => setMs(true)}>{t('Add')}</button></div>
            {st.measures.length ? st.measures.slice(-5).reverse().map((m) => (
              <div class="kv" key={m.date}><span>{prettyDate(m.date)}</span><span>{[m.chest && `${t('Chest')} ${m.chest}`, m.arm && `${t('Arm')} ${m.arm}`, m.waist && `${t('Waist')} ${m.waist}`, m.thigh && `${t('Thigh')} ${m.thigh}`].filter(Boolean).join(' · ')} cm</span></div>
            )) : <div class="tiny mt8">{t('Measure chest, arm, waist and thigh every 2–4 weeks — great for seeing muscle gain the scale can’t show.')}</div>}
          </div>
          {st.reviews.length > 0 && (
            <>
              <div class="section-title">{t('Weekly reviews')}</div>
              {[...st.reviews].reverse().slice(0, 4).map((r) => (
                <div class="card" key={r.id}>
                  <div class="tiny">{t('Week of {d}', { d: prettyDate(r.weekStart) })}</div>
                  <ul class="clean">{r.summary.map((s) => <li>{s}</li>)}</ul>
                  {st.proposals.filter((x) => r.proposalIds.includes(x.id)).map((x) => <div class="mt8"><ProposalCard p={x} /></div>)}
                </div>
              ))}
            </>
          )}
          <button class="btn block mt16" onClick={() => actions.forceReview()}>{t('Run weekly review now')}</button>
        </>
      )}

      {tab === 'photos' && <PhotosTab />}

      {tab === 'strength' && (
        <>
          <div class="section-title">{t('Your weights')}</div>
          <div class="card">
            {uniq.map((e) => (
              <div class="kv" key={e.exercise.id} onClick={() => openExercise(e.exercise.id)}>
                <span class="en">{e.exercise.name}</span>
                <span class={`num ${e.status === 'increase' ? 'accent' : e.status === 'reduce' ? 'warn' : ''}`}>
                  {e.weight > 0 || (e.last && e.last.weight > 0)
                    ? <>{e.last ? `${fmtKg(e.last.weight)} → ` : ''}{fmtKg(e.weight)}{e.status === 'increase' ? ' ↑' : e.status === 'reduce' ? ' ↓' : ''}</>
                    : <>{t('Bodyweight')}{e.status === 'increase' ? ' · ' + t('add reps') : ''}</>}
                </span>
              </div>
            ))}
            <div class="tiny mt8">{t('Left: what you lifted last time. Right: what to use next time.')}</div>
          </div>
          {mainLifts.length === 0 && <div class="card mt12"><div class="tiny">{t('Finish your first workout to see strength charts and personal records.')}</div></div>}
          {mainLifts.map((id) => {
            const tr = strengthTrend(st, id);
            const pr = prs[id];
            return (
              <div class="card" key={id} onClick={() => openExercise(id)}>
                <div class="row between"><div class="h3 en">{EX_BY_ID[id].name}</div>{pr && <span class="badge accent">PR {fmtKg(pr.bestWeight)} × {pr.bestWeightReps}</span>}</div>
                <div class="tiny">{t('Estimated 1-rep max')}: {pr ? Math.round(pr.bestE1rm) : '–'} kg</div>
                <LineChart points={tr.map((x) => ({ x: x.date, y: x.e1rm }))} />
              </div>
            );
          })}
        </>
      )}

      {tab === 'history' && (
        <>
          <div class="grid3 mt16">
            <div class="card stat" style={{ marginTop: 0 }}><b>{done.length}</b><span>{t('Workouts')}</span></div>
            <div class="card stat" style={{ marginTop: 0 }}><b>{done.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.filter((s) => s.done).length, 0), 0)}</b><span>{t('Sets')}</span></div>
            <div class="card stat" style={{ marginTop: 0 }}><b>{Object.keys(prs).length}</b><span>{t('Exercises')}</span></div>
          </div>
          {done.length === 0 && <div class="card mt12"><div class="tiny">{t('No workouts yet.')}</div></div>}
          {done.map((w) => (
            <div class="card" key={w.id}>
              <div class="row between"><div class="h3">{t(SESSION_TITLE[w.sessionType])}</div><span class="tiny">{prettyDate(w.date)} · {Math.round(((w.finishedAt ?? w.startedAt) - w.startedAt) / 60000)} {t('min')}</span></div>
              {w.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => (
                <div class="kv" key={e.exerciseId}><span class="en">{EX_BY_ID[e.exerciseId]?.name}</span><span class="en">{e.sets.filter((s) => s.done).map((s) => `${s.weight || 'BW'}×${s.reps}${s.failed ? '✗' : ''}`).join('  ')}</span></div>
              ))}
            </div>
          ))}
        </>
      )}
      {ws && <WeightSheet initial={last?.kg ?? p.weightKg} onClose={() => setWs(false)} />}
      {ms && <MeasureSheet onClose={() => setMs(false)} />}
    </div>
  );
}

function MeasureSheet({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const prev = st.measures[st.measures.length - 1];
  const [m, setM] = useState({ chest: prev?.chest ?? 90, arm: prev?.arm ?? 28, waist: prev?.waist ?? 75, thigh: prev?.thigh ?? 48 });
  return (
    <Sheet onClose={onClose}>
      <div class="h3">{t('Measurements (cm)')}</div>
      <div class="col mt12">
        {(['chest', 'arm', 'waist', 'thigh'] as const).map((k) => (
          <div class="row between" key={k}><span class="sub">{t(k === 'chest' ? 'Chest' : k === 'arm' ? 'Arm' : k === 'waist' ? 'Waist' : 'Thigh')}</span><Stepper value={m[k]} step={0.5} onChange={(v) => setM({ ...m, [k]: v })} /></div>
        ))}
      </div>
      <button class="btn primary block mt16" onClick={() => { actions.logMeasure({ date: today(), ...m }); onClose(); }}>{t('Save')}</button>
    </Sheet>
  );
}

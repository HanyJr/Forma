import { useMemo, useState } from 'preact/hooks';
import { GROUP_LABEL, type Group } from '../data/exercises';
import { RULE_BY_ID } from '../data/knowledge';
import { prettyDate } from '../engine/dates';
import {
  buildSession, effectiveSplit, perMuscleFrequency, recommendSplit, SESSION_FOCUS, SESSION_TITLE, sequenceFor, SPLIT_TITLE, weekInfo, weeklyVolume, weekSchedule,
} from '../engine/program';
import { t } from '../i18n';
import { actions, addDays, today, useStore } from '../state/store';
import type { SessionType, SplitPref } from '../types';
import { AnimThumb, fmtKg, fmtRest } from './common';

export function Plan({ openExercise }: { openExercise: (id: string, slot?: string, type?: SessionType) => void }) {
  const st = useStore();
  const p = st.profile!;
  const d = today();
  const [weekOffset, setWeekOffset] = useState(0);
  const split = effectiveSplit(p);
  const rec = recommendSplit(p);
  const seq = sequenceFor(split, p.trainingDays.length);
  const [sel, setSel] = useState<SessionType>(seq[st.seq % seq.length]);
  const session = useMemo(() => buildSession(seq.includes(sel) ? sel : seq[0], { ...st, active: null }, d), [sel, p, st.swaps, st.workouts.length, st.forceDeloadWeek]);
  const sched = weekSchedule(st, addDays(d, weekOffset * 7), d);
  const vol = weeklyVolume(st, d);
  const wk = weekInfo(st, p, d);
  const groups = (Object.keys(vol) as Group[]).filter((g) => vol[g] > 0);

  return (
    <div class="screen screen-anim">
      <div class="h-eyebrow">{t('Your program')}</div>
      <div class="h1">{t(SPLIT_TITLE[split])}</div>
      <div class="sub">{t('{n} days a week · each muscle about {f}× a week', { n: p.trainingDays.length, f: perMuscleFrequency(split, p.trainingDays.length) })}</div>
      <div class="tiny mt8">{t(wk.label, { n: wk.blockWeek, m: wk.blockLen - 1, rir: wk.rir })}</div>

      <div class="card rec mt16">
        <div class="tiny accent" style={{ fontWeight: 700 }}>{t('MY RECOMMENDATION')}</div>
        <div class="h3 mt8">{t(rec.title)}{split === rec.split ? ' ✓' : ''}</div>
        <ul class="clean">{rec.reasons.map((r) => <li>{t(r)}</li>)}</ul>
        <div class="section-title" style={{ margin: '14px 0 6px' }}>{t('Choose your split')}</div>
        <div class="row wrap">
          {(['recommended', 'upperLower', 'ppl', 'fullBody'] as SplitPref[]).map((sp) => (
            <button class={`chip ${p.splitPref === sp ? 'on' : ''}`} onClick={() => actions.updateProfile({ splitPref: sp })}>{sp === 'recommended' ? t('Recommended') : t(SPLIT_TITLE[sp])}</button>
          ))}
        </div>
        {split === 'ppl' && p.trainingDays.length < 6 && <div class="tiny mt8">{t('PPL on {n} days rotates Push → Pull → Legs across your days, so each muscle gets ~{f}× a week. Accessories get one extra set to make up for it.', { n: p.trainingDays.length, f: perMuscleFrequency('ppl', p.trainingDays.length) })}</div>}
      </div>

      <div class="row between mt24">
        <div class="h2" style={{ margin: 0 }}>{t('Schedule')}</div>
        <div class="row" style={{ gap: '6px' }}>
          <button class="btn small" onClick={() => setWeekOffset(weekOffset - 1)}>‹</button>
          <button class="btn small" onClick={() => setWeekOffset(0)}>{t('This week')}</button>
          <button class="btn small" onClick={() => setWeekOffset(weekOffset + 1)}>›</button>
        </div>
      </div>
      <div class="week mt12">
        {sched.map((x) => (
          <div class={`day ${x.type ? 'train' : ''} ${x.done ? 'done' : ''} ${x.isToday ? 'today' : ''}`} key={x.date} onClick={() => x.type && setSel(x.type)}>
            <span class="dow">{t(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.dow])}</span>
            <span class="num">{Number(x.date.slice(8))}</span>
            <span class="tag">{x.skipped ? t('Skipped') : x.type ? t(SESSION_TITLE[x.type]) : t('Rest')}</span>
          </div>
        ))}
      </div>
      <div class="tiny mt8">{t('The plan moves session by session: if you miss a day, the next training day picks up where you left off.')}</div>

      <div class="h2">{t('Sessions')}</div>
      <div class="row wrap">{seq.map((s) => <button class={`chip ${sel === s ? 'on' : ''}`} onClick={() => setSel(s)}>{t(SESSION_TITLE[s])}</button>)}</div>
      <div class="card mt12">
        <div class="row between"><div><div class="h3">{t(session.title)}</div><div class="tiny">{t(SESSION_FOCUS[session.type])}</div></div><span class="badge">~{session.minutes} {t('min')}</span></div>
        {session.exercises.map((e, i) => (
          <div class="ex-row" key={e.slot} onClick={() => openExercise(e.exercise.id, e.slot, session.type)}>
            <span class="num-dot">{i + 1}</span>
            <div class="ex-thumb"><AnimThumb ex={e.exercise} /></div>
            <div class="grow">
              <div class="en" style={{ fontWeight: 600, fontSize: '15px' }}>{e.exercise.name}</div>
              <div class="tiny"><span class="num">{e.sets} × {e.repLo}–{e.repHi}{e.exercise.timed ? 's' : ''}</span> · {t('rest')} <span class="num">{fmtRest(e.rest)}</span> · <span class="num">{e.weight > 0 ? fmtKg(e.weight) : t('Bodyweight')}</span></div>
              <div class="tiny">{t(e.role === 'main' ? 'Main lift' : e.role === 'secondary' ? 'Secondary' : 'Accessory')}{e.last ? ' · ' + t('last: {w} × {r}', { w: fmtKg(e.last.weight), r: e.last.reps.join(',') }) : ''}</div>
            </div>
          </div>
        ))}
        <div class="tiny mt8">{t('Order: big multi-joint lifts first while you’re fresh, smaller isolation work last.')}</div>
      </div>

      <div class="h2">{t('Weekly sets per muscle')}</div>
      <div class="card">
        {groups.map((g) => (
          <div key={g} style={{ padding: '6px 0' }}>
            <div class="row between"><span class="sub" style={{ color: 'var(--text)' }}>{t(GROUP_LABEL[g])}</span><span class="tiny">{vol[g]} {t('sets')}</span></div>
            <div class={`bar mt8 ${vol[g] < 6 ? 'warn' : ''}`}><i style={{ transform: `scaleX(${Math.min(1, vol[g] / 20)})` }} /></div>
          </div>
        ))}
        <div class="tiny mt12">{t(RULE_BY_ID.volume.text)} {p.experience === 'beginner' ? t('Beginners grow well on the lower end — volume increases as you progress.') : ''}</div>
      </div>
      <div class="tiny mt16">{t('Program started {d}.', { d: prettyDate(st.programStart) })}</div>
    </div>
  );
}

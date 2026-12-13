import { EX_BY_ID, type Exercise } from '../data/exercises';
import { RULE_BY_ID } from '../data/knowledge';
import { alternativesFor } from '../engine/program';
import { historyFor } from '../engine/progression';
import { strengthTrend } from '../engine/review';
import { prettyDate } from '../engine/dates';
import { useStore } from '../state/store';
import { AnimThumb, fmtKg, Icon, LineChart, TierBadge } from './common';
import { exText } from '../data/exText';
import { t } from '../i18n';
import { Demo } from './Demo';

export function ExerciseDetail({ exId, onClose, onSwap, slotType, slotKey }: { exId: string; onClose: () => void; onSwap?: (id: string) => void; slotType?: any; slotKey?: string }) {
  const st = useStore();
  const ex: Exercise = EX_BY_ID[exId];
  const p = st.profile!;
  const hist = historyFor(ex.id, st.workouts).slice(0, 6);
  const trend = strengthTrend(st, ex.id);
  const alts = alternativesFor(ex.id, p, slotType, slotKey).slice(0, 5);
  const limitHit = ex.avoid.filter((l) => p.limitations.includes(l));
  const tx = exText(ex);
  return (
    <div class="overlay">
      <div class="app-bg" />
      <div class="screen no-tabs">
        <div class="topbar">
          <button class="icon-btn" aria-label={t('Go back')} onClick={onClose}><span class="flip"><Icon.back /></span></button>
          <div class="grow"><div class="h-eyebrow">{t(ex.compound ? 'Compound' : 'Isolation')} · {t(['', 'Beginner-friendly', 'Intermediate', 'Advanced technique'][ex.level])}</div><div class="h3 en" style={{ fontSize: '19px' }}>{ex.name}</div></div>
        </div>
        <Demo ex={ex} />
        {limitHit.length > 0 && <div class="card mt12" style={{ boxShadow: 'inset 0 0 0 2px var(--warn)' }}><div class="warn" style={{ fontWeight: 600 }}>{t('Heads up')}</div><div class="sub">{t('This exercise often bothers an area you marked as sensitive. Use light weight and a pain-free range, or swap it.')}</div></div>}

        <div class="card mt12">
          <div class="grid2">
            <div><div class="tiny">{t('TARGET MUSCLES')}</div><div style={{ fontWeight: 600, marginTop: '4px' }}>{tx.primary}</div></div>
            <div><div class="tiny">{t('SECONDARY')}</div><div style={{ fontWeight: 500, marginTop: '4px', color: 'var(--dim)' }}>{tx.secondary}</div></div>
          </div>
        </div>

        <div class="card mt12"><div class="tiny">{t('MUSCLE-BUILDING RATING')}</div><div class="mt8"><TierBadge id={ex.id} withWhy /></div></div>

        <Section title={t('Starting position')}><p class="sub" style={{ margin: 0, color: 'var(--text)' }}>{tx.setup}</p></Section>
        <Section title={t('How to do it')}>
          <ol class="steps">{tx.steps.map((s) => <li>{s}</li>)}</ol>
        </Section>
        <div class="grid2 mt12">
          <div class="card" style={{ marginTop: 0 }}><div class="tiny">{t('BREATHING')}</div><div class="sub mt8" style={{ color: 'var(--text)' }}>{tx.breathing}</div></div>
          <div class="card" style={{ marginTop: 0 }}><div class="tiny">{t('RANGE OF MOTION')}</div><div class="sub mt8" style={{ color: 'var(--text)' }}>{tx.rom}</div></div>
        </div>
        <Section title={t('Common mistakes')}><ul class="clean">{tx.mistakes.map((m) => <li>{m}</li>)}</ul></Section>
        <Section title={t('Safety')}><ul class="clean">{tx.safety.map((m) => <li>{m}</li>)}</ul></Section>

        <div class="h2">{t('Alternatives')}</div>
        <div class="card">
          {alts.map((a) => (
            <div class="ex-row" key={a.id}>
              <div class="ex-thumb"><AnimThumb ex={a} /></div>
              <div class="grow"><div class="row" style={{ gap: '6px' }}><TierBadge id={a.id} /><span class="en" style={{ fontWeight: 600 }}>{a.name}</span></div><div class="tiny">{exText(a).primary}{a.avoid.some((l) => p.limitations.includes(l)) ? ' · ' + t('may bother a sensitive area') : ''}</div></div>
              {onSwap && <button class="btn small" onClick={() => onSwap(a.id)}><Icon.swap /> {t('Use')}</button>}
            </div>
          ))}
          {!alts.length && <div class="tiny">{t('No alternatives with your current equipment.')}</div>}
        </div>

        <div class="h2">{t('Your history')}</div>
        <div class="card">
          {trend.length >= 2 && <><div class="tiny">{t('Estimated 1-rep max')} (kg)</div><LineChart points={trend.map((t) => ({ x: t.date, y: t.e1rm }))} unit="" /></>}
          {hist.length ? hist.map((h) => (
            <div class="kv" key={h.date}><span>{prettyDate(h.date)}</span><span class="en">{h.log.sets.filter((s) => s.done).map((s) => `${fmtKg(s.weight)}×${s.reps}${s.failed ? '✗' : ''}`).join('  ')}</span></div>
          )) : <div class="tiny">{t('No sets logged yet.')}</div>}
        </div>
        <div class="tiny mt16">{t('How weight goes up:')} {t(RULE_BY_ID.doubleProg.text)}</div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: any }) {
  return <div class="card mt12"><div class="h3" style={{ marginBottom: '8px' }}>{title}</div>{children}</div>;
}

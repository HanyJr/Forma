import { useEffect, useRef, useState } from 'preact/hooks';
import { answer, QUICK_QUESTIONS } from '../engine/coach';
import { t } from '../i18n';
import { actions, useStore } from '../state/store';
import { Icon } from './common';
import { ProposalCard } from './Proposals';

export function Coach() {
  const st = useStore();
  const [q, setQ] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [st.chat.length]);
  const ask = (text: string) => {
    const s = text.trim(); if (!s) return;
    actions.chat('user', s);
    const r = answer(s, st);
    setTimeout(() => actions.chat('coach', r.text, r.proposals), 250);
    setQ('');
  };
  return (
    <div class="screen screen-anim" style={{ paddingBottom: '170px' }}>
      <div class="row between">
        <div><div class="h1">{t('Coach')}</div><div class="sub">{t('Answers use your own logged workouts, weights and check-ins.')}</div></div>
        {st.chat.length > 0 && <button class="link" onClick={() => actions.clearChat()}>{t('Clear')}</button>}
      </div>
      {st.chat.length === 0 && (
        <div class="col mt16">
          <div class="section-title" style={{ margin: '4px' }}>{t('Ask me')}</div>
          {QUICK_QUESTIONS.map((x) => <button class="card tap" style={{ textAlign: 'start', marginTop: 0, fontSize: '15px' }} onClick={() => ask(t(x))}>{t(x)}</button>)}
        </div>
      )}
      <div class="col mt16">
        {st.chat.map((m, i) => (
          <div key={i} class="col" style={{ gap: '8px' }}>
            <div class={`bubble ${m.role === 'user' ? 'me' : 'coach'}`}>{m.text}</div>
            {m.proposals?.map((id) => { const p = st.proposals.find((x) => x.id === id); return p ? <ProposalCard key={id} p={p} /> : null; })}
          </div>
        ))}
        <div ref={end} />
      </div>
      {st.chat.length > 0 && <div class="row wrap mt16">{QUICK_QUESTIONS.slice(0, 4).map((x) => <button class="chip" style={{ fontSize: '13px' }} onClick={() => ask(t(x))}>{t(x).slice(0, 34)}…</button>)}</div>}
      <form class="chat-input" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input class="input" style={{ background: 'var(--card)', boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }} placeholder={t('Ask your coach…')} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        <button class="btn primary" style={{ width: '50px', padding: 0 }} type="submit" aria-label="Send"><span class="flip"><Icon.send /></span></button>
      </form>
    </div>
  );
}

// Warm-up / cool-down player: step through moves with a timer; Real (follow-along video) or Animated (per move).
import { useEffect, useRef, useState } from 'preact/hooks';
import { DemoPlayer } from '../anim/figure';
import { getAnimation } from '../anim/library';
import type { Routine } from '../data/warmup';
import { t } from '../i18n';
import { native } from '../state/native';
import { useStore } from '../state/store';
import { Icon, Seg } from './common';
import { RealVideo } from './Demo';

export function RoutinePlayer({ routine, onClose, onDone }: { routine: Routine; onClose: () => void; onDone: () => void }) {
  const st = useStore();
  const [mode, setMode] = useState<'real' | 'animated'>(st.media === 'animated' ? 'animated' : 'real');
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(routine.moves[0].seconds);
  const [running, setRunning] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const move = routine.moves[i];
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => { setLeft(move.seconds); }, [i]);
  useEffect(() => {
    if (mode !== 'animated' || !canvas.current) return;
    const p = new DemoPlayer(canvas.current, getAnimation(move.anim, move.highlight));
    p.play();
    return () => p.destroy();
  }, [i, mode]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((x) => {
      if (x <= 1) {
        native.haptic('success');
        if (i < routine.moves.length - 1) { setI(i + 1); return routine.moves[i + 1].seconds; }
        setRunning(false); return 0;
      }
      return x - 1;
    }), 1000);
    return () => clearInterval(id);
  }, [running, i]);

  return (
    <div class="overlay">
      <div class="app-bg" />
      <div class="screen no-tabs">
        <div class="topbar">
          <button class="icon-btn" aria-label={t('Go back')} onClick={onClose}><span class="flip"><Icon.back /></span></button>
          <div class="grow"><div class="h-eyebrow">{routine.kind === 'warmup' ? t('Before you lift') : routine.kind === 'posture' ? t('Rest-day routine') : t('After your workout')}</div><div class="h3" style={{ fontSize: '19px' }}>{t(routine.title)}</div></div>
        </div>
        <div style={{ width: '220px', marginBottom: '10px' }}><Seg value={mode} options={[{ v: 'real', label: t('Real') }, { v: 'animated', label: t('Animated') }]} onChange={setMode} /></div>
        {mode === 'real' && !videoFailed ? (
          <>
            <RealVideo yt={routine.video.yt} short={false} onFail={() => setVideoFailed(true)} />
            <div class="tiny mt8">{t('Follow-along video')} · {routine.video.title}</div>
          </>
        ) : (
          <div class="demo anim"><canvas ref={canvas} /></div>
        )}
        {videoFailed && mode === 'real' && <div class="tiny warn mt8">{t('Video unavailable — showing the animated demo instead.')}</div>}

        <div class="card mt12 hero">
          <div class="row between">
            <div class="grow"><div class="tiny">{t('Move {n} of {m}', { n: i + 1, m: routine.moves.length })}</div><div class="h3" style={{ fontSize: '18px', marginTop: '2px' }}>{t(move.name)}</div><div class="sub">{t(move.dose)}</div></div>
            <div style={{ fontSize: '34px', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
          </div>
          <div class="sub mt8">{t(move.cue)}</div>
          <div class="row mt12">
            <button class="btn small" disabled={i === 0} onClick={() => setI(i - 1)}>{t('Back')}</button>
            <button class="btn small primary grow" onClick={() => setRunning(!running)}>{running ? t('Pause timer') : t('Start timer')}</button>
            <button class="btn small" onClick={() => (i < routine.moves.length - 1 ? setI(i + 1) : null)} disabled={i === routine.moves.length - 1}>{t('Next')}</button>
          </div>
        </div>

        <div class="card mt12">
          {routine.moves.map((m, k) => (
            <div class="list-row" key={m.id} onClick={() => setI(k)} style={{ opacity: k < i ? 0.5 : 1 }}>
              <span class="num-dot" style={k === i ? { background: 'var(--accent)', color: '#000' } : undefined}>{k + 1}</span>
              <div class="grow"><div style={{ fontWeight: 650 }}>{t(m.name)}</div><div class="tiny">{t(m.dose)}</div></div>
            </div>
          ))}
        </div>
        <div class="tiny mt12">{t(routine.why)}</div>
        <button class="btn primary block mt16" onClick={onDone}>{routine.kind === 'warmup' ? t('Warm-up done — start lifting') : routine.kind === 'posture' ? t('Done') : t('Done stretching')}</button>
      </div>
    </div>
  );
}

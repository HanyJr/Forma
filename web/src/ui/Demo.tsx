// Exercise demonstration: real-person video (YouTube, embedded & looping inside the app)
// or the built-in animated demo. The user picks; failures fall back to the animation.
import { useEffect, useRef, useState } from 'preact/hooks';
import { DemoPlayer } from '../anim/figure';
import { getAnimation } from '../anim/library';
import type { Exercise } from '../data/exercises';
import { actions, useStore } from '../state/store';
import { Icon, Seg } from './common';
import { t } from '../i18n';

declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }

let ytLoading: Promise<any> | null = null;
function loadYT(): Promise<any> {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytLoading) return ytLoading;
  ytLoading = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { ytLoading = null; reject(new Error('offline')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!window.YT?.Player) { ytLoading = null; reject(new Error('timeout')); } }, 12000);
  });
  return ytLoading;
}

export function Demo({ ex, compact = false }: { ex: Exercise; compact?: boolean }) {
  const st = useStore();
  const [mode, setMode] = useState<'real' | 'animated'>(st.media === 'animated' ? 'animated' : 'real');
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { setFailed(null); setMode(st.media === 'animated' ? 'animated' : 'real'); }, [ex.id]);
  const effective = mode === 'real' && !failed ? 'real' : 'animated';
  return (
    <div>
      <div class="row between" style={{ marginBottom: '10px' }}>
        <div style={{ width: '210px' }}>
          <Seg value={mode} options={[{ v: 'real', label: t('Real') }, { v: 'animated', label: t('Animated') }]} onChange={(v) => { setMode(v); setFailed(null); }} />
        </div>
        <button class="tiny" style={{ textDecoration: 'underline' }} onClick={() => { actions.setMedia(mode); }}>{st.media === mode ? t('Default ✓') : t('Make default')}</button>
      </div>
      {effective === 'real' ? <RealVideo key={ex.id} yt={ex.video.yt} start={ex.video.start} end={ex.video.end} short={!!ex.video.short} onFail={(why) => setFailed(why)} /> : <AnimDemo key={ex.id} ex={ex} compact={compact} />}
      {failed && mode === 'real' && <div class="tiny mt8 warn">{t('Video unavailable — showing the animated demo instead.')}</div>}
      {effective === 'real' && <div class="tiny mt8">{t('Demo by {src} · plays in the app and loops until you stop it.', { src: ex.video.source })}</div>}
    </div>
  );
}

export function RealVideo({ yt, start: st0, end, short, onFail }: { yt: string; start?: number; end?: number; short: boolean; onFail: (why: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [full, setFull] = useState(false);
  const start = st0 ?? 0;

  useEffect(() => {
    let dead = false;
    let watch: any = 0;
    loadYT().then((YT) => {
      if (dead || !host.current) return;
      const div = document.createElement('div');
      div.className = 'yt-host';
      host.current.appendChild(div);
      player.current = new YT.Player(div, {
        videoId: yt,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, autoplay: 1, mute: 1, controls: 0, rel: 0, modestbranding: 1, fs: 0, iv_load_policy: 3, disablekb: 1, start, ...(end ? { end } : {}), origin: location.origin.startsWith('http') ? location.origin : undefined },
        events: {
          onReady: (e: any) => { if (dead) return; setReady(true); e.target.mute(); e.target.playVideo(); },
          onStateChange: (e: any) => {
            if (dead) return;
            if (e.data === YT.PlayerState.ENDED) { e.target.seekTo(start, true); e.target.playVideo(); }
            if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
            if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
          },
          onError: (e: any) => { if (!dead) onFail(`code ${e.data}`); },
        },
      });
      // enforce the clip end for loops
      watch = setInterval(() => {
        const p = player.current;
        if (!p?.getCurrentTime || !end) return;
        if (p.getCurrentTime() >= end - 0.2) p.seekTo(start, true);
      }, 300);
    }).catch(() => { if (!dead) onFail('no internet'); });
    return () => { dead = true; clearInterval(watch); try { player.current?.destroy(); } catch { /* */ } player.current = null; };
  }, [yt]);

  const toggle = () => { const p = player.current; if (!p) return; playing ? p.pauseVideo() : p.playVideo(); setPlaying(!playing); };
  const replay = () => { const p = player.current; if (!p) return; p.seekTo(start, true); p.playVideo(); setPlaying(true); };
  const sound = () => { const p = player.current; if (!p) return; muted ? p.unMute() : p.mute(); setMuted(!muted); };
  return (
    <div ref={wrap} class={`demo ${short ? 'tall' : 'wide'} ${full ? 'full' : ''}`}>
      {!ready && <div class="loading">{t('Loading demo…')}</div>}
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {/* shield: taps never reach YouTube's own UI or links */}
      <div class="shield" onClick={toggle} />
      <div class="controls">
        <button class="icon-btn" onClick={toggle} aria-label={t('Play or pause')}>{playing ? <Icon.pause /> : <Icon.play />}</button>
        <button class="icon-btn" onClick={replay} aria-label={t('Replay')}><Icon.replay /></button>
        <button class="icon-btn" onClick={sound} aria-label={t('Sound')}>{muted ? <Icon.mute /> : <Icon.sound />}</button>
        <span class="pill">↻ {t('Looping')}</span>
        <button class="icon-btn" onClick={() => setFull(!full)} aria-label={t('Full screen')}>{full ? <Icon.close /> : <Icon.full />}</button>
      </div>
    </div>
  );
}

function AnimDemo({ ex, compact }: { ex: Exercise; compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pl = useRef<DemoPlayer | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const anim = getAnimation(ex.anim, ex.highlight);
    const p = new DemoPlayer(ref.current!, anim);
    pl.current = p;
    p.play();
    const ro = new ResizeObserver(() => { if (!p.playing) p.draw(0); });
    ro.observe(ref.current!);
    return () => { p.destroy(); ro.disconnect(); };
  }, [ex.id]);
  const toggle = () => { const p = pl.current!; if (p.playing) { p.pause(); setPlaying(false); } else { p.play(); setPlaying(true); } };
  return (
    <div class={`demo anim ${full ? 'full' : ''}`} style={compact ? { aspectRatio: '16 / 10' } : undefined}>
      <canvas ref={ref} />
      <div class="shield" onClick={toggle} />
      <div class="controls">
        <button class="icon-btn" aria-label={t('Play or pause')} onClick={toggle}>{playing ? <Icon.pause /> : <Icon.play />}</button>
        <button class="icon-btn" aria-label={t('Replay')} onClick={() => { pl.current!.restart(); if (!pl.current!.playing) { pl.current!.play(); setPlaying(true); } }}><Icon.replay /></button>
        <button class="icon-btn" style={{ width: 'auto', padding: '0 10px', fontWeight: 800, fontSize: '13px' }} onClick={() => { const s = speed === 1 ? 0.5 : 1; setSpeed(s); pl.current!.setSpeed(s); }}>{speed === 1 ? '1×' : '½×'}</button>
        <span class="pill">↻ {t('Looping')}</span>
        <button class="icon-btn" aria-label={t('Full screen')} onClick={() => setFull(!full)}>{full ? <Icon.close /> : <Icon.full />}</button>
      </div>
    </div>
  );
}

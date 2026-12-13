import { ratingOf, WHY_TEXT } from '../data/ratings';
import { t } from '../i18n';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { drawFrame } from '../anim/figure';
import { getAnimation } from '../anim/library';
import type { Exercise } from '../data/exercises';

export const Icon = {
  today: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5h11M6.5 17.5h11M3 9v6M21 9v6M6.5 4v16M17.5 4v16" /></svg>,
  plan: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="16" rx="3" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></svg>,
  food: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21c4.5 0 8-3 8-8.5S16 4 12 6C8 4 4 7 4 12.5S7.5 21 12 21z" /><path d="M12 6c0-2 1-3.5 3-4" /></svg>,
  progress: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 20h18M5 16l4-5 4 3 6-8" /></svg>,
  coach: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 5h16v11H9l-5 4z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" /></svg>,
  back: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5l-7 7 7 7" /></svg>,
  close: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>,
  stretch: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="4.5" r="2" /><path d="M4 9l8 2 8-2M12 11v5l-4 5M12 16l4 5" /></svg>,
  flame: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z" /></svg>,
  play: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z" /></svg>,
  pause: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1" /><rect x="14" y="4.5" width="4" height="15" rx="1" /></svg>,
  replay: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5" /></svg>,
  full: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>,
  sound: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></svg>,
  mute: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9l4 6M21 9l-4 6" /></svg>,
  check: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  gear: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2" /><path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4L5.3 5.3" /></svg>,
  swap: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 4l-3 3 3 3M4 7h13M17 20l3-3-3-3M20 17H7" /></svg>,
  plus: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>,
  minus: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14" /></svg>,
  info: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></svg>,
  bolt: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6z" /></svg>,
  camera: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>,
  share: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" /></svg>,
  send: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l18-8L3 4l2 8zm2-8h8" /></svg>,
};

export function Sheet(props: { onClose: () => void; children: ComponentChildren }) {
  return (
    <>
      <div class="sheet-back" onClick={props.onClose} />
      <div class="sheet"><div class="grab" />{props.children}</div>
    </>
  );
}

export function Seg<T extends string>(props: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="seg">
      {props.options.map((o) => <button key={o.v} class={o.v === props.value ? 'on' : ''} onClick={() => props.onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}

let toastSet: ((s: string | null) => void) | null = null;
export function toast(msg: string) { toastSet?.(msg); }
export function ToastHost() {
  const [m, setM] = useState<string | null>(null);
  useEffect(() => { toastSet = setM; return () => { toastSet = null; }; }, []);
  useEffect(() => { if (!m) return; const t = setTimeout(() => setM(null), 2600); return () => clearTimeout(t); }, [m]);
  return m ? <div class="toast">{m}</div> : null;
}

// Static animated thumbnail (draws a mid-movement frame, animates on view)
export function AnimThumb({ ex, size = 54, live = false }: { ex: Exercise; size?: number; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr; c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    const anim = getAnimation(ex.anim, ex.highlight);
    let raf = 0; const start = performance.now();
    const draw = (t: number) => drawFrame(ctx, anim, t, c.width, c.height, undefined, { showLabel: false, pulse: true });
    if (!live) { draw(anim.frames[0].t + anim.frames[1].t * 0.85); return; }
    const loop = (now: number) => { draw((now - start) / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ex.id, size, live]);
  return <canvas ref={ref} style={{ width: size + 'px', height: size + 'px' }} />;
}

export function Ring({ value, max, size = 64, stroke = 7, color = 'var(--accent)', children }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: ComponentChildren }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div style={{ position: 'relative', width: size + 'px', height: size + 'px' }}>
      <svg class="ring" width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} style={{ stroke: 'var(--fill)' }} stroke-width={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} style={{ stroke: color }} stroke-width={stroke} fill="none" stroke-linecap="round" stroke-dasharray={`${c * k} ${c}`} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>{children}</div>
    </div>
  );
}

export function LineChart({ points, height = 140, color = 'var(--accent)', points2, color2 = 'var(--dim2)', unit = '' }: { points: { x: string; y: number }[]; points2?: { x: string; y: number }[]; height?: number; color?: string; color2?: string; unit?: string }) {
  if (points.length < 2) return <div class="tiny" style={{ padding: '18px 0' }}>{t('Not enough data yet — it fills in as you log.')}</div>;
  const W = 340, H = height, pad = 26;
  const all = [...points, ...(points2 ?? [])];
  const ys = all.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 1) { hi += 0.5; lo -= 0.5; }
  const span = hi - lo; lo -= span * 0.1; hi += span * 0.1;
  const xs = points.map((p) => p.x);
  const xi = (x: string) => { const i = xs.indexOf(x); return pad + (i / Math.max(1, xs.length - 1)) * (W - pad - 8); };
  const yi = (y: number) => 8 + (1 - (y - lo) / (hi - lo)) * (H - 30);
  const path = (ps: { x: string; y: number }[]) => ps.filter((p) => xs.includes(p.x)).map((p, i) => `${i ? 'L' : 'M'}${xi(p.x).toFixed(1)},${yi(p.y).toFixed(1)}`).join(' ');
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`}>
      {ticks.map((t) => <g key={t}><line x1={pad} x2={W} y1={yi(t)} y2={yi(t)} style={{ stroke: 'var(--line)' }} /><text x={0} y={yi(t) + 4} style={{ fill: 'var(--dim)' }} font-size="10">{t.toFixed(t > 100 ? 0 : 1)}{unit}</text></g>)}
      {points2 && <path d={path(points2)} fill="none" style={{ stroke: color2 }} stroke-width="1.5" stroke-dasharray="3 4" />}
      <path d={path(points)} fill="none" style={{ stroke: color }} stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
      {points.map((p) => <circle key={p.x} cx={xi(p.x)} cy={yi(p.y)} r="3" style={{ fill: color }} />)}
      <text x={pad} y={H - 4} style={{ fill: 'var(--dim)' }} font-size="10">{points[0].x.slice(5)}</text>
      <text x={W - 34} y={H - 4} style={{ fill: 'var(--dim)' }} font-size="10">{points[points.length - 1].x.slice(5)}</text>
    </svg>
  );
}

export function Stepper({ value, step, min = 0, onChange, fmt }: { value: number; step: number; min?: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <div class="row" style={{ gap: '8px', direction: 'ltr' }}>
      <button class="icon-btn" aria-label={t('Decrease')} onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}><Icon.minus /></button>
      <div style={{ minWidth: '70px', textAlign: 'center', fontWeight: 800, fontSize: '18px' }}>{fmt ? fmt(value) : value}</div>
      <button class="icon-btn" aria-label={t('Increase')} onClick={() => onChange(Math.round((value + step) * 100) / 100)}><Icon.plus /></button>
    </div>
  );
}

export const fmtKg = (w: number) => (w === 0 ? t('Bodyweight') : `${w % 1 ? w.toFixed(1) : w} kg`);
export const fmtRest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${s}s`);

/** S/A/B/C muscle-building rating badge. */
export function TierBadge({ id, withWhy }: { id: string; withWhy?: boolean }) {
  const r = ratingOf(id);
  return (
    <span class={`tier tier-${r.tier}`} title={t(WHY_TEXT[r.why])} aria-label={t('Muscle-building rating {r}', { r: r.tier })}>
      <b>{r.tier}</b>{withWhy && <span>{t(WHY_TEXT[r.why])}</span>}
    </span>
  );
}

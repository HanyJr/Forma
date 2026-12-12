// Monthly progress photos: take front / side / back, see them on a timeline, compare any two months.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dayDiff, longDate, monthYear, prettyDate } from '../engine/dates';
import { measuresNear, photoStatus, POSES, sortedSets, weightNear } from '../engine/photos';
import { isAr, t } from '../i18n';
import { native } from '../state/native';
import { deletePhoto, loadPhoto, processImage, shareImage, storePhoto, usePhoto } from '../state/photos';
import { actions, getState, today, uid, useStore } from '../state/store';
import type { PhotoSet, Pose } from '../types';
import { Icon, Seg, toast } from './common';

const POSE_LABEL: Record<Pose, string> = { front: 'Front', side: 'Side', back: 'Back' };
const POSE_HINT: Record<Pose, string> = {
  front: 'Face the camera, arms relaxed a little away from your sides.',
  side: 'Turn 90° to your right, arms relaxed, stand tall.',
  back: 'Back to the camera, arms relaxed a little away from your sides.',
};

/** Simple pose guide figure (decorative). */
export function PoseFigure({ pose }: { pose: Pose }) {
  const s = { fill: 'none', stroke: 'currentColor', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  return (
    <svg viewBox="0 0 100 140" width="100%" height="100%" aria-hidden="true">
      {pose === 'side' ? (
        <g {...s}>
          <circle cx="51" cy="20" r="10" />
          <path d="M60 19l4 2" />
          <path d="M50 33v45M50 39l3 36M50 78v48h9" />
        </g>
      ) : (
        <g {...s}>
          <circle cx="50" cy="20" r="10" fill={pose === 'back' ? 'currentColor' : 'none'} />
          <path d="M50 33v45M34 39h32M34 39l-5 36M66 39l5 36M42 78h16M42 78l-2 48M58 78l2 48" />
        </g>
      )}
    </svg>
  );
}

function Thumb({ id, kind = 'thumb', alt }: { id?: string; kind?: 'thumb' | 'full'; alt: string }) {
  const { url, missing } = usePhoto(id, kind);
  if (!id) return null;
  if (missing) return <div class="ph-missing">{t('Missing')}</div>;
  return url ? <img src={url} alt={alt} draggable={false} /> : <div class="ph-loading" />;
}

// ---------------------------------------------------------------------------
// Capture / edit a photo session
// ---------------------------------------------------------------------------
export function PhotoSession({ set, onClose }: { set?: PhotoSet; onClose: () => void }) {
  const st = useStore();
  const [date, setDate] = useState(set?.date ?? today());
  const [shots, setShots] = useState<Partial<Record<Pose, string>>>({ ...(set?.shots ?? {}) });
  const [busy, setBusy] = useState<Pose | null>(null);
  const fresh = useRef<string[]>([]); // files written in this sheet; removed again if you cancel
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<Pose>('front');
  const count = POSES.filter((p) => shots[p]).length;

  const pick = (pose: Pose) => { target.current = pose; input.current?.click(); };
  const onFile = async (e: Event) => {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    const pose = target.current;
    setBusy(pose);
    try {
      const { full, thumb } = await processImage(f);
      const id = uid();
      await storePhoto(id, full, thumb);
      const prev = shots[pose];
      if (prev && fresh.current.includes(prev)) { void deletePhoto(prev); fresh.current = fresh.current.filter((x) => x !== prev); }
      fresh.current.push(id);
      setShots((s) => ({ ...s, [pose]: id }));
      native.haptic('light');
    } catch {
      toast(t('Couldn’t read that photo — try another one'));
    } finally {
      setBusy(null);
    }
  };
  const cancel = () => { fresh.current.forEach((id) => void deletePhoto(id)); onClose(); };
  const save = () => {
    const s = getState();
    const next: PhotoSet = { id: set?.id ?? uid(), date, weight: weightNear(s, date), shots };
    actions.savePhotoSet(next);
    fresh.current = [];
    // remind me in 4 weeks, 10:00
    const ps = photoStatus(getState(), today());
    const at = new Date(ps.nextDate + 'T10:00:00');
    native.remindAt('forma.photos', at, t('Progress photo day'), t('Same spot, same light, same time of day — takes 2 minutes.'));
    native.haptic('success');
    toast(t('Photos saved ✓'));
    onClose();
  };
  const remove = () => {
    if (!set) return;
    if (!confirm(t('Delete these photos? This can’t be undone.'))) return;
    fresh.current.forEach((id) => void deletePhoto(id));
    actions.deletePhotoSet(set.id);
    onClose();
  };
  void st;

  return (
    <div class="overlay">
      <div class="screen no-tabs">
        <div class="topbar">
          <button class="icon-btn" aria-label={t('Go back')} onClick={cancel}><span class="flip"><Icon.back /></span></button>
          <div class="h3 grow" style={{ fontSize: '20px' }}>{set ? t('Edit photos') : t('Progress photos')}</div>
        </div>

        <label class="row between card" style={{ marginTop: '4px' }}>
          <span class="sub">{t('Date')}</span>
          <input class="date-in" type="date" value={date} max={today()} onChange={(e) => setDate((e.currentTarget as HTMLInputElement).value || today())} />
        </label>

        <div class="ph-slots mt12">
          {POSES.map((pose) => (
            <button key={pose} class={`ph-slot ${shots[pose] ? 'has' : ''}`} onClick={() => pick(pose)} aria-label={shots[pose] ? t('Retake {p} photo', { p: t(POSE_LABEL[pose]) }) : t('Take {p} photo', { p: t(POSE_LABEL[pose]) })}>
              {shots[pose] ? <Thumb id={shots[pose]} alt={t(POSE_LABEL[pose])} /> : <div class="ph-fig"><PoseFigure pose={pose} /></div>}
              {busy === pose && <div class="ph-busy"><span class="spinner" /></div>}
              <span class="ph-tag">{shots[pose] ? <><Icon.replay />{t(POSE_LABEL[pose])}</> : <><Icon.camera />{t(POSE_LABEL[pose])}</>}</span>
            </button>
          ))}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={onFile} />

        <div class="card mt12">
          <div class="h3">{t('For photos you can compare')}</div>
          <ul class="clean">
            <li>{t('Same spot, same light, same distance every time — a plain wall is best.')}</li>
            <li>{t('Morning, before eating, in the same shorts.')}</li>
            <li>{t('Phone at chest height. Use the camera’s 3- or 10-second timer, or a mirror.')}</li>
            {POSES.map((p) => <li key={p}><b>{t(POSE_LABEL[p])}:</b> {t(POSE_HINT[p])}</li>)}
          </ul>
        </div>

        <button class="btn primary block mt16" disabled={!count || !!busy} onClick={save}>{count === 3 || !count ? t('Save photos') : t('Save {n} of 3', { n: count })}</button>
        {set && <button class="btn block mt8 danger" onClick={remove}>{t('Delete these photos')}</button>}
        <div class="tiny mt12" style={{ textAlign: 'center' }}>{native.isApp() ? t('Photos stay on this iPhone and are never uploaded. You can also find them in Files → On My iPhone → Forma → Photos.') : t('Photos stay in this browser and are never uploaded.')}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Before / after slider
// ---------------------------------------------------------------------------
function Slider({ before, after, bLabel, aLabel }: { before?: string; after?: string; bLabel: string; aLabel: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const move = (x: number) => {
    const r = box.current!.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)));
  };
  return (
    <div class="ph-compare" dir="ltr" ref={box}
      onPointerDown={(e) => { drag.current = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); move(e.clientX); }}
      onPointerMove={(e) => { if (drag.current) move(e.clientX); }}
      onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
      role="slider" aria-label={t('Before and after')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5)); if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5)); }}>
      <div class="ph-layer"><Thumb id={before} kind="full" alt={bLabel} /></div>
      <div class="ph-layer" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}><Thumb id={after} kind="full" alt={aLabel} /></div>
      <div class="ph-line" style={{ left: `${pos}%` }}><span class="ph-knob"><Icon.swap /></span></div>
      <span class="ph-label l">{bLabel}</span>
      <span class="ph-label r">{aLabel}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Share a before/after image
// ---------------------------------------------------------------------------
async function makeComparison(a: PhotoSet, b: PhotoSet, pose: Pose): Promise<Blob | null> {
  const [ua, ub] = await Promise.all([loadPhoto(a.shots[pose]!, 'full'), loadPhoto(b.shots[pose]!, 'full')]);
  if (!ua || !ub) return null;
  const load = (u: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
  const [ia, ib] = await Promise.all([load(ua), load(ub)]);
  try { await (document as any).fonts?.ready; } catch { /* */ }
  const W = 1440, H = 1240, top = 170, ph = 960, pw = 720;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const cover = (img: HTMLImageElement, x: number) => {
    const s = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    g.save(); g.beginPath(); g.rect(x, top, pw, ph); g.clip();
    g.drawImage(img, x + (pw - w) / 2, top + (ph - h) / 2, w, h);
    g.restore();
  };
  cover(ia, 0); cover(ib, pw);
  g.fillStyle = '#FF6B2C'; g.fillRect(pw - 2, top, 4, ph);
  const days = dayDiff(a.date, b.date);
  const disp = isAr() ? 'Cairo, sans-serif' : '"Barlow Condensed", sans-serif';
  g.fillStyle = '#FF6B2C';
  g.font = `800 64px ${disp}`;
  g.textBaseline = 'alphabetic';
  g.fillText(isAr() ? t('{n} days', { n: days }) : t('{n} days', { n: days }).toUpperCase(), 48, 92);
  g.fillStyle = '#A8A29E';
  g.font = `600 32px ${disp}`;
  const wa = a.weight, wb = b.weight;
  g.fillText(wa && wb ? `${wa} kg → ${wb} kg  (${wb - wa >= 0 ? '+' : ''}${(wb - wa).toFixed(1)})` : '', 48, 140);
  g.textAlign = 'right'; g.fillStyle = '#F5F5F4'; g.font = `800 40px "Barlow Condensed", sans-serif`;
  g.fillText('FORMA', W - 48, 92);
  g.textAlign = 'left';
  const tag = (txt: string, x: number) => {
    g.font = `700 30px ${disp}`;
    const w = g.measureText(txt).width + 36;
    g.fillStyle = 'rgba(0,0,0,.62)';
    g.beginPath(); (g as any).roundRect ? (g as any).roundRect(x, top + 20, w, 52, 26) : g.rect(x, top + 20, w, 52); g.fill();
    g.fillStyle = '#F5F5F4'; g.fillText(txt, x + 18, top + 57);
  };
  tag(longDate(a.date), 20); tag(longDate(b.date), pw + 20);
  g.fillStyle = '#78716C'; g.font = `600 26px ${disp}`;
  g.fillText(t(POSE_LABEL[pose]), 48, H - 34);
  return new Promise((res) => c.toBlob((bl) => res(bl), 'image/jpeg', 0.9));
}

// ---------------------------------------------------------------------------
// Progress → Photos tab
// ---------------------------------------------------------------------------
export function PhotosTab() {
  const st = useStore();
  const d = today();
  const sets = sortedSets(st);
  const ps = photoStatus(st, d);
  const [session, setSession] = useState<PhotoSet | 'new' | null>(null);
  const [pose, setPose] = useState<Pose>('front');
  const [mode, setMode] = useState<'slider' | 'side'>('slider');
  const [aId, setAId] = useState<string | null>(null);
  const [bId, setBId] = useState<string | null>(null);
  const [view, setView] = useState<{ id: string; label: string } | null>(null);
  const withPose = sets.filter((s) => s.shots[pose]);
  const A = withPose.find((s) => s.id === aId) ?? withPose[0];
  const B = withPose.find((s) => s.id === bId && s.id !== A?.id) ?? (withPose.length > 1 ? withPose[withPose.length - 1] : undefined);
  useEffect(() => { setAId(null); setBId(null); }, [sets.length]);
  const ma = A && measuresNear(st, A.date), mb = B && measuresNear(st, B.date);
  const mDelta = useMemo(() => {
    if (!ma || !mb || ma.date === mb.date) return [];
    return (['arm', 'chest', 'waist', 'thigh'] as const).filter((k) => ma[k] && mb[k]).map((k) => ({ k, v: Math.round((mb[k]! - ma[k]!) * 10) / 10 }));
  }, [ma, mb]);
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    if (!A || !B) return;
    setSharing(true);
    try { const bl = await makeComparison(A, B, pose); if (bl) await shareImage(`Forma-progress-${B.date}.jpg`, bl); else toast(t('Couldn’t load the photos')); } finally { setSharing(false); }
  };

  const groups: { m: string; items: PhotoSet[] }[] = [];
  for (const s of [...sets].reverse()) { const m = monthYear(s.date); const g = groups.find((x) => x.m === m); if (g) g.items.push(s); else groups.push({ m, items: [s] }); }

  return (
    <>
      <div class={`card mt16 ${ps.due ? 'hero' : ''}`}>
        <div class="row" style={{ gap: '12px', alignItems: 'flex-start' }}>
          <div class="ph-icon"><Icon.camera /></div>
          <div class="grow">
            <div class="h3">{ps.first ? t('Take your starting photos') : ps.due ? t('Photo day') : t('Next photos {d}', { d: prettyDate(ps.nextDate) })}</div>
            <div class={ps.due ? 'sub mt4' : 'tiny mt4'}>
              {ps.first ? t('The scale hides muscle gain. Photos every 4 weeks show it — in 3 months you’ll be glad you have day one.')
                : ps.due ? t('It’s been {n} days since your last photos. Front, side and back — 2 minutes.', { n: ps.daysSince! })
                  : ps.daysSince! <= 0 ? t('Every 4 weeks. Last photos: today.') : t('Every 4 weeks. Last: {d} ({n} days ago).', { d: prettyDate(ps.last!.date), n: ps.daysSince! })}
            </div>
          </div>
        </div>
        <button class={`btn ${ps.due ? 'primary' : ''} block mt12`} onClick={() => setSession('new')}><Icon.camera />{ps.due ? t('Take photos') : t('Take photos now')}</button>
      </div>

      {sets.length >= 2 && (
        <>
          <div class="section-title">{t('Compare')}</div>
          <div class="card">
            <Seg value={pose} options={POSES.map((p) => ({ v: p, label: t(POSE_LABEL[p]) }))} onChange={setPose} />
            {withPose.length < 2 ? <div class="tiny mt12">{t('You need {p} photos from two dates to compare.', { p: t(POSE_LABEL[pose]) })}</div> : A && B && (
              <>
                <div class="row mt12" style={{ gap: '8px' }}>
                  <label class="ph-pick grow"><span class="tiny">{t('Before')}</span>
                    <select value={A.id} onChange={(e) => setAId((e.currentTarget as HTMLSelectElement).value)}>{withPose.filter((s) => s.date < B.date).map((s) => <option key={s.id} value={s.id}>{longDate(s.date)}</option>)}</select>
                  </label>
                  <label class="ph-pick grow"><span class="tiny">{t('After')}</span>
                    <select value={B.id} onChange={(e) => setBId((e.currentTarget as HTMLSelectElement).value)}>{withPose.filter((s) => s.date > A.date).map((s) => <option key={s.id} value={s.id}>{longDate(s.date)}</option>)}</select>
                  </label>
                </div>
                <div class="mt12">
                  {mode === 'slider'
                    ? <Slider before={A.shots[pose]} after={B.shots[pose]} bLabel={prettyDate(A.date)} aLabel={prettyDate(B.date)} />
                    : <div class="grid2 ph-side" dir="ltr">
                        <figure><div class="ph-frame"><Thumb id={A.shots[pose]} kind="full" alt={prettyDate(A.date)} /></div><figcaption class="tiny">{prettyDate(A.date)}</figcaption></figure>
                        <figure><div class="ph-frame"><Thumb id={B.shots[pose]} kind="full" alt={prettyDate(B.date)} /></div><figcaption class="tiny">{prettyDate(B.date)}</figcaption></figure>
                      </div>}
                </div>
                <div class="grid3 mt12">
                  <div class="stat"><b class="num">{dayDiff(A.date, B.date)}</b><span>{t('Days')}</span></div>
                  <div class="stat"><b class="num">{A.weight && B.weight ? `${B.weight - A.weight >= 0 ? '+' : ''}${(B.weight - A.weight).toFixed(1)}` : '–'}</b><span>{t('kg change')}</span></div>
                  <div class="stat"><b class="num">{A.weight && B.weight ? `${A.weight}→${B.weight}` : '–'}</b><span>{t('Weight kg')}</span></div>
                </div>
                {mDelta.length > 0 && <div class="tiny mt8">{mDelta.map((x) => `${t(x.k === 'arm' ? 'Arm' : x.k === 'chest' ? 'Chest' : x.k === 'waist' ? 'Waist' : 'Thigh')} ${x.v >= 0 ? '+' : ''}${x.v} cm`).join(' · ')}</div>}
                <div class="row mt12" style={{ gap: '8px' }}>
                  <div class="grow"><Seg value={mode} options={[{ v: 'slider', label: t('Slider') }, { v: 'side', label: t('Side by side') }]} onChange={setMode} /></div>
                  <button class="btn small" disabled={sharing} onClick={share} aria-label={t('Share comparison')}><Icon.share />{t('Share')}</button>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {groups.length > 0 && <div class="section-title">{t('Timeline')}</div>}
      {groups.map((g) => (
        <div key={g.m}>
          <div class="h-eyebrow" style={{ margin: '14px 4px 8px' }}>{g.m}</div>
          {g.items.map((s) => (
            <div class="card" key={s.id}>
              <div class="row between">
                <div><div class="h3" style={{ margin: 0 }}>{longDate(s.date)}</div><div class="tiny">{s.weight ? <span class="num" dir="ltr">{s.weight} kg</span> : ''}</div></div>
                <button class="btn small" onClick={() => setSession(s)}>{t('Edit')}</button>
              </div>
              <div class="ph-row mt12">
                {POSES.map((p) => s.shots[p]
                  ? <button key={p} class="ph-mini" onClick={() => setView({ id: s.shots[p]!, label: `${t(POSE_LABEL[p])} · ${longDate(s.date)}` })} aria-label={`${t(POSE_LABEL[p])} · ${longDate(s.date)}`}><Thumb id={s.shots[p]} alt={t(POSE_LABEL[p])} /><span class="ph-tag sm">{t(POSE_LABEL[p])}</span></button>
                  : <div key={p} class="ph-mini empty"><div class="ph-fig"><PoseFigure pose={p} /></div></div>)}
              </div>
            </div>
          ))}
        </div>
      ))}
      {sets.length === 1 && <div class="tiny mt12" style={{ padding: '0 4px' }}>{t('Take your next photos in 4 weeks to unlock the before/after comparison.')}</div>}

      {session && <PhotoSession set={session === 'new' ? undefined : session} onClose={() => setSession(null)} />}
      {view && (
        <div class="overlay ph-viewer" onClick={() => setView(null)}>
          <button class="icon-btn ph-x" aria-label={t('Close')}><Icon.close /></button>
          <Thumb id={view.id} kind="full" alt={view.label} />
          <div class="ph-cap">{view.label}</div>
        </div>
      )}
    </>
  );
}

/** Small card for the Today screen when photos are due. */
export function PhotoDueCard() {
  const st = useStore();
  const ps = photoStatus(st, today());
  const [open, setOpen] = useState(false);
  if (!ps.due && !open) return null;
  return (
    <>
      {ps.due && (
        <div class="card mt12">
          <div class="row" style={{ gap: '12px', alignItems: 'flex-start' }}>
            <div class="ph-icon"><Icon.camera /></div>
            <div class="grow">
              <div class="h3" style={{ margin: 0 }}>{ps.first ? t('Take your starting photos') : t('Photo day')}</div>
              <div class="tiny mt4">{ps.first ? t('Front, side and back. In a few months you’ll see what the scale can’t show.') : t('It’s been {n} days since your last photos. Front, side and back — 2 minutes.', { n: ps.daysSince! })}</div>
            </div>
          </div>
          <div class="row mt12" style={{ gap: '8px' }}>
            <button class="btn primary grow" onClick={() => setOpen(true)}><Icon.camera />{t('Take photos')}</button>
            <button class="btn" onClick={() => actions.snoozePhotos(3)}>{t('Later')}</button>
          </div>
        </div>
      )}
      {open && <PhotoSession onClose={() => setOpen(false)} />}
    </>
  );
}

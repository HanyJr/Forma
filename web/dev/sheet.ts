import { drawFrame, totalDuration } from '../src/anim/figure';
import { ANIM_KEYS, getAnimation } from '../src/anim/library';
const root = document.getElementById('root')!;
const only = new URLSearchParams(location.search).get('only');
for (const key of ANIM_KEYS) {
  if (only && !only.split(',').includes(key)) continue;
  const anim = getAnimation(key, ['quads', 'chest']);
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:4px;align-items:center;margin:2px';
  const lab = document.createElement('div'); lab.textContent = key; lab.style.cssText = 'width:110px;color:#fff;font:12px sans-serif';
  row.appendChild(lab);
  const T = totalDuration(anim);
  // sample: start, mid-eccentric, bottom, mid-concentric
  const f = anim.frames; const tt = (i: number) => f[i]?.t ?? 0; const t0 = tt(0); const t1 = t0 + tt(1) / 2; const t2 = t0 + tt(1) + tt(2) / 2; const t3 = t0 + tt(1) + tt(2) + tt(3) / 2;
  for (const t of [t0 * 0.5, t1, t2, t3 || T * 0.9]) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 180; c.style.cssText = 'width:240px;height:180px';
    row.appendChild(c);
    drawFrame(c.getContext('2d')!, anim, t, 240, 180);
  }
  root.appendChild(row);
}
(window as any).done = true;

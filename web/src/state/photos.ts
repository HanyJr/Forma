// Progress-photo storage. On the iPhone, photos are JPEG files in the app's Documents/Photos folder
// (also visible in the Files app). In a browser they live in IndexedDB. They never leave the device.
import { useEffect, useState } from 'preact/hooks';

export type PhotoKind = 'full' | 'thumb';
declare global { interface Window { __formaPhotoLoaded?: (req: number, data: string | null) => void } }

const isApp = () => !!(window.__FORMA_NATIVE__ && window.webkit?.messageHandlers?.forma);
const post = (m: Record<string, unknown>) => { try { window.webkit!.messageHandlers!.forma.postMessage(m); return true; } catch { return false; } };
const safeId = (id: string) => /^[a-z0-9_-]{4,40}$/i.test(id);

// ---------- in-memory cache of image URLs ----------
const cache = new Map<string, string>();
const key = (id: string, kind: PhotoKind) => `${id}_${kind === 'thumb' ? 't' : 'f'}`;

// ---------- native bridge (iPhone) ----------
let reqSeq = 0;
const waiting = new Map<number, (d: string | null) => void>();
if (typeof window !== 'undefined') {
  window.__formaPhotoLoaded = (req, data) => { const cb = waiting.get(req); waiting.delete(req); cb?.(data); };
}
function nativeLoad(name: string): Promise<string | null> {
  return new Promise((res) => {
    const req = ++reqSeq;
    waiting.set(req, res);
    if (!post({ type: 'photoLoad', name, req })) { waiting.delete(req); res(null); }
    setTimeout(() => { if (waiting.has(req)) { waiting.delete(req); res(null); } }, 8000);
  });
}

// ---------- IndexedDB (browser) ----------
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('forma-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('p', mode);
    const r = fn(tx.objectStore('p'));
    tx.oncomplete = () => res(r ? (r as IDBRequest<T>).result : undefined);
    tx.onerror = () => rej(tx.error);
  });
}

const toBase64 = (b: Blob) => new Promise<string>((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(',')[1] ?? '');
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(b);
});

// ---------- public API ----------
export async function storePhoto(id: string, full: Blob, thumb: Blob): Promise<void> {
  if (!safeId(id)) throw new Error('bad id');
  if (isApp()) {
    const [f, t] = await Promise.all([toBase64(full), toBase64(thumb)]);
    post({ type: 'photoSave', name: key(id, 'full'), data: f });
    post({ type: 'photoSave', name: key(id, 'thumb'), data: t });
    cache.set(key(id, 'full'), 'data:image/jpeg;base64,' + f);
    cache.set(key(id, 'thumb'), 'data:image/jpeg;base64,' + t);
  } else {
    await idb('readwrite', (s) => { s.put(full, key(id, 'full')); s.put(thumb, key(id, 'thumb')); });
    cache.set(key(id, 'full'), URL.createObjectURL(full));
    cache.set(key(id, 'thumb'), URL.createObjectURL(thumb));
  }
  bump();
}

export async function loadPhoto(id: string, kind: PhotoKind): Promise<string | null> {
  const k = key(id, kind);
  const hit = cache.get(k);
  if (hit) return hit;
  if (!safeId(id)) return null;
  let url: string | null = null;
  if (isApp()) {
    const d = await nativeLoad(k);
    url = d ? 'data:image/jpeg;base64,' + d : null;
  } else {
    try { const b = await idb<Blob>('readonly', (s) => s.get(k)); url = b ? URL.createObjectURL(b) : null; } catch { url = null; }
  }
  if (url) cache.set(k, url);
  return url;
}

export async function deletePhoto(id: string): Promise<void> {
  if (!safeId(id)) return;
  for (const kind of ['full', 'thumb'] as PhotoKind[]) {
    const k = key(id, kind);
    const u = cache.get(k);
    if (u?.startsWith('blob:')) URL.revokeObjectURL(u);
    cache.delete(k);
    if (isApp()) post({ type: 'photoDelete', name: k });
  }
  if (!isApp()) { try { await idb('readwrite', (s) => { s.delete(key(id, 'full')); s.delete(key(id, 'thumb')); }); } catch { /* */ } }
  bump();
}

export async function deleteAllPhotos(): Promise<void> {
  cache.clear();
  if (isApp()) post({ type: 'photoDeleteAll' });
  else { try { await idb('readwrite', (s) => { s.clear(); }); } catch { /* */ } }
  bump();
}

/** Share or download a JPEG (e.g. a before/after comparison). */
export async function shareImage(filename: string, blob: Blob) {
  if (isApp()) { post({ type: 'shareImage', filename, data: await toBase64(blob) }); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// A tiny version counter so components re-request after a photo is replaced or deleted
let version = 0;
const subs = new Set<() => void>();
function bump() { version++; subs.forEach((f) => f()); }

/** React hook: the image URL for a photo, or null while loading / if missing. */
export function usePhoto(id: string | undefined, kind: PhotoKind): { url: string | null; missing: boolean } {
  const [v, setV] = useState(version);
  const [st, setSt] = useState<{ url: string | null; missing: boolean }>({ url: id ? cache.get(key(id, kind)) ?? null : null, missing: false });
  useEffect(() => { const f = () => setV(version); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => {
    let live = true;
    if (!id) { setSt({ url: null, missing: false }); return; }
    const c = cache.get(key(id, kind));
    if (c) { setSt({ url: c, missing: false }); return; }
    setSt({ url: null, missing: false });
    loadPhoto(id, kind).then((u) => { if (live) setSt({ url: u, missing: !u }); });
    return () => { live = false; };
  }, [id, kind, v]);
  return st;
}

/** Shrink a camera photo: full (long edge 1600 px) + thumbnail (480 px), JPEG, orientation fixed. */
export async function processImage(file: Blob): Promise<{ full: Blob; thumb: Blob }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const make = (edge: number, q: number) => new Promise<Blob>((res, rej) => {
      const s = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s));
      c.height = Math.max(1, Math.round(img.naturalHeight * s));
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', q);
    });
    return { full: await make(1600, 0.85), thumb: await make(480, 0.78) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

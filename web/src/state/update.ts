// Auto-update status, driven by the iPhone shell (it downloads new versions from the website in the background).
import { useEffect, useState } from 'preact/hooks';

export type UpdateStatus =
  | { kind: 'idle' } | { kind: 'checking' } | { kind: 'latest' } | { kind: 'error' }
  | { kind: 'ready'; version: string; notes: string }
  | { kind: 'appUpdate'; version: string; ipa: string };

declare global {
  interface Window {
    __FORMA_SHELL__?: number;
    __formaUpdateReady?: (version: string, notes: string) => void;
    __formaAppUpdate?: (version: string, ipa: string) => void;
    __formaUpdateStatus?: (s: 'latest' | 'error') => void;
  }
}

let status: UpdateStatus = { kind: 'idle' };
const subs = new Set<() => void>();
const set = (s: UpdateStatus) => { status = s; subs.forEach((f) => f()); };
if (typeof window !== 'undefined') {
  window.__formaUpdateReady = (version, notes) => set({ kind: 'ready', version, notes });
  window.__formaAppUpdate = (version, ipa) => set({ kind: 'appUpdate', version, ipa });
  window.__formaUpdateStatus = (s) => set({ kind: s });
}
export const getUpdate = () => status;
export function setChecking() { set({ kind: 'checking' }); setTimeout(() => { if (status.kind === 'checking') set({ kind: 'error' }); }, 25000); }
export function useUpdate(): UpdateStatus {
  const [, f] = useState(0);
  useEffect(() => { const l = () => f((x) => x + 1); subs.add(l); return () => { subs.delete(l); }; }, []);
  return status;
}

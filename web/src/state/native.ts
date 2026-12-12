import { t } from '../i18n';
// Bridge to the native iOS shell (WKWebView). Every call degrades gracefully in a browser.
declare global {
  interface Window {
    webkit?: { messageHandlers?: Record<string, { postMessage: (m: unknown) => void }> };
    __FORMA_NATIVE_STATE__?: string;
    __FORMA_NATIVE__?: boolean;
  }
}

const post = (m: Record<string, unknown>) => {
  const h = window.webkit?.messageHandlers?.forma;
  if (!h) return false; // not inside the iPhone app → caller uses the browser fallback
  try { h.postMessage(m); return true; } catch { return false; }
};

export const native = {
  isApp: () => !!window.__FORMA_NATIVE__,
  /** Auto-updates need shell 2+ (this app version or newer). */
  canAutoUpdate: () => (window.__FORMA_SHELL__ ?? 0) >= 2,
  /** Tell the shell this version started fine (otherwise it rolls back to the built-in version). */
  ready: () => { post({ type: 'ready', version: typeof __VERSION__ !== 'undefined' ? __VERSION__ : '0' }); },
  checkUpdate: () => post({ type: 'checkUpdate' }),
  applyUpdate: () => { post({ type: 'applyUpdate' }); },
  initialState: (): string | null => window.__FORMA_NATIVE_STATE__ ?? null,
  save: (json: string) => { post({ type: 'save', json }); },
  haptic: (style: 'light' | 'medium' | 'heavy' | 'success' | 'warning' = 'medium') => {
    if (!post({ type: 'haptic', style })) { try { navigator.vibrate?.(style === 'success' ? [60, 60, 60] : 40); } catch { /* */ } }
  },
  keepAwake: (on: boolean) => { post({ type: 'keepAwake', on }); },
  /** Tell the iPhone shell which theme is showing so the status bar and edges match. */
  theme: (dark: boolean) => { post({ type: 'theme', dark }); },
  scheduleRestEnd: (seconds: number, body: string) => { post({ type: 'notify', seconds, title: t('Rest over'), body }); },
  cancelRestEnd: () => { post({ type: 'cancelNotify' }); },
  /** A one-off reminder at a set time (e.g. the monthly progress photo). Same id replaces the old one. */
  remindAt: (id: string, at: Date, title: string, body: string) => {
    const seconds = Math.round((at.getTime() - Date.now()) / 1000);
    if (seconds > 60) post({ type: 'notify', id, seconds, title, body });
  },
  share: (filename: string, text: string) => {
    if (post({ type: 'share', filename, text })) return;
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  },
};

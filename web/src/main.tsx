import { native } from './state/native';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { setAnimLabels, setAnimTheme } from './anim/figure';
import { setLang, t } from './i18n';
import { actions, getState, setState, useStore } from './state/store';
import { emptyState } from './state/defaults';
import './styles.css';
import { Icon, ToastHost } from './ui/common';
import { Coach } from './ui/Coach';
import { ExerciseDetail } from './ui/ExerciseDetail';
import { Nutrition } from './ui/Nutrition';
import { Onboarding } from './ui/Onboarding';
import { Plan } from './ui/Plan';
import { Progress } from './ui/Progress';
import { Settings } from './ui/Settings';
import { Today } from './ui/Today';
import { WorkoutPlayer, WorkoutSummary } from './ui/Workout';
import type { WorkoutLog } from './types';
import type { SessionType } from './types';
import { actions as A, writeNow } from './state/store';
import { useUpdate } from './state/update';

/** Small bar when a downloaded update is ready (applies by itself next launch). */
function UpdateBar({ hidden }: { hidden: boolean }) {
  const u = useUpdate();
  const [gone, setGone] = useState('');
  if (hidden || u.kind !== 'ready' || gone === u.version) return null;
  return (
    <div class="update-bar" role="status">
      <div class="grow"><b>{t('Forma {v} is ready', { v: u.version })}</b><div class="tiny">{u.notes || t('Restart to use it now, or it updates next time you open the app.')}</div></div>
      <button class="btn small primary" onClick={() => { writeNow(); native.applyUpdate(); }}>{t('Restart')}</button>
      <button class="icon-btn" aria-label={t('Later')} onClick={() => setGone(u.version)}><Icon.close /></button>
    </div>
  );
}

type Tab = 'today' | 'plan' | 'food' | 'progress' | 'coach';

function useThemeAndLang(theme: string, lang: 'en' | 'ar') {
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const f = () => setSysDark(mq.matches);
    mq?.addEventListener?.('change', f);
    return () => mq?.removeEventListener?.('change', f);
  }, []);
  const mode = theme === 'system' ? (sysDark ? 'dark' : 'light') : (theme as 'light' | 'dark');
  document.documentElement.dataset.theme = mode;
  native.theme(mode === 'dark');
  setAnimTheme(mode);
  setLang(lang);
  setAnimLabels((s) => t(s), lang === 'ar');
  const meta = document.querySelector('meta[name=theme-color]');
  meta?.setAttribute('content', mode === 'dark' ? '#000000' : '#F4F3F1');
  return mode;
}

function App() {
  const st = useStore();
  useThemeAndLang(st.theme, st.lang);
  const [tab, setTab] = useState<Tab>('today');
  const [workout, setWorkout] = useState(false);
  const [settings, setSettings] = useState(false);
  const [summary, setSummary] = useState<WorkoutLog | null>(null);
  const [ex, setEx] = useState<{ id: string; slot?: string; type?: SessionType } | null>(null);
  useEffect(() => { actions.runReviewIfDue(); }, [st.profile?.name]);

  if (!st.profile) return <Onboarding />;

  const tabs: { id: Tab; label: string; icon: () => any }[] = [
    { id: 'today', label: t('Today'), icon: Icon.today },
    { id: 'plan', label: t('Plan'), icon: Icon.plan },
    { id: 'food', label: t('Nutrition'), icon: Icon.food },
    { id: 'progress', label: t('Progress'), icon: Icon.progress },
    { id: 'coach', label: t('Coach'), icon: Icon.coach },
  ];
  return (
    <>
      {tab === 'today' && <Today openWorkout={() => setWorkout(true)} openExercise={(id, slot) => setEx({ id, slot })} openSettings={() => setSettings(true)} goTab={(x) => setTab(x as Tab)} />}
      {tab === 'plan' && <Plan openExercise={(id, slot, type) => setEx({ id, slot, type })} />}
      {tab === 'food' && <Nutrition />}
      {tab === 'progress' && <Progress openExercise={(id) => setEx({ id })} />}
      {tab === 'coach' && <Coach />}
      <nav class="tabbar">
        {tabs.map((x) => <button key={x.id} class={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)}><x.icon />{x.label}</button>)}
      </nav>
      {ex && <ExerciseDetail exId={ex.id} onClose={() => setEx(null)} slotType={ex.type} slotKey={ex.slot?.split('.')[1]} onSwap={ex.slot ? (id) => { A.swapSlot(ex.slot!, id); setEx({ ...ex, id }); } : undefined} />}
      {workout && st.active && <WorkoutPlayer onClose={() => setWorkout(false)} onSaved={(w) => { setWorkout(false); setSummary(w); }} />}
      {summary && <WorkoutSummary saved={summary} onDone={() => setSummary(null)} />}
      {settings && <Settings onClose={() => setSettings(false)} />}
      <UpdateBar hidden={workout || !!st.active} />
      <ToastHost />
    </>
  );
}

// Website demo hooks (only in the --demo build): load a sample month or start fresh
if (typeof __DEMO__ !== 'undefined' && __DEMO__) {
  (window as any).formaDemo = {
    loadSample: async () => { const { sampleState } = await import('./demo/sample'); const keep = getState(); setState(() => ({ ...sampleState(), theme: keep.theme, lang: keep.lang, media: keep.media })); },
    reset: () => { const keep = getState(); setState(() => ({ ...emptyState(), theme: keep.theme, lang: keep.lang })); },
    setTheme: (v: 'light' | 'dark' | 'system') => actions.setTheme(v),
    setLang: (v: 'en' | 'ar') => actions.setLang(v),
  };
}

render(<App />, document.getElementById('app')!);
// tell the iPhone shell this version started fine (it rolls back to the built-in version otherwise)
setTimeout(() => native.ready(), 0);

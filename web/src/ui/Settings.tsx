import { Brand } from './Brand';
import { useState } from 'preact/hooks';
import { SOURCES } from '../data/knowledge';
import { DOW_SHORT } from '../engine/dates';
import { t } from '../i18n';
import { native } from '../state/native';
import { actions, exportJson, useStore } from '../state/store';
import { Icon, Seg, toast } from './common';
import { Onboarding } from './Onboarding';
import { setChecking, useUpdate } from '../state/update';
import { writeNow } from '../state/store';

export function Settings({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const p = st.profile!;
  const [edit, setEdit] = useState<false | 'all' | 'health'>(false);
  const [sources, setSources] = useState(false);
  if (edit) return <Onboarding editing startAt={edit === 'health' ? 'health' : undefined} onDone={() => setEdit(false)} />;
  return (
    <div class="overlay">
      <div class="screen no-tabs">
        <div class="topbar"><button class="icon-btn" aria-label={t('Go back')} onClick={onClose}><span class="flip"><Icon.back /></span></button><div class="h3" style={{ fontSize: '20px' }}>{t('Settings')}</div></div>

        <div class="section-title">{t('Appearance')}</div>
        <div class="card col">
          <div class="row between"><span>{t('Theme')}</span><div style={{ width: '220px' }}><Seg value={st.theme} options={[{ v: 'system', label: t('Auto') }, { v: 'light', label: t('Light') }, { v: 'dark', label: t('Dark') }]} onChange={(v) => actions.setTheme(v)} /></div></div>
          <div class="row between"><span>{t('Language')}</span><div style={{ width: '220px' }}><Seg value={st.lang} options={[{ v: 'en', label: 'English' }, { v: 'ar', label: 'عربي' }]} onChange={(v) => actions.setLang(v)} /></div></div>
          <div class="row between"><span>{t('Exercise demos')}</span><div style={{ width: '220px' }}><Seg value={st.media} options={[{ v: 'real', label: t('Real') }, { v: 'animated', label: t('Animated') }]} onChange={(v) => actions.setMedia(v)} /></div></div>
        </div>

        <div class="section-title">{t('Profile & plan')}</div>
        <div class="card">
          <div class="kv"><span>{t('Name')}</span><span>{p.name}</span></div>
          <div class="kv"><span>{t('Body')}</span><span>{p.heightCm} cm · {p.weightKg} kg · {p.age}</span></div>
          <div class="kv"><span>{t('Level')}</span><span>{t(p.experience === 'beginner' ? 'Beginner' : p.experience === 'intermediate' ? 'Intermediate' : 'Advanced')}</span></div>
          <div class="kv"><span>{t('Training days')}</span><span>{[...p.trainingDays].sort((a, b) => ((a - p.weekStartsOn + 7) % 7) - ((b - p.weekStartsOn + 7) % 7)).map((d) => t(DOW_SHORT[d])).join(' · ')}</span></div>
          <div class="kv"><span>{t('Session length')}</span><span>{p.sessionMinutes} {t('min')}</span></div>
          {p.calorieAdjust !== 0 && <div class="kv"><span>{t('Calorie adjustment (reviews)')}</span><span>{p.calorieAdjust > 0 ? '+' : ''}{p.calorieAdjust} kcal</span></div>}
          <button class="btn block mt12" onClick={() => setEdit('all')}>{t('Edit profile, goal & schedule')}</button>
          <button class="btn block mt8" onClick={() => setEdit('health')}>{t('Health, medicine & posture')}</button>
        </div>
        <div class="card">
          <div class="row between"><span>{t('Week starts on')}</span><div style={{ width: '200px' }}><Seg value={String(p.weekStartsOn)} options={[{ v: '6', label: t('Sat') }, { v: '0', label: t('Sun') }, { v: '1', label: t('Mon') }]} onChange={(v) => actions.updateProfile({ weekStartsOn: Number(v) })} /></div></div>
        </div>

        <div class="section-title">{t('Your data')}</div>
        <div class="card col">
          <div class="tiny">{t('Everything is stored on this phone only. Make a backup now and then (save it to iCloud Drive or Files).')}</div>
          <div class="tiny">{t('Progress photos are not inside the backup file — on iPhone they’re in Files → On My iPhone → Forma → Photos.')}</div>
          <button class="btn" onClick={() => native.share(`Forma-backup-${new Date().toISOString().slice(0, 10)}.json`, exportJson())}>{t('Back up my data')}</button>
          <label class="btn" style={{ position: 'relative' }}>
            {t('Restore from backup')}
            <input type="file" accept="application/json,.json" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={async (e) => {
              const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
              try { actions.importState(await f.text()); toast(t('Backup restored ✓')); } catch { toast(t('That file is not a valid backup')); }
            }} />
          </label>
        </div>

        <div class="section-title">{t('About')}</div>
        <div class="card">
          <div class="sub">{t('Forma uses established exercise-science guidelines (ACSM 2026 position stand and peer-reviewed meta-analyses). Recommendations marked as rules of thumb are coaching heuristics, not proven laws.')}</div>
          <button class="link mt12" onClick={() => setSources(!sources)}>{sources ? t('Hide sources') : t('Show scientific sources')}</button>
          {sources && <ul class="clean en" style={{ textAlign: 'left' }}>{SOURCES.map((s) => <li key={s.id} style={{ fontSize: '12px' }}>{s.cite}</li>)}</ul>}
          <div class="tiny mt12">{t('Exercise videos are embedded from their YouTube creators and need internet; animated demos work offline. This app gives general fitness guidance, not medical advice.')}</div>
        </div>
        <button class="btn block danger mt24" onClick={() => { if (confirm(t('Delete ALL data and start over? This cannot be undone.'))) { actions.resetAll(); onClose(); } }}>{t('Reset everything')}</button>
        <UpdatesCard />
        <div class="center mt16"><Brand size={36} /><div class="tiny mt8">{t('Version {v}', { v: __VERSION__ })} · {t('Your free personal trainer')}</div></div>
      </div>
    </div>
  );
}

function UpdatesCard() {
  const u = useUpdate();
  const app = native.isApp();
  return (
    <>
      <div class="section-title">{t('Updates')}</div>
      <div class="card">
        <div class="row between"><span class="sub">{t('Installed')}</span><b class="num">{__VERSION__}</b></div>
        <div class="tiny mt8">
          {!app ? t('The web demo is always the latest version.')
            : !native.canAutoUpdate() ? t('Install the latest app build once to turn on automatic updates.')
              : t('Forma checks the website for new versions and installs them by itself. Big changes that need a new app build show up in AltStore or SideStore.')}
        </div>
        {u.kind === 'ready' && <div class="tiny mt8 good">{t('Forma {v} is ready', { v: u.version })} — {u.notes}</div>}
        {u.kind === 'appUpdate' && <div class="tiny mt8 warn">{t('A new app build ({v}) is out. Update Forma in AltStore / SideStore, or reinstall it from the website.', { v: u.version })}</div>}
        {u.kind === 'latest' && <div class="tiny mt8 good">{t('You have the latest version ✓')}</div>}
        {u.kind === 'error' && <div class="tiny mt8 warn">{t('Couldn’t reach the update server. Check your internet and try again.')}</div>}
        {app && native.canAutoUpdate() && (u.kind === 'ready'
          ? <button class="btn primary block mt12" onClick={() => { writeNow(); native.applyUpdate(); }}>{t('Restart to update')}</button>
          : <button class="btn block mt12" disabled={u.kind === 'checking'} onClick={() => { setChecking(); native.checkUpdate(); }}>{u.kind === 'checking' ? t('Checking…') : t('Check for updates')}</button>)}
      </div>
    </>
  );
}

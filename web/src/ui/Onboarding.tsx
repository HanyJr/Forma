import { Brand } from './Brand';
import { useState } from 'preact/hooks';
import type { Equip, Limitation } from '../data/exercises';
import { DEFAULT_SHAKE, FOOD_BY_ID } from '../data/foods';
import { DOW_SHORT, weekOrder } from '../engine/dates';
import { ACTIVITY, GOAL_INFO } from '../engine/nutrition';
import { recommendSplit, SPLIT_TITLE } from '../engine/program';
import { t } from '../i18n';
import { ALL_GYM, defaultProfile } from '../state/defaults';
import { actions, getState } from '../state/store';
import type { Activity, Experience, Goal, HealthFlag, MedFlag, Posture, Priority, Profile, SplitPref } from '../types';
import { defaultHealth } from '../state/defaults';
import { Icon, Seg, Stepper } from './common';

const EQUIP_PRESETS: { id: string; label: string; items: Equip[] }[] = [
  { id: 'gym', label: 'Full gym', items: [...ALL_GYM] },
  { id: 'home', label: 'Home: dumbbells + bench', items: ['dumbbell', 'bench', 'band', 'box', 'pullupBar'] },
  { id: 'bw', label: 'Bodyweight only', items: ['band', 'pullupBar'] },
];
const LIMITS: { id: Limitation; label: string }[] = [
  { id: 'shoulder', label: 'Shoulder' }, { id: 'knee', label: 'Knee' }, { id: 'lowerBack', label: 'Lower back' },
  { id: 'wrist', label: 'Wrist' }, { id: 'elbow', label: 'Elbow' }, { id: 'hip', label: 'Hip' },
];

const MEDS: { id: MedFlag; label: string; hint?: string }[] = [
  { id: 'betaBlocker', label: 'Beta-blocker for heart rate or blood pressure', hint: 'e.g. Inderal (propranolol), Concor (bisoprolol), Tenormin (atenolol)' },
  { id: 'bpOther', label: 'Other blood-pressure medicine' },
  { id: 'asthma', label: 'Asthma inhaler' },
  { id: 'diabetes', label: 'Diabetes medicine or insulin' },
  { id: 'other', label: 'Something else' },
];
const SCREEN: { id: HealthFlag; label: string }[] = [
  { id: 'heart', label: 'A doctor has said I have a heart condition or high blood pressure' },
  { id: 'chestPain', label: 'I get chest pain or pressure during activity' },
  { id: 'dizzy', label: 'I lose balance from dizziness, or I have fainted in the last year' },
  { id: 'doctorLimit', label: 'A doctor told me to only do supervised or limited exercise' },
];
const POSTURE: { id: Posture; label: string; hint: string }[] = [
  { id: 'roundShoulders', label: 'Rounded shoulders', hint: 'Shoulders sit forward; knuckles face forward when arms hang' },
  { id: 'forwardHead', label: 'Head pokes forward', hint: 'Ears in front of the shoulders from the side' },
  { id: 'deskJob', label: 'I sit 6+ hours a day', hint: 'Desk, car or phone time' },
];
const PRIORITY: { id: Priority; label: string }[] = [
  { id: 'chest', label: 'Chest' }, { id: 'back', label: 'Back' }, { id: 'shoulders', label: 'Shoulders' }, { id: 'arms', label: 'Arms' },
  { id: 'legs', label: 'Legs' }, { id: 'glutes', label: 'Glutes' }, { id: 'abs', label: 'Abs' },
];
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export function bmiInfo(p: Pick<Profile, 'heightCm' | 'weightKg'>) {
  const bmi = p.weightKg / Math.pow(p.heightCm / 100, 2);
  return { bmi: Math.round(bmi * 10) / 10, under: bmi < 18.5, over: bmi >= 25 };
}

export function Onboarding({ editing, onDone, startAt }: { editing?: boolean; onDone?: () => void; startAt?: 'health' }) {
  const [p, setP] = useState<Profile>(() => { const x = getState().profile ?? defaultProfile(); return { ...x, health: { ...defaultHealth(), ...x.health } }; });
  const steps = ['you', 'goal', 'schedule', 'gear', 'health', 'body', 'food'];
  const [step, setStep] = useState(startAt ? steps.indexOf(startAt) : 0);
  const up = (patch: Partial<Profile>) => setP({ ...p, ...patch });
  const rec = recommendSplit(p);
  const b = bmiInfo(p);
  const h = p.health;
  const upH = (patch: Partial<Profile['health']>) => setP({ ...p, health: { ...p.health, ...patch } });
  const last = step === steps.length - 1;

  const body = () => {
    switch (steps[step]) {
      case 'you': return (
        <>
          {!editing && <div class="row between mb8"><span class="sub">{t('Language')}</span><div style={{ width: '180px' }}><Seg value={getState().lang} options={[{ v: 'en', label: 'English' }, { v: 'ar', label: 'عربي' }]} onChange={(v) => actions.setLang(v)} /></div></div>}
          {!editing && <div class="brand-hero"><Brand size={64} /><div class="tag">{t('Your free personal trainer')}</div></div>}
          <div class="h1">{t('Let’s build your plan')}</div>
          <div class="sub">{t('A few details so your trainer can personalise everything. You can change these anytime.')}</div>
          <div class="card mt16 col">
            <label class="field">{t('Name')}<input class="input" value={p.name} placeholder={t('Your name')} autocomplete="given-name" onInput={(e) => up({ name: (e.target as HTMLInputElement).value })} /></label>
            <div class="field" style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: 'var(--dim)', fontWeight: 600 }}>{t('Sex')}<Seg value={p.sex} options={[{ v: 'male', label: t('Male') }, { v: 'female', label: t('Female') }]} onChange={(v) => up({ sex: v })} /></div>
            <div class="row between"><span class="sub">{t('Age')}</span><Stepper value={p.age} step={1} min={14} onChange={(v) => up({ age: v })} /></div>
            <div class="row between"><span class="sub">{t('Height (cm)')}</span><Stepper value={p.heightCm} step={1} min={120} onChange={(v) => up({ heightCm: v })} /></div>
            <div class="row between"><span class="sub">{t('Weight (kg)')}</span><Stepper value={p.weightKg} step={0.5} min={30} onChange={(v) => up({ weightKg: v })} /></div>
            <div class="tiny">BMI {b.bmi}{b.under ? ' · ' + t('below the healthy range (18.5–25) — gaining weight is recommended') : b.over ? ' · ' + t('above 25') : ' · ' + t('healthy range')}</div>
          </div>
          <div class="section-title">{t('Training experience')}</div>
          <div class="card col">
            <Seg value={p.experience} options={[{ v: 'beginner', label: t('Beginner') }, { v: 'intermediate', label: t('Intermediate') }, { v: 'advanced', label: t('Advanced') }]} onChange={(v: Experience) => up({ experience: v })} />
            <div class="tiny">{p.experience === 'beginner' ? t('Less than ~1 year of consistent lifting. You’ll get technique-friendly exercises and fast progress.') : p.experience === 'intermediate' ? t('1–3 years of consistent training; progress comes slower and needs more volume.') : t('3+ years, close to your genetic potential; needs more volume and careful fatigue management.')}</div>
          </div>
        </>
      );
      case 'goal': return (
        <>
          <div class="h1">{t('Your goal')}</div>
          {b.under && <div class="card mt12 rec"><div class="h3">{t('My recommendation: Gain weight')}</div><div class="sub mt8">{t('Your BMI is {bmi}, under the healthy 18.5–25 range. A calorie surplus plus lifting will add muscle and healthy weight.', { bmi: b.bmi })}</div></div>}
          <div class="col mt16">
            {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
              <button class={`card tap ${p.goal === g ? 'rec' : ''}`} style={{ textAlign: 'start', marginTop: 0 }} onClick={() => up({ goal: g })}>
                <div class="row between"><div class="h3">{t(GOAL_INFO[g].label)}</div>{p.goal === g && <span class="accent"><Icon.check /></span>}</div>
                <div class="tiny mt8">{t(GOAL_INFO[g].desc)} · {t(GOAL_INFO[g].rate)}</div>
              </button>
            ))}
          </div>
        </>
      );
      case 'schedule': return (
        <>
          <div class="h1">{t('Your schedule')}</div>
          <div class="sub">{t('Tap the days you can train.')}</div>
          <div class="grid4 mt16" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
            {weekOrder().map((d) => {
              const on = p.trainingDays.includes(d);
              return <button key={d} class={`chip ${on ? 'on' : ''}`} style={{ justifyContent: 'center', padding: '12px 0' }} onClick={() => up({ trainingDays: on ? p.trainingDays.filter((x) => x !== d) : [...p.trainingDays, d] })}>{t(DOW_SHORT[d])}</button>;
            })}
          </div>
          <div class="row between mt16 card"><span class="sub">{t('Minutes per session')}</span><Stepper value={p.sessionMinutes} step={15} min={30} onChange={(v) => up({ sessionMinutes: Math.min(120, v) })} /></div>
          {p.trainingDays.length >= 2 && (
            <>
              <div class="section-title">{t('Training split')}</div>
              <div class="card rec">
                <div class="tiny accent" style={{ fontWeight: 700 }}>{t('MY RECOMMENDATION')}</div>
                <div class="h3 mt8">{t(rec.title)}</div>
                <ul class="clean">{rec.reasons.map((r) => <li>{t(r)}</li>)}</ul>
              </div>
              <div class="col mt12">
                {(['recommended', 'upperLower', 'ppl', 'fullBody'] as SplitPref[]).map((sp) => (
                  <button class={`chip ${p.splitPref === sp ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '13px 14px' }} onClick={() => up({ splitPref: sp })}>
                    <span>{sp === 'recommended' ? t('Use the recommendation ({s})', { s: t(rec.title) }) : t(SPLIT_TITLE[sp])}</span>{p.splitPref === sp && <Icon.check />}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      );
      case 'gear': return (
        <>
          <div class="h1">{t('Equipment & body')}</div>
          <div class="section-title">{t('Where do you train?')}</div>
          <div class="col">
            {EQUIP_PRESETS.map((e) => {
              const on = e.items.length === p.equipment.length && e.items.every((x) => p.equipment.includes(x));
              return <button class={`chip ${on ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '13px 14px' }} onClick={() => up({ equipment: [...e.items] })}><span>{t(e.label)}</span>{on && <Icon.check />}</button>;
            })}
          </div>
          <div class="section-title">{t('Any pain or injuries? (optional)')}</div>
          <div class="row wrap">
            {LIMITS.map((l) => {
              const on = p.limitations.includes(l.id);
              return <button class={`chip ${on ? 'on' : ''}`} onClick={() => up({ limitations: on ? p.limitations.filter((x) => x !== l.id) : [...p.limitations, l.id] })}>{t(l.label)}</button>;
            })}
          </div>
          <div class="tiny mt8">{t('The plan avoids exercises that commonly aggravate these areas. For real injuries, get checked by a doctor or physiotherapist.')}</div>
        </>
      );
      case 'health': return (
        <>
          <div class="h1">{t('Health')}</div>
          <div class="sub">{t('So your plan is safe for you. Stays on this phone.')}</div>
          <div class="section-title">{t('Do you take any regular medicine?')}</div>
          <div class="col">
            {MEDS.map((m) => {
              const on = h.meds.includes(m.id);
              return <button class={`chip ${on ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'start' }} onClick={() => upH({ meds: toggle(h.meds, m.id) })}>
                <span><b>{t(m.label)}</b>{m.hint && <><br /><span class="en" style={{ fontSize: '13px', opacity: 0.8 }}>{m.hint}</span></>}</span>{on && <Icon.check />}
              </button>;
            })}
          </div>
          {h.meds.length > 0 && <label class="field mt12">{t('Name and dose (optional)')}<input class="input" value={h.medNames} placeholder="Inderal 10 mg" onInput={(e) => upH({ medNames: (e.target as HTMLInputElement).value })} /></label>}
          {h.meds.includes('betaBlocker') && <div class="tiny mt8">{t('Beta-blockers keep your heart rate lower, so Forma guides effort by reps in reserve and breathing, not heart rate, and gives you a longer warm-up.')}</div>}
          <div class="section-title">{t('Health check (answer honestly)')}</div>
          <div class="col">
            {SCREEN.map((f) => {
              const on = h.flags.includes(f.id);
              return <button class={`chip ${on ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'start' }} onClick={() => upH({ flags: toggle(h.flags, f.id) })}><span>{t(f.label)}</span>{on && <Icon.check />}</button>;
            })}
          </div>
          {h.flags.length > 0 && (
            <div class="card mt12">
              <div class="tiny">{t('Please check with your doctor before training hard. Until then Forma keeps every set one extra rep away from failure.')}</div>
              <button class={`chip mt8 ${h.cleared ? 'on' : ''}`} onClick={() => upH({ cleared: !h.cleared })}>{h.cleared && <Icon.check />}{t('My doctor cleared me for normal training')}</button>
            </div>
          )}
          <div class="tiny mt12">{t('Forma is not a doctor. Keep taking your medicine as prescribed.')}</div>
        </>
      );
      case 'body': return (
        <>
          <div class="h1">{t('Posture & priorities')}</div>
          <div class="section-title">{t('Posture (pick any that fit)')}</div>
          <div class="col">
            {POSTURE.map((x) => {
              const on = h.posture.includes(x.id);
              return <button class={`chip ${on ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'start' }} onClick={() => upH({ posture: toggle(h.posture, x.id) })}>
                <span><b>{t(x.label)}</b><br /><span style={{ fontSize: '13px', opacity: 0.8 }}>{t(x.hint)}</span></span>{on && <Icon.check />}
              </button>;
            })}
          </div>
          {(h.posture.includes('roundShoulders') || h.posture.includes('forwardHead')) && <div class="tiny mt8">{t('Your plan will add upper-back work to every workout, a chest stretch to every cool-down, and a 5-minute rest-day posture routine.')}</div>}
          <div class="section-title">{t('Muscles you most want to grow (up to 3)')}</div>
          <div class="row wrap">
            {PRIORITY.map((x) => {
              const on = h.priority.includes(x.id);
              return <button class={`chip ${on ? 'on' : ''}`} disabled={!on && h.priority.length >= 3} onClick={() => upH({ priority: toggle(h.priority, x.id) })}>{t(x.label)}</button>;
            })}
          </div>
          <div class="tiny mt8">{t('These get an extra set. Everything else still gets enough to grow.')}</div>
          <div class="row between mt16 card"><span class="sub">{t('Sleep per night (hours)')}</span><Stepper value={h.sleepHours} step={0.5} min={3} onChange={(v) => upH({ sleepHours: Math.min(12, v) })} /></div>
        </>
      );
      case 'food': return (
        <>
          <div class="h1">{t('Food')}</div>
          <div class="section-title">{t('Daily activity (outside the gym)')}</div>
          <div class="col">
            {(Object.keys(ACTIVITY) as Activity[]).map((a) => (
              <button class={`chip ${p.activity === a ? 'on' : ''}`} style={{ justifyContent: 'space-between', padding: '12px 14px', textAlign: 'start' }} onClick={() => up({ activity: a })}>
                <span><b>{t(ACTIVITY[a].label)}</b><br /><span style={{ fontSize: '13px', opacity: 0.8 }}>{t(ACTIVITY[a].hint)}</span></span>{p.activity === a && <Icon.check />}
              </button>
            ))}
          </div>
          <div class="card mt16 col">
            <div class="row between"><span class="sub">{t('Meals per day (plus your shake)')}</span><Stepper value={p.mealsPerDay} step={1} min={3} onChange={(v) => up({ mealsPerDay: Math.min(5, v) })} /></div>
            <div class="row between"><span class="sub">{t('Lactose intolerant')}</span><Seg value={p.lactoseFree ? 'y' : 'n'} options={[{ v: 'y', label: t('Yes') }, { v: 'n', label: t('No') }]} onChange={(v) => up({ lactoseFree: v === 'y' })} /></div>
            <div class="row between"><span class="sub">{t('Post-gym shake')}</span><Seg value={p.shake.enabled ? 'y' : 'n'} options={[{ v: 'y', label: t('Yes') }, { v: 'n', label: t('No') }]} onChange={(v) => up({ shake: { ...p.shake, enabled: v === 'y', items: p.shake.items.length ? p.shake.items : DEFAULT_SHAKE.map((x) => ({ ...x })) } })} /></div>
            {p.shake.enabled && <div class="tiny">{p.shake.items.map((i) => t(FOOD_BY_ID[i.foodId].name)).join(' · ')} — {t('edit amounts later in Nutrition.')}</div>}
          </div>
        </>
      );
    }
  };

  const valid = steps[step] !== 'schedule' || p.trainingDays.length >= 2;
  return (
    <div class={editing ? 'overlay' : ''} style={editing ? undefined : { height: '100%' }}>
      <div class="screen no-tabs">
        <div class="row mt8">
          {(step > 0 || editing) && <button class="icon-btn" aria-label={t('Go back')} onClick={() => (step > 0 ? setStep(step - 1) : onDone?.())}><span class="flip"><Icon.back /></span></button>}
          <div class="steps-dots grow">{steps.map((_, i) => <i class={i <= step ? 'on' : ''} />)}</div>
        </div>
        <div class="mt16">{body()}</div>
        {!valid && <div class="tiny warn mt12">{t('Pick at least 2 training days.')}</div>}
        <button class="btn primary block mt24" disabled={!valid} onClick={() => {
          if (!last) { setStep(step + 1); return; }
          actions.completeOnboarding({ ...p, name: p.name.trim(), trainingDays: [...p.trainingDays].sort() });
          onDone?.();
        }}>{last ? (editing ? t('Save changes') : t('Create my plan')) : t('Continue')}</button>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'preact/hooks';
import { FOOD_BY_ID, FOODS, macrosOf, portionLabel } from '../data/foods';
import { RULE_BY_ID } from '../data/knowledge';
import { addDays, getWeekStart, startOfWeek } from '../engine/dates';
import { alternatives, buildWeek, foodAllowed, GOAL_INFO, groceryList, lactoseNotes, targets } from '../engine/nutrition';
import { t } from '../i18n';
import { actions, today, useStore } from '../state/store';
import { Icon, Seg, Sheet, Stepper, toast } from './common';

export function Nutrition() {
  const st = useStore();
  const p = st.profile!;
  const tg = targets(p);
  const d = today();
  const ws = startOfWeek(d);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const date = addDays(ws, i); const dow = new Date(date + 'T12:00:00').getDay(); return { date, dow, label: date }; }), [ws]);
  const week = useMemo(() => buildWeek(p, tg, days), [p, ws]);
  const [tab, setTab] = useState<'plan' | 'targets' | 'grocery'>('plan');
  const [dayIdx, setDayIdx] = useState(Math.max(0, days.findIndex((x) => x.date === d)));
  const [food, setFood] = useState<{ id: string; g: number } | null>(null);
  const [shakeEdit, setShakeEdit] = useState(false);
  const day = week[dayIdx];
  const notes = lactoseNotes(p, week);
  const grocery = groceryList(week);
  const [got, setGot] = useState<Record<string, boolean>>({});
  void getWeekStart;

  return (
    <div class="screen screen-anim">
      <div class="h-eyebrow">{t(GOAL_INFO[p.goal].label)}</div>
      <div class="h1">{t('Nutrition')}</div>
      <Seg value={tab} options={[{ v: 'plan', label: t('Meal plan') }, { v: 'targets', label: t('Targets') }, { v: 'grocery', label: t('Grocery') }]} onChange={setTab} />

      {tab === 'plan' && (
        <>
          <div class="row mt16" style={{ gap: '5px', overflowX: 'auto' }}>
            {week.map((w, i) => (
              <button class={`chip ${i === dayIdx ? 'on' : ''}`} style={{ flexDirection: 'column', gap: '0', padding: '8px 10px', minWidth: '46px' }} onClick={() => setDayIdx(i)}>
                <span style={{ fontSize: '12px' }}>{t(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][days[i].dow])}</span>
                <span style={{ fontSize: '10px' }}>{w.training ? '🏋️' : '·'}</span>
              </button>
            ))}
          </div>
          <div class="card mt12">
            <div class="row between"><div class="h3">{day.training ? t('Training day') : t('Rest day')}</div><span class="badge">{day.totals.kcal} / {tg.kcal} kcal</span></div>
            <MacroBars totals={day.totals} tg={tg} />
          </div>
          {day.meals.map((m, mi) => (
            <div class="card" key={mi}>
              <div class="row between">
                <div><div class="tiny">{m.kind === 'shake' ? t('After the gym') : t(m.kind === 'breakfast' ? 'Breakfast' : m.kind === 'lunch' ? 'Lunch' : m.kind === 'dinner' ? 'Dinner' : 'Snack')}</div><div class="h3">{t(m.title)}</div></div>
                <span class="badge">{Math.round(m.items.reduce((a, i) => a + macrosOf(i.food, i.g).kcal, 0))} kcal · {Math.round(m.items.reduce((a, i) => a + macrosOf(i.food, i.g).p, 0))}g P</span>
              </div>
              {m.items.filter((i) => i.g > 0).map((it) => (
                <div class="food-row" key={it.food} onClick={() => (m.kind === 'shake' ? setShakeEdit(true) : setFood({ id: it.food, g: it.g }))}>
                  <div class="grow">
                    <div style={{ fontSize: '15px', fontWeight: 500 }}>{t(FOOD_BY_ID[it.food].name)}</div>
                    <div class="tiny">{portionLabel(it.food, it.g)}{it.swappedFrom ? ' · ' + t('instead of {f}', { f: t(FOOD_BY_ID[it.swappedFrom].name) }) : ''}{FOOD_BY_ID[it.food].lactose === 'low' && p.lactoseFree ? ' · ' + t('small amount of lactose') : ''}</div>
                  </div>
                  <span class="tiny num">{Math.round(macrosOf(it.food, it.g).kcal)} kcal</span>
                </div>
              ))}
              {m.kind === 'shake' && <button class="link mt8" onClick={() => setShakeEdit(true)}>{t('Edit shake amounts')}</button>}
            </div>
          ))}
          {notes.map((n) => <div class="tiny mt12">{t(n)}</div>)}
          <div class="tiny mt12">{t('Tap any food to swap it or remove it — portions are recalculated so your totals stay on target.')}</div>
        </>
      )}

      {tab === 'targets' && (
        <>
          <div class="card mt16">
            <div class="grid2">
              <div class="stat"><b>{tg.kcal}</b><span>{t('kcal / day')}</span></div>
              <div class="stat"><b>{tg.p}+ g</b><span>{t('Protein')}</span></div>
              <div class="stat"><b>{tg.c} g</b><span>{t('Carbs')}</span></div>
              <div class="stat"><b>{tg.f} g</b><span>{t('Fat')}</span></div>
              <div class="stat"><b>{tg.fiber} g</b><span>{t('Fibre')}</span></div>
              <div class="stat"><b>{tg.waterL} L</b><span>{t('Water')}</span></div>
            </div>
          </div>
          <div class="section-title">{t('How it’s calculated')}</div>
          <div class="card"><ul class="clean">{tg.lines.map((l) => <li>{l}</li>)}</ul><div class="tiny mt8">{t('Target pace: {r}', { r: t(GOAL_INFO[p.goal].rate) })}</div></div>
          <div class="section-title">{t('The evidence')}</div>
          <div class="card"><ul class="clean"><li>{t(RULE_BY_ID.bmr.text)}</li><li>{t(RULE_BY_ID.protein.text)}</li><li>{t(p.goal === 'fatLoss' ? RULE_BY_ID.lossRate.text : RULE_BY_ID.gainRate.text)}</li><li>{t(RULE_BY_ID.fat.text)}</li>{p.shake.enabled && <li>{t(RULE_BY_ID.creatine.text)}</li>}{p.lactoseFree && <li>{t(RULE_BY_ID.lactose.text)}</li>}</ul></div>
          <div class="section-title">{t('Foods you don’t eat')}</div>
          <div class="card">
            {p.excludedFoods.length ? <div class="row wrap">{p.excludedFoods.map((f) => <button class="chip" onClick={() => actions.updateProfile({ excludedFoods: p.excludedFoods.filter((x) => x !== f) })}>{t(FOOD_BY_ID[f]?.name ?? f)} ✕</button>)}</div> : <div class="tiny">{t('None. Tap a food in your meal plan to remove it.')}</div>}
            <div class="row between mt12"><span class="sub">{t('Lactose-free plan')}</span><Seg value={p.lactoseFree ? 'y' : 'n'} options={[{ v: 'y', label: t('On') }, { v: 'n', label: t('Off') }]} onChange={(v) => actions.updateProfile({ lactoseFree: v === 'y' })} /></div>
            <div class="row between mt12"><span class="sub">{t('Meals per day')}</span><Stepper value={p.mealsPerDay} step={1} min={3} onChange={(v) => actions.updateProfile({ mealsPerDay: Math.min(5, v) })} /></div>
          </div>
        </>
      )}

      {tab === 'grocery' && (
        <>
          <div class="sub mt16">{t('Everything for this week’s plan.')}</div>
          {[...new Set(grocery.map((g) => g.aisle))].map((aisle) => (
            <div key={aisle}>
              <div class="section-title">{t(aisle)}</div>
              <div class="card">
                {grocery.filter((g) => g.aisle === aisle).map((g) => (
                  <div class="food-row" key={g.food} onClick={() => setGot({ ...got, [g.food]: !got[g.food] })} style={{ opacity: got[g.food] ? 0.4 : 1 }}>
                    <span class={`check ${got[g.food] ? 'on' : ''}`} style={{ width: '26px', height: '26px' }}>{got[g.food] && <Icon.check />}</span>
                    <div class="grow" style={{ textDecoration: got[g.food] ? 'line-through' : 'none' }}>{t(FOOD_BY_ID[g.food].name)}</div>
                    <span class="tiny">{g.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {food && <FoodSheet id={food.id} g={food.g} onClose={() => setFood(null)} />}
      {shakeEdit && <ShakeSheet onClose={() => setShakeEdit(false)} />}
    </div>
  );
}

function MacroBars({ totals, tg }: { totals: { kcal: number; p: number; c: number; f: number }; tg: { kcal: number; p: number; c: number; f: number } }) {
  const rows: [string, number, number, string][] = [[t('Protein'), totals.p, tg.p, ''], [t('Carbs'), totals.c, tg.c, 'blue'], [t('Fat'), totals.f, tg.f, 'warn']];
  return (
    <div class="col mt12" style={{ gap: '8px' }}>
      {rows.map(([n, v, m, c], i) => (
        <div key={n}><div class="row between"><span class="tiny">{n}</span><span class="tiny">{i === 0 ? <>{v >= m ? '✓ ' : ''}<span class="num">{v} g</span> · {t('at least {m} g', { m })}</> : <span class="num">{v} / {m} g</span>}</span></div><div class={`bar mt8 ${c}`}><i style={{ transform: `scaleX(${Math.min(1, v / m)})` }} /></div></div>
      ))}
    </div>
  );
}

function FoodSheet({ id, g, onClose }: { id: string; g: number; onClose: () => void }) {
  const st = useStore();
  const p = st.profile!;
  const f = FOOD_BY_ID[id];
  const alts = alternatives(id, g, p);
  const m = macrosOf(id, g);
  return (
    <Sheet onClose={onClose}>
      <div class="h3">{t(f.name)}</div>
      <div class="macro-pills mt8"><span>{portionLabel(id, g)}</span><span>{Math.round(m.kcal)} kcal</span><span>P {Math.round(m.p)}g</span><span>C {Math.round(m.c)}g</span><span>F {Math.round(m.f)}g</span></div>
      <div class="section-title">{t('Swap for')}</div>
      <div class="card">
        {alts.map((a) => (
          <div class="food-row" key={a.id}>
            <div class="grow"><div style={{ fontWeight: 500 }}>{t(FOOD_BY_ID[a.id].name)}</div><div class="tiny">{portionLabel(a.id, a.grams)} · <span class="num">{a.kcalDiff >= 0 ? '+' : ''}{a.kcalDiff} kcal</span></div></div>
            <button class="btn small" onClick={() => { actions.updateProfile({ foodSwaps: { ...p.foodSwaps, [id]: a.id } }); toast(t('Swapped — plan recalculated')); onClose(); }}>{t('Use')}</button>
          </div>
        ))}
        {!alts.length && <div class="tiny">{t('No alternatives available.')}</div>}
      </div>
      <button class="btn block danger mt16" onClick={() => { actions.updateProfile({ excludedFoods: [...new Set([...p.excludedFoods, id])] }); toast(t('Removed — replaced with the closest match')); onClose(); }}>{t('I don’t eat this — remove it')}</button>
      {p.foodSwaps[id] && <button class="btn block ghost mt8" onClick={() => { const fs = { ...p.foodSwaps }; delete fs[id]; actions.updateProfile({ foodSwaps: fs }); onClose(); }}>{t('Reset swap')}</button>}
    </Sheet>
  );
}

function ShakeSheet({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const p = st.profile!;
  const [items, setItems] = useState(p.shake.items.map((x) => ({ ...x })));
  const tot = items.reduce((a, i) => { const m = macrosOf(i.foodId, i.grams); return { kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }; }, { kcal: 0, p: 0, c: 0, f: 0 });
  const addable = FOODS.filter((f) => !items.some((i) => i.foodId === f.id) && (f.role === 'fruit' || f.role === 'dairy' || f.role === 'sweet' || f.id === 'pb' || f.id === 'oats' || f.id === 'almonds' || f.id === 'nitrotech') && foodAllowed(f, p));
  return (
    <Sheet onClose={onClose}>
      <div class="h3">{t('Your post-gym shake')}</div>
      <div class="macro-pills mt8"><span>{Math.round(tot.kcal)} kcal</span><span>P {Math.round(tot.p)}g</span><span>C {Math.round(tot.c)}g</span><span>F {Math.round(tot.f)}g</span></div>
      <div class="card mt12">
        {items.map((it, k) => {
          const f = FOOD_BY_ID[it.foodId];
          const step = f.piece ? f.piece.g / (f.piece.g > 40 ? 2 : 1) : 10;
          return (
            <div class="food-row" key={it.foodId}>
              <div class="grow"><div style={{ fontWeight: 500, fontSize: '15px' }}>{t(f.name)}</div><div class="tiny">{portionLabel(it.foodId, it.grams)}</div></div>
              <Stepper value={it.grams} step={step} min={0} onChange={(v) => setItems(items.map((x, j) => (j === k ? { ...x, grams: v } : x)))} fmt={(v) => `${Math.round(v)}g`} />
            </div>
          );
        })}
      </div>
      {addable.length > 0 && <div class="row wrap mt12">{addable.slice(0, 6).map((f) => <button class="chip" onClick={() => setItems([...items, { foodId: f.id, grams: f.piece?.g ?? 100 }])}>+ {t(f.name)}</button>)}</div>}
      <div class="tiny mt12">{t('NitroTech: 46 g scoop = 150 kcal, 30 g protein, 3 g carbs, 2.5 g fat, 3 g creatine (label). It contains some whey concentrate, so a little lactose.')}</div>
      <button class="btn primary block mt16" onClick={() => { actions.updateProfile({ shake: { ...p.shake, items: items.filter((i) => i.grams > 0) } }); onClose(); }}>{t('Save shake')}</button>
    </Sheet>
  );
}

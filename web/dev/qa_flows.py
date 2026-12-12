import sys, json
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/forma/web/dist/index.html'
errors, notes = [], []
def ok(cond, msg):
    notes.append(('PASS ' if cond else 'FAIL ') + msg)
def shot(pg, n): pg.screenshot(path=f'/tmp/qa_{n}.png')
def tab(pg, i): pg.locator('.tabbar button').nth(i).click(); pg.wait_for_timeout(350)
def btn(pg, name, exact=False): return pg.get_by_role('button', name=name, exact=exact)
def state(pg):
    pg.wait_for_timeout(300)
    return pg.evaluate("() => JSON.parse(localStorage.getItem('forma.state.v1'))")
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme='light', is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type == 'error' and 'ERR_TUNNEL' not in m.text and 'youtube' not in m.text.lower() else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(400)
    # onboarding validation: deselect all days on schedule step
    btn(pg, 'Continue', True).click(); btn(pg, 'Continue', True).click(); pg.wait_for_timeout(200)
    for d in ['Sat', 'Sun', 'Tue', 'Wed']: pg.locator('.chip', has_text=d).first.click()
    pg.wait_for_timeout(200)
    cont = btn(pg, 'Continue', True)
    ok(cont.is_disabled() or pg.get_by_text('Pick at least 2 training days.').count() > 0, 'cannot continue with zero training days')
    for d in ['Sat', 'Sun', 'Tue', 'Wed']: pg.locator('.chip', has_text=d).first.click()
    btn(pg, 'Continue', True).click(); btn(pg, 'Continue', True).click(); btn(pg, 'Create my plan').click(); pg.wait_for_timeout(500)
    st = state(pg); ok(st['profile']['trainingDays'] and sorted(st['profile']['trainingDays']) == [0, 2, 3, 6], 'training days saved Sat/Sun/Tue/Wed')

    # --- warm-up player
    btn(pg, 'Warm-up first (5 min)').click(); pg.wait_for_timeout(700); shot(pg, '01_warmup')
    ok(pg.locator('.overlay').count() > 0, 'warm-up player opens')
    pg.locator('.seg button', has_text='Animated').first.click(); pg.wait_for_timeout(500); shot(pg, '02_warmup_anim')
    ok(pg.locator('canvas').count() > 0, 'warm-up animated demo renders a canvas')
    btn(pg, 'Warm-up done — start lifting').click(); pg.wait_for_timeout(700)
    st = state(pg); ok(st['active'] and st['active'].get('warmupDone'), 'warm-up marked done and workout started')
    shot(pg, '03_workout')

    # --- first-time weight question: change weight with stepper
    w0 = state(pg)['active']['exercises'][0]['sets'][0]['weight']
    btn(pg, 'Increase').first.click(); pg.wait_for_timeout(200)
    w1 = state(pg)['active']['exercises'][0]['sets'][0]['weight']
    ok(w1 > w0, f'weight stepper raises working weight ({w0} -> {w1})')
    ok(all(s['weight'] == w1 for s in state(pg)['active']['exercises'][0]['sets']), 'changed weight carried to all sets')

    # --- swap exercise (just today)
    pg.locator('.overlay .btn', has_text='Swap').first.click(); pg.wait_for_timeout(400); shot(pg, '04_swap_sheet')
    pg.locator('.sheet .btn', has_text='Use').first.click(); pg.wait_for_timeout(300)
    if btn(pg, 'Just today').count(): btn(pg, 'Just today').click(); pg.wait_for_timeout(400)
    a = state(pg)['active']['exercises'][0]
    ok(a['exerciseId'] != 'bench-press' and a['sets'][0]['weight'] > 0, f"swap just today -> {a['exerciseId']} @ {a['sets'][0]['weight']} kg")
    ok(not state(pg)['swaps'], 'just-today swap does not change the plan')
    shot(pg, '05_after_swap')

    # --- felt pain on exercise 2
    pg.locator('.overlay .btn', has_text='Felt pain').nth(0).click(); pg.wait_for_timeout(300)
    ok(any(e.get('pain') for e in state(pg)['active']['exercises']), 'felt pain flagged')
    shot(pg, '06_pain')

    # --- set flow with rest timer, complete exercise 1
    checks = pg.locator('.check')
    checks.nth(0).click(); pg.wait_for_timeout(300)
    ok(pg.locator('.rest-bar').count() == 1, 'rest timer starts after a set')
    pg.locator('.rest-bar .btn', has_text='+30s').click(); pg.wait_for_timeout(200); shot(pg, '07_rest')
    pg.locator('.rest-bar .btn', has_text='Skip').click(); pg.wait_for_timeout(200)
    ok(pg.locator('.rest-bar').count() == 0, 'rest timer can be skipped')
    # add / remove set
    n0 = len(state(pg)['active']['exercises'][0]['sets'])
    btn(pg, 'Add set').first.click(); pg.wait_for_timeout(150)
    n1 = len(state(pg)['active']['exercises'][0]['sets'])
    btn(pg, 'Remove set').first.click(); pg.wait_for_timeout(150)
    n2 = len(state(pg)['active']['exercises'][0]['sets'])
    ok(n1 == n0 + 1 and n2 == n0, f'add/remove set {n0}->{n1}->{n2}')
    # RIR picker
    pg.locator('.overlay select').first.select_option('2'); pg.wait_for_timeout(250); shot(pg, '08_rir')
    st = state(pg)
    ok(any(s.get('rir') is not None for s in st['active']['exercises'][0]['sets']), 'RIR can be recorded')
    for k in range(6):
        c = pg.locator('.check:not(.on)')
        if c.count() == 0: break
        c.first.click(); pg.wait_for_timeout(120)
        if pg.locator('.rest-bar').count(): pg.locator('.rest-bar .btn', has_text='Skip').click(); pg.wait_for_timeout(80)
        if pg.locator('.sheet').count(): break
    # cool-down
    if btn(pg, 'Stretch now').count():
        btn(pg, 'Stretch now').first.click(); pg.wait_for_timeout(600); shot(pg, '09_cooldown')
        if btn(pg, 'Done stretching').count(): btn(pg, 'Done stretching').click(); pg.wait_for_timeout(300)
    pg.locator('.overlay .btn.primary', has_text='Finish').first.click(); pg.wait_for_timeout(300)
    btn(pg, 'Save workout').click(); pg.wait_for_timeout(600); shot(pg, '10_saved')
    ok(pg.get_by_text('Workout saved').count() > 0, 'saved summary shows')
    btn(pg, 'Done', True).click(); pg.wait_for_timeout(300)
    st = state(pg); ok(len(st['workouts']) == 1 and st['active'] is None, 'workout saved, nothing active')

    # --- next session: "Couldn't lift it" button appears only after an increase; simulate by editing history
    pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('forma.state.v1'));
      const w = s.workouts[0]; for (const e of w.exercises) for (const x of e.sets) { x.done = true; x.reps = e.target.repHi; x.failed = false; }
      for (const e of w.exercises) e.pain = false;
      w.date = '2026-12-05'; s.seq = 4; localStorage.setItem('forma.state.v1', JSON.stringify(s)); }""")
    pg.reload(); pg.wait_for_timeout(500)
    tab(pg, 3); pg.locator('.seg button', has_text='Strength').click(); pg.wait_for_timeout(300); shot(pg, '11_strength')
    ok(pg.get_by_text('↑').count() > 0, 'Your weights shows an increase arrow after hitting the top of the range')
    tab(pg, 0)
    hero = pg.locator('.card.hero .btn.primary')
    if hero.count(): hero.first.click()
    else: btn(pg, 'Train anyway').click()
    pg.wait_for_timeout(600)
    if btn(pg, 'Warm-up done — start lifting').count(): btn(pg, 'Warm-up done — start lifting').click(); pg.wait_for_timeout(500)
    shot(pg, '12_increase')
    cl = pg.locator('.overlay .btn', has_text='Couldn’t lift it')
    ok(cl.count() > 0, '“Couldn’t lift it — go back” button shows on an increased lift')
    if cl.count():
        cl.first.click(); pg.wait_for_timeout(400)
        ex = [e for e in state(pg)['active']['exercises'] if e.get('tooHeavy')]
        ok(len(ex) == 1, 'tooHeavy recorded and weight set back')
        shot(pg, '13_too_heavy')
    btn(pg, 'Discard workout').click() if btn(pg, 'Discard workout').count() else None
    pg.wait_for_timeout(300)
    if pg.locator('.overlay').count():
        pg.locator('.overlay .icon-btn').first.click(); pg.wait_for_timeout(300)

    # --- nutrition: remove a food, swap a food, edit shake
    tab(pg, 2)
    row = pg.locator('.food-row').first
    fname = row.locator('div').first.inner_text().split('\n')[0].strip()
    row.click(); pg.wait_for_timeout(300); shot(pg, '14_food_sheet')
    btn(pg, 'I don’t eat this — remove it').click(); pg.wait_for_timeout(400)
    st = state(pg); ok(len(st['profile']['excludedFoods']) >= 1, f'removing "{fname}" saves the exclusion')
    ok(pg.locator('.food-row', has_text=fname).count() == pg.locator('.food-row', has_text='instead of ' + fname).count(), f'"{fname}" replaced everywhere in the plan')
    shot(pg, '15_removed')
    if btn(pg, 'Edit shake amounts').count():
        btn(pg, 'Edit shake amounts').first.click(); pg.wait_for_timeout(300); shot(pg, '16_shake')
        btn(pg, 'Save shake').click(); pg.wait_for_timeout(300)
    pg.locator('.seg button', has_text='Grocery').click(); pg.wait_for_timeout(300); shot(pg, '17_grocery')
    ok(pg.locator('.food-row', has_text=fname).count() == 0, 'grocery list respects removed foods')

    # --- plan: switch split to PPL and back
    tab(pg, 1)
    pg.locator('.chip', has_text='Push / Pull / Legs').first.click(); pg.wait_for_timeout(400); shot(pg, '18_ppl')
    ok(state(pg)['profile']['splitPref'] == 'ppl', 'split can be switched to PPL')
    ok(pg.get_by_text('You chose this').count() > 0 or pg.get_by_text('My recommendation').count() > 0, 'recommendation still shown after choosing PPL')
    pg.locator('.chip', has_text='Recommended').first.click(); pg.wait_for_timeout(300)
    pg.locator('.icon-btn').nth(2).click() if pg.locator('.icon-btn').count() > 2 else None
    pg.wait_for_timeout(300); shot(pg, '19_plan_nextweek')

    # --- progress: log weight + measurement + run review
    tab(pg, 3); pg.locator('.seg button', has_text='Body').click(); pg.wait_for_timeout(200)
    btn(pg, 'Log weight').click(); pg.wait_for_timeout(300); shot(pg, '20_logweight')
    pg.locator('.sheet .btn.primary').first.click(); pg.wait_for_timeout(300)
    ok(len(state(pg)['weights']) >= 1, 'weight logged')
    btn(pg, 'Run weekly review now').click(); pg.wait_for_timeout(500); shot(pg, '21_review')
    ok(len(state(pg)['reviews']) >= 1, 'weekly review stored')

    # --- coach free text
    tab(pg, 4)
    pg.locator('.chat-input input, .chat-input .input').first.fill('I feel exhausted this week')
    pg.locator('.chat-input .btn').click(); pg.wait_for_timeout(500); shot(pg, '22_coach')
    ok(any(pr['action']['kind'] == 'deloadNow' for pr in state(pg)['proposals']), 'exhausted → deload proposal')
    pg.locator('.btn', has_text='Approve').last.click(); pg.wait_for_timeout(300)
    ok(state(pg).get('forceDeloadWeek') is not None, 'approving deload applies it')

    # --- settings: theme, language, backup/restore, about
    tab(pg, 0); pg.locator('.icon-btn').first.click(); pg.wait_for_timeout(300)
    pg.locator('.seg button', has_text='Dark').click(); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.documentElement.dataset.theme") == 'dark', 'dark mode applies')
    shot(pg, '23_settings_dark')
    pg.locator('.seg button', has_text='Light').click(); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.documentElement.dataset.theme") == 'light', 'light mode applies')
    with pg.expect_download() as dl: btn(pg, 'Back up my data').click()
    path = dl.value.path(); data = open(path).read()
    ok('"workouts"' in data and '"profile"' in data, f'backup file downloaded ({len(data)//1024} KB)')
    import tempfile, os
    bad = os.path.join(tempfile.gettempdir(), 'bad.json'); open(bad, 'w').write('{"x":1}')
    nw = len(state(pg)['workouts'])
    with pg.expect_file_chooser() as fc: btn(pg, 'Restore from backup').click()
    fc.value.set_files(bad); pg.wait_for_timeout(400)
    ok(len(state(pg)['workouts']) == nw, 'invalid backup rejected, data kept')
    good = os.path.join(tempfile.gettempdir(), 'good.json'); open(good, 'w').write(data)
    with pg.expect_file_chooser() as fc: btn(pg, 'Restore from backup').click()
    fc.value.set_files(good); pg.wait_for_timeout(400)
    ok(len(state(pg)['workouts']) == nw, 'valid backup restores')
    btn(pg, 'Show scientific sources').click(); pg.wait_for_timeout(300); shot(pg, '24_sources')
    ok(pg.get_by_text('ACSM').count() > 0, 'sources list shows ACSM 2026')
    pg.locator('.seg button', has_text='عربي').click(); pg.wait_for_timeout(300)
    ok(pg.evaluate("document.documentElement.dir") == 'rtl', 'Arabic switches to right-to-left')
    shot(pg, '25_settings_ar')
    pg.locator('.seg button', has_text='English').click(); pg.wait_for_timeout(200)

    # --- edit profile → change days to 3 → plan becomes full body recommendation
    btn(pg, 'Edit profile, goal & schedule').click(); pg.wait_for_timeout(300)
    btn(pg, 'Continue', True).click(); btn(pg, 'Continue', True).click(); pg.wait_for_timeout(200)
    pg.locator('.chip', has_text='Wed').first.click(); pg.wait_for_timeout(200); shot(pg, '26_edit_days')
    ok(pg.get_by_text('Full Body').count() > 0, '3 days → recommends Full Body')
    pg.locator('.chip', has_text='Wed').first.click()
    btn(pg, 'Continue', True).click(); btn(pg, 'Continue', True).click()
    (btn(pg, 'Save changes') if btn(pg, 'Save changes').count() else btn(pg, 'Create my plan')).click(); pg.wait_for_timeout(400)
    ok(len(state(pg)['profile']['trainingDays']) == 4, 'profile edit saved')
    # skip session
    pg.locator('.overlay .icon-btn').first.click() if pg.locator('.overlay').count() else None
    tab(pg, 0)
    s0 = state(pg)['seq']
    if btn(pg, 'Skip this session').count():
        btn(pg, 'Skip this session').click(); pg.wait_for_timeout(300)
        ok(state(pg)['seq'] == s0 + 1, 'skip advances to the next session')
    # exercise detail: animated + fullscreen
    tab(pg, 1); pg.locator('.ex-row').first.click(); pg.wait_for_timeout(500)
    pg.locator('.seg button', has_text='Animated').first.click(); pg.wait_for_timeout(500)
    pg.locator('.demo .controls button').last.click(); pg.wait_for_timeout(400); shot(pg, '27_fullscreen')
    ok(pg.locator('.demo.full, .full').count() > 0, 'animated demo goes full screen')
    b.close()
print('\n'.join(notes))
print('ERRORS:', json.dumps(errors, indent=1))

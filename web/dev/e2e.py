import sys, json
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/forma/web/dist/index.html'
scheme = sys.argv[1] if len(sys.argv) > 1 else 'dark'
lang = sys.argv[2] if len(sys.argv) > 2 else 'en'
out = '/tmp/e2e_' + scheme + '_' + lang
errors = []
latin = set()
SCAN = '''() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const t = n.textContent.trim(); if (!t || !/[A-Za-z]{2,}/.test(t)) continue;
    const el = n.parentElement; if (!el || el.closest('.en, script, style, canvas, .tiny.ltr') ) continue;
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue; out.push(t.slice(0, 90)); } return out; }'''
def shot(pg, name):
    pg.screenshot(path=f'{out}_{name}.png')
    if lang == 'ar':
        for t in pg.evaluate(SCAN): latin.add(t)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=scheme, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(f'{m.type}: {m.text}') if m.type in ('error',) else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(500)
    if lang == 'ar':
        pg.get_by_role('button', name='عربي').click(); pg.wait_for_timeout(300)
    shot(pg, '01_onboard')
    for i in range(4):
        pg.get_by_role('button', name=('كمّل' if lang == 'ar' else 'Continue'), exact=True).click(); pg.wait_for_timeout(250)
        shot(pg, f'02_onboard{i+2}')
    pg.get_by_role('button', name=('اعمل خطتي' if lang == 'ar' else 'Create my plan')).click(); pg.wait_for_timeout(600)
    shot(pg, '03_today')
    pg.mouse.wheel(0, 900); pg.wait_for_timeout(200); shot(pg, '04_today_scroll')
    tabs = pg.locator('.tabbar button')
    tabs.nth(1).click(); pg.wait_for_timeout(500); shot(pg, '05_plan')
    pg.mouse.wheel(0, 1200); pg.wait_for_timeout(200); shot(pg, '06_plan_scroll')
    # open an exercise from the plan
    pg.locator('.ex-row').first.click(); pg.wait_for_timeout(1500); shot(pg, '07_exercise')
    pg.locator('.overlay .screen').evaluate('e => e.scrollBy(0, 700)'); pg.wait_for_timeout(200); shot(pg, '08_exercise_scroll')
    pg.locator('.overlay .icon-btn').first.click(); pg.wait_for_timeout(300)
    tabs.nth(2).click(); pg.wait_for_timeout(600); shot(pg, '09_nutrition')
    pg.locator('.seg button').nth(1).click(); pg.wait_for_timeout(300); shot(pg, '10_targets')
    pg.locator('.seg button').nth(2).click(); pg.wait_for_timeout(300); shot(pg, '11_grocery')
    tabs.nth(3).click(); pg.wait_for_timeout(500); shot(pg, '12_progress')
    tabs.nth(4).click(); pg.wait_for_timeout(400); shot(pg, '13_coach')
    pg.locator('.card.tap').nth(3).click(); pg.wait_for_timeout(800); shot(pg, '14_coach_answer')
    # workout
    tabs.nth(0).click(); pg.wait_for_timeout(400)
    btn = pg.locator('.card.hero .btn.primary')
    btn.first.click(); pg.wait_for_timeout(800); shot(pg, '15_workout')
    # log first exercise sets
    checks = pg.locator('.check')
    n = checks.count()
    checks.nth(0).click(); pg.wait_for_timeout(400); shot(pg, '16_rest')
    pg.locator('.rest-bar .btn').nth(1).click()
    # fail set 2
    pg.locator('.overlay .link').nth(1).click(); pg.wait_for_timeout(300); shot(pg, '17_fail_sheet')
    pg.locator('.sheet .grid4 .btn').nth(3).click(); pg.wait_for_timeout(400); shot(pg, '18_after_fail')
    if pg.locator('.sheet').count():
        pg.locator('.sheet .btn.primary').click(); pg.wait_for_timeout(300)
    if pg.locator('.rest-bar').count(): pg.locator('.rest-bar .btn').nth(1).click()
    checks = pg.locator('.check')
    for k in range(checks.count()):
        c = checks.nth(k)
        if 'on' not in (c.get_attribute('class') or ''):
            c.click(); pg.wait_for_timeout(120)
            if pg.locator('.rest-bar').count(): pg.locator('.rest-bar .btn').nth(1).click()
            break
    pg.locator('.overlay .btn.primary').first.click(); pg.wait_for_timeout(300); shot(pg, '19_finish')
    pg.locator('.sheet .btn').nth(2).click(); pg.wait_for_timeout(100)
    pg.get_by_role('button', name=('احفظ التمرين' if lang == 'ar' else 'Save workout')).click(); pg.wait_for_timeout(700); shot(pg, '20_saved')
    pg.get_by_role('button', name=('تمام' if lang == 'ar' else 'Done'), exact=True).click(); pg.wait_for_timeout(400); shot(pg, '21_today_after')
    pg.locator('.icon-btn').first.click(); pg.wait_for_timeout(400); shot(pg, '22_settings')
    st = pg.evaluate("() => JSON.parse(localStorage.getItem('forma.state.v1'))")
    print('workouts', len(st['workouts']), 'seq', st['seq'], 'sets', [ (e['exerciseId'], [(s['weight'], s['reps'], s.get('failed')) for s in e['sets'] if s['done']]) for e in st['workouts'][0]['exercises'][:2]])
    b.close()
print('LATIN:', json.dumps(sorted(latin), ensure_ascii=False, indent=0))
print('ERRORS:', json.dumps(errors[:20], indent=1))

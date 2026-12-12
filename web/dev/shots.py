# Real screenshots of the demo build for the website (sample month loaded).
import io
from PIL import Image
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/forma/web/dist/demo.html'
OUT = '/home/claude/forma/docs/media/'
def save(pg, name):
    png = pg.screenshot(); Image.open(io.BytesIO(png)).convert('RGB').save(OUT + name + '.webp', 'WEBP', quality=84, method=6)
def tab(pg, i): pg.locator('.tabbar button').nth(i).click(); pg.wait_for_timeout(500)
with sync_playwright() as p:
    b = p.chromium.launch()
    for theme in ['light', 'dark']:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=theme)
        pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(400)
        if theme == 'light': save(pg, 'onboard-light')
        pg.evaluate(f"async () => {{ await window.formaDemo.loadSample(); window.formaDemo.setTheme('{theme}'); }}"); pg.wait_for_timeout(700)
        save(pg, f'today-{theme}')
        tab(pg, 1); save(pg, f'plan-{theme}')
        tab(pg, 2); save(pg, f'nutrition-{theme}')
        tab(pg, 3); pg.locator('.seg button', has_text='Strength').click(); pg.wait_for_timeout(500); save(pg, f'strength-{theme}')
        pg.locator('.seg button', has_text='Body').click(); pg.wait_for_timeout(500); save(pg, f'body-{theme}')
        tab(pg, 4); pg.locator('.chip, .btn', has_text='weight hasn’t moved').first.click() if pg.locator('.chip, .btn', has_text='weight hasn’t moved').count() else None
        pg.locator('.chat-input .input').first.fill('This exercise hurts my shoulder. Give me an alternative.'); pg.locator('.chat-input .btn').click(); pg.wait_for_timeout(600); save(pg, f'coach-{theme}')
        tab(pg, 0); pg.get_by_role('button', name='Start workout').click() if pg.get_by_role('button', name='Start workout').count() else pg.get_by_role('button', name='Train anyway').click()
        pg.wait_for_timeout(700)
        pg.locator('.overlay .seg button', has_text='Animated').first.click(); pg.wait_for_timeout(900); save(pg, f'workout-{theme}')
        pg.locator('.overlay .btn', has_text='How to').first.click(); pg.wait_for_timeout(500)
        pg.locator('.overlay').last.locator('.seg button', has_text='Animated').first.click(); pg.wait_for_timeout(1300); save(pg, f'exercise-{theme}')
        ctx.close()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme='light')
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(300)
    pg.evaluate("async () => { await window.formaDemo.loadSample(); window.formaDemo.setLang('ar'); window.formaDemo.setTheme('light'); }"); pg.wait_for_timeout(700)
    save(pg, 'today-ar'); tab(pg, 2); save(pg, 'nutrition-ar')
    tab(pg, 0); pg.locator('.ex-row').first.click(); pg.wait_for_timeout(500)
    pg.locator('.seg button').nth(1).click(); pg.wait_for_timeout(1200); save(pg, 'exercise-ar')
    b.close()
print('ok')

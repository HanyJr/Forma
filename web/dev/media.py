# Website media from the native app's CI screenshots (git branch "screens") + brand + film.
# usage: python3 web/dev/media.py <shots-dir> <film-dir>
import sys, os, shutil, subprocess
from PIL import Image
shots, film = sys.argv[1], sys.argv[2]
out = 'docs/media/n'; os.makedirs(out, exist_ok=True)
names = {'01-today': 'today', '04-plan': 'plan', '16-bodymap': 'bodymap', '02-workout': 'workout', '15-rest': 'rest', '03-finish': 'finish',
         '14-exercise': 'exercise', '05-food': 'food', '17-targets': 'targets', '06-progress': 'progress', '18-strength': 'strength',
         '08-coach': 'coach', '10-today-ar': 'today-ar', '13-onboarding': 'onboarding'}
for k, v in names.items():
    im = Image.open(f'{shots}/{k}.jpg').convert('RGB'); im.thumbnail((720, 1600))
    im.save(f'{out}/{v}.webp', quality=86, method=6)
icon = Image.open('ios/Forma/Assets.xcassets/AppIcon.appiconset/icon-1024.png').convert('RGB')
icon.resize((180, 180), Image.LANCZOS).save(f'{out}/icon-180.png')
for f in ['forma-film.mp4', 'forma-film-vertical.mp4', 'film-poster.jpg', 'og.jpg']:
    if os.path.exists(f'{film}/{f}'): shutil.copy(f'{film}/{f}', f'{out}/{f}')
print('media ok')

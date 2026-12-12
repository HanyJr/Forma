# Forma — your free personal trainer

<img src="docs/icon.svg" width="72" align="right" alt="Forma icon">

**Watch the 1-minute film on the website.** Pulse design: dark-first, energy orange, with a matching light mode.

An iPhone app that builds your training plan in the right order, shows every exercise (real video or animation), remembers every weight and tells you when to go up — with meals that fit you. English or Egyptian Arabic. Free, no account, no AI service, data stays on your phone.

**Live demo and install guide:** https://hanyjr.github.io/Forma/

## Download
Grab the newest `Forma-x.y.z.ipa` from [Releases](https://github.com/HanyJr/forma/releases) and sideload it with Sideloadly or AltStore (steps on the website).

## What's inside
| Folder | What it is |
|---|---|
| `web/` | The app itself (Preact + TypeScript), built into one self-contained HTML file |
| `web/src/engine/` | Plan, progression, nutrition, weekly review and coach rules |
| `web/src/data/` | 58 exercises, foods, warm-ups and the evidence base (with sources) |
| `ios/` | Native iPhone shell (Swift, WKWebView): on-device saving, haptics, rest-timer notifications, backups |
| `docs/` | The website (GitHub Pages) with the live demo |
| `brand/` | Logo files |

## Build
```bash
cd web
npm ci
npx vitest run           # 61 tests
node build.mjs --prod    # dist/index.html → used by the iPhone app
node build.mjs --prod --demo && npx esbuild dev/site.ts --bundle --platform=node --outfile=/tmp/site.cjs && node /tmp/site.cjs   # rebuild docs/
```
Pushing to `main` builds the unsigned IPA on a macOS runner (`.github/workflows/build-ipa.yml`) and publishes it as a release named with the version.

Forma gives general fitness guidance, not medical advice.

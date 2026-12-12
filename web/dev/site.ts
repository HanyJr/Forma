// Builds the GitHub Pages site into ../docs: product page + the live demo build of the app.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { RULES, SOURCES } from '../src/data/knowledge';
const j = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');
let html = readFileSync('site/template.html', 'utf8');
html = html.replace('/*RULES*/[]', j(RULES.map((r) => ({ kind: r.kind, text: r.text }))));
html = html.replace('/*SOURCES*/[]', j(SOURCES.map((s) => ({ cite: s.cite, url: s.url }))));
mkdirSync('../docs/app', { recursive: true });
writeFileSync('../docs/index.html', html);
copyFileSync('dist/demo.html', '../docs/app/index.html');
copyFileSync('../brand/mark.svg', '../docs/icon.svg');
writeFileSync('../docs/.nojekyll', '');
console.log('docs/ built');

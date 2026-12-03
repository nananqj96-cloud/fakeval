import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

// Deployment-only assembly for Vercel. It mirrors the local browser preview: captured
// browser files from base/, overlaid with app/site/, plus the same UI scripts/styles
// and local scenario API data that app/main.js serves at /aim.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(root, 'base');
const site = path.join(root, 'app/site');
const app = path.join(root, 'app');
const out = path.join(root, 'vercel-static');
const workshopPath = 'prod-api/api/v1/public/val/aimlab/workshop';
const scenesPath = 'prod-api/api/v1/public/val/aimlab/scenes';

// Generated file is git-ignored in this repository; regenerate it on the Vercel worker.
execFileSync(process.execPath, [path.join(root, 'scripts/build-scenarios.mjs')], { cwd: root, stdio: 'inherit' });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

function copyTree(source, destination) {
  if (!fs.existsSync(source)) return;
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copyTree(from, to);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
  }
}

// The local preview resolves assets from base first, then app/site as overrides.
copyTree(base, out);
copyTree(site, out);
copyTree(path.join(app, 'studio'), path.join(out, 'studio'));

const hideCss = `
  .aim-ad-dock, .aim-ad-label, .aim-result-ad, .al-wk-ad-card, .map-ad-anchor,
  body > iframe.map-ad-unit, body > iframe.aim-ad-direct-banner,
  aside.aim-game-credit, details.contact-credit { display: none !important; }
`;
const cssFiles = [
  'ui.css', 'theme-esports.css', 'offline.css', 'match-runtime.css',
  'match-cheats.css', 'match-home.css', 'release-updates.css', 'valorant-import.css',
];
const css = [hideCss, ...cssFiles.map((name) => fs.readFileSync(path.join(app, name), 'utf8'))].join('\n');
const safeInline = (text, tag) => text.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
const langCodes = ['en', 'ko', 'ja', 'zh'];
const langHead = `<script>(() => { let c = "en"; try { c = localStorage.getItem("aim-ui-lang") || "en"; } catch {}
if (c !== "en" && ${JSON.stringify(langCodes)}.includes(c)) document.documentElement.lang = c === "zh" ? "zh-CN" : c;
if (c !== "en" && ${JSON.stringify(langCodes)}.includes(c)) document.write('<script src="/_aim_lang/' + c + '.js"><\\/script>');
else window.__aimLang = { ready: true, code: "en", t: s => s, protect() {} }; })();</script>`;

const uiScripts = [
  ['PAGE WATCH', 'page-watch.js'],
  ['LANGUAGE', 'language.js'],
  ['SNIPER SCOPES', 'sniper-scopes.js'],
  ['FAN AUDIO', 'fan-audio.js'],
  ['ADVANCED TRACERS', 'advanced-tracers.js'],
  ['LOCAL CUSTOMIZATION', 'local-customization.js'],
  ['HIT SOUND', 'hit-sound.js'],
  ['ANGLE AIDS', 'angle-aids.js'],
  ['PLAYER TOOLS', 'player-tools.js'],
  ['INTERFACE MODE', 'interface-mode.js'],
  ['EXIT BUTTON', 'exit-button.js'],
  ['FRAME METER', 'frame-meter.js'],
  ['VIDEO SETTINGS', 'video-settings.js'],
  ['MATCH RUNTIME', 'match-runtime.js'],
  ['MATCH CHEATS', 'match-cheats.js'],
  ['MATCH MODE', 'match-mode.js'],
  ['LOBBY BAR', 'lobby-bar.js'],
  ['COLLECTION', 'collection.js'],
  ['MATCH HOME', 'match-home.js'],
  ['TARGET WORKSHOP', 'target-workshop.js'],
  ['ENEMY RANK CARDS', 'enemy-rank-cards.js'],
  ['AGENT PICKER', 'agent-picker.js'],
  ['SCOPE ZOOM SETTING', 'scope-zoom-setting.js'],
  ['STUDIO LAUNCH', 'studio-launch.js'],
  ['COMMUNITY WORKSHOP', 'community-workshop.js'],
  ['SHOT GRAPH', 'shooting-error.js'],
  ['RELEASE UPDATES', 'release-updates-ui.js'],
  ['VALORANT IMPORT', null],
  ['BRAND NAME', 'brand-name.js'],
];
const scripts = uiScripts.map(([label, file]) => {
  const source = file
    ? fs.readFileSync(path.join(app, file), 'utf8')
    : ['valorant-import.js', 'valorant-import-ui.js'].map((name) => fs.readFileSync(path.join(app, name), 'utf8')).join('\n');
  return `try {\n${source}\n} catch (err) { console.error(${JSON.stringify(label)} + ":", err); }`;
}).join('\n');
const startup = fs.readFileSync(path.join(app, 'startup-screen.js'), 'utf8');
const head = `<style id="aim-browser-theme">${safeInline(css, 'style')}</style>`;
const body = `<script>${safeInline(startup, 'script')}</script><script>${safeInline(`try { sessionStorage.removeItem('aim-home-dismissed'); } catch {}\n${scripts}`, 'script')}</script>`;
let html = fs.readFileSync(path.join(base, 'aim/__self__'), 'utf8');
html = html.replace(/<head[^>]*>/i, (tag) => `${tag}${langHead}${head}`);
html = html.replace(/<\/body>/i, `${body}</body>`);
fs.mkdirSync(path.join(out, 'aim'), { recursive: true });
fs.writeFileSync(path.join(out, 'aim/index.html'), html);
fs.writeFileSync(path.join(out, 'index.html'), html);

// The browser preview serves captured local workshop data and app/training-set.json
// through the same endpoints, making the Ascent 5v5 scenario available offline.
const training = JSON.parse(fs.readFileSync(path.join(app, 'training-set.json'), 'utf8'));
const workshopFile = path.join(out, workshopPath);
const workshop = JSON.parse(fs.readFileSync(workshopFile, 'utf8'));
const knownCodes = new Set((workshop.data || []).map((item) => item.shareCode));
for (const item of training.items) {
  if (!knownCodes.has(item.shareCode)) {
    workshop.data.push(item);
    knownCodes.add(item.shareCode);
  }
}
fs.writeFileSync(workshopFile, JSON.stringify(workshop));
const sceneDirectory = path.join(out, scenesPath);
fs.mkdirSync(sceneDirectory, { recursive: true });
for (const [code, scene] of Object.entries(training.scenes)) {
  fs.writeFileSync(path.join(sceneDirectory, code), JSON.stringify({ code: '00000', data: scene, msg: '', local: true }));
}

// Match the browser preview's shot telemetry hook when the bundled game loop has its expected shape.
for (const file of [path.join(out, 'next/js/OkAdunfX.js'), path.join(out, '_assets/r20261021-1/next/js/OkAdunfX.js')]) {
  if (!fs.existsSync(file)) continue;
  const from = 'xe.kind==="shot"&&(Kt.push(xe.tick*ve)';
  const to = 'xe.kind==="shot"&&(window.__aimShot?.(xe),Kt.push(xe.tick*ve)';
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes(from)) fs.writeFileSync(file, source.replace(from, to));
}

// Mirror the local server's static offline account/ranking/polls behavior.
const apiData = {
  'api/local/account': { success: true, user: null, scoreSync: null },
  'api/local/ranking': { success: true, mapId: '', mode: 'desc', window: 'ALL', since: 0, ranking: [] },
  'prod-api/api/v1/public/val/aimlab/polls': { code: '00000', data: { running: [], ended: [] }, msg: '', local: true },
};
for (const [relative, value] of Object.entries(apiData)) {
  const file = path.join(out, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

// The web root opens the game home; /aim remains the canonical game route used by Play Match.
console.log(`Vercel static output assembled: ${Object.keys(training.scenes).length} local scenarios, maps/skins overlaid from app/site.`);

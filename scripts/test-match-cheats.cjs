const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source=fs.readFileSync(require('node:path').join(__dirname,'../app/match-cheats.js'),'utf8');
const visualList=source.match(/menu\.querySelector\('\.amc-toggles'\)\.innerHTML=(\[\['reticle'.*?\]\])\.map/s)?.[1];
assert(visualList,'Visuals tab has an explicit cosmetic feature list');
assert.deepEqual([...visualList.matchAll(/\['([^']+)'/g)].map(match=>match[1]),['reticle','dynamicReticle','hitmarker','damageNumbers','viewmodelGlow','viewmodelTint','colorGradeEnabled','vignetteEnabled','scanlines','lowHealthPulse','prismEdges','vhsGlitch','particleField','velocityStreaks','headingCompass','speedometer','hitFlash','killstreak','shotShockwave','hudFrame'],'Visuals tab exposes twenty non-ESP visual effects');
for(const forbidden of ['2D boxes','Head markers','Skeleton','Health bars','Tracer lines','Name labels','Distance tags','Off-screen arrows','Target pulse','FOV ring'])assert(!source.includes(forbidden),`rejected ESP feature is not exposed: ${forbidden}`);
const listeners = new Map();
const storage = new Map();
let nativeToggle;
class Element {
  constructor(tagName = 'div') { this.tagName = tagName.toUpperCase(); this.isConnected = false; this.children = []; this.dataset = {}; }
  setAttribute() {}
  addEventListener() {}
  querySelector() { return { onclick: null, textContent: '', matches: () => false }; }
  querySelectorAll() { return []; }
  contains(target) { return target === this || this.children.some(child => child.contains?.(target)); }
  remove() { this.isConnected = false; }
}
const body = {
  appendChild(element) { element.isConnected = true; element.parent = this; this.children.push(element); return element; },
  children: []
};
const document = {
  body, activeElement: null, pointerLockElement: null,
  createElement: tag => new Element(tag),
  exitPointerLock() { this.pointerLockElement = null; }
};
const window = {
  addEventListener(type, listener) { listeners.set(type, listener); },
  __aimDesktop: { matchCheats: { onToggle(callback) { nativeToggle = callback; return () => {}; } } }
};
const context = {
  window, document, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  performance, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  dispatchEvent() {}, structuredClone, console
};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../app/match-cheats.js'), 'utf8'), context, { filename: 'match-cheats.js' });
const api = window.__aimMatchCheats;
assert(api, 'cheat controller should be installed');
assert.equal(api.settings().autoShot,false,'silent auto shot is opt-in');
assert.equal(api.settings().thirdPerson,false,'third-person view is opt-in');
assert.equal(api.settings().spinbot,false,'spinbot is opt-in');
assert.equal(api.settings().wireframe,false,'model wireframe is opt-in');
function keydown(overrides = {}) {
  const event = { code: 'Insert', key: 'Insert', repeat: false, target: { tagName: 'CANVAS', closest: () => null }, prevented: false, stopped: false,
    preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...overrides };
  listeners.get('keydown')(event);
  return event;
}

// Renderer path opens/closes; gameplay keys remain untouched and opening releases pointer lock.
const movement = keydown({ code: 'KeyW', key: 'w' });
assert.equal(movement.prevented, false, 'normal gameplay keys are not intercepted');
assert.equal(body.children.length, 0);
document.pointerLockElement = {};
keydown();
assert.equal(body.children.length, 1, 'INSERT opens the menu');
assert.equal(document.pointerLockElement, null, 'opening the menu releases pointer lock for UI interaction');
assert.equal(body.children[0].isConnected, true);
assert.match(body.children[0].innerHTML,/GHOSTYY/,'control panel carries the requested Ghostyy branding');
assert.match(body.children[0].innerHTML,/20 COSMETIC FEATURES/,'Visuals tab advertises the full twenty-effect set');
assert.match(body.children[0].innerHTML,/data-tab="visuals"[\s\S]*data-tab="aim"[\s\S]*data-tab="player"/,'cheat panel is organized into feature tabs');
assert.match(body.children[0].innerHTML,/data-key="autoShot"/,'auto shot has an explicit setting');
assert.match(body.children[0].innerHTML,/data-key="thirdPerson"[\s\S]*data-key="spinbot"[\s\S]*data-key="wireframe"/,'player/model controls are exposed');
keydown({ repeat: true });
assert.equal(body.children[0].isConnected, true, 'key repeat does not close the menu');
keydown();
assert.equal(body.children[0].isConnected, false, 'INSERT closes the menu');

// Keep native key use in unrelated text fields; the Electron fallback independently opens it.
const input = { tagName: 'INPUT', closest() { return this; } };
keydown({ target: input });
assert.equal(body.children.length, 1, 'INSERT in unrelated input does not open the menu');
assert.equal(typeof nativeToggle, 'function', 'Electron fallback listener is registered');
setTimeout(() => {
  document.activeElement = null;
  nativeToggle();
  setTimeout(() => {
    assert.equal(body.children.length, 2, 'native Electron fallback opens the menu without a DOM key event');
    const openMenu = body.children[1];
    assert.equal(openMenu.isConnected, true);
    const menuInput = { tagName: 'INPUT', closest() { return this; } };
    keydown({ target: menuInput });
    assert.equal(openMenu.isConnected, true, 'INSERT while a menu control is focused does not close it');
    api.close();
    assert.equal(openMenu.isConnected, false);
    console.log('Match cheat INSERT tests passed.');
  }, 120);
}, 260);

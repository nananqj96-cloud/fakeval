const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

const worker=fs.readFileSync(path.join(__dirname,'../app/site/local/worker-game-entry.mjs'),'utf8');
assert.match(worker,/function publishCheatSnapshot\(force=false\)/,'cheat snapshot publisher is independent of the slower batch throttle');
assert.match(worker,/lastCheatSnapshot<8/,'camera snapshots are sampled at up to 120 Hz');
assert.match(worker,/publishCheatSnapshot\(force\);const now=performance\.now\(\);if\(!force&&now-lastBatch<16\)return/,'snapshot publication happens before general worker batch throttling');
assert.match(worker,/mapCheatActors\(sample\.actors,globalThis\.__aimCanSeeTarget,\{eye,forward\},globalThis\.__aimWorkerHeadPoint\)/,'worker snapshots use the simulation hitbox head-point function');
const bundlePaths=[process.env.AIM_CNR_BUNDLE,...['../app/site/next/js/CnrSARj_.js','../app/site/_assets/r20261021-1/next/js/CnrSARj_.js'].map(relative=>path.join(__dirname,relative))].filter(Boolean);
const bundlePath=bundlePaths.find(candidate=>fs.existsSync(candidate));
assert(bundlePath,'hydrated CnrSARj_ game bundle exists at a supported path');
const source=fs.readFileSync(bundlePath,'utf8');
let patched="import{b3 as __aimSilentHeadPoint}from'./BiMsX6Xn.js';\nimport{chooseSilentAimDirection as __aimChooseSilentDirection}from'/local/aim-selection.mjs';\n"+source;
const sight='aE=c=>({';
assert.equal(patched.split(sight).length,2,'sight-test anchor remains unique');
patched=patched.replace(sight,'aE=c=>(globalThis.__aimCanSeeTarget=tE,{');
const loop='for(let V=0;V<FA;V++){const z=fA?fA[V]:null,y=';
assert.equal(patched.split(loop).length,2,'shot-loop anchor remains unique');
patched=patched.replace(loop,'let __aimSilentDirection=null;try{const __aimSilentCfg=JSON.parse(localStorage.getItem("aim-match-cheats-v3")||"{}");if(__aimSilentCfg.silentAim===true&&n.bsActive!==1&&!__aimBA)__aimSilentDirection=__aimChooseSilentDirection(x,j,eA,n,actor=>__aimSilentHeadPoint(actor,bA.get(actor.templateId),actor.scale),tE)}catch{}for(let V=0;V<FA;V++){const z=fA?fA[V]:null,y=');
const shot='let BA=L8({origin:__aimBA&&V>0?__aimBP:x,direction:y,actors:';
assert.equal(patched.split(shot).length,2,'projectile direction anchor remains unique');
patched=patched.replace(shot,'let BA=L8({origin:__aimBA&&V>0?__aimBP:x,direction:__aimSilentDirection??y,actors:');
const file=path.join(os.tmpdir(),`openvaim-worker-cheat-${process.pid}.mjs`);
try{fs.writeFileSync(file,patched);execFileSync(process.execPath,['--check',file],{stdio:'pipe'});}finally{try{fs.unlinkSync(file)}catch{}}
const launcher=fs.readFileSync(path.join(__dirname,'../app/worker-test-main.cjs'),'utf8');
assert.match(launcher,/local player model render hook/,'renderer cheat hook is wired into the hydrated game bundle');
const visualPaths=[process.env.AIM_OKADUN_BUNDLE,...['../app/site/next/js/OkAdunfX.js','../app/site/_assets/r20261021-1/next/js/OkAdunfX.js'].map(relative=>path.join(__dirname,relative))].filter(Boolean);
const visualBundle=visualPaths.find(candidate=>fs.existsSync(candidate));
if(visualBundle){
  const visual=fs.readFileSync(visualBundle,'utf8');
  const frame='__aimRenderProbe.mark();r.render();__aimRenderProbe.mark();h.render(r.renderer);__aimRenderProbe.mark();r.present();__aimRenderProbe.mark();ya();__aimRenderProbe.end()';
  assert.equal(visual.split(frame).length,2,'render frame anchor remains unique');
  let integrated=visual.replace(frame,'__aimRenderProbe.mark();const __aimRestoreCheat=globalThis.__aimWorkerApplyCheatVisuals?.(r,ce.player);try{r.render();__aimRenderProbe.mark();h.render(r.renderer);__aimRenderProbe.mark();r.present()}finally{__aimRestoreCheat?.()}__aimRenderProbe.mark();ya();__aimRenderProbe.end()');
  const dispose='Yu=()=>{if(globalThis.__aimDrillPreparation';
  const disposeReplacement='Yu=()=>{globalThis.__aimWorkerResetCheatVisuals?.();if(globalThis.__aimDrillPreparation';
  assert.equal(integrated.split(dispose).length,2,'renderer dispose anchor remains unique in current upstream');
  assert.match(launcher,/s\.replace\(disposeHook,'Yu=\(\)=>\{globalThis\.__aimWorkerResetCheatVisuals/,'dispose patch must modify the existing arrow function, not redeclare it');
  assert.match(launcher,/globalThis\.__aimWorkerHeadPoint=actor=>__aimSilentHeadPoint\(actor,bA\.get\(actor\.templateId\),actor\.scale\)/,'aim assist gets the same simulation head hit point used by silent shots');
  assert.match(launcher,/__aimWorkerApplyCheatVisuals\?\.\(r,de\?hs\(de\)\.player:null\)/,'render patch reads the player in the enclosing scope instead of the block-scoped ce local');
  assert.doesNotMatch(launcher,/__aimWorkerApplyCheatVisuals\?\.\(r,ce\.player\)/,'render patch must not reference the block-scoped ce local outside its if block');
  assert.doesNotMatch(launcher,/s\.replace\(disposeHook,'const Yu=/,'a const declaration inside the minified sequence would break module parsing');
  integrated=integrated.replace(dispose,disposeReplacement);
  const workerEntry=fs.readFileSync(path.join(__dirname,'../app/site/local/worker-game-entry.mjs'),'utf8');
  assert.match(workerEntry,/globalThis\.__aimWorkerApplyCheatVisuals=\(stage,player\)=>applyMatchCheatVisuals/,'visual settings hook is installed inside the game worker realm');
  const visualFile=path.join(os.tmpdir(),`openvaim-model-fx-${process.pid}.mjs`);
  try{fs.writeFileSync(visualFile,integrated);execFileSync(process.execPath,['--check',visualFile],{stdio:'pipe'});}finally{try{fs.unlinkSync(visualFile)}catch{}}
}
console.log('Worker sight/silent-shot and model-render patch anchors and syntax passed.');

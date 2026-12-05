const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

const worker=fs.readFileSync(path.join(__dirname,'../app/site/local/worker-game-entry.mjs'),'utf8');
assert.match(worker,/function publishCheatSnapshot\(force=false\)/,'cheat snapshot publisher is independent of the slower batch throttle');
assert.match(worker,/lastCheatSnapshot<8/,'camera snapshots are sampled at up to 120 Hz');
assert.match(worker,/publishCheatSnapshot\(force\);const now=performance\.now\(\);if\(!force&&now-lastBatch<16\)return/,'snapshot publication happens before general worker batch throttling');
const bundlePaths=['../app/site/next/js/CnrSARj_.js','../app/site/_assets/r20261021-1/next/js/CnrSARj_.js'].map(relative=>path.join(__dirname,relative));
const bundlePath=bundlePaths.find(candidate=>fs.existsSync(candidate));
assert(bundlePath,'hydrated CnrSARj_ game bundle exists at a supported path');
const source=fs.readFileSync(bundlePath,'utf8');
let patched="import{b3 as __aimSilentHeadPoint}from'./BiMsX6Xn.js';\nimport{chooseSilentAimDirection as __aimChooseSilentDirection}from'/local/aim-selection.mjs';\n"+source;
const sight='aE=c=>({';
assert.equal(patched.split(sight).length,2,'sight-test anchor remains unique');
patched=patched.replace(sight,'aE=c=>(globalThis.__aimCanSeeTarget=tE,{');
const loop='if(G!==null){const V=[];for(const{pose:z,actor:y}of G)y.alive&&y.id===z.id&&V.push(z);eA=V}for(let V=0;V<FA;V++){';
assert.equal(patched.split(loop).length,2,'shot-loop anchor remains unique');
patched=patched.replace(loop,'if(G!==null){const V=[];for(const{pose:z,actor:y}of G)y.alive&&y.id===z.id&&V.push(z);eA=V}let __aimSilentDirection=null;try{const __aimSilentCfg=JSON.parse(localStorage.getItem("aim-match-cheats-v3")||"{}");if(__aimSilentCfg.silentAim===true&&n.bsActive!==1&&!__aimBA)__aimSilentDirection=__aimChooseSilentDirection(x,j,eA,n,actor=>__aimSilentHeadPoint(actor,bA.get(actor.templateId),actor.scale),tE)}catch{}for(let V=0;V<FA;V++){');
const shot='let BA=L8({origin:__aimBA&&V>0?__aimBP:x,direction:y,actors:';
assert.equal(patched.split(shot).length,2,'projectile direction anchor remains unique');
patched=patched.replace(shot,'let BA=L8({origin:__aimBA&&V>0?__aimBP:x,direction:__aimSilentDirection??y,actors:');
const file=path.join(os.tmpdir(),`openvaim-worker-cheat-${process.pid}.mjs`);
try{fs.writeFileSync(file,patched);execFileSync(process.execPath,['--check',file],{stdio:'pipe'});}finally{try{fs.unlinkSync(file)}catch{}}
console.log('Worker sight/silent-shot patch anchors and syntax passed.');

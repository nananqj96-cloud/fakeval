const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const listeners=new Map();
const frames=new Map();
let nextFrame=0;
let now=1000;
const drawCalls={boxes:0,circles:0,moves:0,downs:0,ups:0,segments:0,fills:0,texts:0,labels:[],moveDeltas:[]};
const context2d={
  setTransform(){},clearRect(){},save(){},restore(){},beginPath(){},arc(){drawCalls.circles++},ellipse(){drawCalls.circles++},strokeRect(){drawCalls.boxes++},
  fillRect(){drawCalls.fills++},createRadialGradient(){return{addColorStop(){}}},fill(){drawCalls.fills++},moveTo(){drawCalls.segments++},lineTo(){drawCalls.segments++},stroke(){},closePath(){},fillText(text){drawCalls.texts++;drawCalls.labels.push(String(text));},strokeText(){},
};
const canvas={
  className:'al-stage-canvas',isConnected:true,width:800,height:600,style:{},
  getBoundingClientRect(){return{left:0,top:0,width:800,height:600}},
  getContext(){return context2d},
  dispatchEvent(event){if(event.type==='mousedown')drawCalls.downs++;if(event.type==='mouseup')drawCalls.ups++;return true;},
};
const overlayParent={appendChild(child){child.isConnected=true;child.parentNode=this;return child;},removeChild(child){child.isConnected=false;}};
const document={
  body:overlayParent,pointerLockElement:canvas,activeElement:null,
  querySelector(selector){return selector==='canvas.al-stage-canvas'?canvas:null;},
  createElement(tag){return{tagName:tag.toUpperCase(),style:{},isConnected:false,setAttribute(){},getContext(){return context2d},remove(){this.isConnected=false;}};},
  dispatchEvent(event){if(event.type==='mousemove'||event.type==='pointerrawupdate'){drawCalls.moves++;drawCalls.moveDeltas.push([event.movementX,event.movementY]);}return true;},
  exitPointerLock(){this.pointerLockElement=null;},
};
const cheatSettings={reticle:true,dynamicReticle:true,hitmarker:true,damageNumbers:true,viewmodelGlow:false,viewmodelTint:false,colorGradeEnabled:false,vignetteEnabled:true,scanlines:true,lowHealthPulse:true,prismEdges:true,vhsGlitch:true,particleField:true,velocityStreaks:true,headingCompass:true,speedometer:true,hitFlash:true,killstreak:true,shotShockwave:true,hudFrame:true,reticleStyle:'Cross',reticleSize:7,reticleGap:4,reticleColor:'#fff',colorGrade:'Warm',vignette:.35,prismStrength:.4,glitchIntensity:.7,particleTheme:'Aurora',frameStyle:'Cyber',aimEnabled:true,silentAim:false,triggerbot:true,triggerTolerance:.45,triggerDelay:180,mode:'Snappy',smooth:6,fov:12,aimKey:'None'};
const window={
  devicePixelRatio:1,onpointerrawupdate:null,
  __aimMatchCheats:{settings:()=>cheatSettings},
  addEventListener(type,callback){const a=listeners.get(type)||[];a.push(callback);listeners.set(type,a);},
  dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event);return true;},
};
const raf=callback=>{const id=++nextFrame;frames.set(id,callback);return id;};
const timers=[];
class FakeMouseEvent extends Event{constructor(type,init={}){super(type,{bubbles:!!init.bubbles,cancelable:!!init.cancelable});this.button=init.button??0;this.buttons=init.buttons??0;}}
function stepFrame(){const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(now+40);}
const scope={
  window,document,performance:{now:()=>now},devicePixelRatio:1,Event,MouseEvent:FakeMouseEvent,
  requestAnimationFrame:raf,cancelAnimationFrame:id=>frames.delete(id),
  addEventListener:(type,callback)=>window.addEventListener(type,callback),
  setTimeout:(callback,delay)=>{timers.push({callback,delay});return timers.length;},clearTimeout(){},
  console,CustomEvent:class{constructor(type,init={}){this.type=type;this.detail=init.detail;}},
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/match-cheat-runtime.js'),'utf8'),scope,{filename:'match-cheat-runtime.js'});
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{
  tick:1,phase:'running',fov:103,sensitivity:.00061,
  player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:100},
  actors:[{id:'bot-1',alive:true,visible:true,position:{x:1.2,y:0,z:-10},headPosition:{x:1.2,y:2.3,z:-10},health:100,maxHealth:100}],
}}));
stepFrame();
assert(drawCalls.segments>=4,'custom reticle is drawn in the center of the view');
assert(drawCalls.fills>0,'scanlines, vignette, and low-health pulse draw screen effects');
assert(drawCalls.boxes>=2,'compass and speedometer render framed HUD panels');
assert(drawCalls.labels.includes('MOTION'),'speedometer displays live movement telemetry');
assert(drawCalls.labels.some(label=>['N','NE','E','SE','S','SW','W','NW'].includes(label)),'heading compass renders cardinal directions');
assert(drawCalls.circles>=46,'ambient particle field animates dozens of floating lights');
assert(drawCalls.moves>0,'automatic aim assist injects local look movement toward an explicitly visible bot');
assert(drawCalls.moveDeltas.at(-1)[1]<-10,'non-silent aim uses the supplied exact simulation head point instead of the lower fallback point');
const flick=drawCalls.moveDeltas.at(-1)[0],fullSnap=Math.atan2(1.2,10)/.00061;
assert(Math.abs(flick)>0&&Math.abs(flick)<fullSnap*.5,'Snappy mode makes a fast eased flick rather than a full instant snap');
assert.equal(window.__aimMatchCheatRuntime.status().snapshots,1,'runtime reports the received scene snapshot');

// Renderer hook offsets only the camera position for third-person and restores models/materials on disable.
const makeMaterial=()=>({wireframe:false,userData:{},emissive:{set(value){this.value=value;}},clone(){return makeMaterial();}});
const localMesh={name:'local-player-body',isMesh:true,userData:{isLocalPlayer:true},rotation:{y:.25},material:makeMaterial()};
const armsMesh={name:'viewmodel-arms',isMesh:true,userData:{isViewModel:true},rotation:{y:0},material:makeMaterial()};
const scene={traverse(fn){fn(localMesh);fn(armsMesh);}};
const camera={position:{z:0,clone(){return{z:this.z,copy(other){this.z=other.z;return this;}}},copy(other){this.z=other.z;}},translateZ(value){this.position.z+=value;},updateMatrixWorld(){}};
cheatSettings.thirdPerson=true;cheatSettings.spinbot=true;cheatSettings.wireframe=true;
const restoreCamera=window.__aimMatchCheatRender({scene,camera});
assert.equal(camera.position.z,4.5,'third-person view offsets camera position');
assert(localMesh.rotation.y>.25,'spinbot rotates the local model');
assert.equal(localMesh.material.wireframe,true,'local model gets wireframe material');
assert.equal(armsMesh.material.wireframe,true,'viewmodel arms get wireframe material');
assert.equal(window.__aimMatchCheatRuntime.status().modelFxTargets,2,'model effect reports matching local targets');
const galaxyShader={uniforms:{},fragmentShader:'#include <common>\n#include <color_fragment>'};
localMesh.material.onBeforeCompile(galaxyShader);
assert.match(galaxyShader.fragmentShader,/uAimGalaxyTime/,'wireframe shader adds animated galaxy color');
restoreCamera();assert.equal(camera.position.z,0,'camera offset is restored outside the rendered frame');
cheatSettings.thirdPerson=false;cheatSettings.spinbot=false;cheatSettings.wireframe=false;
window.__aimMatchCheatRender({scene,camera});
assert.equal(localMesh.rotation.y,.25,'disabling spinbot restores the local model rotation');
assert.equal(localMesh.material.wireframe,false,'disabling model effects restores original materials');

// Silent mode suppresses view/cursor movement while the local game hook redirects the shot.
cheatSettings.silentAim=true;
const segmentsBeforeReticle=drawCalls.segments;
const movesBeforeSilent=drawCalls.moves;
// A centered target fires through the local training canvas only when the triggerbot is enabled.
now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{
  tick:2,phase:'running',fov:103,sensitivity:.00061,
  player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},
  actors:[{id:'bot-2',alive:true,visible:true,position:{x:0,y:0,z:-10},health:100,maxHealth:100,height:1.8}],
}}));
stepFrame();
assert.equal(drawCalls.moves,movesBeforeSilent,'silent aim does not move the view or inject cursor input');
assert(drawCalls.segments>segmentsBeforeReticle,'reticle remains available without target overlays');
assert.equal(drawCalls.downs,1,'triggerbot sends a primary-button down event at a centered target');
assert.equal(timers.length,1,'triggerbot schedules a failsafe button-up');
timers[0].callback();
assert.equal(drawCalls.ups,1,'triggerbot releases after a single tap');
// Auto shot must fire at an on-screen enemy away from the crosshair, only while silent aim is enabled.
cheatSettings.triggerbot=false;cheatSettings.autoShot=true;cheatSettings.silentAim=true;now+=200;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:3,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'bot-side',alive:true,visible:true,position:{x:3,y:0,z:-10},height:1.8}]}}));
stepFrame();
assert.equal(drawCalls.downs,2,'silent auto shot clicks for an on-screen target away from the crosshair');
timers[1].callback();
assert.equal(drawCalls.ups,2,'silent auto shot releases its click');
// Auto shot must stay disabled without silent aim; ordinary triggerbot may repeat on its configured interval.
cheatSettings.autoShot=true;cheatSettings.silentAim=false;now+=200;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:4,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'bot-side',alive:true,visible:true,position:{x:3,y:0,z:-10},height:1.8}]}}));
stepFrame();
assert.equal(drawCalls.downs,2,'auto shot stays off unless silent aim is enabled');
cheatSettings.autoShot=false;cheatSettings.triggerbot=true;now+=200;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:5,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'bot-2',alive:true,visible:true,position:{x:0,y:0,z:-10},height:1.8}]}}));
stepFrame();
assert.equal(drawCalls.downs,3,'triggerbot repeats a short click after the selected shot interval');
timers[2].callback();
assert.equal(drawCalls.ups,3,'each interval click is released independently');
// A missing target releases immediately; the timer cannot issue a duplicate mouse-up.
now+=40;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:4,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[]}}));
stepFrame();
assert.equal(drawCalls.ups,3,'triggerbot does not duplicate release after a target disappears');
assert.equal(drawCalls.ups,3,'failsafe cannot emit a duplicate release');
// An invisible bot and an enemy outside the configured FOV are both ineligible.
now+=100;
const movesBeforeHidden=drawCalls.moves;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:5,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'hidden',alive:true,visible:false,position:{x:1.2,y:0,z:-10}}]}}));
stepFrame();
assert.equal(drawCalls.downs,3,'triggerbot ignores bots not explicitly visible');
assert.equal(drawCalls.moves,movesBeforeHidden,'aim assist ignores bots not explicitly visible');
now+=20;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:6,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'outside-fov',alive:true,visible:true,position:{x:20,y:0,z:-10}}]}}));
stepFrame();
assert.equal(drawCalls.moves,movesBeforeHidden,'aim assist does not pull onto a target outside its FOV');
assert.equal(drawCalls.downs,3,'triggerbot does not fire outside its head accuracy window');
now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:7,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'bot-3',alive:true,visible:true,position:{x:0,y:0,z:-10}}]}}));
stepFrame();
assert.equal(drawCalls.downs,4,'triggerbot can click a later valid target');
window.dispatchEvent(new Event('blur'));
assert.equal(drawCalls.ups,4,'window focus loss releases a held trigger immediately');
// Damage feedback is driven by observed simulation health changes, not target overlays.
cheatSettings.aimEnabled=false;cheatSettings.triggerbot=false;now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:8,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:20},actors:[{id:'feedback',alive:true,visible:true,position:{x:0,y:0,z:-10},health:100,maxHealth:100}]}}));stepFrame();
const beforeDamageText=drawCalls.texts;now+=40;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:9,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:20},actors:[{id:'feedback',alive:true,visible:true,position:{x:0,y:0,z:-10},health:76,maxHealth:100}]}}));stepFrame();
assert(drawCalls.texts>beforeDamageText,'floating damage numbers reflect confirmed health loss');
cheatSettings.colorGradeEnabled=true;now+=50;stepFrame();
assert.match(canvas.style.filter,/sepia/,'selected color-grade preset applies to the rendered canvas');
cheatSettings.colorGradeEnabled=false;now+=50;stepFrame();
assert.equal(canvas.style.filter,'','disabling color grade restores the original canvas filter');
// New visual pack reacts to actual movement, shots, player damage, and confirmed eliminations.
const circlesBeforeShot=drawCalls.circles;window.dispatchEvent(new FakeMouseEvent('mousedown',{button:0}));now+=40;stepFrame();
assert(drawCalls.circles>circlesBeforeShot,'shot shockwave expands from the reticle after a shot');
const segmentsBeforeMove=drawCalls.segments;now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:10,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:1,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:20},actors:[{id:'feedback',alive:true,visible:true,position:{x:0,y:0,z:-10},health:76,maxHealth:100}]}}));stepFrame();
assert(drawCalls.segments>segmentsBeforeMove,'velocity streaks activate from observed player movement');
const beforeKillLabels=drawCalls.labels.length;now+=40;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:11,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:1.1,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:20},actors:[{id:'feedback',alive:false,visible:true,position:{x:0,y:0,z:-10},health:0,maxHealth:100}]}}));stepFrame();
assert(drawCalls.labels.slice(beforeKillLabels).some(label=>label.includes('ELIMINATION')),'killstreak HUD celebrates a confirmed simulation elimination');
const fillsBeforeDamage=drawCalls.fills;now+=40;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:12,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:1.2,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65,health:12},actors:[]}}));stepFrame();
assert(drawCalls.fills>fillsBeforeDamage,'damage flash reacts to a confirmed player health drop');
console.log('Training cheat runtime tests passed (20 visual effects, aim assist, and triggerbot).');

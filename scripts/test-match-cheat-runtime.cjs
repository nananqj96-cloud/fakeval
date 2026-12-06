const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const listeners=new Map();
const frames=new Map();
let nextFrame=0;
let now=1000;
const drawCalls={boxes:0,circles:0,moves:0,downs:0,ups:0,segments:0,fills:0,texts:0,moveDeltas:[]};
const context2d={
  setTransform(){},clearRect(){},beginPath(){},arc(){drawCalls.circles++},ellipse(){drawCalls.circles++},strokeRect(){drawCalls.boxes++},
  fillRect(){},fill(){drawCalls.fills++},moveTo(){},lineTo(){drawCalls.segments++},stroke(){},closePath(){},fillText(){drawCalls.texts++},strokeText(){},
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
const cheatSettings={head:true,skeleton:true,health:true,boxes:true,tracers:false,names:false,distance:false,offscreen:false,pulse:false,aimEnabled:true,silentAim:false,triggerbot:true,triggerTolerance:.45,triggerDelay:180,mode:'Snappy',smooth:6,fov:12,circle:true,aimKey:'None',colors:{},rainbow:{}};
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
  player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},
  actors:[{id:'bot-1',alive:true,visible:true,position:{x:1.2,y:0,z:-10},headPosition:{x:1.2,y:2.3,z:-10},health:100,maxHealth:100}],
}}));
stepFrame();
assert(drawCalls.boxes>0,'ESP draws a box when optional actor height fields are absent');
assert(drawCalls.segments>=12,'skeleton ESP draws connected limbs rather than a short center line');
assert(drawCalls.circles>0,'FOV ring is visible');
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
const circlesBeforeBareSkeleton=drawCalls.circles;cheatSettings.head=false;cheatSettings.circle=false;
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
assert.equal(drawCalls.circles,circlesBeforeBareSkeleton,'skeleton draws clean bones without joint dots or a head marker');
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
// The five added Visuals-tab features each produce a real overlay primitive.
cheatSettings.aimEnabled=false;cheatSettings.triggerbot=false;cheatSettings.tracers=true;cheatSettings.names=true;cheatSettings.distance=true;cheatSettings.offscreen=true;cheatSettings.pulse=true;cheatSettings.head=false;cheatSettings.skeleton=false;cheatSettings.circle=false;now+=100;
const beforeVisuals={segments:drawCalls.segments,texts:drawCalls.texts,fills:drawCalls.fills,circles:drawCalls.circles};
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:8,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'center',name:'CENTER',alive:true,visible:true,position:{x:0,y:0,z:-10}},{id:'edge',name:'EDGE',alive:true,visible:true,position:{x:30,y:0,z:-10}}]}}));
stepFrame();
assert(drawCalls.segments>=beforeVisuals.segments+2,'tracer lines draw from the local screen edge to targets');
assert(drawCalls.texts>=beforeVisuals.texts+2,'name and distance labels render for actors');
assert(drawCalls.fills>beforeVisuals.fills,'off-screen arrows render for a live off-screen target');
assert(drawCalls.circles>beforeVisuals.circles,'target pulse ring animates around the closest visible target');
console.log('Training cheat runtime tests passed (ESP, aim assist, triggerbot, and 10 visual features).');

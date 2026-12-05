const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const listeners=new Map();
const frames=new Map();
let nextFrame=0;
let now=1000;
const drawCalls={boxes:0,circles:0,moves:0,downs:0,ups:0,segments:0};
const context2d={
  setTransform(){},clearRect(){},beginPath(){},arc(){drawCalls.circles++},strokeRect(){drawCalls.boxes++},
  fillRect(){},moveTo(){},lineTo(){drawCalls.segments++},stroke(){},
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
  dispatchEvent(event){if(event.type==='mousemove'||event.type==='pointerrawupdate')drawCalls.moves++;return true;},
  exitPointerLock(){this.pointerLockElement=null;},
};
const window={
  devicePixelRatio:1,onpointerrawupdate:null,
  __aimMatchCheats:{settings:()=>({head:true,skeleton:true,health:true,boxes:true,aimEnabled:true,triggerbot:true,triggerTolerance:1.25,triggerDelay:70,mode:'Smooth',smooth:6,fov:12,circle:true,aimKey:'None',colors:{},rainbow:{}})},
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
  actors:[{id:'bot-1',alive:true,visible:true,position:{x:1.2,y:0,z:-10},health:100,maxHealth:100}],
}}));
stepFrame();
assert(drawCalls.boxes>0,'ESP draws a box when optional actor height fields are absent');
assert(drawCalls.segments>=12,'skeleton ESP draws connected limbs rather than a short center line');
assert(drawCalls.circles>0,'FOV ring is visible');
assert(drawCalls.moves>0,'automatic aim assist injects local look movement toward an explicitly visible bot');
assert.equal(window.__aimMatchCheatRuntime.status().snapshots,1,'runtime reports the received scene snapshot');

// A centered target fires through the local training canvas only when the triggerbot is enabled.
now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{
  tick:2,phase:'running',fov:103,sensitivity:.00061,
  player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},
  actors:[{id:'bot-2',alive:true,visible:true,position:{x:0,y:0,z:-10},health:100,maxHealth:100,height:1.8}],
}}));
stepFrame();
assert.equal(drawCalls.downs,1,'triggerbot sends a primary-button down event at a centered target');
assert.equal(timers.length,1,'triggerbot schedules a failsafe button-up');
// The condition ending must release immediately even before that failsafe runs.
now+=40;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:3,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[]}}));
stepFrame();
assert.equal(drawCalls.ups,1,'triggerbot releases immediately when no visible target remains');
timers[0].callback();
assert.equal(drawCalls.ups,1,'failsafe cannot emit a duplicate release');
// A bot behind the camera is not a firing condition, and the option can be safely turned off.
now+=100;
const movesBeforeHidden=drawCalls.moves;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:4,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'hidden',alive:true,visible:false,position:{x:1.2,y:0,z:-10}}]}}));
stepFrame();
assert.equal(drawCalls.downs,1,'triggerbot ignores bots not explicitly visible');
assert.equal(drawCalls.moves,movesBeforeHidden,'aim assist ignores bots not explicitly visible');
now+=100;
window.dispatchEvent(new CustomEvent('aim-cheat-snapshot',{detail:{tick:5,phase:'running',fov:103,sensitivity:.00061,player:{id:'player',position:{x:0,y:0,z:0},yaw:0,pitch:0,eyeHeight:1.65},actors:[{id:'bot-3',alive:true,visible:true,position:{x:0,y:0,z:-10}}]}}));
stepFrame();
assert.equal(drawCalls.downs,2,'triggerbot can start a later valid press');
window.dispatchEvent(new Event('blur'));
assert.equal(drawCalls.ups,2,'window focus loss releases a held trigger immediately');
console.log('Training cheat runtime tests passed (ESP, aim assist, triggerbot).');

// Local-only training ESP, aim assistance, and triggerbot. The worker sends compact
// snapshots from the practice simulation; input is routed back through its local canvas.
(() => {
  if (window.__aimMatchCheatRuntime) return;

  let packet = null;
  let receivedAt = 0;
  let lastAimTick = null;
  let lastAimAt = 0;
  let lastShotAt = 0;
  let triggerHeld = false;
  let triggerCanvas = null;
  let triggerReleaseTimer = 0;
  let overlay = null;
  let context = null;
  let frameTime = 0;
  let rafId = 0;
  let disposed = false;
  let statusText = 'Waiting for the training scene…';
  let diagnostic = { snapshots: 0, targets: 0, canvas: false, modelFxTargets: 0, lastError: null };
  const originalMaterials=new WeakMap(),activeFxMeshes=new Set(),spinBases=new WeakMap();

  const settings = () => window.__aimMatchCheats?.settings?.() ?? {};
  const gameCanvas = () => document.querySelector('canvas.al-stage-canvas');
  const editable = target => target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  const aliveTargets = data => (data?.actors ?? []).filter(actor =>
    actor && actor.alive !== false && actor.position && actor.isPlayer !== true &&
    (data.player?.id == null || actor.id !== data.player.id) && actor.team !== 'ALLY' &&
    (data.player?.team == null || actor.team !== data.player.team)
  );
  const colorFor = (cfg, key) => cfg.rainbow?.[key]
    ? `hsl(${(performance.now() / 22) % 360} 100% 65%)`
    : cfg.colors?.[key] ?? '#ff4655';

  function positionAt(actor, height) {
    const p = actor.position, o = actor.offset ?? {};
    return { x: p.x + (o.x ?? 0), y: p.y + (o.y ?? 0) + height, z: p.z + (o.z ?? 0) };
  }

  function projectWithMatrices(data, world, rect, clip=true) {
    const view = data.camera?.view, projection = data.camera?.projection;
    if (!Array.isArray(view) || view.length !== 16 || !Array.isArray(projection) || projection.length !== 16) return null;
    const x=world.x,y=world.y,z=world.z;
    const vx=view[0]*x+view[4]*y+view[8]*z+view[12];
    const vy=view[1]*x+view[5]*y+view[9]*z+view[13];
    const vz=view[2]*x+view[6]*y+view[10]*z+view[14];
    const vw=view[3]*x+view[7]*y+view[11]*z+view[15];
    const cx=projection[0]*vx+projection[4]*vy+projection[8]*vz+projection[12]*vw;
    const cy=projection[1]*vx+projection[5]*vy+projection[9]*vz+projection[13]*vw;
    const cw=projection[3]*vx+projection[7]*vy+projection[11]*vz+projection[15]*vw;
    if (!Number.isFinite(cw) || cw <= .01) return null;
    const nx=cx/cw, ny=cy/cw;
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || clip&&(nx < -1.25 || nx > 1.25 || ny < -1.25 || ny > 1.25)) return null;
    return { x:(nx+1)*rect.width/2, y:(1-ny)*rect.height/2, z:cw };
  }

  function projectWithAngles(data, world, rect) {
    const player=data.player, eye=data.camera?.position ?? {
      x:player.position.x, y:player.position.y+(player.eyeHeight ?? 1.65), z:player.position.z,
    };
    const yaw=player.yaw ?? 0, pitch=player.pitch ?? 0;
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const dx=world.x-eye.x, dy=world.y-eye.y, dz=world.z-eye.z;
    const forward=dx*(-sy*cp)+dz*(-cy*cp)+dy*sp;
    if (forward <= .05) return null;
    const right=dx*cy-dz*sy;
    const up=dx*(sy*sp)+dz*(cy*sp)+dy*cp;
    const focal=rect.height/2/Math.tan((Number(data.fov)||103)*Math.PI/360);
    return { x:rect.width/2+right*focal/forward, y:rect.height/2-up*focal/forward, z:forward };
  }

  function project(data, world, rect, clip=true) {
    return projectWithMatrices(data,world,rect,clip) ?? projectWithAngles(data,world,rect);
  }

  function ensureOverlay() {
    if (overlay?.isConnected) return overlay;
    overlay=document.createElement('canvas');
    overlay.className='amh-esp-canvas';
    overlay.setAttribute('aria-hidden','true');
    document.body.appendChild(overlay);
    context=overlay.getContext('2d',{alpha:true});
    if (!context) { diagnostic.lastError='Could not create overlay canvas context'; statusText=diagnostic.lastError; }
    return overlay;
  }

  function viewDirection(data) {
    if (data.camera?.direction) return data.camera.direction;
    const yaw=data.player?.yaw ?? 0, pitch=data.player?.pitch ?? 0;
    return { x:-Math.sin(yaw)*Math.cos(pitch), y:Math.sin(pitch), z:-Math.cos(yaw)*Math.cos(pitch) };
  }

  function closestTarget(data, maxDegrees, visibleOnly=false) {
    if (!data?.player?.position) return null;
    const eye=data.camera?.position ?? {
      x:data.player.position.x, y:data.player.position.y+(data.player.eyeHeight ?? 1.65), z:data.player.position.z,
    };
    const forward=viewDirection(data);
    const maxDot=Math.cos(Math.max(.05,Number(maxDegrees)||1)*Math.PI/180);
    let best=null;
    for (const actor of aliveTargets(data)) {
      if (visibleOnly && actor.visible !== true) continue;
      const rawHeight=Number(actor.height),rawScale=Number(actor.scale),scale=Number.isFinite(rawScale)&&rawScale>=.25&&rawScale<=3?rawScale:1;
      const baseHeight=Number.isFinite(rawHeight)&&rawHeight>=.5&&rawHeight<=3.5?rawHeight:1.8,bodyHeight=baseHeight*scale;
      const suppliedHead=Number(actor.headHeight);
      const headHeight=Number.isFinite(suppliedHead)&&suppliedHead>=.5&&suppliedHead<=baseHeight?suppliedHead*scale:bodyHeight*.92;
      const exactHead=actor.headPosition;
      const head=exactHead&&[exactHead.x,exactHead.y,exactHead.z].every(Number.isFinite)?exactHead:positionAt(actor,headHeight);
      if(![head.x,head.y,head.z].every(Number.isFinite))continue;
      const dx=head.x-eye.x,dy=head.y-eye.y,dz=head.z-eye.z;
      const distance=Math.hypot(dx,dy,dz)||1;
      const dot=(dx*forward.x+dy*forward.y+dz*forward.z)/distance;
      if (dot<maxDot) continue;
      const angle=Math.acos(Math.min(1,Math.max(-1,dot)))*180/Math.PI;
      if (!best || angle<best.angle || (angle===best.angle && distance<best.distance)) best={actor,head,angle,distance};
    }
    return best;
  }

  function dispatchMouseMove(deltaX,deltaY) {
    if (!document.pointerLockElement) return false;
    const type='onpointerrawupdate' in window?'pointerrawupdate':'mousemove';
    const event=new Event(type,{bubbles:true});
    Object.defineProperties(event,{
      movementX:{value:deltaX}, movementY:{value:deltaY}, pointerType:{value:'mouse'},
    });
    document.dispatchEvent(event);
    return true;
  }

  function runAimAssist(data,cfg) {
    const now=performance.now();
    if(cfg.silentAim){lastAimAt=now;return;}
    if(!cfg.aimEnabled||!document.pointerLockElement||(cfg.aimKey!=='None'&&!aimHeld)){lastAimAt=now;return;}
    if(data.tick!=null&&data.tick===lastAimTick)return;
    lastAimTick=data.tick??(lastAimTick+1);
    const elapsed=Math.max(1/120,Math.min(.05,lastAimAt?(now-lastAimAt)/1000:1/60));lastAimAt=now;
    // Aim only at simulation-confirmed visible enemies inside the configured angular FOV.
    const target=closestTarget(data,Math.max(1,Math.min(90,Number(cfg.fov)||12)),true);
    if(!target)return;
    const eye=data.camera?.position??{x:data.player.position.x,y:data.player.position.y+(data.player.eyeHeight??1.65),z:data.player.position.z};
    const dx=target.head.x-eye.x,dy=target.head.y-eye.y,dz=target.head.z-eye.z;
    const desiredYaw=Math.atan2(-dx,-dz),desiredPitch=Math.atan2(dy,Math.hypot(dx,dz)),forward=viewDirection(data);
    const currentYaw=Math.atan2(-forward.x,-forward.z),currentPitch=Math.asin(Math.max(-1,Math.min(1,forward.y)));
    let yawDelta=desiredYaw-currentYaw;
    while(yawDelta>Math.PI)yawDelta-=Math.PI*2;
    while(yawDelta< -Math.PI)yawDelta+=Math.PI*2;
    const pitchDelta=desiredPitch-currentPitch;
    const raw=Number(data.sensitivity),sensitivity=raw>1e-5&&raw<.1?raw:.00061;
    const snappy=cfg.mode==='Snappy',response=snappy?24:Math.max(1.8,19/Math.max(1,Number(cfg.smooth)||6));
    const ease=1-Math.exp(-response*elapsed);
    let yawStep=yawDelta*ease,pitchStep=pitchDelta*ease;
    if(snappy){const maxStep=7.5*elapsed,magnitude=Math.hypot(yawStep,pitchStep);if(magnitude>maxStep){const scale=maxStep/magnitude;yawStep*=scale;pitchStep*=scale;}}
    const moveX=-yawStep/sensitivity,moveY=-pitchStep/sensitivity;
    if(Math.abs(moveX)+Math.abs(moveY)>.2)dispatchMouseMove(moveX,moveY);
  }

  function releaseTrigger() {
    if(triggerReleaseTimer){clearTimeout(triggerReleaseTimer);triggerReleaseTimer=0;}
    if(!triggerHeld)return;
    triggerHeld=false;
    const canvas=triggerCanvas?.isConnected?triggerCanvas:gameCanvas();
    triggerCanvas=null;
    if(canvas)canvas.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,button:0,buttons:0}));
  }

  function fireTriggerbot(data,cfg,now) {
    let target=null;
    if(cfg.autoShot&&cfg.silentAim&&document.pointerLockElement){
      const canvas=gameCanvas(),rect=canvas?.getBoundingClientRect();
      if(rect&&rect.width>0&&rect.height>0){
        const candidate=closestTarget(data,89,true),screen=candidate&&project(data,candidate.head,rect);
        if(screen&&screen.x>=0&&screen.x<=rect.width&&screen.y>=0&&screen.y<=rect.height)target=candidate;
      }
    }
    if(!target&&cfg.triggerbot&&document.pointerLockElement)
      target=closestTarget(data,Math.max(.1,Math.min(2,Number(cfg.triggerTolerance)||.45)),true);
    // Auto shot only operates with silent aim; triggerbot retains its crosshair accuracy window.
    if(!target){releaseTrigger();return;}
    if(triggerHeld||now-lastShotAt<Math.max(70,Number(cfg.triggerDelay)||120))return;
    const canvas=gameCanvas();
    if(!canvas)return;
    lastShotAt=now;triggerHeld=true;triggerCanvas=canvas;
    canvas.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,buttons:1}));
    // Independent failsafe: a dropped snapshot/frame still releases the synthetic press.
    triggerReleaseTimer=setTimeout(()=>{triggerReleaseTimer=0;releaseTrigger();},35);
  }

  function drawActor(data,actor,rect,cfg) {
    const rawHeight=Number(actor.height),rawScale=Number(actor.scale),scale=Number.isFinite(rawScale)&&rawScale>=.25&&rawScale<=3?rawScale:1;
    const baseHeight=Number.isFinite(rawHeight)&&rawHeight>=.5&&rawHeight<=3.5?rawHeight:1.8,height=baseHeight*scale;
    const rawHead=Number(actor.headHeight),headHeight=Number.isFinite(rawHead)&&rawHead>=.5&&rawHead<=baseHeight?rawHead*scale:height*.92;
    const exactHead=actor.headPosition;
    const headWorld=exactHead&&[exactHead.x,exactHead.y,exactHead.z].every(Number.isFinite)?exactHead:positionAt(actor,headHeight);
    const feetWorld=positionAt(actor,.04);
    const head=project(data,headWorld,rect),feet=project(data,feetWorld,rect);
    if(!head||!feet)return;
    const h=Math.max(3,feet.y-head.y),w=Math.max(3,h*.38),x=head.x-w/2,y=head.y;
    if(cfg.boxes){context.strokeStyle=colorFor(cfg,'boxes');context.lineWidth=1.5;context.strokeRect(x,y,w,h);}
    if(cfg.health){
      const max=Number(actor.maxHealth)||100,health=Number(actor.health);
      const pct=Math.max(0,Math.min(1,Number.isFinite(health)?health/max:1));
      context.fillStyle='#090d10dd';context.fillRect(x-6,y,3,h);
      context.fillStyle=colorFor(cfg,'health');context.fillRect(x-6,y+h*(1-pct),3,h*pct);
    }
    if(cfg.head){context.beginPath();context.arc(head.x,head.y,Math.max(3,Math.min(16,h*.09)),0,Math.PI*2);context.strokeStyle=colorFor(cfg,'head');context.lineWidth=1.5;context.stroke();}
    if(cfg.skeleton){
      const yaw=Number.isFinite(Number(actor.yaw))?Number(actor.yaw):0,sideX=Math.cos(yaw),sideZ=-Math.sin(yaw),shoulderWidth=height*.19,hipWidth=height*.12;
      const point=(side,heightAt)=>{const base=positionAt(actor,heightAt);return project(data,{x:base.x+sideX*side,y:base.y,z:base.z+sideZ*side},rect);};
      const headCenter=point(0,height*.955),neck=point(0,height*.86),shoulderL=point(-shoulderWidth,height*.78),shoulderR=point(shoulderWidth,height*.78),elbowL=point(-shoulderWidth*1.52,height*.62),elbowR=point(shoulderWidth*1.52,height*.62),handL=point(-shoulderWidth*1.66,height*.47),handR=point(shoulderWidth*1.66,height*.47),spine=point(0,height*.62),waist=point(0,height*.54),hipL=point(-hipWidth,height*.49),hipR=point(hipWidth,height*.49),kneeL=point(-hipWidth*1.08,height*.28),kneeR=point(hipWidth*1.08,height*.28),ankleL=point(-hipWidth*1.12,height*.08),ankleR=point(hipWidth*1.12,height*.08),footL=point(-hipWidth*1.72,height*.035),footR=point(hipWidth*1.72,height*.035);
      const bones=[[headCenter,neck],[neck,shoulderL],[shoulderL,elbowL],[elbowL,handL],[neck,shoulderR],[shoulderR,elbowR],[elbowR,handR],[neck,spine],[spine,waist],[waist,hipL],[hipL,kneeL],[kneeL,ankleL],[ankleL,footL],[waist,hipR],[hipR,kneeR],[kneeR,ankleR],[ankleR,footR],[shoulderL,shoulderR],[hipL,hipR]];
      const color=colorFor(cfg,'skeleton');
      context.lineCap='round';context.lineJoin='round';context.strokeStyle='#080d12dd';context.lineWidth=3.6;context.beginPath();
      for(const [from,to] of bones)if(from&&to){context.moveTo(from.x,from.y);context.lineTo(to.x,to.y);}context.stroke();
      context.strokeStyle=color;context.lineWidth=1.6;context.beginPath();
      for(const [from,to] of bones)if(from&&to){context.moveTo(from.x,from.y);context.lineTo(to.x,to.y);}context.stroke();
    }
    if(cfg.tracers){context.beginPath();context.moveTo(rect.width/2,rect.height-4);context.lineTo(head.x,head.y);context.strokeStyle=colorFor(cfg,'tracers');context.lineWidth=1;context.stroke();}
    if(cfg.names||cfg.distance){
      const parts=[];
      if(cfg.names)parts.push(String(actor.name??actor.templateId??actor.id??'TARGET').replace(/[<>]/g,'').slice(0,28));
      if(cfg.distance){const eye=data.camera?.position??{x:data.player.position.x,y:data.player.position.y+(data.player.eyeHeight??1.65),z:data.player.position.z};const center=positionAt(actor,height*.5);parts.push(`${Math.hypot(center.x-eye.x,center.y-eye.y,center.z-eye.z).toFixed(1)}m`);}
      const label=parts.join(' · '),labelY=Math.max(12,y-4);
      context.font='600 11px Inter,Arial,sans-serif';context.textAlign='center';context.textBaseline='bottom';context.lineWidth=3;context.strokeStyle='#080d12';context.strokeText?.(label,head.x,labelY);context.fillStyle=colorFor(cfg,'names');context.fillText?.(label,head.x,labelY);
    }
  }

  function drawOffscreenArrow(data,actor,rect,cfg){
    const rawHeight=Number(actor.height),rawScale=Number(actor.scale),scale=Number.isFinite(rawScale)&&rawScale>=.25&&rawScale<=3?rawScale:1;
    const baseHeight=Number.isFinite(rawHeight)&&rawHeight>=.5&&rawHeight<=3.5?rawHeight:1.8,height=baseHeight*scale,rawHead=Number(actor.headHeight);
    const headHeight=Number.isFinite(rawHead)&&rawHead>=.5&&rawHead<=baseHeight?rawHead*scale:height*.92;
    const head=actor.headPosition&&[actor.headPosition.x,actor.headPosition.y,actor.headPosition.z].every(Number.isFinite)?actor.headPosition:positionAt(actor,headHeight);
    const point=project(data,head,rect,false);if(!point)return;
    if(point.x>=12&&point.x<=rect.width-12&&point.y>=12&&point.y<=rect.height-12)return;
    const cx=rect.width/2,cy=rect.height/2,dx=point.x-cx,dy=point.y-cy,length=Math.hypot(dx,dy);if(length<1e-6)return;
    const ux=dx/length,uy=dy/length,limitX=Math.max(12,rect.width/2-18),limitY=Math.max(12,rect.height/2-18),scaleToEdge=Math.min(limitX/Math.max(Math.abs(dx),1e-6),limitY/Math.max(Math.abs(dy),1e-6)),x=cx+dx*scaleToEdge,y=cy+dy*scaleToEdge,backX=x-ux*13,backY=y-uy*13,sideX=-uy*5,sideY=ux*5;
    context.beginPath();context.moveTo(x,y);context.lineTo(backX+sideX,backY+sideY);context.lineTo(backX-sideX,backY-sideY);context.closePath?.();context.fillStyle=colorFor(cfg,'offscreen');context.fill();
  }

  function drawTargetPulse(data,rect,cfg){
    const target=closestTarget(data,89,true),point=target&&project(data,target.head,rect);
    if(!point||point.x<0||point.x>rect.width||point.y<0||point.y>rect.height)return;
    const radius=9+4*(.5+.5*Math.sin(performance.now()/130));context.beginPath();context.arc(point.x,point.y,radius,0,Math.PI*2);context.strokeStyle=colorFor(cfg,'pulse');context.lineWidth=2;context.stroke();
  }

  function installGalaxyShader(material) {
    const prior=material.onBeforeCompile;
    material.onBeforeCompile=function(shader,renderer){
      prior?.call(this,shader,renderer);
      shader.uniforms.uAimGalaxyTime={value:0};
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uAimGalaxyTime;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec2 ag=gl_FragCoord.xy*0.012; float neb=0.5+0.5*sin(ag.x*2.1+sin(ag.y*1.7+uAimGalaxyTime)*2.0+uAimGalaxyTime*0.4); vec3 galaxy=mix(vec3(0.13,0.04,0.42),vec3(0.02,0.78,0.92),neb); float stars=pow(max(0.0,sin(ag.x*19.0+sin(ag.y*13.0))),18.0); diffuseColor.rgb=mix(diffuseColor.rgb,galaxy,0.78)+stars*0.55;');
      material.userData??={};material.userData.aimGalaxyShader=shader;
    };
    const previousKey=material.customProgramCacheKey?.bind(material);
    material.customProgramCacheKey=()=>`${previousKey?.()??''}|aim-galaxy-wire-v1`;
    material.needsUpdate=true;
  }

  function modelNames(object) {
    const names=[];let node=object;
    while(node&&names.length<5){if(node.name)names.push(String(node.name));node=node.parent;}
    return names.join(' ').toLowerCase();
  }

  function applyModelFeatures(stage) {
    const cfg=settings(),scene=stage?.scene,camera=stage?.camera;
    if(!scene?.traverse)return()=>{};
    const cameraPosition=cfg.thirdPerson&&camera?.position?.clone?camera.position.clone():null;
    if(cameraPosition&&typeof camera.translateZ==='function'){camera.translateZ(4.5);camera.updateMatrixWorld?.();}
    let count=0;const wanted=new Set();
    scene.traverse(object=>{
      if(!object?.isMesh)return;
      const data=object.userData??{},names=modelNames(object);
      const isLocal=data.isLocalPlayer===true||data.localPlayer===true||data.playerId!=null&&String(data.playerId)===String(packet?.player?.id)||/^(local|self|player|character)(?:$|[ _-])/.test(object.name?.toLowerCase?.()??'');
      const isViewModel=data.isViewModel===true||/(view.?model|first.?person|arms|hands|weapon|gun)/i.test(names);
      if(cfg.spinbot&&isLocal&&!isViewModel){if(!spinBases.has(object))spinBases.set(object,Number(object.rotation?.y)||0);if(object.rotation)object.rotation.y=spinBases.get(object)+performance.now()/1000*5.5;}
      if(cfg.wireframe&&(isLocal||isViewModel)&&object.material){
        wanted.add(object);count++;
        if(!originalMaterials.has(object)){
          originalMaterials.set(object,{material:object.material,onBeforeRender:object.onBeforeRender});
          const decorate=material=>{const clone=material.clone?.()??material;if(clone!==material){clone.wireframe=true;clone.emissive?.set?.('#3921a8');clone.emissiveIntensity=1.15;clone.toneMapped=false;installGalaxyShader(clone);}return clone;};
          object.material=Array.isArray(object.material)?object.material.map(decorate):decorate(object.material);
          object.onBeforeRender=function(renderer,scene,camera,geometry,material){const shader=material?.userData?.aimGalaxyShader;if(shader)shader.uniforms.uAimGalaxyTime.value=performance.now()/1000;};
        }
      } else if(!cfg.spinbot&&spinBases.has(object)){if(object.rotation)object.rotation.y=spinBases.get(object);spinBases.delete(object);}
    });
    for(const object of activeFxMeshes)if(!wanted.has(object)){
      const original=originalMaterials.get(object);if(original){object.material=original.material;object.onBeforeRender=original.onBeforeRender;originalMaterials.delete(object);}
      activeFxMeshes.delete(object);
    }
    for(const object of wanted)activeFxMeshes.add(object);
    diagnostic.modelFxTargets=count;
    return()=>{if(cameraPosition&&camera?.position){camera.position.copy(cameraPosition);camera.updateMatrixWorld?.();}};
  }

  window.__aimMatchCheatRender=applyModelFeatures;

  function draw(now) {
    if(disposed)return;
    rafId=requestAnimationFrame(draw);
    if(now-frameTime<1000/60)return;
    frameTime=now;
    const cfg=settings(),canvas=gameCanvas();
    diagnostic.canvas=!!canvas;
    if(!packet||now-receivedAt>600||!canvas){
      if(overlay)overlay.style.display='none';
      statusText=!canvas?'Training canvas not found — start a practice session.':'Waiting for live worker snapshots…';
      return;
    }
    const layer=ensureOverlay(),rect=canvas.getBoundingClientRect();
    if(!context||rect.width<2||rect.height<2){layer.style.display='none';statusText='Training canvas is present; waiting for a drawable frame.';return;}
    const dpr=Math.min(1.5,Math.max(1,window.devicePixelRatio||1));
    Object.assign(layer.style,{display:'block',left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`});
    const width=Math.max(1,Math.round(rect.width*dpr)),height=Math.max(1,Math.round(rect.height*dpr));
    if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
    context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,rect.width,rect.height);
    if(cfg.circle){
      const aimFov=Math.max(1,Math.min(90,Number(cfg.fov)||12))*Math.PI/180;
      const cameraFov=Math.max(25,Math.min(130,Number(packet.fov)||103))*Math.PI/360;
      const radius=Math.min(rect.width,rect.height)/2*Math.tan(aimFov)/Math.tan(cameraFov);
      context.beginPath();context.arc(rect.width/2,rect.height/2,Math.max(2,radius),0,Math.PI*2);
      context.strokeStyle=colorFor(cfg,'fov');context.lineWidth=1.5;context.stroke();
    }
    const targets=aliveTargets(packet);diagnostic.targets=targets.length;
    if(cfg.boxes||cfg.health||cfg.head||cfg.skeleton||cfg.tracers||cfg.names||cfg.distance)for(const actor of targets)drawActor(packet,actor,rect,cfg);
    if(cfg.offscreen)for(const actor of targets)if(actor.visible===true)drawOffscreenArrow(packet,actor,rect,cfg);
    if(cfg.pulse)drawTargetPulse(packet,rect,cfg);
    runAimAssist(packet,cfg);
    fireTriggerbot(packet,cfg,now);
    statusText=`ESP live · ${targets.length} target${targets.length===1?'':'s'} · aim ${cfg.aimEnabled?(cfg.aimKey==='None'?'AUTO':cfg.aimKey.replace('AltLeft','Left Alt')):'OFF'} · trigger ${cfg.triggerbot?'ON':'OFF'}`;
  }

  let aimHeld=false;
  window.addEventListener('aim-cheat-snapshot',event=>{
    const next=event.detail;
    if(!next?.player?.position||!Array.isArray(next.actors)){statusText='Worker connected but snapshot data is invalid.';return;}
    packet=next;receivedAt=performance.now();diagnostic.snapshots++;
  });
  window.addEventListener('aim-cheat-status',event=>{
    diagnostic.lastError=event.detail?.error??null;
    if(diagnostic.lastError)statusText=`Worker snapshot error: ${diagnostic.lastError}`;
  });
  window.addEventListener('aim-match-aimkey-change',()=>{aimHeld=false;lastAimTick=null;});
  window.addEventListener('keydown',event=>{
    if(editable(event.target))return;
    if(settings().aimKey!=='None'&&event.code===settings().aimKey)aimHeld=true;
  },true);
  window.addEventListener('keyup',event=>{if(event.code===settings().aimKey)aimHeld=false;},true);
  window.addEventListener('mousedown',event=>{if(settings().aimKey==='Mouse2'&&event.button===2)aimHeld=true;},true);
  window.addEventListener('mouseup',event=>{if(event.button===2)aimHeld=false;},true);
  window.addEventListener('contextmenu',event=>{if(settings().aimKey==='Mouse2'&&document.pointerLockElement)event.preventDefault();},true);
  window.addEventListener('blur',releaseTrigger);
  window.addEventListener('pagehide',releaseTrigger);
  if(document.addEventListener)document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)releaseTrigger();});

  window.__aimMatchCheatRuntime={
    status:()=>({text:statusText,...diagnostic,ageMs:packet?performance.now()-receivedAt:null,phase:packet?.phase??null}),
    snapshot:()=>packet,
    dispose:()=>{disposed=true;releaseTrigger();if(rafId)cancelAnimationFrame(rafId);overlay?.remove();overlay=null;context=null;},
  };
  requestAnimationFrame(draw);
})();

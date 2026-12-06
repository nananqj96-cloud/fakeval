// Local-only cosmetics, aim assistance, and fire controls for the embedded practice scene.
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
  let lastShotVisual=0,lastDamageVisual=0,damageText=null,lastKnownHealth=new Map();
  let playerSpeed=0,previousPlayerSample=null,lastPlayerDamageAt=0,playerHealth=null,combatKills=0,comboKills=0,lastKillAt=0;
  const enemyLife=new Map(),particles=Array.from({length:46},()=>({x:Math.random(),y:Math.random(),vx:(Math.random()-.5)*.0007,vy:.00025+Math.random()*.00075,size:.6+Math.random()*1.8,phase:Math.random()*Math.PI*2}));
  const originalMaterials=new WeakMap(),activeFxMeshes=new Set(),spinBases=new WeakMap(),originalCanvasFilters=new Map();

  const settings = () => window.__aimMatchCheats?.settings?.() ?? {};
  const gameCanvas = () => document.querySelector('canvas.al-stage-canvas');
  const editable = target => target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  const aliveTargets = data => (data?.actors ?? []).filter(actor =>
    actor && actor.alive !== false && actor.position && actor.isPlayer !== true &&
    (data.player?.id == null || actor.id !== data.player.id) && actor.team !== 'ALLY' &&
    (data.player?.team == null || actor.team !== data.player.team)
  );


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
    overlay.className='amh-visual-canvas';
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
    lastShotAt=now;lastShotVisual=now;triggerHeld=true;triggerCanvas=canvas;
    canvas.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,buttons:1}));
    // Independent failsafe: a dropped snapshot/frame still releases the synthetic press.
    triggerReleaseTimer=setTimeout(()=>{triggerReleaseTimer=0;releaseTrigger();},35);
  }

  function restoreCanvasFilters(keep=null){for(const [canvas,filter] of originalCanvasFilters){if(canvas!==keep){canvas.style.filter=filter;originalCanvasFilters.delete(canvas);}}}

  function trackSnapshot(data,now){
    const p=data?.player?.position;if(p&&[p.x,p.y,p.z].every(Number.isFinite)){
      if(previousPlayerSample){const dt=(now-previousPlayerSample.at)/1000,distance=Math.hypot(p.x-previousPlayerSample.x,p.y-previousPlayerSample.y,p.z-previousPlayerSample.z);playerSpeed=dt>.015&&dt<1&&distance/dt<30?distance/dt:0;}
      previousPlayerSample={x:p.x,y:p.y,z:p.z,at:now};
    }
    const health=Number(data?.player?.health);if(Number.isFinite(health)){if(playerHealth!=null&&health<playerHealth)lastPlayerDamageAt=now;playerHealth=health;}
    for(const actor of data?.actors??[]){if(!actor||actor.isPlayer===true||actor.id===data.player?.id||actor.team==='ALLY'||(data.player?.team!=null&&actor.team===data.player.team))continue;const key=String(actor.id??actor.templateId??actor.name),hp=Number(actor.health),prior=enemyLife.get(key),dead=actor.alive===false||(Number.isFinite(hp)&&hp<=0);if(prior&&!prior.dead&&dead){combatKills++;comboKills++;lastKillAt=now;}enemyLife.set(key,{dead,health:Number.isFinite(hp)?hp:prior?.health??null});}
    if(lastKillAt&&now-lastKillAt>5500)comboKills=0;
  }

  function drawCosmetics(data,rect,cfg,now){
    const cx=rect.width/2,cy=rect.height/2,color=cfg.reticleColor||'#f4f7ff';
    const playerHealth=Number(data.player?.health),low=Number.isFinite(playerHealth)&&playerHealth<=35;
    if(cfg.colorGradeEnabled){
      const filters={Warm:'sepia(.18) saturate(1.13)',Cool:'hue-rotate(12deg) saturate(.92)',Teal:'hue-rotate(145deg) saturate(.85)',Mono:'grayscale(1)'};
      const canvas=gameCanvas();restoreCanvasFilters(canvas);if(canvas){if(!originalCanvasFilters.has(canvas))originalCanvasFilters.set(canvas,canvas.style.filter||'');canvas.style.filter=`${originalCanvasFilters.get(canvas)} ${filters[cfg.colorGrade]||filters.Warm}`.trim();}
    }else restoreCanvasFilters();
    if(cfg.vignetteEnabled&&Number(cfg.vignette)>0){const alpha=Math.min(.85,Number(cfg.vignette)*(low&&cfg.lowHealthPulse?.7:1));const g=context.createRadialGradient(cx,cy,Math.min(rect.width,rect.height)*.2,cx,cy,Math.max(rect.width,rect.height)*.72);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${alpha})`);context.fillStyle=g;context.fillRect(0,0,rect.width,rect.height);}
    if(cfg.scanlines){context.fillStyle='rgba(0,0,0,.12)';for(let y=0;y<rect.height;y+=4)context.fillRect(0,y,rect.width,1);}
    if(cfg.lowHealthPulse&&low){const pulse=.06+.09*(.5+.5*Math.sin(now/155));context.fillStyle=`rgba(255,35,62,${pulse})`;context.fillRect(0,0,rect.width,rect.height);}
    if(cfg.hitFlash&&now-lastPlayerDamageAt<620){const t=1-(now-lastPlayerDamageAt)/620,g=context.createRadialGradient(cx,cy,Math.min(rect.width,rect.height)*.18,cx,cy,Math.max(rect.width,rect.height)*.75);g.addColorStop(0,'rgba(255,30,65,0)');g.addColorStop(1,`rgba(255,22,54,${.5*t})`);context.fillStyle=g;context.fillRect(0,0,rect.width,rect.height);}
    if(cfg.prismEdges){const strength=Math.max(.1,Math.min(.8,Number(cfg.prismStrength)||.4)),shift=2+Math.sin(now/180)*2;context.save();context.globalAlpha=strength;context.fillStyle='#ff2c74';context.fillRect(0,0,rect.width,3);context.fillRect(0,rect.height-3,rect.width,3);context.fillStyle='#1df5ff';context.fillRect(shift,3,2,rect.height-6);context.fillRect(rect.width-shift-2,3,2,rect.height-6);context.globalAlpha=strength*.4;for(let i=0;i<5;i++){const y=((now*.08+i*rect.height/5)%rect.height);context.fillStyle=i%2?'#ff42aa':'#31dfff';context.fillRect(0,y,rect.width,1);}context.restore();}
    if(cfg.vhsGlitch&&Math.random()<.22*(Number(cfg.glitchIntensity)||.4)){const intensity=Math.max(.1,Math.min(1,Number(cfg.glitchIntensity)||.4));context.save();context.globalAlpha=.18+.35*intensity;for(let i=0;i<2+Math.floor(intensity*4);i++){const y=Math.random()*rect.height,h=1+Math.random()*5,x=(Math.random()-.5)*rect.width*.12;context.fillStyle=i%2?'#13eaff':'#ff2b86';context.fillRect(x,y,rect.width*(.15+Math.random()*.75),h);}context.restore();}
    if(cfg.particleField){const palette=cfg.particleTheme==='Ember'?['#ff773d','#ffd27a']:cfg.particleTheme==='Ice'?['#61e7ff','#d5fbff']:['#73fff0','#aa8cff'];context.save();context.shadowBlur=8;for(const p of particles){p.y-=p.vy;p.x+=p.vx+Math.min(.0005,playerSpeed*.000012);if(p.y<-.02){p.y=1.02;p.x=Math.random();}if(p.x<-.02)p.x=1.02;if(p.x>1.02)p.x=-.02;const alpha=.18+.55*(.5+.5*Math.sin(now/460+p.phase));context.globalAlpha=alpha;context.fillStyle=palette[Math.floor((.5+.5*Math.sin(now/900+p.phase))*palette.length)%palette.length];context.shadowColor=context.fillStyle;context.beginPath();context.arc(p.x*rect.width,p.y*rect.height,p.size,0,Math.PI*2);context.fill();}context.restore();}
    if(cfg.velocityStreaks&&playerSpeed>1.5){context.save();context.strokeStyle='#a8f8ff';context.lineWidth=1;context.globalAlpha=Math.min(.38,(playerSpeed-1.5)*.035);const radius=Math.min(rect.width,rect.height);for(let i=0;i<34;i++){const a=i*Math.PI*2/34+now*.00012,inner=radius*(.35+(i%4)*.015),outer=inner+Math.min(32,playerSpeed*1.25)*(0.45+(i%5)*.13);context.beginPath();context.moveTo(cx+Math.cos(a)*inner,cy+Math.sin(a)*inner);context.lineTo(cx+Math.cos(a)*outer,cy+Math.sin(a)*outer);context.stroke();}context.restore();}
    if(cfg.shotShockwave&&now-lastShotVisual<430){const t=(now-lastShotVisual)/430,r=7+t*Math.min(rect.width,rect.height)*.14;context.save();context.globalAlpha=(1-t)*.72;context.strokeStyle='#ffcf79';context.lineWidth=2;context.beginPath();context.arc(cx,cy,r,0,Math.PI*2);context.stroke();context.strokeStyle='#66f5ff';context.lineWidth=1;context.beginPath();context.arc(cx,cy,r+5,0,Math.PI*2);context.stroke();context.restore();}
    if(cfg.hudFrame){const col=cfg.frameStyle==='Retrowave'?'#ff55c8':cfg.frameStyle==='Minimal'?'#d9e6ff':'#65efff',length=cfg.frameStyle==='Minimal'?24:44,inset=16;context.save();context.strokeStyle=col;context.lineWidth=2;context.shadowColor=col;context.shadowBlur=cfg.frameStyle==='Cyber'?9:3;for(const [x,y,sx,sy] of [[inset,inset,1,1],[rect.width-inset,inset,-1,1],[inset,rect.height-inset,1,-1],[rect.width-inset,rect.height-inset,-1,-1]]){context.beginPath();context.moveTo(x+sx*length,y);context.lineTo(x,y);context.lineTo(x,y+sy*length);context.stroke();}context.restore();}
    if(cfg.headingCompass){const yaw=Number(data.player?.yaw)||0,heading=((yaw*180/Math.PI)%360+360)%360,barW=Math.min(280,rect.width*.54),left=cx-barW/2,top=20;context.save();context.fillStyle='rgba(5,12,24,.58)';context.fillRect(left,top,barW,38);context.strokeStyle='rgba(107,233,255,.55)';context.strokeRect(left,top,barW,38);context.textAlign='center';context.textBaseline='middle';context.font='600 9px Inter,Arial,sans-serif';for(let i=-8;i<=8;i++){const x=cx+i*(barW/16),deg=((Math.round(heading/5)*5+i*5)%360+360)%360;context.strokeStyle=i===0?'#fff':'rgba(157,226,239,.7)';context.beginPath();context.moveTo(x,top+4);context.lineTo(x,top+(i%3===0?15:10));context.stroke();if(i%3===0){const names=['N','NE','E','SE','S','SW','W','NW'],index=Math.round(deg/45)%8;context.fillStyle=i===0?'#fff':'#9eb7c6';context.fillText(names[index],x,top+26);}}context.fillStyle='#77f4ff';context.beginPath();context.moveTo(cx-4,top);context.lineTo(cx+4,top);context.lineTo(cx,top+6);context.closePath();context.fill();context.restore();}
    if(cfg.speedometer){const left=18,top=rect.height-70;context.save();context.fillStyle='rgba(5,12,24,.68)';context.fillRect(left,top,145,50);context.strokeStyle='rgba(113,237,255,.48)';context.strokeRect(left,top,145,50);context.textAlign='left';context.textBaseline='middle';context.fillStyle='#75f5ff';context.font='700 10px Inter,Arial,sans-serif';context.fillText('MOTION',left+10,top+12);context.fillStyle='#f5fbff';context.font='700 17px Inter,Arial,sans-serif';context.fillText(`${playerSpeed.toFixed(1)} u/s`,left+10,top+32);context.textAlign='right';context.fillStyle='#97aab7';context.font='9px Inter,Arial,sans-serif';context.fillText(`ALT ${Number(data.player?.position?.y||0).toFixed(1)}`,left+135,top+13);context.restore();}
    if(cfg.killstreak&&comboKills>0&&now-lastKillAt<5500){const age=now-lastKillAt,alpha=Math.min(1,age/130,(5500-age)/500),x=rect.width-24,y=74;context.save();context.globalAlpha=Math.max(0,alpha);context.textAlign='right';context.textBaseline='middle';context.shadowColor='#ffb347';context.shadowBlur=16;context.fillStyle='#ffe29a';context.font='800 11px Inter,Arial,sans-serif';context.fillText(`ELIMINATION  ×${comboKills}`,x,y);context.shadowBlur=0;context.fillStyle='#aab8c9';context.font='9px Inter,Arial,sans-serif';context.fillText(`TOTAL ${combatKills}`,x,y+15);context.restore();}
    if(cfg.reticle){const size=Math.max(3,Number(cfg.reticleSize)||7),gap=Math.max(0,Number(cfg.reticleGap)||0),style=cfg.reticleStyle||'Cross';context.save();context.strokeStyle=color;context.fillStyle=color;context.lineWidth=2;context.shadowColor='#000';context.shadowBlur=2;
      const bloom=cfg.dynamicReticle?Math.max(0,1-(now-lastShotVisual)/260)*8:0,r=size+bloom;
      if(style==='Dot'){context.beginPath();context.arc(cx,cy,Math.max(1.5,size/3),0,Math.PI*2);context.fill();}
      else if(style==='Ring'){context.beginPath();context.arc(cx,cy,r+gap,0,Math.PI*2);context.stroke();}
      else if(style==='Diamond'){context.beginPath();context.moveTo(cx,cy-gap-r);context.lineTo(cx+r+gap,cy);context.lineTo(cx,cy+gap+r);context.lineTo(cx-r-gap,cy);context.closePath?.();context.stroke();}
      else{context.beginPath();context.moveTo(cx-gap-r,cy);context.lineTo(cx-gap,cy);context.moveTo(cx+gap,cy);context.lineTo(cx+gap+r,cy);context.moveTo(cx,cy-gap-r);context.lineTo(cx,cy-gap);context.moveTo(cx,cy+gap);context.lineTo(cx,cy+gap+r);context.stroke();}
      context.restore();}
    if(cfg.hitmarker&&now-lastDamageVisual<380){const t=1-(now-lastDamageVisual)/380,r=8+t*5;context.save();context.globalAlpha=Math.max(0,1-t);context.strokeStyle='#fff';context.lineWidth=2;context.beginPath();for(const sx of [-1,1])for(const sy of [-1,1]){context.moveTo(cx+sx*r,cy+sy*r);context.lineTo(cx+sx*(r+5),cy+sy*(r+5));}context.stroke();context.restore();}
    if(cfg.damageNumbers&&damageText&&now-damageText.at<900){context.save();context.globalAlpha=Math.max(0,1-(now-damageText.at)/900);context.font='700 18px Inter,Arial,sans-serif';context.textAlign='center';context.fillStyle='#ffdf65';context.strokeStyle='#101319';context.lineWidth=3;const y=cy-34-(now-damageText.at)*.025;context.strokeText?.(`-${damageText.amount}`,cx,y);context.fillText?.(`-${damageText.amount}`,cx,y);context.restore();}
  }

  function trackDamage(data,now){
    for(const actor of data?.actors??[]){if(!actor||actor.isPlayer===true||actor.id===data.player?.id||actor.team==='ALLY'||(data.player?.team!=null&&actor.team===data.player.team))continue;const key=String(actor.id??actor.templateId??actor.name),health=Number(actor.health);if(!Number.isFinite(health))continue;const previous=lastKnownHealth.get(key);if(previous!=null&&health<previous){const amount=Math.max(1,Math.round(previous-health));lastDamageVisual=now;damageText={amount,at:now};}lastKnownHealth.set(key,health);}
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
      restoreCanvasFilters();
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
    const targets=aliveTargets(packet);diagnostic.targets=targets.length;
    trackDamage(packet,now);drawCosmetics(packet,rect,cfg,now);
    runAimAssist(packet,cfg);
    fireTriggerbot(packet,cfg,now);
    statusText=`Ghostyy live · ${targets.length} simulation actors · aim ${cfg.aimEnabled?(cfg.aimKey==='None'?'AUTO':cfg.aimKey.replace('AltLeft','Left Alt')):'OFF'} · trigger ${cfg.triggerbot?'ON':'OFF'}`;
  }

  let aimHeld=false;
  window.addEventListener('aim-cheat-snapshot',event=>{
    const next=event.detail;
    if(!next?.player?.position||!Array.isArray(next.actors)){statusText='Worker connected but snapshot data is invalid.';return;}
    packet=next;receivedAt=performance.now();trackSnapshot(next,receivedAt);diagnostic.snapshots++;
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
  window.addEventListener('mousedown',event=>{if(event.button===0)lastShotVisual=performance.now();if(settings().aimKey==='Mouse2'&&event.button===2)aimHeld=true;},true);
  window.addEventListener('mouseup',event=>{if(event.button===2)aimHeld=false;},true);
  window.addEventListener('contextmenu',event=>{if(settings().aimKey==='Mouse2'&&document.pointerLockElement)event.preventDefault();},true);
  window.addEventListener('blur',releaseTrigger);
  window.addEventListener('pagehide',releaseTrigger);
  if(document.addEventListener)document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)releaseTrigger();});

  window.__aimMatchCheatRuntime={
    status:()=>({text:statusText,...diagnostic,ageMs:packet?performance.now()-receivedAt:null,phase:packet?.phase??null}),
    snapshot:()=>packet,
    dispose:()=>{disposed=true;releaseTrigger();restoreCanvasFilters();if(rafId)cancelAnimationFrame(rafId);overlay?.remove();overlay=null;context=null;},
  };
  requestAnimationFrame(draw);
})();

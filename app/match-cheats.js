// Local training visual, aim-assist, and shot controls.
(() => {
  if (window.__aimMatchCheats) return;
  const storageKey='aim-match-cheats-v3';
  const defaults={
    reticle:true,dynamicReticle:true,hitmarker:true,damageNumbers:false,viewmodelGlow:false,viewmodelTint:false,colorGradeEnabled:false,vignetteEnabled:false,scanlines:false,lowHealthPulse:false,
    prismEdges:false,vhsGlitch:false,particleField:true,velocityStreaks:false,headingCompass:true,speedometer:true,hitFlash:true,killstreak:true,shotShockwave:true,hudFrame:true,
    reticleStyle:'Cross',reticleSize:7,reticleGap:4,reticleColor:'#f4f7ff',viewmodelColor:'#a78bfa',colorGrade:'Warm',vignette:0.35,prismStrength:0.4,glitchIntensity:0.4,particleTheme:'Aurora',frameStyle:'Cyber',
    aimEnabled:true,silentAim:false,autoShot:false,triggerbot:false,triggerTolerance:0.45,triggerDelay:120,
    mode:'Smooth',smooth:6,fov:12,aimKey:'None',
    thirdPerson:false,spinbot:false,wireframe:false,
    colors:{},rainbow:{},
    uiPosition:null,
  };
  let cfg;
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
    cfg={...defaults,...saved,colors:{...defaults.colors,...saved.colors},rainbow:{...defaults.rainbow,...saved.rainbow}};
  } catch { cfg=structuredClone(defaults); }
  let menu=null,statusTimer=0,nativeFallbackTimer=0,lastDomInsertAt=-Infinity;
  const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(cfg));}catch{}};
  const isInsert=e=>e.code==='Insert'||e.key==='Insert'||e.keyCode===45||e.which===45;
  const canToggleFrom=target=>!target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  function refreshStatus(){
    if(!menu?.isConnected)return;
    const node=menu.querySelector('[data-cheat-status]');
    if(!node)return;
    const status=window.__aimMatchCheatRuntime?.status?.();
    node.textContent=status?.text??'Cheat runtime loaded · waiting for training scene…';
    if(node.dataset)node.dataset.state=status?.snapshots?'connected':'waiting';
  }
  function close(){
    if(statusTimer){clearInterval(statusTimer);statusTimer=0;}
    menu?.remove();menu=null;
  }
  function open(){
    if(menu?.isConnected)return;
    menu=document.createElement('aside');menu.className='amh-cheats';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Ghostyy control panel');
    menu.innerHTML='<header class="amc-titlebar"><div><small>GHOSTYY · INSERT</small><b>GHOSTYY</b></div><button type="button" aria-label="Close">×</button></header><div class="amc-status" data-cheat-status>Waiting for the game scene…</div><nav class="amc-tabs" role="tablist"><button type="button" class="is-active" data-tab="visuals">Visuals</button><button type="button" data-tab="aim">Aim</button><button type="button" data-tab="player">Player</button><button type="button" data-tab="style">Style</button></nav><div class="amc-pages"><section data-page="visuals" class="amc-page is-active"><h3>20 COSMETIC FEATURES</h3><div class="amc-toggles"></div><div class="amc-colors"></div><p>No target overlays. Twenty animated HUD, screen, feedback, and local-view cosmetics — tuned for a vivid Ghostyy look.</p></section><section data-page="aim" class="amc-page"><h3>AIM ASSIST</h3><label class="amc-check">Enable aim assist<input type="checkbox" data-key="aimEnabled"></label><label class="amc-check">Silent aim · redirect shots only<input type="checkbox" data-key="silentAim"></label><label>Mode<select data-key="mode"><option>Smooth</option><option>Snappy</option></select></label><label>Smoothness <output data-out="smooth"></output><input type="range" data-key="smooth" min="1" max="20"></label><label>Aim FOV <output data-out="fov"></output><input type="range" data-key="fov" min="1" max="90"></label><label>Aim activation<select data-key="aimKey"><option value="None">Automatic</option><option value="AltLeft">Hold Left Alt</option><option value="Mouse2">Hold right mouse</option><option value="ShiftLeft">Hold Left Shift</option><option value="KeyX">Hold X</option></select></label><h3>FIRE CONTROL</h3><label class="amc-check">Triggerbot · crosshair target<input type="checkbox" data-key="triggerbot"></label><label class="amc-check">Auto shot · requires silent aim<input type="checkbox" data-key="autoShot"></label><label>Headshot tolerance <output data-out="triggerTolerance"></output><input type="range" data-key="triggerTolerance" min="0.1" max="2" step="0.05"></label><label>Shot interval <output data-out="triggerDelay"></output><input type="range" data-key="triggerDelay" min="70" max="500" step="10"></label><p>Auto shot clicks at the selected interval when a visible enemy is on screen. It is active only with silent aim enabled; shots are redirected without moving your view.</p></section><section data-page="player" class="amc-page"><h3>LOCAL VIEW</h3><label class="amc-check">Third-person view<input type="checkbox" data-key="thirdPerson"></label><label class="amc-check">Spinbot · rotate model only<input type="checkbox" data-key="spinbot"></label><h3>MODEL FX</h3><label class="amc-check">Galaxy wireframe · local model / viewmodel<input type="checkbox" data-key="wireframe"></label><p>Model rotation affects the rendered character only; it does not steer the camera.</p></section><section data-page="style" class="amc-page"><h3>INTERFACE</h3><p>Drag the title bar to move this panel. Your panel position and settings are saved on this device.</p><button type="button" class="amc-reset">Reset panel position</button><h3>STATUS</h3><p>Settings take effect immediately and are saved on this device.</p></section></div><small class="amc-resume-hint">Close this panel, then click the game to resume mouse look.</small>';
    menu.querySelector('.amc-toggles').innerHTML=[['reticle','Custom reticle'],['dynamicReticle','Shot bloom'],['hitmarker','Hitmarker'],['damageNumbers','Floating damage numbers'],['viewmodelGlow','Weapon glow'],['viewmodelTint','Weapon tint'],['colorGradeEnabled','Color grade'],['vignetteEnabled','Vignette'],['scanlines','Scanlines'],['lowHealthPulse','Low-health pulse'],['prismEdges','Prism edges'],['vhsGlitch','VHS glitch bursts'],['particleField','Ambient particles'],['velocityStreaks','Velocity streaks'],['headingCompass','Heading compass'],['speedometer','Speedometer HUD'],['hitFlash','Damage flash'],['killstreak','Elimination streak'],['shotShockwave','Shot shockwave'],['hudFrame','Cyber HUD frame']].map(([key,label])=>`<label class="amc-check">${label}<input type="checkbox" data-key="${key}"></label>`).join('');
    menu.querySelector('.amc-colors').innerHTML='<h3>LOOK & FEEL</h3><label>Reticle style<select data-key="reticleStyle"><option>Cross</option><option>Dot</option><option>Ring</option><option>Diamond</option></select></label><label>Reticle color<input type="color" data-key="reticleColor"></label><label>Reticle size <output data-out="reticleSize"></output><input type="range" data-key="reticleSize" min="3" max="18" step="1"></label><label>Reticle gap <output data-out="reticleGap"></output><input type="range" data-key="reticleGap" min="0" max="12" step="1"></label><label>Color-grade preset<select data-key="colorGrade"><option>Warm</option><option>Cool</option><option>Teal</option><option>Mono</option></select></label><label>Vignette strength <output data-out="vignette"></output><input type="range" data-key="vignette" min="0" max="0.8" step="0.05"></label><label>Viewmodel color<input type="color" data-key="viewmodelColor"></label><label>Prism intensity <output data-out="prismStrength"></output><input type="range" data-key="prismStrength" min="0.1" max="0.8" step="0.05"></label><label>Glitch intensity <output data-out="glitchIntensity"></output><input type="range" data-key="glitchIntensity" min="0.1" max="1" step="0.05"></label><label>Particle palette<select data-key="particleTheme"><option>Aurora</option><option>Ember</option><option>Ice</option></select></label><label>Frame style<select data-key="frameStyle"><option>Cyber</option><option>Minimal</option><option>Retrowave</option></select></label>';
    menu.querySelector('.amc-titlebar button').onclick=close;
    menu.querySelectorAll('[data-key]').forEach(input=>{if(input.type==='checkbox')input.checked=!!cfg[input.dataset.key];else input.value=cfg[input.dataset.key];});
    menu.querySelectorAll('[data-out]').forEach(output=>output.textContent=cfg[output.dataset.out]);
    menu.querySelectorAll('[data-color]').forEach(input=>input.value=cfg.colors[input.dataset.color]);
    menu.querySelectorAll('[data-rainbow]').forEach(input=>input.checked=cfg.rainbow[input.dataset.rainbow]);
    menu.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>selectTab(button.dataset.tab)));
    menu.querySelector('.amc-reset').onclick=()=>{cfg.uiPosition=null;save();menu.style.left='';menu.style.top='';menu.style.right='';menu.style.transform='';};
    const update=event=>{
      const input=event.target;
      if(input.dataset.key){const key=input.dataset.key;cfg[key]=input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value;if(key==='aimKey')window.dispatchEvent(new CustomEvent('aim-match-aimkey-change',{detail:cfg[key]}));const output=menu?.querySelector(`[data-out="${key}"]`);if(output)output.textContent=cfg[key];}
      else if(input.dataset.color)cfg.colors[input.dataset.color]=input.value;
      else if(input.dataset.rainbow)cfg.rainbow[input.dataset.rainbow]=input.checked;
      save();refreshStatus();
    };
    menu.addEventListener('input',update);menu.addEventListener('change',event=>{if(event.target.matches('select'))update(event);});
    document.body.appendChild(menu);
    if(cfg.uiPosition){menu.style.left=`${cfg.uiPosition.x}px`;menu.style.top=`${cfg.uiPosition.y}px`;menu.style.transform='none';}
    installDrag(menu);
    refreshStatus();statusTimer=setInterval(refreshStatus,300);
    if(document.pointerLockElement)document.exitPointerLock?.();
  }
  function selectTab(name){if(!menu)return;menu.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('is-active',b.dataset.tab===name));menu.querySelectorAll('[data-page]').forEach(p=>p.classList.toggle('is-active',p.dataset.page===name));}
  function installDrag(root){
    const bar=root.querySelector('.amc-titlebar');if(!bar?.addEventListener)return;let drag=null;
    bar.addEventListener('pointerdown',event=>{if(event.target.closest('button'))return;const rect=root.getBoundingClientRect();drag={x:event.clientX-rect.left,y:event.clientY-rect.top};bar.setPointerCapture?.(event.pointerId);root.style.transform='none';});
    bar.addEventListener('pointermove',event=>{if(!drag)return;const x=Math.max(0,Math.min(innerWidth-root.offsetWidth,event.clientX-drag.x)),y=Math.max(0,Math.min(innerHeight-60,event.clientY-drag.y));root.style.left=`${x}px`;root.style.top=`${y}px`;cfg.uiPosition={x,y};save();});
    const end=()=>{drag=null;};bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);
  }
  function toggle(){if(menu?.isConnected)close();else open();}
  function onDomKeydown(event){if(!isInsert(event))return;lastDomInsertAt=performance.now();if(event.repeat||!canToggleFrom(event.target))return;event.preventDefault();event.stopImmediatePropagation();toggle();}
  window.addEventListener('keydown',onDomKeydown,true);
  window.__aimDesktop?.matchCheats?.onToggle?.(()=>{clearTimeout(nativeFallbackTimer);nativeFallbackTimer=setTimeout(()=>{nativeFallbackTimer=0;if(performance.now()-lastDomInsertAt<250||!canToggleFrom(document.activeElement))return;toggle();},80);});
  window.__aimMatchCheats={open,close,toggle,settings:()=>cfg};
})();

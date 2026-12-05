// Training ESP, aim-assist, and triggerbot controls.
(() => {
  if (window.__aimMatchCheats) return;
  const storageKey='aim-match-cheats-v3';
  const defaults={
    head:true,skeleton:true,health:true,boxes:true,
    aimEnabled:true,silentAim:false,triggerbot:false,triggerTolerance:0.45,triggerDelay:120,
    mode:'Smooth',smooth:6,fov:12,circle:true,aimKey:'None',
    colors:{head:'#ff4655',skeleton:'#ff4655',health:'#67e8a5',boxes:'#ff4655',fov:'#ff4655'},
    rainbow:{head:false,skeleton:false,health:false,boxes:false,fov:false},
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
    menu=document.createElement('aside');menu.className='amh-cheats';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Training ESP and aim assist');
    menu.innerHTML='<header><b>INSERT · TRAINING CHEATS</b><button type="button" aria-label="Close">×</button></header><small>LOCAL TRAINING ONLY</small><div class="amc-status" data-cheat-status>Waiting for training scene…</div><h3>ENEMY ESP</h3><div class="amc-toggles"></div><h3>AIM ASSIST</h3><label class="amc-check">Enable aim assist<input type="checkbox" data-key="aimEnabled"></label><label class="amc-check">Silent aim · redirect shots only<input type="checkbox" data-key="silentAim"></label><label>Mode<select data-key="mode"><option>Smooth</option><option>Snappy</option></select></label><label>Smoothness <output data-out="smooth"></output><input type="range" data-key="smooth" min="1" max="20"></label><label>Aim FOV <output data-out="fov"></output><input type="range" data-key="fov" min="1" max="90"></label><label class="amc-check">FOV circle<input type="checkbox" data-key="circle"></label><label>Aim activation<select data-key="aimKey"><option value="None">Automatic</option><option value="AltLeft">Hold Left Alt</option><option value="Mouse2">Hold right mouse</option><option value="ShiftLeft">Hold Left Shift</option><option value="KeyX">Hold X</option></select></label><h3>TRIGGERBOT</h3><label class="amc-check">Fire when target is under crosshair<input type="checkbox" data-key="triggerbot"></label><label>Headshot accuracy <output data-out="triggerTolerance"></output><input type="range" data-key="triggerTolerance" min="0.1" max="2" step="0.05"></label><label>Shot interval <output data-out="triggerDelay"></output><input type="range" data-key="triggerDelay" min="70" max="500" step="10"></label><h3>PER-OVERLAY COLORS</h3><div class="amc-colors"></div><p>Aim assist requires the in-game mouse to be locked (click the training canvas). Snappy mode uses a fast eased flick, not an instant snap. Silent aim redirects the shot to the visible enemy nearest the crosshair without moving your view. Triggerbot makes individual headshot clicks at the selected shot interval while the target stays in the accuracy window.</p><small class="amc-resume-hint">Close this panel, then click the game to resume mouse look.</small>';
    menu.querySelector('.amc-toggles').innerHTML=[['head','Head circles'],['skeleton','Skeletons'],['health','Health bars'],['boxes','2D boxes']].map(([key,label])=>`<label class="amc-check">${label}<input type="checkbox" data-key="${key}"></label>`).join('');
    menu.querySelector('.amc-colors').innerHTML=[['head','Head'],['skeleton','Skeleton'],['health','Health'],['boxes','Boxes'],['fov','FOV ring']].map(([key,label])=>`<label>${label}<span class="amc-color-pair"><input type="color" data-color="${key}"><span>Rainbow</span><input type="checkbox" data-rainbow="${key}"></span></label>`).join('');
    menu.querySelector('header button').onclick=close;
    menu.querySelectorAll('[data-key]').forEach(input=>{
      if(input.type==='checkbox')input.checked=!!cfg[input.dataset.key];
      else input.value=cfg[input.dataset.key];
    });
    menu.querySelectorAll('[data-out]').forEach(output=>output.textContent=cfg[output.dataset.out]);
    menu.querySelectorAll('[data-color]').forEach(input=>input.value=cfg.colors[input.dataset.color]);
    menu.querySelectorAll('[data-rainbow]').forEach(input=>input.checked=cfg.rainbow[input.dataset.rainbow]);
    const update=event=>{
      const input=event.target;
      if(input.dataset.key){
        const key=input.dataset.key;
        cfg[key]=input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value;
        if(key==='aimKey')window.dispatchEvent(new CustomEvent('aim-match-aimkey-change',{detail:cfg[key]}));
        const output=menu?.querySelector(`[data-out="${key}"]`);if(output)output.textContent=cfg[key];
      }else if(input.dataset.color)cfg.colors[input.dataset.color]=input.value;
      else if(input.dataset.rainbow)cfg.rainbow[input.dataset.rainbow]=input.checked;
      save();refreshStatus();
    };
    menu.addEventListener('input',update);
    menu.addEventListener('change',event=>{if(event.target.matches('select'))update(event);});
    document.body.appendChild(menu);
    refreshStatus();statusTimer=setInterval(refreshStatus,300);
    if(document.pointerLockElement)document.exitPointerLock?.();
  }
  function toggle(){if(menu?.isConnected)close();else open();}
  function onDomKeydown(event){
    if(!isInsert(event))return;
    lastDomInsertAt=performance.now();
    if(event.repeat||!canToggleFrom(event.target))return;
    event.preventDefault();event.stopImmediatePropagation();toggle();
  }
  window.addEventListener('keydown',onDomKeydown,true);
  window.__aimDesktop?.matchCheats?.onToggle?.(()=>{
    clearTimeout(nativeFallbackTimer);
    nativeFallbackTimer=setTimeout(()=>{
      nativeFallbackTimer=0;
      if(performance.now()-lastDomInsertAt<250||!canToggleFrom(document.activeElement))return;
      toggle();
    },80);
  });
  window.__aimMatchCheats={open,close,toggle,settings:()=>cfg};
})();

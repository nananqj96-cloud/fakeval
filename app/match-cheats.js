// Match ESP and aim-assist controls. The match runtime consumes these values while drawing and steering the real game input.
(() => {
  if (window.__aimMatchCheats) return;
  const key = 'aim-match-cheats-v2';
  const defaults = { head:true, skeleton:true, health:true, boxes:true, mode:'Smooth', smooth:6, fov:90, circle:true, aimKey:'AltLeft', colors:{head:'#ff4655',skeleton:'#ff4655',health:'#67e8a5',boxes:'#ff4655',fov:'#ff4655'}, rainbow:{head:false,skeleton:false,health:false,boxes:false,fov:false} };
  let cfg; try { const old=JSON.parse(localStorage.getItem(key)||'{}'); cfg={...defaults,...old,colors:{...defaults.colors,...old.colors},rainbow:{...defaults.rainbow,...old.rainbow}}; } catch { cfg=structuredClone(defaults); }
  let menu=null;
  const save=()=>localStorage.setItem(key,JSON.stringify(cfg));
  function open(){
    if(menu?.isConnected){menu.remove();menu=null;return;}
    menu=document.createElement('aside');menu.className='amh-cheats';
    menu.innerHTML='<header><b>INSERT · MATCH OVERLAYS</b><button aria-label="Close">×</button></header><small>APPLIED TO THE LIVE 3D MATCH</small><h3>ENEMY ESP</h3><div class="amc-toggles"></div><h3>AIM ASSIST</h3><label>Mode<select data-key="mode"><option>Snappy</option><option>Smooth</option></select></label><label>Smoothness <output data-out="smooth"></output><input type="range" data-key="smooth" min="1" max="20"></label><label>FOV <output data-out="fov"></output><input type="range" data-key="fov" min="10" max="180"></label><label class="amc-check">FOV circle<input type="checkbox" data-key="circle"></label><label>Aim key<select data-key="aimKey"><option value="AltLeft">Left Alt</option><option value="Mouse2">Right mouse</option><option value="ShiftLeft">Left Shift</option><option value="KeyX">X</option><option value="None">None · automatic</option></select></label><h3>PER-OVERLAY COLORS</h3><div class="amc-colors"></div><p>Hold your selected aim key to target the nearest enemy head inside the FOV. Choose None to aim continuously whenever an enemy head is inside the circle.</p>';
    menu.querySelector('.amc-toggles').innerHTML=[['head','Head circles'],['skeleton','Skeletons'],['health','Health bars'],['boxes','2D boxes']].map(([k,label])=>`<label class="amc-check">${label}<input type="checkbox" data-key="${k}"></label>`).join('');
    menu.querySelector('.amc-colors').innerHTML=[['head','Head'],['skeleton','Skeleton'],['health','Health'],['boxes','Boxes'],['fov','FOV ring']].map(([k,label])=>`<label>${label}<span class="amc-color-pair"><input type="color" data-color="${k}"><span>Rainbow</span><input type="checkbox" data-rainbow="${k}"></span></label>`).join('');
    menu.querySelector('header button').onclick=()=>{menu.remove();menu=null;};
    menu.querySelectorAll('[data-key]').forEach(i=>{i.type==='checkbox'?i.checked=!!cfg[i.dataset.key]:i.value=cfg[i.dataset.key]});
    menu.querySelectorAll('[data-out]').forEach(o=>o.textContent=cfg[o.dataset.out]);
    menu.querySelectorAll('[data-color]').forEach(i=>i.value=cfg.colors[i.dataset.color]);
    menu.querySelectorAll('[data-rainbow]').forEach(i=>i.checked=cfg.rainbow[i.dataset.rainbow]);
    const update=e=>{const i=e.target;if(i.dataset.key){const k=i.dataset.key;cfg[k]=i.type==='checkbox'?i.checked:i.type==='range'?Number(i.value):i.value;if(k==='aimKey')dispatchEvent(new CustomEvent('aim-match-aimkey-change',{detail:cfg[k]}));const out=menu.querySelector(`[data-out="${k}"]`);if(out)out.textContent=cfg[k];}else if(i.dataset.color)cfg.colors[i.dataset.color]=i.value;else if(i.dataset.rainbow)cfg.rainbow[i.dataset.rainbow]=i.checked;save();};
    menu.addEventListener('input',update);menu.addEventListener('change',e=>{if(e.target.matches('select'))update(e);});
    document.body.appendChild(menu);
  }
  addEventListener('keydown',e=>{if(e.code==='Insert'&&!/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName||'')){e.preventDefault();open();}},true);
  window.__aimMatchCheats={open,settings:()=>cfg,close:()=>{menu?.remove();menu=null;}};
})();

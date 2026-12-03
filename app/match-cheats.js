// Match-only overlay controls. Settings persist locally; the FOV ring is rendered in screen space.
(() => {
  if (window.__aimMatchCheats) return;
  const KEY = 'aim-match-cheats-v1';
  const defaults = { head:true, skeleton:true, health:true, boxes:true, mode:'Smooth', smooth:6, fov:90, circle:true, color:'#ff4655', rainbow:false };
  let cfg; try { cfg = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cfg = { ...defaults }; }
  let menu = null, ring = null;
  const save = () => { localStorage.setItem(KEY, JSON.stringify(cfg)); renderRing(); };
  function renderRing() {
    if (!cfg.circle || !window.__aimMatchRuntime?.state.active) { ring?.remove(); ring=null; return; }
    if (!ring) { ring=document.createElement('div'); ring.className='amh-fov'; document.body.appendChild(ring); }
    const size=Math.max(20,Math.min(600,Number(cfg.fov)*4)); ring.style.width=size+'px';ring.style.height=size+'px';ring.style.borderColor=cfg.rainbow?'hsl('+((Date.now()/35)%360)+' 100% 65%)':cfg.color;
  }
  function open() {
    if (menu?.isConnected) { menu.remove(); menu=null; return; }
    menu=document.createElement('aside'); menu.className='amh-cheats';
    menu.innerHTML='<header><b>INSERT MENU</b><button aria-label="Close">×</button></header><small>LOCAL PRACTICE VISUALS · SETTINGS SAVE ON THIS DEVICE</small><h3>ENEMY OVERLAYS</h3><div class="amc-toggles"></div><h3>AIM SETTINGS</h3><label>Mode<select data-key="mode"><option>Snappy</option><option>Smooth</option></select></label><label>Smoothness <output data-out="smooth"></output><input type="range" data-key="smooth" min="1" max="20" value="6"></label><label>FOV <output data-out="fov"></output><input type="range" data-key="fov" min="20" max="180" value="90"></label><label class="amc-check">FOV circle<input type="checkbox" data-key="circle"></label><h3>COLORS</h3><label>Overlay color<input type="color" data-key="color"></label><label class="amc-check">Rainbow color<input type="checkbox" data-key="rainbow"></label><p>Insert opens/closes this panel. The FOV circle is a visual guide and does not move the in-game aim.</p>';
    const toggles=[['head','Head circles'],['skeleton','Skeletons'],['health','Health'],['boxes','Boxes']];
    menu.querySelector('.amc-toggles').innerHTML=toggles.map(([key,title])=>`<label class="amc-check">${title}<input type="checkbox" data-key="${key}"></label>`).join('');
    menu.querySelector('header button').onclick=()=>{menu.remove();menu=null;};
    menu.querySelectorAll('[data-key]').forEach(input=>{const k=input.dataset.key;if(input.type==='checkbox')input.checked=!!cfg[k];else input.value=cfg[k];});
    menu.querySelectorAll('[data-out]').forEach(out=>out.textContent=cfg[out.dataset.out]);
    menu.addEventListener('input',e=>{const input=e.target,k=input.dataset.key;if(!k)return;cfg[k]=input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value;const out=menu.querySelector(`[data-out="${k}"]`);if(out)out.textContent=cfg[k];save();});
    document.body.appendChild(menu);
  }
  addEventListener('keydown',e=>{if(e.code==='Insert'&&window.__aimMatchRuntime?.state.active){e.preventDefault();open();}},true);
  const timer=setInterval(()=>{if(window.__aimMatchRuntime?.state.active)renderRing();else{ring?.remove();ring=null;menu?.remove();menu=null;}},300);
  window.__aimMatchCheats={open,settings:()=>({...cfg}),dispose:()=>{clearInterval(timer);ring?.remove();menu?.remove();}};
})();

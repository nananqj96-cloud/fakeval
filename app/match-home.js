// Valorant-inspired front door for the existing open-aim lobby. It never replaces the lobby or game.
(() => {
  if (window.__aimMatchHome) return;
  let card = null;
  function close() { card?.remove(); card=null; }
  function dismissHome() { try { sessionStorage.setItem('aim-home-dismissed', '1'); } catch {} }
  function show() {
    if (card?.isConnected) return;
    card=document.createElement('section');card.className='amh-home';card.setAttribute('aria-label','OpenVaim home');
    card.innerHTML='<div class="amh-home-brand"><span class="amh-mark">V</span><span>OPEN<span>VAIM</span><i>TACTICAL TRAINING</i></span><button class="amh-home-x" aria-label="Close home">×</button></div><div class="amh-home-copy"><small>5v5 · ASCENT · OFFLINE</small><h1>YOUR NEXT<br><em>ROUND</em> STARTS HERE.</h1><p>Enter a 3D tactical match on Ascent, or equip a look from your existing collection.</p><div class="amh-home-actions"><button class="amh-home-play"><b>▶</b> PLAY MATCH <span>5V5</span></button><button class="amh-home-inventory">▣ &nbsp; INVENTORY</button></div></div><div class="amh-home-footer"><span>OPEN-AIM 3D ENGINE</span><span>AScent · 5 ALLIES / 5 ENEMIES</span></div>';
    card.querySelector('.amh-home-x').onclick=()=>{dismissHome();close();};
    card.querySelector('.amh-home-play').onclick=()=>{dismissHome();close();window.__aimMatchMode?.play(document.querySelector('.es-bar-match'));};
    card.querySelector('.amh-home-inventory').onclick=()=>{dismissHome();close();window.__aimOpenCollection?.();};
    document.body.appendChild(card);
  }
  // Show only when the lobby is ready; game sessions are never covered.
  const observer=new MutationObserver(()=>{
    if(document.querySelector('.al-stage-canvas, canvas.al-stage-canvas')) { close(); return; }
    if(document.querySelector('.hall-topnav')&&!sessionStorage.getItem('aim-home-dismissed')) show();
  });
  observer.observe(document.documentElement,{childList:true,subtree:true});
  window.__aimMatchHome={show,close,dismiss:()=>{sessionStorage.setItem('aim-home-dismissed','1');close();}};
})();

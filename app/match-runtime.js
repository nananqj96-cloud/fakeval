// Tactical match HUD and round/objective state for the Ascent 5v5 mode.
// The 3D scene, map collision and bot actors remain owned by open-aim.
(() => {
  if (window.__aimMatchRuntime) return;
  const ROUND_SECONDS = 100, BUY_SECONDS = 20, SPIKE_SECONDS = 45;
  const state = { active: false, round: 1, attack: true, score: [0, 0], credits: 800, phase: 'buy', left: BUY_SECONDS, planted: false, spikeLeft: SPIKE_SECONDS, held: 0, holdStart: 0, timer: 0, el: null, purchases: new Set(), loadout: [] };
  const STORE = [['Vandal', 2900, 'RIFLE'], ['Phantom', 2900, 'RIFLE'], ['Guardian', 2250, 'RIFLE'], ['Operator', 4700, 'SNIPER'], ['Light Shields', 400, 'ARMOR'], ['Heavy Shields', 1000, 'ARMOR'], ['Spike', 0, 'OBJECTIVE']];
  const fmt = n => `${Math.floor(n / 60)}:${String(Math.max(0, Math.ceil(n % 60))).padStart(2, '0')}`;
  function mount() {
    if (state.el?.isConnected) return state.el;
    const el = document.createElement('section'); el.className = 'aim-match-hud'; el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="amh-top"><span class="amh-map">ASCENT <i>·</i> COMPETITIVE</span><strong class="amh-clock">00:20</strong><span class="amh-round">ROUND 01</span></div><div class="amh-score"><b class="amh-allies">0</b><span>—</span><b class="amh-enemies">0</b></div><div class="amh-objective"><strong class="amh-phase">BUY PHASE</strong><span class="amh-hint">Prepare your loadout</span></div><button class="amh-action" type="button">OPEN BUY MENU <kbd>B</kbd></button><div class="amh-progress"><i></i></div>';
    document.body.appendChild(el); state.el = el;
    el.querySelector('.amh-action').addEventListener('click', () => window.__aimMatchRuntime?.openBuy?.());
    return el;
  }
  function paint() {
    const el = mount(); el.querySelector('.amh-clock').textContent = state.phase === 'spike' ? fmt(state.spikeLeft) : fmt(state.left);
    el.querySelector('.amh-round').textContent = `ROUND ${String(state.round).padStart(2, '0')} · ${state.attack ? 'ATTACK' : 'DEFEND'}`;
    el.querySelector('.amh-allies').textContent = state.score[0]; el.querySelector('.amh-enemies').textContent = state.score[1];
    const phase = { buy: ['BUY PHASE', 'Choose a weapon before the barriers drop'], live: [state.attack ? 'ATTACKERS · PLANT THE SPIKE' : 'DEFENDERS · HOLD THE SITE', state.attack ? 'Reach a site and hold E to plant' : 'Stop the attackers; hold E near the Spike to defuse'], spike: ['SPIKE PLANTED', 'Defuse before detonation'], result: ['ROUND COMPLETE', state.result || ''] }[state.phase];
    el.querySelector('.amh-phase').textContent = phase[0]; el.querySelector('.amh-hint').textContent = phase[1];
    el.querySelector('.amh-action').hidden = state.phase !== 'buy';
    el.querySelector('.amh-action').innerHTML = `OPEN BUY MENU <kbd>B</kbd> <span>${state.credits} CR</span>`;
    el.querySelector('.amh-progress').classList.toggle('is-planted', state.phase === 'spike');
  }
  function openBuy() {
    if (!state.active || state.phase !== 'buy') return;
    let panel = document.querySelector('.amh-store');
    if (!panel) {
      panel = document.createElement('aside'); panel.className = 'amh-store';
      panel.innerHTML = '<header><div><small>ASCENT · BUY PHASE</small><h2>ARSENAL</h2></div><b class="amh-wallet"></b><button class="amh-close" aria-label="Close">×</button></header><div class="amh-stock"></div><footer>Purchases are per-round. Selected gear is recorded in this match loadout.</footer>';
      panel.querySelector('.amh-close').onclick = () => panel.remove();
      document.body.appendChild(panel);
    }
    panel.querySelector('.amh-wallet').textContent = `${state.credits} CR`;
    panel.querySelector('.amh-stock').innerHTML = STORE.map(([name,cost,kind]) => {
      const owned = state.purchases.has(name); return `<button class="amh-item ${owned?'is-owned':''}" data-name="${name}"><span class="amh-kind">${kind}</span><strong>${name}</strong><b>${cost ? `${cost} CR` : 'FREE'}</b><i>${owned?'PURCHASED':state.credits < cost?'NOT ENOUGH CREDITS':'BUY'}</i></button>`;
    }).join('');
    panel.querySelectorAll('.amh-item').forEach(button => button.onclick = () => {
      const item = STORE.find(row => row[0] === button.dataset.name); if (!item || state.purchases.has(item[0]) || state.credits < item[1]) return;
      state.credits -= item[1]; state.purchases.add(item[0]); state.loadout = [...state.purchases]; paint(); openBuy();
    });
  }
  function beginRound() { state.phase = 'buy'; state.left = BUY_SECONDS; state.planted = false; state.spikeLeft = SPIKE_SECONDS; state.purchases.clear(); state.loadout = []; paint(); }
  function finish(winner, reason) {
    if (!state.active || state.phase === 'result') return;
    state.phase = 'result'; state.result = `${winner === 0 ? 'ALLY TEAM' : 'ENEMY TEAM'} WIN · ${reason}`;
    state.score[winner]++; state.credits += winner === 0 ? 3000 : 1900; paint();
    clearInterval(state.timer); clearTimeout(state.timer); state.timer = setTimeout(() => { if (!state.active) return; state.round++; state.attack = state.round <= 12; beginRound(); state.timer = setInterval(tick, 1000); }, 4200);
  }
  function action() {
    if (!state.active) return;
    if (state.phase === 'buy') { state.phase = 'live'; state.left = ROUND_SECONDS; paint(); return; }
    if (state.phase === 'live' && state.attack) { state.phase = 'spike'; state.planted = true; state.spikeLeft = SPIKE_SECONDS; paint(); return; }
    if (state.phase === 'spike' && !state.attack) finish(0, 'Spike defused');
  }
  function tick() {
    if (!state.active) return;
    if (state.phase === 'buy') { state.left--; if (state.left <= 0) { state.phase = 'live'; state.left = ROUND_SECONDS; } }
    else if (state.phase === 'live') { state.left--; if (state.left <= 0) finish(state.attack ? 1 : 0, 'Time expired'); }
    else if (state.phase === 'spike') { state.spikeLeft--; if (state.spikeLeft <= 0) finish(1, 'Spike detonated'); }
    paint();
  }
  function start() {
    state.active = true; state.round = 1; state.attack = true; state.score = [0, 0]; state.credits = 800; beginRound();
    clearInterval(state.timer); clearTimeout(state.timer); state.timer = setInterval(tick, 1000);
    paint();
  }
  function stop() { state.active = false; clearInterval(state.timer); state.el?.remove(); state.el = null; }
  window.addEventListener('keydown', e => {
    if (!state.active || e.repeat || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '')) return;
    if (e.code === 'KeyE' && ((state.phase === 'live' && state.attack) || (state.phase === 'spike' && !state.attack))) {
      e.preventDefault(); const duration = state.phase === 'spike' ? 7000 : 3000;
      const bar = mount().querySelector('.amh-progress'); bar.classList.add('is-hold'); bar.style.setProperty('--hold','0%');
      clearTimeout(state.interactTimer); state.interactTimer = setTimeout(() => { if (state.active) action(); bar.classList.remove('is-hold'); }, duration);
      state.interactStarted = Date.now(); state.interactFrame = setInterval(() => { const pct=Math.min(100,(Date.now()-state.interactStarted)/duration*100);bar.style.setProperty('--hold',pct+'%'); },50);
    }
    if (e.code === 'KeyB' && state.phase === 'buy') { e.preventDefault(); window.__aimMatchRuntime?.openBuy?.(); }
  }, true);
  window.addEventListener('keyup', e => { if(e.code==='KeyE'){clearTimeout(state.interactTimer);clearInterval(state.interactFrame);state.el?.querySelector('.amh-progress')?.classList.remove('is-hold');} }, true);
  window.__aimMatchRuntime = { start, stop, action, state, openBuy };
})();

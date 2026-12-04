// Local-only ESP and aim-assist overlay for the training simulation. Bot snapshots
// are sampled from the worker game; no game input/state is sent to a network service.
(() => {
  if (window.__aimMatchCheatRuntime) return;
  let snapshot = null, lastSnapshotAt = 0, lastAimTick = -1, heldAim = false;
  let canvas = null, ctx = null, lastFrame = 0, disposed = false;
  const cfg = () => window.__aimMatchCheats?.settings?.() ?? {};
  const editable = target => target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  const aliveTargets = packet => (packet?.actors ?? []).filter(a => a?.alive !== false && a?.position && a.team !== 'ALLY' && a.isPlayer !== true && (packet.player?.id == null || a.id !== packet.player.id));
  const colorFor = (settings, key) => settings.rainbow?.[key]
    ? `hsl(${(performance.now() / 22) % 360} 100% 65%)`
    : settings.colors?.[key] ?? '#ff4655';
  const point = (actor, height) => ({
    x: actor.position.x + (actor.offset?.x ?? 0),
    y: actor.position.y + (actor.offset?.y ?? 0) + height,
    z: actor.position.z + (actor.offset?.z ?? 0),
  });
  function makeProjector(packet, rect) {
    const player = packet.player, pos = player.position;
    const eye = { x: pos.x, y: pos.y + (player.eyeHeight ?? 1.65), z: pos.z };
    const yaw = player.yaw ?? 0, pitch = player.pitch ?? 0;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const fov = Math.max(25, Math.min(130, Number(packet.fov) || 103)) * Math.PI / 180;
    const focal = rect.height / 2 / Math.tan(fov / 2), cx = rect.width / 2, cyScreen = rect.height / 2;
    return actor => {
      const p = actor.position, x = p.x + (actor.offset?.x ?? 0), z = p.z + (actor.offset?.z ?? 0);
      const baseY = p.y + (actor.offset?.y ?? 0), dx = x - eye.x, dz = z - eye.z;
      const forward0 = dx * (-sy * cp) + dz * (-cy * cp), right = dx * cy + dz * (-sy);
      const up0 = dx * (sy * sp) + dz * (cy * sp);
      return height => {
        const dy = baseY + height - eye.y, forward = forward0 + dy * sp;
        if (forward <= .15) return null;
        return { x: cx + right * focal / forward, y: cyScreen - (up0 + dy * cp) * focal / forward, z: forward };
      };
    };
  }
  function aim(packet, settings) {
    if (!packet?.player?.position || (!heldAim && settings.aimKey !== 'None') || packet.phase !== 'running') return;
    if (packet.tick != null && packet.tick === lastAimTick) return;
    lastAimTick = packet.tick ?? (lastAimTick + 1);
    const player = packet.player, pos = player.position, eyeHeight = player.eyeHeight ?? 1.65;
    const yaw = player.yaw ?? 0, pitch = player.pitch ?? 0;
    const eye = { x: pos.x, y: pos.y + eyeHeight, z: pos.z };
    const forward = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
    const limit = Math.max(5, Math.min(180, Number(settings.fov) || 90)) * Math.PI / 360, minDot = Math.cos(limit);
    let target = null, nearest = Infinity;
    for (const actor of aliveTargets(packet)) {
      const head = point(actor, actor.headHeight ?? Math.max(1.4, Math.min(2.05, Number(actor.height) * .92 || 1.72)));
      const dx = head.x - eye.x, dy = head.y - eye.y, dz = head.z - eye.z, distance = Math.hypot(dx, dy, dz) || 1;
      const dot = (dx * forward.x + dy * forward.y + dz * forward.z) / distance;
      if (dot >= minDot && distance < nearest) { nearest = distance; target = head; }
    }
    if (!target) return;
    const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
    const desiredYaw = Math.atan2(-dx, -dz), desiredPitch = Math.atan2(dy, Math.hypot(dx, dz));
    let yawDelta = desiredYaw - yaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    const pitchDelta = desiredPitch - pitch, raw = Number(packet.sensitivity);
    const sensitivity = raw > 1e-5 && raw < .1 ? raw : .00061;
    const factor = settings.mode === 'Snappy' ? 1 : 1 / Math.max(1, Number(settings.smooth) || 1);
    const movementX = -yawDelta / sensitivity * factor, movementY = -pitchDelta / sensitivity * factor;
    if (Math.abs(movementX) + Math.abs(movementY) < .25 || !document.pointerLockElement) return;
    const type = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'mousemove';
    const event = new Event(type, { bubbles: true });
    Object.defineProperties(event, { movementX: { value: movementX }, movementY: { value: movementY }, pointerType: { value: 'mouse' } });
    document.dispatchEvent(event);
  }
  function ensureCanvas() {
    if (canvas?.isConnected) return canvas;
    canvas = document.createElement('canvas'); canvas.className = 'amh-esp-canvas';
    canvas.setAttribute('aria-hidden', 'true'); document.body.appendChild(canvas);
    ctx = canvas.getContext('2d', { alpha: true }); return canvas;
  }
  function draw(now) {
    if (disposed) return;
    requestAnimationFrame(draw);
    if (now - lastFrame < 1000 / 30) return;
    lastFrame = now;
    const settings = cfg(), packet = snapshot, targetCanvas = document.querySelector('canvas.al-stage-canvas');
    if (!packet || now - lastSnapshotAt > 500 || !targetCanvas) {
      if (canvas) canvas.style.display = 'none';
      heldAim = false; return;
    }
    const overlay = ensureCanvas(), rect = targetCanvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) { overlay.style.display = 'none'; return; }
    const dpr = Math.min(1.5, Math.max(1, devicePixelRatio || 1));
    overlay.style.display = 'block'; overlay.style.left = `${rect.left}px`; overlay.style.top = `${rect.top}px`;
    overlay.style.width = `${rect.width}px`; overlay.style.height = `${rect.height}px`;
    const width = Math.max(1, Math.round(rect.width * dpr)), height = Math.max(1, Math.round(rect.height * dpr));
    if (overlay.width !== width || overlay.height !== height) { overlay.width = width; overlay.height = height; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, rect.width, rect.height);
    if (settings.circle) {
      const halfFov = Math.max(5, Math.min(180, Number(settings.fov) || 90)) * Math.PI / 360;
      const cameraFov = Math.max(25, Math.min(130, Number(packet.fov) || 103)) * Math.PI / 180;
      const radius = Math.max(2, Math.min(rect.width / 2, rect.height / 2, rect.height / 2 * Math.tan(halfFov) / Math.tan(cameraFov / 2)));
      ctx.beginPath(); ctx.arc(rect.width / 2, rect.height / 2, radius, 0, Math.PI * 2);
      ctx.strokeStyle = colorFor(settings, 'fov'); ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (settings.boxes || settings.health || settings.head || settings.skeleton) {
      const projectActor = makeProjector(packet, rect);
      for (const actor of aliveTargets(packet)) {
        const project = projectActor(actor), head = project(actor.headHeight ?? 1.72), feet = project(.08);
        if (!head || !feet) continue;
        const h = Math.max(4, feet.y - head.y), w = Math.max(4, h * .38), x = head.x - w / 2, y = head.y;
        if (settings.boxes) { ctx.strokeStyle = colorFor(settings, 'boxes'); ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h); }
        if (settings.health) {
          const pct = Math.max(0, Math.min(1, Number(actor.health ?? actor.maxHealth ?? 100) / (Number(actor.maxHealth) || 100)));
          ctx.fillStyle = '#090d10dd'; ctx.fillRect(x - 6, y, 3, h);
          ctx.fillStyle = colorFor(settings, 'health'); ctx.fillRect(x - 6, y + h * (1 - pct), 3, h * pct);
        }
        if (settings.head) { ctx.beginPath(); ctx.arc(head.x, head.y, Math.max(3, Math.min(16, h * .09)), 0, Math.PI * 2); ctx.strokeStyle = colorFor(settings, 'head'); ctx.lineWidth = 1.5; ctx.stroke(); }
        if (settings.skeleton) {
          const neck=project(1.52), shoulder=project(1.43), hip=project(.85), knee=project(.45);
          const sl=shoulder&&{...shoulder,x:shoulder.x-w*.3},sr=shoulder&&{...shoulder,x:shoulder.x+w*.3};
          const hl=hip&&{...hip,x:hip.x-w*.17},hr=hip&&{...hip,x:hip.x+w*.17};
          const kl=knee&&{...knee,x:knee.x-w*.14},kr=knee&&{...knee,x:knee.x+w*.14};
          const fl=feet&&{...feet,x:feet.x-w*.18},fr=feet&&{...feet,x:feet.x+w*.18};
          ctx.strokeStyle=colorFor(settings,'skeleton');ctx.lineWidth=1.4;ctx.beginPath();
          for(const [a,b] of [[head,neck],[neck,sl],[neck,sr],[sl,hl],[sr,hr],[hl,hr],[hl,kl],[hr,kr],[kl,fl],[kr,fr]])if(a&&b){ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}ctx.stroke();
        }
      }
    }
    aim(packet, settings);
  }
  addEventListener('aim-cheat-snapshot', event => { snapshot=event.detail;lastSnapshotAt=performance.now();if(cfg().aimKey==='None')aim(snapshot,cfg()); });
  addEventListener('aim-match-aimkey-change', () => { heldAim=false;lastAimTick=-1; });
  addEventListener('keydown', event => {
    if (editable(event.target)) return;
    if (cfg().aimKey !== 'None' && event.code === cfg().aimKey) heldAim = true;
  }, true);
  addEventListener('keyup', event => { if (event.code === cfg().aimKey) heldAim = false; }, true);
  addEventListener('mousedown', event => { if (cfg().aimKey === 'Mouse2' && event.button === 2) heldAim = true; }, true);
  addEventListener('mouseup', event => { if (event.button === 2) heldAim = false; }, true);
  addEventListener('contextmenu', event => { if (cfg().aimKey === 'Mouse2' && document.pointerLockElement) event.preventDefault(); }, true);
  window.__aimMatchCheatRuntime = { snapshot: () => snapshot, dispose: () => { disposed=true;canvas?.remove(); } };
  requestAnimationFrame(draw);
})();

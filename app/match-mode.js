// 3D match-mode entry point. The scene is an ordinary open-aim workshop scene so the
// existing first-person game, map loader, bot models, weapon, recoil, and collision stay in use.
(() => {
  if (window.__aimMatchMode) return;
  const SHARE_CODE = "f17e0b092a41c601";
  let busy = false;

  async function play(button) {
    if (busy) return;
    busy = true;
    const label = button?.querySelector("span");
    if (label) label.textContent = "Loading…";
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = Date.now() + 20000;
    try {
      if (!/^\/aim\/?$/.test(location.pathname)) location.assign("/aim");
      // Training is the first lobby tab. Use the game's own tab and card handlers to launch the scene.
      const tab = document.querySelector(".hall-tab");
      if (tab && !tab.classList.contains("is-active")) tab.click();
      while (Date.now() < until) {
        const card = document.querySelector(`[data-role="workshop-card"][data-share-code="${SHARE_CODE}"]`);
        if (card) {
          card.scrollIntoView({ block: "center" });
          const start = card.querySelector(".al-wk-split-go, .al-wk-go");
          if (start) {
            start.click();
            // The match overlay tracks the custom scenario's tactical round clock.
            window.__aimMatchRuntime?.start();
            return;
          }
        }
        await wait(150);
      }
      if (label) label.textContent = "5v5 Match";
      window.alert("The Ascent 5v5 scene is not available yet. Return to 5v5 Home and try again; restarting the original OpenVaim lobby is not required.");
    } finally {
      busy = false;
      if (label && label.isConnected) label.textContent = "5v5 Match";
    }
  }

  function render(bar) {
    if (!bar || bar.querySelector(".es-bar-match")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "es-bar-btn es-bar-match";
    button.title = "Launch the 3D Ascent 5v5 roster scene";
    button.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2.8 20 6v5.1c0 5.1-3.4 8.1-8 10.1-4.6-2-8-5-8-10.1V6z"/><path d="M8 12h8M12 8v8"/></svg><span>5v5 Match</span>';
    button.addEventListener("click", () => play(button));
    bar.appendChild(button);
  }
  window.__aimMatchMode = { play, render };
})();

const assert = require('node:assert/strict');

(async () => {
  const { waitForDrillPreparation } = await import('../app/site/aim-ui/scenario-loading.mjs');
  const original = globalThis.__aimDrillPreparation;
  try {
    delete globalThis.__aimDrillPreparation;
    const delayedEngine = { prepare() {} };
    const controller = new AbortController();
    const waiting = waitForDrillPreparation(controller.signal, 500);
    setTimeout(() => { globalThis.__aimDrillPreparation = delayedEngine; }, 80);
    assert.equal(await waiting, delayedEngine, 'waits for the mounted worker bridge to publish its engine');

    delete globalThis.__aimDrillPreparation;
    const cancelled = new AbortController();
    const abortedWait = waitForDrillPreparation(cancelled.signal, 500);
    cancelled.abort();
    await assert.rejects(abortedWait, error => error.name === 'AbortError', 'cancellation interrupts engine readiness wait');

    delete globalThis.__aimDrillPreparation;
    await assert.rejects(
      waitForDrillPreparation(new AbortController().signal, 25),
      /preparation timeout/,
      'missing engine fails with an actionable timeout rather than hanging'
    );
  } finally {
    if (original === undefined) delete globalThis.__aimDrillPreparation;
    else globalThis.__aimDrillPreparation = original;
  }
  console.log('Workshop preparation readiness tests passed (startup race, abort, timeout).');
})().catch(error => { console.error(error); process.exitCode = 1; });

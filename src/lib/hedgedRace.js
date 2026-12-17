/**
 * Resolve with the first success. `primary` starts immediately; `fallbacks` only start if the
 * primary fails, or is still pending after `hedgeMs` (so a slow-but-working primary isn't
 * duplicated to third parties, but a stalled one doesn't gate the user either).
 * Rejects once everything that was started has failed.
 */
export function hedgedRace(primary, fallbacks, hedgeMs, failMessage = "All sources failed") {
  return new Promise((resolve, reject) => {
    let settled = false, pending = 0, fallbacksStarted = false, timer = null;

    const finish = (fn, v) => { if (settled) return; settled = true; clearTimeout(timer); fn(v); };
    const run = (starter) => {
      pending++;
      let p;
      try { p = Promise.resolve(starter()); } catch (e) { p = Promise.reject(e); }
      p.then(v => finish(resolve, v), () => {
        pending--;
        if (settled) return;
        if (!fallbacksStarted) startFallbacks();
        if (pending === 0) finish(reject, new Error(failMessage));
      });
    };
    function startFallbacks() {
      if (fallbacksStarted) return;
      fallbacksStarted = true;
      clearTimeout(timer);
      fallbacks.forEach(run);
    }

    if (primary) { run(primary); timer = setTimeout(startFallbacks, hedgeMs); }
    else { startFallbacks(); if (pending === 0) finish(reject, new Error(failMessage)); }
  });
}

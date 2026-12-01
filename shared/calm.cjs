'use strict';
// Work that can wait (ad cleanup, cosmetic scans, video overlay checks) never runs while the user scrolls or
// flings: it is pushed until the page has been still for a moment, then runs in idle time.
const states = new WeakMap();
function watch(w) {
  let s = states.get(w);
  if (!s) {
    s = { until: 0 };
    const mark = () => (s.until = Date.now() + 260);
    for (const t of ['scroll', 'touchstart', 'touchmove', 'wheel']) w.addEventListener(t, mark, { capture: true, passive: true });
    states.set(w, s);
  }
  return s;
}
// like setTimeout(fn, delay), but waits out scrolling and prefers idle time
function later(w, fn, delay = 0, signal) {
  const s = watch(w);
  const run = () => {
    if (signal?.aborted) return;
    const wait = s.until - Date.now();
    if (wait > 0) return w.setTimeout(run, wait + 40);
    if (w.requestIdleCallback) w.requestIdleCallback(deadline => {
      if (signal?.aborted) return;
      // The timeout can expire before a gesture begins, but the idle callback
      // itself may be delivered during the gesture. Check again at execution.
      const remaining=s.until-Date.now();
      if(remaining>0){w.setTimeout(run,remaining+40);return;}
      if(!deadline.didTimeout&&deadline.timeRemaining()<2){w.setTimeout(run,32);return;}
      fn();
    }, { timeout: 500 });
    else fn();
  };
  return w.setTimeout(run, delay);
}
module.exports = { later, watch };

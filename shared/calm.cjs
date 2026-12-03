'use strict';
// Work that can wait (ad cleanup, cosmetic scans, video overlay checks) never runs while the user scrolls or
// flings: it is pushed until the page has been still for a moment, then runs in idle time.
const states = new WeakMap();
function watch(w) {
  let s = states.get(w);
  if (!s) {
    s = { until: 0, background:false, next:0, touching:false };
    const mark = e => {s.until=Date.now()+260;if(e?.type==='touchstart'||e?.type==='touchmove'){if(e.touches)s.touching=e.touches.length>0;}else if(e?.type==='touchend'||e?.type==='touchcancel')s.touching=!!e.touches?.length;};
    for(const t of ['touchend','touchcancel'])w.addEventListener(t,mark,{capture:true,passive:true});
    w.addEventListener('blur',()=>{s.touching=false;},{passive:true});
    for (const t of ['scroll', 'touchstart', 'touchmove', 'wheel']) w.addEventListener(t, mark, { capture: true, passive: true });
    states.set(w, s);
  }
  return s;
}
// Android bundles opt into one admission gate per isolated JS realm. Separate extension realms do not share state.
function configureBackground(w){watch(w).background=true;}
// ms until the page counts as still (0 when it is); the same gate later() uses
function interactionDelay(w){const s=watch(w),now=Date.now();return Math.max(0,s.until-now,s.background?s.next-now:0,s.background&&s.touching?100:0);}
// like setTimeout(fn, delay), but waits out scrolling and prefers idle time
function later(w, fn, delay = 0, signal) {
  const s = watch(w);
  const run = () => {
    if (signal?.aborted) return;
    const wait = Math.max(s.until-Date.now(),s.background?s.next-Date.now():0,s.background&&s.touching?100:0);
    if (wait > 0) return w.setTimeout(run, wait + 40);
    if (w.requestIdleCallback) w.requestIdleCallback(deadline => {
      if (signal?.aborted) return;
      // The timeout can expire before a gesture begins, but the idle callback
      // itself may be delivered during the gesture. Check again at execution.
      const remaining=Math.max(s.until-Date.now(),s.background?s.next-Date.now():0,s.background&&s.touching?100:0);
      if(remaining>0){w.setTimeout(run,remaining+40);return;}
      if(!deadline.didTimeout&&deadline.timeRemaining()<2){w.setTimeout(run,32);return;}
      if(s.background&&deadline.timeRemaining()<4&&!deadline.didTimeout){w.setTimeout(run,24);return;}
      try{fn();}finally{if(s.background)s.next=Date.now()+16;}
    }, { timeout: 500 });
    else {try{fn();}finally{if(s.background)s.next=Date.now()+16;}}
  };
  return w.setTimeout(run, delay);
}
module.exports = { later, watch, configureBackground, interactionDelay };

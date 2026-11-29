'use strict';
// Page side of a synced tab: reports scroll position and the main video, and applies what the other device sends.
// Top frame only. Scroll is a fraction of the scrollable height, so phone and PC land on the same place.
function startTabSync({ send }) {
  if (window.top !== window) return { message() {} };
  let on = false,
    quietScroll = 0,
    quietVideo = 0,
    lastScroll = 0,
    scrollTimer;
  const max = () => Math.max(0, (document.scrollingElement || document.documentElement).scrollHeight - innerHeight);
  const fraction = () => (max() > 0 ? Math.min(1, Math.max(0, scrollY / max())) : 0);
  function video() {
    let best = null,
      area = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = v.getBoundingClientRect(),
        a = r.width * r.height;
      if (v.duration > 0 && a > area) {
        best = v;
        area = a;
      }
    }
    return best;
  }
  const videoState = (v) => (v ? { t: v.currentTime, paused: v.paused, rate: v.playbackRate } : null);
  function state() {
    return { scroll: fraction(), video: videoState(video()) };
  }
  // scroll: at most every 150 ms while moving, plus the final position
  function onScroll() {
    if (!on || Date.now() < quietScroll) return;
    const now = Date.now();
    clearTimeout(scrollTimer);
    if (now - lastScroll > 150) {
      lastScroll = now;
      send({ scroll: fraction() });
    }
    scrollTimer = setTimeout(() => {
      if (on && Date.now() >= quietScroll) send({ scroll: fraction() });
    }, 180);
  }
  function onVideo(e) {
    if (!on || Date.now() < quietVideo || e.target !== video()) return;
    send({ video: videoState(e.target) });
  }
  addEventListener('scroll', onScroll, { passive: true });
  for (const ev of ['play', 'pause', 'seeked', 'ratechange']) document.addEventListener(ev, onVideo, true);
  function apply(m) {
    if (typeof m.scroll === 'number' && isFinite(m.scroll)) {
      quietScroll = Date.now() + 450;
      scrollTo({ top: Math.round(m.scroll * max()), behavior: 'instant' });
    }
    const v = video();
    if (m.video && v) {
      quietVideo = Date.now() + 900;
      const target = Number(m.video.t) + (m.video.paused ? 0 : 0.2);
      if (isFinite(target) && Math.abs(v.currentTime - target) > 1.2) v.currentTime = target;
      if (m.video.rate > 0 && m.video.rate <= 4 && v.playbackRate !== m.video.rate) v.playbackRate = m.video.rate;
      if (m.video.paused && !v.paused) v.pause();
      else if (!m.video.paused && v.paused) v.play().catch(() => {});
    }
  }
  return {
    message(m) {
      if (!m) return;
      if (m.type === 'sync') {
        on = !!m.on;
        if (on && m.report) send(state());
      } else if (m.type === 'sync-apply') apply(m);
      else if (m.type === 'sync-get') send(state());
    },
  };
}
module.exports = { startTabSync };

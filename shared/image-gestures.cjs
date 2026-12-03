'use strict';
// An image opened on its own (image document): two fingers move, zoom and turn it smoothly, like a gallery.
// On release the angle settles on the nearest quarter turn; a double tap resets. Android content script, top frame.
function startImageGestures(doc = document) {
  const w = doc.defaultView;
  if (!w || w.top !== w || !/^image\//.test(doc.contentType || '')) return false;
  const img = doc.querySelector('body > img');
  if (!img) return false;
  let angle = 0,
    scale = 1,
    x = 0,
    y = 0,
    start = null,
    lastTap = 0;
  const css = doc.createElement('style');
  // !important: the engine's own image-document styles (shrink-to-fit classes, background) must not win.
  // No will-change: a permanently promoted layer is rasterized once at its first size, and after a zoom or a turn
  // parts of it came out black or blank. The image is drawn from its decoded texture at every frame instead.
  css.textContent = 'html,body{touch-action:none!important;overflow:hidden!important;height:100%!important;margin:0!important;background:#0e0e0f!important}body{display:flex!important;align-items:center;justify-content:center}body>img{max-width:100vw!important;max-height:100vh!important;width:auto!important;height:auto!important;margin:0!important;position:static!important;transform-origin:50% 50%;cursor:default;image-orientation:from-image}';
  (doc.head || doc.documentElement).appendChild(css);
  const apply = (smooth) => {
    img.style.transition = smooth ? 'transform .26s cubic-bezier(.2,.7,.2,1)' : 'none';
    img.style.transform = `translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`;
  };
  const pair = (t) => {
    const a = t[0],
      b = t[1];
    return { cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2, d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), r: (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180) / Math.PI };
  };
  doc.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        start = { ...pair(e.touches), angle, scale, x, y };
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 300) {
          angle = 0;
          scale = 1;
          x = y = 0;
          apply(true);
        }
        lastTap = now;
        start = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, x, y, one: true };
      }
    },
    { passive: false },
  );
  doc.addEventListener(
    'touchmove',
    (e) => {
      if (!start) return;
      e.preventDefault();
      if (e.touches.length === 2 && !start.one) {
        const p = pair(e.touches);
        let d = p.r - start.r;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        angle = start.angle + d;
        scale = Math.min(8, Math.max(0.5, (start.scale * p.d) / start.d));
        x = start.x + (p.cx - start.cx);
        y = start.y + (p.cy - start.cy);
        apply(false);
      } else if (e.touches.length === 1 && start.one && scale > 1.02) {
        x = start.x + e.touches[0].clientX - start.cx;
        y = start.y + e.touches[0].clientY - start.cy;
        apply(false);
      }
    },
    { passive: false },
  );
  // touchcancel too: when the app takes the gesture over, the turn must still settle instead of staying crooked
  const release = (e) => {
    if (e.type === 'touchend' && e.touches.length > 0) {
      if (e.touches.length === 1) start = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, x, y, one: true };
      return;
    }
    start = null;
    angle = Math.round(angle / 90) * 90;
    if (scale < 1) scale = 1;
    if (scale === 1) x = y = 0;
    apply(true);
  };
  doc.addEventListener('touchend', release);
  doc.addEventListener('touchcancel', release);
  return true;
}
module.exports = { startImageGestures };

'use strict';
// An image opened on its own (image document): two fingers move, zoom and turn it smoothly, like a gallery.
// On release the angle settles on the nearest quarter turn; a double tap resets. Android content script, top frame.
function startImageGestures(doc = document) {
  const w = doc.defaultView;
  if (!w || w.top !== w || !/^image\//.test(doc.contentType || '')) return;
  const img = doc.querySelector('body > img');
  if (!img) return;
  let angle = 0,
    scale = 1,
    x = 0,
    y = 0,
    start = null,
    lastTap = 0;
  const css = doc.createElement('style');
  css.textContent = 'html,body{touch-action:none;overflow:hidden;height:100%;margin:0;background:#0e0e0f}body{display:flex;align-items:center;justify-content:center}body>img{max-width:100vw;max-height:100vh;transform-origin:50% 50%;will-change:transform;cursor:default}';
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
  doc.addEventListener('touchend', (e) => {
    if (e.touches.length > 0) {
      if (e.touches.length === 1) start = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, x, y, one: true };
      return;
    }
    start = null;
    angle = Math.round(angle / 90) * 90;
    if (scale < 1) scale = 1;
    if (scale === 1) x = y = 0;
    apply(true);
  });
}
module.exports = { startImageGestures };

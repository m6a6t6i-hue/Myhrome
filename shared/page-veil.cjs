'use strict';
// Loading veil for the top document: the page stays blurred under a small card with its favicon and a spinning
// ring while Myhrome removes ads, banners and cookie prompts, then comes into focus in one smooth move.
// Runs in the isolated world (Android content script, Windows preload). The page never sees anything but a
// <style> and one element with a closed shadow root, both gone after the reveal.

const ATTR = 'data-myhrome-veil';
const MAX_MS = 4500, // never keep the page veiled longer than this
  QUIET_MS = 450, // reveal once nothing was removed for this long
  SETTLE_MS = 900; // after DOMContentLoaded, give late ads a moment even if "load" is slow

function startVeil(doc = document, opts = {}) {
  try {
    return veil(doc, opts);
  } catch {
    try { opts.onReady?.(); } catch {}
    return Object.assign(() => {}, { poke() {}, reveal() {} });
  }
}

function veil(doc, opts) {
  const w = doc.defaultView;
  let notified=false;
  const notify=()=>{if(notified)return;notified=true;try{opts.onReady?.();}catch{}};
  const noop = Object.assign(() => {}, { poke() {}, reveal() {} });
  const skip=()=>{notify();return noop;};
  try {
    if (!w || w.top !== w || !/^https?:$/.test(w.location.protocol) || /jsdom/.test(w.navigator.userAgent)) return skip();
    if (doc.contentType && !/html/.test(doc.contentType)) return skip();
    const nav = w.performance?.getEntriesByType?.('navigation')?.[0];
    if (nav && nav.type === 'back_forward') return skip();
  } catch {
    return skip();
  }

  const started = Date.now();
  let last = started,
    dcl = 0,
    done = false,
    timer = null,
    root = null;

  const style = doc.createElement('style');
  style.textContent =
    `html[${ATTR}] body{filter:blur(18px) saturate(1.1)!important;transition:none!important}` +
    `html[${ATTR}="out"] body{filter:blur(0) saturate(1)!important;transition:filter .28s cubic-bezier(.2,.7,.2,1)!important}`;

  const host = doc.createElement('myhrome-veil');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:auto;display:block';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>
  :host{all:initial}
  .wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#fff;transition:opacity .28s ease,background .28s ease;touch-action:none}.see .wrap{background:rgba(245,247,250,.18)}
  .card{position:relative;width:76px;height:76px;border-radius:50%;background:rgba(255,255,255,.94);box-shadow:0 10px 34px rgba(10,20,40,.22);display:flex;align-items:center;justify-content:center;transition:transform .28s cubic-bezier(.2,.7,.2,1),opacity .24s ease;animation:pop .35s cubic-bezier(.2,.7,.2,1) both}@keyframes pop{from{transform:scale(.8);opacity:0}}
  .ring{position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(from 0deg,rgba(66,109,129,0) 0deg,rgba(66,109,129,.15) 90deg,#426d81 300deg,#55e2cb 360deg);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));animation:spin .9s linear infinite}
  img{width:32px;height:32px;border-radius:7px;object-fit:contain}
  .letter{font:600 26px system-ui,sans-serif;color:#426d81;display:none}
  .out .wrap{opacity:0;background:rgba(245,247,250,0)}
  .out .card{transform:scale(.6);opacity:0}
  @keyframes spin{to{transform:rotate(360deg)}}
  @media (prefers-color-scheme:dark){.wrap{background:#191a1b}.see .wrap{background:rgba(16,18,22,.25)}.card{background:rgba(40,42,46,.94);box-shadow:0 10px 34px rgba(0,0,0,.5)}.letter{color:#9dc1d4}}
  </style><div class="box"><div class="wrap"><div class="card"><div class="ring"></div><img alt=""><span class="letter"></span></div></div></div>`;
  const box = shadow.querySelector('.box'),
    img = shadow.querySelector('img'),
    letter = shadow.querySelector('.letter');
  letter.textContent = (w.location.hostname.replace(/^www\./, '')[0] || '•').toUpperCase();
  const fallback = () => {
    img.style.display = 'none';
    letter.style.display = 'block';
  };
  img.onerror = fallback;
  img.src = w.location.origin + '/favicon.ico';
  // the outgoing page (or Android's snapshot of it) already went soft, so the new page shows through at once
  if (opts.through !== false) box.classList.add('see');
  // at document start <html> may not exist yet (Electron preload): mount as soon as it does
  function mount() {
    root = doc.documentElement;
    root.setAttribute(ATTR, 'in');
    root.appendChild(style);
    root.appendChild(host);
  }
  if (doc.documentElement) mount();
  else {
    const mo = new w.MutationObserver(() => {
      if (!doc.documentElement) return;
      mo.disconnect();
      if (!done) mount();
    });
    mo.observe(doc, { childList: true });
  }
  // swallow taps while veiled, so nothing gets clicked before it settles
  for (const t of ['click', 'pointerdown', 'touchstart']) host.addEventListener(t, (e) => e.stopPropagation(), { passive: true });

  function betterIcon() {
    const links = [...doc.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]')];
    if (!links.length) return;
    const pick = links.find((l) => /apple-touch|192|180|152|128|96/.test(l.rel + ' ' + (l.sizes?.value || '') + l.href)) || links[links.length - 1];
    if (pick?.href && pick.href !== img.src) {
      img.style.display = '';
      letter.style.display = 'none';
      img.src = pick.href;
    }
  }

  function reveal() {
    if (done) return;
    done = true;
    w.clearTimeout(timer);
    if (!root) {notify();return;}
    root.setAttribute(ATTR, 'out');
    box.classList.add('see', 'out');
    host.style.pointerEvents = 'none';
    w.setTimeout(() => {
      root.removeAttribute(ATTR);
      style.remove();
      host.remove();
      notify();
    }, 340);
  }
  function check() {
    timer = null;
    if (done) return;
    const now = Date.now();
    if (now - started > MAX_MS) return reveal();
    const loaded = doc.readyState === 'complete' || (dcl && now - dcl > SETTLE_MS);
    if (loaded && now - last > QUIET_MS) return reveal();
    timer = w.setTimeout(check, 120);
  }
  // once the page has something to show, let it come through the backdrop (still blurred)
  const see = () => box.classList.contains('see') || box.classList.add('see');
  doc.addEventListener(
    'DOMContentLoaded',
    () => {
      dcl = Date.now();
      betterIcon();
      w.setTimeout(see, 120);
    },
    { once: true },
  );
  w.setTimeout(see, 1500);
  // A bfcache entry must never retain a half-finished blur while its timers are suspended.
  w.addEventListener('pagehide',()=>{done=true;w.clearTimeout(timer);root?.removeAttribute(ATTR);style.remove();host.remove();},{once:true});
  // the page itself may wipe <html> children (rare); then just stop
  timer = w.setTimeout(check, 200);

  const api = () => reveal();
  api.poke = () => {
    last = Date.now();
  };
  api.reveal = reveal;
  return api;
}

// The page being left goes soft before the next one arrives (top document only).
function softLeave(doc = document) {
  const w = doc.defaultView;
  if (!w || w.top !== w || /jsdom/.test(w.navigator.userAgent)) return;
  w.addEventListener('beforeunload', () => {
    const b = doc.body;
    if (!b) return;
    const old = [b.style.getPropertyValue('filter'), b.style.getPropertyValue('transition')];
    b.style.setProperty('transition', 'filter .35s ease', 'important');
    b.style.setProperty('filter', 'blur(14px) saturate(1.1)', 'important');
    // still here after a while: it was a download, a prompt or a cancelled navigation
    w.setTimeout(() => {
      b.style.setProperty('filter', old[0] || 'none');
      w.setTimeout(() => {
        if (old[0]) b.style.setProperty('filter', old[0]);
        else b.style.removeProperty('filter');
        if (old[1]) b.style.setProperty('transition', old[1]);
        else b.style.removeProperty('transition');
      }, 400);
    }, 2500);
  });
}

module.exports = { startVeil, softLeave };

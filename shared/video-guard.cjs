'use strict';
// A tap on a video plays the video. It never opens another page.
// Runs in the isolated world of every frame (Android content script, Windows preload).
//  1. Layers lying on top of a video or an embedded player stop catching taps (pointer-events: none):
//     invisible or empty layers placed there from outside the player, invisible iframes, and links to
//     other sites or new windows that cover the video without containing it.
//  2. A tap on a video area arms a short guard. The page world refuses window.open and synthetic clicks on
//     off-site links (main-world.cjs), the host refuses new windows and cross-site navigation (Android
//     MainActivity, Windows main process). A tap elsewhere disarms it at once.
//  3. A link lying over a video is not followed. The tap goes to the video instead.
// Visible controls of the player itself (play button, progress bar, visible "watch on ..." links) keep working.

const { later } = require('./calm.cjs');
const MARK = 'data-myhrome-overlay';
const ARM_MS = 1600;
const MEDIA = 'img,svg,canvas,video,picture,iframe,object,embed,input,button,select,textarea';

function siteOf(host) {
  const parts = String(host || '').toLowerCase().replace(/\.$/, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  const second = parts[parts.length - 2];
  const short = /^(com|net|org|gov|edu|ac|co|or|ne|go|mil|biz|info|waw|wroc|krakow|gda|poznan|lodz|art|med|pc|sklep)$/.test(second);
  return parts.slice(short ? -3 : -2).join('.');
}

function startVideoGuard(doc = document, host = {}) {
  const w = doc.defaultView;
  if (!w || /jsdom/.test(w.navigator.userAgent) || !doc.elementsFromPoint) return () => {};
  const neutralized = new Set();
  let armedUntil = 0,
    hostArmed = false,
    stopped = false,
    tap = null,
    scanTimer = null;

  const style = (el) => w.getComputedStyle(el);
  function offsite(href) {
    try {
      const u = new URL(href, doc.baseURI);
      if (!/^https?:$/.test(u.protocol)) return false;
      return siteOf(u.hostname) !== siteOf(w.location.hostname);
    } catch {
      return false;
    }
  }
  function alpha(color) {
    if (!color || color === 'transparent') return 0;
    const m = /rgba?\(([^)]+)\)/.exec(color);
    if (!m) return 1;
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    return p.length > 3 ? parseFloat(p[3]) * (p[3].endsWith('%') ? 0.01 : 1) : 1;
  }
  function opacity(el) {
    let o = 1;
    for (let x = el; x && x.nodeType === 1; x = x.parentElement) {
      const s = style(x);
      if (s.visibility === 'hidden' && x === el) return 0;
      o *= parseFloat(s.opacity);
      if (!(o >= 0.08)) return 0;
    }
    return o;
  }
  function area(r) {
    return Math.max(0, r.width) * Math.max(0, r.height);
  }
  function overlap(a, b) {
    return area({ width: Math.min(a.right, b.right) - Math.max(a.left, b.left), height: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) });
  }
  // Nothing a person can see is painted by el or its subtree.
  function empty(el) {
    // shadow hosts (our own video menu, custom players) and popovers draw content we cannot inspect here
    if (el.shadowRoot || el.hasAttribute('popover') || el.tagName.includes('-')) return false;
    if (el.matches(MEDIA) && !el.matches('img')) return false;
    const s = style(el);
    if (s.visibility !== 'hidden' && (alpha(s.backgroundColor) > 0.08 || s.backgroundImage !== 'none')) return false;
    if ((el.innerText || '').trim()) return false;
    const all = el.querySelectorAll('*');
    if (all.length > 60) return false;
    for (const c of [el, ...all]) {
      if (c.shadowRoot || c.tagName.includes('-')) return false;
      const r = c.getBoundingClientRect();
      if (r.width < 5 || r.height < 5) continue;
      if (c.matches(MEDIA)) {
        if (c.matches('img') && (c.naturalWidth <= 2 || c.naturalHeight <= 2)) continue;
        if (opacity(c) > 0.08) return false;
        continue;
      }
      if (c === el) continue;
      const cs = style(c);
      if (cs.visibility !== 'hidden' && (alpha(cs.backgroundColor) > 0.08 || cs.backgroundImage !== 'none') && opacity(c) > 0.08) return false;
    }
    return true;
  }

  // Videos and embedded players worth protecting.
  function isPlayer(el) {
    if (!el || el.nodeType !== 1) return false;
    const r = el.getBoundingClientRect();
    if (el.matches('video')) return r.width >= 120 && r.height >= 68;
    if (el.matches('iframe,embed,object')) {
      if (r.width < 200 || r.height < 112) return false;
      const allow = (el.getAttribute('allow') || '') + ' ' + (el.hasAttribute('allowfullscreen') ? 'fullscreen' : '');
      const src = el.getAttribute('src') || el.getAttribute('data') || '';
      return /fullscreen|autoplay|encrypted-media/.test(allow) || /player|embed|video|vid|stream|play|watch|movie|film|tv/i.test(src);
    }
    return false;
  }
  function playerAt(x, y) {
    let list;
    try {
      list = doc.elementsFromPoint(x, y);
    } catch {
      return null;
    }
    for (let i = 0; i < list.length; i++) if (isPlayer(list[i])) return { target: list[i], top: list[0], list };
    return null;
  }
  function common(a, b) {
    for (let x = a; x; x = x.parentElement) if (x.contains(b)) return x;
    return doc.documentElement;
  }
  // A visible link with its own content that the user clearly aims at (logo, title, "watch on ...").
  function intended(a, tr) {
    const r = a.getBoundingClientRect();
    return opacity(a) > 0.5 && !empty(a) && area(r) < area(tr) * 0.3;
  }
  function wrongLink(el, target, tr) {
    const a = el.closest && el.closest('a[href],area[href]');
    if (!a || a.contains(target)) return null;
    if (!offsite(a.href) && a.target !== '_blank') return null;
    return intended(a, tr) ? null : a;
  }
  // What should stop catching taps at this point, or null.
  function offender(el, target) {
    if (!el || el === target || target.contains(el) || el.contains(target)) return null;
    const tr = target.getBoundingClientRect();
    const link = wrongLink(el, target, tr);
    if (link) return link;
    if (el.matches('iframe,embed,object')) return opacity(el) < 0.1 ? el : null;
    const lca = common(el, target);
    const lr = lca.getBoundingClientRect();
    const inPlayer = lca !== doc.body && lca !== doc.documentElement && area(lr) <= area(tr) * 1.6;
    // inside the player itself transparent layers are often its own controls (YouTube): the tap guard covers them
    if (inPlayer) return null;
    let top = null;
    for (let x = el; x && x !== lca; x = x.parentElement) {
      if (opacity(x) < 0.08 || empty(x)) top = x;
      else break;
    }
    if (!top || overlap(top.getBoundingClientRect(), tr) < area(tr) * 0.15) return null;
    return top;
  }
  function neutralize(el) {
    if (!el || el === doc.body || el === doc.documentElement) return;
    el.style.setProperty('pointer-events', 'none', 'important');
    el.setAttribute(MARK, '');
    neutralized.add(el);
  }

  function scan() {
    scanTimer = null;
    if (stopped || doc.hidden) return;
    const vw = w.innerWidth,
      vh = w.innerHeight;
    let checked = 0;
    for (const v of doc.querySelectorAll('video,iframe,embed,object')) {
      if (checked > 12) break;
      if (!isPlayer(v)) continue;
      const r = v.getBoundingClientRect();
      if (r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw) continue;
      checked++;
      for (const [fx, fy] of [
        [0.5, 0.5],
        [0.25, 0.3],
        [0.75, 0.3],
        [0.25, 0.75],
        [0.75, 0.75],
      ]) {
        const x = r.left + r.width * fx,
          y = r.top + r.height * fy;
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        let top;
        try {
          top = doc.elementFromPoint(x, y);
        } catch {
          continue;
        }
        for (let guard = 0; guard < 6 && top && top !== v; guard++) {
          const bad = offender(top, v);
          if (!bad) break;
          neutralize(bad);
          top = doc.elementFromPoint(x, y);
        }
      }
    }
    for (const el of neutralized) if (!el.isConnected) neutralized.delete(el);
  }
  const schedule = (delay = 250) => {
    if (!scanTimer && !stopped) scanTimer = later(w, scan, delay);
  };

  function arm(on) {
    if (on) {
      armedUntil = Date.now() + ARM_MS;
      w.dispatchEvent(new w.CustomEvent('myhrome:videotap'));
      hostArmed = true;
      try {
        host.armTap?.(true);
      } catch {}
    } else if (hostArmed || armedUntil > Date.now()) {
      armedUntil = 0;
      hostArmed = false;
      w.dispatchEvent(new w.CustomEvent('myhrome:videotap-off'));
      try {
        host.armTap?.(false);
      } catch {}
    }
  }
  function toggle(v) {
    if (!v || !v.matches('video')) return;
    try {
      if (v.paused) v.play()?.catch?.(() => {});
      else v.pause();
    } catch {}
  }

  function onDown(e) {
    if (!e.isTrusted || e.button > 0) return;
    const hit = playerAt(e.clientX, e.clientY);
    if (!hit) return arm(false);
    const el = e.composedPath()[0]?.nodeType === 1 ? e.composedPath()[0] : hit.top;
    const a = el.closest && el.closest('a[href]');
    if (a && !a.contains(hit.target) && intended(a, hit.target.getBoundingClientRect())) return arm(false);
    tap = { target: hit.target, paused: hit.target.matches('video') ? hit.target.paused : null, time: Date.now(), blocked: false };
    arm(true);
    // whatever lies on the video right here goes away before the click lands
    const bad = offender(hit.top, hit.target);
    if (bad) neutralize(bad);
    schedule(0);
  }
  function onClick(e) {
    if (!e.isTrusted || e.button > 0) return;
    const hit = playerAt(e.clientX, e.clientY);
    const el = e.composedPath()[0]?.nodeType === 1 ? e.composedPath()[0] : null;
    if (!hit || !el) return;
    const tr = hit.target.getBoundingClientRect();
    const link = wrongLink(el, hit.target, tr);
    const layer = !link && !hit.target.contains(el) && el !== hit.target ? offender(el, hit.target) : null;
    if (!link && !layer) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    neutralize(link || layer);
    toggle(hit.target);
    if (tap) tap.handled = true;
  }
  // The page world refused a pop-up during a video tap: if the video did not react, start it ourselves.
  function onPopupBlocked() {
    const t = tap;
    if (!t || t.handled || Date.now() - t.time > ARM_MS || !t.target.matches('video')) return;
    t.handled = true;
    w.setTimeout(() => {
      if (t.target.isConnected && t.target.paused === t.paused) toggle(t.target);
    }, 350);
  }

  w.addEventListener('pointerdown', onDown, true);
  w.addEventListener('click', onClick, true);
  w.addEventListener('myhrome:popup-blocked', onPopupBlocked);
  // periodic check only on pages that have players at all
  const interval = w.setInterval(() => doc.querySelector('video,iframe,embed,object') && schedule(0), 2000);
  const observer = new w.MutationObserver(() => schedule());
  const begin = () => {
    if (stopped) return;
    observer.observe(doc.documentElement, { childList: true, subtree: true });
    schedule(0);
  };
  if (doc.body) begin();
  else doc.addEventListener('DOMContentLoaded', begin, { once: true });
  w.addEventListener('play', () => schedule(0), true);

  return function stop() {
    stopped = true;
    observer.disconnect();
    w.clearInterval(interval);
    w.clearTimeout(scanTimer);
    w.removeEventListener('pointerdown', onDown, true);
    w.removeEventListener('click', onClick, true);
  };
}

module.exports = { startVideoGuard, siteOf, MARK };

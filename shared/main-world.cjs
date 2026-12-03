'use strict';
// Runs in the page's own JavaScript world at document start (Windows: preload, Android: background injection).
// 1. window.open only after a real click on something clickable. Pop-unders that hijack any click on the page
//    are refused when they leave the site.
//    During a tap on a video nothing may open at all (see video-guard.cjs).
// 2. Push notification soft prompts ("Allow notifications?") never appear: the page sees the permission as denied.
const { PLAYER_ROOTS } = require('./fullscreen-original.cjs');
function pageGuard(playerRoots = PLAYER_ROOTS) {
  if (window.__myhromeGuard) return;
  Object.defineProperty(window, '__myhromeGuard', { value: true });
  const clickable = 'a[href],button,[role=button],[role=link],[role=menuitem],[role=tab],input,select,label,summary,area';
  let last = null,
    lastTime = 0, openedForGesture=false;
  addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted) return;
      last = e.composedPath()[0];
      lastTime = Date.now();openedForGesture=false;
    },
    true,
  );
  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || (e.key !== 'Enter' && e.key !== ' ')) return;
      last = document.activeElement;
      lastTime = Date.now();openedForGesture=false;
    },
    true,
  );
  function sameSite(url) {
    try {
      const a = new URL(url, location.href).hostname;
      const b = location.hostname;
      return a === b || a.endsWith('.'+b) || b.endsWith('.'+a);
    } catch {
      return false;
    }
  }
  function realTarget() {
    if (!last || Date.now() - lastTime > 5000) return false;
    const el = last.nodeType === 1 ? last : last.parentElement;
    if (!el || !el.closest) return false;
    const hit = el.closest(clickable);
    if (!hit) return false;
    const s = getComputedStyle(hit);
    return s.visibility !== 'hidden' && Number(s.opacity) > 0.05 ? hit : null;
  }
  // A tap on a video (reported by the isolated world, video-guard.cjs) arms a short window in which the page
  // may not open windows or follow off-site links it clicks itself. Click-jacking layers on players do exactly that.
  let tapUntil = 0;
  const dispatch = EventTarget.prototype.dispatchEvent;
  addEventListener('myhrome:videotap', () => (tapUntil = Date.now() + 1600));
  addEventListener('myhrome:videotap-off', () => (tapUntil = 0));
  const tapping = () => Date.now() < tapUntil;
  const refused = () => {
    try {
      dispatch.call(window, new CustomEvent('myhrome:popup-blocked'));
    } catch {}
  };
  function wrongLink(el) {
    const a = el && el.nodeType === 1 && el.closest ? el.closest('a[href],area[href]') : null;
    return !!a && (a.target === '_blank' || !sameSite(a.href));
  }
  try {
    const click = HTMLElement.prototype.click;
    HTMLElement.prototype.click = new Proxy(click, {
      apply(t, self, args) {
        if (tapping() && wrongLink(self)) return refused();
        return Reflect.apply(t, self, args);
      },
    });
    EventTarget.prototype.dispatchEvent = new Proxy(dispatch, {
      apply(t, self, args) {
        const ev = args[0];
        if (tapping() && ev && ev.type === 'click' && wrongLink(self)) {
          refused();
          return false;
        }
        return Reflect.apply(t, self, args);
      },
    });
  } catch {}
  const open = window.open;
  window.open = new Proxy(open, {
    apply(target, self, args) {
      if (tapping()) {
        refused();
        return null;
      }
      const active = navigator.userActivation ? navigator.userActivation.isActive : true;
      const url = args[0] == null ? '' : String(args[0]);
      if (!active) return null;
      if (!url || !sameSite(url)) {
        const hit=realTarget();
        if(!hit||openedForGesture){refused();return null;}
        // An external URL opened by a clicked link must be that link's destination.
        // Genuine buttons can still start a sign-in or payment window.
        const link=hit.closest('a[href],area[href]');
        if(link&&url){try{const expected=new URL(link.href,location.href),requested=new URL(url,location.href);if(expected.origin!==requested.origin||expected.pathname!==requested.pathname){refused();return null;}}catch{refused();return null;}}
        openedForGesture=true;
      }
      return Reflect.apply(target, self, args);
    },
  });
  try {
    if (window.Notification) {
      Object.defineProperty(Notification, 'permission', { get: () => 'denied', configurable: true });
      Notification.requestPermission = new Proxy(Notification.requestPermission, {
        apply(_t, _s, args) {
          if (typeof args[0] === 'function') setTimeout(() => args[0]('denied'));
          return Promise.resolve('denied');
        },
      });
    }
  } catch {}
  try {
    const perms = navigator.permissions;
    if (perms && perms.query) {
      const query = perms.query;
      perms.query = new Proxy(query, {
        apply(t, self, args) {
          const name = args[0] && args[0].name;
          if (name === 'notifications' || name === 'push') {
            const status = Object.assign(new EventTarget(), { state: 'denied', status: 'denied', name, onchange: null });
            return Promise.resolve(status);
          }
          return Reflect.apply(t, self, args);
        },
      });
    }
  } catch {}
  // 3. Fullscreen only after a real tap. A bare <video> never goes fullscreen alone: it moves into a black frame
  //    <myhrome-fs> that goes fullscreen instead, so the browser's player controls fit on top (fs-controls.cjs),
  //    and goes back to its place afterwards.
  try {
    let framed = null;
    const restore = (expected = framed, force = false) => {
      if (!framed || framed !== expected || (!force && document.fullscreenElement === framed.frame)) return;
      const { frame, video, marker, style, parent } = framed;
      framed = null;
      const playing = !video.paused;
      if (marker.isConnected) marker.replaceWith(video);
      else if (parent?.isConnected && video.parentNode === frame) parent.append(video);
      if (style == null) video.removeAttribute('style');
      else video.setAttribute('style', style);
      frame.remove();
      if (playing && video.paused) video.play().catch(() => {});
    };
    document.addEventListener('fullscreenchange', () => restore());
    document.addEventListener('fullscreenerror', () => restore());
    addEventListener('pagehide', () => restore(framed, true), { once: true });
    const tapped = () => !navigator.userActivation || navigator.userActivation.isActive;
    const frameFor = (video) => {
      const frame = document.createElement('myhrome-fs');
      Object.assign(frame.style, { position: 'fixed', inset: '0', margin: '0', padding: '0', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '2147483647', visibility: 'hidden', pointerEvents: 'none' });
      frame.style.setProperty('visibility','hidden','important');
      frame.style.setProperty('pointer-events','none','important');
      const marker = document.createComment('myhrome-fs');
      const playing = !video.paused;
      video.before(marker);
      framed = { frame, video, marker, style: video.getAttribute('style'), parent: marker.parentNode };
      (document.body || document.documentElement).append(frame);
      frame.append(video);
      Object.assign(video.style, { width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', margin: '0', objectFit: 'contain', position: 'static', transform: 'none', inset: 'auto' });
      if (playing && video.paused) video.play().catch(() => {});
      return frame;
    };
    const request = Element.prototype.requestFullscreen;
    const enter = (el, args, fallback) => {
      if (!tapped()) return Promise.reject(new TypeError('Fullscreen requires a user gesture'));
      if (el instanceof HTMLVideoElement && el.isConnected && !document.fullscreenElement && request) {
        if (framed) return Promise.reject(new TypeError('Fullscreen transition already active'));
        const player=el.closest(playerRoots);
        if(player&&player!==el&&player.querySelectorAll('video').length===1)return Reflect.apply(request,player,args);
        const frame = frameFor(el), attempt = framed;
        try {
          return Promise.resolve(Reflect.apply(request, frame, args)).then(() => {
            if (framed !== attempt || document.fullscreenElement !== frame) throw new TypeError('Fullscreen not granted');
            frame.style.removeProperty('visibility');
            frame.style.removeProperty('pointer-events');
          }).catch(e => { restore(attempt, true); throw e; });
        } catch (e) { restore(attempt, true); return Promise.reject(e); }
      }
      return Reflect.apply(fallback, el, args);
    };
    for (const name of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen', 'mozRequestFullScreen'])
      if (typeof Element.prototype[name] === 'function') Element.prototype[name] = new Proxy(Element.prototype[name], { apply: (target, el, args) => enter(el, args, target) });
    if (typeof HTMLVideoElement.prototype.webkitEnterFullscreen === 'function')
      HTMLVideoElement.prototype.webkitEnterFullscreen = new Proxy(HTMLVideoElement.prototype.webkitEnterFullscreen, { apply: (target, el, args) => enter(el, [], target) });
  } catch {}
  // Page scripts must not start native floating playback on ordinary play/scroll/blur.
  // Floating video is deliberately disabled in Myhrome.
  try {
    const pip = HTMLVideoElement.prototype.requestPictureInPicture;
    if (typeof pip === 'function') HTMLVideoElement.prototype.requestPictureInPicture = new Proxy(pip, {
      apply() { return Promise.reject(new DOMException('Picture-in-picture is disabled in Myhrome', 'NotAllowedError')); },
    });
    const documentPip = window.documentPictureInPicture;
    if (documentPip && typeof documentPip.requestWindow === 'function') {
      const proto = Object.getPrototypeOf(documentPip);
      const requestWindow = proto.requestWindow;
      if (typeof requestWindow === 'function') proto.requestWindow = new Proxy(requestWindow, {
        apply() { return Promise.reject(new DOMException('Picture-in-picture is disabled in Myhrome', 'NotAllowedError')); },
      });
    }
  } catch {}
  try {
    if (window.PushManager && PushManager.prototype.permissionState)
      PushManager.prototype.permissionState = new Proxy(PushManager.prototype.permissionState, {
        apply: () => Promise.resolve('denied'),
      });
  } catch {}
}

const { qualityBridgeSource } = require('./quality.cjs');
// The quality bridge lets the fullscreen overlay read and set the site player's video quality (Windows).
const pageGuardSource = '(' + pageGuard.toString() + ')(' + JSON.stringify(PLAYER_ROOTS) + ');' + qualityBridgeSource;
module.exports = { pageGuard, pageGuardSource };

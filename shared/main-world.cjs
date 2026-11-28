'use strict';
// Runs in the page's own JavaScript world at document start (Windows: preload, Android: background injection).
// 1. window.open only after a real click on something clickable. Pop-unders that hijack any click on the page
//    are refused when they leave the site.
//    During a tap on a video nothing may open at all (see video-guard.cjs).
// 2. Push notification soft prompts ("Allow notifications?") never appear: the page sees the permission as denied.
function pageGuard() {
  if (window.__myhromeGuard) return;
  Object.defineProperty(window, '__myhromeGuard', { value: true });
  const clickable = 'a[href],button,[role=button],[role=link],[role=menuitem],[role=tab],input,select,label,summary,area';
  let last = null,
    lastTime = 0;
  addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted) return;
      last = e.composedPath()[0];
      lastTime = Date.now();
    },
    true,
  );
  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || (e.key !== 'Enter' && e.key !== ' ')) return;
      last = document.activeElement;
      lastTime = Date.now();
    },
    true,
  );
  function sameSite(url) {
    try {
      const a = new URL(url, location.href).hostname.split('.').slice(-2).join('.');
      const b = location.hostname.split('.').slice(-2).join('.');
      return a === b;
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
    return s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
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
      if (url && !sameSite(url) && !realTarget()) return null;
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
  try {
    if (window.PushManager && PushManager.prototype.permissionState)
      PushManager.prototype.permissionState = new Proxy(PushManager.prototype.permissionState, {
        apply: () => Promise.resolve('denied'),
      });
  } catch {}
}

const pageGuardSource = '(' + pageGuard.toString() + ')();';
module.exports = { pageGuard, pageGuardSource };

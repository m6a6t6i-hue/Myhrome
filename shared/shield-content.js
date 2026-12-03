// Android (GeckoView) protection add-on, page part. Bundled to android/app/src/main/assets/shield/content.js.
import AutoConsent, { evalSnippets } from '@duckduckgo/autoconsent';
import { startContent } from './content-core.cjs';
import { configureBackground } from './calm.cjs';
import { pageGuardSource } from './main-world.cjs';
import { startImageGestures } from './image-gestures.cjs';

let evalSeq = 0;
// Runs code in the page's own world and reads back a boolean (autoconsent checks such as "__tcfapi present").
function inPage(code) {
  const key = 'data-myhrome-eval-' + ++evalSeq + '-' + Math.random().toString(36).slice(2);
  const root = document.documentElement;
  const s = document.createElement('script');
  s.textContent = `try{Promise.resolve((function(){return ${code}})()).then(function(v){document.documentElement.setAttribute(${JSON.stringify(key)},v?'1':'0')},function(){document.documentElement.setAttribute(${JSON.stringify(key)},'0')})}catch(e){document.documentElement.setAttribute(${JSON.stringify(key)},'0')}`;
  (document.head || root).appendChild(s);
  s.remove();
  return new Promise((resolve) => {
    let n = 0;
    const check = () => {
      const v = root.getAttribute(key);
      if (v !== null || ++n > 40) {
        root.removeAttribute(key);
        resolve(v === '1');
      } else setTimeout(check, 25);
    };
    check();
  });
}

if (/^https?:$/.test(location.protocol)) {
  configureBackground(window);
  try {
    if (/^image\//.test(document.contentType || '')) {
      // the app keeps its own two-finger page turn away from an image that turns itself
      const start = () => { if (startImageGestures(document)) browser.runtime.sendNativeMessage('myhrome_motion', { type: 'image-doc', url: location.href }).catch(() => {}); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
      else start();
    }
  } catch {}

  // pop-up guard and notification denial, before page scripts
  try {
    const s = document.createElement('script');
    s.textContent = pageGuardSource;
    (document.head || document.documentElement).appendChild(s);
    s.remove();
  } catch {}

  const blockedListeners = [];
  browser.runtime.onMessage.addListener((m) => {
    if (m?.type === 'blocked' && Array.isArray(m.urls)) for (const fn of blockedListeners) fn(m.urls);
  });

  const ready=()=>{if(window.top===window)browser.runtime.sendNativeMessage('myhrome_motion',{type:'veil-ready',url:location.href}).catch(()=>{});};
  window.addEventListener('pageshow',e=>{if(e.persisted)ready();});
  startContent({
    AutoConsent,
    onVeilReady:ready,
    onVeilReveal:ready,
    veilSpinner:false,
    scrollFriendly:true,
    status: () => browser.runtime.sendMessage({ type: 'status' }),
    cosmetics: (m) => browser.runtime.sendMessage({ type: 'cosmetics', ...m }),
    consentInit: (url, mainFrame) => browser.runtime.sendMessage({ type: 'consent-init', url, mainFrame }),
    evaluate: (code, snippetId) => {
      const fn = snippetId && evalSnippets[snippetId];
      return inPage(fn ? '(' + fn.toString() + ')()' : '(' + code + ')');
    },
    onBlocked: (fn) => blockedListeners.push(fn),
    armTap: (on) => browser.runtime.sendMessage({ type: 'tap-guard', on: !!on }).catch(() => {}),
  });
}

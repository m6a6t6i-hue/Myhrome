// Scroll benchmark: the Android page pipeline (Shield content + Media bridge) in a plain browser page.
// The extension APIs are stubbed by the bench init script (window.browser); cosmetics come from the real engine.
import AutoConsent from '@duckduckgo/autoconsent';
import { startContent } from '../../../shared/content-core.cjs';
import { configureBackground } from '../../../shared/calm.cjs';

const style = (css) => {
  window.__bench.css++;
  const s = document.createElement('style');
  s.textContent = css;
  (document.head || document.documentElement).append(s);
};
configureBackground(window);
startContent({
  AutoConsent,
  veil: false,
  scrollFriendly: true,
  status: () => window.__myh_status(location.href),
  cosmetics: async (m) => {
    window.__bench.cosmetics++;
    const r = await window.__myh_cosmetics(location.href, m);
    // Android: the background injects the styles itself (tabs.insertCSS); here a <style> stands in for it.
    if (r && r.styles) style(r.styles);
    return r && { enabled: true, extended: r.extended };
  },
  consentInit: (url, mainFrame) => window.__myh_consent(url, mainFrame),
  evaluate: async (code) => !!(0, eval)(code),
  onBlocked: (fn) => window.__bench.blocked.push(fn),
});
// Media bridge after the Shield part, as two separate content scripts would be; a failure must not hide the other.
// (manifest: run_at document_idle)
const media = () => { try { require('../../../shared/android-media.js'); } catch (e) { console.error('bench media', e && e.stack || e); } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', media, { once: true });
else media();

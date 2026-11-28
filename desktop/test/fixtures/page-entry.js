// Test harness: the Windows preload pipeline running in a plain Chromium page (main world).
import AutoConsent from '@duckduckgo/autoconsent';
import { startContent } from '../../../shared/content-core.cjs';
import { installPlayer } from '../../../shared/player.js';
const blocked = [];
window.__myhromeBlocked = (urls) => blocked.forEach((fn) => fn(urls));
window.__saved = [];
window.__recorded = [];
const style = (css) => {
  const s = document.createElement('style');
  s.textContent = css;
  (document.head || document.documentElement).append(s);
};
startContent({
  AutoConsent,
  status: () => window.__myh_status(location.href),
  cosmetics: (m) => window.__myh_cosmetics(location.href, m),
  insertCSS: style,
  consentInit: (url, mainFrame) => window.__myh_consent(url, mainFrame),
  evaluate: async (code) => !!(0, eval)(code),
  onBlocked: (fn) => blocked.push(fn),
});
window.__player = installPlayer({
  openShadow: true,
  resolve: window.__resolve !== false,
  audioFormat: 'MP3',
  save: async (m) => (window.__saved.push(m), 'ok'),
  record: async (v, audio) => window.__recorded.push({ audio, time: v.currentTime }),
  manifests: async () => [],
});

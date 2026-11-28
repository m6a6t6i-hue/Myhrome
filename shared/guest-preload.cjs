'use strict';
// Windows (Electron) preload for every page frame. Bundled into desktop/src/guest-preload.cjs by tools/prepare-assets.cjs.
const { ipcRenderer, webFrame } = require('electron');
const { default: AutoConsent, evalSnippets } = require('@duckduckgo/autoconsent');
const { startContent } = require('./content-core.cjs');
const { recordElement } = require('./record.cjs');
const { installPlayer } = require('./player.js');

const web = /^https?:$/.test(location.protocol);

// 1. Page guard and scriptlets, synchronously, before any page script runs.
if (web) {
  try {
    const start = ipcRenderer.sendSync('myhrome:frame-start', location.href);
    if (start && typeof start.code === 'string' && start.code) webFrame.executeJavaScript(start.code).catch(() => {});
  } catch {}
}

function mainWorld(code) {
  return webFrame.executeJavaScript(code);
}

// 2. Cosmetic filters, cleanup, consent.
if (web)
  startContent({
    AutoConsent,
    status: () => ipcRenderer.invoke('myhrome:site-protection'),
    cosmetics: (m) => ipcRenderer.invoke('myhrome:cosmetics', m),
    insertCSS: (css) => webFrame.insertCSS(css, { cssOrigin: 'user' }),
    consentInit: (url, mainFrame) => ipcRenderer.invoke('myhrome:consent-init', { url, mainFrame }),
    evaluate: (code, snippetId) => {
      const fn = snippetId && evalSnippets[snippetId];
      return mainWorld(fn ? '(' + fn.toString() + ')()' : code).then((r) => !!r);
    },
    onBlocked: (cb) => ipcRenderer.on('myhrome:blocked', (_e, urls) => Array.isArray(urls) && cb(urls)),
    armTap: (on) => ipcRenderer.send('myhrome:tap-guard', !!on),
  });

// 3. Video / audio context menu.
if (web) {
  let player;
  const bridge = {
    begin: (m) => ipcRenderer.invoke('record-begin', m),
    write: (id, b) => ipcRenderer.invoke('record-write', id, b),
    end: (id, ok) => ipcRenderer.invoke('record-end', id, ok),
    fallback: (audio) => ipcRenderer.invoke('record-tab', audio),
    notice: (m) => player?.toast(m),
    listen: (id, cb) => {
      const fn = (_e, i) => {
        if (i === id) cb();
      };
      ipcRenderer.on('record-stop', fn);
      return () => ipcRenderer.removeListener('record-stop', fn);
    },
  };
  const unwrap = (e) => {
    throw Error(String(e?.message || e).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
  };
  player = installPlayer({
    resolve: true,
    audioFormat: 'MP3',
    save: (m) => ipcRenderer.invoke('myhrome:save-player', m).catch(unwrap),
    record: (v, audio) => recordElement(v, audio, bridge).catch(unwrap),
    manifests: () => ipcRenderer.invoke('myhrome:manifests'),
  });
  ipcRenderer.on('myhrome:toast', (_e, text) => player.toast(String(text)));
}

'use strict';
// Windows (Electron) preload for every page frame. Bundled into desktop/src/guest-preload.cjs by tools/prepare-assets.cjs.
const { ipcRenderer, webFrame } = require('electron');
const { default: AutoConsent, evalSnippets } = require('@duckduckgo/autoconsent');
const { startContent } = require('./content-core.cjs');
const { recordElement } = require('./record.cjs');
const { installPlayer } = require('./player.js');
const { startFullscreenControls } = require('./fs-controls.cjs');
const { startLogins } = require('./logins.cjs');
const { startReader } = require('./reader.cjs');
const { startTabSync } = require('./tab-sync.cjs');
const { setLang } = require('./i18n.cjs');
const { isGoogleSignIn } = require('./google-signin-policy.cjs');


// Turns image bytes (data URL) into a PNG data URL through a canvas.
async function toPng(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return c.toDataURL('image/png');
}

const web = /^https?:$/.test(location.protocol);
const interactivePage = web && !isGoogleSignIn(location.href);
let playerAccent='#9dc1d4';

// 1. Page guard and scriptlets, synchronously, before any page script runs.
if (web) {
  try {
    const start = ipcRenderer.sendSync('myhrome:frame-start', location.href);
    if(start&&['pl','en'].includes(start.lang))setLang(start.lang);
    if(/^#[0-9a-f]{6}$/i.test(start?.accent||''))playerAccent=start.accent;
    if (start && typeof start.code === 'string' && start.code) webFrame.executeJavaScript(start.code).catch(() => {});
  } catch {}
}

function mainWorld(code) {
  return webFrame.executeJavaScript(code);
}

// 2. Cosmetic filters, cleanup, consent.
const motionReady=()=>{if(window.top===window)ipcRenderer.send('myhrome:veil-ready',{url:location.href,domReady:document.readyState!=='loading'});};
if(web&&window.top===window)window.addEventListener('pageshow',e=>{if(e.persisted)motionReady();});
if (web && !interactivePage && window.top===window) {
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',motionReady,{once:true});else motionReady();
}
if (interactivePage)
  startContent({
    AutoConsent,
    onVeilReady:motionReady,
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

// 3. Saved logins: fill and offer to save (the main process answers only for this frame's own origin).
if (interactivePage)
  startLogins(document, {
    fetch: () => ipcRenderer.invoke('myhrome:logins-for'),
    save: (m) => ipcRenderer.send('myhrome:login-submit', m),
  });

// 4. Video / audio context menu.
if (interactivePage) {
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
    saveImage: (m) => ipcRenderer.invoke('myhrome:save-image', m).catch(unwrap),
    copyImage: async (url) => {
      const raw = await ipcRenderer.invoke('myhrome:fetch-image', url).catch(unwrap);
      await ipcRenderer.invoke('myhrome:clip-image', await toPng(raw));
      return 'Skopiowano obraz.';
    },
    openTab: (url) => ipcRenderer.send('myhrome:open-tab', url),
  });
  ipcRenderer.on('myhrome:toast', (_e, text) => player.toast(String(text)));
  // seek bar, speed and the rest over every fullscreen video
  const fullscreenControls=startFullscreenControls({accent:playerAccent,saveFull:(v,x,y)=>player.downloadFull(v,x,y),saveClip:async(v,a,b)=>ipcRenderer.invoke('myhrome:save-clip',await require('./clip-range.cjs').clipRequest(v,a,b,()=>ipcRenderer.invoke('myhrome:manifests'))).catch(unwrap)});
  ipcRenderer.on('myhrome:player-theme',(_e,accent)=>fullscreenControls.setAccent(accent));
  // reader view, top document only
  if (window.top === window) {
    let reader = null;
    ipcRenderer.on('myhrome:reader', () => {
      reader ||= startReader(document);
      const message = reader.toggle();
      if (message) player.toast(message);
    });
  }
}

// 9. Synced tab: scroll and video mirrored with another Myhrome in the local network (top frame only).
if (interactivePage && window.top === window) {
  const tabSync = startTabSync({ send: (m) => ipcRenderer.send('myhrome:sync-state', m) });
  ipcRenderer.on('myhrome:sync', (_e, m) => tabSync.message(m));
  ipcRenderer.send('myhrome:sync-hello');
}

// Notepad tab (myhrome://note/): load, save and receive the synced content through the main process.
if (location.protocol === 'myhrome:' && location.hostname === 'note') {
  const { contextBridge } = require('electron');
  const remote = [];
  ipcRenderer.on('myhrome:note-remote', (_e, html) => remote.forEach((f) => f(String(html || ''))));
  contextBridge.exposeInMainWorld('noteHost', {
    load: () => ipcRenderer.invoke('myhrome:note-load'),
    save: (html,title,expected) => ipcRenderer.invoke('myhrome:note-save',String(html||''),String(title||''),String(expected||'')),
    onRemote: (cb) => remote.push(cb),
    image: (url) => ipcRenderer.invoke('myhrome:note-image', String(url || '')),
  });
}

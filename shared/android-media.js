// Android media add-on, page part. Bundled to android/app/src/main/assets/media-bridge/media.js.
// Native messages to MainActivity stay as before: save-player, capture, media.
import { installPlayer } from './player.js';
import { startReader } from './reader.cjs';
import { startFullscreenControls, enterFullscreen } from './fs-controls.cjs';
import { tr } from './i18n.cjs';
import { startTabSync } from './tab-sync.cjs';
import { fillForm } from '../desktop/src/form-fill.cjs';

(() => {
  'use strict';
  let port;
  try {
    port = browser.runtime.connectNative('myhrome');
  } catch {
    return;
  }
  const streams = async () => [
    ...new Set([
      ...performance
        .getEntriesByType('resource')
        .map((r) => r.name)
        .filter((u) => /^https?:/.test(u) && /\.(m3u8|mpd)(?:[?#]|$)/i.test(u)),
      ...((await browser.runtime.sendMessage({ type: 'manifests' }).catch(() => [])) || []),
    ]),
  ];
  // seek bar, speed and the rest over every fullscreen video; swipes set the phone's own volume and brightness
  let levelWait = null;
  const fullscreenControls=startFullscreenControls({
    fitVideo: true,
    levels: {
      get: () =>
        new Promise((resolve, reject) => {
          levelWait = resolve;
          port.postMessage({ type: 'levels' });
          setTimeout(() => reject(Error('no levels')), 1000);
        }),
      set: (kind, value) => port.postMessage({ type: 'level', kind, value }),
    },
  });
  let pip=null;
  function finishPip(token){
    if(!pip||pip.token!==token)return;
    const state=pip;pip=null;clearTimeout(state.timer);
    fullscreenControls.finishPip();
    if(document.fullscreenElement===state.frame)document.exitFullscreen().catch(()=>{});
  }
  async function preparePip(v){
    if(pip||window.top!==window||document.fullscreenElement||!v.isConnected||!v.videoWidth||!v.videoHeight||v.readyState<2)
      throw Error(tr('Uruchom obraz w obrazie z filmu na stronie, poza pełnym ekranem.'));
    const token=Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
    const state={token,frame:null,timer:0};pip=state;
    try{
      const fullscreen=enterFullscreen(v);
      const playing=v.paused?v.play():Promise.resolve();
      await Promise.all([fullscreen,playing]);
      state.frame=document.fullscreenElement;
      if(pip!==state||!fullscreenControls.preparePip(v))throw Error(tr('Ten odtwarzacz nie pozwala na obraz w obrazie.'));
      // Allow the dedicated video surface to be painted before Android shrinks it.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(pip!==state||document.fullscreenElement!==state.frame||v.parentElement!==state.frame||v.paused||!v.isConnected)throw Error(tr('Ten odtwarzacz nie pozwala na obraz w obrazie.'));
      state.timer=setTimeout(()=>finishPip(token),4500);
      port.postMessage({type:'explicit-pip',token,width:v.videoWidth,height:v.videoHeight});
    }catch(e){if(!state.frame&&document.fullscreenElement?.tagName==='MYHROME-FS'&&v.parentElement===document.fullscreenElement)state.frame=document.fullscreenElement;finishPip(token);throw e;}
  }
  document.addEventListener('fullscreenchange',()=>{if(pip?.frame&&document.fullscreenElement!==pip.frame){const token=pip.token;finishPip(token);try{port.postMessage({type:'pip-ended',token});}catch{}}});
  installPlayer({
    // players without a file (YouTube, SoundCloud, Bandcamp): the app finds the streams itself
    resolve: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|soundcloud\.com|bandcamp\.com)$/.test(location.hostname),
    audioFormat: 'M4A',
    enterPip: preparePip,
    save: async (m) => {
      if (m.resolve) {
        port.postMessage({ type: 'save-player', resolve: true, page: window.top === window ? location.href : m.page, audio: !!(m.audio || m.only) });
        return tr('Szukam pliku wideo. Postęp w powiadomieniach.');
      }
      port.postMessage({ type: 'save-player', url: m.url, audio: !!m.audio, only: !!m.only, stream: !!m.stream });
      return tr('Dodano do pobierania. Postęp w powiadomieniach.');
    },
    record: async (v, audio) => {
      if (v.mediaKeys) throw Error(tr('Ten materiał jest chroniony DRM. Nagrywanie nie jest możliwe.'));
      if (v.paused) await v.play().catch(() => {});
      if (!audio && !document.fullscreenElement) enterFullscreen(v).catch(() => {});
      port.postMessage({ type: 'capture', audio });
    },
    manifests: streams,
    chooseStreams: async (urls, audio, only) => { port.postMessage({type:'choose-streams', urls:[...new Set(urls)].slice(0,16), audio, only}); },
    saveImage: async (m) => {
      if (!/^https?:/i.test(m.url)) throw Error(tr('Tego obrazu nie da się zapisać jako pliku.'));
      port.postMessage({ type: 'save-player', url: m.url, image: true });
      return tr('Zapisuję obraz w Pobrane / Myhrome.');
    },
    copyImage: async (url) => {
      // the add-on may fetch across sites; the bytes become a PNG on a canvas that is never tainted
      try {
        const blob = await (await fetch(url, { credentials: 'include' })).blob();
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        const png = await new Promise((r) => c.toBlob(r, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        return tr('Skopiowano obraz.');
      } catch {
        await navigator.clipboard.writeText(url).catch(() => {});
        return tr('Ten telefon nie przyjmuje obrazów w schowku z przeglądarki. Skopiowałem adres obrazu.');
      }
    },
    openTab: (url) => port.postMessage({ type: 'open-tab', url }),
  });

  let reader = null;
  let timer,
    closed = false;
  function scan() {
    if (closed) return;
    const rows = [];
    const seen = new Set();
    function add(url, type, tag) {
      if (rows.length >= 150 || !/^https?:\/\//i.test(url) || seen.has(url)) return;
      seen.add(url);
      rows.push({ url, type, tag });
    }
    for (const element of document.querySelectorAll('video,audio,video source,audio source,a[href]')) {
      const url = element.currentSrc || element.src || element.href || '';
      if (element.tagName === 'A' && !/\.(?:mp4|webm|mp3|m4a|aac|flac|ogg|opus|wav|m3u8|mpd)(?:[?#]|$)/i.test(url)) continue;
      add(url, element.type || '', element.tagName);
    }
    for (const resource of performance.getEntriesByType('resource').slice(-400)) {
      let type = '';
      try {
        type = new URL(resource.name).searchParams.get('mime') || '';
      } catch {}
      if (/\.(?:mp4|webm|mp3|m4a|aac|m3u8|mpd)(?:[?#]|$)/i.test(resource.name) || /^(?:audio|video)\//.test(type)) add(resource.name, type, 'RESOURCE');
    }
    try {
      port.postMessage({ type: 'media', page: location.href, items: rows });
    } catch {}
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(scan, 650);
  }
  const tabSync = startTabSync({ send: (m) => port.postMessage({ type: 'sync-state', ...m }) });
  port.onMessage.addListener((message) => {
    tabSync.message(message);
    if (message?.type === 'levels' && levelWait) {
      levelWait(message);
      levelWait = null;
    }
    if (message?.type === 'fill-form' && window.top === window && location.protocol === 'https:' && location.href === message.url) {
      let count=0;try{count=fillForm(message.url,message.profile);}catch{}
      port.postMessage({type:'form-filled',token:message.token,count});
    }
    if (message?.type === 'scan') scan();
    if (message?.type === 'fullscreen-layout') fullscreenControls.refresh();
    if(message?.type==='pip-state'&&pip?.token===message.token){
      if(message.active){clearTimeout(pip.timer);pip.timer=0;}
      else finishPip(message.token);
    }
    if (message?.type === 'reader' && window.top === window) {
      reader ||= startReader(document);
      const text = reader.toggle();
      if (text) port.postMessage({ type: 'toast', text });
    }
  });
  const observer = new MutationObserver(schedule);
  port.onDisconnect.addListener(() => {
    if(pip)finishPip(pip.token);
    closed = true;
    clearTimeout(timer);
    observer.disconnect();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  document.addEventListener('loadedmetadata', schedule, true);
  document.addEventListener('play', schedule, true);
  addEventListener(
    'pagehide',
    () => {
      observer.disconnect();
      clearTimeout(timer);
    },
    { once: true },
  );
  scan();
})();

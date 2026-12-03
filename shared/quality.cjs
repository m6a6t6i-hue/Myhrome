'use strict';
// Video quality of the site's own player, for the Myhrome fullscreen overlay.
// The players keep their quality API in the page's JavaScript world, so the adapter runs there:
//  - Android (Gecko content script): directly through wrappedJSObject (not subject to the page's CSP),
//  - Windows (isolated preload world): through a small bridge in the page guard (DOM events, JSON strings).
// Supported: YouTube (desktop and mobile), JW Player, video.js with the quality-levels plugin.
// Every result crosses worlds as a JSON string: {current, list:[{id,label}]} or null.

function qualityAdapter(win, video, op, value) {
  const NAMES = { highres: '4320p', hd2880: '2880p', hd2160: '2160p', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p', auto: 'Auto' };
  const out = (x) => JSON.stringify(x === undefined ? null : x);
  try {
    // YouTube: the player element carries the API
    const yt = video.closest && video.closest('#movie_player,.html5-video-player');
    if (yt && typeof yt.getAvailableQualityLevels === 'function') {
      if (op === 'set') {
        const q = String(value);
        if (typeof yt.setPlaybackQualityRange === 'function') yt.setPlaybackQualityRange(q, q);
        if (typeof yt.setPlaybackQuality === 'function') yt.setPlaybackQuality(q);
        return out(true);
      }
      const labels = {};
      try {
        const data = typeof yt.getAvailableQualityData === 'function' ? yt.getAvailableQualityData() : null;
        if (data) for (let i = 0; i < data.length; i++) if (data[i] && data[i].quality) labels[String(data[i].quality)] = String(data[i].qualityLabel || '');
      } catch (e) {}
      const levels = Array.prototype.slice.call(yt.getAvailableQualityLevels() || []).map(String);
      const list = levels.map((q) => ({ id: q, label: labels[q] || NAMES[q] || q }));
      return out(list.length > 1 ? { current: String((yt.getPlaybackQuality && yt.getPlaybackQuality()) || ''), list } : null);
    }
    // JW Player
    const jw = video.closest && video.closest('.jwplayer');
    if (jw && typeof win.jwplayer === 'function') {
      const p = win.jwplayer(jw.id || jw);
      if (p && typeof p.getQualityLevels === 'function') {
        if (op === 'set') { p.setCurrentQuality(Number(value)); return out(true); }
        const levels = p.getQualityLevels() || [];
        const list = [];
        for (let i = 0; i < levels.length; i++) list.push({ id: String(i), label: String((levels[i] && levels[i].label) || i) });
        return out(list.length > 1 ? { current: String(p.getCurrentQuality()), list } : null);
      }
    }
    // video.js with videojs-contrib-quality-levels
    const vjs = video.closest && video.closest('.video-js');
    if (vjs && win.videojs && typeof win.videojs.getPlayer === 'function') {
      const p = win.videojs.getPlayer(vjs);
      const ql = p && typeof p.qualityLevels === 'function' ? p.qualityLevels() : null;
      if (ql && ql.length > 1) {
        if (op === 'set') {
          for (let i = 0; i < ql.length; i++) ql[i].enabled = value === 'auto' || String(i) === String(value);
          return out(true);
        }
        const list = [{ id: 'auto', label: 'Auto' }];
        let all = true;
        for (let i = 0; i < ql.length; i++) {
          if (!ql[i].enabled) all = false;
          list.push({ id: String(i), label: ql[i].height ? ql[i].height + 'p' : String(Math.round((ql[i].bitrate || 0) / 1000)) + ' kb/s' });
        }
        return out({ current: all ? 'auto' : String(ql.selectedIndex), list });
      }
    }
  } catch (e) {}
  return out(null);
}

// Page-world bridge (appended to the page guard source).
function qualityBridge(adapter) {
  if (window.__myhromeQuality) return;
  Object.defineProperty(window, '__myhromeQuality', { value: true });
  document.addEventListener('myhrome-quality', (e) => {
    let m;
    try { m = JSON.parse(e.detail); } catch (x) { return; }
    if (!m || typeof m.id !== 'string' || !/^[a-z0-9]{6,32}$/.test(m.id)) return;
    const v = document.querySelector('[data-myhrome-quality="' + m.id + '"]');
    const res = v ? adapter(window, v, m.op === 'set' ? 'set' : 'list', m.value) : 'null';
    document.dispatchEvent(new CustomEvent('myhrome-quality-result', { detail: JSON.stringify({ id: m.id, seq: m.seq, res }) }));
  }, true);
}
const qualityBridgeSource = '(' + qualityBridge.toString() + ')(' + qualityAdapter.toString() + ');';

// Content side: one call per request, through whichever path this world has.
let seq = 0;
function qualityCall(video, op, value) {
  const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
  try {
    if (video.wrappedJSObject && typeof window.wrappedJSObject !== 'undefined')
      return Promise.resolve(parse(qualityAdapter(window.wrappedJSObject, video.wrappedJSObject, op, value)));
  } catch {}
  return new Promise((resolve) => {
    let id = video.getAttribute('data-myhrome-quality');
    if (!id) { id = Math.random().toString(36).slice(2, 14).replace(/[^a-z0-9]/g, '') + 'q0'; video.setAttribute('data-myhrome-quality', id); }
    const mine = ++seq;
    const done = (r) => { document.removeEventListener('myhrome-quality-result', on, true); clearTimeout(timer); resolve(r); };
    const on = (e) => { const m = parse(e.detail); if (m && m.id === id && m.seq === mine) done(parse(m.res)); };
    const timer = setTimeout(() => done(null), 800);
    document.addEventListener('myhrome-quality-result', on, true);
    document.dispatchEvent(new CustomEvent('myhrome-quality', { detail: JSON.stringify({ id, seq: mine, op, value }) }));
  });
}

module.exports = { qualityAdapter, qualityBridgeSource, qualityCall };

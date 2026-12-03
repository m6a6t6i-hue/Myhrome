'use strict';
const { tr } = require('./i18n.cjs');
const { fitFullscreenVideo } = require('./fullscreen-fit.cjs');
const { originalControls, preferredPlayer } = require('./fullscreen-original.cjs');
const { createColorControls, validSegment } = require('./fullscreen-adjustments.cjs');
const { qualityCall } = require('./quality.cjs');
// Our own controls over any fullscreen video: seek bar, play and pause, 10 s back and forward, speed, exit.
// They sit inside the fullscreen element: everything outside it is inert while it is fullscreen. A bare <video>
// cannot hold anything, so a video never goes fullscreen alone: it moves into our black frame <myhrome-fs> and the
// frame goes fullscreen, in the same click (our menu here, page scripts through the page guard). The video goes
// back to its place afterwards. When a video still ends up fullscreen alone (the browser's own fullscreen button):
// Gecko swaps it into the frame (Android allows that without a new tap), Chromium keeps its own controls, which
// have a seek bar and speed.
// Phone: tap shows or hides them, double tap on the left or right third jumps 10 s, a sideways swipe seeks, an up or
// down swipe on the right half sets the volume and on the left half the brightness (opts.levels: the phone's own
// volume and screen brightness; without it the video's volume and a dimming of the picture). PC: the mouse shows them,
// a click plays or pauses, keys: space or K, arrows 5 s, J and L 10 s, < and > speed, F exits.
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const ICON = {
  download: 'M11 3h2v10l3.8-3.8 1.4 1.4L12 17l-6.2-6.4 1.4-1.4L11 13V3zM4 17h2v3h12v-3h2v5H4z',
  play: 'M8 5.5v13l11-6.5z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  back: 'M11.5 7V3.5L6 8l5.5 4.5V9a5.5 5.5 0 1 1-5.5 5.5H4A7.5 7.5 0 1 0 11.5 7z',
  fwd: 'M12.5 7V3.5L18 8l-5.5 4.5V9a5.5 5.5 0 1 0 5.5 5.5H20A7.5 7.5 0 1 1 12.5 7z',
  exit: 'M9 4v5H4v2h7V4zm6 0h-2v7h7V9h-5zM4 13v2h5v5h2v-7zm9 0v7h2v-5h5v-2z',
  rotate: 'M12 5a7 7 0 1 1-7 7H3a9 9 0 1 0 9-9V0L6.5 5.5 12 11z',
  adjust: 'M3 5h9v2H3zm15 0h3v2h-3zM12 3h4v6h-4zM3 11h3v2H3zm9 0h9v2h-9zM6 9h4v6H6zM3 17h12v2H3zm18 0h-2v2h2zM15 15h4v6h-4z',
  volume: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 8.3a5 5 0 0 1 0 7.4l-1.1-1.1a3.5 3.5 0 0 0 0-5.2zM17.8 6a8.2 8.2 0 0 1 0 12l-1.1-1.1a6.7 6.7 0 0 0 0-9.8z',
  mute: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15 9.6l1-1 2.4 2.4 2.4-2.4 1 1-2.4 2.4 2.4 2.4-1 1-2.4-2.4-2.4 2.4-1-1 2.4-2.4z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-6 1 3h-2zm0 20-1-3h2zM2 12l3-1v2zm20 0-3 1v-2zM4.9 4.9l2.8 1.4-1.4 1.4zm14.2 14.2-2.8-1.4 1.4-1.4zM4.9 19.1l1.4-2.8 1.4 1.4zM19.1 4.9l-1.4 2.8-1.4-1.4z',
};
const CSS = `
:host{all:initial}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.root{position:fixed;inset:0;font:500 14px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;cursor:default}
.hud{position:absolute;left:50%;top:22%;transform:translate(-50%,-8px);padding:10px 18px;border-radius:14px;background:rgba(15,17,20,.82);font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;text-align:center;opacity:0;transition:opacity .15s,transform .15s;pointer-events:none;white-space:nowrap}
.hud small{display:block;font-size:13px;font-weight:500;opacity:.75;margin-top:3px}
.hud.on{opacity:1;transform:translate(-50%,0)}
.level{position:absolute;top:50%;width:46px;height:190px;margin-top:-95px;border-radius:23px;background:rgba(15,17,20,.78);display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:8px;padding:10px 0 12px;opacity:0;transition:opacity .15s;pointer-events:none}
.level.on{opacity:1}
.level.l{left:max(28px,env(safe-area-inset-left))}.level.r{right:max(28px,env(safe-area-inset-right))}
.level .meter{position:relative;width:6px;flex:1;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden}
.level .meter i{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:3px}
.level svg{width:22px;height:22px}
.level b{font-size:12px;font-variant-numeric:tabular-nums}
.root.hidden{cursor:none}
.root[hidden]{display:none!important}
.mode-switch{position:absolute;top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);height:32px;min-width:76px;padding:0 12px;box-sizing:border-box;border:1px solid #ffffff30;border-radius:16px;background:#141518bd;font:600 12px/1 system-ui,sans-serif;pointer-events:auto;z-index:3;transition:opacity .2s}
.mode-switch:active{transform:translateX(-50%) scale(.96)}
:host(:not([data-myhrome-original])) .root.hidden+.mode-switch{opacity:0;pointer-events:none}
:host([data-myhrome-original]) .mode-switch{opacity:.85}

.shade{position:absolute;left:0;right:0;bottom:0;height:190px;background:linear-gradient(transparent,rgba(0,0,0,.72));pointer-events:none;transition:opacity .22s}
.top{position:absolute;left:0;right:0;top:0;height:90px;background:linear-gradient(rgba(0,0,0,.45),transparent);pointer-events:none;transition:opacity .22s}
.hidden .shade,.hidden .top,.hidden .bar,.hidden .mid{opacity:0;pointer-events:none}
.quality{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));height:32px;min-width:56px;padding:0 12px;box-sizing:border-box;border:1px solid #ffffff30;border-radius:16px;background:#141518bd;font:700 12px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;z-index:3;transition:opacity .2s}
.quality[hidden]{display:none}
.hidden .quality{opacity:0;pointer-events:none}
.speeds.qualities{top:calc(max(10px,env(safe-area-inset-top)) + 42px);bottom:auto;max-height:calc(100% - 160px);transform-origin:top right}
.speeds.qualities.closed{transform:scale(.94) translateY(-6px)}
.bar{position:absolute;left:0;right:0;bottom:0;padding:0 max(18px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));transition:opacity .22s}
.seek{position:relative;height:34px;display:flex;align-items:center;cursor:pointer;touch-action:none}
.track{position:relative;flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.28);transition:height .15s}
.seek:hover .track,.dragging .track{height:6px}
.buf{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:rgba(255,255,255,.4)}
.fill{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--player-accent,#9dc1d4)}
.knob{position:absolute;top:50%;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.5);transition:transform .15s}
.dragging .knob{transform:scale(1.35)}
.tip{position:absolute;bottom:38px;padding:5px 9px;border-radius:6px;background:rgba(20,22,26,.92);font-variant-numeric:tabular-nums;transform:translateX(-50%);opacity:0;transition:opacity .12s;pointer-events:none;white-space:nowrap}
.dragging .tip{opacity:1}
.row{display:flex;align-items:center;gap:4px;height:48px}
button{all:unset;display:inline-grid;place-items:center;min-width:44px;height:44px;border-radius:22px;cursor:pointer;color:#fff;transition:background .15s,transform .12s}
button:hover{background:rgba(255,255,255,.14)}
button:active{transform:scale(.92)}
svg{width:26px;height:26px;fill:currentColor;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
.time{padding:0 8px;font-variant-numeric:tabular-nums;text-shadow:0 1px 2px rgba(0,0,0,.6);white-space:nowrap}
.live{color:#ff6b6b;font-weight:700;letter-spacing:.5px}
.grow{flex:1}
.speed{padding:0 12px;font-weight:700;font-size:15px;font-variant-numeric:tabular-nums}
.speed.on,.rotate.on,.adjust.on{color:var(--player-accent,#9dc1d4)}
.segment{position:absolute;height:100%;background:var(--player-accent,#9dc1d4);border-radius:2px;pointer-events:none}
.segment[hidden]{display:none}
.tools{position:absolute;right:max(8px,env(safe-area-inset-right));bottom:var(--panel-bottom,108px);width:min(360px,calc(100% - max(8px,env(safe-area-inset-left)) - max(8px,env(safe-area-inset-right))));max-height:var(--panel-room,0px);display:flex;flex-direction:column;overflow:hidden;padding:0;border:1px solid rgba(255,255,255,.12);border-radius:16px;background:rgba(15,17,20,.82);color:#fff;font:500 13px/1.3 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;box-shadow:0 8px 30px #0005;z-index:2}
.tools[hidden],.tools [hidden]{display:none!important}.tools .tool-head{display:flex;align-items:center;gap:4px;padding:6px;background:transparent;border-bottom:1px solid rgba(255,255,255,.10);flex:none}.tools .tool-tab{flex:1;min-width:0}.tools .tool-close{width:36px;flex:none}
.tools .tool-scroll{flex:1 1 auto;min-height:0;min-width:0;max-width:100%;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;padding:8px 12px 10px}.tools .loop-body,.tools .picture-body,.tools .color-grid{min-width:0;max-width:100%}.tools .actions{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}
.tools button{box-sizing:border-box;background:transparent;color:#fff;border-radius:18px;min-width:0;max-width:100%;height:auto;min-height:36px;padding:5px 9px;font-size:13px;text-align:center;overflow-wrap:anywhere;white-space:normal}.tools button:hover{background:rgba(255,255,255,.14)}.tools button.on{background:color-mix(in srgb,var(--player-accent,#9dc1d4) 16%,transparent);color:var(--player-accent,#9dc1d4)}.tools button.on:hover{background:color-mix(in srgb,var(--player-accent,#9dc1d4) 24%,transparent)}.tools button:focus-visible,.tools input:focus-visible{outline:2px solid var(--player-accent,#9dc1d4);outline-offset:-2px}.tools button:disabled{opacity:.35;cursor:default;background:transparent}.tools .tool-close{font-size:22px;font-weight:400}.tools .download-actions button:not(:disabled){color:var(--player-accent,#9dc1d4);background:color-mix(in srgb,var(--player-accent,#9dc1d4) 12%,transparent)}
.tools .slider{display:grid;grid-template-columns:minmax(64px,85px) minmax(0,1fr) 42px;align-items:center;gap:6px;min-height:36px}.tools input{box-sizing:border-box;width:100%;min-width:0;max-width:100%;margin:0;appearance:none;-webkit-appearance:none;height:24px;background:transparent;accent-color:var(--player-accent,#9dc1d4);cursor:pointer;touch-action:none}.tools input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,var(--player-accent,#9dc1d4) 0%,var(--player-accent,#9dc1d4) var(--range-fill,50%),rgba(255,255,255,.28) var(--range-fill,50%),rgba(255,255,255,.28) 100%)}.tools input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border:0;border-radius:50%;background:#fff;margin-top:-5px;box-shadow:0 1px 5px #0006}.tools input::-moz-range-track{height:4px;border-radius:2px;background:rgba(255,255,255,.28)}.tools input::-moz-range-progress{height:4px;border-radius:2px;background:var(--player-accent,#9dc1d4)}.tools input::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006}.tools output{min-width:0;text-align:right;font-variant-numeric:tabular-nums}.tools .marks{font-variant-numeric:tabular-nums;color:rgba(255,255,255,.72);overflow-wrap:anywhere}.tools .reset{box-sizing:border-box;display:grid;width:100%;max-width:100%;margin-top:8px}.tools .download-actions{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:8px;min-width:0}.tools .download-actions button{flex:0 1 76px;min-height:40px;padding:4px 10px}.tools .download-actions button[hidden]{display:none!important}.tools .download-glyph{display:flex;gap:6px;align-items:center;justify-content:center;white-space:nowrap;font-size:10px;font-weight:650;letter-spacing:.25px}.tools .download-glyph svg{width:20px;height:20px;flex:none}
.root.tools-open .mid{opacity:0;pointer-events:none}
.speeds{max-height:var(--panel-room,0px);overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
@media (orientation:landscape) and (min-width:600px){.tools{width:min(560px,calc(100% - 24px))}.tools .color-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}.tools .slider{grid-template-columns:minmax(56px,72px) minmax(0,1fr) 38px;min-height:34px}.tools .reset{margin-top:4px}.tools .actions{margin-bottom:4px}.tools .tool-scroll{padding:6px 10px}.tools .tool-head{padding:4px}}
@media (max-height:350px){.tools button{min-height:32px}.tools .slider{min-height:32px}.tools .tool-scroll{padding-top:4px;padding-bottom:4px}}
.row .grow{min-width:0}
@media (max-width:380px){.row .time{font-size:11px;max-width:94px;overflow:hidden;text-overflow:ellipsis}.row button{flex-shrink:0}}
@media (max-width:480px){.bar{padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}.row{gap:0}.row button{min-width:36px}.row .speed{padding:0 3px}.row .time{padding:0 3px;font-size:12px}.row svg{width:24px;height:24px}}
@media (max-width:340px){.row button{min-width:32px}.row .speed{padding:0 1px}.row .time{font-size:11px;padding:0 2px}.row svg{width:22px;height:22px}}
.speeds{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:var(--panel-bottom,108px);display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:min(92vw,560px);padding:8px;border-radius:14px;background:rgba(20,22,26,.94);box-shadow:0 8px 30px rgba(0,0,0,.5);transform-origin:bottom right;transition:opacity .16s,transform .16s}
.speeds.closed{opacity:0;transform:scale(.94) translateY(6px);pointer-events:none}
.speeds button{min-width:58px;height:40px;border-radius:10px;font-weight:600;font-variant-numeric:tabular-nums;background:rgba(255,255,255,.08)}
.speeds button.on{background:var(--player-accent,#9dc1d4);color:#10212a}
.mid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;gap:44px;align-items:center;transition:opacity .22s}
.mid button{width:64px;height:64px;border-radius:50%;background:rgba(0,0,0,.38)}
.mid button.big{width:80px;height:80px}
.mid svg{width:34px;height:34px}
.mid .big svg{width:44px;height:44px}
.flash{position:absolute;top:50%;width:120px;height:120px;margin-top:-60px;border-radius:50%;background:rgba(255,255,255,.16);display:grid;place-items:center;font-weight:700;opacity:0;transform:scale(.8);transition:opacity .35s,transform .35s;pointer-events:none}
.flash.l{left:12%}.flash.r{right:12%}
.flash.on{opacity:1;transform:none;transition:none}
@media (max-width:520px){.mid{gap:28px}.mid button{width:56px;height:56px}.mid button.big{width:72px;height:72px}.time{font-size:13px}}
@media (pointer:fine){.mid .side{display:none}}
`;
function svg(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICON[name]);
  s.append(p);
  // the jump buttons say how far they go
  if (name === 'back' || name === 'fwd') {
    const t = document.createElementNS(ns, 'text');
    t.setAttribute('x', name === 'back' ? '11.5' : '12.5');
    t.setAttribute('y', '17.2');
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('font-size', '6.2');
    t.setAttribute('font-weight', '700');
    t.setAttribute('font-family', 'system-ui,sans-serif');
    t.textContent = '10';
    s.append(t);
  }
  return s;
}
function clock(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}

const FRAME_STYLE = { position: 'fixed', inset: '0', margin: '0', padding: '0', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '2147483647' };
// Even a stalled fullscreen request may never paint above an ordinary page.
function hidePendingFrame(frame){frame.style.setProperty('visibility','hidden','important');frame.style.setProperty('pointer-events','none','important');}
const VIDEO_STYLE = { width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', margin: '0', objectFit: 'contain', position: 'static', transform: 'none', inset: 'auto' };
let framed = null;
// moves the video into a fresh frame (no fullscreen yet); undone by unframe()
function frameVideo(video) {
  unframe();
  const frame = document.createElement('myhrome-fs');
  Object.assign(frame.style, FRAME_STYLE);hidePendingFrame(frame);
  const marker = document.createComment('myhrome-fs');
  const playing = !video.paused;
  video.before(marker);
  framed = { frame, video, marker, style: video.getAttribute('style'), parent: marker.parentNode };
  (document.body || document.documentElement).append(frame);
  frame.append(video);
  Object.assign(video.style, VIDEO_STYLE);
  if (playing && video.paused) video.play().catch(() => {});
  return frame;
}
function unframe(expected = framed) {
  if (!framed || framed !== expected) return;
  const { frame, video, marker, style, parent } = framed;
  framed = null;
  const playing = !video.paused;
  if (marker.isConnected) marker.replaceWith(video);
  else if (parent?.isConnected && video.parentNode === frame) parent.append(video);
  if (style == null) video.removeAttribute('style');
  else video.setAttribute('style', style);
  frame.remove();
  if (playing && video.paused) video.play().catch(() => {});
}
// our own "play fullscreen" (menu, turning the phone): call inside the user's tap
async function enterFullscreen(video) {
  if (!video?.isConnected) throw Error('Video is no longer on the page');
  if (document.fullscreenElement?.contains(video) || document.fullscreenElement === video) return;
  if (document.fullscreenElement || framed) throw Error('Fullscreen transition already active');
  const originalPlayer=preferredPlayer(video);
  if(originalPlayer){await originalPlayer.requestFullscreen({navigationUI:'hide'});return;}
  const frame = frameVideo(video), attempt = framed;
  try {
    await frame.requestFullscreen({ navigationUI: 'hide' });
    if (framed !== attempt || document.fullscreenElement !== frame) throw Error('Fullscreen not granted');
    frame.style.removeProperty('visibility');
    frame.style.removeProperty('pointer-events');
  } catch (e) {
    unframe(attempt);
    throw e;
  }
}
const gecko = () => typeof navigator !== 'undefined' && /\bGecko\/\d/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);

function startFullscreenControls(opts = {}) {
  let ui = null,
    // the chosen speed carries over to the next video in this page (next episode, autoplay)
    remembered = 1;
  let swapping = false, originalMode = false,accent=/^#[0-9a-f]{6}$/i.test(opts.accent||"")?opts.accent:"#9dc1d4";
  function setAccent(value){if(/^#[0-9a-f]{6}$/i.test(value)){accent=value;ui?.setAccent(value);}}
  const pick = () => {
    const fs = document.fullscreenElement;
    if (!fs) return null;
    if (fs instanceof HTMLVideoElement) return fs;
    let best = null,
      area = 0;
    for (const v of fs.querySelectorAll('video')) {
      const r = v.getBoundingClientRect(),
        a = r.width * r.height;
      if (a > 0 && (a > area || (best && best.paused && !v.paused))) {
        best = v;
        area = a;
      }
    }
    return best;
  };
  const sync = () => {
    const fs = document.fullscreenElement;
    if (!fs) {
      if (swapping) return;
      close();
      unframe();
      return;
    }
    if (fs instanceof HTMLVideoElement) {
      close();
      if (!swapping) bare(fs);
      return;
    }
    const v = pick();
    if (!v) return close();
    if (ui && ui.video === v && ui.parent === fs) { ui.fit(); return ui.raise(); }
    close();
    ui = build(v, fs);
  };
  document.addEventListener('fullscreenchange', () => setTimeout(sync, 0));
  // Native chrome/insets can change the viewport after fullscreenchange.
  let resizeFrame=0;
  const resize=()=>{if(resizeFrame||!document.fullscreenElement)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;sync();});};
  addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  document.addEventListener('fullscreenerror', () => {
    if (framed && document.fullscreenElement !== framed.frame) unframe();
  });
  addEventListener('pagehide', () => { close(); unframe();cancelAnimationFrame(resizeFrame);removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize); }, { once: true });
  // a site that swaps the element (an ad, the next episode) gets the controls moved to the new one
  document.addEventListener('play', (e) => document.fullscreenElement && e.target instanceof HTMLVideoElement && ui?.video !== e.target && sync(), true);
  // the browser's own fullscreen button on a bare <video>
  function bare(video) {
    if (!gecko()) {
      // Chromium: its controls (seek bar, speed in the menu) stay, as the page's own were the ones that asked
      if (!video.controls) {
        video.controls = true;
        const off = () => {
          if (document.fullscreenElement) return;
          video.controls = false;
          document.removeEventListener('fullscreenchange', off);
        };
        document.addEventListener('fullscreenchange', off);
      }
      return;
    }
    // Gecko: out and straight back in, inside our frame
    swapping = true;
    document
      .exitFullscreen()
      .catch(() => {})
      .then(() => enterFullscreen(video))
      .catch(() => {
        video.controls = true;
      })
      .finally(() => {
        swapping = false;
        sync();
      });
  }
  function close() {
    if (!ui) return;
    ui.destroy();
    ui = null;
  }

  function build(video, parent) {
    let fitted=opts.fitVideo ? fitFullscreenVideo(video,parent) : null;
    let angle=0,flipped=false;
    const colors=createColorControls(video);
    const siteControls=originalControls(video,parent);
    let original=false;
    let loopMode='off',pointA=null,pointB=null,loopTimer=0,loopOriginal=video.loop,loopApplied=null;
    // a custom element name: the video guard and the cleanup leave it alone, and it can hold a shadow root
    const host = document.createElement('myhrome-controls');
    Object.assign(host.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', zIndex: '2147483647', display: 'block', pointerEvents: 'auto', opacity: '1', visibility: 'visible' });
    const shadow = host.attachShadow({ mode: opts.openShadow ? 'open' : 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS+'\n:host{--player-accent:'+accent+'}';
    const el = (tag, cls, ...kids) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      n.append(...kids);
      return n;
    };
    // Buttons act on the window's capture phase, before any page handler. Site players (YouTube mobile) swallow
    // taps on their fullscreen container: they cancel the click or handle the touch themselves, so a tap on
    // "Pobierz wideo" reached the player instead of the button. A tap on one of our buttons now never reaches
    // the page at all; the button fires on pointerup (or on a keyboard click).
    const actions = new WeakMap();
    const btn = (icon, label, fn, cls = '') => {
      const b = el('button', cls, typeof icon === 'string' && ICON[icon] ? svg(icon) : icon);
      b.setAttribute('aria-label', label);
      b.title = label;
      actions.set(b, fn);
      return b;
    };
    const fire = (b) => {
      if (b.disabled) return;
      try { actions.get(b)(); } finally { poke(); }
    };
    const TAP_EVENTS = ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'];
    // The overlay lives in a closed shadow root: seen from the window, an event's path stops at the host, so the
    // button under the finger is found through the shadow root itself (point, or focus for a keyboard click).
    const buttonAt = (e) => {
      if (e.type === 'click' && e.detail === 0) {
        const f = shadow.activeElement;
        return f && actions.has(f) ? f : null;
      }
      const p = e.changedTouches?.[0] || e;
      if (!Number.isFinite(p.clientX) || !Number.isFinite(p.clientY)) return null;
      for (let n = shadow.elementFromPoint(p.clientX, p.clientY); n && n !== shadow; n = n.parentNode) if (actions.has(n)) return n;
      return null;
    };
    const onTap = (e) => {
      if (!host.isConnected) return;
      if (!e.composedPath().includes(host)) return;
      const b = buttonAt(e);
      if (!b) return;
      e.stopPropagation();
      if (e.type === 'pointerup' && e.isPrimary !== false && (e.pointerType !== 'mouse' || e.button === 0)) {
        if (e.cancelable) e.preventDefault();
        fire(b);
      } else if (e.type === 'click') {
        e.preventDefault();
        if (e.detail === 0) fire(b);
      } else if (e.type === 'touchend' || e.type === 'contextmenu' || e.type === 'dblclick') {
        if (e.cancelable) e.preventDefault();
      }
    };
    for (const t of TAP_EVENTS) addEventListener(t, onTap, { capture: true, passive: false });
    const fill = el('div', 'fill'),
      buf = el('div', 'buf'),
      knob = el('div', 'knob'),
      segment = el('div','segment'),
      track = el('div', 'track', buf, fill, segment, knob),
      tip = el('div', 'tip'),
      seek = el('div', 'seek', track, tip);
    const playBtn = btn('pause', tr('Odtwórz lub wstrzymaj'), toggle),
      bigPlay = btn('pause', tr('Odtwórz lub wstrzymaj'), toggle, 'big'),
      time = el('span', 'time'),
      speedBtn = btn('1×', tr('Szybkość odtwarzania'), () => {setToolsOpen(false);qualities.classList.add('closed');speeds.classList.toggle('closed');}, 'speed'),
      speeds = el('div', 'speeds closed');
    // quality of the site's own player (YouTube, JW Player, video.js); the button only shows when it has a choice
    const qualities = el('div', 'speeds qualities closed');
    let qualityState = null, qualityBusy = false;
    const qualityBtn = btn('Auto', tr('Jakość wideo'), () => {
      const open = qualities.classList.contains('closed');
      closeMenus();
      if (open) { qualities.classList.remove('closed'); refreshQuality(); }
    }, 'quality');
    qualityBtn.hidden = true;
    function closeMenus() { setToolsOpen(false); speeds.classList.add('closed'); qualities.classList.add('closed'); }
    function paintQuality() {
      const st = qualityState;
      qualityBtn.hidden = !st;
      if (!st) { qualities.classList.add('closed'); return; }
      const cur = st.list.find((q) => q.id === st.current);
      qualityBtn.textContent = cur ? cur.label : 'Auto';
      qualities.replaceChildren(...st.list.map((q) => {
        const b = btn(q.label, tr('Jakość ') + q.label, () => setQuality(q.id), q.id === st.current ? 'on' : '');
        return b;
      }));
    }
    async function refreshQuality() {
      if (qualityBusy || original) return;
      qualityBusy = true;
      try {
        const r = await qualityCall(video, 'list');
        qualityState = r && Array.isArray(r.list) && r.list.length > 1 ? r : null;
        paintQuality();
      } catch {} finally { qualityBusy = false; }
    }
    async function setQuality(id) {
      qualities.classList.add('closed');
      try { await qualityCall(video, 'set', id); } catch {}
      if (qualityState) { qualityState.current = id; paintQuality(); }
      setTimeout(refreshQuality, 1200);
    }
    const rotateBtn=btn('rotate',tr('Obróć wideo o 90°'),rotateVideo,'rotate');
    rotateBtn.setAttribute('aria-pressed','false');
    function geometry(){
      if(!fitted&&(angle||flipped))fitted=fitFullscreenVideo(video,parent);
      if(fitted){if(!angle&&!flipped&&!opts.fitVideo){fitted.restore();fitted=null;}else fitted.setRotation(angle,flipped);}
      rotateBtn.classList.toggle('on',angle!==0);
      rotateBtn.setAttribute('aria-pressed',String(angle!==0));
      flipBtn.classList.toggle('on',flipped);flipBtn.setAttribute('aria-pressed',String(flipped));
    }
    function rotateVideo(){angle=(angle+90)%360;geometry();speeds.classList.add('closed');qualities.classList.add('closed');}
    const tools=el('div','tools');tools.hidden=true;
    const toolsBtn=btn('adjust',tr('Ustawienia wideo'),()=>{setToolsOpen(tools.hidden);speeds.classList.add('closed');qualities.classList.add('closed');},'adjust');
    function setToolsOpen(open){tools.hidden=!open;root.classList.toggle('tools-open',open);updateTools();if(open)layoutPanels();}
    const loopBody=el('div','loop-body'),pictureBody=el('div','picture-body');pictureBody.hidden=true;
    const toolScroll=el('div','tool-scroll',loopBody,pictureBody);
    const loopTab=btn(tr('Pętla'),tr('Pętla'),()=>selectTool('loop'),'tool-tab loop-tab on');
    const pictureTab=btn(tr('Obraz'),tr('Obraz'),()=>selectTool('picture'),'tool-tab picture-tab');
    const closeTools=btn('×',tr('Zamknij'),()=>setToolsOpen(false),'tool-close');
    function selectTool(which){const pic=which==='picture';loopBody.hidden=pic;pictureBody.hidden=!pic;loopTab.classList.toggle('on',!pic);pictureTab.classList.toggle('on',pic);loopTab.setAttribute('aria-pressed',String(!pic));pictureTab.setAttribute('aria-pressed',String(pic));toolScroll.scrollTop=0;}
    const loopOff=btn(tr('Wyłącz'),tr('Wyłącz pętlę'),()=>setLoop('off'),'loop-off');
    const loopAll=btn(tr('Cały film'),tr('Zapętl cały film'),()=>setLoop('all'),'loop-all');
    const markA=btn(tr('Ustaw A'),tr('Ustaw punkt A'),()=>{pointA=video.currentTime;pointB=null;setLoop('off');},'mark-a');
    const markB=btn(tr('Ustaw B'),tr('Ustaw punkt B'),()=>{if(validSegment(pointA,video.currentTime,video.duration)){pointB=video.currentTime;setLoop('ab');video.currentTime=pointA;}},'mark-b');
    const marks=el('div','marks');
    const clipStatus=el('div','marks');clipStatus.setAttribute('aria-live','polite');clipStatus.hidden=true;
    let clipBusy=false,fullBusy=false;
    const downloadGlyph=label=>el('span','download-glyph',svg('download'),el('span','',label));
    const saveClip=btn(downloadGlyph('A–B'),tr('Pobierz fragment A–B'),async()=>{
      if(clipBusy||fullBusy||!opts.saveClip||!validSegment(pointA,pointB,video.duration)||video.mediaKeys)return;
      const a=pointA,b=pointB;clipBusy=true;clipStatus.hidden=false;clipStatus.textContent=tr('Przygotowanie');updateTools();
      try{const msg=await opts.saveClip(video,a,b);clipStatus.textContent=msg||tr('Wybierz materiał');}
      catch(e){clipStatus.textContent=tr('Nie udało się przygotować fragmentu A–B.');}
      finally{clipBusy=false;updateTools();}
    },'clip-download');saveClip.hidden=!opts.saveClip;
    const saveFull=btn(downloadGlyph('FULL'),tr('Pobierz cały film'),async()=>{
      if(fullBusy||clipBusy||!opts.saveFull||video.mediaKeys)return;
      const r=saveFull.getBoundingClientRect();fullBusy=true;clipStatus.hidden=false;clipStatus.textContent=tr('Przygotowanie');updateTools();
      try{const msg=await opts.saveFull(video,r.left,r.top);clipStatus.textContent=typeof msg==='string'?msg:'';clipStatus.hidden=!clipStatus.textContent;}
      catch(e){clipStatus.textContent=e?.message||tr('Nie udało się pobrać pliku');}
      finally{fullBusy=false;updateTools();}
    },'full-download');saveFull.hidden=!opts.saveFull;
    const flipBtn=btn(tr('Odbicie poziome'),tr('Odbicie poziome'),()=>{flipped=!flipped;geometry();},'flip');
    const sliders=[];
    for(const [key,label,min,max,def,unit] of [['brightness','Jasność',0,200,100,'%'],['contrast','Kontrast',0,200,100,'%'],['saturate','Nasycenie',0,200,100,'%'],['hue','Odcień',-180,180,0,'°']]){
      const input=el('input','');input.type='range';input.min=min;input.max=max;input.value=def;input.dataset.color=key;const rangeFill=()=>input.style.setProperty('--range-fill',((Number(input.value)-min)/(max-min)*100)+'%');rangeFill();input.setAttribute('aria-label',tr(label));
      const out=el('output','',def+unit);
      input.addEventListener('input',()=>{rangeFill();out.textContent=input.value+unit;colors.set(key,Number(input.value));updateTools();poke();});
      sliders.push({input,out,def,unit,rangeFill});
    }
    const reset=btn(tr('Reset obrazu'),tr('Reset obrazu'),()=>{angle=0;flipped=false;geometry();colors.reset();for(const x of sliders){x.input.value=x.def;x.rangeFill();x.out.textContent=x.def+x.unit;}updateTools();},'reset');
    loopBody.append(el('div','actions',loopOff,loopAll,markA,markB),marks,el('div','download-actions',saveClip,saveFull),clipStatus);
    const colorGrid=el('div','color-grid');
    for(let i=0;i<sliders.length;i++){const x=sliders[i];colorGrid.append(el('label','slider',tr(['Jasność','Kontrast','Nasycenie','Odcień'][i]),x.input,x.out));}
    pictureBody.append(el('div','actions',flipBtn),colorGrid,reset);
    tools.append(el('div','tool-head',loopTab,pictureTab,closeTools),toolScroll);selectTool('loop');
    function setLoop(mode){
      if(mode==='ab'&&!validSegment(pointA,pointB,video.duration))return;
      if(mode==='all'&&!(Number.isFinite(video.duration)&&video.duration>0))return;
      loopMode=mode;video.loop=mode==='all';loopApplied=video.loop;
      clearInterval(loopTimer);loopTimer=0;
      if(mode==='ab')loopTimer=setInterval(checkSegment,60);
      updateTools();
    }
    function checkSegment(){
      if(original)return;
      if(loopMode!=='ab'||dragging||video.seeking||video.paused||!validSegment(pointA,pointB,video.duration))return;
      if(video.currentTime>=pointB||video.currentTime<pointA)video.currentTime=pointA;
    }
    function updateTools(){
      const finite=Number.isFinite(video.duration)&&video.duration>0;
      saveClip.disabled=clipBusy||fullBusy||!!video.mediaKeys||!validSegment(pointA,pointB,video.duration);saveFull.disabled=clipBusy||fullBusy||!!video.mediaKeys;loopAll.disabled=!finite;markA.disabled=!finite;markB.disabled=!finite||!validSegment(pointA,video.currentTime,video.duration);
      loopOff.classList.toggle('on',loopMode==='off');loopAll.classList.toggle('on',loopMode==='all');markA.classList.toggle('on',pointA!==null);markB.classList.toggle('on',loopMode==='ab');
      marks.textContent='A '+(pointA===null?'—':clock(pointA))+' · B '+(pointB===null?'—':clock(pointB));
      segment.hidden=loopMode!=='ab'||!validSegment(pointA,pointB,video.duration);
      if(!segment.hidden){segment.style.left=100*pointA/video.duration+'%';segment.style.width=100*(pointB-pointA)/video.duration+'%';}
      toolsBtn.classList.toggle('on',loopMode!=='off'||flipped||colors.changed());
      toolsBtn.setAttribute('aria-expanded',String(!tools.hidden));
    }
    for (const r of SPEEDS) {
      const b = btn(r + '×', tr('Szybkość ') + r + '×', () => {
        setRate(r);
        speeds.classList.add('closed');
      });
      b.dataset.rate = String(r);
      speeds.append(b);
    }
    const row = el(
      'div',
      'row',
      playBtn,
      btn('back', 'Cofnij 10 sekund', () => jump(-10)),
      btn('fwd', tr('Do przodu 10 sekund'), () => jump(10)),
      time,
      el('span', 'grow'),
      speedBtn,
      rotateBtn,
      toolsBtn,
      btn('exit', tr('Zamknij pełny ekran'), () => document.exitFullscreen().catch(() => {})),
    );
    const flashL = el('div', 'flash l', '−10 s'),
      flashR = el('div', 'flash r', '+10 s');
    const mid = el('div', 'mid', btn('back', 'Cofnij 10 sekund', () => jump(-10), 'side'), bigPlay, btn('fwd', tr('Do przodu 10 sekund'), () => jump(10), 'side'));
    const hud = el('div', 'hud');
    const levelBox = (side) => {
      const fillLevel = el('i');
      const icon = el('span');
      const pct = el('b');
      const box = el('div', 'level ' + side, el('div', 'meter', fillLevel), icon, pct);
      return { box, fillLevel, icon, pct };
    };
    const volBox = levelBox('r'),
      lightBox = levelBox('l');
    const bar=el('div','bar',seek,row);
    const root = el('div', 'root', el('div', 'top'), el('div', 'shade'), flashL, flashR, mid, bar, speeds, qualityBtn, qualities, tools, hud, volBox.box, lightBox.box);
    const modeSwitch=btn(tr('Oryginalny'),tr('Przełącz na oryginalny odtwarzacz'),()=>setOriginal(!original),'mode-switch');
    for(const type of ['pointerdown','pointerup','dblclick'])modeSwitch.addEventListener(type,e=>e.stopPropagation());
    shadow.append(style, root, modeSwitch);
    parent.append(host);
    function setOriginal(on){
      original=originalMode=!!on;
      host.toggleAttribute('data-myhrome-original',original);
      host.style.pointerEvents=original?'none':'auto';root.hidden=original;
      modeSwitch.textContent=original?'Myhrome':tr('Oryginalny');
      const label=tr(original?'Przełącz na odtwarzacz Myhrome':'Przełącz na oryginalny odtwarzacz');
      modeSwitch.title=label;modeSwitch.setAttribute('aria-label',label);modeSwitch.setAttribute('aria-pressed',String(original));
      if(original){
        clearTimeout(hideTimer);clearTimeout(tapTimer);cancelAnimationFrame(frame);frame=0;dragging=false;swipe=null;
        setToolsOpen(false);speeds.classList.add('closed');qualities.classList.add('closed');
        siteControls.useOriginal();
      }else{siteControls.useMyhrome();layoutPanels();poke();}
    }
    // Reserve the entire seek/control bar plus a real gap. Use its actual rectangle,
    // not viewport orientation assumptions, so browser chrome/insets/zoom are respected.
    function layoutPanels(){
      if(original)return;
      const viewport=root.getBoundingClientRect(),controls=bar.getBoundingClientRect();
      const available=Math.max(0,controls.top-viewport.top-16);
      root.style.setProperty('--panel-bottom',Math.max(0,viewport.bottom-controls.top+8)+'px');
      root.style.setProperty('--panel-room',available+'px');
    }
    const panelResize=new ResizeObserver(layoutPanels);panelResize.observe(root);panelResize.observe(bar);layoutPanels();
    // stays the last child, above whatever the page adds to its player
    const raise = () => {
      if (host.parentNode !== parent || parent.lastElementChild !== host) parent.append(host);
    };
    const keeper = new MutationObserver(raise);
    keeper.observe(parent, { childList: true });

    // --- state
    let hideTimer = 0,
      dragging = false,
      dragAt = 0,
      frame = 0,
      lastSeek = 0;
    const range = () => {
      const d = video.duration;
      if (isFinite(d) && d > 0) return [0, d, false];
      const s = video.seekable;
      if (s && s.length) return [s.start(0), s.end(s.length - 1), true];
      return [0, 0, true];
    };
    function setRate(r) {
      video.playbackRate = r;
      try {
        video.defaultPlaybackRate = r;
      } catch {}
      remembered = r;
      paint();
    }
    function toggle() {
      if (video.paused || video.ended) video.play().catch(() => {});
      else video.pause();
    }
    function jump(sec) {
      const [a, b] = range();
      if (b <= a) return;
      video.currentTime = Math.max(a, Math.min(b - 0.2, video.currentTime + sec));
      paint();
    }
    function flash(side) {
      const f = side < 0 ? flashL : flashR;
      f.classList.add('on');
      void f.offsetWidth;
      requestAnimationFrame(() => f.classList.remove('on'));
    }
    function paint() {
      const [a, b, live] = range();
      const span = b - a;
      const t = dragging ? dragAt : video.currentTime;
      const p = span > 0 ? Math.max(0, Math.min(1, (t - a) / span)) : 0;
      fill.style.width = p * 100 + '%';
      knob.style.left = p * 100 + '%';
      let bufEnd = 0;
      const br = video.buffered;
      for (let i = 0; br && i < br.length; i++) if (br.start(i) <= video.currentTime + 0.5) bufEnd = Math.max(bufEnd, br.end(i));
      buf.style.width = span > 0 ? Math.max(0, Math.min(1, (bufEnd - a) / span)) * 100 + '%' : '0';
      if (live && span <= 0) {
        time.replaceChildren(el('span', 'live', tr('NA ŻYWO')));
      } else if (live) {
        time.replaceChildren(el('span', 'live', tr('NA ŻYWO')), ' −' + clock(b - t));
      } else time.textContent = clock(t - a) + ' / ' + clock(span);
      const playing = !video.paused && !video.ended;
      for (const b2 of [playBtn, bigPlay]) b2.replaceChildren(svg(playing ? 'pause' : 'play'));
      const rate = video.playbackRate || 1;
      speedBtn.textContent = (Math.round(rate * 100) / 100).toString().replace('.', ',') + '×';
      speedBtn.classList.toggle('on', rate !== 1);
      for (const c of speeds.children) c.classList.toggle('on', Number(c.dataset.rate) === rate);
      if(!tools.hidden||loopMode!=='off')updateTools();
    }
    const loop = () => {
      if(original){frame=0;return;}
      paint();
      frame = !root.classList.contains('hidden') || dragging ? requestAnimationFrame(loop) : 0;
    };
    function show() {
      if(original)return;
      root.classList.remove('hidden');
      if (!frame) frame = requestAnimationFrame(loop);
    }
    function hide() {
      if (dragging || video.paused || !tools.hidden || !speeds.classList.contains('closed') || !qualities.classList.contains('closed')) return;
      root.classList.add('hidden');
    }
    function poke() {
      if(original)return;
      show();
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, 3000);
    }

    // --- seek bar
    const fraction = (x) => {
      const r = track.getBoundingClientRect();
      return Math.max(0, Math.min(1, (x - r.left) / r.width));
    };
    const dragTo = (x) => {
      const [a, b] = range();
      const f = fraction(x);
      dragAt = a + f * (b - a);
      tip.textContent = clock(dragAt - a);
      tip.style.left = f * track.getBoundingClientRect().width + 'px';
      // live preview while dragging, at most a few seeks per second
      const now = performance.now();
      if (now - lastSeek > 140) {
        lastSeek = now;
        if (typeof video.fastSeek === 'function') video.fastSeek(dragAt);
        else video.currentTime = dragAt;
      }
      paint();
    };
    seek.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const [a, b] = range();
      if (b <= a) return;
      dragging = true;
      root.classList.add('dragging');
      seek.setPointerCapture(e.pointerId);
      dragTo(e.clientX);
      show();
    });
    seek.addEventListener('pointermove', (e) => dragging && dragTo(e.clientX));
    const drop = (e) => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove('dragging');
      video.currentTime = dragAt;
      paint();
      poke();
      e.stopPropagation();
    };
    seek.addEventListener('pointerup', drop);
    seek.addEventListener('pointercancel', drop);
    seek.addEventListener('click', (e) => e.stopPropagation());

    // --- swipes on the picture (touch): sideways seeks, up and down sets volume (right) or brightness (left)
    const levels = opts.levels || {
      get: async () => ({ volume: video.muted ? 0 : video.volume, brightness: colors.dim() }),
      set: (kind, v) => {
        if (kind === 'volume') {
          video.volume = v;
          video.muted = v === 0;
        } else {
          colors.setDim(v);
        }
      },
    };
    let swipe = null,
      swiped = false,
      known = null,
      levelTimer = 0,
      hudTimer = 0;
    levels
      .get()
      .then((l) => (known = l))
      .catch(() => {});
    const showLevel = (kind, v) => {
      const b = kind === 'volume' ? volBox : lightBox;
      (kind === 'volume' ? lightBox : volBox).box.classList.remove('on');
      b.fillLevel.style.height = Math.round(v * 100) + '%';
      b.icon.replaceChildren(svg(kind === 'volume' ? (v === 0 ? 'mute' : 'volume') : 'sun'));
      b.pct.textContent = Math.round(v * 100);
      b.box.classList.add('on');
      clearTimeout(levelTimer);
      levelTimer = setTimeout(() => b.box.classList.remove('on'), 900);
    };
    const showHud = (big, small) => {
      hud.replaceChildren(big, el('small', '', small));
      hud.classList.add('on');
      clearTimeout(hudTimer);
      hudTimer = setTimeout(() => hud.classList.remove('on'), 700);
    };
    let lastSet = 0;
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || (e.target !== root && !e.target.classList?.contains('mid'))) return;
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: '', from: 0, at: 0 };
      swiped = false;
      if (!known) levels.get().then((l) => (known = l)).catch(() => {});
    });
    root.addEventListener('pointermove', (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const dx = e.clientX - swipe.x,
        dy = e.clientY - swipe.y;
      if (!swipe.mode) {
        if (Math.hypot(dx, dy) < 16) return;
        const [a, b] = range();
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (b <= a) return;
          swipe.mode = 'seek';
          swipe.from = video.currentTime;
        } else if (Math.abs(dy) > Math.abs(dx) * 1.2) {
          swipe.mode = swipe.x > innerWidth / 2 ? 'volume' : 'brightness';
          swipe.from = known ? known[swipe.mode] : swipe.mode === 'volume' ? video.volume : 1;
        } else return;
        swiped = true;
        clearTimeout(tapTimer);
        try {
          root.setPointerCapture(e.pointerId);
        } catch {}
        // the move so far starts the gesture from here
        swipe.x = e.clientX;
        swipe.y = e.clientY;
        return;
      }
      if (swipe.mode === 'seek') {
        const [a, b] = range();
        // a full sideways swipe covers two minutes, or the whole video when it is shorter
        const span = Math.min(b - a, 120);
        swipe.at = Math.max(a, Math.min(b - 0.2, swipe.from + (dx / innerWidth) * span));
        const diff = swipe.at - swipe.from;
        showHud((diff < 0 ? '−' : '+') + clock(Math.abs(diff)), clock(swipe.at - a) + ' / ' + clock(b - a));
        dragAt = swipe.at;
        const now = performance.now();
        if (now - lastSeek > 140) {
          lastSeek = now;
          if (typeof video.fastSeek === 'function') video.fastSeek(swipe.at);
          else video.currentTime = swipe.at;
        }
        // the bar follows the swipe until the finger lifts
        dragging = true;
        paint();
      } else {
        // a swipe over the screen's full height goes from 0 to 100 %
        const v = Math.max(0, Math.min(1, swipe.from - dy / (innerHeight * 0.85)));
        swipe.at = v;
        if (known) known[swipe.mode] = v;
        showLevel(swipe.mode, v);
        const now = performance.now();
        if (now - lastSet > 40) {
          lastSet = now;
          levels.set(swipe.mode, v);
        }
      }
    });
    const endSwipe = (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const s = swipe;
      swipe = null;
      if (s.mode === 'seek') {
        dragging = false;
        video.currentTime = s.at;
        poke();
      }
      else if (s.mode) levels.set(s.mode, s.at);
    };
    root.addEventListener('pointerup', endSwipe);
    root.addEventListener('pointercancel', endSwipe);

    // --- taps and clicks on the picture
    let tapTimer = 0,
      lastTap = 0;
    root.addEventListener('pointerup', (e) => {
      if (swiped) {
        swiped = false;
        return;
      }
      if (e.target !== root && !e.target.classList?.contains('mid')) return;
      if(!tools.hidden){setToolsOpen(false);return poke();}
      if (!qualities.classList.contains('closed')) {
        qualities.classList.add('closed');
        return poke();
      }
      if (!speeds.classList.contains('closed')) {
        speeds.classList.add('closed');
        return poke();
      }
      if (e.pointerType === 'mouse') {
        toggle();
        return poke();
      }
      const now = Date.now(),
        third = e.clientX < innerWidth / 3 ? -1 : e.clientX > (innerWidth * 2) / 3 ? 1 : 0;
      if (now - lastTap < 300 && third) {
        clearTimeout(tapTimer);
        lastTap = now;
        jump(10 * third);
        flash(third);
        return;
      }
      lastTap = now;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => (root.classList.contains('hidden') ? poke() : (clearTimeout(hideTimer), root.classList.add('hidden'))), third ? 280 : 0);
    });
    root.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && poke());
    root.addEventListener('dblclick', (e) => {
      if (e.target === root) document.exitFullscreen().catch(() => {});
    });

    // --- keys (PC)
    const keys = (e) => {
      if (original || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.composedPath?.()[0]||e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||(t===modeSwitch&&(e.key===' '||e.key==='Enter')))) return;
      const i = SPEEDS.indexOf(video.playbackRate);
      const act = {
        ' ': toggle,
        k: toggle,
        K: toggle,
        ArrowLeft: () => jump(-5),
        ArrowRight: () => jump(5),
        j: () => jump(-10),
        J: () => jump(-10),
        l: () => jump(10),
        L: () => jump(10),
        '<': () => setRate(SPEEDS[Math.max(0, (i < 0 ? 2 : i) - 1)]),
        '>': () => setRate(SPEEDS[Math.min(SPEEDS.length - 1, (i < 0 ? 2 : i) + 1)]),
        f: () => document.exitFullscreen().catch(() => {}),
        F: () => document.exitFullscreen().catch(() => {}),
      }[e.key];
      if (!act) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      act();
      poke();
    };
    addEventListener('keydown', keys, true);

    const events = ['play', 'pause', 'ratechange', 'seeked', 'durationchange', 'progress', 'ended','timeupdate','emptied'];
    const onMedia = (e) => {
      if(original)return;
      if(e.type==='emptied'||(loopMode==='ab'&&!validSegment(pointA,pointB,video.duration))){pointA=null;pointB=null;setLoop('off');}
      if(loopMode==='ab'&&e.type==='ended'&&validSegment(pointA,pointB,video.duration)){video.currentTime=pointA;video.play().catch(()=>{});}
      checkSegment();paint();
      if (e.type === 'pause' || e.type === 'ended') show();
      else if (e.type === 'play') poke();
    };
    for (const t of events) video.addEventListener(t, onMedia);
    // levels appear once the site player has loaded the stream; check again when it plays or loads
    const onQualityEvent = () => setTimeout(refreshQuality, 300);
    for (const t of ['playing', 'loadedmetadata']) video.addEventListener(t, onQualityEvent);
    refreshQuality();setTimeout(refreshQuality, 1500);
    if (remembered !== 1 && video.playbackRate === 1) setRate(remembered);
    updateTools();paint();
    setOriginal(originalMode);

    return {
      video,
      parent,
      raise,
      setAccent(value){style.textContent=CSS+'\n:host{--player-accent:'+value+'}';},
      fit(){fitted?.refresh();layoutPanels();},
      destroy() {
        clearInterval(loopTimer);if(loopApplied!==null&&video.loop===loopApplied)video.loop=loopOriginal;
        siteControls.destroy();colors.restore();fitted?.restore();
        panelResize.disconnect();keeper.disconnect();
        clearTimeout(hideTimer);
        clearTimeout(tapTimer);
        clearTimeout(levelTimer);
        clearTimeout(hudTimer);
        cancelAnimationFrame(frame);
        removeEventListener('keydown', keys, true);
        for (const t of TAP_EVENTS) removeEventListener(t, onTap, true);
        for (const t of events) video.removeEventListener(t, onMedia);
        for (const t of ['playing', 'loadedmetadata']) video.removeEventListener(t, onQualityEvent);
        host.remove();
      },
    };
  }

  return { close, refresh: resize, setAccent };
}
module.exports = { startFullscreenControls, enterFullscreen, clock };

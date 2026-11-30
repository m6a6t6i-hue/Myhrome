// Classic context menu for <video>/<audio> and images: right click on PC, long press on a phone.
// Images are found under the finger even when the page covers them with a transparent layer, blocks the menu or
// paints them as a CSS background.
// host: {
//   save(m)            m = { url?, stream?, audio, only, resolve?, page, manifests? }  -> Promise<string|void> (message to show)
//   record(el, audio)  -> Promise
//   manifests()        -> Promise<string[]>   (HLS / DASH seen in this frame)
//   resolve: boolean   (host can extract video from the page itself, e.g. yt-dlp on Windows)
//   audioFormat: label of the audio-only format ('MP3', 'M4A')
//   saveImage?(m)      m = { url, page } -> Promise<string|void>
//   copyImage?(url)    -> Promise<string|void>
//   openTab?(url)
// }
const { enterFullscreen } = require('./fs-controls.cjs');
const { tr } = require('./i18n.cjs');
function installPlayer(host) {
  let menu = null,
    box = null,
    hold = null,
    point = null,
    toastTimer = null;

  const CSS = `
  :host{all:initial}
  .m{font:13px/1.25 system-ui,"Segoe UI",sans-serif;min-width:230px;padding:4px 0;background:Canvas;color:CanvasText;
     border:1px solid color-mix(in srgb,CanvasText 22%,transparent);border-radius:6px;box-shadow:0 6px 22px rgba(0,0,0,.28);user-select:none}
  button{all:unset;box-sizing:border-box;display:flex;gap:10px;align-items:center;width:100%;padding:7px 14px 7px 12px;cursor:default;white-space:nowrap}
  button:hover,button:focus-visible{background:Highlight;color:HighlightText}
  button[disabled]{opacity:.45}
  i{font-style:normal;width:18px;text-align:center;opacity:.8}
  hr{border:0;border-top:1px solid color-mix(in srgb,CanvasText 15%,transparent);margin:4px 0}
  p{margin:0;padding:8px 14px;max-width:300px;white-space:normal;opacity:.85}
  .t{font:13px/1.35 system-ui,"Segoe UI",sans-serif;background:#202124;color:#fff;padding:9px 14px;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:360px}`;

  function close() {
    menu?.remove();
    menu = null;
    box = null;
  }

  function mediaAt(root, x, y, depth = 0) {
    for (const n of root.elementsFromPoint(x, y)) {
      if (n.matches?.('video,audio')) return n;
      if (n.shadowRoot && depth < 3) {
        const inner = mediaAt(n.shadowRoot, x, y, depth + 1);
        if (inner) return inner;
      }
    }
    return null;
  }
  function target(e) {
    const path = e.composedPath();
    const direct = path.find((n) => n.matches?.('audio,video'));
    if (direct) return direct;
    const hit = mediaAt(document, e.clientX, e.clientY);
    if (hit) return hit;
    for (const n of path) {
      if (!n.querySelectorAll || n === document.body || n === document.documentElement) break;
      const a = [...n.querySelectorAll('video,audio')].filter((v) => {
        const r = v.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
      });
      if (a.length === 1) return a[0];
    }
    return null;
  }

  // the picture under the pointer: <img>, <picture>, or an element painted with a background image
  function imageAt(x, y) {
    let list;
    try {
      list = document.elementsFromPoint(x, y);
    } catch {
      return null;
    }
    for (const n of list) {
      if (n === document.body || n === document.documentElement) break;
      if (n.matches?.('video,audio')) return null;
      if (n.closest?.('[data-myhrome-hidden]')) continue;
      const r = n.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) continue;
      if (n.matches('img') && (n.currentSrc || n.src)) return { url: n.currentSrc || n.src, el: n };
      if (n.matches('picture')) {
        const i = n.querySelector('img');
        if (i && (i.currentSrc || i.src)) return { url: i.currentSrc || i.src, el: i };
      }
      const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(getComputedStyle(n).backgroundImage || '');
      if (m && !/^data:image\/svg/.test(m[1])) {
        try {
          return { url: new URL(m[1], location.href).href, el: n };
        } catch {}
      }
    }
    return null;
  }
  function linkAt(x, y) {
    try {
      for (const n of document.elementsFromPoint(x, y)) {
        const a = n.closest?.('a[href]');
        if (a && /^https?:/i.test(a.href)) return a.href;
      }
    } catch {}
    return '';
  }
  function showImage(img, link, x, y) {
    const web = /^https?:/i.test(img.url),
      data = /^data:image\//i.test(img.url);
    open(x, y, () => {
      if (host.saveImage) item('⇩', tr('Zapisz obraz'), () => host.saveImage({ url: img.url, page: location.href }), !web && !data);
      if (host.copyImage) item('⧉', tr('Kopiuj obraz'), () => host.copyImage(img.url));
      if (host.openTab && web) item('↗', tr('Otwórz obraz w nowej karcie'), () => host.openTab(img.url));
      if (web)
        item('🔗', tr('Kopiuj adres obrazu'), async () => {
          await navigator.clipboard.writeText(img.url);
          return tr('Skopiowano adres obrazu.');
        });
      if (link) {
        line();
        if (host.openTab) item('↗', tr('Otwórz link w nowej karcie'), () => host.openTab(link));
        item('🔗', tr('Kopiuj adres linku'), async () => {
          await navigator.clipboard.writeText(link);
          return tr('Skopiowano adres linku.');
        });
      }
    });
  }

  function layer() {
    const el = document.createElement('div');
    el.popover = 'manual';
    Object.assign(el.style, { position: 'fixed', inset: 'auto', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', zIndex: '2147483647' });
    const shadow = el.attachShadow({ mode: host.openShadow ? 'open' : 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    shadow.append(style);
    document.documentElement.append(el);
    try {
      el.showPopover();
    } catch {}
    return { el, shadow };
  }
  function place(el, x, y) {
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(0, Math.min(x, innerWidth - r.width - 2)) + 'px';
    el.style.top = Math.max(0, Math.min(y, innerHeight - r.height - 2)) + 'px';
  }

  function toast(text) {
    if (!text) return;
    clearTimeout(toastTimer);
    document.querySelectorAll('[data-myhrome-toast]').forEach((n) => n.remove());
    const { el, shadow } = layer();
    el.setAttribute('data-myhrome-toast', '');
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = text;
    shadow.append(t);
    const r = el.getBoundingClientRect();
    el.style.left = Math.max(8, (innerWidth - r.width) / 2) + 'px';
    el.style.top = Math.max(8, innerHeight - r.height - 28) + 'px';
    toastTimer = setTimeout(() => el.remove(), 5200);
  }

  function open(x, y, build) {
    close();
    const { el, shadow } = layer();
    menu = el;
    box = document.createElement('div');
    box.className = 'm';
    box.setAttribute('role', 'menu');
    shadow.append(box);
    build();
    place(el, x, y);
    box.querySelector('button')?.focus({ preventScroll: true });
  }
  function item(icon, text, fn, disabled) {
    const b = document.createElement('button');
    b.setAttribute('role', 'menuitem');
    const i = document.createElement('i');
    i.textContent = icon;
    b.append(i, document.createTextNode(text));
    if (disabled) b.disabled = true;
    b.onclick = (e) => {
      if (!e.isTrusted || disabled) return;
      close();
      Promise.resolve()
        .then(fn)
        .then((msg) => typeof msg === 'string' && toast(msg))
        .catch((err) => toast(err?.message || String(err)));
    };
    box.append(b);
    return b;
  }
  const line = () => box.append(document.createElement('hr'));
  const note = (text) => {
    const p = document.createElement('p');
    p.textContent = text;
    box.append(p);
  };

  function source(v) {
    const s = v.currentSrc || v.src || v.querySelector('source[src]')?.src || '';
    return /^https?:/i.test(s) ? s : '';
  }

  async function download(v, only, x, y) {
    if (v.mediaKeys) throw Error(tr('Ten materiał jest chroniony DRM. Pobieranie ani nagrywanie nie są możliwe.'));
    const audio = v.matches('audio');
    const url = source(v);
    if (url && host.chooseStreams && /\.(m3u8|mpd)(?:[?#]|$)/i.test(url)) return host.chooseStreams([url], audio, only);
    if (url) return host.save({ url, audio, only, page: location.href });
    const list = await host.manifests().catch(() => []);
    if (host.resolve) return host.save({ resolve: true, audio, only, page: location.href, manifests: list });
    if (list.length && host.chooseStreams) return host.chooseStreams(list, audio, only);
    if (list.length === 1) return host.save({ url: list[0], audio, only, stream: true, page: location.href });
    open(x, y, () => {
      if (list.length) {
        note(tr('Wybierz strumień:'));
        for (const u of list) {
          let label = u;
          try {
            const p = new URL(u);
            label = (p.pathname.split('/').pop() || tr('strumień')) + ' · ' + p.hostname;
          } catch {}
          item('⇩', label, () => host.save({ url: u, audio, only, stream: true, page: location.href }));
        }
      } else {
        note(tr('Ta strona nie udostępnia pliku z tym materiałem. Możesz go nagrać podczas odtwarzania.'));
        item('●', tr('Nagraj od tego miejsca'), () => host.record(v, only || audio));
        item('⏮', tr('Nagraj od początku'), () => fromStart(v, only || audio));
      }
    });
  }
  async function fromStart(v, audio) {
    try {
      v.currentTime = 0;
    } catch {}
    return host.record(v, audio);
  }

  function show(v, x, y) {
    const audio = v.matches('audio');
    const url = source(v);
    open(x, y, () => {
      if (!audio)
        item('⛶', document.fullscreenElement === v ? tr('Zamknij pełny ekran') : tr('Odtwórz na pełnym ekranie'), async () => {
          if (document.fullscreenElement === v) return document.exitFullscreen();
          if (v.paused) v.play().catch(() => {});
          await enterFullscreen(v).catch(() => {
            throw Error(tr('Odtwarzacz nie pozwala na pełny ekran.'));
          });
        });
      if (!audio && host.enterPip)
        item('▣', tr('Obraz w obrazie'), () => host.enterPip(v), v.readyState === 0);
      else if (!audio && host.pictureInPicture && document.pictureInPictureEnabled && typeof v.requestPictureInPicture === 'function')
        item('▣', document.pictureInPictureElement === v ? tr('Zamknij obraz w obrazie') : tr('Obraz w obrazie'), async () => {
          try {
            if (document.pictureInPictureElement === v) await document.exitPictureInPicture();
            else await v.requestPictureInPicture();
          } catch { throw Error(tr('Ten odtwarzacz nie pozwala na obraz w obrazie.')); }
        }, document.pictureInPictureElement !== v && (v.disablePictureInPicture || v.readyState === 0));
      item(v.paused ? '▶' : '❚❚', v.paused ? tr('Odtwórz') : tr('Wstrzymaj'), () => (v.paused ? v.play() : v.pause()));
      line();
      item('⇩', audio ? tr('Pobierz dźwięk') : tr('Pobierz wideo'), () => download(v, false, x, y));
      if (!audio) item('♪', tr('Pobierz sam dźwięk') + (host.audioFormat ? ' (' + host.audioFormat + ')' : ''), () => download(v, true, x, y));
      line();
      item('●', tr('Nagraj od tego miejsca'), () => host.record(v, audio));
      item('⏮', tr('Nagraj od początku'), () => fromStart(v, audio));
      if (url) {
        line();
        item('⧉', tr('Kopiuj adres ') + (audio ? tr('dźwięku') : tr('wideo')), async () => {
          await navigator.clipboard.writeText(url);
          return tr('Skopiowano adres.');
        });
      }
    });
  }

  addEventListener(
    'contextmenu',
    (e) => {
      if (!e.isTrusted || e.shiftKey) return; // Shift + right click keeps the site's own menu
      const v = target(e);
      if (!v) {
        // text and plain links keep the normal menu; pictures get ours (also where the site blocks right click)
        const sel = getSelection?.();
        if (!host.saveImage || (sel && !sel.isCollapsed)) return;
        const img = imageAt(e.clientX, e.clientY);
        if (!img) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        clearTimeout(hold);
        showImage(img, linkAt(e.clientX, e.clientY), e.clientX, e.clientY);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      clearTimeout(hold);
      show(v, e.clientX, e.clientY);
    },
    true,
  );
  addEventListener(
    'pointerdown',
    (e) => {
      if (menu && e.composedPath().includes(menu)) return;
      close();
      clearTimeout(hold);
      if (!e.isTrusted || e.pointerType !== 'touch') return;
      const v = target(e);
      point = [e.clientX, e.clientY];
      if (v) hold = setTimeout(() => show(v, ...point), 520);
    },
    true,
  );
  addEventListener(
    'pointermove',
    (e) => {
      if (point && Math.hypot(e.clientX - point[0], e.clientY - point[1]) > 10) clearTimeout(hold);
    },
    true,
  );
  for (const k of ['pointerup', 'pointercancel', 'scroll']) addEventListener(k, () => clearTimeout(hold), true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  addEventListener('blur', close);
  document.addEventListener('fullscreenchange', close);
  return { toast };
}

if (typeof module !== 'undefined') module.exports = { installPlayer };

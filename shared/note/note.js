'use strict';
// Notepad tab: write, paste text and pictures. The host (Myhrome on Windows or Android) keeps the content
// until the tab is closed and mirrors it to a synced device.
(function () {
  const ed = document.getElementById('ed'),
    hint = document.getElementById('hint');
  const en = !/^pl/i.test(navigator.language || 'pl');
  const T = en ? { empty: 'Write, or paste text and pictures…', title: 'Note', saved: 'Saved' } : { empty: 'Pisz albo wklej tekst i zdjęcia…', title: 'Notatka', saved: 'Zapisano' };
  ed.dataset.empty = T.empty;
  ed.setAttribute('aria-label', T.title);
  document.documentElement.lang = en ? 'en' : 'pl';
  const id = (location.hash.slice(1) || 'note').replace(/[^\w-]/g, '').slice(0, 64);

  // host bridge: Windows exposes window.noteHost; Android talks to the app through native messaging
  let host = window.noteHost;
  if (!host && typeof browser !== 'undefined' && browser.runtime && browser.runtime.connectNative) {
    const port = browser.runtime.connectNative('myhrome'),
      listeners = [];
    port.onMessage.addListener((m) => listeners.forEach((f) => f(m)));
    host = {
      load: () =>
        new Promise((resolve) => {
          listeners.push((m) => m && m.type === 'note' && resolve(m.html || ''));
          port.postMessage({ type: 'note-load', id });
        }),
      save: (html, title) => port.postMessage({ type: 'note-save', id, html, title }),
      onRemote: (cb) => listeners.push((m) => m && m.type === 'note-remote' && cb(m.html || '')),
    };
  }
  if (!host) host = { load: async () => '', save() {}, onRemote() {} };

  // anything that arrives from outside (a synced device) is cleaned before it is shown
  const DROP = 'script,style,iframe,object,embed,link,meta,form,input,button,select,textarea,svg,math,frame,frameset,base';
  function clean(html) {
    const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    doc.body.querySelectorAll(DROP).forEach((n) => n.remove());
    for (const el of doc.body.querySelectorAll('*'))
      for (const a of [...el.attributes]) {
        const n = a.name.toLowerCase(),
          v = a.value.trim().toLowerCase();
        if (n.startsWith('on') || n === 'style' || n === 'srcset' || n === 'contenteditable') el.removeAttribute(a.name);
        else if ((n === 'src' && !v.startsWith('data:image/')) || (n === 'href' && !/^(https?:|mailto:)/.test(v))) el.removeAttribute(a.name);
      }
    return doc.body.innerHTML;
  }

  function title() {
    const line = (ed.innerText || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
    document.title = line ? line.slice(0, 60) : T.title;
  }

  // caret kept by character offset when remote content replaces the page
  function caret() {
    const s = getSelection();
    if (!s.rangeCount || !ed.contains(s.anchorNode)) return -1;
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.setEnd(s.anchorNode, s.anchorOffset);
    return r.toString().length;
  }
  function restore(pos) {
    if (pos < 0) return;
    const walk = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (pos <= n.length) {
        const r = document.createRange();
        r.setStart(n, pos);
        r.collapse(true);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        return;
      }
      pos -= n.length;
    }
  }

  let timer,
    last = '';
  function save() {
    clearTimeout(timer);
    timer = null;
    const html = ed.innerHTML;
    if (html === last) return;
    last = html;
    title();
    host.save(html, document.title);
    hint.textContent = T.saved;
    hint.classList.add('on');
    setTimeout(() => hint.classList.remove('on'), 900);
  }
  function later() {
    clearTimeout(timer);
    timer = setTimeout(save, 350);
  }
  ed.addEventListener('input', later);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && timer && save());

  // pictures: scaled to at most 1600 px and kept inside the note
  async function picture(file) {
    try {
      if (file.size < 350000 && /^image\/(png|jpeg|gif|webp)$/.test(file.type))
        return await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsDataURL(file);
        });
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.86);
    } catch {
      return null;
    }
  }
  async function insertPictures(files) {
    for (const f of files) {
      const src = await picture(f);
      if (!src) continue;
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      const s = getSelection();
      if (s.rangeCount && ed.contains(s.anchorNode)) {
        const r = s.getRangeAt(0);
        r.deleteContents();
        r.insertNode(img);
        r.setStartAfter(img);
        r.collapse(true);
        s.removeAllRanges();
        s.addRange(r);
      } else ed.append(img);
    }
    save();
  }
  ed.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      e.preventDefault();
      insertPictures(files);
      return;
    }
    // pasted markup is cleaned the same way as synced content
    const html = e.clipboardData?.getData('text/html');
    if (html) {
      e.preventDefault();
      document.execCommand('insertHTML', false, clean(html));
    }
  });
  ed.addEventListener('dragover', (e) => e.preventDefault());
  ed.addEventListener('drop', (e) => {
    const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    insertPictures(files);
  });
  ed.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank');
  });

  host.onRemote((html) => {
    const safe = clean(html);
    if (safe === ed.innerHTML) return;
    const pos = document.activeElement === ed ? caret() : -1;
    ed.innerHTML = safe;
    last = ed.innerHTML;
    title();
    restore(pos);
  });
  Promise.resolve(host.load()).then((html) => {
    ed.innerHTML = clean(html);
    last = ed.innerHTML;
    title();
    ed.focus();
    if (!ed.innerHTML) return;
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  });
})();

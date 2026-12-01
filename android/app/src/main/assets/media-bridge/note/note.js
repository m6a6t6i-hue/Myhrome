'use strict';
// Notepad tab: write, paste text and pictures. The host (Myhrome on Windows or Android) keeps the content
// until the tab is closed and mirrors it to a synced device.
(function () {
  const ed = document.getElementById('ed'),
    hint = document.getElementById('hint');
  const en = !/^pl/i.test(navigator.language || 'pl');
  const T = en ? { empty: 'Write, or paste text and pictures…', title: 'Note', saved: 'Saved', add: 'Add picture', wait: 'Loading the picture…', fail: 'Could not load the picture' } : { empty: 'Pisz albo wklej tekst i zdjęcia…', title: 'Notatka', saved: 'Zapisano', add: 'Dodaj zdjęcie', wait: 'Wczytuję zdjęcie…', fail: 'Nie udało się wczytać zdjęcia' };
  Object.assign(T,en?{loading:'Loading note…',saving:'Saving…',unsaved:'Not saved. Click here to retry or copy your text.',conflict:'Note changed on another device. Copy your unsaved changes before reopening.',loadFail:'Could not open note. Reopen this tab to retry.'}:{loading:'Wczytuję notatkę…',saving:'Zapisywanie…',unsaved:'Nie zapisano. Kliknij, aby ponowić lub skopiuj treść.',conflict:'Notatka zmieniła się na drugim urządzeniu. Skopiuj niezapisane zmiany przed ponownym otwarciem.',loadFail:'Nie udało się otworzyć notatki. Otwórz kartę ponownie.'});
  ed.contentEditable='false';
  ed.dataset.empty = T.loading;
  ed.setAttribute('aria-label', T.title);
  document.documentElement.lang = en ? 'en' : 'pl';
  const id = (location.hash.slice(1) || 'note').replace(/[^\w-]/g, '').slice(0, 64);

  // host bridge: Windows exposes window.noteHost; Android talks to the app through native messaging
  let host = window.noteHost;
  if (!host && typeof browser !== 'undefined' && browser.runtime && browser.runtime.connectNative) {
    const port = browser.runtime.connectNative('myhrome'),
      listeners = [];
    // one request, one answer (matched by id); the app fetches or decodes pictures for the note
    const ask = (msg) =>
      new Promise((resolve) => {
        const req = Math.random().toString(36).slice(2);
        const f = (m) => {
          if (m && m.type === 'note-image' && m.req === req) {
            listeners.splice(listeners.indexOf(f), 1);
            resolve(m.src || null);
          }
        };
        listeners.push(f);
        port.postMessage({ ...msg, req });
        setTimeout(() => resolve(null), 45000);
      });
    port.onMessage.addListener((m) => [...listeners].forEach((f) => f(m)));
    host = {
      load: () =>
        new Promise((resolve) => {
          const receive=m=>{if(m?.type==='note'){listeners.splice(listeners.indexOf(receive),1);resolve(m.ok===false?null:(m.html||''));}};
          listeners.push(receive);setTimeout(()=>{const i=listeners.indexOf(receive);if(i>=0){listeners.splice(i,1);resolve(null);}},15000);
          port.postMessage({ type: 'note-load', id });
        }),
      save: (html,title,expected) => new Promise(resolve=>{
        const req=Math.random().toString(36).slice(2);
        const done=m=>{if(m?.type==='note-saved'&&m.req===req){const i=listeners.indexOf(done);if(i>=0)listeners.splice(i,1);resolve(m);}};
        listeners.push(done);setTimeout(()=>{const i=listeners.indexOf(done);if(i>=0){listeners.splice(i,1);resolve({ok:false});}},30000);
        try{port.postMessage({type:'note-save',id,html,title,expected,req});}catch{const i=listeners.indexOf(done);if(i>=0)listeners.splice(i,1);resolve({ok:false});}
      }),
      onRemote: (cb) => listeners.push((m) => m && m.type === 'note-remote' && cb(m.html || '')),
      image: (url) => ask({ type: 'note-image', url }),
      decode: (data) => ask({ type: 'note-decode', data }),
      // the app opens the phone's own photo picker and sends the pictures back
      pick: () => port.postMessage({ type: 'note-pick' }),
      onPicked: (cb) => listeners.push((m) => m && /^note-(picking|insert|picked)$/.test(m.type) && cb(m)),
    };
  }
  if (!host) host = { load: async () => null, save: async()=>({ok:false}), onRemote() {} };
  if (!host.image) host.image = async () => null;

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

  let timer,last='',expected='',loaded=false,saving=false,conflict=false,pendingRemote=null;
  async function save(){
    clearTimeout(timer);timer=null;
    if(!loaded||saving||conflict)return;
    const html=ed.innerHTML;if(html===last)return;
    saving=true;title();say(T.saving,30000);
    let result;try{result=await host.save(html,document.title,expected);}catch{result={ok:false};}
    saving=false;
    if(result?.ok){last=html;expected=html;if(pendingRemote!==null&&pendingRemote!==html){conflict=true;say(T.conflict,2147483647);return;}pendingRemote=null;if(ed.innerHTML!==last){void save();return;}say(T.saved,900);}
    else{if(result?.conflict||pendingRemote!==null)conflict=true;say(conflict?T.conflict:T.unsaved,2147483647);}
  }
  function later(){if(!loaded)return;clearTimeout(timer);timer=setTimeout(save,350);}
  hint.addEventListener('click',()=>{if(!conflict)void save();});
  ed.addEventListener('input', later);
  ed.addEventListener('input', (e) => {
    const data = (e.data || e.dataTransfer?.getData('text/plain') || '').trim();
    if (data.length < 12 || !IMAGE_URL.test(data) || /\s/.test(data)) return;
    const s = getSelection();
    const node = s.anchorNode;
    if (!node || node.nodeType !== 3 || !node.nodeValue.includes(data)) return;
    host.image(data).then((src) => {
      if (!src || !/^data:image\//.test(src) || !node.isConnected || !node.nodeValue.includes(data)) return;
      const at = node.nodeValue.indexOf(data);
      const after = node.splitText(at);
      after.nodeValue = after.nodeValue.slice(data.length);
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      after.parentNode.insertBefore(img, after);
      const r = document.createRange();
      r.setStartAfter(img);
      r.collapse(true);
      s.removeAllRanges();
      s.addRange(r);
      save();
    });
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.hidden && timer && save());

  // pictures: scaled to at most 1600 px and kept inside the note
  const asData = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  async function picture(file) {
    const own = await pictureHere(file);
    if (own) return own;
    if (!host.decode) return null;
    try {
      return await host.decode(await asData(file));
    } catch {
      return null;
    }
  }
  async function pictureHere(file) {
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
  function insertSrc(src) {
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
  function say(text, ms = 1400) {
    hint.textContent = text;
    hint.classList.add('on');
    clearTimeout(say.t);
    say.t = setTimeout(() => hint.classList.remove('on'), ms);
  }
  // a picture given by its web address (a copied image arrives as its address on phones): the app fetches it
  async function insertRemote(urls) {
    say(T.wait, 30000);
    let ok = 0;
    for (const u of urls.slice(0, 12)) {
      const src = await host.image(u);
      if (src && /^data:image\//.test(src)) {
        insertSrc(src);
        ok++;
      }
    }
    if(ok)save();else say(T.fail);
    return ok;
  }
  const IMAGE_URL = /^https?:\/\/\S+$/i;
  async function insertPictures(files) {
    say(T.wait, 45000);
    let ok = 0;
    for (const f of files) {
      const src = await picture(f);
      if (!src) continue;
      insertSrc(src);
      ok++;
    }
    if(ok)save();else say(T.fail);
  }
  const isPicture = (f) => !f.type || f.type.startsWith('image/') || /\.(heic|heif|avif|jpe?g|png|webp|gif|bmp)$/i.test(f.name || '');
  // picture button: gallery or files
  const pick = document.getElementById('pick'),
    file = document.getElementById('file');
  pick.setAttribute('aria-label', T.add);
  pick.title = T.add;
  // where the pictures go: the caret as it was before the button took the touch
  let mark = null;
  const keep = () => {
    const s = getSelection();
    if (s.rangeCount && ed.contains(s.anchorNode)) mark = s.getRangeAt(0).cloneRange();
  };
  document.addEventListener('selectionchange', keep);
  pick.addEventListener('mousedown', (e) => e.preventDefault());
  pick.addEventListener('pointerdown', (e) => e.preventDefault());
  pick.disabled=true;pick.addEventListener('click', () => {if(loaded)(host.pick ? host.pick() : file.click());});
  if (host.onPicked)
    host.onPicked((m) => {
      if (m.type === 'note-picking') say(T.wait, 60000);
      else if (m.type === 'note-insert' && m.src && /^data:image\//.test(m.src)) {
        ed.focus();
        if (mark && ed.contains(mark.startContainer)) {
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(mark);
        }
        insertSrc(m.src);
        keep();
        save();
      } else if (m.type === 'note-picked'&&!m.ok) say(T.fail);
    });
  file.addEventListener('change', () => {
    const files = [...file.files].filter(isPicture);
    file.value = '';
    if (files.length) {
      ed.focus();
      insertPictures(files);
    }
  });
  ed.addEventListener('paste', (e) => {if(!loaded){e.preventDefault();return;}
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      e.preventDefault();
      insertPictures(files);
      return;
    }
    const text = (e.clipboardData?.getData('text/plain') || '').trim();
    const html = e.clipboardData?.getData('text/html');
    // pasted markup: its pictures are fetched by the app, the rest is cleaned like synced content
    const remote = [];
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      for (const img of doc.querySelectorAll('img[src]')) if (/^https?:/i.test(img.getAttribute('src'))) remote.push(img.getAttribute('src'));
      e.preventDefault();
      const rest = clean(html);
      if (rest.replace(/<[^>]*>/g, '').trim() || /<img/i.test(rest)) document.execCommand('insertHTML', false, rest);
      if (remote.length) insertRemote(remote);
      return;
    }
    // a single web address: a picture if it is one, otherwise plain text
    if (IMAGE_URL.test(text) && !/\s/.test(text)) {
      e.preventDefault();
      const r = getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : null;
      insertRemote([text]).then((ok) => {
        if (ok) return;
        if (r) {
          getSelection().removeAllRanges();
          getSelection().addRange(r);
        }
        document.execCommand('insertText', false, text);
      });
    }
  });
  ed.addEventListener('dragover', (e) => e.preventDefault());
  ed.addEventListener('drop', (e) => {if(!loaded){e.preventDefault();return;}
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
    if(!loaded){pendingRemote=html;return;}
    if(saving||ed.innerHTML!==last){if(html!==expected&&html!==ed.innerHTML){pendingRemote=html;conflict=true;say(T.conflict,2147483647);}return;}
    const safe=clean(html);expected=html;
    if(safe===ed.innerHTML){last=safe;return;}
    const pos = document.activeElement === ed ? caret() : -1;
    ed.innerHTML = safe;
    last = ed.innerHTML;
    title();
    restore(pos);
  });
  Promise.resolve(host.load()).then((html) => {
    if(typeof html!=='string'){ed.dataset.empty=T.loadFail;say(T.loadFail,2147483647);return;}
    const raw=pendingRemote??html;pendingRemote=null;expected=raw;ed.innerHTML=clean(raw);last=ed.innerHTML;
    loaded=true;ed.contentEditable='true';ed.dataset.empty=T.empty;pick.disabled=false;title();ed.focus();
    if (!ed.innerHTML) return;
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  }).catch(()=>{ed.dataset.empty=T.loadFail;say(T.loadFail,2147483647);});
})();

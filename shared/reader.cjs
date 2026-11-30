'use strict';
const { tr } = require('./i18n.cjs');
// Reader view: the article alone (Mozilla Readability, as in Firefox), in a calm layout with adjustable text size
// and three themes. Shown over the page in a closed shadow root; the page itself is left untouched.
const { Readability, isProbablyReaderable } = require('@mozilla/readability');

const DROP = 'script,style,link,meta,iframe,object,embed,form,input,button,select,textarea,noscript,svg foreignObject';

function clean(html, doc) {
  const t = doc.createElement('template');
  t.innerHTML = html;
  for (const el of t.content.querySelectorAll(DROP)) el.remove();
  for (const el of t.content.querySelectorAll('*'))
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || n === 'style' || n === 'class' || n === 'id' || ((n === 'href' || n === 'src') && /^\s*(javascript|data:text)/i.test(a.value))) el.removeAttribute(a.name);
      if (n === 'href') el.setAttribute('target', '_top');
    }
  return t.content;
}

function startReader(doc = document) {
  const w = doc.defaultView;
  let host = null,
    size = 19,
    theme = null,
    previousOverflow = null;
  try {
    size = Number(w.localStorage?.getItem('myhrome-reader-size')) || 19;
  } catch {}

  function close() {
    if (!host) return false;
    host.remove();
    host = null;
    const style=doc.documentElement.style;
    if(style.getPropertyValue('overflow')==='hidden'&&style.getPropertyPriority('overflow')==='important'&&previousOverflow){
      if(previousOverflow.value)style.setProperty('overflow',previousOverflow.value,previousOverflow.priority);else style.removeProperty('overflow');
    }
    previousOverflow=null;
    return true;
  }
  function open() {
    let article;
    try {
      article = new Readability(doc.cloneNode(true), { charThreshold: 250, keepClasses: false }).parse();
    } catch {
      article = null;
    }
    if (!article || !article.content || (article.textContent || '').trim().length < 200) return tr('Na tej stronie nie znalazłem artykułu do czytania.');
    host = doc.createElement('myhrome-reader');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;display:block';
    const root = host.attachShadow({ mode: 'closed' });
    const minutes = Math.max(1, Math.round((article.textContent || '').split(/\s+/).length / 200));
    root.innerHTML = `<style>
    :host{all:initial}
    .page{position:fixed;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;background:var(--bg);color:var(--fg);transition:background .25s,color .25s;--bg:#fbfaf7;--fg:#24272b;--muted:#6b7078;--line:#e3e1dc;--link:#2f6f8f}
    .page.sepia{--bg:#f4ecd8;--fg:#4a3b28;--muted:#7a6a55;--line:#e0d4b8;--link:#8a5a2b}
    .page.dark{--bg:#17181a;--fg:#e4e3df;--muted:#9a9a96;--line:#2c2d30;--link:#9dc1d4}
    .bar{position:sticky;top:0;display:flex;gap:6px;align-items:center;justify-content:flex-end;padding:8px 10px;background:var(--bg);border-bottom:1px solid var(--line);font:600 15px system-ui,sans-serif;z-index:2}
    .bar span{margin-right:auto;color:var(--muted);font-weight:500;font-size:13px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .bar button{all:unset;cursor:pointer;min-width:40px;height:36px;border-radius:10px;display:grid;place-items:center;color:var(--fg);font:600 15px system-ui,sans-serif}
    .bar button:active{background:var(--line)}
    article{max-width:680px;margin:0 auto;padding:24px 22px 80px;font:var(--size)/1.65 Georgia,'Noto Serif',serif}
    h1{font:700 calc(var(--size) * 1.55)/1.25 system-ui,sans-serif;margin:8px 0 10px;letter-spacing:-.4px}
    .meta{color:var(--muted);font:14px/1.4 system-ui,sans-serif;margin-bottom:26px}
    img,video,figure{max-width:100%;height:auto;border-radius:8px}
    figure{margin:20px 0}figcaption{color:var(--muted);font:13px/1.4 system-ui,sans-serif;margin-top:6px}
    a{color:var(--link)}blockquote{margin:18px 0;padding:2px 18px;border-left:3px solid var(--line);color:var(--muted)}
    pre,code{font-family:ui-monospace,monospace;font-size:.85em;white-space:pre-wrap}
    table{border-collapse:collapse;max-width:100%;display:block;overflow-x:auto}td,th{border:1px solid var(--line);padding:4px 8px}
    @media (prefers-color-scheme:dark){.page:not(.light):not(.sepia){--bg:#17181a;--fg:#e4e3df;--muted:#9a9a96;--line:#2c2d30;--link:#9dc1d4}}
    </style><div class="page"><div class="bar"><span></span><button data-a="smaller" aria-label="${tr('Mniejszy tekst')}">A−</button><button data-a="bigger" aria-label="${tr('Większy tekst')}">A+</button><button data-a="theme" aria-label="${tr('Motyw')}">◐</button><button data-a="close" aria-label="${tr('Zamknij tryb czytania')}">✕</button></div><article><h1></h1><div class="meta"></div><div class="body"></div></article></div>`;
    const page = root.querySelector('.page');
    root.querySelector('.bar span').textContent = article.siteName || w.location.hostname;
    root.querySelector('h1').textContent = article.title || doc.title;
    root.querySelector('.meta').textContent = [article.byline, minutes + tr(' min czytania')].filter(Boolean).join(' · ');
    root.querySelector('.body').append(clean(article.content, doc));
    const apply = () => {
      page.style.setProperty('--size', size + 'px');
      page.className = 'page' + (theme ? ' ' + theme : '');
    };
    apply();
    root.querySelector('.bar').addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'close') close();
      if (a === 'smaller') size = Math.max(14, size - 1);
      if (a === 'bigger') size = Math.min(30, size + 1);
      if (a === 'theme') theme = theme === null ? 'light' : theme === 'light' ? 'sepia' : theme === 'sepia' ? 'dark' : null;
      try {
        w.localStorage?.setItem('myhrome-reader-size', String(size));
      } catch {}
      apply();
    });
    doc.documentElement.appendChild(host);
    const style=doc.documentElement.style;
    previousOverflow={value:style.getPropertyValue('overflow'),priority:style.getPropertyPriority('overflow')};
    style.setProperty('overflow', 'hidden', 'important');
    page.animate?.([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
    return '';
  }
  // returns a message for the user, or '' when the reader opened / closed
  return {
    toggle: () => (close() ? '' : open()),
    readable: () => {
      try {
        return isProbablyReaderable(doc);
      } catch {
        return false;
      }
    },
  };
}

module.exports = { startReader };

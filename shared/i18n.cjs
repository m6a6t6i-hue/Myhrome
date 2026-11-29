'use strict';
// Interface language. Polish text is the key; English comes from i18n-en.json.
// Language: globalThis.__myhromeLang ('pl' | 'en'), else the browser/runtime locale.
const EN = require('./i18n-en.json');
let lang;
function current() {
  if (lang) return lang;
  let l = '';
  try {
    // plain Node (tools, tests) stays Polish unless told otherwise; Electron main sets __myhromeLang
    const node = typeof process !== 'undefined' && process.versions?.node && !process.versions.electron && typeof window === 'undefined';
    l = String(globalThis.__myhromeLang || (node ? 'pl' : typeof navigator !== 'undefined' && navigator.language) || '').toLowerCase();
  } catch {}
  return (lang = !l || l.startsWith('pl') ? 'pl' : 'en');
}
function tr(s) {
  if (typeof s !== 'string' || current() === 'pl') return s;
  const v = EN[s];
  return typeof v === 'string' ? v : s;
}
function setLang(l) {
  lang = l === 'en' ? 'en' : 'pl';
}
// Static markup: text nodes and the labels people read (aria-label, title, placeholder).
function translateDom(root) {
  if (current() === 'pl' || !root) return;
  const walk = root.ownerDocument.createTreeWalker(root, 4);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const s = n.nodeValue.trim();
    if (s && EN[s]) n.nodeValue = n.nodeValue.replace(s, EN[s]);
  }
  for (const el of root.querySelectorAll('[aria-label],[title],[placeholder]'))
    for (const a of ['aria-label', 'title', 'placeholder']) {
      const v = el.getAttribute(a);
      if (v && EN[v]) el.setAttribute(a, EN[v]);
    }
}
module.exports = { tr, setLang, lang: current, translateDom };

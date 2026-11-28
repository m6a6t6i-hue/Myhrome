'use strict';
// In-page cleanup that filter lists cannot express:
//  - collapses empty ad slots and their reserved space ("REKLAMA" boxes, GPT slots, min-height wrappers),
//  - collapses elements whose request was blocked (iframes, images, players of ads) and the empty wrappers around them,
//  - closes cookie banners nobody wrote a rule for (accept or reject, per user setting),
//  - removes full-screen nag overlays (newsletter, notifications, "turn off adblock") and unlocks page scrolling.
// Runs in an isolated world (content script / Electron preload). No page globals are touched.

const SLOT_SELECTORS = [
  '.ods-ads__ad-space',
  '.ods-c-backend_ad_slot',
  '.onet-ad',
  '.ad-slot',
  '.ad-container',
  '.adsbygoogle',
  'ins.adsbygoogle',
  '[data-ad-slot]',
  '[data-ad-unit]',
  '[data-google-query-id]',
  '[id^="div-gpt-ad"]',
  '[id^="google_ads_iframe"]',
  '[id^="adocean"]',
  '[id^="ado-"]',
  '[class*="AdSlotPlaceholder"]',
  '[class*="adPlaceholder"]',
  '[class^="advert"]',
  '[class*=" advert"]',
  '[id^="advert"]',
  '[id^="reklama"]',
  '[class^="reklama"]',
  '[class*=" reklama"]',
  '[data-placement*="ad"]',
].join(',');
const LABEL = /^(reklama|advertisement|advertising|ad|ads|anzeige|werbung|publicité|publicidad|sponsorowane|sponsored|materiał sponsorowany|artykuł sponsorowany)$/i;
const CONTAINERS = 'div,aside,section,figure,ins,span,p,small,label,center,li';
const CONTENT =
  'article,main,h1,h2,h3,h4,h5,h6,nav,header,footer,video,audio,img,picture,a[href],form,button,svg,canvas,input,textarea,select,[data-src],[data-srcset]';
// never hide these themselves, and never touch anything inside the second group
const NOT_SELF = 'html,body,article,main,header,footer,nav,h1,h2,h3,h4,h5,h6,a,button,form';
const NO_ANCESTOR = 'h1,h2,h3,h4,h5,h6,a,button,form,nav';
const HIDDEN_ATTR = 'data-myhrome-hidden';

const CONSENT_TEXT = /cookie|ciastecz|ciasteczk|rodo|prywatno|zgod[ay]|consent|privacy|partner(?:zy|ów)|przetwarzani|datenschutz|tracking|personaliz/i;
const ACCEPT_BUTTON =
  /^(?:(?:tak,? )?akceptuj(?:ę)?(?: (?:wszystk(?:ie|o)|i (?:przejdź|przechodzę|zamknij|kontynuuj)(?: do (?:serwisu|strony))?|cookies|ciasteczka|zgody))?|zaakceptuj(?: wszystk(?:ie|o)| i zamknij)?|przejdź do (?:serwisu|strony)|przechodzę do (?:serwisu|strony)|(?:zgadzam|zgadzam się)(?: na wszystk(?:ie|o))?(?: i przechodzę(?: do serwisu)?)?|zgoda|wyrażam zgodę|zgoda na wszystk(?:ie|o)|ok|okej|ok,? rozumiem|rozumiem|zamknij i akceptuj|akceptuj i zamknij|accept(?: all)?(?: cookies)?(?: (?:&|and) (?:close|continue))?|accept and continue|i accept|i agree|agree(?: (?:and|&) (?:proceed|continue|close))?|allow(?: all)?(?: cookies)?|got it|continue|yes,? i agree|alle akzeptieren|akzeptieren|zustimmen|einverstanden|tout accepter|accepter|j'accepte|aceptar(?: todo)?|accetta(?: tutto)?)$/i;
const REJECT_BUTTON =
  /^(?:odrzuć(?: wszystk(?:ie|o)| opcjonalne)?|nie akceptuję|nie zgadzam się|tylko (?:niezbędne|wymagane|konieczne)(?: (?:pliki )?cookies)?|(?:akceptuj|zaakceptuj|zezwól na) tylko (?:niezbędne|wymagane|konieczne)(?: (?:pliki )?cookies)?|kontynuuj bez (?:akceptacji|zgody)|reject(?: all)?(?: cookies)?|decline(?: all)?|deny|necessary only|only necessary(?: cookies)?|use (?:only )?necessary cookies(?: only)?|continue without accepting|ablehnen|alle ablehnen|nur notwendige(?: cookies)?|tout refuser|refuser|rechazar(?: todo)?|rifiuta(?: tutto)?)$/i;
const NAG_TEXT =
  /newsletter|subskryb|zapisz się|zasubskrybuj|powiadomie|notification|adblock|ad block|blokad\w* reklam|bloker\w* reklam|wyłącz (?:adblock|bloker|blokowanie)|disable (?:your )?ad ?block|whitelist|biał(?:ej|a) list|wesprzyj nas|support us|zostań z nami|nie przegap|don't miss|pobierz (?:naszą )?aplikac|download (?:our )?app/i;
const KNOWN_BANNERS =
  '#onetrust-banner-sdk,#onetrust-pc-sdk,#CybotCookiebotDialog,#didomi-host,#didomi-popup,.cmplz-cookiebanner,.cky-consent-container,#cookiescript_injected,#usercentrics-root,#qc-cmp2-container,.qc-cmp2-container,#cmpbox,#cmpwrapper,.fc-consent-root,#sp_message_container,[id^="sp_message_container"],#cookie-law-info-bar,#moove_gdpr_cookie_info_bar,#cookie-notice,.cookie-notice,#cookieConsent,.cookie-consent,.cookie-banner,#cookie-banner,.cookies-banner,#rodo-popup,.rodo-popup,[class*="cookie"][class*="banner"],[id*="cookie"][id*="banner"],[class*="consent"][class*="banner"],[aria-label*="cookie" i],[aria-label*="zgod" i],[role=dialog],[role=alertdialog],dialog[open]';

function startCleanup(doc = document, options = {}) {
  if (typeof options !== 'object' || !options) options = {};
  const ads = options.ads !== false,
    cookies = options.cookies !== false,
    mode = options.consentMode === 'reject' ? 'reject' : 'accept';
  const w = doc.defaultView;
  const jsdom = /jsdom/.test(w.navigator.userAgent);
  const hidden = new Map(),
    pending = new Set(),
    blockedUrls = new Map();
  let timer,
    walkers = [],
    stopped = false,
    clicks = 0,
    consentTimer,
    nagTimer,
    started = Date.now();
  const timers = [];

  function textOf(n) {
    return (n.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function label(s) {
    return LABEL.test(String(s || '').trim().replace(/^["'„”]+|["'„”:]+$/g, ''));
  }
  function pseudo(n) {
    if (jsdom || n.childElementCount > 3 || (n.firstChild && n.firstChild.nodeType === 3 && n.firstChild.data.trim())) return false;
    return ['::before', '::after'].some((p) => label(w.getComputedStyle(n, p).content));
  }
  // Is c invisible, looking only at c and its ancestors below root? `ignore` counts as hidden (what-if check).
  function isHidden(c, root, ignore) {
    for (let x = c; x && x !== root; x = x.parentElement) {
      if (x === ignore || hidden.has(x) || x.hidden || x.style.display === 'none') return true;
      if (!jsdom && w.getComputedStyle(x).display === 'none') return true;
    }
    return false;
  }
  function hide(n, why) {
    if (hidden.has(n) || n === doc.body || n === doc.documentElement) return;
    hidden.set(n, [n.style.getPropertyValue('display'), n.style.getPropertyPriority('display'), why]);
    n.style.setProperty('display', 'none', 'important');
    n.setAttribute(HIDDEN_ATTR, why);
  }
  function unhide(n) {
    const old = hidden.get(n);
    if (!old) return;
    hidden.delete(n);
    n.removeAttribute(HIDDEN_ATTR);
    if (n.style.getPropertyValue('display') === 'none') {
      if (old[0]) n.style.setProperty('display', old[0], old[1]);
      else n.style.removeProperty('display');
    }
  }

  // A container is "vacant" when nothing a reader would miss remains visible inside it.
  // loose: around a blocked element, links and pictures that only wrapped it may go too
  function vacant(n, ignore, loose) {
    if (loose ? !n.matches(CONTAINERS + ',a,picture') || n.matches(NOT_SELF.replace(',a,', ',')) : !n.matches(CONTAINERS) || n.matches(NOT_SELF)) return false;
    if (n.querySelectorAll('*').length > 80) return false;
    const text = textOf(n);
    if (text && !label(text)) {
      // text inside elements already hidden does not count
      let visibleText = '';
      const walk = doc.createTreeWalker(n, 4);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.parentElement && !isHidden(t.parentElement, n, ignore)) visibleText += t.data;
      visibleText = visibleText.replace(/\s+/g, ' ').trim();
      if (visibleText && !label(visibleText)) return false;
    }
    for (const c of n.querySelectorAll(CONTENT + ',iframe,embed,object')) {
      if (isHidden(c, n, ignore)) continue;
      if (c.matches('iframe') && !c.src && !c.hasAttribute('srcdoc')) continue;
      if (c.matches('iframe') && blockedUrls.has(c.src)) continue;
      return false;
    }
    if (!jsdom && w.getComputedStyle(n).backgroundImage.includes('url(')) return false;
    return true;
  }
  // Hide n and climb while the parent would be left empty, so the reserved space disappears too.
  function collapseUp(n, why) {
    const loose = why === 'blocked';
    let top = n;
    for (let i = 0; i < 6 && top.parentElement && top.parentElement !== doc.body; i++) {
      const p = top.parentElement;
      if (loose ? p.matches('html,body,article,main,header,footer,nav,form,h1,h2,h3,h4,h5,h6') : p.matches(NOT_SELF) || p.closest(NO_ANCESTOR)) break;
      if (!vacant(p, top, loose)) break;
      top = p;
    }
    hide(top, why);
    return top;
  }

  function inspect(n) {
    if (!n.matches || !n.matches(CONTAINERS) || n.closest(NO_ANCESTOR) || hidden.has(n)) return;
    if (!n.matches(SLOT_SELECTORS) && !(n.childElementCount === 0 && label(textOf(n))) && !pseudo(n)) return;
    if (!vacant(n)) return;
    collapseUp(n, 'slot');
  }

  function recheck() {
    for (const [n, old] of hidden) {
      if (old[2] !== 'slot') continue;
      if (!n.isConnected) {
        hidden.delete(n);
        continue;
      }
      const still = vacant(n) && (n.matches(SLOT_SELECTORS) || n.querySelector(SLOT_SELECTORS) || label(textOf(n)) || [n, ...n.querySelectorAll(CONTAINERS)].some(pseudo) || n.querySelector('[' + HIDDEN_ATTR + ']'));
      if (!still) unhide(n);
    }
  }

  function scan() {
    timer = null;
    if (stopped) return;
    for (const n of pending)
      if (n.isConnected) {
        inspect(n);
        walkers.push(doc.createTreeWalker(n, 1));
      }
    pending.clear();
    const limit = Date.now() + 12;
    while (walkers.length) {
      const n = walkers[0].nextNode();
      if (n) inspect(n);
      else walkers.shift();
      if (Date.now() > limit) break;
    }
    retryBlocked();
    if (walkers.length) timer = w.setTimeout(scan, 16);
  }
  function enqueue(n) {
    if (!ads || stopped || !n?.matches) return;
    pending.add(n);
    if (!timer) timer = w.setTimeout(scan, 90);
  }

  // --- blocked request collapse -------------------------------------------------------------
  function absolute(u) {
    try {
      return new URL(u, doc.baseURI).href;
    } catch {
      return '';
    }
  }
  function elementsFor(url) {
    const out = [];
    for (const el of doc.querySelectorAll('iframe[src],frame[src],img,embed[src],object[data],video,audio,source[src],input[type=image]')) {
      const src = el.currentSrc || el.getAttribute('src') || el.getAttribute('data') || '';
      if (src && absolute(src) === url) out.push(el.matches('source') ? el.parentElement : el);
    }
    return out.filter(Boolean);
  }
  function collapseBlocked(url) {
    let done = false;
    for (const el of elementsFor(url)) {
      if (hidden.has(el)) continue;
      // keep big video players, only drop the ad element itself
      if (el.matches('video,audio')) hide(el, 'blocked');
      else collapseUp(el, 'blocked');
      done = true;
    }
    return done;
  }
  function retryBlocked() {
    const now = Date.now();
    for (const [url, time] of blockedUrls) {
      if (now - time > 15000) blockedUrls.delete(url);
      else if (collapseBlocked(url)) blockedUrls.delete(url);
    }
  }
  function collapse(urls) {
    if (!ads || stopped) return;
    for (const u of [].concat(urls)) {
      if (typeof u !== 'string' || !/^https?:/.test(u)) continue;
      if (!collapseBlocked(u)) blockedUrls.set(u, Date.now());
    }
  }

  // --- cookie banners nobody wrote a rule for -----------------------------------------------
  function visible(el) {
    if (jsdom) return el.style.display !== 'none' && !el.hidden;
    if (!el.getClientRects().length) return false;
    const s = w.getComputedStyle(el);
    return s.visibility !== 'hidden' && Number(s.opacity) > 0.05;
  }
  function buttonText(b) {
    return (b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '')
      .replace(/[✀-➿\u{1f300}-\u{1faff}✓✔×→›»!.]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  function fixedRoot(el) {
    if (jsdom) return el;
    let best = null;
    for (let n = el; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
      const s = w.getComputedStyle(n);
      if (s.position === 'fixed' || s.position === 'sticky' || n.matches('dialog,[role=dialog],[role=alertdialog]')) best = n;
    }
    return best;
  }
  function candidates() {
    const set = new Set(doc.querySelectorAll(KNOWN_BANNERS));
    if (!jsdom && doc.body) {
      const W = w.innerWidth,
        H = w.innerHeight;
      for (const [x, y] of [
        [0.5, 0.92],
        [0.5, 0.5],
        [0.5, 0.08],
        [0.15, 0.9],
        [0.85, 0.9],
      ]) {
        const top = doc.elementFromPoint(W * x, H * y);
        const root = top && fixedRoot(top);
        if (root) set.add(root);
      }
    }
    return [...set];
  }
  function consentPass() {
    consentTimer = null;
    if (!cookies || stopped || clicks >= 4 || Date.now() - started > 60000) return;
    const want = mode === 'reject' ? REJECT_BUTTON : ACCEPT_BUTTON;
    for (const box of candidates()) {
      if (!visible(box)) continue;
      const text = textOf(box);
      if (text.length > 6000 || !CONSENT_TEXT.test(text)) continue;
      const buttons = [...box.querySelectorAll('button,[role=button],a[href="#"],a[role=button],a:not([href]),input[type=button],input[type=submit]')].filter(
        (b) => visible(b) && !b.disabled,
      );
      let target = buttons.find((b) => want.test(buttonText(b)));
      // "reject" mode falls back to accept when the banner has no reject option, so the page is usable
      if (!target && mode === 'reject') target = buttons.find((b) => ACCEPT_BUTTON.test(buttonText(b)));
      if (target && !target.__myhromeClicked) {
        target.__myhromeClicked = true;
        clicks++;
        target.click();
        w.setTimeout(unlockScroll, 600);
        w.setTimeout(unlockScroll, 2000);
      }
    }
  }
  function scheduleConsent(delay = 400) {
    if (!cookies || stopped || consentTimer) return;
    consentTimer = w.setTimeout(consentPass, delay);
  }

  // --- nag overlays and scroll locks ----------------------------------------------------------
  function bigOverlay() {
    if (jsdom || !doc.body) return null;
    const W = w.innerWidth,
      H = w.innerHeight;
    const top = doc.elementFromPoint(W / 2, H / 2);
    const root = top && fixedRoot(top);
    if (!root) return null;
    const r = root.getBoundingClientRect();
    if (r.width * r.height < W * H * 0.35) return null;
    return root;
  }
  function unlockScroll() {
    if (stopped || jsdom || !doc.body) return;
    if (bigOverlay()) return;
    for (const n of [doc.documentElement, doc.body]) {
      const s = w.getComputedStyle(n);
      if (/hidden|clip/.test(s.overflowY) && doc.documentElement.scrollHeight > w.innerHeight + 40) {
        n.style.setProperty('overflow-y', 'auto', 'important');
        n.style.setProperty('overflow-x', 'hidden', 'important');
      }
      if (n === doc.body && s.position === 'fixed' && doc.body.scrollHeight > w.innerHeight + 40) n.style.setProperty('position', 'static', 'important');
    }
  }
  function nagPass() {
    nagTimer = null;
    if (!ads || stopped || jsdom) return;
    const root = bigOverlay();
    if (!root || root.querySelector('video,canvas') || root.matches('[' + HIDDEN_ATTR + ']')) return unlockScroll();
    const text = textOf(root);
    if (text.length > 3000) return;
    const isConsent = CONSENT_TEXT.test(text) && /cookie|ciastecz|rodo|consent|zgod/i.test(text);
    if (!NAG_TEXT.test(text) && !isConsent) return;
    if (isConsent && cookies) {
      scheduleConsent(0);
      return;
    }
    hide(root, 'nag');
    // dimmed backdrops left behind
    for (const el of doc.body.children) {
      if (el === root || hidden.has(el)) continue;
      const s = w.getComputedStyle(el);
      if (s.position !== 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width >= w.innerWidth * 0.9 && r.height >= w.innerHeight * 0.9 && textOf(el).length < 40) hide(el, 'nag');
    }
    unlockScroll();
  }
  function scheduleNag(delay = 700) {
    if (!ads || stopped || nagTimer || jsdom) return;
    nagTimer = w.setTimeout(nagPass, delay);
  }

  let observer;
  function start() {
    if (stopped) return;
    if (ads) {
      pending.add(doc.body);
      scan();
    }
    scheduleConsent(cookies ? 1500 : 0);
    observer = new w.MutationObserver((rs) => {
      for (const r of rs) {
        if (r.type === 'attributes' && (r.attributeName === HIDDEN_ATTR || (r.attributeName === 'style' && hidden.has(r.target)))) continue;
        if (r.addedNodes.length) for (const n of r.addedNodes) enqueue(n.nodeType === 1 ? n : n.parentElement);
        else enqueue(r.target.nodeType === 1 ? r.target : r.target.parentElement);
      }
      if (Date.now() - started > 1200) scheduleConsent();
      scheduleNag();
    });
    observer.observe(doc.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: ['class', 'id', 'style', 'src', 'hidden', 'open'],
    });
    w.addEventListener('load', () => {
      enqueue(doc.body);
      recheck();
    });
    w.addEventListener('pageshow', () => enqueue(doc.body));
    for (const t of [1500, 4000, 8000, 15000]) timers.push(w.setTimeout(() => (scheduleNag(0), recheck()), t));
  }
  if (doc.body) start();
  else doc.addEventListener('DOMContentLoaded', start, { once: true });

  const stop = () => {
    stopped = true;
    observer?.disconnect();
    w.clearTimeout(timer);
    w.clearTimeout(consentTimer);
    w.clearTimeout(nagTimer);
    timers.forEach((t) => w.clearTimeout(t));
  };
  stop.collapse = collapse;
  stop.consent = () => scheduleConsent(0);
  stop.unlock = unlockScroll;
  return stop;
}

module.exports = { startCleanup, ACCEPT_BUTTON, REJECT_BUTTON, CONSENT_TEXT };

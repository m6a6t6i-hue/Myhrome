'use strict';
// Windows: saved logins. Fills a login form with the login saved for this site and offers to save what was typed.
// Runs in the isolated world of every frame; the main process only answers for the frame's own origin.
function startLogins(doc, host) {
  const w = doc.defaultView;
  if (!w || !/^https?:$/.test(w.location.protocol)) return;
  let filled = new WeakSet(),
    asked = false,
    timer = null,
    lastSent = '',
    cache = [];

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && w.getComputedStyle(el).visibility !== 'hidden';
  };
  const passwords = () => [...doc.querySelectorAll('input[type=password]')].filter((p) => !p.disabled && visible(p));
  // the text / email field right before the password in the same form (or page)
  function userField(pass) {
    const scope = pass.form || doc;
    const fields = [...scope.querySelectorAll('input:not([type]),input[type=text],input[type=email],input[type=tel]')].filter((f) => !f.disabled && visible(f));
    let best = null;
    for (const f of fields) if (f.compareDocumentPosition(pass) & 4) best = f;
    return best;
  }
  function set(input, value) {
    const setter = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    input.dispatchEvent(new w.Event('change', { bubbles: true }));
  }

  async function fill() {
    timer = null;
    const list = passwords().filter((p) => !filled.has(p) && !p.value);
    if (!list.length) return;
    if (asked && !cache.length) return;
    asked = true;
    try {
      cache = (await host.fetch()) || [];
    } catch {
      cache = [];
    }
    const logins = cache;
    if (!logins.length) return;
    const login = logins[0];
    for (const p of list) {
      filled.add(p);
      const u = userField(p);
      if (u && !u.value && login.username) set(u, login.username);
      set(p, login.password);
    }
  }
  function capture(pass) {
    if (!pass || !pass.value) return;
    const u = userField(pass);
    const m = { username: u ? u.value : '', password: pass.value };
    const key = m.username + '\u0000' + m.password;
    if (key === lastSent) return;
    lastSent = key;
    host.save(m);
  }
  doc.addEventListener(
    'submit',
    (e) => {
      const p = [...(e.target.querySelectorAll?.('input[type=password]') || [])].find((x) => x.value);
      capture(p);
    },
    true,
  );
  doc.addEventListener(
    'click',
    (e) => {
      const b = e.target.closest?.('button,input[type=submit],[role=button]');
      if (!b) return;
      const scope = b.form || b.closest('form') || doc;
      capture([...scope.querySelectorAll('input[type=password]')].find((x) => x.value));
    },
    true,
  );
  doc.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && e.target.matches?.('input')) {
        const scope = e.target.form || doc;
        capture([...scope.querySelectorAll('input[type=password]')].find((x) => x.value));
      }
    },
    true,
  );
  const schedule = () => {
    if (!timer) timer = w.setTimeout(fill, 400);
  };
  const start = () => {
    schedule();
    new w.MutationObserver(schedule).observe(doc.documentElement, { childList: true, subtree: true });
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}

module.exports = { startLogins };

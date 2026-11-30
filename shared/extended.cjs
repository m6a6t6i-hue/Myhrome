'use strict';
// Procedural cosmetic filters (:has-text, :upward, :xpath, :remove ...) evaluated in the isolated world.
const { querySelectorAll, handlePseudoDirective } = require('@ghostery/adblocker-extended-selectors');
const { later } = require('./calm.cjs');

function createExtended(doc = document) {
  const rules = new Map(),
    marked = new Map();
  let timer = null,
    observer = null,
    stopped=false;
  function apply() {
    timer = null;
    if(stopped)return;
    for (const rule of rules.values())
      try {
        const nodes = new Set(querySelectorAll(doc.documentElement, rule.ast));
        if (rule.attribute) {
          for (const el of marked.get(rule.id) || []) if (!nodes.has(el)) el.removeAttribute(rule.attribute);
          for (const el of nodes) if (!el.hasAttribute(rule.attribute)) el.setAttribute(rule.attribute, '');
          marked.set(rule.id, nodes);
        } else if (rule.directive) for (const el of nodes) handlePseudoDirective(el, rule.directive);
      } catch {}
  }
  function add(list) {
    if(stopped)return;
    let added = false;
    for (const r of list || []) {
      const key = r && (r.id ?? JSON.stringify(r.ast));
      if (r && !rules.has(key)) {
        rules.set(key, r);
        added = true;
      }
    }
    if (!added) return;
    if (!observer) {
      observer = new MutationObserver(() => {
        if (!timer) timer = later(doc.defaultView, apply, 180);
      });
      observer.observe(doc, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'id', 'href', 'src'] });
    }
    if (!timer) timer = setTimeout(apply, 0);
  }
  function stop() {
    stopped=true;observer?.disconnect();
    clearTimeout(timer);rules.clear();marked.clear();
  }
  return { add, stop };
}

module.exports = { createExtended };

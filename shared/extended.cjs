'use strict';
// Procedural cosmetic filters (:has-text, :upward, :xpath, :remove ...) evaluated in the isolated world.
const { querySelectorAll, handlePseudoDirective } = require('@ghostery/adblocker-extended-selectors');
const { later } = require('./calm.cjs');

function createExtended(doc = document, sliced=false) {
  const rules = new Map(),
    marked = new Map();
  let timer = null,
    observer = null,
    stopped=false,cycle=null,again=false;
  function apply() {
    timer = null;
    if(stopped)return;
    if(!cycle)cycle=rules.values();
    const started=doc.defaultView.performance.now();let next;
    while(!(next=cycle.next()).done){const rule=next.value;
      try {
        const nodes = new Set(querySelectorAll(doc.documentElement, rule.ast));
        if (rule.attribute) {
          for (const el of marked.get(rule.id) || []) if (!nodes.has(el)) el.removeAttribute(rule.attribute);
          for (const el of nodes) if (!el.hasAttribute(rule.attribute)) el.setAttribute(rule.attribute, '');
          marked.set(rule.id, nodes);
        } else if (rule.directive) for (const el of nodes) handlePseudoDirective(el, rule.directive);
      } catch {}
      if(sliced&&doc.defaultView.performance.now()-started>=4){timer=later(doc.defaultView,apply,16);return;}
    }
    cycle=null;if(again&&!stopped){again=false;timer=later(doc.defaultView,apply,180);}
  }
  function schedule(delay){if(cycle){again=true;return;}if(!timer)timer=sliced?later(doc.defaultView,apply,delay):setTimeout(apply,delay);}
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
        if(cycle){again=true;return;}if (!timer) timer = later(doc.defaultView, apply, 180);
      });
      observer.observe(doc, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'id', 'href', 'src'] });
    }
    schedule(0);
  }
  function stop() {
    stopped=true;observer?.disconnect();
    clearTimeout(timer);cycle=null;again=false;rules.clear();marked.clear();
  }
  return { add, stop };
}

module.exports = { createExtended };

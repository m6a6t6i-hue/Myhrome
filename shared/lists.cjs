'use strict';
const { tr } = require('./i18n.cjs');
// Filter list download and compilation shared by the build tool and the desktop "update lists" action.
const spec = require('./lists.json');

const MAX_LIST = 16 * 1024 * 1024;

function sameFolder(base, name) {
  const u = new URL(name, base);
  const b = new URL(base);
  if (u.origin !== b.origin) throw Error(tr('Odrzucono dołączenie spoza źródła listy: ') + name);
  return u.href;
}

async function download(fetch, url, timeout = 30000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw Error(tr('Nie udało się pobrać ') + url + ' (' + r.status + ')');
  const text = await r.text();
  if (text.length > MAX_LIST) throw Error(tr('Lista jest zbyt duża: ') + url);
  return text;
}

// uBO style lists split themselves with "!#include file.txt". The engine ignores the directive, so it is resolved here.
async function fetchList(fetch, url, depth = 0, seen = new Set()) {
  if (seen.has(url) || depth > 3) return '';
  seen.add(url);
  const text = await download(fetch, url);
  if (depth === 0 && !/^\s*(\[Adblock|!)/.test(text)) throw Error(tr('Odrzucono nieprawidłową listę filtrów: ') + url);
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^!#include\s+(\S+)/.exec(line);
    if (m) out.push(await fetchList(fetch, sameFolder(url, m[1]), depth + 1, seen));
    else out.push(line);
  }
  return out.join('\n');
}

async function fetchAll(fetch, onProgress = () => {}) {
  const result = { engines: {}, resources: '' };
  for (const [engine, lists] of Object.entries(spec.engines)) {
    result.engines[engine] = [];
    for (const list of lists) {
      onProgress(list.file);
      result.engines[engine].push({ file: list.file, text: await fetchList(fetch, list.url) });
    }
  }
  result.resources = await download(fetch, spec.resources);
  JSON.parse(result.resources);
  return result;
}

const config = {
  enableCompression: true,
  enableMutationObserver: true,
  loadExtendedSelectors: true,
  loadCosmeticFilters: true,
  loadNetworkFilters: true,
  enableHtmlFiltering: false,
};

function compile(FiltersEngine, texts, resources) {
  const engine = FiltersEngine.parse(texts.join('\n'), config);
  if (resources) engine.updateResources(resources, 'r' + resources.length);
  return engine.serialize();
}

module.exports = { spec, fetchList, fetchAll, compile, config };

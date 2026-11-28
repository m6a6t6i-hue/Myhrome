'use strict';
// Compiles downloaded filter lists off the UI thread: { texts: {ads: [...], annoyances: [...]}, resources } -> {ads, annoyances}
const { parentPort, workerData } = require('node:worker_threads');
const { FiltersEngine } = require('@ghostery/adblocker');
const { compile } = require('./shared.cjs');
const out = {};
for (const k of ['ads', 'annoyances']) out[k] = compile(FiltersEngine, workerData.texts[k], workerData.resources);
parentPort.postMessage(out, [out.ads.buffer, out.annoyances.buffer]);

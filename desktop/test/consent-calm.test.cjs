'use strict';
const test = require('node:test'), assert = require('node:assert');
const { calmDetection, consentConfig } = require('../../shared/consent.cjs');

test('heuristic detection (telemetry only) is off, cookie handling settings unchanged', () => {
  const c = consentConfig('accept');
  assert.strictEqual(c.enableHeuristicDetection, false);
  assert.strictEqual(c.detectRetries, 20);
  assert.strictEqual(c.autoAction, 'optIn');
  assert.strictEqual(c.enablePopupMutationObserver, true);
});

test('CMP detection keeps every attempt and waits out scrolling', async () => {
  let calls = 0, busyUntil = Date.now() + 150;
  const instance = { async findCmp(retries) { calls++; return retries > 0 ? this.findCmp(retries - 1) : []; } };
  calmDetection(instance, () => Math.max(0, busyUntil - Date.now()));
  const t0 = Date.now();
  await instance.findCmp(2);
  assert.strictEqual(calls, 3);
  assert.ok(Date.now() - t0 >= 140, 'first attempt waited for the page to be still');
});

test('a scroll that never stops delays detection by at most 2 s per attempt', async () => {
  let calls = 0;
  const instance = { async findCmp() { calls++; return []; } };
  calmDetection(instance, () => 500);
  const t0 = Date.now();
  await instance.findCmp(0);
  const took = Date.now() - t0;
  assert.strictEqual(calls, 1);
  assert.ok(took >= 1900 && took < 2600, 'took ' + took);
});

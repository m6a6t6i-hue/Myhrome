'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const bundle = fs.readFileSync(path.join(__dirname, '../../android/app/src/main/assets/media-bridge/media.js'), 'utf8');

function page(t) {
  const dom = new JSDOM('<a href="/first.mp4">film</a>', {
    url: 'https://example.test/article',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const w = dom.window;
  t.after(() => dom.window.close());
  let now = 1000, sequence = 0, message, disconnect;
  const timers = new Map(), scans = [];
  w.Date.now = () => now;
  // time budgets (media index slices) read performance.now(): on a busy machine the real clock ran out
  // mid-slice and the scan finished a step later than the fake clock expected
  w.performance.now = () => now;
  w.setTimeout = (fn, delay = 0) => {
    const id = ++sequence;
    timers.set(id, { fn, at: now + delay });
    return id;
  };
  w.clearTimeout = id => timers.delete(id);
  w.requestIdleCallback = fn => w.setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 10 }), 1);
  w.performance.getEntriesByType = () => [];
  w.browser = { runtime: { connectNative: () => ({
    postMessage: m => { if (m.type === 'media') scans.push(Array.from(m.items, x => x.url)); },
    onMessage: { addListener: fn => { message = fn; } },
    onDisconnect: { addListener: fn => { disconnect = fn; } },
  }) } };
  w.eval(bundle);
  function advance(ms) {
    const until = now + ms;
    while (timers.size) {
      const [id, task] = [...timers].sort((a,b) => a[1].at - b[1].at)[0];
      if (task.at > until) break;
      timers.delete(id);
      now = task.at;
      task.fn();
    }
    now = until;
  }
  return { w, advance, scans, manual: () => message({ type: 'scan' }), disconnect: () => disconnect(),
    fire: type => w.dispatchEvent(new w.Event(type)) };
}

test('Android media discovery waits for the end of scrolling and coalesces changes', async t => {
  const { w, fire, advance, scans } = page(t);
  fire('touchstart');
  advance(100);
  const a = w.document.createElement('a');
  a.href = '/second.mp4';
  w.document.body.append(a);
  await Promise.resolve();
  for (let i = 0; i < 10; i++) {
    fire('scroll');
    advance(100);
  }
  assert.equal(scans.length, 0);
  advance(1000);
  assert.deepEqual(scans, [['https://example.test/first.mp4', 'https://example.test/second.mp4']]);
});

test('manual scan returns immediately and supersedes pending idle work', t => {
  const { w, fire, advance, scans, manual } = page(t);
  advance(0); // Initial request is waiting for its idle callback.
  fire('scroll');
  manual();
  assert.deepEqual(scans, [['https://example.test/first.mp4']]);
  advance(1000);
  assert.equal(scans.length, 1);
  w.document.querySelector('a').href = '/next.mp4';
  w.document.dispatchEvent(new w.Event('loadedmetadata'));
  advance(651);
  assert.deepEqual(scans[1], ['https://example.test/next.mp4']);
});

test('pending media scans stop on pagehide, resume on pageshow, and end on disconnect', t => {
  const { fire, advance, scans, disconnect, manual } = page(t);
  advance(0);
  fire('pagehide');
  manual();
  advance(1000);
  assert.equal(scans.length, 0);
  fire('pageshow');
  advance(2);
  assert.equal(scans.length, 1);
  fire('pagehide');
  fire('pageshow');
  advance(0);
  disconnect();
  fire('pageshow');
  manual();
  advance(1000);
  assert.equal(scans.length, 1);
});

test('incremental media discovery does not query all links after unrelated image insertion; changed links and removals are reflected',async t=>{
 const {w,advance,scans,manual}=page(t);advance(20);const doc=w.document;
 const root=doc.createElement('div');for(let i=0;i<10000;i++){const a=doc.createElement('a');a.href='/ordinary/'+i;root.append(a);}doc.body.append(root);await Promise.resolve();advance(20000);
 let full=0;const query=doc.querySelectorAll.bind(doc);doc.querySelectorAll=s=>{if(s.includes('a[href]'))full++;return query(s);};
 const a=doc.querySelector('a');a.href='/changed.mp4';doc.body.append(doc.createElement('img'));await Promise.resolve();advance(1500);
 assert.equal(full,0);assert.ok(scans.at(-1).includes('https://example.test/changed.mp4'));
 a.remove();await Promise.resolve();advance(1500);assert.ok(!scans.at(-1).includes('https://example.test/changed.mp4'));
 const late=doc.createElement('a');late.href='/manual.mp4';doc.body.append(late);manual();assert.equal(full,1);assert.ok(scans.at(-1).includes('https://example.test/manual.mp4'));
});

'use strict';
const test = require('node:test'), assert = require('node:assert');
const { JSDOM } = require('jsdom');

test('site controls around the picture are hidden by structure and stay hidden', async () => {
  const dom = new JSDOM(`<div id="fs"><div id="player"><div id="box"><video></video></div>
    <div id="top"><div id="autoplay" role="switch"></div><div id="ccwrap" class="captions-button-host"><button class="caption-toggle">CC</button></div><button id="gear">s</button></div><div id="mid"><button>play</button></div>
    <div id="caps" class="caption-window">text</div>
    <div id="overlay"><div id="ctl"><button>like</button></div><div class="subtitle-line" id="sub">s</div></div>
  </div><myhrome-controls id="ours"></myhrome-controls></div>`);
  global.window = dom.window; global.document = dom.window.document;
  const { originalControls } = require('../../shared/fullscreen-original.cjs');
  const d = dom.window.document, $ = (id) => d.getElementById(id);
  const hiddenEl = (id) => $(id).style.getPropertyValue('opacity') === '0' && $(id).style.getPropertyPriority('opacity') === 'important';
  const c = originalControls(d.querySelector('video'), $('fs'));
  c.useMyhrome();
  for (const id of ['top', 'mid', 'ctl']) assert.ok(hiddenEl(id), id + ' hidden');
  // a bar holding the CC button is not a caption: the whole top bar goes
  for (const id of ['caps', 'sub', 'box', 'overlay', 'ours', 'player']) assert.ok(!hiddenEl(id), id + ' visible');
  // the player rewrites the style of its controls, and adds new ones
  $('mid').setAttribute('style', 'opacity:1');
  const added = d.createElement('div'); added.id = 'late'; $('player').append(added);
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(hiddenEl('mid'), 'rewritten style hidden again');
  assert.ok(hiddenEl('late'), 'new control hidden');
  c.useOriginal();
  for (const id of ['top', 'ctl', 'late']) assert.ok(!hiddenEl(id), id + ' restored');
  c.destroy();
  dom.window.close(); delete global.window; delete global.document;
});

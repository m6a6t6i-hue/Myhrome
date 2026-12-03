'use strict';
const test = require('node:test'), assert = require('node:assert');
const { qualityAdapter, qualityBridgeSource } = require('../../shared/quality.cjs');

const video = (players) => ({ closest: (sel) => players.find((p) => sel.split(',').some((s) => p.match === s)) || null });

test('YouTube: lists levels with labels and sets a range', () => {
  const calls = [];
  const yt = { match: '#movie_player', getAvailableQualityLevels: () => ['hd1080', 'hd720', 'medium', 'auto'], getAvailableQualityData: () => [{ quality: 'hd1080', qualityLabel: '1080p60' }], getPlaybackQuality: () => 'hd720', setPlaybackQualityRange: (a, b) => calls.push(['range', a, b]), setPlaybackQuality: (q) => calls.push(['set', q]) };
  const r = JSON.parse(qualityAdapter({}, video([yt]), 'list'));
  assert.deepStrictEqual(r, { current: 'hd720', list: [{ id: 'hd1080', label: '1080p60' }, { id: 'hd720', label: '720p' }, { id: 'medium', label: '360p' }, { id: 'auto', label: 'Auto' }] });
  assert.strictEqual(JSON.parse(qualityAdapter({}, video([yt]), 'set', 'medium')), true);
  assert.deepStrictEqual(calls, [['range', 'medium', 'medium'], ['set', 'medium']]);
});

test('JW Player and video.js', () => {
  let chosen = null;
  const jwp = { getQualityLevels: () => [{ label: 'Auto' }, { label: '720p' }], getCurrentQuality: () => 1, setCurrentQuality: (i) => (chosen = i) };
  const r = JSON.parse(qualityAdapter({ jwplayer: () => jwp }, video([{ match: '.jwplayer', id: 'p' }]), 'list'));
  assert.deepStrictEqual(r, { current: '1', list: [{ id: '0', label: 'Auto' }, { id: '1', label: '720p' }] });
  qualityAdapter({ jwplayer: () => jwp }, video([{ match: '.jwplayer', id: 'p' }]), 'set', '0');
  assert.strictEqual(chosen, 0);
  const levels = [{ height: 1080, enabled: true }, { height: 480, enabled: true }];
  levels.selectedIndex = 0;
  const vjs = { getPlayer: () => ({ qualityLevels: () => levels }) };
  const v = video([{ match: '.video-js' }]);
  assert.strictEqual(JSON.parse(qualityAdapter({ videojs: vjs }, v, 'list')).current, 'auto');
  qualityAdapter({ videojs: vjs }, v, 'set', '1');
  assert.deepStrictEqual(levels.map((l) => l.enabled), [false, true]);
});

test('no player API: null; bridge source parses', () => {
  assert.strictEqual(JSON.parse(qualityAdapter({}, video([]), 'list')), null);
  assert.doesNotThrow(() => new Function(qualityBridgeSource));
});

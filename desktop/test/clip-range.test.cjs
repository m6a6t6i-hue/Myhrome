'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validClip,clipRequest}=require('../../shared/clip-range.cjs');
test('validates clip limits',()=>{assert.equal(validClip(0,250),true);for(const x of [[-1,300],[0,249],[500,100],[NaN,500],[0,Infinity],[0,86400001],[0.2,400]])assert.equal(validClip(...x),false);});
test('direct URL and range are captured without consulting other videos',async()=>{const v={currentSrc:'https://example.test/a.mp4',duration:10,isConnected:true};assert.deepEqual(await clipRequest(v,1,3,()=>{throw Error('unexpected');}),{url:v.currentSrc,startMs:1000,endMs:3000});});
test('rejects a player switched while discovering manifests',async()=>{const v={currentSrc:'blob:a',duration:10,isConnected:true};await assert.rejects(clipRequest(v,1,3,async()=>{v.currentSrc='blob:b';return ['https://example.test/a.m3u8'];}));});
test('blob candidates require explicit native selection',async()=>{const v={currentSrc:'blob:a',duration:10,isConnected:true};assert.deepEqual(await clipRequest(v,1,3,async()=>['https://example.test/a.m3u8','https://example.test/b.m3u8']),{urls:['https://example.test/a.m3u8','https://example.test/b.m3u8'],startMs:1000,endMs:3000});});

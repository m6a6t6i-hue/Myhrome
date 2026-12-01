'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),t=require('../src/browser-themes.cjs');
function lum(c){let a=c.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return a[0]*.2126+a[1]*.7152+a[2]*.0722;}
function ratio(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('palette identifiers are allowlisted; classic preserves old defaults',()=>{assert.equal(t.clean('__proto__'),'classic');assert.equal(t.palette('classic',true),null);for(const id of t.ids.slice(1))for(const dark of [true,false]){const p=t.palette(id,dark);assert.ok(ratio(p.text,p.toolbar)>=4.5,id);assert.ok(ratio(p.text,p.raised)>=4.5,id);assert.ok(ratio(p.onAccent,p.accent)>=4.5,id);assert.ok(ratio(p.muted,p.toolbar)>=4.5,id);}});

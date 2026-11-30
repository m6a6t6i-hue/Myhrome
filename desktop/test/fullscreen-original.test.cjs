'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const {originalControls,preferredPlayer}=require('../../shared/fullscreen-original.cjs');
test('fullscreen mode hides only real control chrome and restores previous style and native controls',async()=>{
 const dom=new JSDOM('<div id="movie_player"><video controls></video><div class="ytp-chrome-bottom" style="opacity:.7"></div><div class="ytp-caption-window-container">subtitle</div><div class="video-controls"><video></video></div></div>');
 const d=dom.window.document,p=d.querySelector('#movie_player'),v=p.querySelector('video'),bar=p.querySelector('.ytp-chrome-bottom');
 const controls=originalControls(v,p);
 try{
  controls.useMyhrome();assert.equal(v.controls,false);assert.equal(bar.style.opacity,'0');assert.equal(p.querySelector('.ytp-caption-window-container').style.opacity,'');assert.equal(p.querySelector('.video-controls').style.opacity,'');
  const menu=d.createElement('div');menu.className='ytp-settings-menu';p.append(menu);await Promise.resolve();assert.equal(menu.style.opacity,'0');
  controls.useOriginal();assert.equal(v.controls,true);assert.equal(bar.style.opacity,'0.7');assert.equal(menu.style.opacity,'');
  controls.useMyhrome();controls.destroy();assert.equal(v.controls,true);assert.equal(bar.style.opacity,'0.7');
 }finally{controls.destroy();dom.window.close();}
});
test('isolated video frame offers native controls in original mode but restores the prior state',()=>{
 const dom=new JSDOM('<myhrome-fs><video></video></myhrome-fs><div id="movie_player"><video id="site"></video></div>');
 const d=dom.window.document,p=d.querySelector('myhrome-fs'),v=p.querySelector('video'),controls=originalControls(v,p);
 try{assert.equal(preferredPlayer(d.querySelector('#site')).id,'movie_player');controls.useMyhrome();controls.useOriginal();assert.equal(v.controls,true);controls.useMyhrome();assert.equal(v.controls,false);controls.useOriginal();controls.destroy();assert.equal(v.controls,false);}finally{controls.destroy();dom.window.close();}
});

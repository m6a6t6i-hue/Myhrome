'use strict';
// QA worktree only, restricted to the synthetic local fixture. No production source changes.
const enabled=location.hostname==='127.0.0.1'&&location.port==='18991'&&location.pathname==='/test';
const records={};let active=false;
if(enabled){window.addEventListener('myhrome-qa-start',()=>{active=true;for(const k of Object.keys(records))delete records[k];});window.addEventListener('myhrome-qa-stop',()=>{active=false;if(!Object.keys(records).length)return;document.documentElement.setAttribute('data-scroll-profile-'+(Object.keys(records).some(k=>k.startsWith('media.')||k.startsWith('player.'))?'media':'shield'),JSON.stringify(records));});}
function timed(name,fn){if(!enabled||!active)return fn();const start=performance.now();try{return fn();}finally{const ms=performance.now()-start;const v=records[name]||=( {calls:0,total:0,max:0,over16:0,over50:0} );v.calls++;v.total+=ms;v.max=Math.max(v.max,ms);if(ms>16.7)v.over16++;if(ms>50)v.over50++;}}
module.exports={timed};

"use strict";
// A retired private browsing context cannot be reused. Existing user downloads retain a lease.
function lifecycle({create,cleanup}){
 let current=null;const records=new Map();
 function get(){if(!current){current=create();records.set(current,{refs:0,retired:false});}return current;}
 function sweep(s,r){if(!r.retired||r.refs||r.cleaning)return;r.cleaning=true;Promise.resolve().then(()=>cleanup(s)).catch(()=>{}).finally(()=>records.delete(s));}
 function retain(s){const r=records.get(s);if(!r)return ()=>{};r.refs++;let done=false;return ()=>{if(done)return;done=true;r.refs--;sweep(s,r);};}
 function retire(){if(!current)return;const s=current,r=records.get(s);current=null;r.retired=true;sweep(s,r);}
 return {get,retain,retire};
}
module.exports={lifecycle};

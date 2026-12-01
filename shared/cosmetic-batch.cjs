'use strict';
// A budget applies to one request, never to the entire document. Mark only delivered tokens.
function collectBatch(elements,seen,budget=900){
 const lists={classes:[],ids:[],hrefs:[]},pending={classes:new Set(),ids:new Set(),hrefs:new Set()};
 let more=false;
 outer:for(const e of elements){
  const pairs=[['classes',e.classList||[]],['ids',[e.id]],['hrefs',[e.getAttribute('href')]]];
  for(const [key,values] of pairs)for(const value of values){
   if(!value||value.length>=256||seen[key].has(value)||pending[key].has(value))continue;
   if(budget===0){more=true;break outer;}
   pending[key].add(value);lists[key].push(value);budget--;
  }
 }
 return {lists,more};
}
function commitBatch(seen,lists){for(const [key,values] of Object.entries(lists))for(const value of values)seen[key].add(value);}
module.exports={collectBatch,commitBatch};

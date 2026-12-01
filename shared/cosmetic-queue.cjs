'use strict';
// Traversal budget is for DOM visits, not just novel tokens. Attribute mutations
// queue only their target. New subtrees are traversed lazily, never querySelectorAll.
function createQueue(doc,accept=n=>n.id||n.classList?.length||n.getAttribute('href')){
 const dirty=new Set(),roots=new Set();let walk=null,root=null,visits=0;
 const attached=n=>n&&n.nodeType===1&&n.isConnected;
 function seed(n){if(attached(n))roots.add(n);}
 function mark(n){if(attached(n))dirty.add(n);}
 function mutate(records){for(const r of records){
   if(r.type==='attributes'){if(attached(r.target))dirty.add(r.target);}
   else if(r.type==='childList')for(const n of r.addedNodes)seed(n);
 }if(dirty.size+roots.size>20000){dirty.clear();roots.clear();walk=null;root=null;seed(doc.documentElement);}}
 function pop(set){const n=set.values().next().value;set.delete(n);return n;}
 function nextTree(){
   while(true){if(walk){const n=walk.nextNode();if(n)return n;walk=null;root=null;}
    if(!roots.size)return null;root=pop(roots);if(!attached(root))continue;walk=doc.createTreeWalker(root,1);return root;}
 }
 function take(limit=400,clock=()=>performance.now(),ms=5){
  const out=[],unique=new Set(),start=clock();let work=0;
  while(work<limit&&(work===0||clock()-start<ms)){
   // Alternate mutation targets and initial/subtree traversal to avoid starvation.
   const n=dirty.size&&(work%2===0||!walk&&!roots.size)?pop(dirty):nextTree()||pop(dirty);
   if(!n)break;work++;visits++;
   if(!attached(n)||unique.has(n))continue;unique.add(n);
   if(accept(n))out.push(n);
  }return out;
 }
 return {seed,mark,mutate,take,pending:()=>!!(dirty.size||roots.size||walk),visits:()=>visits,clear(){dirty.clear();roots.clear();walk=null;root=null;}};
}
module.exports={createQueue};

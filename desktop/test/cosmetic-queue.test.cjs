'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{createQueue}=require('../../shared/cosmetic-queue.cjs');
function node(id,children=[]){return {nodeType:1,id,classList:['common'],isConnected:true,children,getAttribute:()=>null};}
const doc={createTreeWalker(root){const stack=[...root.children].reverse();return {nextNode(){const n=stack.pop();if(n)stack.push(...n.children.slice().reverse());return n||null;}}}};
const drain=q=>{let rounds=0;while(q.pending()){q.take(400,()=>0);assert.ok(++rounds<1000);}};
test('10k elements: 30 class mutations never rescan the document',()=>{const links=Array.from({length:10000},(_,i)=>node('link'+i)),root=node('root',links),q=createQueue(doc);q.seed(root);drain(q);const before=q.visits();for(let i=0;i<30;i++){links[0].classList=['changed'+i];q.mutate([{type:'attributes',target:links[0]}]);drain(q);}assert.equal(q.visits()-before,30);});
test('new subtree and href changes are discovered, removed nodes skipped',()=>{const q=createQueue(doc),a=node('a'),b=node('b'),c=node('c',[b]);q.mutate([{type:'attributes',target:a},{type:'attributes',target:a},{type:'childList',addedNodes:[c]}]);assert.deepEqual(q.take(10,()=>0).map(x=>x.id).sort(),['a','b','c']);a.isConnected=false;q.mutate([{type:'attributes',target:a}]);assert.equal(q.pending(),false);});
test('initial traversal respects visit budget',()=>{const q=createQueue(doc);q.seed(node('root',Array.from({length:1000},(_,i)=>node('n'+i))));assert.equal(q.take(40,()=>0).length,40);assert.equal(q.visits(),40);assert.equal(q.pending(),true);});

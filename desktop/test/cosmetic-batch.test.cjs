'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {collectBatch,commitBatch}=require('../../shared/cosmetic-batch.cjs');
const fresh=()=>({classes:new Set(),ids:new Set(),hrefs:new Set()});
const el=(i,href=null)=>({classList:['common','c'+i],id:'id'+i,getAttribute:()=>href});
test('large pages get all cosmetic tokens across bounded batches',()=>{
 const nodes=Array.from({length:2500},(_,i)=>el(i));const seen=fresh();let rounds=0,result;
 do{result=collectBatch(nodes,seen);assert.ok(Object.values(result.lists).flat().length<=900);commitBatch(seen,result.lists);rounds++;assert.ok(rounds<10);}while(result.more);
 assert.equal(seen.classes.size,2501);assert.equal(seen.ids.size,2500);
});
test('failed batches remain retryable and changed hrefs are scanned',()=>{
 const seen=fresh();const nodes=[el(1,'https://example.test/a')];const first=collectBatch(nodes,seen);assert.deepEqual(collectBatch(nodes,seen),first);commitBatch(seen,first.lists);
 const second=collectBatch([el(1,'https://example.test/b')],seen);assert.deepEqual(second.lists.hrefs,['https://example.test/b']);assert.equal(second.lists.ids.length,0);
});

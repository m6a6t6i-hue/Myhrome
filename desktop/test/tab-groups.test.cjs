const test=require("node:test"),assert=require("node:assert/strict"),g=require("../src/tab-groups.cjs");
test("group names reject controls and remain literal",()=>{assert.equal(g.clean("  Łódź & Work  "),"Łódź & Work");assert.equal(g.clean("x\nz"),"");assert.equal(g.clean("x".repeat(41)),"");assert.equal(g.clean(null),"");});
test("stable group order, consistent collapse, no private or pinned grouping",()=>{const tabs=[{id:1,groupName:"A",groupCollapsed:true},{id:2},{id:3,groupName:"B"},{id:4,groupName:"A"},{id:5,pinned:true,groupName:"A"},{id:6,priv:true,groupName:"A"}];assert.deepEqual(g.order(tabs).map(x=>x.id),[5,1,4,2,3,6]);assert.equal(tabs[3].groupCollapsed,true);assert.equal(g.encode(tabs[4]),null);assert.equal(g.encode(tabs[5]),null);});

test("drop creates, joins, moves out and respects pinned/private boundaries",()=>{
 const a={id:1},b={id:2},c={id:3},p={id:4,pinned:true},q={id:5,priv:true};
 let all=[p,a,b,c,q];all=g.drop(all,a,b,"center","Group");assert.equal(a.groupName,"Group 1");assert.equal(b.groupName,a.groupName);
 all=g.drop(all,c,b,"center","Group");assert.equal(c.groupName,a.groupName);
 assert.equal(g.drop(all,p,b,"center","Group"),null);assert.equal(g.drop(all,a,q,"center","Group"),null);
 all=g.drop(all,c,null,"end","Group");assert.equal(c.groupName,"");assert.equal(all.at(-1),c);
 all=g.drop(all,a,b,"after","Group");assert.equal(a.groupName,b.groupName);assert.ok(all.indexOf(a)>all.indexOf(b));
 assert.equal(g.nextName(all,"Group"),"Group 2");
});

test("rename and dissolve affect whole group, preserve members, reject name collisions",()=>{const a={id:1,groupName:"A",groupCollapsed:true},b={id:2,groupName:"A",groupCollapsed:true},c={id:3,groupName:"B"},p={id:4,pinned:true,groupName:"A"};const tabs=[a,b,c,p];assert.equal(g.rename(tabs,"A","B"),false);assert.equal(g.rename(tabs,"A","C"),true);assert.equal(a.groupName,"C");assert.equal(b.groupName,"C");assert.equal(a.groupCollapsed,true);assert.equal(c.groupName,"B");assert.equal(p.groupName,"A");assert.equal(g.ungroup(tabs,"C"),true);assert.equal(tabs.length,4);assert.equal(a.groupName,"");assert.equal(b.groupCollapsed,false);assert.equal(c.groupName,"B");});

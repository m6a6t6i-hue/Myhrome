"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{suggestions}=require("../src/address-suggest.cjs");
test("address suggestions use selected engine and prioritize local prefix matches",()=>{
 const b=[{url:"https://github.com/me",title:"Repo"},{url:"https://example.test/",title:"GitHub news"}],h=[{url:"https://github.com/me",title:"Duplicate"},{url:"https://gitlab.com/",title:"GitLab"}];
 const r=suggestions("git",b,h,"https://www.bing.com/search?q=");
 assert.equal(r[0].url,"https://www.bing.com/search?q=git");assert.equal(r[1].url,"https://github.com/me");assert.equal(r[1].kind,"bookmark");assert.equal(r[2].url,"https://gitlab.com/");assert.equal(r.length,4);
});
test("no suggestions for unsupported schemes; no local history when inputs are empty",()=>{
 assert.deepEqual(suggestions("javascript:alert(1)"),[]);assert.deepEqual(suggestions(""),[]);
 assert.equal(suggestions("github",[],[]).length,1);assert.equal(suggestions("github.com",[],[])[0].kind,"url");
 assert.equal(suggestions("git",[{url:"file:///C:/private",title:"git"}],[]).length,1);
});

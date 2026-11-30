const test=require("node:test"),assert=require("node:assert/strict"),s=require("../src/settings-transfer.cjs");
const engines=[["Bing"],["Google"]],p={theme:"dark",engine:"Google",lowMotion:true};
test("allowlisted values and engine ID independent of index",()=>{assert.deepEqual(s.payload({theme:"dark",engine:1,lowMotion:true,httpsOnly:true,lock:"start"},engines),p);assert.deepEqual(s.apply(p,engines),{theme:"dark",engine:1,lowMotion:true});});
test("reject security fields and malformed settings",()=>{for(const bad of [{...p,httpsOnly:false},{...p,lock:"off"},{...p,engine:"https://evil.test"},{...p,theme:"custom"},{...p,lowMotion:1},null,[]])assert.throws(()=>s.validate(bad));});

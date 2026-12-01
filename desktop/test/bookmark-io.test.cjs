const test=require("node:test"),assert=require("node:assert/strict");
const {parse,merge,serialize}=require("../src/bookmark-io.cjs");
test("import only safe links, decode entities and deduplicate",()=>{
 const b=parse('<DL><DT><A HREF="https://example.com/?a=1&amp;b=2">Zażółć &amp; &#x1F600;</A><A href="javascript:alert(1)">bad</A><A href="https://u:p@example.com">bad</A><A href="https://example.com/?a=1&amp;b=2">duplicate</A></DL>');
 assert.deepEqual(b,[{url:"https://example.com/?a=1&b=2",title:"Zażółć & 😀"}]);
 assert.deepEqual(parse(serialize(b)),b);
 assert.equal(merge(b,b).length,1);
});
test("import never replaces existing entries",()=>{const old=[{url:"https://example.com/",title:"original"}];assert.deepEqual(merge(old,parse('<A HREF="https://example.com">new</A>')),old);});

test("nested bookmark folders round trip",()=>{const source='<DL><p><DT><H3>Work &amp; Tools</H3><DL><p><DT><H3>Docs</H3><DL><p><DT><A HREF="https://example.org/">Example</A></DL><p></DL><p><DT><A HREF="https://example.net/">Root</A></DL><p>';const b=parse(source);assert.deepEqual(b,[{url:"https://example.org/",title:"Example",folder:"Work & Tools/Docs"},{url:"https://example.net/",title:"Root"}]);assert.deepEqual(parse(serialize(b)).sort((a,b)=>a.url.localeCompare(b.url)),b.sort((a,b)=>a.url.localeCompare(b.url)));});

test("local bookmark library retains every entry beyond 1000",()=>{const rows=Array.from({length:1400},(_,i)=>({url:'https://example.test/'+i,title:'Item '+i}));assert.deepEqual(parse(serialize(rows)),rows);assert.equal(merge(rows.slice(0,1000),rows.slice(1000)).length,1400);});

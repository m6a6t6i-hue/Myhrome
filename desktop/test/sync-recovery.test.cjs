const test=require("node:test"),assert=require("node:assert/strict"),{createSync}=require("../src/sync.cjs"),net=require("node:net");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(...hubs){for(let i=0;i<100&&!hubs.every(h=>h.port);i++)await wait(20);assert.ok(hubs.every(h=>h.port));}
test("stop during discovery resolves all callers; same hub can scan again",{timeout:5000},async()=>{const h=createSync({id:"A",name:"A",listenPort:0,onOffer:async()=>false,onLink:()=>{}});try{const p=h.scan(),q=h.scan();assert.equal(p,q);h.stop();assert.deepEqual(await p,[]);const second=h.scan(150);assert.ok(Array.isArray(await second));}finally{h.stop();}});
test("decline, reconnect, lost TCP connection, reconnect again",{timeout:12000},async()=>{let allowed=false,peerLink;const server=createSync({id:"B",name:"B",listenPort:0,onOffer:async()=>allowed,onLink:l=>{peerLink=l;}}),client=createSync({id:"A",name:"A",listenPort:0,onOffer:async()=>false,onLink:()=>{}});try{server.start();client.start();await ready(server,client);const d={id:"B",host:"127.0.0.1",port:server.port};await assert.rejects(client.offer(d,{kind:"web",url:"https://example.test/"}));allowed=true;await assert.rejects(client.offer({...d,id:"wrong"},{kind:"web",url:"https://example.test/"}));const l=await client.offer(d,{kind:"web",url:"https://example.test/"});assert.equal(l.closed,false);const closed=new Promise(r=>l.once("close",r));peerLink.socket.destroy();await closed;assert.equal(l.closed,true);const retry=await client.offer(d,{kind:"web",url:"https://example.test/"});assert.equal(retry.closed,false);retry.close();}finally{client.stop();server.stop();}});
test("stop aborts pending offer without opening tab",{timeout:10000},async()=>{let release,entered,linked=0;const prompt=new Promise(r=>{entered=r;});const server=createSync({id:"B",name:"B",listenPort:0,onOffer:()=>{entered();return new Promise(r=>{release=r;});},onLink:()=>linked++}),client=createSync({id:"A",name:"A",listenPort:0,onOffer:async()=>false,onLink:()=>{}});try{server.start();client.start();await ready(server,client);const pending=client.offer({id:"B",host:"127.0.0.1",port:server.port},{kind:"web",url:"https://example.test/"});const rejected=assert.rejects(pending);await prompt;server.stop();await rejected;release(true);await wait(50);assert.equal(linked,0);}finally{release?.(false);client.stop();server.stop();}});

test("negotiated heartbeat keeps live link alive and detects silent peer", {timeout:10000},async()=>{
 let peer;const opts={listenPort:0,heartbeatInterval:40,heartbeatDeadline:250};
 const b=createSync({...opts,id:"B",name:"B",onOffer:async()=>true,onLink:l=>{peer=l;}});
 const a=createSync({...opts,id:"A",name:"A",onOffer:async()=>false,onLink:()=>{}});
 try{b.start();await ready(b);const link=await a.offer({id:"B",host:"127.0.0.1",port:b.port},{kind:"note",note:"local"});
 assert.equal(link.liveHeartbeat,true);await wait(400);assert.equal(link.closed,false);
 // Simulate a half-open connection with no traffic arriving at A.
 peer.socket.pause();clearInterval(peer.heartbeatTimer);peer.heartbeatTimer=null;
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("heartbeat did not expire")),2000);link.once("close",()=>{clearTimeout(timer);resolve();});});
 assert.equal(link.closed,true);
 }finally{a.stop();b.stop();}
});
test("legacy peers and library transfers do not enable live heartbeat",{timeout:8000},async()=>{
 const b=createSync({id:"B",name:"B",listenPort:0,heartbeat:false,onOffer:async()=>true,onLink:()=>{}});
 const a=createSync({id:"A",name:"A",listenPort:0,heartbeatInterval:40,heartbeatDeadline:120,onOffer:async()=>false,onLink:()=>{}});
 try{b.start();await ready(b);const link=await a.offer({id:"B",host:"127.0.0.1",port:b.port},{kind:"web",url:"https://example.test/"});
 assert.equal(link.liveHeartbeat,false);await wait(300);assert.equal(link.closed,false);link.close();
 }finally{a.stop();b.stop();}
});

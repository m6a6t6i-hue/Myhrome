'use strict';
// Tab sync with other Myhrome apps in the same local network.
// Discovery: UDP broadcast on 47811. Link: TCP (47812 or any free port), one connection per synced tab.
// Every link is encrypted: P-256 ECDH, HKDF-SHA256, AES-256-GCM. The receiving device asks its user every time.
const dgram = require('node:dgram'),
  net = require('node:net'),
  crypto = require('node:crypto'),
  os = require('node:os'),
  { EventEmitter } = require('node:events');

const pairing=require('./pairing.cjs');
const DISCOVERY = 47811,
  PORT = 47812,
  MAX_FRAME = 48 * 1024 * 1024,
  HELLO_MAX = 4096,
  MAX_CONNECTIONS = 40,
  MAX_PENDING = 4,
  INFO = Buffer.from('myhrome-sync-1');

// Frames are collected without re-copying the whole buffer on every chunk.
// limit() is checked per frame: before the handshake only a small hello is accepted.
function frames(socket, onFrame, limit = () => MAX_FRAME) {
  let chunks = [], total = 0, need = -1;
  const take = (n) => {
    const out = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, total);
    const head = out.subarray(0, n), rest = out.subarray(n);
    chunks = rest.length ? [rest] : [];
    total = rest.length;
    return head;
  };
  socket.on('data', (chunk) => {
    chunks.push(chunk);
    total += chunk.length;
    while (true) {
      if (need < 0) {
        if (total < 4) break;
        need = take(4).readUInt32BE(0);
        if (need > limit()) return socket.destroy(Error('frame too large'));
      }
      if (total < need) break;
      const body = Buffer.from(take(need));
      need = -1;
      onFrame(body);
      if (socket.destroyed) return;
    }
  });
}
function writeFrame(socket, body) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  socket.write(Buffer.concat([head, body]));
}
function keyFor(secret, a, b) {
  return Buffer.from(crypto.hkdfSync('sha256', secret, Buffer.concat([a, b]), INFO, 32));
}
function seal(key, obj) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(Buffer.from(JSON.stringify(obj), 'utf8')), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]);
}
function open(key, frame) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, frame.subarray(0, 12));
  d.setAuthTag(frame.subarray(frame.length - 16));
  return JSON.parse(Buffer.concat([d.update(frame.subarray(12, frame.length - 16)), d.final()]).toString('utf8'));
}

class Link extends EventEmitter {
  constructor(socket, key, peer, linkId) {
    super();
    this.socket = socket;
    this.key = key;
    this.peer = peer;
    this.id = linkId;
    this.closed = false;
    this.authenticatedLive=false;
    this.liveHeartbeat=false;
    this.heartbeatTimer=null;
    this.lastReceive=0;
  }
  verificationCode(){return require('./library-sync.cjs').code(this.key,this.id);}
  pairSecret(){return require('./pairing.cjs').derive(this.key,this.id);}
  pairProof(secret,role,c){return require('./pairing.cjs').proof(secret,this.key,this.id,role,c);}
  liveProof(secret,role){return pairing.liveProof(secret,this.key,this.id,role);}
  send(msg) {
    if (this.closed) return;
    try {
      writeFrame(this.socket, seal(this.key, { ...msg, link: this.id }));
    } catch {this.close(false);}
  }
  startHeartbeat(interval,deadline){
    if(this.closed||!this.peer.heartbeat||this.heartbeatTimer)return;
    this.liveHeartbeat=true;this.lastReceive=performance.now();
    this.heartbeatTimer=setInterval(()=>{
      if(this.closed)return;
      if(performance.now()-this.lastReceive>=deadline){this.close(false);return;}
      this.send({t:'live-ping'});
    },interval);this.heartbeatTimer.unref?.();
  }
  receive(msg){
    if(this.closed)return;
    if(!msg||msg.link!==this.id){this.close(false);return;}
    this.lastReceive=performance.now();
    if(this.liveHeartbeat&&msg.t==='live-ping'){this.send({t:'live-pong'});return;}
    if(this.liveHeartbeat&&msg.t==='live-pong')return;
    this.emit('message',msg);
  }
  close(notify = true) {
    if (this.closed) return;
    if (notify) this.send({ t: 'end' });
    this.closed = true;
    clearInterval(this.heartbeatTimer);this.heartbeatTimer=null;
    if(!notify){this.socket.destroy();this.emit('close');return;}
    try {
      this.socket.end();
      setTimeout(() => this.socket.destroy(), 500);
    } catch {}
    this.emit('close');
  }
}

// One encrypted session over a socket: hello exchange, then sealed JSON messages.
function handshake(socket, me, initiator) {
  return new Promise((resolve, reject) => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const mine = publicKey.export({ type: 'spki', format: 'der' });
    let key = null,
      peer = null;
    const queue = [];
    const timer = setTimeout(() => {
      socket.destroy();
      reject(Error('timeout'));
    }, 10000);
    const hello = () => writeFrame(socket, Buffer.from(JSON.stringify({ t: 'hello', v: 1, id: me.id, name: me.name, platform: me.platform, heartbeat: me.heartbeat, pub: mine.toString('base64') })));
    frames(socket, (frame) => {
      if (!key) {
        try {
          const h = JSON.parse(frame.toString('utf8'));
          if (h.t !== 'hello' || h.v!==1 || !pairing.validId(h.id) || typeof h.pub !== 'string' || h.pub.length>1024) throw Error('bad hello');
          const theirs = Buffer.from(h.pub, 'base64');
          const secret = crypto.diffieHellman({ privateKey, publicKey: crypto.createPublicKey({ key: theirs, format: 'der', type: 'spki' }) });
          key = initiator ? keyFor(secret, mine, theirs) : keyFor(secret, theirs, mine);
          peer = { id: String(h.id || ''), name: String(h.name || 'Myhrome').slice(0, 60), platform: String(h.platform || ''), heartbeat:h.heartbeat===true };
          if (!initiator) hello();
          clearTimeout(timer);
          resolve({ key, peer, next: (cb) => (queue.length ? queue.splice(0).forEach(cb) : null, (queue.cb = cb)) });
        } catch (e) {
          socket.destroy();
          reject(e);
        }
        return;
      }
      let msg;
      try {
        msg = open(key, frame);
      } catch {
        return socket.destroy();
      }
      if (queue.cb) queue.cb(msg);
      else if(queue.length<8)queue.push(msg);else socket.destroy();
    }, () => (key ? MAX_FRAME : HELLO_MAX));
    socket.on('error', () => {});
    socket.on('close', () => {
      clearTimeout(timer);
      reject(Error('closed'));
    });
    if (initiator) hello();
  });
}

function broadcastAddresses() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal || !a.netmask) continue;
      const ip = a.address.split('.').map(Number),
        mask = a.netmask.split('.').map(Number);
      out.add(ip.map((x, i) => (x & mask[i]) | (~mask[i] & 255)).join('.'));
    }
  return [...out];
}

function createSync({ id, name, platform = 'windows', onOffer, onLink, liveSecret=()=>null, listenPort=PORT, heartbeat=true, heartbeatInterval=15000, heartbeatDeadline=90000, log = () => {} }) {
  const me = { id, name, platform, heartbeat };
  let udp,
    server,
    port = 0;
  const found = new Map();
  let scanning = null, cancelScan = null;
  const sockets=new Set();
  function track(socket){socket.setKeepAlive(true,30000);sockets.add(socket);socket.once('close',()=>sockets.delete(socket));return socket;}

  function start() {
    if (udp) return;
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', (e) => log('sync udp', e.message));
    udp.on('message', (buf, rinfo) => {
      let m;
      try {
        m = JSON.parse(buf.toString('utf8'));
      } catch {
        return;
      }
      if (!m || m.myhrome !== 1 || m.id === id || !pairing.validId(m.id)) return;
      if (m.t === 'who' && port) {
        const reply = Buffer.from(JSON.stringify({ myhrome: 1, t: 'here', id, name, platform, port }));
        udp.send(reply, rinfo.port, rinfo.address);
      } else if (m.t === 'here' && scanning && Number.isInteger(m.port) && m.port>0 && m.port<=65535 && (found.has(m.id)||found.size<128))
        found.set(m.id, { id: String(m.id), name: String(m.name || 'Myhrome').slice(0, 60), platform: String(m.platform || ''), host: rinfo.address, port: m.port });
    });
    udp.bind(DISCOVERY, () => {
      try {
        udp.setBroadcast(true);
      } catch {}
    });
    const listener=net.createServer(socket=>incoming(track(socket)));listener.maxConnections=MAX_CONNECTIONS;server=listener;
    listener.on('error',e=>{if(server!==listener)return;if(e.code==='EADDRINUSE'&&!port)listener.listen(0);else log('sync tcp',e.message);});
    listener.on('listening',()=>{if(server===listener)port=listener.address().port;else listener.close();});
    listener.listen(listenPort);
  }

  function scan(ms = 1600) {
    start();
    if(scanning)return scanning;
    found.clear();
    const ask=Buffer.from(JSON.stringify({myhrome:1,t:'who',id})),socket=udp;
    let timers=[],resolveScan;
    const promise=new Promise(resolve=>{resolveScan=resolve;});
    scanning=promise;
    const finish=(result)=>{if(scanning!==promise)return;for(const timer of timers)clearTimeout(timer);scanning=null;cancelScan=null;resolveScan(result);};
    cancelScan=()=>finish([]);
    const shout=()=>{if(udp!==socket||scanning!==promise)return;for(const addr of broadcastAddresses())try{socket.send(ask,DISCOVERY,addr,()=>{});}catch{}};
    shout();
    timers=[setTimeout(shout,450),setTimeout(shout,1000),setTimeout(()=>finish([...found.values()]),ms)];
    return promise;
  }

  let pending = 0;
  async function incoming(socket) {
    // Connections that are not an accepted link yet: few at a time, so nobody on the network can flood memory or dialogs.
    if (pending >= MAX_PENDING) return socket.destroy();
    pending++;
    let released = false;
    const release = () => { if (!released) { released = true; pending--; } };
    socket.once('close', release);
    socket.setNoDelay(true);
    let s;
    try {
      s = await handshake(socket, me, false);
    } catch {
      return;
    }
    let pre=null,offering=false,authTimer=setTimeout(()=>socket.destroy(),15000);
    socket.once('close',()=>clearTimeout(authTimer));
    s.next(async msg=>{
      if(s.link){s.link.receive(msg);return;}
      if(offering)return socket.destroy();
      try{
        if(msg.t==='live-auth'){
          if(pre||typeof msg.link!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(msg.link))throw Error('bad auth');
          const secret=liveSecret(s.peer);
          if(!pairing.validSecret(secret))throw Error('not paired');
          const link=new Link(socket,s.key,s.peer,msg.link);
          if(!pairing.verify(msg.proof,link.liveProof(secret,'sender')))throw Error('authentication');
          pre={link,secret};link.authenticatedLive=true;link.send({t:'live-auth-ok',proof:link.liveProof(secret,'receiver')});return;
        }
        if(msg.t!=='offer')throw Error('bad offer');
        offering=true;clearTimeout(authTimer);
        if(typeof msg.link!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(msg.link))throw Error('bad link');
        const linkId=msg.link;
        const link=pre?pre.link:new Link(socket,s.key,s.peer,linkId);
        if(pre&&(linkId!==link.id||!['web','note'].includes(msg.kind)||liveSecret(s.peer)!==pre.secret))throw Error('bad paired offer');
        s.link=link;socket.once('close',()=>link.close(false));
        const approvalTimeout=setTimeout(()=>link.close(false),60000);const clearApproval=()=>clearTimeout(approvalTimeout);link.once('close',clearApproval);
        let ok=false;try{ok=await onOffer(msg,s.peer,link);}catch{}finally{clearApproval();link.removeListener('close',clearApproval);}
        if(!ok||link.closed||(pre&&liveSecret(s.peer)!==pre.secret)){link.send({t:'reject'});link.close(false);return;}
        link.send({t:'accept'});release();wire(link,msg.kind);onLink(link,msg);
      }catch{socket.destroy();}
    });
  }

  function wire(link,kind) {
    if(heartbeat&&['web','note'].includes(kind))link.startHeartbeat(heartbeatInterval,heartbeatDeadline);
    link.on('message', (m) => {
      if (m.t === 'end') link.close(false);
    });
    link.socket.on('close', () => link.close(false));
    link.socket.on('error', () => link.close(false));
  }

  // Offer a tab to a device; resolves with the live link once the other user accepts.
  function offer(device, payload, verify, pairedSecret) {
    if(pairedSecret!==undefined&&(!pairing.validSecret(pairedSecret)||!['web','note'].includes(payload.kind)))return Promise.reject(Error('authentication'));
    start();
    return new Promise((resolve, reject) => {
      const socket = track(net.connect({ host: device.host, port: device.port, timeout: 8000 }));
      socket.setNoDelay(true);
      socket.on('timeout', () => socket.destroy(Error('timeout')));
      socket.once('error', (e) => reject(e));
      socket.once('connect', async () => {
        socket.setTimeout(0);
        let s;
        try {
          s = await handshake(socket, me, true);
        } catch (e) {
          return reject(e);
        }
        const linkId = crypto.randomUUID();
        const link = new Link(socket, s.key, s.peer, linkId);
        let settled=false,confirmed=Promise.resolve(true),authPending=pairedSecret!==undefined;
        if(s.peer.id!==device.id){link.close(false);reject(Error('authentication'));return;}
        const wait = setTimeout(() => {
          if (!settled) {
            settled = true;
            link.close();
            reject(Error('no answer'));
          }
        }, 60000);
        s.next(async (msg) => {
          if (!settled) {
            if(authPending){
              if(msg.t!=='live-auth-ok'||msg.link!==link.id||liveSecret(s.peer)!==pairedSecret||!pairing.verify(msg.proof,link.liveProof(pairedSecret,'receiver'))){settled=true;clearTimeout(wait);link.close(false);reject(Error('authentication'));return;}
              authPending=false;link.authenticatedLive=true;link.send({t:'offer',...payload});if(verify)confirmed=Promise.resolve().then(()=>verify(link)).catch(()=>false);return;
            }
            if(msg.link!==link.id){settled=true;clearTimeout(wait);link.close(false);reject(Error('authentication'));return;}
            if (msg.t === 'accept') {
              settled = true;
              clearTimeout(wait);
              wire(link,payload.kind);
              if(await confirmed&&!link.closed)resolve(link);else{link.close();reject(Error('rejected'));}
            } else if (msg.t === 'reject') {
              settled = true;
              clearTimeout(wait);
              link.close(false);
              reject(Error('rejected'));
            }
            return;
          }
          link.receive(msg);
        });
        socket.once('close', () => {
          if (!settled) {
            settled = true;
            clearTimeout(wait);
            reject(Error('closed'));
          }
        });
        if(authPending)link.send({t:'live-auth',proof:link.liveProof(pairedSecret,'sender')});else{link.send({t:'offer',...payload});if(verify)confirmed=Promise.resolve().then(()=>verify(link)).catch(()=>false);}
      });
    });
  }

  function stop() {
    cancelScan?.();found.clear();
    for(const socket of sockets)socket.destroy();sockets.clear();
    try {
      udp?.close();
    } catch {}
    try {
      server?.close();
    } catch {}
    udp = server = null;
    port = 0;
  }
  return { start, scan, offer, stop, get port() {
    return port;
  } };
}
module.exports = { createSync, broadcastAddresses, frames, HELLO_MAX };

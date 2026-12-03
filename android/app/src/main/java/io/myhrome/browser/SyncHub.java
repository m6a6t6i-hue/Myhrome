package io.myhrome.browser;

import android.content.Context;
import android.net.wifi.WifiManager;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/**
 * Tab sync with other Myhrome apps in the same local network (the same protocol as desktop/src/sync.cjs).
 * Discovery: UDP broadcast on 47811. Link: one TCP connection per synced tab, encrypted with
 * P-256 ECDH, HKDF-SHA256 and AES-256-GCM. The receiving device asks its user every time.
 * Callbacks run on network threads; the activity moves them to the UI thread.
 */
final class SyncHub {
    static final int DISCOVERY = 47811, PORT = 47812, MAX_FRAME = 48 * 1024 * 1024, HELLO_MAX = 4096, MAX_PENDING = 2;
    private final java.util.concurrent.atomic.AtomicInteger pending=new java.util.concurrent.atomic.AtomicInteger();
    static final byte[] INFO = "myhrome-sync-1".getBytes(StandardCharsets.UTF_8);

    static final class Device { String id, name, platform, host; int port; }
    static final class Peer { String id = "", name = "Myhrome", platform = ""; boolean heartbeat; }
    interface Answer { void accept(boolean yes); }
    interface Host {
        String liveSecret(Peer peer);
        void offered(JSONObject offer, Peer peer, String code, boolean authenticatedLive, Answer answer);
        void linked(Link link, JSONObject offer);
    }
    interface Listener { void message(JSONObject m); void closed(); }
    interface Result<T> { void done(T value, String error); }
    interface Verify { void verify(Link link, Answer answer); }

    final Context context;
    final String id, name;
    final Host host;
    private DatagramSocket udp;
    private ServerSocket server;
    private volatile int port;
    private WifiManager.MulticastLock lock;
    private final Map<String, Device> found = Collections.synchronizedMap(new LinkedHashMap<>());
    private volatile boolean scanning, running;
    private volatile long generation;
    private final java.util.Set<Socket> sockets=java.util.concurrent.ConcurrentHashMap.newKeySet();
    private synchronized boolean track(Socket socket,long epoch){if(!running||generation!=epoch){try{socket.close();}catch(Exception ignored){}return false;}sockets.add(socket);return true;}
    private void closeSocket(Socket socket){sockets.remove(socket);try{socket.close();}catch(Exception ignored){}}
    private final SecureRandom random = new SecureRandom();

    SyncHub(Context context, String id, String name, Host host) {
        this.context = context.getApplicationContext();
        this.id = id;
        this.name = name;
        this.host = host;
    }

    synchronized void start() {
        if (running) return;
        running = true;final long epoch=++generation;
        try {
            WifiManager wifi = (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) { lock = wifi.createMulticastLock("myhrome-sync"); lock.setReferenceCounted(false); lock.acquire(); }
        } catch (Exception ignored) {}
        thread("sync-udp", () -> {
            try {
                DatagramSocket s = new DatagramSocket(null);
                s.setReuseAddress(true);
                s.setBroadcast(true);
                s.bind(new InetSocketAddress(DISCOVERY));
                synchronized(SyncHub.this){if(!running||generation!=epoch){s.close();return;}udp=s;}
                byte[] buf = new byte[2048];
                while (running && generation==epoch) {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    s.receive(p);
                    JSONObject m;
                    try { m = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8)); } catch (Exception e) { continue; }
                    if (m.optInt("myhrome") != 1 || id.equals(m.optString("id")) || !Pairing.validId(m.optString("id"))) continue;
                    if ("who".equals(m.optString("t")) && port > 0) {
                        JSONObject r = new JSONObject();
                        r.put("myhrome", 1); r.put("t", "here"); r.put("id", id); r.put("name", name); r.put("platform", "android"); r.put("port", port);
                        byte[] out = r.toString().getBytes(StandardCharsets.UTF_8);
                        s.send(new DatagramPacket(out, out.length, p.getAddress(), p.getPort()));
                    } else if ("here".equals(m.optString("t")) && scanning && m.optInt("port") > 0 && m.optInt("port")<=65535) {
                        Device d = new Device();
                        d.id = m.optString("id"); d.name = cut(m.optString("name", "Myhrome"), 60); d.platform = m.optString("platform"); d.host = p.getAddress().getHostAddress(); d.port = m.optInt("port");
                        synchronized(found){if(found.containsKey(d.id)||found.size()<128)found.put(d.id,d);}
                    }
                }
            } catch (Exception e) { android.util.Log.w("MyhromeSync", "udp", e); }
        });
        thread("sync-tcp", () -> {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                try { s.bind(new InetSocketAddress(PORT)); } catch (IOException busy) { s.close();s = new ServerSocket(0); }
                synchronized(SyncHub.this){if(!running||generation!=epoch){s.close();return;}server=s;port=s.getLocalPort();}
                while (running) {
                    Socket c = s.accept();
                    // Connections that are not an accepted link yet: few at a time, so nobody on the network can flood memory or dialogs.
                    if(pending.incrementAndGet()>MAX_PENDING){pending.decrementAndGet();try{c.close();}catch(Exception ignored){}continue;}
                    if(track(c,epoch))thread("sync-in", () -> {boolean[] released={false};Runnable release=()->{if(!released[0]){released[0]=true;pending.decrementAndGet();}};try{incoming(c,release);}finally{release.run();}});else pending.decrementAndGet();
                }
            } catch (Exception e) { android.util.Log.w("MyhromeSync", "tcp", e); }
        });
    }

    synchronized void stop() {
        running = false;generation++;
        for(Socket socket:sockets)closeSocket(socket);
        scanning=false;found.clear();List<Result<List<Device>>> cancelled=new ArrayList<>(scanWaiters);scanWaiters.clear();
        try { if (udp != null) udp.close(); } catch (Exception ignored) {}
        try { if (server != null) server.close(); } catch (Exception ignored) {}
        try { if (lock != null && lock.isHeld()) lock.release(); } catch (Exception ignored) {}
        udp = null; server = null; port = 0;
        for(Result<List<Device>> waiter:cancelled)try{waiter.done(new ArrayList<>(),"stopped");}catch(Exception ignored){}
    }

    /** Looks for other Myhrome apps for about 1.6 s. */
    private final List<Result<List<Device>>> scanWaiters=new ArrayList<>();
    synchronized void scan(Result<List<Device>> result) {
        start();scanWaiters.add(result);if(scanning)return;scanning=true;found.clear();final long epoch=generation;
        thread("sync-scan", () -> {
            try {
                JSONObject ask = new JSONObject();
                ask.put("myhrome", 1); ask.put("t", "who"); ask.put("id", id);
                byte[] out = ask.toString().getBytes(StandardCharsets.UTF_8);
                for (int round = 0; round < 3; round++) {
                    if(!running||generation!=epoch)return;DatagramSocket s = udp;
                    if (s != null) for (InetAddress a : broadcasts()) try { s.send(new DatagramPacket(out, out.length, a, DISCOVERY)); } catch (Exception ignored) {}
                    Thread.sleep(round == 2 ? 700 : 450);
                }
            } catch (Exception ignored) {}
            List<Result<List<Device>>> waiters;List<Device> snapshot;
            synchronized(SyncHub.this){if(generation!=epoch||!running)return;scanning=false;synchronized(found){snapshot=new ArrayList<>(found.values());}waiters=new ArrayList<>(scanWaiters);scanWaiters.clear();}
            for(Result<List<Device>> waiter:waiters)try{waiter.done(new ArrayList<>(snapshot),null);}catch(Exception ignored){}
        });
    }

    static List<InetAddress> broadcasts() {
        LinkedHashSet<InetAddress> out = new LinkedHashSet<>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) out.add(a.getBroadcast());
            }
        } catch (Exception ignored) {}
        try { out.add(InetAddress.getByName("255.255.255.255")); } catch (Exception ignored) {}
        return new ArrayList<>(out);
    }

    /** Offers a tab to a device; done(link) once the other user accepts. */
    void offer(Device d, JSONObject payload, Result<Link> result){offer(d,payload,null,result);}
    void offer(Device d, JSONObject payload, Verify verify, Result<Link> result){offer(d,payload,verify,null,result);}
    void offer(Device d, JSONObject payload, Verify verify,String pairedSecret,Result<Link> result) {
        final long epoch;synchronized(this){start();epoch=generation;}
        thread("sync-out", () -> {
            Socket s = new Socket();Link allocated=null;if(!track(s,epoch)){result.done(null,"stopped");return;}
            try {
                s.connect(new InetSocketAddress(d.host, d.port), 8000);
                s.setTcpNoDelay(true);s.setKeepAlive(true);s.setSoTimeout(10000);
                Session session = handshake(s, true);if(!d.id.equals(session.peer.id))throw new IOException("Authentication");s.setSoTimeout(0);
                Link link = new Link(s, session, UUID.randomUUID().toString());allocated=link;
                if(pairedSecret!=null){
                    if(!d.id.equals(session.peer.id)||!Pairing.validSecret(pairedSecret)||!("web".equals(payload.optString("kind"))||"note".equals(payload.optString("kind"))))throw new IOException("Authentication");
                    s.setSoTimeout(15000);link.send(new JSONObject().put("t","live-auth").put("proof",link.liveProof(pairedSecret,"sender")));
                    JSONObject proof=link.read();if(!pairedSecret.equals(host.liveSecret(session.peer))||!"live-auth-ok".equals(proof.optString("t"))||!link.id.equals(proof.optString("link"))||!Pairing.verify(proof.optString("proof"),link.liveProof(pairedSecret,"receiver")))throw new IOException("Authentication");
                    link.authenticatedLive=true;s.setSoTimeout(0);
                }
                payload.put("t", "offer");
                link.send(payload);
                if(verify!=null){CountDownLatch wait=new CountDownLatch(1);AtomicBoolean ok=new AtomicBoolean();verify.verify(link,yes->{ok.set(yes);wait.countDown();});if(!wait.await(60,TimeUnit.SECONDS)||!ok.get()){link.close(true);result.done(null,"rejected");return;}}
                s.setSoTimeout(60000);
                JSONObject answer = link.read();
                s.setSoTimeout(0);
                if (answer == null || !"accept".equals(answer.optString("t"))||!link.id.equals(answer.optString("link"))) {
                    link.close(false);
                    result.done(null, answer != null && "reject".equals(answer.optString("t")) ? "rejected" : "closed");
                    return;
                }
                link.liveHeartbeat=session.peer.heartbeat&&("web".equals(payload.optString("kind"))||"note".equals(payload.optString("kind")));
                result.done(link, null);
            } catch (Exception e) {
                if(allocated!=null)allocated.close(false);
                closeSocket(s);
                result.done(null, "connect");
            }
        });
    }

    private void incoming(Socket s,Runnable release) {
        Link allocated=null;
        try {
            s.setTcpNoDelay(true);s.setKeepAlive(true);
            s.setSoTimeout(15000);
            Session session = handshake(s, false);
            JSONObject offer=session.open(readFrame(session.in));String id=offer.optString("link");if(!id.matches("[A-Za-z0-9_-]{1,64}"))throw new IOException("bad link");
            Link link=new Link(s,session,id);allocated=link;String pairedSecret=null;
            if("live-auth".equals(offer.optString("t"))){
                if(!id.matches("[A-Za-z0-9_-]{1,64}")||!id.equals(offer.optString("link")))throw new IOException("Authentication");
                pairedSecret=host.liveSecret(session.peer);if(!Pairing.validSecret(pairedSecret)||!Pairing.verify(offer.optString("proof"),link.liveProof(pairedSecret,"sender")))throw new IOException("Authentication");
                link.authenticatedLive=true;link.send(new JSONObject().put("t","live-auth-ok").put("proof",link.liveProof(pairedSecret,"receiver")));
                offer=link.read();if(!id.equals(offer.optString("link"))||!("web".equals(offer.optString("kind"))||"note".equals(offer.optString("kind")))||!pairedSecret.equals(host.liveSecret(session.peer)))throw new IOException("Authentication");
            }
            s.setSoTimeout(0);
            if(!"offer".equals(offer.optString("t"))){link.close(false);return;}
            CountDownLatch wait = new CountDownLatch(1);
            AtomicBoolean yes = new AtomicBoolean();
            host.offered(offer, session.peer, link.verificationCode(),link.authenticatedLive, ok -> { yes.set(ok); wait.countDown(); });
            if (!wait.await(60, TimeUnit.SECONDS) || s.isClosed() || !yes.get()||(pairedSecret!=null&&!pairedSecret.equals(host.liveSecret(session.peer)))) {
                JSONObject r = new JSONObject(); r.put("t", "reject"); link.send(r);
                link.close(false);
                return;
            }
            JSONObject r = new JSONObject(); r.put("t", "accept"); link.send(r);release.run();
            link.liveHeartbeat=session.peer.heartbeat&&("web".equals(offer.optString("kind"))||"note".equals(offer.optString("kind")));
            host.linked(link, offer);
        } catch (Exception e) {
            if(allocated!=null)allocated.close(false);
            closeSocket(s);
        }
    }

    // ---- one encrypted session ----
    final class Session {
        DataInputStream in; DataOutputStream out; SecretKeySpec key; Peer peer = new Peer();
        byte[] seal(JSONObject m) throws Exception {
            byte[] iv = new byte[12]; random.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] body = c.doFinal(m.toString().getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[12 + body.length];
            System.arraycopy(iv, 0, out, 0, 12); System.arraycopy(body, 0, out, 12, body.length);
            return out;
        }
        JSONObject open(byte[] frame) throws Exception {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, frame, 0, 12));
            return new JSONObject(new String(c.doFinal(frame, 12, frame.length - 12), StandardCharsets.UTF_8));
        }
    }

    private Session handshake(Socket s, boolean initiator) throws Exception {
        Session session = new Session();
        session.in = new DataInputStream(new java.io.BufferedInputStream(s.getInputStream(), 65536));
        session.out = new DataOutputStream(new java.io.BufferedOutputStream(s.getOutputStream(), 65536));
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair pair = g.generateKeyPair();
        byte[] mine = pair.getPublic().getEncoded();
        JSONObject hello = new JSONObject();
        hello.put("t", "hello"); hello.put("v", 1); hello.put("id", id); hello.put("name", name); hello.put("platform", "android");hello.put("heartbeat",true);
        hello.put("pub", Base64.getEncoder().encodeToString(mine));
        if (initiator) writeFrame(session.out, hello.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject theirsHello = new JSONObject(new String(readFrame(session.in,HELLO_MAX), StandardCharsets.UTF_8));
        if (!"hello".equals(theirsHello.optString("t"))||theirsHello.optInt("v")!=1||!Pairing.validId(theirsHello.optString("id"))||theirsHello.optString("pub").length()>1024) throw new IOException("bad hello");
        byte[] theirs = Base64.getDecoder().decode(theirsHello.getString("pub"));
        session.peer.id = theirsHello.optString("id");
        session.peer.name = cut(theirsHello.optString("name", "Myhrome"), 60);
        session.peer.platform = theirsHello.optString("platform");session.peer.heartbeat=theirsHello.optBoolean("heartbeat",false);
        if (!initiator) writeFrame(session.out, hello.toString().getBytes(StandardCharsets.UTF_8));
        PublicKey other = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(theirs));
        KeyAgreement ka = KeyAgreement.getInstance("ECDH");
        ka.init(pair.getPrivate());
        ka.doPhase(other, true);
        byte[] secret = ka.generateSecret();
        byte[] salt = initiator ? concat(mine, theirs) : concat(theirs, mine);
        session.key = new SecretKeySpec(hkdf(secret, salt, INFO), "AES");
        return session;
    }

    static byte[] hkdf(byte[] ikm, byte[] salt, byte[] info) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt, "HmacSHA256"));
        byte[] prk = mac.doFinal(ikm);
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        mac.update(info);
        mac.update((byte) 1);
        return mac.doFinal();
    }
    static byte[] concat(byte[] a, byte[] b) { byte[] o = new byte[a.length + b.length]; System.arraycopy(a, 0, o, 0, a.length); System.arraycopy(b, 0, o, a.length, b.length); return o; }
    static byte[] readFrame(DataInputStream in) throws IOException { return readFrame(in, MAX_FRAME); }
    static byte[] readFrame(DataInputStream in,int limit) throws IOException {
        int n = in.readInt();
        if (n < 0 || n > limit) throw new IOException("frame");
        byte[] b = new byte[n]; in.readFully(b); return b;
    }
    static void writeFrame(DataOutputStream out, byte[] body) throws IOException {
        synchronized (out) { out.writeInt(body.length); out.write(body); out.flush(); }
    }
    static String cut(String s, int n) { return s == null ? "" : s.length() > n ? s.substring(0, n) : s; }
    static void thread(String name, Runnable r) { Thread t = new Thread(r, name); t.setDaemon(true); t.start(); }

    /** A live synced tab with one device. */
    final class Link {
        final Socket socket; final Session session; final String id; final Peer peer;
        private volatile boolean closed; private Listener listener;volatile boolean authenticatedLive,liveHeartbeat;
        private volatile long lastReceive;
        private volatile Thread heartbeatThread;
        private final java.util.concurrent.ExecutorService sender = java.util.concurrent.Executors.newSingleThreadExecutor();
        Link(Socket socket, Session session, String id) { this.socket = socket; this.session = session; this.id = id; this.peer = session.peer; }
        String verificationCode()throws Exception{return LibrarySync.code(session.key.getEncoded(),id);}
        String pairSecret()throws Exception{return Pairing.derive(session.key.getEncoded(),id);}
        String pairProof(String secret,String role,JSONObject c)throws Exception{return Pairing.proof(secret,session.key.getEncoded(),id,role,c);}
        String liveProof(String secret,String role)throws Exception{return Pairing.liveProof(secret,session.key.getEncoded(),id,role);}
        JSONObject read() throws Exception { return session.open(readFrame(session.in)); }
        void send(JSONObject m) {
            if (closed) return;
            try {
                sender.execute(() -> {
                    try { m.put("link", id); writeFrame(session.out, session.seal(m)); } catch (Exception e) { close(false); }
                });
            } catch (Exception ignored) {}
        }
        /** Starts delivering messages; closed() comes once, when either side ends the link. */
        void listen(Listener l) {
            synchronized(this){if(closed){l.closed();return;}if(listener!=null)throw new IllegalStateException("Listener already attached");listener=l;}
            if(liveHeartbeat){lastReceive=android.os.SystemClock.elapsedRealtime();Thread monitor=new Thread(()->{
                try{while(!closed){Thread.sleep(15000);if(closed)return;if(android.os.SystemClock.elapsedRealtime()-lastReceive>=90000){close(false);return;}send(new JSONObject().put("t","live-ping"));}}catch(InterruptedException ignored){}catch(Exception e){close(false);}
            },"sync-heartbeat");monitor.setDaemon(true);heartbeatThread=monitor;monitor.start();}
            thread("sync-link", () -> {
                try {
                    while (!closed) {
                        JSONObject m = read();
                        if(!id.equals(m.optString("link")))break;
                        lastReceive=android.os.SystemClock.elapsedRealtime();
                        if ("end".equals(m.optString("t"))) break;
                        if(liveHeartbeat&&"live-ping".equals(m.optString("t"))){send(new JSONObject().put("t","live-pong"));continue;}
                        if(liveHeartbeat&&"live-pong".equals(m.optString("t")))continue;
                        l.message(m);
                    }
                } catch (EOFException ignored) {
                } catch (Exception e) { android.util.Log.w("MyhromeSync", "link", e); }
                close(false);
            });
        }
        void close(boolean notify) {
            Listener l; synchronized (this) { if (closed) return; closed = true;l=listener; }
            Thread monitor=heartbeatThread;heartbeatThread=null;if(monitor!=null&&monitor!=Thread.currentThread())monitor.interrupt();
            if(!notify){closeSocket(socket);sender.shutdownNow();if(l!=null)l.closed();return;}
            if (l != null) l.closed();
            // A blocked writer must not keep the socket alive indefinitely.
            thread("sync-close",()->{try{Thread.sleep(500);}catch(InterruptedException ignored){}closeSocket(socket);sender.shutdownNow();});
            try {
                sender.execute(() -> {
                    if (notify) try { JSONObject m = new JSONObject(); m.put("t", "end"); m.put("link", id); writeFrame(session.out, session.seal(m)); } catch (Exception ignored) {}
                    closeSocket(socket);
                });
                sender.shutdown();
            } catch (Exception e) { closeSocket(socket); }
        }
        boolean closed() { return closed; }
    }
}

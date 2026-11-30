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
    static final int DISCOVERY = 47811, PORT = 47812, MAX_FRAME = 48 * 1024 * 1024;
    static final byte[] INFO = "myhrome-sync-1".getBytes(StandardCharsets.UTF_8);

    static final class Device { String id, name, platform, host; int port; }
    static final class Peer { String id = "", name = "Myhrome", platform = ""; }
    interface Answer { void accept(boolean yes); }
    interface Host {
        void offered(JSONObject offer, Peer peer, String code, Answer answer);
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
    private final SecureRandom random = new SecureRandom();

    SyncHub(Context context, String id, String name, Host host) {
        this.context = context.getApplicationContext();
        this.id = id;
        this.name = name;
        this.host = host;
    }

    synchronized void start() {
        if (running) return;
        running = true;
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
                udp = s;
                byte[] buf = new byte[2048];
                while (running) {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    s.receive(p);
                    JSONObject m;
                    try { m = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8)); } catch (Exception e) { continue; }
                    if (m.optInt("myhrome") != 1 || id.equals(m.optString("id"))) continue;
                    if ("who".equals(m.optString("t")) && port > 0) {
                        JSONObject r = new JSONObject();
                        r.put("myhrome", 1); r.put("t", "here"); r.put("id", id); r.put("name", name); r.put("platform", "android"); r.put("port", port);
                        byte[] out = r.toString().getBytes(StandardCharsets.UTF_8);
                        s.send(new DatagramPacket(out, out.length, p.getAddress(), p.getPort()));
                    } else if ("here".equals(m.optString("t")) && scanning && m.optInt("port") > 0) {
                        Device d = new Device();
                        d.id = m.optString("id"); d.name = cut(m.optString("name", "Myhrome"), 60); d.platform = m.optString("platform"); d.host = p.getAddress().getHostAddress(); d.port = m.optInt("port");
                        found.put(d.id, d);
                    }
                }
            } catch (Exception e) { android.util.Log.w("MyhromeSync", "udp", e); }
        });
        thread("sync-tcp", () -> {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                try { s.bind(new InetSocketAddress(PORT)); } catch (IOException busy) { s = new ServerSocket(0); }
                server = s;
                port = s.getLocalPort();
                while (running) {
                    Socket c = s.accept();
                    thread("sync-in", () -> incoming(c));
                }
            } catch (Exception e) { android.util.Log.w("MyhromeSync", "tcp", e); }
        });
    }

    synchronized void stop() {
        running = false;
        try { if (udp != null) udp.close(); } catch (Exception ignored) {}
        try { if (server != null) server.close(); } catch (Exception ignored) {}
        try { if (lock != null && lock.isHeld()) lock.release(); } catch (Exception ignored) {}
        udp = null; server = null; port = 0;
    }

    /** Looks for other Myhrome apps for about 1.6 s. */
    void scan(Result<List<Device>> result) {
        start();
        thread("sync-scan", () -> {
            found.clear();
            scanning = true;
            try {
                JSONObject ask = new JSONObject();
                ask.put("myhrome", 1); ask.put("t", "who"); ask.put("id", id);
                byte[] out = ask.toString().getBytes(StandardCharsets.UTF_8);
                for (int round = 0; round < 3; round++) {
                    DatagramSocket s = udp;
                    if (s != null) for (InetAddress a : broadcasts()) try { s.send(new DatagramPacket(out, out.length, a, DISCOVERY)); } catch (Exception ignored) {}
                    Thread.sleep(round == 2 ? 700 : 450);
                }
            } catch (Exception ignored) {}
            scanning = false;
            result.done(new ArrayList<>(found.values()), null);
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
    void offer(Device d, JSONObject payload, Verify verify, Result<Link> result) {
        start();
        thread("sync-out", () -> {
            Socket s = new Socket();
            try {
                s.connect(new InetSocketAddress(d.host, d.port), 8000);
                s.setTcpNoDelay(true);
                Session session = handshake(s, true);
                Link link = new Link(s, session, UUID.randomUUID().toString());
                payload.put("t", "offer");
                link.send(payload);
                if(verify!=null){CountDownLatch wait=new CountDownLatch(1);AtomicBoolean ok=new AtomicBoolean();verify.verify(link,yes->{ok.set(yes);wait.countDown();});if(!wait.await(60,TimeUnit.SECONDS)||!ok.get()){link.close(true);result.done(null,"rejected");return;}}
                s.setSoTimeout(60000);
                JSONObject answer = link.read();
                s.setSoTimeout(0);
                if (answer == null || !"accept".equals(answer.optString("t"))) {
                    link.close(false);
                    result.done(null, answer != null && "reject".equals(answer.optString("t")) ? "rejected" : "closed");
                    return;
                }
                result.done(link, null);
            } catch (Exception e) {
                try { s.close(); } catch (Exception ignored) {}
                result.done(null, "connect");
            }
        });
    }

    private void incoming(Socket s) {
        try {
            s.setTcpNoDelay(true);
            s.setSoTimeout(15000);
            Session session = handshake(s, false);
            JSONObject offer = session.open(readFrame(session.in));
            s.setSoTimeout(0);
            if (!"offer".equals(offer.optString("t"))) { s.close(); return; }
            Link link = new Link(s, session, cut(offer.optString("link"), 64));
            CountDownLatch wait = new CountDownLatch(1);
            AtomicBoolean yes = new AtomicBoolean();
            host.offered(offer, session.peer, link.verificationCode(), ok -> { yes.set(ok); wait.countDown(); });
            if (!wait.await(60, TimeUnit.SECONDS) || !yes.get()) {
                JSONObject r = new JSONObject(); r.put("t", "reject"); link.send(r);
                link.close(false);
                return;
            }
            JSONObject r = new JSONObject(); r.put("t", "accept"); link.send(r);
            host.linked(link, offer);
        } catch (Exception e) {
            try { s.close(); } catch (Exception ignored) {}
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
        hello.put("t", "hello"); hello.put("v", 1); hello.put("id", id); hello.put("name", name); hello.put("platform", "android");
        hello.put("pub", Base64.getEncoder().encodeToString(mine));
        if (initiator) writeFrame(session.out, hello.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject theirsHello = new JSONObject(new String(readFrame(session.in), StandardCharsets.UTF_8));
        if (!"hello".equals(theirsHello.optString("t"))) throw new IOException("bad hello");
        byte[] theirs = Base64.getDecoder().decode(theirsHello.getString("pub"));
        session.peer.id = theirsHello.optString("id");
        session.peer.name = cut(theirsHello.optString("name", "Myhrome"), 60);
        session.peer.platform = theirsHello.optString("platform");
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
    static byte[] readFrame(DataInputStream in) throws IOException {
        int n = in.readInt();
        if (n < 0 || n > MAX_FRAME) throw new IOException("frame");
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
        private volatile boolean closed; private Listener listener;
        private final java.util.concurrent.ExecutorService sender = java.util.concurrent.Executors.newSingleThreadExecutor();
        Link(Socket socket, Session session, String id) { this.socket = socket; this.session = session; this.id = id; this.peer = session.peer; }
        String verificationCode()throws Exception{return LibrarySync.code(session.key.getEncoded(),id);}
        String pairSecret()throws Exception{return Pairing.derive(session.key.getEncoded(),id);}
        String pairProof(String secret,String role,JSONObject c)throws Exception{return Pairing.proof(secret,session.key.getEncoded(),id,role,c);}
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
            listener = l;
            thread("sync-link", () -> {
                try {
                    while (!closed) {
                        JSONObject m = read();
                        if ("end".equals(m.optString("t"))) break;
                        l.message(m);
                    }
                } catch (EOFException ignored) {
                } catch (Exception e) { android.util.Log.w("MyhromeSync", "link", e); }
                close(false);
            });
        }
        void close(boolean notify) {
            synchronized (this) { if (closed) return; closed = true; }
            Listener l = listener;
            if (l != null) l.closed();
            try {
                sender.execute(() -> {
                    if (notify) try { JSONObject m = new JSONObject(); m.put("t", "end"); m.put("link", id); writeFrame(session.out, session.seal(m)); } catch (Exception ignored) {}
                    try { socket.close(); } catch (Exception ignored) {}
                });
                sender.shutdown();
            } catch (Exception e) { try { socket.close(); } catch (Exception ignored) {} }
        }
        boolean closed() { return closed; }
    }
}

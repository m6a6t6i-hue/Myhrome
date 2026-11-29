import java.io.*;
import java.net.*;
import java.util.*;
import org.schabi.newpipe.extractor.*;
import org.schabi.newpipe.extractor.downloader.*;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.stream.*;
import org.schabi.newpipe.extractor.services.youtube.YoutubeParsingHelper;

// CI check of the Android YouTube path: resolve streams and fetch the first megabyte of each chosen stream.
public class Probe {
    static class Net extends Downloader {
        @Override public Response execute(Request r) throws IOException {
            HttpURLConnection c = (HttpURLConnection) new URL(r.url()).openConnection();
            c.setRequestMethod(r.httpMethod());
            for (Map.Entry<String, List<String>> h : r.headers().entrySet()) for (String v : h.getValue()) c.addRequestProperty(h.getKey(), v);
            if (!c.getRequestProperties().containsKey("User-Agent")) c.setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0");
            if (r.dataToSend() != null) { c.setDoOutput(true); c.getOutputStream().write(r.dataToSend()); }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            String body = in == null ? "" : new String(in.readAllBytes(), "UTF-8");
            return new Response(code, c.getResponseMessage(), c.getHeaderFields(), body, c.getURL().toString());
        }
    }
    static String canonical(String page) {
        try {
            URI u = new URI(page); String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            String id = null;
            if (host.equals("youtu.be")) id = u.getPath().substring(1);
            else if (host.endsWith("youtube.com")) {
                if (u.getQuery() != null) for (String kv : u.getQuery().split("&")) if (kv.startsWith("v=")) id = kv.substring(2);
                String[] p = u.getPath().split("/");
                if (id == null && p.length >= 3) id = p[2];
            }
            if (id != null && id.matches("[A-Za-z0-9_-]{11}")) return "https://www.youtube.com/watch?v=" + id;
        } catch (Exception ignored) {}
        return page;
    }
    static Map<String, String> headers(String url) {
        Map<String, String> h = new LinkedHashMap<>();
        try {
            if (YoutubeParsingHelper.isAndroidStreamingUrl(url)) h.put("User-Agent", YoutubeParsingHelper.getAndroidUserAgent(null));
            else if (YoutubeParsingHelper.isIosStreamingUrl(url)) h.put("User-Agent", YoutubeParsingHelper.getIosUserAgent(null));
            else { h.put("Origin", "https://www.youtube.com"); h.put("Referer", "https://www.youtube.com/"); }
        } catch (Throwable t) { h.put("Origin", "https://www.youtube.com"); h.put("Referer", "https://www.youtube.com/"); System.out.println("headers helper: " + t); }
        return h;
    }
    static void head(String label, String url) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            for (Map.Entry<String, String> e : headers(url).entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
            c.setRequestProperty("Range", "bytes=0-1048575");
            int code = c.getResponseCode();
            long n = 0; try (InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream()) { if (in != null) n = in.readAllBytes().length; }
            System.out.println(label + ": HTTP " + code + ", " + n + " bytes, client=" + (url.contains("c=") ? url.replaceAll(".*[?&]c=([A-Z_]+).*", "$1") : "?"));
        } catch (Exception e) { System.out.println(label + ": " + e); }
    }
    public static void main(String[] args) throws Exception {
        NewPipe.init(new Net(), new Localization("en", "US"));
        for (String page : args) {
            String c = canonical(page);
            System.out.println("== " + page + "\n   -> " + c);
            try {
                StreamInfo info = StreamInfo.getInfo(c);
                System.out.println("title: " + info.getName());
                AudioStream best = null;
                for (AudioStream a : info.getAudioStreams()) if (a.isUrl() && a.getDeliveryMethod() == DeliveryMethod.PROGRESSIVE_HTTP && a.getFormat() == MediaFormat.M4A && (best == null || a.getAverageBitrate() > best.getAverageBitrate())) best = a;
                VideoStream bv = null;
                for (VideoStream v : info.getVideoOnlyStreams()) if (v.isUrl() && v.getDeliveryMethod() == DeliveryMethod.PROGRESSIVE_HTTP && v.getFormat() == MediaFormat.MPEG_4 && v.getHeight() <= 1080 && (bv == null || v.getHeight() > bv.getHeight())) bv = v;
                System.out.println("audio streams: " + info.getAudioStreams().size() + ", video-only: " + info.getVideoOnlyStreams().size() + ", muxed: " + info.getVideoStreams().size());
                if (best != null) head("audio " + best.getAverageBitrate() + "kbps", best.getContent()); else System.out.println("no m4a audio");
                if (bv != null) head("video " + bv.getHeight() + "p " + bv.getCodec(), bv.getContent()); else System.out.println("no mp4 video-only");
            } catch (Exception e) { System.out.println("FAILED: " + e); }
        }
    }
}

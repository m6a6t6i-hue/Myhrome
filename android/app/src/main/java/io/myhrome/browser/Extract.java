package io.myhrome.browser;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.DeliveryMethod;
import org.schabi.newpipe.extractor.stream.StreamInfo;
import org.schabi.newpipe.extractor.stream.VideoStream;

// Pages whose player streams through MediaSource (YouTube and similar) do not expose a file. NewPipe Extractor
// (GPLv3, https://github.com/TeamNewPipe/NewPipeExtractor) finds the real streams: the best H.264 picture up to
// 1080p and the best AAC sound, which the download service fetches in parts and joins into one MP4.
final class Extract {
    static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
    private static boolean ready;

    static boolean supported(String url) {
        try {
            String host = new URL(url).getHost().toLowerCase(Locale.ROOT);
            return host.matches("(.*\\.)?(youtube\\.com|youtu\\.be|youtube-nocookie\\.com|soundcloud\\.com|bandcamp\\.com)");
        } catch (Exception e) {
            return false;
        }
    }

    static final class Choice {
        String title, video, audio, single, ext = "mp4", label = "";
        Map<String, String> videoHeaders = new HashMap<>(), audioHeaders = new HashMap<>();
    }

    private static synchronized void init() {
        if (ready) return;
        NewPipe.init(new Net(), L.english() ? new Localization("en", "US") : new Localization("pl", "PL"));
        ready = true;
    }

    // YouTube addresses come in many shapes (m., music., shorts, live, embed, playlist and mix parameters);
    // the extractor gets the plain watch address of the one video.
    private static final java.util.regex.Pattern YT_ID = java.util.regex.Pattern.compile("^[A-Za-z0-9_-]{11}$");
    static String canonical(String page) {
        try {
            android.net.Uri u = android.net.Uri.parse(page);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(java.util.Locale.ROOT);
            String id = null;
            if (host.equals("youtu.be")) id = u.getLastPathSegment();
            else if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
                id = u.getQueryParameter("v");
                java.util.List<String> p = u.getPathSegments();
                if (id == null && p.size() >= 2 && (p.get(0).equals("shorts") || p.get(0).equals("live") || p.get(0).equals("embed") || p.get(0).equals("v"))) id = p.get(1);
            }
            if (id != null && YT_ID.matcher(id).matches()) return "https://www.youtube.com/watch?v=" + id;
        } catch (Exception ignored) {}
        return page;
    }

    static Choice resolve(String page, boolean audioOnly) throws Exception {
        init();
        StreamInfo info = StreamInfo.getInfo(canonical(page));
        Choice c = new Choice();
        c.title = info.getName();
        AudioStream bestAudio = null;
        for (AudioStream a : info.getAudioStreams()) {
            if (!a.isUrl() || a.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP) continue;
            if (a.getFormat() != MediaFormat.M4A) continue;
            if (bestAudio == null || a.getAverageBitrate() > bestAudio.getAverageBitrate()) bestAudio = a;
        }
        if (bestAudio != null) {
            c.audio = bestAudio.getContent();
            c.audioHeaders = headers(c.audio);
        }
        if (audioOnly) {
            if (c.audio == null) throw new IOException(L.t("Nie znaleziono dźwięku w formacie AAC."));
            return c;
        }
        // the best picture this phone can play: highest resolution (up to 4K), then frame rate.
        // H.264 and AV1 go into MP4 with AAC sound; VP9 (YouTube's 4K) goes into WebM with Opus sound.
        AudioStream opus = null;
        for (AudioStream a : info.getAudioStreams()) {
            if (!a.isUrl() || a.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP || a.getFormat() != MediaFormat.WEBMA_OPUS) continue;
            if (opus == null || a.getAverageBitrate() > opus.getAverageBitrate()) opus = a;
        }
        VideoStream bestVideo = null;
        long bestScore = -1;
        String bestKind = null;
        for (VideoStream v : info.getVideoOnlyStreams()) {
            if (!v.isUrl() || v.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP) continue;
            String codec = v.getCodec() == null ? "" : v.getCodec().toLowerCase(Locale.ROOT);
            String mime, kind;
            int rank;
            if (v.getFormat() == MediaFormat.MPEG_4 && codec.startsWith("avc") && bestAudio != null) { mime = "video/avc"; kind = "mp4"; rank = 3; }
            else if (v.getFormat() == MediaFormat.WEBM && (codec.startsWith("vp9") || codec.startsWith("vp09")) && opus != null) { mime = "video/x-vnd.on2.vp9"; kind = "webm"; rank = 2; }
            else if (v.getFormat() == MediaFormat.MPEG_4 && codec.startsWith("av01") && bestAudio != null && android.os.Build.VERSION.SDK_INT >= 34) { mime = "video/av01"; kind = "mp4"; rank = 1; }
            else continue;
            int h = v.getHeight() > 0 ? v.getHeight() : height(v.getResolution());
            int w = v.getWidth() > 0 ? v.getWidth() : Math.round(h * 16f / 9f);
            int fps = Math.max(0, v.getFps());
            if (h <= 0 || Math.min(w, h) > 2160) continue;
            if (!decodable(mime, w, h, fps)) continue;
            long score = (long) Math.min(w, h) * 100000L + Math.min(fps, 120) * 100L + rank;
            if (score > bestScore) { bestScore = score; bestVideo = v; bestKind = kind; }
        }
        if (bestVideo != null) {
            c.video = bestVideo.getContent();
            c.videoHeaders = headers(c.video);
            c.ext = bestKind;
            if ("webm".equals(bestKind)) { c.audio = opus.getContent(); c.audioHeaders = headers(c.audio); }
            int h = bestVideo.getHeight() > 0 ? bestVideo.getHeight() : height(bestVideo.getResolution());
            c.label = h + "p" + (bestVideo.getFps() > 30 ? bestVideo.getFps() : "") + " " + ("webm".equals(bestKind) ? "VP9" : String.valueOf(bestVideo.getCodec()).toLowerCase(Locale.ROOT).startsWith("av01") ? "AV1" : "H.264");
            return c;
        }
        // no separate tracks: the best ready-made MP4 with sound
        VideoStream muxed = null;
        int muxedHeight = 0;
        for (VideoStream v : info.getVideoStreams()) {
            if (!v.isUrl() || v.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP || v.getFormat() != MediaFormat.MPEG_4) continue;
            int h = height(v.getResolution());
            if (muxed == null || h > muxedHeight) {
                muxed = v;
                muxedHeight = h;
            }
        }
        if (muxed == null) throw new IOException(L.t("Ten materiał nie ma pliku do pobrania. Możesz go nagrać podczas odtwarzania."));
        c.single = muxed.getContent();
        c.videoHeaders = headers(c.single);
        return c;
    }

    // can this phone decode the stream at this size and frame rate
    static boolean decodable(String mime, int w, int h, int fps) {
        try {
            android.media.MediaFormat f = android.media.MediaFormat.createVideoFormat(mime, w, h);
            if (fps > 0) f.setInteger(android.media.MediaFormat.KEY_FRAME_RATE, fps);
            if (new android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS).findDecoderForFormat(f) != null) return true;
            // portrait and odd sizes: ask with the sides swapped
            android.media.MediaFormat g = android.media.MediaFormat.createVideoFormat(mime, h, w);
            if (fps > 0) g.setInteger(android.media.MediaFormat.KEY_FRAME_RATE, fps);
            return new android.media.MediaCodecList(android.media.MediaCodecList.REGULAR_CODECS).findDecoderForFormat(g) != null;
        } catch (Exception e) {
            return "video/avc".equals(mime) && Math.min(w, h) <= 1080;
        }
    }

    private static int height(String resolution) {
        try {
            return Integer.parseInt(resolution.replaceAll("^(\\d+).*$", "$1"));
        } catch (Exception e) {
            return 0;
        }
    }

    // the streaming servers check the app the address was made for; the extractor knows which one
    static Map<String, String> headers(String url) {
        Map<String, String> h = new HashMap<>();
        h.put("User-Agent", UA);
        try {
            Class<?> helper = Class.forName("org.schabi.newpipe.extractor.services.youtube.YoutubeParsingHelper");
            if ((boolean) helper.getMethod("isAndroidStreamingUrl", String.class).invoke(null, url))
                h.put("User-Agent", (String) helper.getMethod("getAndroidUserAgent", Localization.class).invoke(null, (Object) null));
            else if ((boolean) helper.getMethod("isIosStreamingUrl", String.class).invoke(null, url))
                h.put("User-Agent", (String) helper.getMethod("getIosUserAgent", Localization.class).invoke(null, (Object) null));
            else {
                h.put("Origin", "https://www.youtube.com");
                h.put("Referer", "https://www.youtube.com/");
            }
        } catch (Throwable ignored) {
        }
        return h;
    }

    // NewPipe's network access: plain HttpURLConnection
    static final class Net extends Downloader {
        @Override
        public Response execute(Request request) throws IOException, ReCaptchaException {
            HttpURLConnection c = (HttpURLConnection) new URL(request.url()).openConnection();
            c.setRequestMethod(request.httpMethod());
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", UA);
            for (Map.Entry<String, List<String>> e : request.headers().entrySet())
                for (String v : e.getValue()) c.addRequestProperty(e.getKey(), v);
            byte[] body = request.dataToSend();
            if (body != null) {
                c.setDoOutput(true);
                c.getOutputStream().write(body);
            }
            int code = c.getResponseCode();
            if (code == 429) throw new ReCaptchaException(L.t("YouTube poprosił o potwierdzenie, że nie jesteś robotem. Spróbuj później."), request.url());
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            String text = "";
            if (in != null) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                in.close();
                text = out.toString("UTF-8");
            }
            Map<String, List<String>> headers = new HashMap<>();
            for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet())
                if (e.getKey() != null) headers.put(e.getKey(), new ArrayList<>(e.getValue()));
            return new Response(code, c.getResponseMessage(), headers, text, c.getURL().toString());
        }
    }
}

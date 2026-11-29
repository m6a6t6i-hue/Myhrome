package io.myhrome.browser;

import java.net.URI;
import java.net.URLDecoder;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Filename selection for direct HTTP downloads only, not media exports. */
final class DownloadFilename {
    private DownloadFilename() {}
    private static final Pattern PARAM = Pattern.compile(
        "(?:^|;)\\s*(filename\\*?)\\s*=\\s*(?:\"((?:\\\\.|[^\"\\\\])*)\"|([^;]*))",
        Pattern.CASE_INSENSITIVE);
    static String header(Map<String, String> headers, String key) {
        if (headers != null) for (Map.Entry<String, String> entry : headers.entrySet())
            if (key.equalsIgnoreCase(entry.getKey())) return entry.getValue();
        return null;
    }
    private static String disposition(String value) {
        if (value == null) return null;
        String plain = null, extended = null;
        Matcher m = PARAM.matcher(value);
        while (m.find()) {
            String v = m.group(2) != null ? m.group(2).replaceAll("\\\\([\"\\\\])", "$1") : m.group(3).trim();
            if ("filename*".equalsIgnoreCase(m.group(1))) {
                int first = v.indexOf('\''), second = first < 0 ? -1 : v.indexOf('\'', first + 1);
                if (second < 0) continue;
                String charset = v.substring(0, first);
                if (!"UTF-8".equalsIgnoreCase(charset) && !"ISO-8859-1".equalsIgnoreCase(charset)) continue;
                try { extended = clean(URLDecoder.decode(v.substring(second + 1).replace("+", "%2B"), charset)); }
                catch (Exception ignored) {}
            } else {
                plain = clean(v);
            }
        }
        return extended != null ? extended : plain;
    }
    private static String clean(String value) {
        if (value == null) return null;
        // Never allow a server-supplied path, control or bidi-format characters.
        value = value.substring(Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')) + 1);
        value = value.replaceAll("[<>:\"|?*\\p{Cntrl}\\p{Cf}]", "_").replaceAll("^[. ]+|[. ]+$", "");
        return value.isEmpty() ? null : value;
    }
    private static String urlName(String url) {
        try {
            String path = new URI(url).getRawPath();
            if (path == null) return null;
            return clean(URLDecoder.decode(path.substring(path.lastIndexOf('/') + 1).replace("+", "%2B"), "UTF-8"));
        } catch (Exception ignored) { return null; }
    }
    private static String extension(String mime) {
        if (mime == null) return "";
        switch (mime.split(";", 2)[0].trim().toLowerCase(Locale.ROOT)) {
            case "application/vnd.android.package-archive": return ".apk";
            case "application/pdf": return ".pdf";
            case "application/zip": case "application/x-zip-compressed": return ".zip";
            case "application/x-7z-compressed": return ".7z";
            case "application/x-rar-compressed": case "application/vnd.rar": return ".rar";
            case "application/gzip": return ".gz";
            case "application/json": return ".json";
            case "text/plain": return ".txt";
            case "text/csv": return ".csv";
            case "image/jpeg": return ".jpg";
            case "image/png": return ".png";
            case "image/webp": return ".webp";
            case "image/gif": return ".gif";
            case "image/svg+xml": return ".svg";
            case "audio/mpeg": return ".mp3";
            case "audio/mp4": return ".m4a";
            case "audio/flac": return ".flac";
            case "audio/wav": case "audio/x-wav": return ".wav";
            case "audio/ogg": return ".ogg";
            case "video/mp4": return ".mp4";
            case "video/webm": return ".webm";
            default: return "";
        }
    }
    static String resolve(String url, Map<String, String> headers, String fallback) {
        String name = disposition(header(headers, "Content-Disposition"));
        if (name == null) name = clean(fallback);
        if (name == null) name = urlName(url);
        if (name == null) name = "download";
        if (!name.matches("(?s).*\\.[A-Za-z0-9]{1,16}$"))
            name += extension(header(headers, "Content-Type"));
        if (name.length() > 110) {
            int dot = name.lastIndexOf('.');
            String suffix = dot > 0 && name.length() - dot <= 17 ? name.substring(dot) : "";
            int end = 110 - suffix.length();
            if (Character.isHighSurrogate(name.charAt(end - 1))) end--;
            name = name.substring(0, end) + suffix;
        }
        return name;
    }
}

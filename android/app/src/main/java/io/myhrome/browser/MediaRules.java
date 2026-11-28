package io.myhrome.browser;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;

public final class MediaRules {
    private MediaRules() {}
    public static boolean http(String value) {
        try { if(value==null||value.length()>32768||value.indexOf('\r')>=0||value.indexOf('\n')>=0||value.indexOf('\0')>=0)return false;URI uri=new URI(value);return ("https".equalsIgnoreCase(uri.getScheme())||"http".equalsIgnoreCase(uri.getScheme()))&&uri.getHost()!=null&&uri.getRawUserInfo()==null; } catch(Exception error){return false;}
    }
    static volatile String engine="https://www.google.com/search?q=";
    public static String address(String value) {
        String text=value==null?"":value.trim();if(text.isEmpty()||text.length()>16000)return null;if(http(text))return text;
        boolean local=text.matches("(?i)^(localhost|127(?:\\.[0-9]{1,3}){3}|\\[::1\\])(?::[0-9]+)?(?:/.*)?$");
        if(text.matches("(?i)^[a-z][a-z0-9+.-]*:.*")&&!local)return null;
        if(!text.matches(".*\\s.*")&&(local||text.contains("."))){String result=(local?"http://":"https://")+text;return http(result)?result:null;}
        try{return engine+URLEncoder.encode(text,"UTF-8");}catch(java.io.UnsupportedEncodingException impossible){return null;}
    }
    public static String filename(String url) {
        String name="media";try{String path=new URI(url).getPath();int slash=path.lastIndexOf('/');name=path.substring(slash+1);}catch(Exception ignored){}
        name=name.replaceAll("[<>:\"/\\\\|?*\\p{Cntrl}]","_").replaceAll("^[. ]+|[. ]+$","");if(name.isEmpty())name="media";return name.length()>110?name.substring(0,110):name;
    }
    public static String kind(String url,String mime){if(!http(url))return null;String path;try{path=new URI(url).getPath().toLowerCase(Locale.ROOT);}catch(Exception e){return null;}mime=mime==null?"":mime.toLowerCase(Locale.ROOT);
        if(path.matches(".*\\.(m3u8|mpd)$")||mime.contains("mpegurl")||mime.contains("dash+xml"))return "stream";
        if(path.matches(".*\\.(ts|m4s)$")||mime.contains("mp2t"))return null;
        if(path.matches(".*\\.(mp3|m4a|aac|flac|wav|ogg|opus)$")||mime.startsWith("audio/"))return "audio";
        if(path.matches(".*\\.(mp4|webm|mov|mkv|m4v)$")||mime.startsWith("video/"))return "video";return null;
    }
    public static final class Playlist { public final List<String> segments=new ArrayList<>();public String variant;public long bandwidth; }
    public static Playlist playlist(String text,String source) throws Exception {
        if(!text.trim().startsWith("#EXTM3U"))throw new Exception("To nie jest obsługiwany strumień HLS.");
        if(text.length()>2*1024*1024)throw new Exception("Manifest jest zbyt duży.");
        String[] lines=text.split("\\r?\\n");Playlist result=new Playlist();
        boolean end=false,master=false;
        for(int i=0;i<lines.length;i++){String line=lines[i].trim();
            if(line.matches("(?i)^#EXT-X-(SESSION-)?KEY:.*")&&!line.matches("(?i).*METHOD\\s*=\\s*NONE(?:,.*)?$"))throw new Exception("Ten strumień jest szyfrowany. Zapis niedostępny.");
            if(line.startsWith("#EXT-X-MAP:")||line.startsWith("#EXT-X-BYTERANGE:")||line.startsWith("#EXT-X-MEDIA:"))throw new Exception("Ten typ strumienia wymaga klienta Windows.");
            if(line.equals("#EXT-X-ENDLIST"))end=true;
            if(line.startsWith("#EXT-X-STREAM-INF:")){master=true;Matcher m=Pattern.compile("BANDWIDTH=([0-9]+)").matcher(line);long bandwidth=m.find()?Long.parseLong(m.group(1)):0;for(int j=i+1;j<lines.length;j++){String next=lines[j].trim();if(next.isEmpty()||next.startsWith("#"))continue;String url=new URI(source).resolve(next).toString();if(!http(url))throw new Exception("Nieprawidłowy adres segmentu.");if(result.variant==null||bandwidth>result.bandwidth){result.variant=url;result.bandwidth=bandwidth;}break;}}
            else if(!line.isEmpty()&&!line.startsWith("#")&&!master){String url=new URI(source).resolve(line).toString();if(!http(url))throw new Exception("Nieprawidłowy adres segmentu.");result.segments.add(url);if(result.segments.size()>5000)throw new Exception("Ten materiał ma zbyt wiele segmentów.");}
        }
        if(!master&&!end)throw new Exception("Zapis transmisji na żywo jest niedostępny w tej wersji.");
        if(!master&&result.segments.isEmpty())throw new Exception("Brak segmentów materiału.");return result;
    }
}

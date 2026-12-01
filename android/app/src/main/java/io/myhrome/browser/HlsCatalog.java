package io.myhrome.browser;

import java.net.URI;
import java.util.*;
import java.util.regex.*;

// Only group URLs when a real HLS master explicitly references them; never infer identity from names.
final class HlsCatalog {
    static final class Variant {
        final String url,inf,audio;final int width,height;final double fps;final long bandwidth;
        Variant(String u,String i){url=u;inf=i;audio=attr(i,"AUDIO");String res=attr(i,"RESOLUTION");int w=0,h=0;try{String[] a=res.toLowerCase(Locale.ROOT).split("x");w=Integer.parseInt(a[0]);h=Integer.parseInt(a[1]);}catch(Exception ignored){}width=w>0&&w<=16384?w:0;height=h>0&&h<=16384?h:0;double f=0;long b=0;try{f=Double.parseDouble(attr(i,"FRAME-RATE"));}catch(Exception ignored){}try{b=Long.parseLong(attr(i,"BANDWIDTH"));}catch(Exception ignored){}fps=Double.isFinite(f)&&f>0&&f<=240?f:0;bandwidth=Math.max(0,b);}
        boolean expectsAudio(){return audio!=null||hasAudioCodec();}
        boolean hasAudioCodec(){String codecs=attr(inf,"CODECS");if(codecs==null)return false;for(String c:codecs.toLowerCase(Locale.ROOT).split(","))if(c.trim().matches("(mp4a.*|ac-3|ec-3|opus|flac|alac|aac.*)"))return true;return false;}
        boolean audioOnly(){String codecs=attr(inf,"CODECS");if(width>0||height>0||codecs==null)return false;String[] a=codecs.toLowerCase(Locale.ROOT).split(",");if(a.length==0)return false;for(String c:a)if(!c.trim().matches("(mp4a.*|ac-3|ec-3|opus|flac|alac|aac.*)"))return false;return true;}
    }
    static final class Manifest {
        final String url;String requestedUrl;final List<Variant> variants=new ArrayList<>();final Set<String> children=new HashSet<>();boolean hls,master,live,complex;long durationUs=-1;
        Manifest(String u){url=u;requestedUrl=u;}
    }
    static String attr(String line,String name){Matcher m=Pattern.compile("(?:^|[:,])"+Pattern.quote(name)+"=(\"([^\"]*)\"|([^,]*))").matcher(line);return m.find()?(m.group(2)!=null?m.group(2):m.group(3)):null;}
    static String resolve(String base,String ref){try{URI u=new URI(base).resolve(ref);String scheme=u.getScheme();return ("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))&&u.getHost()!=null&&u.getRawUserInfo()==null?u.toString():null;}catch(Exception e){return null;}}
    static Manifest parse(String url,String text){
        Manifest m=new Manifest(url);if(text==null||text.length()>2*1024*1024||!text.trim().startsWith("#EXTM3U"))return m;m.hls=true;
        boolean end=false;double seconds=0;int segments=0;String pending=null;Map<String,Variant> seen=new HashMap<>();
        for(String raw:text.split("\\r?\\n")){String l=raw.trim();if(l.isEmpty())continue;
            if(l.startsWith("#EXT-X-STREAM-INF:")){m.master=true;pending=l;continue;}
            if(l.startsWith("#EXT-X-MEDIA:")){String u=resolve(url,attr(l,"URI"));if(u!=null)m.children.add(u);}
            if(l.equals("#EXT-X-ENDLIST"))end=true;
            if(l.startsWith("#EXT-X-DISCONTINUITY")||l.startsWith("#EXT-X-BYTERANGE:")||l.startsWith("#EXT-X-MAP:")&&attr(l,"BYTERANGE")!=null)m.complex=true;
            if(l.startsWith("#EXTINF:"))try{double d=Double.parseDouble(l.substring(8).split(",",2)[0]);if(Double.isFinite(d)&&d>0&&d<=86400){seconds+=d;segments++;}}catch(Exception ignored){}
            if(!l.startsWith("#")&&pending!=null){String u=resolve(url,l);if(u!=null){m.children.add(u);Variant v=new Variant(u,pending),old=seen.get(u);if(old==null&&m.variants.size()<100){seen.put(u,v);m.variants.add(v);}else if(old!=null&&!old.expectsAudio()&&v.expectsAudio()){m.variants.set(m.variants.indexOf(old),v);seen.put(u,v);}}pending=null;}
        }
        m.live=!m.master&&!end;if(!m.master&&end&&segments>0&&seconds<86400*30)m.durationUs=Math.round(seconds*1_000_000);
        m.variants.sort((a,b)->{int c=Boolean.compare(a.audioOnly(),b.audioOnly());if(c!=0)return c;c=Long.compare((long)b.width*b.height,(long)a.width*a.height);if(c!=0)return c;c=Double.compare(b.fps,a.fps);return c!=0?c:Long.compare(b.bandwidth,a.bandwidth);});
        return m;
    }
    static Variant select(Manifest m,String requested,boolean audioOnly){
        if(requested!=null){for(Variant v:m.variants)if(v.url.equals(requested)&&(audioOnly||!v.audioOnly()))return v;return null;}
        for(Variant v:m.variants)if(!v.audioOnly()&&v.expectsAudio())return v;
        for(Variant v:m.variants)if(audioOnly||!v.audioOnly())return v;return null;
    }
    static boolean joinSafe(String text){if(text==null)return false;String map=null;for(String raw:text.split("\\r?\\n")){String l=raw.trim();if(l.equals("#EXT-X-DISCONTINUITY")||l.startsWith("#EXT-X-BYTERANGE:"))return false;if(l.startsWith("#EXT-X-MAP:")){if(attr(l,"BYTERANGE")!=null||map!=null&&!map.equals(l))return false;map=l;}}return true;}
    // The chosen player's exact URL must be a declared child, not a filename/host guess.
    static List<Manifest> forPlayer(List<Manifest> list,String preferred){
        if(preferred==null||preferred.isEmpty())return roots(list);
        Set<String> aliases=new HashSet<>();aliases.add(preferred);
        List<Manifest> exact=new ArrayList<>(),parents=new ArrayList<>();
        for(Manifest m:list)if(preferred.equals(m.url)||preferred.equals(m.requestedUrl)){exact.add(m);aliases.add(m.url);aliases.add(m.requestedUrl);}
        for(Manifest m:list)if(m.master&&!m.variants.isEmpty()&&(aliases.contains(m.url)||aliases.contains(m.requestedUrl)||!Collections.disjoint(m.children,aliases)))parents.add(m);
        return !parents.isEmpty()?parents:!exact.isEmpty()?exact:Collections.singletonList(parse(preferred,null));
    }
    static boolean dashHasAudio(String text){return text!=null&&Pattern.compile("(?is)(?:contentType\\s*=\\s*['\"]audio['\"]|mimeType\\s*=\\s*['\"]audio/[^'\"]+['\"]|codecs\\s*=\\s*['\"][^'\"]*(?:mp4a|opus|ac-3|ec-3|flac)[^'\"]*['\"])").matcher(text).find();}
    static List<Manifest> roots(List<Manifest> list){Set<String> children=new HashSet<>();for(Manifest m:list)if(m.master&&!m.variants.isEmpty())children.addAll(m.children);List<Manifest> out=new ArrayList<>();for(Manifest m:list)if(m.master||!children.contains(m.url))out.add(m);return out;}
}

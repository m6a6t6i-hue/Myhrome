package io.myhrome.browser;
import java.util.*;
public final class VideoDownloadTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){
  MediaTimeline a=new MediaTimeline(),b=new MediaTimeline(),bad=new MediaTimeline();
  for(long p:new long[]{0,100000,33333,66666,200000,133333,166666}){a.sample(p);b.sample(p+5000);bad.sample(p*2);}
  check(MediaTimeline.equivalent(a,b));check(!MediaTimeline.equivalent(a,bad));b.sample(233333);check(!MediaTimeline.equivalent(a,b));
  check(MediaTimeline.durationMatches(10000000,10033333));check(!MediaTimeline.durationMatches(10000000,20000000));
  String root="https://example.test/master.m3u8",child="https://example.test/hi.m3u8",other="https://other.test/hi.m3u8";
  HlsCatalog.Manifest master=HlsCatalog.parse(root,"#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"a\",URI=\"audio.m3u8\"\n#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720,FRAME-RATE=30,AUDIO=\"a\"\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080,FRAME-RATE=59.94,AUDIO=\"a\"\nhi.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=9000000,CODECS=\"mp4a.40.2\"\naudio.m3u8\n");
  check(HlsCatalog.select(master,null,false).url.equals(child));check(HlsCatalog.select(master,child,false).fps==59.94);check(HlsCatalog.select(master,other,false)==null);
  check(HlsCatalog.roots(Arrays.asList(master,HlsCatalog.parse(child,"#EXTM3U"),HlsCatalog.parse(other,"#EXTM3U"))).size()==2);
  HlsCatalog.Manifest media=HlsCatalog.parse(child,"#EXTM3U\n#EXTINF:4.5,\na.ts\n#EXTINF:5.5,\nb.ts\n#EXT-X-ENDLIST\n");check(media.durationUs==10000000);
  check(!HlsCatalog.joinSafe("#EXTM3U\n#EXT-X-DISCONTINUITY\n"));check(!HlsCatalog.joinSafe("#EXT-X-MAP:URI=\"one\"\n#EXT-X-MAP:URI=\"two\""));check(HlsCatalog.joinSafe("#EXTM3U\n#EXT-X-MAP:URI=\"one\"\n#EXT-X-MAP:URI=\"one\""));
  HlsCatalog.Manifest duplicate=HlsCatalog.parse(root,"#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080\nhi.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080,AUDIO=\"a\"\nhi.m3u8\n"); 
  check(duplicate.variants.size()==1&&duplicate.variants.get(0).expectsAudio());
  check(HlsCatalog.forPlayer(Arrays.asList(master,media,HlsCatalog.parse(other,"#EXTM3U")),child).get(0)==master);
  check(HlsCatalog.forPlayer(Arrays.asList(master,media),other).get(0).url.equals(other));
  check(HlsCatalog.dashHasAudio("<MPD><AdaptationSet mimeType='audio/mp4'/></MPD>"));
  check(!HlsCatalog.dashHasAudio("<MPD><AdaptationSet mimeType='video/mp4'/></MPD>"));
  System.out.println("Video download tests passed");
 }
}

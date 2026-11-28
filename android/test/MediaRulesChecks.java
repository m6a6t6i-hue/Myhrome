import io.myhrome.browser.MediaRules;
public final class MediaRulesChecks {
    static int checks=0;
    static void check(boolean condition,String label){if(!condition)throw new AssertionError(label);checks++;}
    static void refused(String source)throws Exception{try{MediaRules.playlist(source,"https://example.org/list.m3u8");throw new AssertionError("Unsafe playlist was accepted");}catch(AssertionError e){throw e;}catch(Exception expected){checks++;}}
    public static void main(String[] args)throws Exception{
        check(MediaRules.address("localhost:8765/a").equals("http://localhost:8765/a"),"loopback address");
        check(MediaRules.address("muzyka do pracy").contains("muzyka+do+pracy"),"search encoding");
        for(String source:new String[]{"file:///etc/passwd","javascript:alert(1)","https://user:password@example.org/","https://example.org/\r\nCookie:x"})check(!MediaRules.http(source),"scheme or credentials rejected");
        check("stream".equals(MediaRules.kind("https://example.org/live.m3u8?token=1","")),"HLS discovery");
        check(MediaRules.kind("https://example.org/fragment.m4s","")==null,"transport fragments excluded");
        check("audio".equals(MediaRules.kind("https://example.org/playback","audio/mp4")),"MIME media discovery");
        MediaRules.Playlist list=MediaRules.playlist("#EXTM3U\n#EXTINF:3,\npart/1.ts\n#EXTINF:3,\npart/2.ts\n#EXT-X-ENDLIST","https://example.org/album/list.m3u8");
        check(list.segments.size()==2&&list.segments.get(0).equals("https://example.org/album/part/1.ts"),"relative segments resolved");
        list=MediaRules.playlist("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=500\nhigh.m3u8","https://example.org/album/master.m3u8");
        check(list.variant.equals("https://example.org/album/high.m3u8"),"highest available quality");
        refused("#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"key\"\n#EXT-X-ENDLIST");
        refused("#EXTM3U\n#EXTINF:3,\nfile:///private.ts\n#EXT-X-ENDLIST");
        refused("#EXTM3U\n#EXTINF:3,\npart.ts");
        refused("#EXTM3U\n#EXT-X-MAP:URI=\"init.mp4\"\n#EXT-X-ENDLIST");
        System.out.println(checks+" Android media checks passed");
    }
}

package io.myhrome.browser;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;
import android.text.Html;
import org.json.*;

final class BookmarkIO {
    static final int LIMIT=1000,MAX=4*1024*1024;
    static String read(InputStream in)throws IOException{if(in==null)throw new IOException("Missing file");try(InputStream input=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=input.read(b))!=-1){if(out.size()+n>MAX)throw new IOException("Too large");out.write(b,0,n);}return new String(out.toByteArray(),StandardCharsets.UTF_8);}}
    static String decode(String s){return Html.fromHtml(s.replace("<","&lt;").replace(">","&gt;"),Html.FROM_HTML_MODE_LEGACY).toString();}
    static JSONArray parse(String html)throws JSONException{
        JSONArray out=new JSONArray();Set<String> seen=new HashSet<>();
        html=html.replaceAll("(?is)<!--.*?-->|<(script|style)\\b[^>]*>.*?</\\1\\s*>","");
        Matcher m=Pattern.compile("(?is)<a\\b((?:\"[^\"]*\"|'[^']*'|[^'\">])*)>(.*?)</a\\s*>").matcher(html);
        Pattern href=Pattern.compile("(?i)(?:^|\\s)href\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>]+))");
        while(m.find()&&out.length()<LIMIT){Matcher h=href.matcher(m.group(1));if(!h.find())continue;String url=decode(h.group(1)!=null?h.group(1):h.group(2)!=null?h.group(2):h.group(3)).trim();if(!MediaRules.http(url)||!seen.add(url))continue;String title=decode(m.group(2).replaceAll("<[^>]*>","")).trim();if(title.length()>512)title=title.substring(0,512);out.put(new JSONObject().put("url",url).put("title",title.isEmpty()?url:title));}
        return out;
    }
    static JSONArray merge(JSONArray existing,JSONArray incoming){JSONArray result=new JSONArray();Set<String> seen=new HashSet<>();for(int i=0;i<existing.length();i++){JSONObject b=existing.optJSONObject(i);if(b!=null){result.put(b);seen.add(b.optString("url"));}}for(int i=0;i<incoming.length()&&result.length()<LIMIT;i++){JSONObject b=incoming.optJSONObject(i);if(b!=null&&seen.add(b.optString("url")))result.put(b);}return result;}
    static String escape(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&#39;");}
    static String serialize(JSONArray a){StringBuilder out=new StringBuilder("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n");for(int i=0;i<a.length();i++){JSONObject b=a.optJSONObject(i);if(b==null||!MediaRules.http(b.optString("url")))continue;out.append("    <DT><A HREF=\"").append(escape(b.optString("url"))).append("\">").append(escape(b.optString("title",b.optString("url")))).append("</A>\n");}return out.append("</DL><p>\n").toString();}
}

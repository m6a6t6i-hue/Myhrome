package io.myhrome.browser;
import org.json.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

final class LibrarySync {
 static final String KIND="library-v1";static final int MAX=4*1024*1024;
 static String code(byte[] key,String id)throws Exception{Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(key,"HmacSHA256"));byte[] b=mac.doFinal(("myhrome-library-code-v1:"+id).getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder();for(int i=0;i<6;i++){if(i>0&&i%2==0)out.append('-');out.append(String.format(Locale.ROOT,"%02X",b[i]&255));}return out.toString();}
 static boolean isLibrary(String kind){return KIND.equals(kind)||Pairing.PAIR.equals(kind)||Pairing.TRUSTED.equals(kind);}
 static boolean valid(JSONObject o){return isLibrary(o.optString("kind"))&&o.opt("bookmarks") instanceof Boolean&&o.opt("history") instanceof Boolean&&(o.optBoolean("bookmarks")||o.optBoolean("history"));}
 static JSONArray entries(JSONArray list,boolean history)throws Exception{return entries(list,history,false);}
 static JSONArray entries(JSONArray list,boolean history,boolean local)throws Exception{if(list==null||list.length()>(history?300:local?Integer.MAX_VALUE:1000))throw new JSONException("Invalid library");JSONArray out=new JSONArray();HashSet<String> seen=new HashSet<>();for(int i=0;i<list.length();i++){JSONObject x=list.optJSONObject(i);if(x==null)continue;String url=x.optString("url");if(url.length()>32768||SecurityBoundaries.origin(url)==null||!seen.add(url))continue;String title=SyncHub.cut(x.optString("title",url),512);JSONObject r=new JSONObject().put("url",url).put("title",title.isEmpty()?url:title);if(history){long time=x.optLong("time",0);r.put("time",time>=0&&time<=System.currentTimeMillis()+86400000L?time:0);}else{String folder=SyncHub.cut(x.optString("folder"),512);if(!folder.isEmpty())r.put("folder",folder);}out.put(r);}return out;}
 static JSONArray firstBookmarks(JSONArray b){JSONArray out=new JSONArray();for(int i=0;i<b.length()&&i<1000;i++)out.put(b.opt(i));return out;}
 static JSONObject payload(JSONArray b,JSONArray h,JSONObject cat)throws Exception{JSONObject m=new JSONObject().put("t","library-data");if(cat.optBoolean("bookmarks"))m.put("bookmarks",entries(firstBookmarks(b),false));if(cat.optBoolean("history"))m.put("history",entries(h,true));check(m);return m;}
 static void check(JSONObject m)throws Exception{if(m.toString().getBytes(StandardCharsets.UTF_8).length>MAX)throw new JSONException("Too large");}
 static JSONArray[] merge(JSONArray b,JSONArray h,JSONObject m,JSONObject cat)throws Exception{check(m);if(!"library-data".equals(m.optString("t"))||(!cat.optBoolean("bookmarks")&&m.has("bookmarks"))||(!cat.optBoolean("history")&&m.has("history")))throw new JSONException("Invalid library");return new JSONArray[]{cat.optBoolean("bookmarks")?BookmarkIO.merge(b,entries(m.optJSONArray("bookmarks"),false)):b,cat.optBoolean("history")?HistoryIO.merge(h,entries(m.optJSONArray("history"),true)):h};}
}

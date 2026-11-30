package io.myhrome.browser;
import org.json.*;
import java.nio.charset.StandardCharsets;

final class RemoteTabs {
 static final String KIND="remote-tab-list-v1";
 static final int LIMIT=32,MAX=256*1024;
 static JSONObject scope()throws JSONException{return new JSONObject().put("kind",KIND).put("bookmarks",false).put("history",false);}
 static boolean valid(JSONObject c){return KIND.equals(c.optString("kind"))&&Boolean.FALSE.equals(c.opt("bookmarks"))&&Boolean.FALSE.equals(c.opt("history"));}
 static boolean allowed(JSONObject p){return p!=null&&Pairing.validId(p.optString("id"))&&Pairing.validSecret(p.optString("secret"));}
 static JSONObject item(String url,String title)throws JSONException{if(url==null||url.length()>4096||SecurityBoundaries.origin(url)==null)return null;String t=title==null?"":title.replaceAll("[\\x00-\\x1f\\x7f\\u202a-\\u202e\\u2066-\\u2069]"," ").trim();if(t.isEmpty())t=url;return new JSONObject().put("url",url).put("title",SyncHub.cut(t,160));}
 static JSONArray validate(JSONArray rows)throws Exception{if(rows==null||rows.length()>LIMIT||rows.toString().getBytes(StandardCharsets.UTF_8).length>MAX)throw new IllegalArgumentException();JSONArray out=new JSONArray();for(int i=0;i<rows.length();i++){JSONObject r=rows.getJSONObject(i);if(r.length()!=2||!(r.opt("url") instanceof String)||!(r.opt("title") instanceof String))throw new IllegalArgumentException();JSONObject v=item(r.getString("url"),r.getString("title"));if(v==null)throw new IllegalArgumentException();out.put(v);}return out;}
}

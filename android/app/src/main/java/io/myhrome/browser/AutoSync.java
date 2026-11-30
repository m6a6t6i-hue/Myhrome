package io.myhrome.browser;
import android.content.SharedPreferences;
import org.json.*;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

final class AutoSync {
 static final String KIND="library-auto-v1",PREF="auto-sync-deleted";
 static JSONObject scope()throws Exception{return new JSONObject().put("kind",KIND).put("bookmarks",true).put("history",false);}
 static boolean valid(JSONObject c){return KIND.equals(c.optString("kind"))&&Boolean.TRUE.equals(c.opt("bookmarks"))&&Boolean.FALSE.equals(c.opt("history"));}
 static boolean allowed(boolean enabled,boolean ready,JSONObject pair,JSONObject c){return enabled&&ready&&valid(c)&&Pairing.autoAllows(pair,c);}
 static String hash(String url)throws Exception{if(SecurityBoundaries.origin(url)==null)return null;return Pairing.hex(MessageDigest.getInstance("SHA-256").digest(url.getBytes(StandardCharsets.UTF_8)));}
 static JSONArray read(SharedPreferences prefs)throws Exception{String raw=prefs.getString(PREF,null);if(raw==null)return new JSONArray();if(!raw.startsWith("v1:")||raw.length()>600000)throw new IllegalStateException();String plain=Vault.read(prefs,PREF,null);if(plain==null)throw new IllegalStateException();JSONArray a=new JSONArray(plain);if(a.length()>5000)throw new IllegalStateException();for(int i=0;i<a.length();i++)if(!Pairing.validSecret(a.optString(i)))throw new IllegalStateException();return a;}
 static void write(SharedPreferences prefs,JSONArray a)throws Exception{String sealed=Vault.seal(a.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString(PREF,sealed).commit())throw new IllegalStateException();}
 static void mark(SharedPreferences prefs,String url,boolean deleted){try{String key=hash(url);if(key==null)return;JSONArray old=read(prefs),next=new JSONArray();for(int i=0;i<old.length();i++){String v=old.optString(i);if(!v.equals(key))next.put(v);}if(deleted){if(next.length()>=5000)throw new IllegalStateException();next.put(key);}write(prefs,next);}catch(Exception e){prefs.edit().putBoolean("autoSync",false).putBoolean("autoSyncUnsafe",true).commit();}}
 static JSONArray merge(SharedPreferences prefs,JSONArray local,JSONObject data)throws Exception{LibrarySync.check(data);if(!"library-data".equals(data.optString("t"))||data.has("history"))throw new IllegalArgumentException();JSONArray incoming=LibrarySync.entries(data.optJSONArray("bookmarks"),false),blocked=read(prefs),accepted=new JSONArray();HashSet<String> seen=new HashSet<>();for(int i=0;i<blocked.length();i++)seen.add(blocked.getString(i));for(int i=0;i<incoming.length();i++){JSONObject item=incoming.getJSONObject(i);if(!seen.contains(hash(item.optString("url"))))accepted.put(item);}return BookmarkIO.merge(local,accepted);}
}

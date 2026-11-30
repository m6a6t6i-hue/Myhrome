package io.myhrome.browser;
import android.content.SharedPreferences;
import org.json.*;
import java.util.*;

final class AutoHistory {
 static final String KIND="library-auto-history-v1",PREF="auto-history-deleted";
 static JSONObject scope()throws Exception{return new JSONObject().put("kind",KIND).put("bookmarks",false).put("history",true);}
 static boolean valid(JSONObject c){return KIND.equals(c.optString("kind"))&&Boolean.FALSE.equals(c.opt("bookmarks"))&&Boolean.TRUE.equals(c.opt("history"));}
 static JSONArray read(SharedPreferences prefs)throws Exception{String raw=prefs.getString(PREF,null);if(raw==null)return new JSONArray();if(!raw.startsWith("v1:")||raw.length()>600000)throw new IllegalStateException();String plain=Vault.read(prefs,PREF,null);if(plain==null)throw new IllegalStateException();JSONArray a=new JSONArray(plain);if(a.length()>5000)throw new IllegalStateException();for(int i=0;i<a.length();i++)if(!Pairing.validSecret(a.optString(i)))throw new IllegalStateException();return a;}
 static void mark(SharedPreferences prefs,String url){try{String key=AutoSync.hash(url);if(key==null)return;JSONArray old=read(prefs);for(int i=0;i<old.length();i++)if(key.equals(old.optString(i)))return;if(old.length()>=5000)throw new IllegalStateException();old.put(key);String sealed=Vault.seal(old.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString(PREF,sealed).commit())throw new IllegalStateException();}catch(Exception e){prefs.edit().putBoolean("autoHistory",false).putBoolean("autoHistoryUnsafe",true).commit();}}
 static boolean enabled(SharedPreferences p){long since=p.getLong("autoHistorySince",0);return p.getBoolean("autoHistory",false)&&!p.getBoolean("autoHistoryUnsafe",false)&&since>0&&since<=System.currentTimeMillis();}
 static void clear(SharedPreferences p){p.edit().putBoolean("autoHistory",false).putLong("autoHistorySince",System.currentTimeMillis()).remove(PREF).commit();}
 static JSONArray eligible(SharedPreferences p,JSONArray list)throws Exception{long since=p.getLong("autoHistorySince",0),now=System.currentTimeMillis();if(since<=0||since>now||list==null||list.length()>300)throw new IllegalStateException();JSONArray blocked=read(p),out=new JSONArray();HashSet<String> seen=new HashSet<>();for(int i=0;i<blocked.length();i++)seen.add(blocked.getString(i));for(int i=0;i<list.length();i++){JSONObject x=list.optJSONObject(i);if(x==null)continue;long t=x.optLong("time",0);if(t>=since&&t<=now&&!seen.contains(AutoSync.hash(x.optString("url"))))out.put(x);}return out;}
 static JSONObject payload(SharedPreferences p,JSONArray h,JSONObject c)throws Exception{return LibrarySync.payload(new JSONArray(),eligible(p,h),c);}
 static JSONArray merge(SharedPreferences p,JSONArray local,JSONObject data)throws Exception{LibrarySync.check(data);if(!"library-data".equals(data.optString("t"))||data.has("bookmarks"))throw new IllegalArgumentException();return HistoryIO.merge(local,LibrarySync.entries(eligible(p,data.optJSONArray("history")),true));}
}

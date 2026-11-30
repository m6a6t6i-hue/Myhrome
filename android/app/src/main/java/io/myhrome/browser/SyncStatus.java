package io.myhrome.browser;
import android.content.SharedPreferences;
import org.json.*;
import java.util.*;

final class SyncStatus {
 static final String PREF="sync-received";
 static String key(JSONObject p,JSONObject c)throws Exception{if(p==null||!Pairing.validId(p.optString("id"))||!Pairing.allows(p,c)||!(AutoSync.valid(c)||AutoHistory.valid(c)))throw new IllegalArgumentException();return Pairing.mac(Pairing.unhex(p.optString("secret")),"myhrome-sync-received:"+p.optString("id")+":"+c.optString("kind"));}
 static JSONObject read(SharedPreferences prefs)throws Exception{String raw=prefs.getString(PREF,null);if(raw==null)return new JSONObject();if(!raw.startsWith("v1:")||raw.length()>16000)throw new IllegalStateException();String plain=Vault.read(prefs,PREF,null);if(plain==null)throw new IllegalStateException();JSONObject data=new JSONObject(plain);if(data.length()>60)throw new IllegalStateException();return data;}
 static long last(SharedPreferences prefs,JSONObject p,JSONObject c){try{long t=read(prefs).optLong(key(p,c),0);return t>0&&t<=System.currentTimeMillis()?t:0;}catch(Exception e){return 0;}}
 static void received(SharedPreferences prefs,JSONObject p,JSONObject c){try{JSONObject data=read(prefs);long now=System.currentTimeMillis();String k=key(p,c);data.put(k,now);while(data.length()>60){String oldest=null;long time=Long.MAX_VALUE;Iterator<String> it=data.keys();while(it.hasNext()){String id=it.next();long t=data.optLong(id,0);if(!id.equals(k)&&t<time){oldest=id;time=t;}}if(oldest==null)return;data.remove(oldest);}String sealed=Vault.seal(data.toString());if(sealed.startsWith("v1:"))prefs.edit().putString(PREF,sealed).commit();}catch(Exception ignored){}}
}

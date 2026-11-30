package io.myhrome.browser;
import android.content.SharedPreferences;
import org.json.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.security.MessageDigest;
final class Pairing {
 static final String PAIR="library-pair-v1",TRUSTED="library-paired-v1",DEVICE="device-pair-v1",PREF="sync-pairs";
 static boolean deviceScope(JSONObject o){return DEVICE.equals(o.optString("kind"))&&o.opt("bookmarks") instanceof Boolean&&o.opt("history") instanceof Boolean;}
 static boolean validId(String id){return id!=null&&id.matches("[A-Za-z0-9_-]{1,100}");}
 static boolean validSecret(String s){return s!=null&&s.matches("[0-9a-f]{64}");}
 static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
 static byte[] unhex(String s){if(!validSecret(s))throw new IllegalArgumentException();byte[] b=new byte[32];for(int i=0;i<32;i++)b[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);return b;}
 static String mac(byte[] k,String m)throws Exception{Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(k,"HmacSHA256"));return hex(mac.doFinal(m.getBytes(StandardCharsets.UTF_8)));}
 static String derive(byte[] key,String id)throws Exception{return mac(key,"myhrome-pair-v1:"+id);}
 static String proof(String secret,byte[] key,String id,String role,JSONObject c)throws Exception{if(!"sender".equals(role)&&!"receiver".equals(role))throw new IllegalArgumentException();return mac(unhex(secret),(AutoHistory.KIND.equals(c.optString("kind"))?"myhrome-auto-history-v1:":AutoSync.KIND.equals(c.optString("kind"))?"myhrome-auto-v1:":"myhrome-paired-v1:")+hex(key)+":"+id+":"+role+":"+(c.optBoolean("bookmarks")?"1":"0")+(c.optBoolean("history")?"1":"0"));}
 static String liveProof(String secret,byte[] key,String id,String role)throws Exception{if(!"sender".equals(role)&&!"receiver".equals(role))throw new IllegalArgumentException();return mac(unhex(secret),"myhrome-live-paired-v1:"+hex(key)+":"+id+":"+role);}
 static boolean verify(String value,String expected){return validSecret(value)&&validSecret(expected)&&MessageDigest.isEqual(unhex(value),unhex(expected));}
 static boolean allows(JSONObject p,JSONObject c){return p!=null&&validSecret(p.optString("secret"))&&(!c.optBoolean("bookmarks")||p.optBoolean("bookmarks"))&&(!c.optBoolean("history")||p.optBoolean("history"));}
 static JSONArray read(SharedPreferences prefs)throws Exception{String raw=prefs.getString(PREF,null);if(raw==null)return new JSONArray();if(!raw.startsWith("v1:")||raw.length()>180000)throw new IllegalStateException();String plain=Vault.read(prefs,PREF,null);if(plain==null)throw new IllegalStateException();JSONArray a=new JSONArray(plain);if(a.length()>30)throw new IllegalStateException();for(int i=0;i<a.length();i++){JSONObject p=a.getJSONObject(i);if(!validId(p.optString("id"))||!validSecret(p.optString("secret")))throw new IllegalStateException();}return a;}
 static JSONObject get(SharedPreferences prefs,String id)throws Exception{JSONArray a=read(prefs);for(int i=0;i<a.length();i++){JSONObject p=a.getJSONObject(i);if(id.equals(p.optString("id")))return p;}return null;}
 static void write(SharedPreferences prefs,JSONArray a)throws Exception{String sealed=Vault.seal(a.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString(PREF,sealed).commit())throw new IllegalStateException();}
 static void put(SharedPreferences prefs,SyncHub.Peer peer,String secret,JSONObject c)throws Exception{if(!validId(peer.id)||!validSecret(secret))throw new IllegalArgumentException();JSONArray old=read(prefs),next=new JSONArray();for(int i=0;i<old.length();i++)if(!peer.id.equals(old.getJSONObject(i).optString("id")))next.put(old.getJSONObject(i));if(next.length()>=30)throw new IllegalStateException();next.put(new JSONObject().put("id",peer.id).put("name",SyncHub.cut(peer.name,60)).put("secret",secret).put("bookmarks",c.optBoolean("bookmarks")).put("history",c.optBoolean("history")));write(prefs,next);}
 static void remove(SharedPreferences prefs,String id)throws Exception{JSONArray old=read(prefs),next=new JSONArray();for(int i=0;i<old.length();i++)if(!id.equals(old.getJSONObject(i).optString("id")))next.put(old.getJSONObject(i));write(prefs,next);}
}

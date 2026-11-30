package io.myhrome.browser;
import org.json.*;
import java.util.*;

final class BookmarkConflicts {
 static final int CAP=100;
 static final class Conflict {
  final String peer,name,url,title,folder,remoteTitle,remoteFolder;
  Conflict(String peer,String name,JSONObject local,JSONObject remote){this.peer=peer;this.name=name;url=local.optString("url");title=title(local);folder=local.optString("folder");remoteTitle=title(remote);remoteFolder=remote.optString("folder");}
  String key(){return peer+"\n"+url;}
  String signature(){return new JSONArray(Arrays.asList(title,folder,remoteTitle,remoteFolder)).toString();}
  boolean matches(JSONObject b){return b!=null&&url.equals(b.optString("url"))&&title.equals(title(b))&&folder.equals(b.optString("folder"));}
 }
 static String title(JSONObject b){String t=b.optString("title");return t.isEmpty()?b.optString("url"):t;}
 final LinkedHashMap<String,Conflict> rows=new LinkedHashMap<>();
 final LinkedHashMap<String,String> ignored=new LinkedHashMap<>();
 static JSONObject find(JSONArray list,String url){for(int i=0;i<list.length();i++){JSONObject b=list.optJSONObject(i);if(b!=null&&url.equals(b.optString("url")))return b;}return null;}
 void observe(JSONArray local,JSONObject data,JSONArray deleted,String peer,String name)throws Exception{
  JSONArray remote=LibrarySync.entries(data.optJSONArray("bookmarks"),false);HashSet<String> blocked=new HashSet<>();for(int i=0;i<deleted.length();i++)blocked.add(deleted.getString(i));
  rows.entrySet().removeIf(x->x.getValue().peer.equals(peer));
  for(int i=0;i<remote.length()&&rows.size()<CAP;i++){JSONObject b=remote.getJSONObject(i),a=find(local,b.optString("url"));if(a==null||blocked.contains(AutoSync.hash(b.optString("url"))))continue;Conflict c=new Conflict(peer,name,a,b);if(c.title.equals(c.remoteTitle)&&c.folder.equals(c.remoteFolder))continue;if(c.signature().equals(ignored.get(c.key())))continue;ignored.remove(c.key());rows.put(c.key(),c);}
 }
 ArrayList<Conflict> list(JSONArray local){ArrayList<Conflict> out=new ArrayList<>();for(Conflict c:rows.values())if(c.matches(find(local,c.url)))out.add(c);return out;}
 boolean current(Conflict c,JSONArray local){return rows.get(c.key())==c&&c.matches(find(local,c.url));}
 JSONArray resolve(Conflict c,JSONArray local)throws Exception{if(!current(c,local))return null;JSONArray next=new JSONArray();for(int i=0;i<local.length();i++){JSONObject b=local.getJSONObject(i);if(c.url.equals(b.optString("url")))b=new JSONObject(b.toString()).put("title",c.remoteTitle).put("folder",c.remoteFolder);next.put(b);}return next;}
 void dismiss(Conflict c){if(rows.get(c.key())!=c)return;rows.remove(c.key());if(ignored.size()>=CAP)ignored.remove(ignored.keySet().iterator().next());ignored.put(c.key(),c.signature());}
}

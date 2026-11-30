package io.myhrome.browser;
import org.json.*;
final class BackupLibrary {
 static String pack(JSONArray b,JSONArray h,boolean history)throws Exception{return new JSONObject().put("format","myhrome-backup-v1").put("data",LibrarySync.payload(b,h,new JSONObject().put("bookmarks",true).put("history",history))).toString();}
 static JSONObject unpack(String text)throws Exception{JSONObject root=new JSONObject(text),data=root.getJSONObject("data");if(root.length()!=2||!"myhrome-backup-v1".equals(root.optString("format"))||!"library-data".equals(data.optString("t"))||data.optJSONArray("bookmarks")==null||data.length()!=(data.has("history")?3:2))throw new IllegalArgumentException();JSONObject c=new JSONObject().put("bookmarks",true).put("history",data.has("history"));JSONArray[] clean=LibrarySync.merge(new JSONArray(),new JSONArray(),data,c);return LibrarySync.payload(clean[0],clean[1],c);}
 static JSONArray[] merge(JSONArray b,JSONArray h,JSONObject data)throws Exception{return LibrarySync.merge(b,h,data,new JSONObject().put("bookmarks",true).put("history",data.has("history")));}
}

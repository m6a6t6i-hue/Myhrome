package io.myhrome.browser;
import org.json.*;
final class BackupLibrary {
 static String pack(JSONArray b,JSONArray h,boolean history)throws Exception{return new JSONObject().put("format","myhrome-backup-v1").put("data",LibrarySync.payload(b,h,new JSONObject().put("bookmarks",true).put("history",history))).toString();}
 static JSONObject unpack(String text)throws Exception{JSONObject root=new JSONObject(text),data=root.getJSONObject("data");if(root.length()!=2||!"myhrome-backup-v1".equals(root.optString("format"))||!"library-data".equals(data.optString("t"))||data.optJSONArray("bookmarks")==null||data.length()!=(data.has("history")?3:2))throw new IllegalArgumentException();JSONObject clean=new JSONObject().put("t","library-data").put("bookmarks",LibrarySync.entries(data.optJSONArray("bookmarks"),false));if(data.has("history"))clean.put("history",LibrarySync.entries(data.optJSONArray("history"),true));LibrarySync.check(clean);return clean;}
 static BackupCounts.Count[] preview(JSONArray b,JSONArray h,JSONObject data){return new BackupCounts.Count[]{BackupCounts.count(urls(b),urls(data.optJSONArray("bookmarks")),BookmarkIO.LIMIT),BackupCounts.count(urls(h),urls(data.optJSONArray("history")),HistoryIO.LIMIT)};}
 static java.util.List<String> urls(JSONArray a){java.util.ArrayList<String> out=new java.util.ArrayList<>();if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x!=null)out.add(x.optString("url"));}return out;}
 static JSONArray[] merge(JSONArray b,JSONArray h,JSONObject data)throws Exception{return LibrarySync.merge(b,h,data,new JSONObject().put("bookmarks",true).put("history",data.has("history")));}
}

package io.myhrome.browser;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Environment;
import org.json.*;
import java.util.*;
final class DownloadRuleStore {
    private static final String KEY="localDownloadRules";
    static List<DownloadRules.Rule> load(Context c){List<DownloadRules.Rule> out=new ArrayList<>();try{JSONArray a=new JSONArray(c.getSharedPreferences("myhrome",0).getString(KEY,"[]"));for(int i=0;i<a.length()&&i<64;i++){JSONObject x=a.getJSONObject(i);DownloadRules.Rule r=new DownloadRules.Rule(x.optString("type"),x.optString("pattern"),x.optString("folder"));if(DownloadRules.valid(r))out.add(r);}}catch(Exception ignored){}return out;}
    static boolean save(Context c,List<DownloadRules.Rule> rows){if(rows.size()>64)return false;try{JSONArray a=new JSONArray();for(DownloadRules.Rule r:rows){if(!DownloadRules.valid(r))return false;a.put(new JSONObject().put("type",r.type).put("pattern",r.pattern).put("folder",r.folder));}return c.getSharedPreferences("myhrome",0).edit().putString(KEY,a.toString()).commit();}catch(Exception e){return false;}}
    static String path(List<DownloadRules.Rule> rows,String name,String mime){return Environment.DIRECTORY_DOWNLOADS+"/"+DownloadRules.folder(rows,name,mime);}
    static String display(String relative){int i=relative.indexOf('/');return L.t("Pobrane")+(i<0?"":relative.substring(i));}
}

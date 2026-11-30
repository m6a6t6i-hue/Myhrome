package io.myhrome.browser;
import org.json.*;
import java.util.*;
final class HistoryIO {
    static final int LIMIT=200;
    static JSONArray parse(String text)throws JSONException{
        if(text.startsWith("\uFEFF"))text=text.substring(1);
        Object root=new JSONTokener(text).nextValue();JSONArray items=root instanceof JSONArray?(JSONArray)root:root instanceof JSONObject?((JSONObject)root).optJSONArray("Browser History"):null;
        if(items==null&&root instanceof JSONObject)items=((JSONObject)root).optJSONArray("history");if(items==null)throw new JSONException("Invalid history");
        LinkedHashMap<String,JSONObject> entries=new LinkedHashMap<>();
        for(int i=0;i<items.length();i++){JSONObject r=items.optJSONObject(i);if(r==null)continue;String url=r.optString("url");if(!MediaRules.http(url))continue;
            long time=r.has("time_usec")?r.optLong("time_usec",0)/1000:r.optLong("time",0);if(time<0||time>System.currentTimeMillis()+86400000L)time=0;
            JSONObject old=entries.get(url);if(old!=null&&old.optLong("time")>=time)continue;String title=r.optString("title",url);if(title.length()>512)title=title.substring(0,512);entries.put(url,new JSONObject().put("url",url).put("title",title.isEmpty()?url:title).put("time",time));}
        ArrayList<JSONObject> list=new ArrayList<>(entries.values());list.sort((a,b)->Long.compare(b.optLong("time"),a.optLong("time")));JSONArray result=new JSONArray();for(JSONObject r:list){if(result.length()>=LIMIT)break;result.put(r);}return result;
    }
    static JSONArray merge(JSONArray old,JSONArray incoming){JSONArray next=new JSONArray();HashSet<String> seen=new HashSet<>();for(int i=0;i<old.length();i++){JSONObject r=old.optJSONObject(i);if(r!=null){next.put(r);seen.add(r.optString("url"));}}for(int i=0;i<incoming.length()&&next.length()<LIMIT;i++){JSONObject r=incoming.optJSONObject(i);if(r!=null&&seen.add(r.optString("url")))next.put(r);}return next;}
    static String serialize(JSONArray entries)throws JSONException{return new JSONObject().put("format","myhrome-history").put("history",entries).toString(2);}
}

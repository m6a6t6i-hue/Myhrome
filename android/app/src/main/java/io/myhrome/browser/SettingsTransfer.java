package io.myhrome.browser;
import org.json.*;
import java.util.*;
final class SettingsTransfer {
 static final String KIND="settings-transfer-v1";
 static final List<String> THEMES=Arrays.asList("system","light","dark"),ENGINES=Arrays.asList("Google","DuckDuckGo","Bing","Startpage","Brave Search","Ecosia");
 static JSONObject validate(JSONObject p)throws Exception{if(p==null||p.length()!=3||!THEMES.contains(p.optString("theme"))||!ENGINES.contains(p.optString("engine"))||!(p.opt("lowMotion") instanceof Boolean))throw new IllegalArgumentException();return new JSONObject().put("theme",p.getString("theme")).put("engine",p.getString("engine")).put("lowMotion",p.getBoolean("lowMotion"));}
 static int selection(int choice){switch(choice){case 1:return 7;case 2:return 1;case 3:return 2;case 4:return 4;default:throw new IllegalArgumentException();}}
 static JSONObject payload(int theme,String engine,boolean lowMotion)throws Exception{return validate(new JSONObject().put("theme",THEMES.get(Math.max(0,Math.min(2,theme)))).put("engine",engine).put("lowMotion",lowMotion));}
}

package io.myhrome.browser;
import android.content.SharedPreferences;
import org.json.JSONObject;
final class FormProfile {
 static final String PREF="form-profile";
 static final String[] KEYS={"given-name","family-name","email","tel","organization","address-line1","address-line2","address-level2","address-level1","postal-code","country-name"};
 static JSONObject normalize(JSONObject input)throws Exception{JSONObject p=new JSONObject();for(String k:KEYS){String v=input.optString(k,"").trim();if(v.length()>512)v=v.substring(0,512);if(!v.isEmpty()&&v.indexOf('\0')<0)p.put(k,v);}return p;}
 static JSONObject read(SharedPreferences prefs)throws Exception{String raw=prefs.getString(PREF,null);if(raw==null)return new JSONObject();if(!raw.startsWith("v1:")||raw.length()>65536)throw new java.io.IOException();String value=Vault.read(prefs,PREF,null);if(value==null)throw new java.io.IOException();return normalize(new JSONObject(value));}
 static void write(SharedPreferences prefs,JSONObject input)throws Exception{JSONObject p=normalize(input);if(p.length()==0){if(!prefs.edit().remove(PREF).commit())throw new java.io.IOException();return;}String sealed=Vault.seal(p.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString(PREF,sealed).commit())throw new java.io.IOException();}
 static JSONObject expanded(JSONObject input)throws Exception{JSONObject p=normalize(input);p.put("name",(p.optString("given-name")+" "+p.optString("family-name")).trim());String a=p.optString("address-line1"),b=p.optString("address-line2");p.put("street-address",a.isEmpty()?b:b.isEmpty()?a:a+", "+b);return p;}
}

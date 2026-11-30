package io.myhrome.browser;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/** Interface language. Polish strings are the keys; English comes from assets/i18n/en.json. */
final class L {
    private static volatile Map<String,String> en = new HashMap<>();
    private static volatile boolean english;

    static void init(Context c){
        String pick=c.getSharedPreferences("myhrome",Context.MODE_PRIVATE).getString("lang","system");
        english="en".equals(pick)||(!"pl".equals(pick)&&!"pl".equals(Locale.getDefault().getLanguage()));
        if(!english||!en.isEmpty())return;
        try(InputStream in=c.getAssets().open("i18n/en.json")){
            ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[16384];int n;while((n=in.read(b))>0)out.write(b,0,n);
            JSONObject o=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));Map<String,String> m=new HashMap<>();
            for(Iterator<String> k=o.keys();k.hasNext();){String key=k.next();m.put(key,o.optString(key,key));}
            en=m;
        }catch(Exception e){android.util.Log.w("Myhrome","i18n",e);}
    }
    static boolean english(){return english;}
    static String t(String s){if(!english||s==null)return s;String v=en.get(s);return v==null?s:v;}
    static String[] locales(){return english?new String[]{"en-US","en"}:new String[]{"pl-PL","pl","en-US","en"};}
}

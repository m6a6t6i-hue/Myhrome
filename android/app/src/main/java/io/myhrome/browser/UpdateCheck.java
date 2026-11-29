package io.myhrome.browser;

import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
import org.json.JSONArray;
import org.json.JSONObject;

final class UpdateCheck {
    static final String PAGE="https://myappz.kanik.dev/#pobierz";
    static final String API="https://api.github.com/repos/m6a6t6i-hue/Myhrome/releases/tags/build-latest";
    private static final String VERSION="([0-9]{1,8}\\.[0-9]{1,8}\\.[0-9]{1,8})";
    private static final Pattern APK=Pattern.compile("Myhrome-"+VERSION+"-arm64\\.apk");
    private static final Pattern EXE=Pattern.compile("Myhrome-"+VERSION+"-Setup\\.exe");
    static final class Result {final String status,version;Result(String s,String v){status=s;version=v;}}
    static boolean newer(String a,String b){return UpdateVersion.newer(a,b);}
    static String releaseVersion(JSONObject release){
        if(release.optBoolean("draft"))return null;
        JSONArray assets=release.optJSONArray("assets");if(assets==null)return null;
        String apk=null,exe=null;
        for(int i=0;i<assets.length();i++){
            JSONObject a=assets.optJSONObject(i);if(a==null||!"uploaded".equals(a.optString("state"))||a.optLong("size")<=0)continue;
            String name=a.optString("name");Matcher x=APK.matcher(name),y=EXE.matcher(name);
            if(x.matches())apk=x.group(1);if(y.matches())exe=y.group(1);
        }
        return apk!=null&&apk.equals(exe)?apk:null;
    }
    static Result check(String local)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(API).openConnection();
        c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setUseCaches(false);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","Myhrome-update-check");
        try{
            if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>1024*1024)throw new IOException("Response too large");out.write(b,0,n);}}
            String v=releaseVersion(new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)));
            return v==null?new Result("building",null):new Result(newer(v,local)?"available":"current",v);
        }finally{c.disconnect();}
    }
}

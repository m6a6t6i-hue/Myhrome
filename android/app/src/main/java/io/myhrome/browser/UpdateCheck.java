package io.myhrome.browser;

import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONObject;

final class UpdateCheck {
    static final String PAGE="https://myappz.kanik.dev/#pobierz";
    static final String API="https://api.github.com/repos/m6a6t6i-hue/Myhrome/releases/tags/build-latest";
    static final class Result {final String status,version,url;Result(String s,String v){this(s,v,null);}Result(String s,String v,String u){status=s;version=v;url=u;}}
    static boolean newer(String a,String b){return UpdateVersion.newer(a,b);}
    static UpdateAssets.Asset releaseAsset(JSONObject release){
        if(release.optBoolean("draft")||!"build-latest".equals(release.optString("tag_name")))return null;
        JSONArray assets=release.optJSONArray("assets");if(assets==null)return null;
        ArrayList<UpdateAssets.Entry> entries=new ArrayList<>();
        for(int i=0;i<assets.length();i++){
            JSONObject a=assets.optJSONObject(i);if(a==null)continue;
            Object size=a.opt("size");long bytes=size instanceof Number?((Number)size).longValue():0;
            entries.add(new UpdateAssets.Entry(a.optString("name"),a.optString("state"),bytes,a.optString("digest")));
        }
        return UpdateAssets.select(entries);
    }
    static String releaseVersion(JSONObject release){UpdateAssets.Asset asset=releaseAsset(release);return asset==null?null:asset.version;}
    static Result check(String local)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(API).openConnection();
        c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setUseCaches(false);c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","Myhrome-update-check");
        try{
            if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>1024*1024)throw new IOException("Response too large");out.write(b,0,n);}}
            UpdateAssets.Asset asset=releaseAsset(new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)));
            return asset==null?new Result("building",null):new Result(newer(asset.version,local)?"available":"current",asset.version,asset.url);
        }finally{c.disconnect();}
    }
}

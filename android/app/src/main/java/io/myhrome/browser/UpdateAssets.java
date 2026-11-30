package io.myhrome.browser;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
final class UpdateAssets {
    private static final Pattern APK=Pattern.compile("Myhrome-([0-9]{1,8}\\.[0-9]{1,8}\\.[0-9]{1,8})-arm64\\.apk");
    private static final String BASE="https://github.com/m6a6t6i-hue/Myhrome/releases/download/build-latest/";
    static boolean isDirectApk(String url){return url!=null&&url.startsWith(BASE)&&APK.matcher(url.substring(BASE.length())).matches();}
    static final class Entry {
        final String name,state,digest;final long size;
        Entry(String n,String s,long z,String d){name=n;state=s;size=z;digest=d;}
    }
    static final class Asset {
        final String version,url;
        Asset(String v,String n){version=v;url=BASE+n;}
    }
    private static boolean valid(Entry a){return a!=null&&"uploaded".equals(a.state)&&a.size>0&&a.digest!=null&&a.digest.matches("(?i)sha256:[0-9a-f]{64}");}
    static Asset select(Iterable<Entry> entries){
        Map<String,Entry> names=new HashMap<>();
        for(Entry a:entries){if(a==null||a.name==null)continue;names.put(a.name,names.containsKey(a.name)?null:a);}
        Asset best=null;
        for(Map.Entry<String,Entry> p:names.entrySet()){
            String name=p.getKey();Matcher m=APK.matcher(name);
            if(!m.matches()||!valid(p.getValue())||!valid(names.get(name+".sha256")))continue;
            String version=m.group(1);if(best==null||UpdateVersion.newer(version,best.version))best=new Asset(version,name);
        }
        return best;
    }
}

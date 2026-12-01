package io.myhrome.browser;
import android.content.Context;
import org.mozilla.geckoview.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
final class StreamInspector {
 static HlsCatalog.Manifest inspect(GeckoWebExecutor network,String url,String ref){
    WebResponse response=null;try{WebRequest.Builder b=new WebRequest.Builder(url);if(MediaRules.http(ref))b.header("Referer",ref);response=network.fetch(b.build()).poll(5000);if(response==null||response.body==null||response.statusCode<200||response.statusCode>=300)return HlsCatalog.parse(url,null);response.setReadTimeoutMillis(4000);
        try(InputStream in=response.body;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] bytes=new byte[8192];int n;while((n=in.read(bytes))!=-1){if(Thread.currentThread().isInterrupted()||out.size()+n>2*1024*1024)return HlsCatalog.parse(url,null);out.write(bytes,0,n);}HlsCatalog.Manifest result=HlsCatalog.parse(response.uri!=null&&MediaRules.http(response.uri)?response.uri:url,out.toString("UTF-8"));result.requestedUrl=url;return result;}
    }catch(Throwable e){if(e instanceof Error)throw (Error)e;return HlsCatalog.parse(url,null);}finally{if(response!=null&&response.body!=null)try{response.body.close();}catch(Exception ignored){}}
 }
 static List<HlsCatalog.Manifest> inspectAll(Context context,List<String> urls,String ref)throws Exception{
    return inspectAll(context,urls,ref,null);
 }
 static List<HlsCatalog.Manifest> inspectAll(Context context,List<String> urls,String ref,String preferred)throws Exception{
    GeckoWebExecutor network=new GeckoWebExecutor(BrowserRuntime.get(context));ExecutorService pool=Executors.newFixedThreadPool(4);List<Callable<HlsCatalog.Manifest>> jobs=new ArrayList<>();
    try{for(String url:urls)jobs.add(()->inspect(network,url,ref));List<Future<HlsCatalog.Manifest>> results=pool.invokeAll(jobs,12,TimeUnit.SECONDS);List<HlsCatalog.Manifest> out=new ArrayList<>();for(int i=0;i<results.size();i++){try{out.add(results.get(i).get());}catch(Exception e){out.add(HlsCatalog.parse(urls.get(i),null));}}return HlsCatalog.forPlayer(out,preferred);}
    finally{pool.shutdownNow();}
 }
}

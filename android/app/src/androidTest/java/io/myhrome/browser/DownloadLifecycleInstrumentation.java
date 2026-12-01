package io.myhrome.browser;
import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.media.MediaMetadataRetriever;
import java.io.*;
import java.util.*;
import java.util.concurrent.atomic.*;
import org.json.*;

public final class DownloadLifecycleInstrumentation extends Instrumentation {
 static final String BASE="http://127.0.0.1:18991/";
 @Override public void onCreate(Bundle args){super.onCreate(args);start();}
 interface Check {boolean ok()throws Exception;}
 void until(Check check,String desc,long timeout)throws Exception{long end=SystemClock.elapsedRealtime()+timeout;while(SystemClock.elapsedRealtime()<end){if(check.ok())return;Thread.sleep(150);}throw new IOException("Timeout: "+desc);}
 void require(boolean b,String label)throws IOException{if(!b)throw new IOException(label);}
 boolean page(MainActivity a,String url){AtomicBoolean ready=new AtomicBoolean();runOnMainSync(()->ready.set(a.current!=null&&url.equals(a.current.url)&&!a.current.loading&&url.equals(a.current.documentUrl)));return ready.get();}
 Map<String,Uri> completed(MainActivity a)throws Exception{Map<String,Uri> r=new HashMap<>();JSONArray list=new JSONArray(Vault.read(a.getSharedPreferences("myhrome",Context.MODE_PRIVATE),"downloads","[]"));for(int i=0;i<list.length();i++){JSONObject x=list.getJSONObject(i);r.put(x.getString("name"),Uri.parse(x.getString("uri")));}return r;}
 long bytes(Context c,Uri uri)throws Exception{try(InputStream in=c.getContentResolver().openInputStream(uri)){if(in==null)throw new IOException("No output");long total=0;byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)total+=n;return total;}}
 @Override public void onStart(){Bundle result=new Bundle();try{
   Intent intent=new Intent(Intent.ACTION_VIEW,Uri.parse(BASE+"page-a")).setClass(getTargetContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
   MainActivity a=(MainActivity)startActivitySync(intent);until(()->page(a,BASE+"page-a"),"first page",60000);
   runOnMainSync(()->a.navigate(a.current,BASE+"page-b"));until(()->page(a,BASE+"page-b"),"second page",45000);
   AtomicInteger accepted=new AtomicInteger();
   runOnMainSync(()->{
     for(int i=1;i<=3;i++)if(DownloadService.enqueueOwned(a,BASE+"video"+i+".mp4",BASE+"page-b","video"+i+".mp4","video","original",null,null,null,true,true))accepted.incrementAndGet();
     if(DownloadService.enqueueOwned(a,BASE+"playlist.m3u8",BASE+"page-b","qa-hls","stream","original",null,null,null,true,true))accepted.incrementAndGet();
     if(DownloadService.enqueueOwned(a,BASE+"video4.mp4",BASE+"page-b","qa-clip","video","original",null,null,null,true,true,1000,4000))accepted.incrementAndGet();
   });
   require(accepted.get()==5,"five tasks accepted");require(DownloadService.activeDownloads().size()==5,"queue populated before navigation");
   runOnMainSync(()->a.current.session.goBack());until(()->page(a,BASE+"page-a"),"back navigation",45000);
   runOnMainSync(()->a.closeAllTabs());
   until(()->DownloadService.activeDownloads().isEmpty(),"all jobs terminal after closing tabs",180000);
   List<DownloadService.FailedDownload> failures=DownloadService.failedDownloads();if(!failures.isEmpty()){StringBuilder errors=new StringBuilder();for(DownloadService.FailedDownload f:failures)errors.append(f.name).append(": ").append(f.error).append("; ");throw new IOException(errors.toString());}
   Map<String,Uri> outputs=completed(a);
   for(int i=1;i<=3;i++){String n="video"+i+".mp4";require(outputs.containsKey(n),"missing "+n);require(bytes(a,outputs.get(n))>100000,"empty "+n);}
   for(String n:new String[]{"qa-hls.mp4","qa-clip - A-B.mp4"}){require(outputs.containsKey(n),"missing "+n+" outputs="+outputs.keySet());try(MediaMetadataRetriever m=new MediaMetadataRetriever()){m.setDataSource(a,outputs.get(n));long ms=Long.parseLong(m.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));require(ms>0&&(!n.contains("A-B")||Math.abs(ms-3000)<=250),"wrong duration "+n+" "+ms);}}
   result.putString("stream","\nDOWNLOAD_LIFETIME_PASS five jobs completed after back and close-all\n");finish(Activity.RESULT_OK,result);
 }catch(Throwable e){result.putString("stream","\nDOWNLOAD_LIFETIME_FAIL "+android.util.Log.getStackTraceString(e));finish(Activity.RESULT_CANCELED,result);}}
}

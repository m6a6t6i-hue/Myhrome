package io.myhrome.browser;
import android.content.Context;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.util.*;
final class ThreatProtection {
 static final String SOURCE="https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-links-ACTIVE-NOW.txt";
 static final long DAY=86400000L,STALE=7*DAY;
 private static volatile Set<String> entries=Collections.emptySet();
 private static volatile long updated=0;
 private static volatile boolean running,failed;
 static boolean matches(String url){return updated>0&&System.currentTimeMillis()-updated<=STALE&&entries.contains(ThreatRules.key(url));}
 static int count(){return updated>0&&System.currentTimeMillis()-updated<=STALE?entries.size():0;}
 static long updated(){return updated;}
 static boolean running(){return running;}
 static boolean failed(){return failed;}
 static synchronized void refresh(Context context){
  if(running)return;running=true;failed=false;Context c=context.getApplicationContext();
  new Thread(()->{
   File file=new File(c.getFilesDir(),"threat-list.txt"),tmp=new File(c.getFilesDir(),"threat-list.tmp");HttpsURLConnection conn=null;
   try{
    if(updated==0&&file.isFile()&&file.length()<=ThreatRules.MAX&&System.currentTimeMillis()-file.lastModified()<=STALE){try{entries=ThreatRules.parse(new FileInputStream(file));updated=file.lastModified();}catch(Exception ignored){}}
    if(updated>0&&System.currentTimeMillis()-updated<DAY)return;
    conn=(HttpsURLConnection)new URL(SOURCE).openConnection();conn.setConnectTimeout(10000);conn.setReadTimeout(15000);conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);conn.setRequestProperty("User-Agent","Myhrome-threat-list");
    if(conn.getResponseCode()!=200)throw new IOException("Unavailable");
    long length=conn.getContentLengthLong();if(length>ThreatRules.MAX)throw new IOException("Too large");
    try(InputStream in=conn.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){byte[] b=new byte[8192];int n,total=0;long started=System.nanoTime();while((n=in.read(b))!=-1){total+=n;if(total>ThreatRules.MAX||System.nanoTime()-started>30000000000L)throw new IOException("Too large or slow");out.write(b,0,n);}}
    Set<String> next=ThreatRules.parse(new FileInputStream(tmp));if(!tmp.renameTo(file))throw new IOException("Cache save failed");entries=next;updated=System.currentTimeMillis();
   }catch(Exception e){failed=true;}finally{if(conn!=null)conn.disconnect();tmp.delete();running=false;}
  },"Myhrome threat list").start();
 }
}

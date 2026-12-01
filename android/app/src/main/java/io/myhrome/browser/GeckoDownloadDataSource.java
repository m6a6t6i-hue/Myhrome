package io.myhrome.browser;
import android.net.Uri;
import androidx.media3.common.C;
import androidx.media3.datasource.BaseDataSource;
import androidx.media3.datasource.DataSpec;
import java.io.*;
import java.util.*;
import org.mozilla.geckoview.*;

// Media3 uses the same runtime-owned HTTP transport as the downloader, never a page or a WebView.
final class GeckoDownloadDataSource extends BaseDataSource {
 private final GeckoWebExecutor network;private final String referer;
 private WebResponse response;private Uri uri;private boolean opened;private long remaining;
 GeckoDownloadDataSource(GeckoWebExecutor network,String referer){super(true);this.network=network;this.referer=referer;}
 @Override public long open(DataSpec spec)throws IOException{
  transferInitializing(spec);
  try{
   if(!MediaRules.http(spec.uri.toString())||spec.httpMethod!=DataSpec.HTTP_METHOD_GET)throw new IOException("Unsupported media request");
   WebRequest.Builder b=new WebRequest.Builder(spec.uri.toString());
   if(MediaRules.http(referer))b.header("Referer",referer);
   b.header("Accept-Encoding","identity");
   if(spec.position!=0||spec.length!=C.LENGTH_UNSET)b.header("Range","bytes="+spec.position+"-"+(spec.length==C.LENGTH_UNSET?"":Long.toString(Math.addExact(spec.position,spec.length-1))));
   try{response=network.fetch(b.build()).poll(30000);}catch(Throwable e){if(e instanceof Error)throw (Error)e;throw new IOException("Media connection failed",e);}
   if(response==null||response.body==null||response.statusCode!=200&&response.statusCode!=206)throw new IOException("HTTP "+(response==null?"no response":response.statusCode));
   response.setReadTimeoutMillis(30000);uri=Uri.parse(response.uri==null?spec.uri.toString():response.uri);
   long available=-1;String n=DownloadFilename.header(response.headers,"Content-Length");try{available=Long.parseLong(n);}catch(Exception ignored){}
   if(response.statusCode==206&&!DownloadResumePolicy.matches(DownloadFilename.header(response.headers,"Content-Range"),spec.position,-1))throw new IOException("Invalid media byte range");
   if(response.statusCode==200&&spec.position>0){long left=spec.position;byte[] buf=new byte[32768];while(left>0){int read=response.body.read(buf,0,(int)Math.min(left,buf.length));if(read<0)throw new EOFException("Media seek beyond end");if(read>0)left-=read;}if(available>=0)available=Math.max(0,available-spec.position);}
   remaining=spec.length!=C.LENGTH_UNSET?spec.length:available;
   opened=true;transferStarted(spec);return remaining;
  }catch(Exception e){close();if(e instanceof IOException)throw (IOException)e;throw new IOException(e);}
 }
 @Override public int read(byte[] b,int offset,int length)throws IOException{
  if(length==0)return 0;if(remaining==0)return C.RESULT_END_OF_INPUT;
  int n=response.body.read(b,offset,remaining<0?length:(int)Math.min(length,remaining));
  if(n<0){if(remaining>0)throw new EOFException("Incomplete media response");return C.RESULT_END_OF_INPUT;}
  if(n>0){if(remaining>=0)remaining-=n;bytesTransferred(n);}return n;
 }
 @Override public Uri getUri(){return uri;}
 @Override public Map<String,List<String>> getResponseHeaders(){Map<String,List<String>> out=new LinkedHashMap<>();if(response!=null&&response.headers!=null)for(Map.Entry<String,String> h:response.headers.entrySet())if(h.getKey()!=null&&h.getValue()!=null)out.put(h.getKey(),Collections.singletonList(h.getValue()));return out;}
 @Override public void close(){try{if(response!=null&&response.body!=null)response.body.close();}catch(Exception ignored){}finally{response=null;uri=null;if(opened){opened=false;transferEnded();}}}
}

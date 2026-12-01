package io.myhrome.browser;
import android.content.Context;
import android.os.*;
import androidx.media3.common.*;
import androidx.media3.common.util.Clock;
import androidx.media3.datasource.*;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.transformer.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.mozilla.geckoview.GeckoWebExecutor;
final class StreamExport {
 interface Status {boolean cancelled();void progress(int p);default void bytesTransferred(int count){}}
 static void run(Context ctx,String url,String ref,String mime,File out,boolean audio,Status status)throws Exception{
  run(ctx,url,ref,mime,out,audio,status,-1,-1);
 }
 static void run(Context ctx,String url,String ref,String mime,File out,boolean audio,Status status,long startMs,long endMs)throws Exception{
  GeckoWebExecutor network=new GeckoWebExecutor(BrowserRuntime.get(ctx));
  HandlerThread thread=new HandlerThread("Myhrome media export");thread.start();Handler h=new Handler(thread.getLooper());CountDownLatch done=new CountDownLatch(1);Transformer[] t={null};Exception[] error={null};
  h.post(()->{try{DataSource.Factory http=()->new GeckoDownloadDataSource(network,ref);
   DefaultDataSource.Factory sources=new DefaultDataSource.Factory(ctx,http);
   sources.setTransferListener(new TransferListener(){
    public void onTransferInitializing(DataSource source,DataSpec spec,boolean network){}
    public void onTransferStart(DataSource source,DataSpec spec,boolean network){}
    public void onBytesTransferred(DataSource source,DataSpec spec,boolean network,int count){if(network)status.bytesTransferred(count);}
    public void onTransferEnd(DataSource source,DataSpec spec,boolean network){}
   });
   DefaultAssetLoaderFactory loader=new DefaultAssetLoaderFactory(ctx,new DefaultDecoderFactory.Builder(ctx).build(),Clock.DEFAULT,new DefaultMediaSourceFactory(sources),new DataSourceBitmapLoader.Builder(ctx).build());
   t[0]=new Transformer.Builder(ctx).setLooper(thread.getLooper()).setMaxDelayBetweenMuxerSamplesMs(C.TIME_UNSET).setAssetLoaderFactory(loader).addListener(new Transformer.Listener(){
    @Override public void onCompleted(Composition c,ExportResult r){done.countDown();}
    @Override public void onError(Composition c,ExportResult r,ExportException e){error[0]=new IOException(L.t("Nie udało się zapisać strumienia (")+e.getErrorCodeName()+").",e);done.countDown();}
   }).build();MediaItem.Builder builder=new MediaItem.Builder().setUri(url).setMimeType(mime);if(startMs>=0)builder.setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setStartPositionMs(startMs).setEndPositionMs(endMs).build());MediaItem item=builder.build();t[0].start(new EditedMediaItem.Builder(item).setRemoveVideo(audio).build(),out.getAbsolutePath());
  }catch(Exception e){error[0]=e;done.countDown();}});
  long[] grow={out.length(),System.currentTimeMillis()};try{while(!done.await(400,TimeUnit.MILLISECONDS)){if(status.cancelled())throw new InterruptedIOException(L.t("Anulowano"));long len=out.length(),now=System.currentTimeMillis();if(len!=grow[0]){grow[0]=len;grow[1]=now;}else if(now-grow[1]>60000)throw new IOException(L.t("Zapis strumienia utknął. Spróbuj ponownie albo nagraj materiał."));h.post(()->{if(t[0]!=null){ProgressHolder p=new ProgressHolder();if(t[0].getProgress(p)==Transformer.PROGRESS_STATE_AVAILABLE)status.progress(p.progress);}});}if(error[0]!=null)throw error[0];}
  finally{CountDownLatch stopped=new CountDownLatch(1);h.post(()->{try{if(t[0]!=null)t[0].cancel();}finally{stopped.countDown();thread.quitSafely();}});stopped.await(10,TimeUnit.SECONDS);}
 }
}

package io.myhrome.browser;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.view.Surface;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;

public class CaptureService extends Service {
 static volatile boolean active;static final String STATE="io.myhrome.capture.STATE",STOP="stop";private volatile boolean stop;
 @Override public IBinder onBind(Intent i){return null;}
 @Override public int onStartCommand(Intent i,int f,int id){
  if(i==null||STOP.equals(i.getAction())){stop=true;if(!active)stopSelf();return START_NOT_STICKY;}if(active)return START_NOT_STICKY;
  NotificationManager nm=getSystemService(NotificationManager.class);nm.createNotificationChannel(new NotificationChannel("capture",L.t("Nagrywanie"),NotificationManager.IMPORTANCE_LOW));
  PendingIntent end=PendingIntent.getService(this,94,new Intent(this,CaptureService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  startForeground(94,new Notification.Builder(this,"capture").setSmallIcon(android.R.drawable.presence_video_online).setContentTitle(L.t("Nagrywanie Myhrome")).setOngoing(true).addAction(new Notification.Action.Builder(null,L.t("Zakończ"),end).build()).build(),ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
  active=true;stop=false;state(null);new Thread(()->capture(i),"Myhrome recorder").start();return START_NOT_STICKY;
 }
 void state(String msg){sendBroadcast(new Intent(STATE).setPackage(getPackageName()).putExtra("message",msg));}
 static final class Track {MediaCodec codec;int index=-1;long first=-1;boolean eos;final MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
  void close(){if(codec!=null){try{codec.stop();}catch(Exception ignored){}codec.release();}}}
 static final class Sample {final Track t;final byte[] data;final long time;final int flags;
  Sample(Track t,ByteBuffer buf){this.t=t;time=t.info.presentationTimeUs;flags=t.info.flags;data=new byte[t.info.size];buf.position(t.info.offset);buf.limit(t.info.offset+t.info.size);buf.get(data);}
  void put(MediaMuxer m){if(t.first<0)t.first=time;MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();info.set(0,data.length,Math.max(0,time-t.first),flags);m.writeSampleData(t.index,ByteBuffer.wrap(data),info);}}
 void capture(Intent i){
  boolean only=i.getBooleanExtra("audio",false),heard=false,published=false,started=false;String result,mime=only?"audio/mp4":"video/mp4",name="Myhrome-"+System.currentTimeMillis()+(only?".m4a":".mp4");
  Track a=new Track(),v=new Track();List<Track> tracks=only?Collections.singletonList(a):Arrays.asList(a,v);
  MediaProjection projection=null;VirtualDisplay display=null;Surface surface=null;AudioRecord input=null;MediaMuxer mux=null;ParcelFileDescriptor fd=null;Uri uri=null;
  MediaProjection.Callback callback=new MediaProjection.Callback(){@Override public void onStop(){stop=true;}};
  try{
   projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,i.getParcelableExtra("grant"));projection.registerCallback(callback,new Handler(Looper.getMainLooper()));
   int rate=48000,ch=AudioFormat.CHANNEL_IN_STEREO;
   AudioFormat format=new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(ch).build();
   input=new AudioRecord.Builder().setAudioFormat(format).setAudioPlaybackCaptureConfig(new AudioPlaybackCaptureConfiguration.Builder(projection).addMatchingUid(android.os.Process.myUid()).build()).setBufferSizeInBytes(Math.max(16384,2*AudioRecord.getMinBufferSize(rate,ch,AudioFormat.ENCODING_PCM_16BIT))).build();
   MediaFormat af=MediaFormat.createAudioFormat("audio/mp4a-latm",rate,2);af.setInteger(MediaFormat.KEY_AAC_PROFILE,MediaCodecInfo.CodecProfileLevel.AACObjectLC);af.setInteger(MediaFormat.KEY_BIT_RATE,192000);
   a.codec=MediaCodec.createEncoderByType("audio/mp4a-latm");a.codec.configure(af,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);a.codec.start();
   if(!only){DisplayMetrics dm=getResources().getDisplayMetrics();float k=Math.min(1f,1920f/Math.max(dm.widthPixels,dm.heightPixels));int w=Math.max(16,(int)(dm.widthPixels*k)/16*16),h=Math.max(16,(int)(dm.heightPixels*k)/16*16);
    MediaFormat vf=MediaFormat.createVideoFormat("video/avc",w,h);vf.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);vf.setInteger(MediaFormat.KEY_BIT_RATE,6000000);vf.setInteger(MediaFormat.KEY_FRAME_RATE,30);vf.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,2);
    v.codec=MediaCodec.createEncoderByType("video/avc");v.codec.configure(vf,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);surface=v.codec.createInputSurface();v.codec.start();display=projection.createVirtualDisplay("Myhrome",w,h,dm.densityDpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,surface,null,null);}
   ContentValues values=new ContentValues();values.put(MediaStore.Downloads.DISPLAY_NAME,name);values.put(MediaStore.Downloads.MIME_TYPE,mime);String outputPath=DownloadRuleStore.path(DownloadRuleStore.load(this),name,mime);values.put(MediaStore.Downloads.RELATIVE_PATH,outputPath);values.put(MediaStore.Downloads.IS_PENDING,1);
   DownloadCleanup.ensure(this);uri=getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(uri==null)throw new IOException(L.t("Brak miejsca na plik."));fd=getContentResolver().openFileDescriptor(uri,"rw");mux=new MediaMuxer(fd.getFileDescriptor(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
   input.startRecording();long samples=0,deadline=0,start=SystemClock.elapsedRealtime();boolean aEnd=false,vEnd=false;byte[] pcm=new byte[8192];ArrayList<Sample> queue=new ArrayList<>();int queued=0;
   while(!a.eos||(!only&&!v.eos)){if(stop&&deadline==0)deadline=SystemClock.elapsedRealtime()+6000;if(deadline!=0&&SystemClock.elapsedRealtime()>deadline)throw new IOException(L.t("Nie można zakończyć pliku."));
    if(!aEnd){int idx=a.codec.dequeueInputBuffer(2000);if(idx>=0){ByteBuffer b=a.codec.getInputBuffer(idx);b.clear();int n=stop?0:input.read(pcm,0,Math.min(b.remaining(),pcm.length)/4*4);if(n<0)throw new IOException(L.t("System przerwał przechwytywanie dźwięku."));if(!heard)for(int j=0;j<n;j++)if(pcm[j]!=0){heard=true;break;}b.put(pcm,0,n);aEnd=stop&&n==0;a.codec.queueInputBuffer(idx,0,n,samples*1000000/rate,aEnd?MediaCodec.BUFFER_FLAG_END_OF_STREAM:0);samples+=n/4;}}
    if(stop&&!only&&!vEnd){v.codec.signalEndOfInputStream();vEnd=true;}
    for(Track t:tracks)while(!t.eos){int idx=t.codec.dequeueOutputBuffer(t.info,0);if(idx==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){t.index=mux.addTrack(t.codec.getOutputFormat());if(a.index>=0&&(only||v.index>=0)){mux.start();started=true;for(Sample s:queue)s.put(mux);queue.clear();}continue;}if(idx<0)break;
     if(t.info.size>0&&(t.info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){Sample s=new Sample(t,t.codec.getOutputBuffer(idx));if(started)s.put(mux);else{queue.add(s);queued+=s.data.length;if(queued>8388608)throw new IOException(L.t("Brak ścieżki odtwarzacza."));}}
     t.eos=(t.info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;t.codec.releaseOutputBuffer(idx,false);}
    if(!started&&SystemClock.elapsedRealtime()-start>8000)throw new IOException(L.t("Odtwarzacz nie przekazał obrazu lub dźwięku."));
   }
   if(!started||only&&!heard)throw new IOException(L.t("System nie przekazał dźwięku."));mux.stop();started=false;mux.release();mux=null;fd.close();fd=null;values.clear();values.put(MediaStore.Downloads.IS_PENDING,0);if(getContentResolver().update(uri,values,null,null)!=1)throw new IOException(L.t("Nie można zapisać pliku."));published=true;DownloadService.remember(this,name,uri,mime);result=heard?L.t("Zapis do:")+" "+DownloadRuleStore.display(outputPath):L.t("Zapisano obraz. Odtwarzacz nie przekazał słyszalnego dźwięku.");
  }catch(Exception e){result=e.getMessage()==null?L.t("Nagranie przerwane."):e.getMessage();}
  finally{if(input!=null){try{input.stop();}catch(Exception ignored){}input.release();}if(display!=null)display.release();if(surface!=null)surface.release();a.close();v.close();if(mux!=null){try{if(started)mux.stop();}catch(Exception ignored){}mux.release();}if(fd!=null)try{fd.close();}catch(Exception ignored){}if(!published&&uri!=null)getContentResolver().delete(uri,null,null);if(projection!=null){projection.unregisterCallback(callback);projection.stop();}active=false;}
  state(result);stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
 }
 @Override public void onDestroy(){stop=true;super.onDestroy();}
}

package io.myhrome.browser;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.database.Cursor;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.*;
import org.mozilla.geckoview.*;

public final class DownloadService extends Service {
    private static final String CHANNEL="myhrome-downloads";
    private static final AtomicInteger IDS=new AtomicInteger(100);
    private static final ConcurrentHashMap<Integer,Task> TASKS=new ConcurrentHashMap<>();
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private NotificationManager notifications;
    private GeckoWebExecutor network;
    private static final class Task {
        int id;String url,referer,name,kind,mode;volatile boolean cancelled;volatile InputStream input;WebResponse response;long received,total,notified;
    }
    public static void enqueue(Context context,String url,String referer,String name,String kind,String mode,WebResponse response){
        if(!MediaRules.http(url)){close(response);return;}
        if(TASKS.size()>=8){close(response);android.widget.Toast.makeText(context,"Kolejka pobierania jest pełna",android.widget.Toast.LENGTH_SHORT).show();return;}
        Task task=new Task();task.id=IDS.incrementAndGet();task.url=url;task.referer=referer;task.kind=kind;task.mode=mode;task.response=response;
        name=MediaRules.filename("https://download.invalid/"+Uri.encode(name));
        if("audio".equals(mode))name=name.replaceAll("\\.[A-Za-z0-9]{2,6}$","")+".m4a";
        else if("stream".equals(kind))name=name.replaceAll("\\.[A-Za-z0-9]{2,6}$","")+".mp4";
        task.name=name;TASKS.put(task.id,task);
        try{context.startForegroundService(new Intent(context,DownloadService.class).putExtra("id",task.id));}catch(Exception e){TASKS.remove(task.id);close(response);android.widget.Toast.makeText(context,"Nie można uruchomić pobierania",android.widget.Toast.LENGTH_SHORT).show();}
    }
    private static void close(WebResponse response){if(response!=null&&response.body!=null)try{response.body.close();}catch(Exception ignored){}}
    @Override public void onCreate(){super.onCreate();notifications=getSystemService(NotificationManager.class);notifications.createNotificationChannel(new NotificationChannel(CHANNEL,"Pobieranie Myhrome",NotificationManager.IMPORTANCE_LOW));network=new GeckoWebExecutor(BrowserRuntime.get(this));}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null){stopSelf();return START_NOT_STICKY;}int id=intent.getIntExtra("id",0);Task task=TASKS.get(id);
        if("cancel".equals(intent.getAction())){if(task!=null){task.cancelled=true;try{if(task.input!=null)task.input.close();}catch(Exception ignored){}}return START_NOT_STICKY;}
        if(task==null){if(TASKS.isEmpty())stopSelf();return START_NOT_STICKY;}
        Notification initial=notification(task,"W kolejce",true).build();
        if(Build.VERSION.SDK_INT>=34)startForeground(100,initial,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);else startForeground(100,initial);
        worker.execute(()->download(task));return START_NOT_STICKY;
    }
    private Notification.Builder notification(Task task,String text,boolean ongoing){
        Intent cancel=new Intent(this,DownloadService.class).setAction("cancel").putExtra("id",task.id);
        PendingIntent cancelIntent=PendingIntent.getService(this,task.id,cancel,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open=PendingIntent.getActivity(this,task.id,new Intent(this,MainActivity.class).putExtra("downloads",true),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle(task.name).setContentText(text).setContentIntent(open).setOnlyAlertOnce(true).setOngoing(ongoing);
        if(ongoing){builder.addAction(new Notification.Action.Builder(null,"Anuluj",cancelIntent).build());if(task.total>0)builder.setProgress(100,(int)Math.min(100,task.received*100/task.total),false);else builder.setProgress(0,0,true);}return builder;
    }
    private void update(Task task,String label){long now=System.currentTimeMillis();if(now-task.notified<600)return;task.notified=now;notifications.notify(100,notification(task,label,true).build());}
    private WebResponse fetch(Task task,String url)throws Exception {
        if(task.cancelled)throw new InterruptedIOException("Anulowano");if(!MediaRules.http(url))throw new IOException("Nieobsługiwany adres pliku");
        WebRequest.Builder request=new WebRequest.Builder(url);if(MediaRules.http(task.referer))request.header("Referer",task.referer);
        WebResponse response;
        try{response=network.fetch(request.build()).poll(30000);}catch(Throwable failure){if(failure instanceof Error)throw (Error)failure;throw new IOException("Nie udało się połączyć ze źródłem",failure);}
        if(response==null)throw new IOException("Źródło nie odpowiedziało");
        response.setReadTimeoutMillis(30000);
        if(response.statusCode<200||response.statusCode>=300||response.body==null){close(response);throw new IOException("Źródło odrzuciło pobieranie ("+response.statusCode+")");}return response;
    }
    private void copy(Task task,InputStream input,OutputStream output)throws Exception{
        task.input=input;byte[] buffer=new byte[128*1024];try(input){int count;while((count=input.read(buffer))!=-1){if(task.cancelled)throw new InterruptedIOException("Anulowano");output.write(buffer,0,count);task.received+=count;update(task,String.format(Locale.ROOT,"%.1f MB",task.received/1048576.0));}}finally{task.input=null;}
    }
    private String manifest(Task task,String url)throws Exception{WebResponse response=fetch(task,url);try(InputStream in=response.body;ByteArrayOutputStream bytes=new ByteArrayOutputStream()){byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(task.cancelled)throw new InterruptedIOException("Anulowano");bytes.write(buffer,0,n);if(bytes.size()>2*1024*1024)throw new IOException("Manifest jest zbyt duży");}return bytes.toString("UTF-8");}}
    private void hls(Task task,OutputStream output)throws Exception {
        String url=task.url;MediaRules.Playlist playlist=null;
        for(int level=0;level<4;level++){playlist=MediaRules.playlist(manifest(task,url),url);if(playlist.variant==null)break;url=playlist.variant;}
        if(playlist==null||playlist.variant!=null)throw new IOException("Zbyt rozbudowany strumień");
        int i=0;for(String segment:playlist.segments){WebResponse response=fetch(task,segment);copy(task,response.body,output);update(task,"Segment "+(++i)+" / "+playlist.segments.size());}
    }
    private Uri createOutput(Task task,String mime)throws Exception {
        ContentValues values=new ContentValues();values.put(MediaStore.Downloads.DISPLAY_NAME,task.name);values.put(MediaStore.Downloads.MIME_TYPE,mime);values.put(MediaStore.Downloads.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/Myhrome");values.put(MediaStore.Downloads.IS_PENDING,1);
        Uri uri=getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(uri==null)throw new IOException("Nie można utworzyć pliku");return uri;
    }
    private void extractAudio(File source,Uri target)throws Exception {
        MediaExtractor extractor=new MediaExtractor();MediaMuxer muxer=null;boolean started=false;
        try{extractor.setDataSource(source.getAbsolutePath());if(extractor.getDrmInitData()!=null)throw new IOException("Materiał jest chroniony DRM");
            int track=-1;MediaFormat format=null;for(int i=0;i<extractor.getTrackCount();i++){MediaFormat candidate=extractor.getTrackFormat(i);if("audio/mp4a-latm".equals(candidate.getString(MediaFormat.KEY_MIME))){track=i;format=candidate;break;}}
            if(track<0)throw new IOException("Brak ścieżki AAC. Inne konwersje audio są dostępne w kliencie Windows.");
            extractor.selectTrack(track);
            try(ParcelFileDescriptor descriptor=getContentResolver().openFileDescriptor(target,"rw")){
                if(descriptor==null)throw new IOException("Nie można otworzyć pliku audio");muxer=new MediaMuxer(descriptor.getFileDescriptor(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);int outputTrack=muxer.addTrack(format);muxer.start();started=true;ByteBuffer buffer=ByteBuffer.allocate(2*1024*1024);MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                while(true){buffer.clear();long sampleSize=extractor.getSampleSize();if(sampleSize>buffer.capacity())throw new IOException("Nietypowo duża próbka audio");int size=extractor.readSampleData(buffer,0);if(size<0)break;MediaCodec.CryptoInfo crypto=new MediaCodec.CryptoInfo();if(extractor.getSampleCryptoInfo(crypto))throw new IOException("Ścieżka audio jest szyfrowana");int flags=0;if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_SYNC)!=0)flags|=MediaCodec.BUFFER_FLAG_KEY_FRAME;if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_PARTIAL_FRAME)!=0)flags|=MediaCodec.BUFFER_FLAG_PARTIAL_FRAME;info.set(0,size,extractor.getSampleTime(),flags);muxer.writeSampleData(outputTrack,buffer,info);extractor.advance();}
                muxer.stop();started=false;
            }
        }finally{extractor.release();if(muxer!=null){if(started)try{muxer.stop();}catch(Exception ignored){}muxer.release();}}
    }
    private void download(Task task){Uri destination=null;File temporary=null;String mime="application/octet-stream";
        try{if(task.cancelled)throw new InterruptedIOException("Anulowano");
            if("stream".equals(task.kind)){
                String manifestText=manifest(task,task.url).trim();boolean hls=manifestText.startsWith("#EXTM3U");
                if(!hls&&!manifestText.contains("<MPD"))throw new IOException("Nie rozpoznano manifestu.");
                if(manifestText.contains("ContentProtection")||manifestText.contains("METHOD=SAMPLE-AES"))throw new IOException("Materiał chroniony.");
                if(hls&&!manifestText.contains("#EXT-X-ENDLIST")&&!manifestText.contains("#EXT-X-STREAM-INF")||manifestText.matches("(?is).*type\\s*=\\s*['\"]dynamic['\"].*"))throw new IOException("Transmisję na żywo można nagrać.");
                boolean audio="audio".equals(task.mode);temporary=File.createTempFile("myhrome-export-",".mp4",getCacheDir());
                StreamExport.run(this,task.url,task.referer,hls?"application/x-mpegURL":"application/dash+xml",temporary,audio,new StreamExport.Status(){public boolean cancelled(){return task.cancelled;}public void progress(int p){update(task,"Zapis strumienia · "+p+"%");}});
                mime=audio?"audio/mp4":"video/mp4";task.total=temporary.length();destination=createOutput(task,mime);try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException("Brak dostępu do pliku.");copy(task,new FileInputStream(temporary),out);}
            }else{
                WebResponse response=task.response!=null?task.response:fetch(task,task.url);task.response=null;
                if(response.body==null)throw new IOException("Źródło nie udostępniło pliku");String content=response.headers.get("Content-Type");if(content==null)content=response.headers.get("content-type");mime=content==null?("audio".equals(task.kind)?"audio/mpeg":"video/mp4"):content.split(";")[0];
                try{task.total=Long.parseLong(response.headers.getOrDefault("Content-Length",response.headers.getOrDefault("content-length","0")));}catch(Exception ignored){}
                if("audio".equals(task.mode)){temporary=File.createTempFile("myhrome-",".media",getCacheDir());try(OutputStream output=new FileOutputStream(temporary)){copy(task,response.body,output);}if(task.cancelled)throw new InterruptedIOException("Anulowano");update(task,"Wyodrębnianie audio");mime="audio/mp4";destination=createOutput(task,mime);extractAudio(temporary,destination);}
                else{destination=createOutput(task,mime);try(OutputStream output=getContentResolver().openOutputStream(destination)){if(output==null)throw new IOException("Nie można otworzyć pliku");copy(task,response.body,output);}}
            }
            if(task.cancelled)throw new InterruptedIOException("Anulowano");ContentValues done=new ContentValues();done.put(MediaStore.Downloads.IS_PENDING,0);getContentResolver().update(destination,done,null,null);remember(this,task.name,destination,mime);
            Notification.Builder completed=notification(task,"Zapisano w Pobrane / Myhrome",false).setSmallIcon(android.R.drawable.stat_sys_download_done);notifications.notify(task.id,completed.build());
        }catch(Exception error){if(destination!=null)try{getContentResolver().delete(destination,null,null);}catch(Exception ignored){}notifications.notify(task.id,notification(task,task.cancelled?"Anulowano":error.getMessage()==null?"Nie udało się pobrać pliku":error.getMessage(),false).build());}
        finally{close(task.response);if(temporary!=null)temporary.delete();TASKS.remove(task.id);if(TASKS.isEmpty()){stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}}
    }
    static synchronized void remember(Context context,String name,Uri uri,String mime){try{android.content.SharedPreferences prefs=context.getSharedPreferences("myhrome",MODE_PRIVATE);JSONArray entries=new JSONArray(prefs.getString("downloads","[]"));JSONObject item=new JSONObject();item.put("name",name);item.put("uri",uri.toString());item.put("mime",mime);JSONArray next=new JSONArray();next.put(item);for(int i=0;i<entries.length()&&next.length()<100;i++)next.put(entries.get(i));prefs.edit().putString("downloads",next.toString()).apply();}catch(Exception ignored){}}
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onDestroy(){worker.shutdown();super.onDestroy();}
    @Override public void onTimeout(int startId,int fgsType){for(Task task:TASKS.values())task.cancelled=true;stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
}

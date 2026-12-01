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
    private static final String DOWNLOAD_GROUP="myhrome.downloads";
    private static final int SUMMARY_ID=100;
    private static final AtomicInteger IDS=new AtomicInteger(100);
    private static final ConcurrentHashMap<Integer,Task> TASKS=new ConcurrentHashMap<>();
    private static final LinkedHashMap<Integer,FailedDownload> FAILED=new LinkedHashMap<>();
    static final class FailedDownload {
        final int id; final String name,url,referer,kind,mode,variant,error;final long clipStart,clipEnd;
        FailedDownload(Task t){id=t.id;name=t.name;error=t.error;url=t.retryable?t.url:null;referer=t.retryable?t.referer:null;kind=t.kind;mode=t.mode;variant=t.retryable?t.variant:null;clipStart=t.clipStart;clipEnd=t.clipEnd;}
        boolean retryable(){return url!=null;}
    }
    static synchronized List<FailedDownload> failedDownloads(){return new ArrayList<>(FAILED.values());}
    static synchronized void forgetFailed(int id){FAILED.remove(id);}
    static synchronized boolean retry(Context c,int id){
        FailedDownload f=FAILED.get(id);if(f==null||!f.retryable())return false;
        if(!enqueueOwned(c,f.url,f.referer,f.name,f.kind,f.mode,null,f.variant,null,true,true,f.clipStart,f.clipEnd))return false;
        FAILED.remove(id);return true;
    }
    private static synchronized void recordFailure(Task t){if(!t.keepFailure)return;FAILED.put(t.id,new FailedDownload(t));while(FAILED.size()>32)FAILED.remove(FAILED.keySet().iterator().next());}
    private final ExecutorService worker=Executors.newFixedThreadPool(3);
    private final Set<Integer> running=ConcurrentHashMap.newKeySet();
    private NotificationManager notifications;
    private GeckoWebExecutor network;
    private volatile int latestStartId;
    private final Handler speedHandler=new Handler(Looper.getMainLooper());
    private final Runnable speedTick=new Runnable(){public void run(){for(Integer id:running){Task t=TASKS.get(id);if(t!=null&&!t.cancelled)notifyProgress(t);}refreshForeground();speedHandler.postDelayed(this,1000);}};
    private static final class Task {
        int id;String url,referer,kind,mode,variant,outputPath;List<DownloadRules.Rule> rules;long expectedDurationUs=-1,clipStart=-1,clipEnd=-1;boolean expectedAudio,keepFailure,retryable,noAudio;volatile String name,status,error,stage="";volatile boolean cancelled,finalCopy;final java.util.concurrent.atomic.AtomicBoolean submitted=new java.util.concurrent.atomic.AtomicBoolean();volatile InputStream input;WebResponse response;Runnable onFinished;volatile long received,total;long notified;volatile int percent=-1;volatile long etaTotal=-1,etaReceived,etaStart;volatile int etaSegments,etaDone;volatile boolean etaStage;final TransferRate rate=new TransferRate();
    }
    public static void enqueue(Context context,String url,String referer,String name,String kind,String mode,WebResponse response){enqueue(context,url,referer,name,kind,mode,response,null);}
    public static void enqueue(Context context,String url,String referer,String name,String kind,String mode,WebResponse response,String variant){enqueueOwned(context,url,referer,name,kind,mode,response,variant,null);}
    static boolean enqueueOwned(Context context,String url,String referer,String name,String kind,String mode,WebResponse response,String variant,Runnable finished){
        return enqueueOwned(context,url,referer,name,kind,mode,response,variant,finished,false,false);
    }
    static boolean enqueueOwned(Context context,String url,String referer,String name,String kind,String mode,WebResponse response,String variant,Runnable finished,boolean keepFailure,boolean retryable){
        return enqueueOwned(context,url,referer,name,kind,mode,response,variant,finished,keepFailure,retryable,-1,-1);
    }
    static boolean validClip(long a,long b){return a>=0&&b>=a&&b<=86400000&&b-a>=250;}
    static boolean enqueueOwned(Context context,String url,String referer,String name,String kind,String mode,WebResponse response,String variant,Runnable finished,boolean keepFailure,boolean retryable,long clipStart,long clipEnd){
        if((clipStart!=-1||clipEnd!=-1)&&!validClip(clipStart,clipEnd)){close(response);if(finished!=null)finished.run();return false;}
        if(!MediaRules.http(url)){close(response);if(finished!=null)finished.run();return false;}
        if(TASKS.size()>=8){close(response);android.widget.Toast.makeText(context,L.t("Kolejka pobierania jest pełna"),android.widget.Toast.LENGTH_SHORT).show();if(finished!=null)finished.run();return false;}
        Task task=new Task();task.id=IDS.incrementAndGet();task.url=url;task.referer=referer;task.kind=kind;task.mode=mode;task.response=response;task.variant=variant;task.onFinished=finished;task.keepFailure=keepFailure;task.retryable=retryable&&response==null;task.clipStart=clipStart;task.clipEnd=clipEnd;task.rules=DownloadRuleStore.load(context);
        if(!"original".equals(mode)||"stream".equals(kind)||"extract".equals(kind))name=MediaRules.filename("https://download.invalid/"+Uri.encode(name));
        else name=DownloadFilename.resolve(url,response==null?null:response.headers,name);
        if("audio".equals(mode))name=name.replaceAll("\\.[A-Za-z0-9]{2,6}$","")+".m4a";
        else if("stream".equals(kind))name=name.replaceAll("\\.[A-Za-z0-9]{2,6}$","")+".mp4";
        if(validClip(clipStart,clipEnd)){name=MediaRules.filename("https://download.invalid/"+Uri.encode(name)).replaceAll("\\.[A-Za-z0-9]{2,6}$","");if(!name.endsWith(" - A-B"))name+=" - A-B";name+=".mp4";}
        task.name=name;task.status=L.t("W kolejce");TASKS.put(task.id,task);
        try{context.startForegroundService(new Intent(context,DownloadService.class).putExtra("id",task.id));}catch(Exception e){TASKS.remove(task.id);close(response);android.widget.Toast.makeText(context,L.t("Nie można uruchomić pobierania"),android.widget.Toast.LENGTH_SHORT).show();if(finished!=null)finished.run();return false;}return true;
    }
    static final class DownloadState {
        final int id,percent;final String name,status;final boolean cancelled;final long received,total,eta;final double speed;final boolean etaStage;
        DownloadState(Task t){id=t.id;name=t.name;status=t.status;percent=t.percent;cancelled=t.cancelled;received=t.received;total=t.total;long now=SystemClock.elapsedRealtime();speed=t.cancelled?-1:t.rate.value(now);eta=remaining(t,now,speed);etaStage=t.etaStage;}
    }
    private static long remaining(Task t,long now,double speed){
        if(t.cancelled||t.finalCopy||speed<=0)return -1;
        if(t.etaSegments>0)return TransferRate.remainingSegments(t.etaDone,t.etaSegments,now-t.etaStart,speed);
        return TransferRate.remaining(t.etaReceived,t.etaTotal,speed);
    }
    static String etaLabel(long seconds,boolean stage){return L.t(stage?"Etap: ok.":"Pozostało ok.")+" "+TransferRate.duration(seconds);}
    private static void startTransfer(Task t,boolean stage,long total,int segments){
        t.etaStage=stage;t.etaTotal=total;t.etaReceived=0;t.etaDone=0;t.etaSegments=segments;t.etaStart=SystemClock.elapsedRealtime();t.rate.start(t.etaStart);
    }
    static List<DownloadState> activeDownloads(){
        List<DownloadState> result=new ArrayList<>();for(Task t:TASKS.values())result.add(new DownloadState(t));
        result.sort(Comparator.comparingInt(t->t.id));return result;
    }
    static void cancelDownload(int id){Task t=TASKS.get(id);if(t==null)return;t.cancelled=true;t.status=L.t("Anulowanie…");InputStream in=t.input;if(in!=null)new Thread(()->{try{in.close();}catch(Exception ignored){}},"Myhrome cancel").start();}
    private static void close(WebResponse response){if(response!=null&&response.body!=null)try{response.body.close();}catch(Exception ignored){}}
    @Override public void onCreate(){super.onCreate();notifications=getSystemService(NotificationManager.class);notifications.createNotificationChannel(new NotificationChannel(CHANNEL,L.t("Pobieranie Myhrome"),NotificationManager.IMPORTANCE_LOW));network=new GeckoWebExecutor(BrowserRuntime.get(this));speedHandler.post(speedTick);}
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        latestStartId=startId;
        if(intent==null){stopSelf();return START_NOT_STICKY;}int id=intent.getIntExtra("id",0);Task task=TASKS.get(id);
        if("cancel".equals(intent.getAction())){cancelDownload(id);return START_NOT_STICKY;}
        if(task==null){if(TASKS.isEmpty())stopSelf();return START_NOT_STICKY;}
        Notification initial=foregroundNotification();
        if(Build.VERSION.SDK_INT>=34)startForeground(SUMMARY_ID,initial,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);else startForeground(SUMMARY_ID,initial);
        if(task.submitted.compareAndSet(false,true))worker.execute(()->download(task));return START_NOT_STICKY;
    }
    private Notification foregroundNotification(){
        int active=running.size(),queued=Math.max(0,TASKS.size()-active);
        PendingIntent open=PendingIntent.getActivity(this,100,new Intent(this,MainActivity.class).putExtra("downloads",true),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        boolean ongoing=!TASKS.isEmpty();
        String status=ongoing?L.t("Aktywne")+": "+active+" · "+L.t("W kolejce")+": "+queued:L.t("Pobrane");
        return new Notification.Builder(this,CHANNEL).setSmallIcon(ongoing?android.R.drawable.stat_sys_download:android.R.drawable.stat_sys_download_done).setContentTitle(L.t("Pobieranie Myhrome")).setContentText(status).setContentIntent(open).setOnlyAlertOnce(true).setOngoing(ongoing).setAutoCancel(!ongoing).setGroup(DOWNLOAD_GROUP).setGroupSummary(true).setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY).build();
    }
    private void refreshForeground(){if(!TASKS.isEmpty())notifications.notify(SUMMARY_ID,foregroundNotification());}
    private boolean hasResultNotifications(){for(android.service.notification.StatusBarNotification entry:notifications.getActiveNotifications()){Notification n=entry.getNotification();if(DOWNLOAD_GROUP.equals(n.getGroup())&&(n.flags&Notification.FLAG_GROUP_SUMMARY)==0&&(n.flags&Notification.FLAG_ONGOING_EVENT)==0)return true;}return false;}
    private void finished(Task task){
        running.remove(task.id);TASKS.remove(task.id,task);
        speedHandler.post(()->{if(TASKS.isEmpty()){if(hasResultNotifications()){stopForeground(STOP_FOREGROUND_DETACH);notifications.notify(SUMMARY_ID,foregroundNotification());}else stopForeground(STOP_FOREGROUND_REMOVE);stopSelfResult(latestStartId);}else refreshForeground();});
    }
    private Notification.Builder notification(Task task,String text,boolean ongoing){
        Intent cancel=new Intent(this,DownloadService.class).setAction("cancel").putExtra("id",task.id);
        PendingIntent cancelIntent=PendingIntent.getService(this,task.id,cancel,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open=PendingIntent.getActivity(this,task.id,new Intent(this,MainActivity.class).putExtra("downloads",true),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        long now=SystemClock.elapsedRealtime();double speed=ongoing&&!task.cancelled?task.rate.value(now):-1;
        if(speed>=0)text+=" · "+TransferRate.label(speed);
        long eta=remaining(task,now,speed);if(eta>=0)text+=" · "+etaLabel(eta,task.etaStage);
        Notification.Builder builder=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle(task.name).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(open).setOnlyAlertOnce(true).setOngoing(ongoing).setGroup(DOWNLOAD_GROUP).setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY);
        if(ongoing){builder.addAction(new Notification.Action.Builder(null,L.t("Anuluj"),cancelIntent).build());if(task.percent>=0)builder.setProgress(100,task.percent,false);else builder.setProgress(0,0,true);}return builder;
    }
    private void update(Task task,String label){
        if(task.cancelled)return;
        task.status=label;
        java.util.regex.Matcher m=java.util.regex.Pattern.compile("(\\d{1,3})%$").matcher(label);
        if(m.find())task.percent=Math.min(99,Integer.parseInt(m.group(1)));
        else if(task.finalCopy)task.percent=99;
        else if(label.endsWith(" MB")&&task.total>0)task.percent=(int)Math.min(99,100.0*task.received/task.total);
        else if(label.endsWith(" MB"))task.percent=-1;
        else if(task.percent<0||!label.contains(L.t("Wznawianie pobierania")))task.percent=-1;
        notifyProgress(task);
    }
    private void notifyProgress(Task task){
        if(!running.contains(task.id)||task.cancelled)return;
        synchronized(task){if(!running.contains(task.id)||task.cancelled)return;long now=SystemClock.elapsedRealtime();if(now-task.notified<600)return;task.notified=now;notifications.notify(task.id,notification(task,task.status,true).build());}
    }
    private void networkBytes(Task task,int count){task.rate.add(count,SystemClock.elapsedRealtime());notifyProgress(task);
    }
    private static final class SourceHttpException extends IOException {final int code;SourceHttpException(int code){super(L.t("Źródło odrzuciło pobieranie (")+code+")");this.code=code;}boolean permanent(){return !DownloadResumePolicy.retryableHttp(code);}}
    private WebResponse fetch(Task task,String url)throws Exception {
        if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));if(!MediaRules.http(url))throw new IOException(L.t("Nieobsługiwany adres pliku"));
        WebRequest.Builder request=new WebRequest.Builder(url);if(MediaRules.http(task.referer))request.header("Referer",task.referer);
        WebResponse response;
        try{response=network.fetch(request.build()).poll(30000);}catch(Throwable failure){if(failure instanceof Error)throw (Error)failure;throw new IOException(L.t("Nie udało się połączyć ze źródłem"),failure);}
        if(response==null)throw new IOException(L.t("Źródło nie odpowiedziało"));
        response.setReadTimeoutMillis(30000);
        if(response.statusCode<200||response.statusCode>=300){close(response);throw new SourceHttpException(response.statusCode);}if(response.body==null){close(response);throw new IOException(L.t("Źródło nie udostępniło pliku"));}return response;
    }
    private static void retryPause(Task task,Exception e,int attempt)throws Exception{
        if(task.cancelled||Thread.currentThread().isInterrupted()||e instanceof InterruptedException)throw new InterruptedIOException(L.t("Anulowano"));
        if(e instanceof SourceHttpException&&((SourceHttpException)e).permanent())throw e;
        Thread.sleep(700L*(attempt+1));
    }
    private WebResponse fetchWithRetry(Task task,String url)throws Exception{
        for(int attempt=0;;attempt++)try{return fetch(task,url);}catch(IOException e){if(attempt>=4)throw e;retryPause(task,e,attempt);}
    }
    // --- HLS to disk ------------------------------------------------------------------------
    static String attr(String line,String name){java.util.regex.Matcher m=java.util.regex.Pattern.compile("(?:^|[:,])"+name+"=(\"([^\"]*)\"|([^,]*))").matcher(line);if(!m.find())return null;return m.group(2)!=null?m.group(2):m.group(3);}
    static String resolve(String base,String ref){try{return new java.net.URL(new java.net.URL(base),ref).toString();}catch(Exception e){return ref;}}
    static String ext(String url){String path=Uri.parse(url).getPath();if(path==null)return ".bin";java.util.regex.Matcher m=java.util.regex.Pattern.compile("\\.([A-Za-z0-9]{1,5})$").matcher(path);return m.find()?"."+m.group(1).toLowerCase(Locale.ROOT):".bin";}
    static void deleteTree(File f){DownloadWorkspace.deleteTree(f); }
    private File localHls(Task task,String url,String text,File dir)throws Exception{
        LinkedHashMap<String,String> files=new LinkedHashMap<>();File top;
        if(text.contains("#EXT-X-STREAM-INF")){
            String[] lines=text.split("\\r?\\n");HlsCatalog.Variant chosen=HlsCatalog.select(HlsCatalog.parse(url,text),task.variant,"audio".equals(task.mode));
            if(chosen==null)throw new IOException(L.t("Wybrana jakość nie jest już dostępna."));
            String inf=chosen.inf,uri=chosen.url;task.expectedAudio=chosen.expectsAudio();
            String group=attr(inf,"AUDIO"),audio=null;boolean groupFound=false;
            if(group!=null)for(String raw:lines){String l=raw.trim();if(l.startsWith("#EXT-X-MEDIA:")&&"AUDIO".equals(attr(l,"TYPE"))&&group.equals(attr(l,"GROUP-ID"))){groupFound=true;if(attr(l,"URI")!=null&&(audio==null||"YES".equals(attr(l,"DEFAULT"))))audio=attr(l,"URI");}}
            if(group!=null&&!groupFound)throw new IOException(L.t("Nie udało się znaleźć ścieżki dźwiękowej strumienia."));
            String video=resolve(url,uri);LoadedManifest videoManifest=readManifest(task,video);localMedia(task,videoManifest.url,videoManifest.text,"v",dir,files);
            StringBuilder master=new StringBuilder("#EXTM3U\n#EXT-X-VERSION:6\n");String stream=inf.replaceAll(",?(SUBTITLES|CLOSED-CAPTIONS|AUDIO)=(\"[^\"]*\"|[^,]*)","").replace("#EXT-X-STREAM-INF:,","#EXT-X-STREAM-INF:");
            if(audio!=null){task.expectedAudio=true;String a=resolve(url,audio);LoadedManifest audioManifest=readManifest(task,a);localMedia(task,audioManifest.url,audioManifest.text,"a",dir,files);master.append("#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID=\"aud\",NAME=\"audio\",DEFAULT=YES,AUTOSELECT=YES,URI=\"a.m3u8\"\n");stream+=",AUDIO=\"aud\"";}
            master.append(stream).append("\nv.m3u8\n");top=new File(dir,"master.m3u8");try(Writer w=new OutputStreamWriter(new FileOutputStream(top),"UTF-8")){w.write(master.toString());}
        }else{localMedia(task,url,text,"v",dir,files);top=new File(dir,"v.m3u8");}
        fetchAll(task,files,dir);return top;
    }
    private void localMedia(Task task,String url,String text,String prefix,File dir,LinkedHashMap<String,String> files)throws Exception{
        if(!text.contains("#EXT-X-ENDLIST"))throw new IOException(L.t("Transmisję na żywo można nagrać."));
        HlsCatalog.Manifest parsed=HlsCatalog.parse(url,text);if(parsed.master)throw new IOException(L.t("Zbyt rozbudowany strumień"));if("v".equals(prefix))task.expectedDurationUs=parsed.durationUs;
        StringBuilder out=new StringBuilder();
        for(String raw:text.split("\\r?\\n")){String t=raw.trim();
            if(t.startsWith("#EXT-X-KEY")||t.startsWith("#EXT-X-MAP")){String u=attr(t,"URI");if(u!=null&&!u.startsWith("data:")){if(t.contains("SAMPLE-AES")||!MediaRules.http(resolve(url,u)))throw new IOException(L.t("Materiał chroniony."));String abs=resolve(url,u);String name=files.get(abs);if(name==null){name=prefix+"_"+files.size()+(t.startsWith("#EXT-X-KEY")?".key":ext(abs));files.put(abs,name);}t=t.replace("URI=\""+u+"\"","URI=\""+name+"\"");}}
            else if(!t.isEmpty()&&!t.startsWith("#")){String abs=resolve(url,t);String name=files.get(abs);if(name==null){name=prefix+"_"+files.size()+ext(abs);files.put(abs,name);}t=name;}
            out.append(t).append('\n');}
        try(Writer w=new OutputStreamWriter(new FileOutputStream(new File(dir,prefix+".m3u8")),"UTF-8")){w.write(out.toString());}
    }
    // --- segments to one file, then to MP4 ----------------------------------------------------
    // Follows the local playlist: init section, byte ranges, AES-128 keys (IV given or from the sequence number).
    private File joinSegments(Task task,File dir,String playlist,File out)throws Exception{File list=new File(dir,playlist);String text=new String(java.nio.file.Files.readAllBytes(list.toPath()),"UTF-8");
        if(!HlsCatalog.joinSafe(text))throw new IOException("Complex HLS timeline; use Media3");
        int segments=0;for(String raw:text.split("\\r?\\n")){String t=raw.trim();if(!t.isEmpty()&&!t.startsWith("#"))segments++;}
        long seq=0;int index=0;String method="NONE";byte[] key=null,iv=null;boolean mapDone=false;long len=-1,off=-1,next=0;String lastFile=null;
        try(OutputStream o=new BufferedOutputStream(new FileOutputStream(out),1<<20)){
            for(String raw:text.split("\\r?\\n")){String t=raw.trim();if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));
                if(t.startsWith("#EXT-X-MEDIA-SEQUENCE:")){try{seq=Long.parseLong(t.substring(22).trim());}catch(Exception ignored){}}
                else if(t.startsWith("#EXT-X-KEY:")){method=String.valueOf(attr(t,"METHOD"));if("AES-128".equals(method)){key=java.nio.file.Files.readAllBytes(new File(dir,attr(t,"URI")).toPath());String v=attr(t,"IV");iv=v==null?null:hex(v);}else{key=null;iv=null;}}
                else if(t.startsWith("#EXT-X-MAP:")){String u=attr(t,"URI");if(u!=null&&!mapDone){o.write(java.nio.file.Files.readAllBytes(new File(dir,u).toPath()));mapDone=true;}}
                else if(t.startsWith("#EXT-X-BYTERANGE:")){String[] p=t.substring(17).trim().split("@");len=Long.parseLong(p[0].trim());off=p.length>1?Long.parseLong(p[1].trim()):-1;}
                else if(!t.isEmpty()&&!t.startsWith("#")){File f=new File(dir,t);byte[] data;
                    if(len>=0){long from=off>=0?off:(t.equals(lastFile)?next:0);data=new byte[(int)len];try(RandomAccessFile r=new RandomAccessFile(f,"r")){r.seek(from);r.readFully(data);}next=from+len;lastFile=t;len=-1;off=-1;}
                    else{data=java.nio.file.Files.readAllBytes(f.toPath());}
                    if("AES-128".equals(method)&&key!=null){byte[] v=iv!=null?iv:sequenceIv(seq+index);javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/CBC/PKCS5Padding");c.init(javax.crypto.Cipher.DECRYPT_MODE,new javax.crypto.spec.SecretKeySpec(key,"AES"),new javax.crypto.spec.IvParameterSpec(v));data=c.doFinal(data);}
                    o.write(data);index++;if(index%20==0||index==segments)update(task,L.t("Zapis strumienia · ")+(90+index*4/Math.max(1,segments))+"%");}}}
        if(index==0)throw new IOException(L.t("Pusta lista segmentów"));return out;}
    static byte[] hex(String v){String h=v.startsWith("0x")||v.startsWith("0X")?v.substring(2):v;while(h.length()<32)h="0"+h;byte[] b=new byte[16];for(int i=0;i<16;i++)b[i]=(byte)Integer.parseInt(h.substring(i*2,i*2+2),16);return b;}
    static byte[] sequenceIv(long n){byte[] b=new byte[16];for(int i=15;i>=8;i--){b[i]=(byte)(n&0xff);n>>=8;}return b;}
    // Repackage without decoding. Preserve original presentation timestamps, including B-frame reordering.
    // Complex HLS timelines are handled by the playlist-aware Media3 path instead.
    private void remux(Task task,File video,File audio,File out,boolean audioOnly)throws Exception{remux(task,video,audio,out,audioOnly,false);}
    private void remux(Task task,File video,File audio,File out,boolean audioOnly,boolean webm)throws Exception{MediaExtractor ve=new MediaExtractor(),ae=null;MediaMuxer mux=null;
        try{ve.setDataSource(video.getPath());if(audio!=null){ae=new MediaExtractor();ae.setDataSource(audio.getPath());}
            mux=new MediaMuxer(out.getPath(),webm?MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM:MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);MediaExtractor[] all=ae==null?new MediaExtractor[]{ve}:new MediaExtractor[]{ve,ae};int[][] map=new int[all.length][];boolean hasV=false,hasA=false;int tracks=0;
            for(int k=0;k<all.length;k++){MediaExtractor e=all[k];map[k]=new int[e.getTrackCount()];Arrays.fill(map[k],-1);for(int i=0;i<e.getTrackCount();i++){MediaFormat f=e.getTrackFormat(i);String m=f.getString(MediaFormat.KEY_MIME);if(m==null)continue;
                if(m.startsWith("video/")&&!audioOnly&&!hasV&&k==0){e.selectTrack(i);map[k][i]=mux.addTrack(f);hasV=true;tracks++;}
                else if(m.startsWith("audio/")&&!hasA&&(ae==null||k==1)){e.selectTrack(i);map[k][i]=mux.addTrack(f);hasA=true;tracks++;}}}
            if(tracks==0||(!audioOnly&&!hasV)||(audioOnly&&!hasA)||(audio!=null&&!hasA))throw new IOException(L.t("Nie znaleziono obrazu ani dźwięku"));
            mux.start();java.nio.ByteBuffer buf=java.nio.ByteBuffer.allocateDirect(8<<20);MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();long total=Math.max(1,video.length()+(audio!=null?audio.length():0));int shown=-1;MediaTimeline[] sourceTimes=new MediaTimeline[tracks];for(int i=0;i<tracks;i++)sourceTimes[i]=new MediaTimeline();boolean[] done=new boolean[all.length];long written=0;
            while(true){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));int pick=-1;long best=Long.MAX_VALUE;for(int k=0;k<all.length;k++){if(done[k])continue;long t=all[k].getSampleTime();if(t<0){done[k]=true;continue;}if(t<best){best=t;pick=k;}}if(pick<0)break;
                MediaExtractor e=all[pick];int ti=e.getSampleTrackIndex();int dst=ti>=0&&ti<map[pick].length?map[pick][ti]:-1;buf.clear();if(e.getSampleSize()>buf.capacity())throw new IOException("Oversized media sample");int size=e.readSampleData(buf,0);
                if(dst>=0&&size>0){int flags=e.getSampleFlags();if((flags&(MediaExtractor.SAMPLE_FLAG_ENCRYPTED|MediaExtractor.SAMPLE_FLAG_PARTIAL_FRAME))!=0)throw new IOException("Unsupported media sample");long t=e.getSampleTime();sourceTimes[dst].sample(t);info.set(0,size,t,(flags&MediaExtractor.SAMPLE_FLAG_SYNC)!=0?MediaCodec.BUFFER_FLAG_KEY_FRAME:0);mux.writeSampleData(dst,buf,info);written+=size;int pct=94+(int)Math.min(5,written*6/total);if(pct!=shown){shown=pct;update(task,L.t("Zapis strumienia · ")+pct+"%");}}
                e.advance();}
            mux.stop();mux.release();mux=null;verifyRemux(task,out,sourceTimes,hasV,hasA);}
        finally{try{if(mux!=null)mux.release();}catch(Exception ignored){}ve.release();if(ae!=null)ae.release();}}
    private void verifyRemux(Task task,File out,MediaTimeline[] expected,boolean video,boolean audio)throws Exception{
        MediaExtractor e=new MediaExtractor();try{e.setDataSource(out.getPath());if(e.getTrackCount()!=expected.length)throw new IOException(L.t("Nieprawidłowa długość lub liczba klatek w pliku."));
            MediaTimeline[] actual=new MediaTimeline[expected.length];for(int i=0;i<actual.length;i++){actual[i]=new MediaTimeline();e.selectTrack(i);}
            while(e.getSampleTrackIndex()>=0){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));actual[e.getSampleTrackIndex()].sample(e.getSampleTime());e.advance();}
            for(int i=0;i<actual.length;i++)if(!MediaTimeline.equivalent(expected[i],actual[i]))throw new IOException(L.t("Nieprawidłowa długość lub liczba klatek w pliku."));
        }finally{e.release();}
        validateExport(task,out,!video,audio,-1);
    }
    private void validateExport(Task task,File out,boolean audioOnly,boolean expectedAudio,long expectedDuration)throws Exception{
        if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));MediaExtractor e=new MediaExtractor();boolean video=false,audio=false;int audioTrack=-1;long duration=-1;
        try{e.setDataSource(out.getPath());for(int i=0;i<e.getTrackCount();i++){MediaFormat f=e.getTrackFormat(i);String mime=f.getString(MediaFormat.KEY_MIME);if(mime==null)continue;boolean v=mime.startsWith("video/"),a=mime.startsWith("audio/");video|=v;audio|=a;if(a&&audioTrack<0)audioTrack=i;if((audioOnly?a:v)&&f.containsKey(MediaFormat.KEY_DURATION))duration=Math.max(duration,f.getLong(MediaFormat.KEY_DURATION));if(audioOnly?a:v)e.selectTrack(i);}
            if(expectedAudio&&!audio)throw new IOException(L.t("Nie udało się znaleźć ścieżki dźwiękowej strumienia."));
            if((audioOnly?!audio:!video)||e.getSampleTrackIndex()<0)throw new IOException(L.t("Nieprawidłowa długość lub liczba klatek w pliku."));
            if(audioTrack>=0&&!audioOnly){for(int i=0;i<e.getTrackCount();i++){String m=e.getTrackFormat(i).getString(MediaFormat.KEY_MIME);if(m!=null&&m.startsWith("video/"))e.unselectTrack(i);}e.selectTrack(audioTrack);e.seekTo(0,MediaExtractor.SEEK_TO_CLOSEST_SYNC);if(e.getSampleTrackIndex()!=audioTrack||e.getSampleSize()<=0)throw new IOException(L.t("Nie udało się znaleźć ścieżki dźwiękowej strumienia."));}
            if(!audioOnly&&!audio)task.noAudio=true;else task.noAudio=false;
        }finally{e.release();}
        if(duration<=0){MediaMetadataRetriever r=new MediaMetadataRetriever();try{r.setDataSource(out.getPath());String ms=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);if(ms!=null)duration=Long.parseLong(ms)*1000;}finally{r.release();}}
        if(validClip(task.clipStart,task.clipEnd)?duration<=0||Math.abs(expectedDuration-duration)>Math.max(200000L,expectedDuration/50):!MediaTimeline.durationMatches(expectedDuration,duration))throw new IOException(L.t("Nieprawidłowa długość lub liczba klatek w pliku."));
    }
    private void fetchAll(Task task,LinkedHashMap<String,String> files,File dir)throws Exception{
        startTransfer(task,true,-1,files.size());update(task,L.t("Pobieranie strumienia · ")+"0%");
        java.util.concurrent.ExecutorService pool=java.util.concurrent.Executors.newFixedThreadPool(2);java.util.concurrent.atomic.AtomicInteger done=new java.util.concurrent.atomic.AtomicInteger();int total=files.size();CompletionService<Void> jobs=new ExecutorCompletionService<>(pool);
        try{for(Map.Entry<String,String> e:files.entrySet())jobs.submit(()->{fetchOne(task,e.getKey(),new File(dir,e.getValue()));int n=done.incrementAndGet();synchronized(task){task.etaDone=Math.max(task.etaDone,n);update(task,L.t("Pobieranie strumienia · ")+(task.etaDone*90/Math.max(1,total))+"%");}return null;});
            for(int i=0;i<total;i++){try{jobs.take().get();}catch(java.util.concurrent.ExecutionException x){Throwable c=x.getCause();if(c instanceof Exception)throw (Exception)c;throw new IOException(c);}}}
        finally{pool.shutdownNow();boolean interrupted=false;while(!pool.isTerminated())try{pool.awaitTermination(1,TimeUnit.SECONDS);}catch(InterruptedException e){interrupted=true;pool.shutdownNow();}if(interrupted)Thread.currentThread().interrupt();task.rate.stop();}
    }
    private void fetchOne(Task task,String url,File target)throws Exception{
        Exception last=null;
        for(int attempt=0;attempt<5;attempt++){if(task.cancelled||Thread.currentThread().isInterrupted())throw new InterruptedIOException(L.t("Anulowano"));
            try{WebResponse r=fetch(task,url);try(InputStream in=r.body;OutputStream out=new FileOutputStream(target)){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1){if(task.cancelled||Thread.currentThread().isInterrupted())throw new InterruptedIOException(L.t("Anulowano"));out.write(b,0,n);networkBytes(task,n);}}return;}
            catch(Exception e){if(task.cancelled||Thread.currentThread().isInterrupted()||e instanceof InterruptedException)throw new InterruptedIOException(L.t("Anulowano"));if(e instanceof SourceHttpException&&((SourceHttpException)e).permanent())throw e;last=e;if(attempt<4)Thread.sleep(700L*(attempt+1));}}
        throw new IOException(L.t("Segment nie dał się pobrać po 5 próbach")+(last==null?"":" · "+safeError(last)),last);
    }
    // A dropped connection resumes from the byte it stopped at (HTTP Range), up to 6 times with growing pauses.
    // Streaming servers send big files in parts: 8 MB ranges one after another, each retried a few times.
    // Progress maps onto from..to percent of the whole task.
    private void fetchParts(Task task,String url,Map<String,String> headers,File out,int from,int to)throws Exception{
        if(url==null)throw new IOException(L.t("Brak adresu pliku."));long total=-1,done=0;final long CHUNK=8L<<20;
        startTransfer(task,from>0||to<100,-1,0);update(task,L.t("Pobieranie pliku")+" · "+from+"%");
        try(OutputStream output=new BufferedOutputStream(new FileOutputStream(out),1<<16)){
            while(total<0||done<total){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));long end=done+CHUNK-1;if(total>0)end=Math.min(end,total-1);
                for(int attempt=1;;attempt++){java.net.HttpURLConnection c=null;long wrote=0;
                    try{c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();c.setConnectTimeout(20000);c.setReadTimeout(30000);for(Map.Entry<String,String> h:headers.entrySet())c.setRequestProperty(h.getKey(),h.getValue());c.setRequestProperty("Range","bytes="+done+"-"+end);
                        int code=c.getResponseCode();if(code==403||code==410)throw new IOException(L.t("Serwer odmówił pliku (")+code+L.t("). Odśwież stronę i spróbuj ponownie."));if(code!=206&&code!=200)throw new IOException(L.t("Błąd serwera ")+code);
                        if(total<0){String range=c.getHeaderField("Content-Range");if(range!=null&&range.contains("/"))try{total=Long.parseLong(range.substring(range.lastIndexOf('/')+1).trim());}catch(Exception ignored){}if(total<0&&code==200)total=Math.max(0,c.getContentLengthLong());}
                        if(code==200&&done>0)throw new IOException(L.t("Serwer nie obsługuje wznawiania."));
                        try(InputStream in=c.getInputStream()){task.input=in;byte[] buf=new byte[1<<16];for(int n;(n=in.read(buf))>0;){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));output.write(buf,0,n);wrote+=n;long now=done+wrote;task.etaTotal=total;task.etaReceived=now;networkBytes(task,n);if(total>0){int pct=from+(int)((to-from)*now/total);update(task,L.t("Pobieranie pliku")+" · "+pct+"%");}}}
                        done+=wrote;if(code==200)total=done;break;
                    }catch(InterruptedIOException e){throw e;}catch(IOException e){if(wrote>0){done+=wrote;break;}if(attempt>=4||String.valueOf(e.getMessage()).startsWith(L.t("Serwer odmówił")))throw e;Thread.sleep(1200L*attempt);}
                    finally{task.input=null;if(c!=null)c.disconnect();}}
                if(total==0)break;}
        }finally{task.rate.stop();}
    }
    private void copyResuming(Task task,WebResponse first,OutputStream output)throws Exception{
        WebResponse r=first;int failures=0;
        startTransfer(task,false,task.total,0);task.etaReceived=task.received;update(task,L.t("Pobieranie pliku"));
        try{
            while(true){
                if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));
                IOException cause;
                try{copy(task,r.body,output);if(task.total>0&&task.received<task.total)throw new EOFException(L.t("Połączenie przerwane"));return;}
                catch(IOException e){cause=e;}
                // Retry the request itself; never try reading the already closed response again.
                r=null;
                while(r==null){
                    if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));
                    if(++failures>6)throw new IOException(L.t("Połączenie zrywało się zbyt wiele razy"),cause);
                    update(task,L.t("Wznawianie pobierania…"));Thread.sleep(1500L*failures);
                    if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));
                    WebRequest.Builder request=new WebRequest.Builder(task.url).header("Range","bytes="+task.received+"-");
                    if(MediaRules.http(task.referer))request.header("Referer",task.referer);
                    WebResponse next;try{next=network.fetch(request.build()).poll(30000);}catch(Throwable e){if(e instanceof Error)throw (Error)e;continue;}
                    if(next==null)continue;next.setReadTimeoutMillis(30000);
                    if(next.body!=null&&(next.statusCode==206&&validResume(next,task.received,task.total)||next.statusCode==200&&task.received==0)){r=next;task.response=next;continue;}
                    int code=next.statusCode;close(next);
                    if(DownloadResumePolicy.retryableHttp(code))continue;throw new IOException(L.t("Serwer nie pozwala wznowić pobierania (")+code+")",cause);
                }
            }
        }finally{task.rate.stop();}
    }
    private static boolean validResume(WebResponse response,long offset,long total){
        String range=DownloadFilename.header(response.headers,"Content-Range");return DownloadResumePolicy.matches(range,offset,total);
    }
    private void copy(Task task,InputStream input,OutputStream output)throws Exception{
        task.input=input;byte[] buffer=new byte[128*1024];try(input){int count;while((count=input.read(buffer))!=-1){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));output.write(buffer,0,count);task.received+=count;if(!task.finalCopy){task.etaReceived=task.received;networkBytes(task,count);}update(task,task.finalCopy?L.t("Zapisywanie pliku…")+" 99%":String.format(Locale.ROOT,"%.1f MB",task.received/1048576.0));}}finally{task.input=null;}
    }
    private static final class LoadedManifest {final String url,text;LoadedManifest(String u,String t){url=u;text=t;}}
    private String manifest(Task task,String url)throws Exception{return readManifest(task,url).text;}
    private LoadedManifest readManifest(Task task,String url)throws Exception{WebResponse response=fetchWithRetry(task,url);try(InputStream in=response.body;ByteArrayOutputStream bytes=new ByteArrayOutputStream()){byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));bytes.write(buffer,0,n);if(bytes.size()>2*1024*1024)throw new IOException(L.t("Manifest jest zbyt duży"));}return new LoadedManifest(MediaRules.http(response.uri)?response.uri:url,bytes.toString("UTF-8"));}}
    private void hls(Task task,OutputStream output)throws Exception {
        String url=task.url;MediaRules.Playlist playlist=null;
        for(int level=0;level<4;level++){playlist=MediaRules.playlist(manifest(task,url),url);if(playlist.variant==null)break;url=playlist.variant;}
        if(playlist==null||playlist.variant!=null)throw new IOException(L.t("Zbyt rozbudowany strumień"));
        int i=0;for(String segment:playlist.segments){WebResponse response=fetch(task,segment);copy(task,response.body,output);update(task,L.t("Segment ")+(++i)+" / "+playlist.segments.size());}
    }
    private Uri createOutput(Task task,String mime)throws Exception {
        ContentValues values=new ContentValues();values.put(MediaStore.Downloads.DISPLAY_NAME,task.name);values.put(MediaStore.Downloads.MIME_TYPE,mime);task.outputPath=DownloadRuleStore.path(task.rules,task.name,mime);values.put(MediaStore.Downloads.RELATIVE_PATH,task.outputPath);values.put(MediaStore.Downloads.IS_PENDING,1);
        Uri uri=getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(uri==null)throw new IOException(L.t("Nie można utworzyć pliku"));return uri;
    }
    private void extractAudio(File source,Uri target)throws Exception {
        MediaExtractor extractor=new MediaExtractor();MediaMuxer muxer=null;boolean started=false;
        try{extractor.setDataSource(source.getAbsolutePath());if(extractor.getDrmInitData()!=null)throw new IOException(L.t("Materiał jest chroniony DRM"));
            int track=-1;MediaFormat format=null;for(int i=0;i<extractor.getTrackCount();i++){MediaFormat candidate=extractor.getTrackFormat(i);if("audio/mp4a-latm".equals(candidate.getString(MediaFormat.KEY_MIME))){track=i;format=candidate;break;}}
            if(track<0)throw new IOException(L.t("Brak ścieżki AAC. Inne konwersje audio są dostępne w kliencie Windows."));
            extractor.selectTrack(track);
            try(ParcelFileDescriptor descriptor=getContentResolver().openFileDescriptor(target,"rw")){
                if(descriptor==null)throw new IOException(L.t("Nie można otworzyć pliku audio"));muxer=new MediaMuxer(descriptor.getFileDescriptor(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);int outputTrack=muxer.addTrack(format);muxer.start();started=true;ByteBuffer buffer=ByteBuffer.allocate(2*1024*1024);MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                while(true){buffer.clear();long sampleSize=extractor.getSampleSize();if(sampleSize>buffer.capacity())throw new IOException(L.t("Nietypowo duża próbka audio"));int size=extractor.readSampleData(buffer,0);if(size<0)break;MediaCodec.CryptoInfo crypto=new MediaCodec.CryptoInfo();if(extractor.getSampleCryptoInfo(crypto))throw new IOException(L.t("Ścieżka audio jest szyfrowana"));int flags=0;if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_SYNC)!=0)flags|=MediaCodec.BUFFER_FLAG_KEY_FRAME;if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_PARTIAL_FRAME)!=0)flags|=MediaCodec.BUFFER_FLAG_PARTIAL_FRAME;info.set(0,size,extractor.getSampleTime(),flags);muxer.writeSampleData(outputTrack,buffer,info);extractor.advance();}
                muxer.stop();started=false;
            }
        }finally{extractor.release();if(muxer!=null){if(started)try{muxer.stop();}catch(Exception ignored){}muxer.release();}}
    }
    private void download(Task task){Uri destination=null;File temporary=null,workspace=null;boolean published=false;String mime="application/octet-stream";
        running.add(task.id);task.stage=L.t("Pobieranie pliku");refreshForeground();
        try{if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));DownloadCleanup.ensure(this);workspace=DownloadWorkspace.create(getCacheDir());
            if(validClip(task.clipStart,task.clipEnd)&&!"stream".equals(task.kind)){
                // Fetch direct media completely into job-owned storage before starting the editor.
                File input=new File(workspace,"source.media");WebResponse first=fetchWithRetry(task,task.url);task.response=first;
                try{task.total=Long.parseLong(DownloadFilename.header(first.headers,"Content-Length"));}catch(Exception ignored){}
                try(OutputStream out=new BufferedOutputStream(new FileOutputStream(input))){copyResuming(task,first,out);}
                task.response=null;task.stage=L.t("Zapis strumienia");temporary=new File(workspace,"clip.mp4");
                try{StreamExport.run(this,Uri.fromFile(input).toString(),task.referer,null,temporary,false,new StreamExport.Status(){public boolean cancelled(){return task.cancelled;}public void waiting(){update(task,L.t("Oczekiwanie na zapis strumienia"));}public void progress(int p){update(task,L.t("Zapis strumienia · ")+p+"%");}},task.clipStart,task.clipEnd);}finally{task.rate.stop();}
                validateExport(task,temporary,false,task.expectedAudio,(task.clipEnd-task.clipStart)*1000);
                mime="video/mp4";task.total=temporary.length();task.received=0;task.finalCopy=true;task.stage=L.t("Zapisywanie pliku…");update(task,L.t("Zapisywanie pliku…")+" 99%");destination=createOutput(task,mime);try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException(L.t("Brak dostępu do pliku."));copy(task,new FileInputStream(temporary),out);}
            }else if("extract".equals(task.kind)){
                // a page player without a file (YouTube and similar): find the streams, fetch them, join into MP4
                boolean audio="audio".equals(task.mode);update(task,L.t("Szukam pliku wideo…"));
                Extract.Choice c=Extract.resolve(task.url,audio);
                String base=(c.title==null||c.title.trim().isEmpty()?L.t("wideo"):c.title.trim()).replaceAll("[<>:\"/\\\\|?*\\p{Cntrl}]","_");if(base.length()>100)base=base.substring(0,100);
                boolean webm=!audio&&"webm".equals(c.ext)&&c.single==null;task.name=base+(audio?".m4a":webm?".webm":".mp4");temporary=File.createTempFile("myhrome-export-",webm?".webm":".mp4",workspace);if(!audio&&!c.label.isEmpty())update(task,c.label);
                File v=null,a=null;
                try{
                    if(audio){a=File.createTempFile("myhrome-a-",".m4a",workspace);fetchParts(task,c.audio,c.audioHeaders,a,0,100);remux(task,a,null,temporary,true);}
                    else if(c.single!=null){v=File.createTempFile("myhrome-v-",".mp4",workspace);fetchParts(task,c.single,c.videoHeaders,v,0,100);temporary.delete();if(!v.renameTo(temporary))throw new IOException(L.t("Nie można zapisać pliku."));v=null;}
                    else{v=File.createTempFile("myhrome-v-",webm?".webm":".mp4",workspace);a=File.createTempFile("myhrome-a-",".m4a",workspace);fetchParts(task,c.video,c.videoHeaders,v,0,85);fetchParts(task,c.audio,c.audioHeaders,a,85,97);update(task,L.t("Łączenie obrazu i dźwięku"));remux(task,v,a,temporary,false,webm);}
                }finally{if(v!=null)v.delete();if(a!=null)a.delete();}
                mime=audio?"audio/mp4":webm?"video/webm":"video/mp4";task.total=temporary.length();task.received=0;task.finalCopy=true;task.stage=L.t("Zapisywanie pliku…");update(task,L.t("Zapisywanie pliku…")+" 99%");destination=createOutput(task,mime);try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException(L.t("Brak dostępu do pliku."));copy(task,new FileInputStream(temporary),out);}
            }else if("stream".equals(task.kind)){
                LoadedManifest root=readManifest(task,task.url);String manifestText=root.text.trim();boolean hls=manifestText.startsWith("#EXTM3U");
                if(hls){HlsCatalog.Manifest parsed=HlsCatalog.parse(root.url,manifestText);task.expectedDurationUs=parsed.durationUs;HlsCatalog.Variant selected=HlsCatalog.select(parsed,task.variant,"audio".equals(task.mode));task.expectedAudio=selected!=null&&selected.expectsAudio();if(task.variant!=null&&!parsed.master)throw new IOException(L.t("Wybrana jakość nie jest już dostępna."));}
                if(!hls)task.expectedAudio=HlsCatalog.dashHasAudio(manifestText);
                if(!hls&&!manifestText.contains("<MPD"))throw new IOException(L.t("Nie rozpoznano manifestu."));
                if(manifestText.contains("ContentProtection")||manifestText.contains("METHOD=SAMPLE-AES"))throw new IOException(L.t("Materiał chroniony."));
                if(hls&&!manifestText.contains("#EXT-X-ENDLIST")&&!manifestText.contains("#EXT-X-STREAM-INF")||manifestText.matches("(?is).*type\\s*=\\s*['\"]dynamic['\"].*"))throw new IOException(L.t("Transmisję na żywo można nagrać."));
                boolean audio="audio".equals(task.mode),clip=validClip(task.clipStart,task.clipEnd);long clipDuration=clip?(task.clipEnd-task.clipStart)*1000:-1;temporary=File.createTempFile("myhrome-export-",".mp4",workspace);
                File local=null,parts=null;
                if(hls){
                    // HLS: fetch every segment to disk first (parallel, with retries), then build the MP4 from disk.
                    // Assembling straight from the network stalls on slow or separate audio tracks (MUXING_TIMEOUT).
                    parts=new File(workspace,"hls");if(!parts.mkdirs())throw new IOException(L.t("Nie można utworzyć pliku"));
                    try{local=localHls(task,root.url,manifestText,parts);}catch(InterruptedIOException e){deleteTree(parts);throw e;}catch(IOException e){if(task.variant!=null||e instanceof SourceHttpException&&((SourceHttpException)e).permanent()||e.getMessage()!=null&&(e.getMessage().contains(L.t("chroniony"))||e.getMessage().contains(L.t("żywo"))))throw e;android.util.Log.w("MyhromeDownload","local HLS failed, streaming directly",e);deleteTree(parts);parts=null;local=null;}
                }
                final boolean fromDisk=local!=null;boolean built=false;task.stage=L.t("Zapis strumienia");
                try{
                    // segments on disk: join them and repackage to MP4 without re-encoding (fast, cannot stall)
                    if(fromDisk&&!clip)try{update(task,L.t(L.t("Zapis strumienia · "))+"90%");File v=joinSegments(task,parts,"v.m3u8",new File(parts,"video.join"));File a=new File(parts,"a.m3u8").exists()?joinSegments(task,parts,"a.m3u8",new File(parts,"audio.join")):null;remux(task,v,a,temporary,audio);validateExport(task,temporary,audio,task.expectedAudio,task.expectedDurationUs);built=true;}
                        catch(InterruptedIOException e){throw e;}catch(Exception e){android.util.Log.w("MyhromeDownload","remux failed, using Media3",e);}
                    if(!built){if(temporary.exists()&&!temporary.delete())throw new IOException(L.t("Nie można zapisać pliku."));if(!fromDisk)startTransfer(task,true,-1,0);try{StreamExport.run(this,fromDisk?Uri.fromFile(local).toString():root.url,task.referer,hls?"application/x-mpegURL":"application/dash+xml",temporary,audio,new StreamExport.Status(){public boolean cancelled(){return task.cancelled;}public void waiting(){update(task,L.t("Oczekiwanie na zapis strumienia"));}public void progress(int p){update(task,L.t("Zapis strumienia · ")+(fromDisk?90+p/10:p)+"%");}public void bytesTransferred(int count){if(!fromDisk)networkBytes(task,count);}},clip?task.clipStart:-1,clip?task.clipEnd:-1);}finally{task.rate.stop();}validateExport(task,temporary,audio,task.expectedAudio,clip?clipDuration:task.expectedDurationUs);}}
                finally{if(parts!=null)deleteTree(parts);}
                mime=audio?"audio/mp4":"video/mp4";task.total=temporary.length();task.received=0;task.finalCopy=true;task.stage=L.t("Zapisywanie pliku…");update(task,L.t("Zapisywanie pliku…")+" 99%");destination=createOutput(task,mime);try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException(L.t("Brak dostępu do pliku."));copy(task,new FileInputStream(temporary),out);}
            }else{
                WebResponse response=task.response!=null?task.response:fetchWithRetry(task,task.url);task.response=response;response.setReadTimeoutMillis(30000);
                if(response.body==null)throw new IOException(L.t("Źródło nie udostępniło pliku"));String content=response.headers.get("Content-Type");if(content==null)content=response.headers.get("content-type");mime=content==null?("image".equals(task.kind)?"image/jpeg":"audio".equals(task.kind)?"audio/mpeg":"video/mp4"):content.split(";")[0];
                try{task.total=Long.parseLong(response.headers.getOrDefault("Content-Length",response.headers.getOrDefault("content-length","0")));}catch(Exception ignored){}
                if("audio".equals(task.mode)){temporary=File.createTempFile("myhrome-",".media",workspace);try(OutputStream output=new FileOutputStream(temporary)){copyResuming(task,response,output);}if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));update(task,L.t("Wyodrębnianie audio"));mime="audio/mp4";destination=createOutput(task,mime);extractAudio(temporary,destination);}
                else{task.name=DownloadFilename.resolve(response.uri,response.headers,task.name);if(content==null&&task.kind==null)mime="application/octet-stream";mime=DownloadOpenPolicy.normalizeMime(task.name,mime);
                    // Separate transfer from publication so MediaStore does not own an unfinished network stream.
                    temporary=new File(workspace,"download.part");try(OutputStream output=new BufferedOutputStream(new FileOutputStream(temporary))){copyResuming(task,response,output);}
                    task.response=null;task.total=temporary.length();task.received=0;task.finalCopy=true;task.stage=L.t("Zapisywanie pliku…");update(task,L.t("Zapisywanie pliku…")+" 99%");destination=createOutput(task,mime);try(OutputStream out=getContentResolver().openOutputStream(destination)){if(out==null)throw new IOException(L.t("Brak dostępu do pliku."));copy(task,new FileInputStream(temporary),out);}
                }
            }
            if(task.cancelled)throw new InterruptedIOException(L.t("Anulowano"));ContentValues done=new ContentValues();done.put(MediaStore.Downloads.IS_PENDING,0);if(getContentResolver().update(destination,done,null,null)!=1)throw new IOException(L.t("Nie można zapisać pliku."));published=true;remember(this,task.name,destination,mime);
            // The URI identifies the exact MediaStore item, even with duplicate filenames or a process restart.
            Intent openFile=new Intent(this,DownloadOpenActivity.class).setAction(DownloadOpenActivity.OPEN).setData(destination);
            PendingIntent fileIntent=PendingIntent.getActivity(this,task.id,openFile,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder completed=notification(task,(task.noAudio?L.t("Zapisano wideo bez ścieżki dźwiękowej.")+" · ":"")+L.t("Zapis do:")+" "+DownloadRuleStore.display(task.outputPath),false)
                .setSmallIcon(android.R.drawable.stat_sys_download_done).setContentIntent(fileIntent).setAutoCancel(true);
            synchronized(task){running.remove(task.id);notifications.cancel(task.id);notifications.notify("completed:"+destination.toString(),task.id,completed.build());}
        }catch(Exception error){task.error=task.stage+": "+safeError(error);if(error.getCause()!=null&&"Zapis strumienia".equals(task.stage))android.util.Log.w("MyhromeDownload","Export failure",error);if(!published&&!task.cancelled)recordFailure(task);if(!published&&destination!=null)try{getContentResolver().delete(destination,null,null);}catch(Exception ignored){}synchronized(task){running.remove(task.id);if(task.cancelled)notifications.cancel(task.id);else notifications.notify(task.id,notification(task,task.error,false).setAutoCancel(true).build());}}
        finally{task.rate.stop();close(task.response);deleteTree(workspace);try{if(task.onFinished!=null)task.onFinished.run();}finally{finished(task);}}
    }
    private static String safeError(Exception e){String m=e.getMessage();if(m==null||m.isEmpty())m=e.getClass().getSimpleName();m=m.replaceAll("(?i)https?://\\S+","[URL]").replaceAll("[\\p{Cntrl}]"," ");return m.substring(0,Math.min(240,m.length()));}
    static synchronized void remember(Context context,String name,Uri uri,String mime){try{android.content.SharedPreferences prefs=context.getSharedPreferences("myhrome",MODE_PRIVATE);JSONArray entries=new JSONArray(Vault.read(prefs,"downloads","[]"));JSONObject item=new JSONObject();item.put("name",name);item.put("uri",uri.toString());item.put("mime",mime);JSONArray next=new JSONArray();next.put(item);for(int i=0;i<entries.length()&&next.length()<100;i++)next.put(entries.get(i));Vault.write(prefs,"downloads",next.toString());}catch(Exception ignored){}}
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onDestroy(){speedHandler.removeCallbacks(speedTick);worker.shutdown();super.onDestroy();}
    @Override public void onTimeout(int startId,int fgsType){for(Task task:TASKS.values())task.cancelled=true;stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
}

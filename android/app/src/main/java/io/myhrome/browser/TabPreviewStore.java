package io.myhrome.browser;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.json.JSONObject;

// One encrypted, atomically replaced file per open ordinary tab. No history of previews.
final class TabPreviewStore {
    private static final int MAX_FILE=512*1024;
    private static final java.util.concurrent.ExecutorService IO=java.util.concurrent.Executors.newSingleThreadExecutor(r->{Thread t=new Thread(r,"Myhrome tab previews");t.setDaemon(true);return t;});
    private final File dir;
    void writeAsync(String id,String page,Bitmap bitmap){IO.execute(()->write(id,page,bitmap));}
    void deleteAsync(String id){IO.execute(()->delete(id));}
    void pruneAsync(Set<String> live){IO.execute(()->prune(live));}
    TabPreviewStore(Context context){dir=new File(context.getNoBackupFilesDir(),"tab-previews");}
    private AtomicFile file(String id){if(!SnapshotPolicy.validId(id))throw new IllegalArgumentException();return new AtomicFile(new File(dir,id+".preview"));}
    synchronized void write(String id,String page,Bitmap bitmap){
        if(!SnapshotPolicy.validId(id)||page==null||bitmap==null||bitmap.isRecycled())return;
        AtomicFile target=null;FileOutputStream stream=null;
        try{
            if(!dir.isDirectory()&&!dir.mkdirs())return;
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            if(!bitmap.compress(Bitmap.CompressFormat.JPEG,75,bytes))return;
            String sealed=Vault.seal(new JSONObject().put("id",id).put("page",page).put("image",Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP)).toString());
            byte[] data=sealed.getBytes(StandardCharsets.UTF_8);
            if(data.length==0||data.length>MAX_FILE)return;
            target=file(id);stream=target.startWrite();stream.write(data);target.finishWrite(stream);stream=null;
        }catch(Exception e){if(target!=null&&stream!=null)target.failWrite(stream);android.util.Log.w("MyhromePreview","Could not save tab preview");}
    }
    synchronized Bitmap read(String id,String page){
        if(!SnapshotPolicy.validId(id)||page==null)return null;
        try{
            AtomicFile f=file(id);File base=f.getBaseFile();
            if(base.length()>MAX_FILE)return null;
            byte[] data=f.readFully();if(data.length>MAX_FILE)return null;
            JSONObject value=new JSONObject(Vault.openSealed(new String(data,StandardCharsets.UTF_8)));
            if(!SnapshotPolicy.matches(id,page,value.optString("id"),value.optString("page")))return null;
            byte[] jpeg=Base64.decode(value.getString("image"),Base64.NO_WRAP);
            BitmapFactory.Options options=new BitmapFactory.Options();options.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(jpeg,0,jpeg.length,options);
            if(options.outWidth<1||options.outHeight<1||options.outWidth>320||options.outHeight>480)return null;
            options.inJustDecodeBounds=false;options.inPreferredConfig=Bitmap.Config.RGB_565;
            return BitmapFactory.decodeByteArray(jpeg,0,jpeg.length,options);
        }catch(Exception e){return null;}
    }
    synchronized void delete(String id){if(SnapshotPolicy.validId(id))file(id).delete();}
    synchronized void prune(Set<String> live){
        File[] entries=dir.listFiles();if(entries==null)return;
        for(File entry:entries){String name=entry.getName();int split=name.indexOf(".preview");
            if(split!=32||!name.matches("[0-9a-f]{32}\\.preview(?:\\.bak|\\.new)?"))continue;
            String id=name.substring(0,32);if(!live.contains(id))delete(id);
        }
    }
}

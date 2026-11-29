package io.myhrome.browser;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;

/** Runs once per main process, before any new download/recording can create scratch/output files. */
final class DownloadCleanup {
    private static boolean done;
    private DownloadCleanup(){}
    static synchronized void ensure(Context context) {
        if(done)return;
        try{DownloadWorkspace.cleanOrphans(context.getCacheDir());}
        catch(Exception e){Log.w("MyhromeDownload","Scratch cleanup failed",e);}
        try{cleanPending(context);}
        catch(Exception e){Log.w("MyhromeDownload","Pending cleanup failed",e);}
        finally{done=true;}
    }
    private static void cleanPending(Context c) {
        Uri collection=MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        String where=MediaStore.Downloads.IS_PENDING+"=1 AND "+MediaStore.Downloads.OWNER_PACKAGE_NAME+"=? AND "+MediaStore.Downloads.RELATIVE_PATH+"=?";
        String[] args={c.getPackageName(),Environment.DIRECTORY_DOWNLOADS+"/Myhrome/"};
        String[] columns={MediaStore.Downloads._ID};
        Cursor cursor;
        if(Build.VERSION.SDK_INT>=30){
            Bundle query=new Bundle();
            query.putString(android.content.ContentResolver.QUERY_ARG_SQL_SELECTION,where);
            query.putStringArray(android.content.ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS,args);
            query.putInt(MediaStore.QUERY_ARG_MATCH_PENDING,MediaStore.MATCH_ONLY);
            cursor=c.getContentResolver().query(collection,columns,query,null);
        }else cursor=c.getContentResolver().query(MediaStore.setIncludePending(collection),columns,where,args,null);
        if(cursor==null)return;
        java.util.ArrayList<Long> ids=new java.util.ArrayList<>();
        try(Cursor rows=cursor){while(rows.moveToNext())ids.add(rows.getLong(0));}
        for(long id:ids)try{c.getContentResolver().delete(ContentUris.withAppendedId(collection,id),where,args);}
        catch(Exception e){Log.w("MyhromeDownload","Could not remove abandoned pending download",e);}
    }
}

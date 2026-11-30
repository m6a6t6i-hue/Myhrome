package io.myhrome.browser;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.MimeTypeMap;
import android.widget.Toast;
import java.util.Locale;

// Only immutable notification PendingIntents from this app can launch this unexported activity.
// It does not initialize the browser or read the browsing profile.
public final class DownloadOpenActivity extends Activity {
    static final String OPEN="io.myhrome.browser.OPEN_COMPLETED_DOWNLOAD";
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        Intent incoming=getIntent();
        Uri uri=incoming==null?null:incoming.getData();
        if(incoming==null||!OPEN.equals(incoming.getAction())||uri==null||!DownloadOpenPolicy.validUri(uri.toString())){finish();return;}
        String name,mime;
        try(Cursor row=getContentResolver().query(uri,new String[]{MediaStore.Downloads.DISPLAY_NAME,MediaStore.Downloads.MIME_TYPE,MediaStore.Downloads.IS_PENDING},null,null,null)){
            if(row==null||!row.moveToFirst()||row.getInt(2)!=0){unavailable();return;}
            name=row.getString(0);mime=row.getString(1);
            if(name==null||name.isEmpty()){unavailable();return;}
        }catch(Exception e){unavailable();return;}
        if(mime==null||mime.isEmpty()||"application/octet-stream".equalsIgnoreCase(mime)){
            int dot=name.lastIndexOf('.');
            String inferred=dot<0?null:MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot+1).toLowerCase(Locale.ROOT));
            mime=inferred==null?"application/octet-stream":inferred;
        }
        final String type=mime;
        if(ThreatRules.risky(name,type)){
            new AlertDialog.Builder(this).setTitle(L.t("Uwaga: plik wykonywalny"))
                .setMessage(name+"\n\n"+L.t("Otwieraj tylko pliki z zaufanego źródła."))
                .setNegativeButton(L.t("Anuluj"),(dialog,which)->finish())
                .setPositiveButton(L.t("Otwórz"),(dialog,which)->open(uri,type))
                .setOnCancelListener(dialog->finish()).show();
        }else open(uri,type);
    }
    private void open(Uri uri,String mime){
        try{startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));finish();}
        catch(Exception e){unavailable();}
    }
    private void unavailable(){Toast.makeText(this,L.t("Otwórz folder Pobrane / Myhrome w menedżerze plików"),Toast.LENGTH_LONG).show();finish();}
}

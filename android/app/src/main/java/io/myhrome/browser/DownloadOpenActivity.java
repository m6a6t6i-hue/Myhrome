package io.myhrome.browser;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.MimeTypeMap;
import android.widget.Toast;
import java.util.Locale;

// Unexported activity used by both the downloads list and immutable notification intents.
public final class DownloadOpenActivity extends Activity {
    static final String OPEN="io.myhrome.browser.OPEN_COMPLETED_DOWNLOAD";
    private static final int INSTALL_PERMISSION=410,INSTALL_RESULT=411;
    private Uri uri;
    private String name,type;
    private boolean waitingPermission,waitingInstaller;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        Intent incoming=getIntent();
        uri=incoming==null?null:incoming.getData();
        if(incoming==null||!OPEN.equals(incoming.getAction())||uri==null||!DownloadOpenPolicy.validUri(uri.toString())){finish();return;}
        if(!readFile()){unavailable();return;}
        if(state!=null){waitingPermission=state.getBoolean("waitingPermission");waitingInstaller=state.getBoolean("waitingInstaller");}
        if(waitingPermission||waitingInstaller)return;
        if(DownloadOpenPolicy.isApk(name,type)){
            new AlertDialog.Builder(this).setTitle(L.t("Zainstalować aplikację?"))
                .setMessage(name+"\n\n"+L.t("Instaluj tylko aplikacje z zaufanych źródeł."))
                .setNegativeButton(L.t("Anuluj"),(d,w)->finish())
                .setPositiveButton(L.t("Instaluj"),(d,w)->install())
                .setOnCancelListener(d->finish()).show();
        }else if(ThreatRules.risky(name,type)){
            new AlertDialog.Builder(this).setTitle(L.t("Otworzyć plik?"))
                .setMessage(name+"\n\n"+L.t("Otwieraj tylko pliki z zaufanego źródła."))
                .setNegativeButton(L.t("Anuluj"),(d,w)->finish())
                .setPositiveButton(L.t("Otwórz"),(d,w)->open())
                .setOnCancelListener(d->finish()).show();
        }else open();
    }
    private boolean readFile(){
        try(Cursor row=getContentResolver().query(uri,new String[]{MediaStore.Downloads.DISPLAY_NAME,MediaStore.Downloads.MIME_TYPE,MediaStore.Downloads.IS_PENDING},null,null,null)){
            if(row==null||!row.moveToFirst()||row.getInt(2)!=0)return false;
            name=row.getString(0);type=row.getString(1);
            if(name==null||name.isEmpty())return false;
        }catch(Exception e){return false;}
        if(type==null||type.isEmpty()||"application/octet-stream".equalsIgnoreCase(type)){
            int dot=name.lastIndexOf('.');
            String inferred=dot<0?null:MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot+1).toLowerCase(Locale.ROOT));
            type=inferred==null?"application/octet-stream":inferred;
        }
        type=DownloadOpenPolicy.normalizeMime(name,type);
        return true;
    }
    @Override protected void onSaveInstanceState(Bundle state){
        state.putBoolean("waitingPermission",waitingPermission);state.putBoolean("waitingInstaller",waitingInstaller);
        super.onSaveInstanceState(state);
    }
    private Intent fileIntent(String action){
        return new Intent(action).setDataAndType(uri,type)
            .setClipData(ClipData.newRawUri("Myhrome download",uri))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }
    private void install(){
        if(!readFile()||!DownloadOpenPolicy.isApk(name,type)){unavailable();return;}
        try{
            if(!getPackageManager().canRequestPackageInstalls()){
                new AlertDialog.Builder(this).setTitle(L.t("Zezwól na instalowanie aplikacji"))
                    .setMessage(L.t("W ustawieniach Androida zezwól Myhrome na instalowanie aplikacji. Potem wróć tutaj."))
                    .setNegativeButton(L.t("Anuluj"),(d,w)->finish())
                    .setPositiveButton(L.t("Ustawienia"),(d,w)->{
                        try{waitingPermission=true;startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName())),INSTALL_PERMISSION);}
                        catch(Exception e){waitingPermission=false;installError();}
                    }).setOnCancelListener(d->finish()).show();return;
            }
            waitingInstaller=true;
            startActivityForResult(fileIntent(Intent.ACTION_VIEW).putExtra(Intent.EXTRA_RETURN_RESULT,true),INSTALL_RESULT);
        }catch(Exception e){waitingInstaller=false;installError();}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==INSTALL_PERMISSION){waitingPermission=false;if(getPackageManager().canRequestPackageInstalls())install();else{Toast.makeText(this,L.t("Nie udzielono zgody na instalację."),Toast.LENGTH_LONG).show();finish();}}
        else if(request==INSTALL_RESULT){waitingInstaller=false;finish();}
    }
    private void open(){try{startActivity(fileIntent(Intent.ACTION_VIEW));finish();}catch(Exception e){unavailable();}}
    private void installError(){Toast.makeText(this,L.t("Nie można uruchomić instalatora. Otwórz APK w folderze Pobrane / Myhrome."),Toast.LENGTH_LONG).show();finish();}
    private void unavailable(){Toast.makeText(this,L.t("Otwórz folder Pobrane / Myhrome w menedżerze plików"),Toast.LENGTH_LONG).show();finish();}
}

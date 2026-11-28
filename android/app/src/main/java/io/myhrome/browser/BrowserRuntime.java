package io.myhrome.browser;
import android.content.Context;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
public final class BrowserRuntime {
    private static GeckoRuntime instance;
    public static synchronized GeckoRuntime get(Context context){
        if(instance==null)instance=GeckoRuntime.create(context.getApplicationContext(),new GeckoRuntimeSettings.Builder().remoteDebuggingEnabled(false).forceUserScalableEnabled(true).loginAutofillEnabled(true).consoleOutput((context.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0).build());
        return instance;
    }
}

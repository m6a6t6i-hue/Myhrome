package io.myhrome.browser;
import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
public final class BrowserRuntime {
    private static GeckoRuntime instance;
    // Gecko prefs for smooth scrolling, trading a little memory and sharpness for frames:
    // shaders compiled up front (no hitch on the first scroll of a page), a taller area painted around the screen
    // so flings do not reach unpainted content, and low quality while zooming.
    static final String PREFS =
        "prefs:\n" +
        "  gfx.webrender.precache-shaders: true\n" +
        "  gfx.webrender.low-quality-pinch-zoom: true\n" +
        "  apz.y_skate_size_multiplier: 3.5\n" +
        "  apz.y_stationary_size_multiplier: 3.0\n" +
        "  apz.x_skate_size_multiplier: 1.5\n" +
        "  apz.x_stationary_size_multiplier: 1.5\n" +
        "  gfx.webrender.program-binary-disk: true\n";
    static String config(Context c){
        try{File f=new File(c.getFilesDir(),"geckoview-config.yaml");try(FileOutputStream o=new FileOutputStream(f)){o.write(PREFS.getBytes(StandardCharsets.UTF_8));}return f.getAbsolutePath();}catch(Exception e){return null;}
    }
    public static synchronized GeckoRuntime get(Context context){
        if(instance==null){Context app=context.getApplicationContext();GeckoRuntimeSettings.Builder b=new GeckoRuntimeSettings.Builder().remoteDebuggingEnabled(false).forceUserScalableEnabled(true).loginAutofillEnabled(true).consoleOutput((app.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0);
            String cfg=config(app);if(cfg!=null)b.configFilePath(cfg);
            instance=GeckoRuntime.create(app,b.build());}
        return instance;
    }
}

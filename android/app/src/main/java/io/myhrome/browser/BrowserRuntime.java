package io.myhrome.browser;
import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
import org.mozilla.geckoview.ContentBlocking;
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
        "  gfx.webrender.program-binary-disk: true\n" +
        // privacy: WebRTC uses the default route only (no local or VPN-hidden address), the referer is cut to
        // the origin across sites, Global Privacy Control, tracking parameters stripped, fingerprinting protection,
        // every site gets its own cookie jar (Total Cookie Protection) and social, fingerprinting, cryptomining
        // and e-mail trackers are blocked
        "  media.peerconnection.ice.default_address_only: true\n" +
        "  media.peerconnection.ice.no_host: true\n" +
        "  media.peerconnection.ice.proxy_only_if_behind_proxy: true\n" +
        "  network.http.referer.XOriginTrimmingPolicy: 2\n" +
        "  privacy.globalprivacycontrol.enabled: true\n" +
        "  privacy.globalprivacycontrol.functionality.enabled: true\n" +
        "  privacy.query_stripping.enabled: true\n" +
        "  privacy.query_stripping.enabled.pbmode: true\n" +
        "  privacy.query_stripping.strip_list: \"" + String.join(" ", MediaRules.TRACKING) + "\"\n" +
        "  privacy.fingerprintingProtection: true\n" +
        "  privacy.fingerprintingProtection.pbmode: true\n" +
        "  privacy.trackingprotection.socialtracking.enabled: true\n" +
        "  privacy.trackingprotection.fingerprinting.enabled: true\n" +
        "  privacy.trackingprotection.cryptomining.enabled: true\n" +
        "  privacy.trackingprotection.emailtracking.enabled: true\n" +
        "  network.cookie.cookieBehavior: 5\n" +
        "  network.cookie.cookieBehavior.pbmode: 5\n" +
        "  privacy.partition.network_state: true\n" +
        // our player frame may retake fullscreen right after the browser's own video fullscreen button; pages
        // still need a tap (the page guard checks navigator.userActivation)
        "  full-screen-api.allow-trusted-requests-only: false\n";
    static String config(Context c){
        try{File f=new File(c.getFilesDir(),"geckoview-config.yaml");try(FileOutputStream o=new FileOutputStream(f)){o.write(PREFS.getBytes(StandardCharsets.UTF_8));}return f.getAbsolutePath();}catch(Exception e){return null;}
    }
    // The same protections through the API (applied after the prefs, so they win). Called by name: methods this
    // GeckoView does not have are skipped instead of failing the build.
    static ContentBlocking.Settings privacy(){
        ContentBlocking.Settings.Builder cb=new ContentBlocking.Settings.Builder();
        int at=0;for(String n:new String[]{"DEFAULT","FINGERPRINTING","CRYPTOMINING","STP","EMAIL"}){Object v=constant(ContentBlocking.AntiTracking.class,n);if(v instanceof Integer)at|=(Integer)v;}
        if(at!=0)call(cb,"antiTracking",at,int.class);
        Object isolate=constant(ContentBlocking.CookieBehavior.class,"ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS");
        if(isolate instanceof Integer){call(cb,"cookieBehavior",isolate,int.class);call(cb,"cookieBehaviorPrivateMode",isolate,int.class);}
        call(cb,"strictSocialTrackingProtection",true,boolean.class);
        call(cb,"queryParameterStrippingEnabled",true,boolean.class);
        call(cb,"queryParameterStrippingPrivateBrowsingEnabled",true,boolean.class);
        call(cb,"queryParameterStrippingStripList",MediaRules.TRACKING.toArray(new String[0]),String[].class);
        call(cb,"fingerprintingProtection",true,boolean.class);
        call(cb,"fingerprintingProtectionPrivateBrowsing",true,boolean.class);
        return cb.build();
    }
    static Object constant(Class<?> c,String name){try{return c.getField(name).get(null);}catch(Throwable e){return null;}}
    static void call(Object target,String method,Object arg,Class<?> type){try{target.getClass().getMethod(method,type).invoke(target,arg);}catch(Throwable ignored){}}
    public static synchronized GeckoRuntime get(Context context){
        if(instance==null){Context app=context.getApplicationContext();GeckoRuntimeSettings.Builder b=new GeckoRuntimeSettings.Builder().remoteDebuggingEnabled(false).forceUserScalableEnabled(true).loginAutofillEnabled(true).consoleOutput((app.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE)!=0);
            String cfg=config(app);if(cfg!=null)b.configFilePath(cfg);b.locales(L.locales());
            b.contentBlocking(privacy());call(b,"globalPrivacyControlEnabled",true,boolean.class);
            instance=GeckoRuntime.create(app,b.build());}
        return instance;
    }
}

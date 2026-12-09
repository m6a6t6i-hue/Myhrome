package io.myhrome.browser;

import android.Manifest;
import android.animation.ValueAnimator;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.io.File;
import java.util.*;
import org.json.*;
import org.mozilla.geckoview.*;

public class MainActivity extends Activity {
    int LINE=0xff313236,ON_ACCENT=0xff10212a;String appliedBrowserTheme="classic";
    int BG=0xff10131c,PANEL=0xff181c27,RAISED=0xff242a39,TEXT=0xfff0f3fa,MUTED=0xffa1adc1,ACCENT=0xff55e2cb;
    final ArrayList<Tab> tabs=new ArrayList<>();
    final Handler main=new Handler(Looper.getMainLooper());
    TabPreviewStore previewStore;boolean prunePreviewsAfterSave;
    GeckoRuntime runtime;Tab notePick;ImageView star,syncIcon;SyncHub syncHub;JSONObject notes=new JSONObject();boolean consentReject;long listsDate;String listsState="",listsError="";PopupWindow suggest;LinearLayout suggestBox;SwipeGeckoView web;View menuButton;boolean dark;Uri pendingDelete;FrameLayout under;ImageView underShot;TextView underTitle,underDots;Tab swipeTarget;int swipeDir;boolean swipeAnimating;Tab current;LinearLayout root,top,bottom;FrameLayout content;View home;EditText address;TextView shield,media,tabsButton,back,forward,effects;ProgressBar progress;SharedPreferences prefs;
    WebExtension ublock,bridge;WebExtension.Port shieldPort;int blockedTotal=0;final HashSet<String> manualHosts=new HashSet<>();final HashSet<String> allowedHosts=new HashSet<>();WebExtension.Action defaultAction;boolean blockerReady=false,extensionsSettled=false,lowMotion=false;String blockerError="";long tapGuardUntil=0,tapToastAt=0;
    final ArrayDeque<String> closedTabs=new ArrayDeque<>();
    JSONArray history=new JSONArray(),bookmarks=new JSONArray();GeckoSession.PromptDelegate.FilePrompt filePrompt;GeckoResult<GeckoSession.PromptDelegate.PromptResponse> fileResult;
    static final class Tab { GeckoSession session;Tab openedFrom;String documentUrl="",documentTitle="";boolean downloadPrompt;String url="",title=L.t("Nowa karta"),pendingUrl;boolean canBack,canForward,loading,deferredRestore;long previewAt,permissionEpoch;Runnable previewRetry;long previewRetryEpoch;final LinkedHashMap<String,String> media=new LinkedHashMap<>();final ArrayList<WebExtension.Port> ports=new ArrayList<>();WebExtension.Action action;Bitmap thumb;String thumbUrl;String previewId=UUID.randomUUID().toString().replace("-","");boolean thumbPending,previewPainted,veilReady,surfacePainted;String motionUrl;boolean motionError;long motionStopped,motionPaintedAt;long thumbRequest;boolean priv,desktop,playing,pinned,groupCollapsed;String groupName="";long crashedAt=-1;boolean recoveryPending;MediaSession mediaSession;String mediaTitle;String note;String imageDocUrl;SyncHub.Link sync;long syncQuiet;String syncRemote;JSONObject syncApply; }
    int dp(float value){return Math.round(value*getResources().getDisplayMetrics().density);}
    GradientDrawable background(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
    TextView label(String text,int size,int color){TextView v=new TextView(this);v.setText(text);v.setTextSize(size);v.setTextColor(color);return v;}
    LinearLayout vertical(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    LinearLayout horizontal(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
    View barIcon(String glyph,String description,Runnable run){ImageView v=new ImageView(this);v.setImageDrawable(new Glyph(glyph,TEXT,dp(22)));v.setScaleType(ImageView.ScaleType.CENTER);v.setContentDescription(description);v.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24)));v.setOnClickListener(x->run.run());UiMotion.press(v,.92f);return v;}
    TextView action(String text,String description,Runnable callback){TextView v=label(text,21,TEXT);v.setGravity(Gravity.CENTER);v.setMinWidth(dp(40));v.setMinHeight(dp(48));v.setContentDescription(description);v.setBackground(background(PANEL,12));v.setOnClickListener(x->callback.run());UiMotion.press(v,.92f);return v;}
    // ask for the panel's fastest mode (120 Hz on most flagships); without it Samsung and others may keep the
    // browser at 60 Hz, which is what makes flings look stepped
    // a crash is written down and shown on the next start, so it can be copied and sent
    void catchCrashes(){final Thread.UncaughtExceptionHandler prev=Thread.getDefaultUncaughtExceptionHandler();final Context c=getApplicationContext();Thread.setDefaultUncaughtExceptionHandler((th,e)->{try{java.io.StringWriter sw=new java.io.StringWriter();e.printStackTrace(new java.io.PrintWriter(sw));c.getSharedPreferences("myhrome",MODE_PRIVATE).edit().putString("crash",sw.toString()).commit();}catch(Throwable ignored){}if(prev!=null)prev.uncaughtException(th,e);});}
    void reportCrash(){final String trace=prefs.getString("crash",null);if(trace==null||isFinishing())return;prefs.edit().remove("crash").apply();new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Myhrome się wcześniej zamknął")).setMessage(trace.length()>1500?trace.substring(0,1500)+"…":trace).setPositiveButton(L.t("Kopiuj"),(d,w)->((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("crash",trace))).setNegativeButton(L.t("Zamknij"),null).show();}
    // swipes in fullscreen video: the phone's media volume (without the system slider) and this window's brightness
    float volumeLevel(){android.media.AudioManager am=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);int max=am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);return max>0?am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)/(float)max:0;}
    float brightnessLevel(){float b=getWindow().getAttributes().screenBrightness;if(b>=0)return Math.min(1,b);try{return Math.min(1,android.provider.Settings.System.getInt(getContentResolver(),android.provider.Settings.System.SCREEN_BRIGHTNESS)/255f);}catch(Exception e){return .5f;}}
    void setLevel(String kind,double value){if("volume".equals(kind)){android.media.AudioManager am=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);int max=am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC,(int)Math.round(Math.max(0,Math.min(1,value))*max),0);return;}
        WindowManager.LayoutParams lp=getWindow().getAttributes();lp.screenBrightness=value<0?WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE:(float)Math.max(.01,Math.min(1,value));getWindow().setAttributes(lp);}
    final List<View> addrSide=new ArrayList<>();final Map<View,Integer> addrWidths=new LinkedHashMap<>();
    LinearLayout addrTools;View addressHome,addressCancel;
    ValueAnimator addressMotion;boolean addressExpanded,addressWide;
    void stopAddressMotion(){if(addressMotion!=null){ValueAnimator old=addressMotion;addressMotion=null;old.cancel();}}
    void expandAddress(boolean on){if(addrTools==null)return;
        applyAddressWidth(on);
        if(on){final EditText field=address;field.post(()->{if(field==address&&field.hasFocus())((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(field,InputMethodManager.SHOW_IMPLICIT);});}
    }
    void applyAddressWidth(boolean on){
        if(addrTools==null||addressCancel==null)return;
        boolean wide=on&&getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_PORTRAIT;
        if(addressExpanded==on&&addressWide==wide)return;
        addressExpanded=on;addressWide=wide;stopAddressMotion();
        ArrayList<View> controls=new ArrayList<>(addrSide);controls.add(addressCancel);
        int n=controls.size();int[] from=new int[n],to=new int[n];float[] alpha=new float[n];
        for(int i=0;i<n;i++){
            View v=controls.get(i);boolean show=v==addressCancel?on:!(wide||on&&v==addressHome);
            int full=addrWidths.getOrDefault(v,dp(44));from[i]=v.getVisibility()==View.GONE?0:Math.max(0,v.getLayoutParams().width);to[i]=show?full:0;alpha[i]=v.getVisibility()==View.GONE?0:v.getAlpha();
            v.setVisibility(View.VISIBLE);v.setClickable(show);v.setImportantForAccessibility(show?View.IMPORTANT_FOR_ACCESSIBILITY_AUTO:View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        }
        final LinearLayout tools=addrTools;float toolsFrom=tools.getVisibility()==View.GONE?0:tools.getAlpha();tools.setVisibility(View.VISIBLE);
        final View[] pageIcons={star,syncIcon};final float[] pageAlpha=new float[2];final boolean[] pageTarget={ !on&&current!=null&&MediaRules.http(current.url),!on&&current!=null&&!current.priv&&(MediaRules.http(current.url)||current.note!=null)};
        for(int i=0;i<2;i++){View icon=pageIcons[i];pageAlpha[i]=icon.getVisibility()==View.GONE?0:icon.getAlpha();if(pageAlpha[i]>0||pageTarget[i])icon.setVisibility(View.VISIBLE);icon.setClickable(false);}
        for(int i=0;i<tools.getChildCount();i++)tools.getChildAt(i).setClickable(on);
        if(on)address.setPadding(dp(16),0,dp(86),0);else addressIcons();
        boolean animate=UiMotion.enabled(this)&&top.isLaidOut();
        java.util.function.Consumer<Float> frame=p->{
            for(int i=0;i<n;i++){View v=controls.get(i);ViewGroup.LayoutParams lp=v.getLayoutParams();int width=Math.round(from[i]+(to[i]-from[i])*p);if(lp.width!=width){lp.width=width;v.setLayoutParams(lp);}v.setAlpha(alpha[i]+((to[i]>0?1:0)-alpha[i])*p);}
            float toolProgress=on?Math.max(0,(p-.45f)/.55f):Math.min(1,p/.45f);
            tools.setAlpha(toolsFrom+((on?1:0)-toolsFrom)*toolProgress);tools.setTranslationX(dp(6)*(1-tools.getAlpha()));
            float iconProgress=on?Math.min(1,p/.45f):Math.max(0,(p-.45f)/.55f);
            for(int i=0;i<2;i++)pageIcons[i].setAlpha(pageAlpha[i]+((pageTarget[i]?1:0)-pageAlpha[i])*iconProgress);
        };
        Runnable finish=()->{for(int i=0;i<n;i++){View v=controls.get(i);v.setVisibility(to[i]>0?View.VISIBLE:View.GONE);v.setAlpha(1);}tools.setVisibility(on?View.VISIBLE:View.GONE);tools.setAlpha(1);tools.setTranslationX(0);refreshAddressPageIcons();};
        if(!animate){frame.accept(1f);finish.run();return;}
        frame.accept(0f);ValueAnimator motion=ValueAnimator.ofFloat(0,1);addressMotion=motion;motion.setDuration(190);motion.setInterpolator(new android.view.animation.DecelerateInterpolator(1.5f));
        motion.addUpdateListener(v->frame.accept((Float)v.getAnimatedValue()));motion.addListener(new android.animation.AnimatorListenerAdapter(){@Override public void onAnimationEnd(android.animation.Animator animation){if(addressMotion==motion){addressMotion=null;finish.run();}}});motion.start();
    }
    void cancelAddressEdit(){
        if(suggest!=null)suggest.dismiss();
        ((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(address.getWindowToken(),0);
        // Move focus to a touch-focusable non-editor, rather than allowing Android to refocus the address.
        root.requestFocus();if(address.hasFocus())address.clearFocus();
        applyAddressWidth(false);update();
    }
    boolean batterySaver(){return prefs!=null&&prefs.getBoolean("batterySaver",false);}
    boolean reduceEffects(){return lowMotion||batterySaver();}
    // Leave display mode selection to Android, including video frame-rate matching.
    Display refreshDisplay(){return Build.VERSION.SDK_INT>=30?getDisplay():getWindowManager().getDefaultDisplay();}
    int[] refreshRates(){
        try{Display d=refreshDisplay();if(d!=null){Display.Mode current=d.getMode();TreeSet<Integer> rates=new TreeSet<>();
            for(Display.Mode m:d.getSupportedModes())if(m.getPhysicalWidth()==current.getPhysicalWidth()&&m.getPhysicalHeight()==current.getPhysicalHeight()&&m.getRefreshRate()>0)rates.add(Math.round(m.getRefreshRate()));
            int[] result=new int[rates.size()+1];int i=1;for(int rate:rates)result[i++]=rate;return result;
        }}catch(Exception ignored){}return new int[]{0};
    }
    void systemRefresh(){try{
        WindowManager.LayoutParams lp=getWindow().getAttributes();int mode=0;
        int wanted=prefs==null?0:prefs.getInt("displayRefreshHz",0);
        Display d=refreshDisplay();
        if(wanted>0&&d!=null){Display.Mode current=d.getMode();float best=Float.MAX_VALUE;
            for(Display.Mode m:d.getSupportedModes()){
                if(m.getPhysicalWidth()!=current.getPhysicalWidth()||m.getPhysicalHeight()!=current.getPhysicalHeight()||Math.round(m.getRefreshRate())!=wanted)continue;
                float error=Math.abs(m.getRefreshRate()-wanted);
                if(error<best||(error==best&&m.getModeId()==current.getModeId())){best=error;mode=m.getModeId();}
            }
        }
        if(lp.preferredDisplayModeId!=mode||lp.preferredRefreshRate!=0){lp.preferredDisplayModeId=mode;lp.preferredRefreshRate=0;getWindow().setAttributes(lp);}
    }catch(Exception ignored){}}
    void scheduleAutoSync(){main.removeCallbacks(autoTick);if(updateResumed&&!isDestroyed())main.postDelayed(autoTick,120000);}

    // --- app lock: fingerprint, face or the screen lock PIN; passwords always, the whole browser when chosen ---
    long unlockedUntil,backgroundAt;boolean authenticating,coldStart=true;FrameLayout lockCover;
    String lockMode(){String m=prefs.getString("lock","passwords");return "off".equals(m)||"start".equals(m)?m:"passwords";}
    boolean secureDevice(){KeyguardManager km=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);return km!=null&&km.isDeviceSecure();}
    void unlock(String reason,Runnable ok,Runnable fail){
        if("off".equals(lockMode())||SystemClock.elapsedRealtime()<unlockedUntil||!secureDevice()){ok.run();return;}
        if(authenticating)return;authenticating=true;
        try{android.hardware.biometrics.BiometricPrompt.Builder b=new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Myhrome").setSubtitle(reason);
            if(Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK|android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(new CancellationSignal(),getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r){authenticating=false;unlockedUntil=SystemClock.elapsedRealtime()+5*60_000;ok.run();}
                @Override public void onAuthenticationError(int code,CharSequence message){authenticating=false;if(fail!=null)fail.run();}});
        }catch(Exception e){authenticating=false;toast(L.t("Blokada niedostępna: ")+e.getMessage());if(fail!=null)fail.run();}}
    // the whole browser behind the lock: a cover until the owner is confirmed
    void lockStart(){if(!"start".equals(lockMode())||!secureDevice()||authenticating)return;boolean due=coldStart||(backgroundAt>0&&SystemClock.elapsedRealtime()-backgroundAt>60_000);coldStart=false;backgroundAt=0;if(!due)return;
        if(lockCover==null){lockCover=new FrameLayout(this);lockCover.setBackgroundColor(BG);lockCover.setClickable(true);LinearLayout box=vertical();box.setGravity(Gravity.CENTER);ImageView logo=new ImageView(this);logo.setImageResource(getApplicationInfo().icon);box.addView(logo,new LinearLayout.LayoutParams(dp(72),dp(72)));TextView t=label(L.t("Myhrome jest zablokowany"),17,TEXT);t.setPadding(0,dp(18),0,dp(18));box.addView(t);TextView go=label(L.t("Odblokuj"),16,ACCENT);go.setPadding(dp(24),dp(12),dp(24),dp(12));go.setBackground(background(RAISED,22));go.setOnClickListener(v->promptCover());box.addView(go);lockCover.addView(box,new FrameLayout.LayoutParams(-1,-1));((ViewGroup)getWindow().getDecorView()).addView(lockCover,new ViewGroup.LayoutParams(-1,-1));}
        promptCover();}
    void promptCover(){unlockedUntil=0;unlock(L.t("Odblokuj Myhrome"),()->{if(lockCover!=null){((ViewGroup)getWindow().getDecorView()).removeView(lockCover);lockCover=null;showPendingUpdate();}},null);}
    final long perfStart=SystemClock.elapsedRealtime();long perfUi=-1,perfShield=-1,perfPage=-1;
    @Override public void onCreate(Bundle saved){super.onCreate(saved);prefs=getSharedPreferences("myhrome",MODE_PRIVATE);previewStore=new TabPreviewStore(this);Vault.migrate(prefs,"history","bookmarks","tabs","downloads","notes","tabs-active","tabs-pinned","tabs-groups");if(Build.VERSION.SDK_INT>=33)setRecentsScreenshotEnabled(!"start".equals(lockMode()));lowMotion=prefs.getBoolean("lowMotion",false);try{history=new JSONArray(Vault.read(prefs,"history","[]"));bookmarks=new JSONArray(Vault.read(prefs,"bookmarks","[]"));}catch(Exception ignored){}
        dark=wantsDark(getResources().getConfiguration());
        systemRefresh();catchCrashes();main.postDelayed(this::reportCrash,1500);
        palette();
        setTheme(dark?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);bars();
        
        ThreatProtection.refresh(this);runtime=BrowserRuntime.get(this);installWebAuthn();MediaService.controls=mediaControls;applyBrowsingPrefs();try{int th=prefs.getInt("theme",0);runtime.getSettings().setPreferredColorScheme(th==1?GeckoRuntimeSettings.COLOR_SCHEME_LIGHT:th==2?GeckoRuntimeSettings.COLOR_SCHEME_DARK:GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM);}catch(Exception ignored){}runtime.setAutocompleteStorageDelegate(logins);buildUi();if(Build.VERSION.SDK_INT>=33)registerReceiver(captureState,new IntentFilter(CaptureService.STATE),RECEIVER_NOT_EXPORTED);else registerReceiver(captureState,new IntentFilter(CaptureService.STATE));installExtensions();
        syncHub=new SyncHub(this,deviceId(),Build.MANUFACTURER.equalsIgnoreCase("samsung")?"Galaxy "+Build.MODEL:Build.MODEL,syncHost);main.postDelayed(()->{if(!isDestroyed())syncHub.start();},1500);
        String launch=getIntent().getDataString();restoreSavedTabs(launch);
        // Foreground lifecycle schedules periodic exchange; no idle background wakeups.
        if(getIntent().getBooleanExtra("downloads",false))main.postDelayed(this::showDownloads,500);
        main.postDelayed(()->checkUpdates(false,null),2500);
    }
    void buildUi(){root=vertical();root.setFocusableInTouchMode(true);root.setBackgroundColor(BG);setContentView(root);if(perfUi<0)root.post(()->{if(perfUi<0)perfUi=SystemClock.elapsedRealtime()-perfStart;});
        root.setOnApplyWindowInsetsListener((view,insets)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());view.setPadding(bars.left,bars.top,bars.right,bars.bottom);}else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
        top=horizontal();top.setBackgroundColor(PANEL);root.addView(top);
        content=new FrameLayout(this);root.addView(content,new LinearLayout.LayoutParams(-1,0,1));under=makeUnder();content.addView(under,new FrameLayout.LayoutParams(-1,-1));web=new SwipeGeckoView(this);/* default SurfaceView backend: never call setViewBackend(SURFACE_VIEW), it drops the surface callback */web.setBackgroundColor(BG);web.listener=swipes;web.pageTwist=()->{Tab c=current;return c!=null&&c.imageDocUrl!=null&&c.imageDocUrl.equals(c.url);};web.motionListener=this::mediaScrollGesture;content.setBackgroundColor(BG);content.addView(web,new FrameLayout.LayoutParams(-1,-1));home=makeHome();content.addView(home,new FrameLayout.LayoutParams(-1,-1));
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setMax(100);progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));progress.setVisibility(View.GONE);content.addView(progress,new FrameLayout.LayoutParams(-1,dp(2),Gravity.TOP));
        buildAddressChrome();
    }
    void buildAddressChrome(){
        stopAddressMotion();addressExpanded=false;addressWide=false;addrWidths.clear();
        // address bar: every control 44 dp high and centred on one line; one icon family
        closeFind();if(bottom!=null&&bottom.getParent()==root)root.removeView(bottom);
        bottom=vertical();bottom.setBackgroundColor(PANEL);root.addView(bottom,new LinearLayout.LayoutParams(-1,-2));LinearLayout addressRow=horizontal();addressRow.setGravity(Gravity.CENTER_VERTICAL);addressRow.setPadding(dp(4),0,dp(4),0);
        addressHome=barIcon("home",L.t("Start"),()->newTab(null));addressRow.addView(addressHome,new LinearLayout.LayoutParams(dp(44),dp(44)));
        address=new EditText(this);address.setSingleLine(true);address.setSelectAllOnFocus(true);address.setTextColor(TEXT);address.setTextSize(15);address.setGravity(Gravity.CENTER_VERTICAL|Gravity.START);address.setIncludeFontPadding(false);address.setHintTextColor(MUTED);address.setHint(L.t("Wyszukaj lub wpisz adres"));address.setPadding(dp(12),0,dp(12),0);address.setBackground(background(RAISED,21));address.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);address.setImeOptions(EditorInfo.IME_ACTION_GO);FrameLayout field=new FrameLayout(this);field.addView(address,new FrameLayout.LayoutParams(-1,-1));address.setPadding(dp(16),0,dp(82),0);star=new ImageView(this);star.setImageDrawable(new Glyph("star",MUTED,dp(20)));star.setScaleType(ImageView.ScaleType.CENTER);star.setContentDescription(L.t("Dodaj do zakładek"));star.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));star.setOnClickListener(v->toggleBookmark());UiMotion.press(star,.92f);FrameLayout.LayoutParams sp=new FrameLayout.LayoutParams(dp(40),-1,Gravity.END|Gravity.CENTER_VERTICAL);sp.rightMargin=dp(38);field.addView(star,sp);syncIcon=new ImageView(this);syncIcon.setImageDrawable(new Glyph("sync",MUTED,dp(20)));syncIcon.setScaleType(ImageView.ScaleType.CENTER);syncIcon.setContentDescription(L.t("Synchronizuj kartę"));syncIcon.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));syncIcon.setOnClickListener(v->showSync());UiMotion.press(syncIcon,.92f);field.addView(syncIcon,new FrameLayout.LayoutParams(dp(40),-1,Gravity.END|Gravity.CENTER_VERTICAL));LinearLayout.LayoutParams fl=new LinearLayout.LayoutParams(0,dp(42),1);fl.setMargins(dp(2),0,dp(2),0);addressRow.addView(field,fl);
        address.setOnKeyListener((v,key,event)->{if(key==KeyEvent.KEYCODE_ESCAPE&&event.getAction()==KeyEvent.ACTION_DOWN&&address.hasFocus()){cancelAddressEdit();return true;}return false;});
        address.setOnEditorActionListener((v,action,event)->{if(action==EditorInfo.IME_ACTION_GO||action==EditorInfo.IME_ACTION_DONE||action==EditorInfo.IME_ACTION_SEARCH||action==EditorInfo.IME_ACTION_SEND||(event!=null&&event.getAction()==KeyEvent.ACTION_DOWN&&event.getKeyCode()==KeyEvent.KEYCODE_ENTER)){go(address.getText().toString());return true;}return false;});
        media=action("↓",L.t("Zapisz wideo lub audio"),this::showMedia);media.setTextColor(ACCENT);addressRow.addView(barIcon("plus",L.t("Nowa karta"),()->newEditableTab(false)),new LinearLayout.LayoutParams(dp(44),dp(44)));
        LinearLayout navigation=horizontal();navigation.setPadding(dp(6),0,dp(6),dp(4));back=action("‹",L.t("Wstecz"),()->{if(current!=null&&current.canBack)current.session.goBack();});forward=action("›",L.t("Dalej"),()->{if(current!=null&&current.canForward)current.session.goForward();});TextView reload=action("↻",L.t("Odśwież"),()->{reloadTab(current);});tabsButton=action("▢",L.t("Otwarte karty"),this::showTabs);
        tabsButton.setGravity(Gravity.CENTER);tabsButton.setIncludeFontPadding(false);UiMotion.press(tabsButton,.92f);tabsButton.setOnLongClickListener(v->{showTabSearch();return true;});addressRow.addView(tabsButton,new LinearLayout.LayoutParams(dp(44),dp(44)));menuButton=barIcon("more",L.t("Menu"),this::showMenu);addressRow.addView(menuButton,new LinearLayout.LayoutParams(dp(40),dp(44)));top.addView(addressRow,new LinearLayout.LayoutParams(-1,dp(56)));
        // While typing, replace Home with Cancel; keep clear and copy at the field's end.
        addrSide.clear();for(int i=0;i<addressRow.getChildCount();i++){View c=addressRow.getChildAt(i);if(c!=field){addrSide.add(c);addrWidths.put(c,c.getLayoutParams().width);}}
        addressCancel=barIcon("close",L.t("Anuluj wpisywanie adresu"),this::cancelAddressEdit);
        addressCancel.setFocusable(false);addressCancel.setVisibility(View.GONE);
        addressRow.addView(addressCancel,0,new LinearLayout.LayoutParams(dp(44),dp(44)));addrWidths.put(addressCancel,dp(44));
        addrTools=horizontal();addrTools.setGravity(Gravity.CENTER_VERTICAL);addrTools.setVisibility(View.GONE);
        ImageView clear=new ImageView(this);clear.setImageDrawable(new Glyph("close",MUTED,dp(18)));clear.setScaleType(ImageView.ScaleType.CENTER);clear.setContentDescription(L.t("Wyczyść adres"));clear.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));clear.setOnClickListener(v->{address.setText("");address.requestFocus();});UiMotion.press(clear,.92f);
        ImageView copy=new ImageView(this);copy.setImageDrawable(new Glyph("copy",MUTED,dp(18)));copy.setScaleType(ImageView.ScaleType.CENTER);copy.setContentDescription(L.t("Kopiuj adres"));copy.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));copy.setOnClickListener(v->{String text=address.getText().toString().trim();if(text.isEmpty()&&current!=null)text=current.url;if(text.isEmpty())return;((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("adres"),text));toast(L.t("Skopiowano adres"));});UiMotion.press(copy,.92f);
        addrTools.addView(copy,new LinearLayout.LayoutParams(dp(40),dp(40)));addrTools.addView(clear,new LinearLayout.LayoutParams(dp(40),dp(40)));field.addView(addrTools,new FrameLayout.LayoutParams(-2,-1,Gravity.END|Gravity.CENTER_VERTICAL));bottom.setVisibility(View.GONE);suggest=null;setupSuggestions();
    }
    float hx,hy;boolean hSwiping,hLocked;VelocityTracker hv;
    // the start page swipes between tabs too (no page to ask there)
    View makeHome(){FrameLayout view=new FrameLayout(this);view.setBackgroundColor(BG);if(!"classic".equals(appliedBrowserTheme))view.addView(new ThemeAmbientView(this,BrowserThemes.palette(appliedBrowserTheme,dark)),new FrameLayout.LayoutParams(-1,-1));ImageView mark=new ImageView(this);mark.setImageDrawable(getDrawable(R.mipmap.ic_launcher));ColorMatrix gray=new ColorMatrix();gray.setSaturation(0);mark.setColorFilter(new ColorMatrixColorFilter(gray));mark.setAlpha("classic".equals(appliedBrowserTheme)?(dark?.16f:.11f):.22f);mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);view.addView(mark,new FrameLayout.LayoutParams(dp(132),dp(132),Gravity.CENTER));view.setOnTouchListener((v,e)->{int a=e.getActionMasked();if(a==MotionEvent.ACTION_DOWN){hx=e.getX();hy=e.getY();hSwiping=false;hLocked=false;if(hv!=null)hv.recycle();hv=VelocityTracker.obtain();}if(hv!=null)hv.addMovement(e);float dx=e.getX()-hx,dy=e.getY()-hy;
        if(hSwiping){if(a==MotionEvent.ACTION_MOVE)swipes.swipeMove(dx);else if(a==MotionEvent.ACTION_UP||a==MotionEvent.ACTION_CANCEL){float vx=0;if(hv!=null){hv.computeCurrentVelocity(1000);vx=hv.getXVelocity();}hSwiping=false;swipes.swipeEnd(dx,a==MotionEvent.ACTION_UP?vx:0);}return true;}
        if(a==MotionEvent.ACTION_MOVE&&!hLocked){if(Math.abs(dy)>dp(26))hLocked=true;else if(Math.abs(dx)>dp(26)&&Math.abs(dx)>2.2f*Math.abs(dy)){hLocked=true;if(swipes.swipeStart(dx<0?1:-1)){hSwiping=true;swipes.swipeMove(dx);}}}return true;});return view;}
    void installExtensions(){
        // Retire the incompatible bundled add-on after an upgrade.
        runtime.getWebExtensionController().list().accept(items->main.post(()->{for(WebExtension old:items)if("uBlock0@raymondhill.net".equals(old.id))runtime.getWebExtensionController().uninstall(old);}),error->{});
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/shield/","shield@myhrome.local").accept(extension->main.post(()->{if(isDestroyed())return;ublock=extension;ublock.setMessageDelegate(shieldMessages,"myhrome_shield");for(Tab t:tabs)t.session.getWebExtensionController().setMessageDelegate(ublock,motionMessages,"myhrome_motion");}),error->main.post(()->shieldFailure(error)));
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/media-bridge/","media@myhrome.local").accept(extension->main.post(()->{if(isDestroyed())return;bridge=extension;bridge.setMessageDelegate(messages,"myhrome");for(Tab t:tabs){t.session.getWebExtensionController().setMessageDelegate(bridge,messages,"myhrome");if(t.note!=null&&!t.url.startsWith("moz-extension:")){String u=noteUrl(t.note);if(u!=null){if(t.deferredRestore){t.url=u;t.pendingUrl=u;}else navigate(t,u);}}}}),error->main.post(()->toast(L.t("Nie udało się uruchomić wykrywania mediów"))));
        main.postDelayed(()->{if(!isDestroyed()&&!blockerReady&&blockerError.isEmpty())shieldFailure(new IllegalStateException(L.t("Przekroczono czas przygotowania filtrów")));},90000);
    }
    void shieldFailure(Throwable error){if(isDestroyed())return;blockerError=L.t("Nie udało się uruchomić ochrony: ")+error.getClass().getSimpleName()+". "+String.valueOf(error.getMessage());android.util.Log.e("MyhromeShield",blockerError,error);blockerReady=false;extensionsSettled=true;toast(L.t("Ochrona reklam nie jest aktywna — szczegóły pod ikoną tarczy"));loadPendingTabs();update();}
    final WebExtension.MessageDelegate shieldMessages=new WebExtension.MessageDelegate(){
        @Override public void onConnect(WebExtension.Port port){if(port.sender.session!=null){port.disconnect();return;}shieldPort=port;port.setDelegate(new WebExtension.PortDelegate(){
            @Override public void onPortMessage(Object value,WebExtension.Port p){if(!(value instanceof JSONObject))return;JSONObject message=(JSONObject)value;main.post(()->{if(isDestroyed())return;String type=message.optString("type");if("error".equals(type)){shieldFailure(new IllegalStateException(message.optString("message")));return;}if("lists".equals(type)){listsDate=message.optLong("listsDate",listsDate);listsState=message.optString("listsState");listsError=message.optString("listsError");return;}if("ready".equals(type)||"settings".equals(type)){listsDate=message.optLong("listsDate",listsDate);consentReject="reject".equals(message.optString("consentMode","accept"));manualHosts.clear();JSONArray ms=message.optJSONArray("manual");if(ms!=null)for(int j=0;j<ms.length();j++)manualHosts.add(ms.optString(j));allowedHosts.clear();JSONArray hosts=message.optJSONArray("allow");if(hosts!=null)for(int i=0;i<hosts.length();i++)allowedHosts.add(hosts.optString(i));}if("tap-guard".equals(type)){tapGuardUntil=message.optBoolean("on")?SystemClock.uptimeMillis()+1600:0;return;}blockedTotal=message.optInt("total",blockedTotal);if("ready".equals(type)){blockerReady=true;extensionsSettled=true;blockerError="";if(perfShield<0)perfShield=SystemClock.elapsedRealtime()-perfStart;android.util.Log.i("MyhromeShield","READY: bundled network and cosmetic filters");loadPendingTabs();}if("settings".equals(type)&&current!=null&&MediaRules.http(current.url))current.session.reload();update();});}
            @Override public void onDisconnect(WebExtension.Port p){if(shieldPort==p)shieldPort=null;}
        });try{JSONObject request=new JSONObject();request.put("type","status");port.postMessage(request);}catch(JSONException ignored){}}
    };
    final WebExtension.MessageDelegate motionMessages=new WebExtension.MessageDelegate(){
        @Override public GeckoResult<Object> onMessage(String app,Object message,WebExtension.MessageSender sender){
            if(!(message instanceof JSONObject)||sender.session==null||!sender.isTopLevel()||isDestroyed())return null;
            JSONObject data=(JSONObject)message;String type=data.optString("type");if(!("veil-ready".equals(type)||"image-doc".equals(type))||!Objects.equals(sender.url,data.optString("url")))return null;
            for(Tab t:tabs)if(t.session==sender.session&&MediaRules.http(sender.url)&&(Objects.equals(sender.url,t.url)||Objects.equals(sender.url,t.motionUrl))){
                // an image opened on its own turns and zooms inside the page: the two-finger page turn stays out of it
                if("image-doc".equals(type)){t.imageDocUrl=sender.url;break;}
                t.veilReady=true;if(t==current){maybeReveal();schedulePreview(t,300);}break;
            }
            return null;
        }
    };
    final WebExtension.ActionDelegate actions=new WebExtension.ActionDelegate(){
        @Override public void onBrowserAction(WebExtension extension,GeckoSession session,WebExtension.Action action){if(session==null)defaultAction=action;else for(Tab t:tabs)if(t.session==session)t.action=action;update();}
        @Override public GeckoResult<GeckoSession> onTogglePopup(WebExtension extension,WebExtension.Action action){return extensionPopup();}
        @Override public GeckoResult<GeckoSession> onOpenPopup(WebExtension extension,WebExtension.Action action){return extensionPopup();}
    };
    final WebExtension.TabDelegate extensionTabs=new WebExtension.TabDelegate(){
        @Override public GeckoResult<GeckoSession> onNewTab(WebExtension extension,WebExtension.CreateTabDetails details){if(tabs.size()>=24)return GeckoResult.fromValue(null);Tab t=createTab(false);if(details.url!=null)t.url=details.url;main.post(()->select(t));return GeckoResult.fromValue(t.session);}
    };
    GeckoResult<GeckoSession> extensionPopup(){GeckoSession popup=new GeckoSession();popup.open(runtime);GeckoView view=new GeckoView(this);view.setSession(popup);Dialog dialog=sheet(L.t("Ochrona witryny"),view,dp(530));dialog.setOnDismissListener(d->{view.releaseSession();popup.close();});return GeckoResult.fromValue(popup);}
    final WebExtension.MessageDelegate messages=new WebExtension.MessageDelegate(){
        @Override public void onConnect(WebExtension.Port port){Tab owner=null;for(Tab t:tabs)if(port.sender.session!=null&&t.session==port.sender.session)owner=t;if(owner==null&&port.sender.session==null&&port.sender.url!=null&&port.sender.url.contains("/note/note.html#"))for(Tab t:tabs)if(t.note!=null&&port.sender.url.endsWith("#"+t.note))owner=t;if(owner==null||owner.ports.size()>=12){port.disconnect();return;}final Tab t=owner;t.ports.add(port);if(t.sync!=null)main.post(()->{try{JSONObject on=new JSONObject();on.put("type","sync");on.put("on",true);port.postMessage(on);if(t.syncApply!=null){JSONObject a=new JSONObject(t.syncApply.toString());a.put("type","sync-apply");port.postMessage(a);}}catch(Exception ignored){}});port.setDelegate(new WebExtension.PortDelegate(){
            @Override public void onPortMessage(Object message,WebExtension.Port p){if(!(message instanceof JSONObject)||!tabs.contains(t)||!t.ports.contains(p)||(p.sender.session!=null&&p.sender.session!=t.session))return;JSONObject data=(JSONObject)message;if("ui-language".equals(data.optString("type"))){try{p.postMessage(new JSONObject().put("type","ui-language").put("lang",L.english()?"en":"pl"));p.postMessage(playerThemeMessage());p.postMessage(new JSONObject().put("type","scroll-gesture").put("active",t==gestureMediaTab&&web.motionDown));}catch(Exception ignored){}return;}if("form-filled".equals(data.optString("type"))){if(t==current&&!t.priv&&p.sender.session==t.session&&p.sender.isTopLevel()&&t.url.equals(p.sender.url)&&pendingFormToken!=null&&pendingFormToken.equals(data.optString("token"))){pendingFormToken=null;int n=data.optInt("count",0);toast(n>0?L.t("Uzupełniono pola: ")+n:L.t("Nie znaleziono odpowiednich pustych pól formularza."));}return;}if(handleSync(t,data,p))return;if("levels".equals(data.optString("type"))){try{JSONObject r=new JSONObject();r.put("type","levels");r.put("volume",volumeLevel());r.put("brightness",brightnessLevel());p.postMessage(r);}catch(Exception ignored){}return;}
                if("level".equals(data.optString("type"))&&t==current){setLevel(data.optString("kind"),data.optDouble("value",0));return;}
                if("open-tab".equals(data.optString("type"))){String u=data.optString("url");if(MediaRules.http(u)&&tabs.size()<24){Tab n=createTab(true,t.priv);navigate(n,u);toast(L.t("Otwarto w nowej karcie"));}return;}if("toast".equals(data.optString("type"))){if(t==current)toast(data.optString("text"));return;}if("capture".equals(data.optString("type"))&&t==current){requestCapture(t,data.optBoolean("audio"));return;}if("save-player".equals(data.optString("type"))&&current==t&&data.optBoolean("resolve")){String page=data.optString("page");if(MediaRules.http(page)&&Extract.supported(page))download(page,page,t.title!=null&&!t.title.isEmpty()?t.title:L.t("wideo"),"extract",data.optBoolean("audio")?"audio":"original",null);else toast(L.t("Ta strona nie udostępnia pliku. Możesz go nagrać podczas odtwarzania."));return;}
                if("save-clip".equals(data.optString("type"))&&current==t){saveClip(t,p.sender.url,data);return;}
                if("choose-streams".equals(data.optString("type"))&&current==t){showStreamChoices(t,p.sender.url,data);return;}
                if("save-player".equals(data.optString("type"))&&current==t){String u=data.optString("url");if(MediaRules.http(u)){String k=data.optBoolean("image")?"image":data.optBoolean("stream")?"stream":MediaRules.kind(u,"");download(u,p.sender.url,MediaRules.filename(u),k!=null?k:data.optBoolean("audio")?"audio":"video",data.optBoolean("only")?"audio":"original",null);}return;}if(!"media".equals(data.optString("type")))return;JSONArray items=data.optJSONArray("items");if(items==null)return;for(int i=0;i<items.length()&&i<150&&t.media.size()<150;i++){JSONObject item=items.optJSONObject(i);if(item==null)continue;String url=item.optString("url"),kind=MediaRules.kind(url,item.optString("type"));if(kind==null&&MediaRules.http(url)){String tag=item.optString("tag");if("VIDEO".equals(tag)||"AUDIO".equals(tag))kind=tag.toLowerCase(Locale.ROOT);}if(kind!=null&&MediaRules.http(url))t.media.put(url,kind);}if(t==current)update();}
            @Override public void onDisconnect(WebExtension.Port p){t.ports.remove(p);}
        });}
    };
    Tab createTab(boolean open){return createTab(open,false);}
    Tab createTab(boolean open,boolean priv){Tab t=new Tab();t.openedFrom=current;t.priv=priv;setup(t);tabs.add(t);if(open)t.session.open(runtime);return t;}
    // A tab's GeckoSession with every delegate; also used to bring a crashed tab back.
    String privateContextId;int retainedPrivateDownloads;
    final DownloadSessionLease<GeckoSession> downloadSessions=new DownloadSessionLease<>();
    void closeDownloadSession(GeckoSession session){downloadSessions.detach(session,()->{if(session.isOpen())session.close();});}
    String privateContext(){if(privateContextId==null)privateContextId="myhrome-private-"+UUID.randomUUID();return privateContextId;}
    void retirePrivateContext(){if(privateContextId==null||retainedPrivateDownloads>0)return;for(Tab t:tabs)if(t.priv)return;String id=privateContextId;privateContextId=null;try{runtime.getStorageController().clearDataForSessionContext(id);}catch(Exception ignored){}}
    void setup(Tab t){GeckoSessionSettings.Builder settings=new GeckoSessionSettings.Builder().usePrivateMode(t.priv);if(t.priv)settings.contextId(privateContext());t.session=new GeckoSession(settings.build());if(t.desktop){t.session.getSettings().setUserAgentMode(GeckoSessionSettings.USER_AGENT_MODE_DESKTOP);t.session.getSettings().setViewportMode(GeckoSessionSettings.VIEWPORT_MODE_DESKTOP);}t.session.setNavigationDelegate(new GeckoSession.NavigationDelegate(){
        @Override public void onLocationChange(GeckoSession session,String url,List<GeckoSession.PermissionDelegate.ContentPermission> permissions,Boolean gesture){if(!ownsSession(t,session))return;if(url==null||url.startsWith("data:")||t.downloadPrompt)return;if("about:blank".equals(url)){if(t.pendingUrl==null&&!MediaRules.http(t.url))t.url="";}else t.url=url;if(t.thumb!=null&&!Objects.equals(t.thumbUrl,t.url))dropPreview(t);syncLocation(t,url);if(t==current)update();saveTabs();}
        @Override public void onCanGoBack(GeckoSession session,boolean value){if(!ownsSession(t,session))return;t.canBack=value;if(t==current)update();}
        @Override public void onCanGoForward(GeckoSession session,boolean value){if(!ownsSession(t,session))return;t.canForward=value;if(t==current)update();}
        @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession session,LoadRequest request){if(!ownsSession(t,session))return GeckoResult.fromValue(AllowOrDeny.DENY);String url=request.uri;boolean internal=url.startsWith("moz-extension://")||url.equals("about:blank");if(!MediaRules.http(url)&&!internal){if(request.target!=TARGET_WINDOW_NEW||request.hasUserGesture)offerExternalApp(t,url);return GeckoResult.fromValue(AllowOrDeny.DENY);}if(ThreatProtection.matches(url)){showThreatWarning(t,url);return GeckoResult.fromValue(AllowOrDeny.DENY);}if(SystemClock.uptimeMillis()<tapGuardUntil&&MediaRules.http(url)&&(request.target==TARGET_WINDOW_NEW||!sameSite(t.url,url))){tapRefused();return GeckoResult.fromValue(AllowOrDeny.DENY);}// tracking parameters never reach the server: load the clean address instead
                if(request.target!=TARGET_WINDOW_NEW&&MediaRules.http(url)){String clean=MediaRules.clean(url);if(!clean.equals(url)){session.loadUri(clean);return GeckoResult.fromValue(AllowOrDeny.DENY);}}
                // A window the page opens on a tap becomes a real popup tab that keeps window.opener (onNewSession):
                // Google Pay, PayPal and sign-in windows report back to the page that opened them and close themselves.
                // Without a tap nothing opens.
                if(request.target==TARGET_WINDOW_NEW)return GeckoResult.fromValue(request.hasUserGesture&&tabs.size()<24&&(MediaRules.http(url)||"about:blank".equals(url))?AllowOrDeny.ALLOW:AllowOrDeny.DENY);return GeckoResult.fromValue(AllowOrDeny.ALLOW);}
        @Override public GeckoResult<GeckoSession> onNewSession(GeckoSession session,String uri){if(!ownsSession(t,session)||tabs.size()>=24)return GeckoResult.fromValue(null);Tab n=createTab(false,t.priv);n.openedFrom=t;if(MediaRules.http(uri))n.url=uri;main.post(()->showPopupTab(n,0));return GeckoResult.fromValue(n.session);}
        @Override public GeckoResult<String> onLoadError(GeckoSession session,String url,WebRequestError error){return GeckoResult.fromValue(errorPage(url,error));}
    });t.session.setProgressDelegate(new GeckoSession.ProgressDelegate(){
        @Override public void onPageStart(GeckoSession session,String url){if(!ownsSession(t,session))return;t.permissionEpoch++;t.thumbRequest++;t.thumbPending=false;t.previewPainted=false;t.surfacePainted=false;t.veilReady=false;t.motionError=false;t.motionStopped=0;t.motionPaintedAt=0;t.motionUrl=url;if(t==current){pageFullscreen=false;top.setVisibility(View.VISIBLE);closeFind();}t.loading=true;t.media.clear();if(t==current){if(fading&&fadeOwner==t)fadeWaiting=false;beginTransition(url);}if(t==current){progress.setVisibility(View.GONE);progress.setProgress(5);final long epoch=t.permissionEpoch;main.postDelayed(()->{if(t==current&&t.permissionEpoch==epoch&&t.loading&&!t.previewPainted){progress.bringToFront();progress.setVisibility(View.VISIBLE);}},900);}}
        @Override public void onProgressChange(GeckoSession session,int value){if(!ownsSession(t,session))return;if(t==current&&!t.previewPainted)progress.setProgress(value);}
        @Override public void onPageStop(GeckoSession session,boolean success){if(!ownsSession(t,session))return;t.loading=false;t.previewPainted=success||t.previewPainted;t.motionError=!success;t.motionStopped=SystemClock.elapsedRealtime();if(t.previewPainted&&t.motionPaintedAt==0)t.motionPaintedAt=t.motionStopped;if(t==current){maybeReveal();final long epoch=t.permissionEpoch;main.postDelayed(()->{if(t==current&&t.permissionEpoch==epoch)maybeReveal();},400);}if(success&&!t.downloadPrompt&&MediaRules.http(t.url)){t.documentUrl=t.url;t.documentTitle=t.title;remember(t,"history");}if(t==current){progress.setVisibility(View.GONE);update();schedulePreview(t,250);schedulePreview(t,1100);schedulePreview(t,5400);}}
    });t.session.setContentDelegate(new GeckoSession.ContentDelegate(){
        @Override public void onTitleChange(GeckoSession session,String title){if(!ownsSession(t,session))return;if(title!=null&&!title.isEmpty())t.title=title.length()>180?title.substring(0,180):title;}
        @Override public void onCloseRequest(GeckoSession session){if(!ownsSession(t,session))return;if(tabs.contains(t))close(t);}
        @Override public void onFirstContentfulPaint(GeckoSession session){if(!ownsSession(t,session))return;if(!t.downloadPrompt&&MediaRules.http(t.url)){t.documentUrl=t.url;t.documentTitle=t.title;}t.previewPainted=true;t.surfacePainted=true;t.motionPaintedAt=SystemClock.elapsedRealtime();if(t==current){progress.setVisibility(View.GONE);if(fadeSpinner!=null)fadeSpinner.setVisibility(View.GONE);final long epoch=t.permissionEpoch;main.postDelayed(()->{if(t==current&&t.permissionEpoch==epoch)maybeReveal();},400);if(perfPage<0&&!t.priv&&MediaRules.http(t.url))perfPage=SystemClock.elapsedRealtime()-perfStart;maybeReveal();schedulePreview(t,180);}}
        @Override public void onFirstComposite(GeckoSession session){if(ownsSession(t,session)&&t==current)maybeReveal();}
        @Override public void onPaintStatusReset(GeckoSession session){if(ownsSession(t,session))t.surfacePainted=false;}
        @Override public void onCrash(GeckoSession session){main.post(()->revive(t,session));}
        @Override public void onKill(GeckoSession session){main.post(()->revive(t,session));}
        @Override public void onFullScreen(GeckoSession session,boolean full){if(t!=current||t.session!=session)return;pageFullscreen=full;if(!full)setLevel("brightness",-1);boolean hide=full;top.setVisibility(hide?View.GONE:View.VISIBLE);closeFind();refreshFullscreenLayout(t,session,full);}
        @Override public void onExternalResponse(GeckoSession session,WebResponse response){if(!ownsSession(t,session)){try{if(response.body!=null)response.body.close();}catch(Exception ignored){}return;}if(t.downloadPrompt){try{if(response.body!=null)response.body.close();}catch(Exception ignored){}return;}String url=response.uri;if(!MediaRules.http(url)){try{if(response.body!=null)response.body.close();}catch(Exception ignored){}toast(L.t("Ten rodzaj pobierania nie jest obsługiwany"));return;}String kind=MediaRules.kind(url,DownloadFilename.header(response.headers,"Content-Type"));String name="stream".equals(kind)?MediaRules.filename(url):DownloadFilename.resolve(url,response.headers,null);t.downloadPrompt=true;saveTabs();confirmDownload(t,url,name,kind,response);}
        @Override public void onContextMenu(GeckoSession session,int x,int y,ContextElement element){if(!ownsSession(t,session))return;if(MediaRules.http(element.linkUri)){new AppAlert.Builder(MainActivity.this,dialogTheme()).setItems(new String[]{L.t("Otwórz w nowej karcie"),L.t("Kopiuj adres")},(d,index)->{if(index==0)newTab(element.linkUri);else{((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("Adres"),element.linkUri));toast(L.t("Skopiowano adres"));}}).show();}}
    });t.session.setPromptDelegate(prompts);
        if(bridge!=null)t.session.getWebExtensionController().setMessageDelegate(bridge,messages,"myhrome");if(ublock!=null){t.session.getWebExtensionController().setActionDelegate(ublock,actions);t.session.getWebExtensionController().setMessageDelegate(ublock,motionMessages,"myhrome_motion");}t.session.setPermissionDelegate(permissions);t.session.setMediaSessionDelegate(media(t));t.session.setPrintDelegate(printing(t));
    }
    // A tap on a video armed the guard (video-guard.cjs): the page may not leave the site or open windows.
    static String siteOf(String url){try{String h=Uri.parse(url).getHost();if(h==null)return "";String[] p=h.toLowerCase(Locale.ROOT).split("\\.");if(p.length<=2)return h.toLowerCase(Locale.ROOT);boolean shortSecond=p[p.length-2].matches("com|net|org|gov|edu|ac|co|or|ne|go|mil|biz|info|waw|wroc|krakow|gda|poznan|lodz|art|med|pc|sklep");int n=shortSecond?3:2;StringBuilder b=new StringBuilder();for(int i=p.length-n;i<p.length;i++){if(b.length()>0)b.append('.');b.append(p[i]);}return b.toString();}catch(Exception e){return "";}}
    static boolean sameSite(String a,String b){String x=siteOf(a);return !x.isEmpty()&&x.equals(siteOf(b));}
    void tapRefused(){blockedTotal++;long now=SystemClock.uptimeMillis();if(now-tapToastAt>8000){tapToastAt=now;main.post(()->toast(L.t("Zablokowano przejście z filmu na inną stronę")));}}
    // --- media: keeps playing with the screen off, lock-screen controls -----
    Tab mediaTab;boolean pageFullscreen;
    MediaSession.Delegate media(Tab t){return new MediaSession.Delegate(){
        @Override public void onActivated(GeckoSession s,MediaSession ms){if(!ownsSession(t,s))return;t.mediaSession=ms;}
        @Override public void onDeactivated(GeckoSession s,MediaSession ms){if(!ownsSession(t,s))return;if(t.mediaSession==ms)t.mediaSession=null;t.playing=false;if(mediaTab==t){mediaTab=null;MediaService.end(MainActivity.this);}}
        @Override public void onMetadata(GeckoSession s,MediaSession ms,MediaSession.Metadata meta){if(!ownsSession(t,s))return;t.mediaTitle=meta==null?null:meta.title;if(mediaTab==t)reportMedia(t);}
        @Override public void onPlay(GeckoSession s,MediaSession ms){if(!ownsSession(t,s))return;t.mediaSession=ms;t.playing=true;mediaTab=t;reportMedia(t);}
        @Override public void onPause(GeckoSession s,MediaSession ms){if(!ownsSession(t,s))return;t.playing=false;if(mediaTab==t)reportMedia(t);}
        @Override public void onStop(GeckoSession s,MediaSession ms){if(!ownsSession(t,s))return;t.playing=false;if(mediaTab==t){mediaTab=null;MediaService.end(MainActivity.this);}}
    };}
    void reportMedia(Tab t){String title=t.mediaTitle!=null&&!t.mediaTitle.isEmpty()?t.mediaTitle:t.title;String site=MediaRules.http(t.url)?Uri.parse(t.url).getHost():"";MediaService.report(this,title,site,t.playing);}
    final MediaService.Controls mediaControls=new MediaService.Controls(){
        @Override public void play(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.play();});}
        @Override public void pause(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.pause();});}
        @Override public void stop(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.pause();});}
    };
    // Wait for the resized GeckoView to be laid out, then notify its fullscreen document.
    // No orientation change, session reload, or forced rotation.
    long fullscreenLayoutGeneration;
    void refreshFullscreenLayout(Tab t,GeckoSession session,boolean full){
        final long seq=++fullscreenLayoutGeneration;final SwipeGeckoView view=web;
        if(view==null||root==null)return;
        root.requestLayout();content.requestLayout();view.requestLayout();
        Runnable refresh=()->{if(seq!=fullscreenLayoutGeneration||isDestroyed()||current!=t||t.session!=session||web!=view||pageFullscreen!=full)return;view.invalidate();if(full)for(WebExtension.Port port:new ArrayList<>(t.ports))try{port.postMessage(new JSONObject().put("type","fullscreen-layout"));}catch(Exception ignored){}};
        view.postOnAnimation(refresh);main.postDelayed(refresh,120);main.postDelayed(refresh,350);
    }
    // --- saved logins (Passwords.java keeps them encrypted) ---------------------------------
    static String hostOf(String url){try{String h=Uri.parse(url).getHost();return h==null?"":h;}catch(Exception e){return "";}}
    boolean privateSession(GeckoSession s){for(Tab t:tabs)if(t.session==s)return t.priv;return true;}
    int findLogin(Autocomplete.LoginEntry e){JSONArray all=Passwords.load(this);for(int i=0;i<all.length();i++){JSONObject o=all.optJSONObject(i);if(o==null)continue;if(e.guid!=null&&e.guid.equals(o.optString("guid")))return i;if(hostOf(e.origin).equals(hostOf(o.optString("origin")))&&String.valueOf(e.username).equals(o.optString("username")))return i;}return -1;}
    static Autocomplete.LoginEntry entry(JSONObject o){return new Autocomplete.LoginEntry.Builder().guid(o.optString("guid")).origin(o.optString("origin")).formActionOrigin(o.optString("formActionOrigin",null)).httpRealm(o.optString("httpRealm",null)).username(o.optString("username")).password(o.optString("password")).build();}
    final Autocomplete.StorageDelegate logins=new Autocomplete.StorageDelegate(){
        @Override public GeckoResult<Autocomplete.LoginEntry[]> onLoginFetch(String domain){ArrayList<Autocomplete.LoginEntry> out=new ArrayList<>();JSONArray all=Passwords.load(MainActivity.this);for(int i=0;i<all.length();i++){JSONObject o=all.optJSONObject(i);if(o==null)continue;String h=hostOf(o.optString("origin"));if(!h.isEmpty()&&h.equalsIgnoreCase(domain))out.add(entry(o));}return GeckoResult.fromValue(out.toArray(new Autocomplete.LoginEntry[0]));}
        @Override public void onLoginSave(Autocomplete.LoginEntry e){try{JSONArray all=Passwords.load(MainActivity.this);int at=findLogin(e);JSONObject o=at>=0?all.getJSONObject(at):new JSONObject();if(at<0)o.put("guid",e.guid!=null&&!e.guid.isEmpty()?e.guid:UUID.randomUUID().toString());o.put("origin",e.origin);o.put("formActionOrigin",e.formActionOrigin);o.put("httpRealm",e.httpRealm);o.put("username",e.username==null?"":e.username);o.put("password",e.password);o.put("changed",System.currentTimeMillis());if(at<0)all.put(o);Passwords.save(MainActivity.this,all);}catch(Exception ignored){}}
        @Override public void onLoginUsed(Autocomplete.LoginEntry e,int fields){}
    };
    void showPasswords(){unlock(L.t("Pokaż zapisane hasła"),this::showPasswordsNow,null);}
    void showPasswordsNow(){JSONArray all=Passwords.load(this);LinearLayout list=vertical();Dialog dialog=sheet(L.t("Hasła"),list,0);settingRow(list,L.t("Importuj hasła"),null,this::choosePasswordCSV);if(all.length()==0)list.addView(label(L.t("Nie masz jeszcze zapisanych haseł. Myhrome zapyta o zapis po zalogowaniu na stronie."),14,MUTED));
        for(int i=0;i<all.length();i++){JSONObject o=all.optJSONObject(i);if(o==null)continue;String host=hostOf(o.optString("origin")),user=o.optString("username");settingRow(list,host,user.isEmpty()?L.t("(bez nazwy użytkownika)"):user,()->{TextView secret=label("••••••••",17,TEXT);secret.setPadding(dp(22),dp(8),dp(22),dp(4));secret.setTextIsSelectable(true);
            AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(host).setMessage(user).setView(secret).setPositiveButton(L.t("Kopiuj hasło"),(x,w)->{((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("Hasło"),o.optString("password")));toast(L.t("Skopiowano hasło"));}).setNeutralButton(L.t("Pokaż"),null).setNegativeButton(L.t("Usuń"),(x,w)->{JSONArray next=new JSONArray(),cur=Passwords.load(this);for(int k=0;k<cur.length();k++){JSONObject c=cur.optJSONObject(k);if(c!=null&&!o.optString("guid").equals(c.optString("guid")))next.put(c);}Passwords.save(this,next);dialog.dismiss();toast(L.t("Usunięto hasło"));showPasswordsNow();}).create();
            d.setOnShowListener(x->d.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v->secret.setText(o.optString("password"))));d.show();});}}

    void choosePasswordCSV(){
        if(!secureDevice()){toast(L.t("Import wymaga potwierdzenia tożsamości i szyfrowania."));return;}
        try{android.hardware.biometrics.BiometricPrompt.Builder b=new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle(L.t("Importuj hasła"));
            if(Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK|android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(new CancellationSignal(),getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){if(isDestroyed())return;new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Importuj hasła")).setMessage(L.t("Plik CSV zawiera jawne hasła. Po imporcie usuń go ręcznie. Istniejące hasła nie zostaną nadpisane.")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Importuj"),(d,w)->{try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),98);}catch(Exception e){toast(L.t("Nie udało się otworzyć pliku."));}}).show();}
            });
        }catch(Exception e){toast(L.t("Import wymaga potwierdzenia tożsamości i szyfrowania."));}
    }
    void importPasswordCSV(Uri uri){
        new Thread(()->{try{PasswordCSV.Result parsed=PasswordCSV.parse(BookmarkIO.read(getContentResolver().openInputStream(uri)));main.post(()->{if(isDestroyed())return;try{int[] counts=Passwords.importCSV(this,parsed);toast(L.t("Dodano hasła: ")+counts[0]+L.t(" · Pominięto: ")+counts[1]);showPasswords();}catch(Exception e){toast(L.t("Nie udało się zaimportować haseł."));}});}catch(Exception e){main.post(()->toast(L.t("Nie udało się zaimportować haseł.")));}},"Myhrome password import").start();
    }
    void translatePage(Tab t){
        if(t==null||current!=t||!tabs.contains(t)||!MediaRules.http(t.url))return;
        final String source=t.url;String[] labels=new String[TranslationPolicy.LABELS.length];for(int i=0;i<labels.length;i++)labels[i]=L.t(TranslationPolicy.LABELS[i]);
        AppDialogs.choose(this,dark,L.t("Przetłumacz stronę"),labels,-1,w->{
            if(current!=t||!tabs.contains(t)||!source.equals(t.url))return;
            final String target=TranslationPolicy.url(source,TranslationPolicy.CODES[w]);if(target==null){toast(L.t("Nie można przetłumaczyć tego adresu."));return;}
            AppDialogs.message(this,dark,L.t("Otworzyć tłumaczenie w nowej karcie?"),L.t("Adres strony wraz z parametrami zapytania zostanie przekazany do Google Translate. Nie tłumacz w ten sposób poufnych stron."),L.t("Przetłumacz"),()->{
                if(current!=t||!tabs.contains(t)||!source.equals(t.url)||!libraryReady())return;
                if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}Tab translated=createTab(true,t.priv);translated.url=target;select(translated);navigate(translated,target);
            },L.t("Anuluj"),null);
        });
    }
    // --- printing: the page as PDF from Gecko, handed to Android's print service (printers, Save as PDF) ------
    Tab offlinePdfTab;String offlinePdfUrl;long offlinePdfEpoch;
    void saveOfflinePdf(Tab t){
        if(t==null||t!=current||t.priv||!MediaRules.http(t.url)||offlinePdfTab!=null)return;
        offlinePdfTab=t;offlinePdfUrl=t.url;offlinePdfEpoch=t.permissionEpoch;
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf");
        intent.putExtra(Intent.EXTRA_TITLE,"Myhrome-page.pdf");
        try{startActivityForResult(intent,104);}catch(Exception e){offlinePdfTab=null;offlinePdfUrl=null;toast(L.t("Nie udało się otworzyć pliku."));}
    }
    void finishOfflinePdf(int result,Intent data){
        Tab t=offlinePdfTab;String source=offlinePdfUrl;long epoch=offlinePdfEpoch;offlinePdfTab=null;offlinePdfUrl=null;
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        if(t==null||t!=current||t.priv||!tabs.contains(t)||!java.util.Objects.equals(source,t.url)||epoch!=t.permissionEpoch||!t.session.isOpen()){toast(L.t("Strona zmieniła się podczas zapisu PDF."));return;}
        Uri dest=data.getData();GeckoSession session=t.session;
        try{session.saveAsPdf().accept(in->main.post(()->{
            if(in==null){toast(L.t("Nie udało się zapisać strony."));return;}
            if(isDestroyed()||current!=t||t.priv||!tabs.contains(t)||t.session!=session||!java.util.Objects.equals(source,t.url)||epoch!=t.permissionEpoch){try{in.close();}catch(Exception ignored){}toast(L.t("Strona zmieniła się podczas zapisu PDF."));return;}
            new Thread(()->{try(java.io.InputStream input=in;java.io.OutputStream out=getContentResolver().openOutputStream(dest,"wt")){if(out==null)throw new java.io.IOException();byte[] buffer=new byte[65536];int count;while((count=input.read(buffer))!=-1)out.write(buffer,0,count);out.flush();main.post(()->toast(L.t("Zapisano stronę do czytania offline.")));}catch(Exception e){main.post(()->toast(L.t("Nie udało się zapisać strony.")));}},"Myhrome offline PDF").start();
        }),e->main.post(()->toast(L.t("Nie udało się zapisać strony."))));}catch(Exception e){toast(L.t("Nie udało się zapisać strony."));}
    }
    void printPage(Tab t){if(t==null)return;toast(L.t("Przygotowuję wydruk…"));try{t.session.saveAsPdf().accept(in->main.post(()->printPdf(in,t.title,null)),e->main.post(()->toast(L.t("Nie udało się przygotować wydruku"))));}catch(Exception e){toast(L.t("Nie udało się przygotować wydruku"));}}
    void printPdf(java.io.InputStream in,String title,GeckoResult<Boolean> done){if(in==null||isDestroyed())return;try{android.print.PrintManager pm=(android.print.PrintManager)getSystemService(PRINT_SERVICE);pm.print(title==null||title.isEmpty()?"Myhrome":title,done==null?new GeckoViewPrintDocumentAdapter(in,this):new GeckoViewPrintDocumentAdapter(in,this,done),null);}catch(Exception e){toast(L.t("Drukowanie nie jest dostępne"));}}
    // window.print() on a page
    GeckoSession.PrintDelegate printing(Tab t){return new GeckoSession.PrintDelegate(){
        @Override public void onPrint(GeckoSession s){main.post(()->printPage(t));}
        @Override public GeckoResult<Boolean> onPrintWithStatus(java.io.InputStream pdf){GeckoResult<Boolean> r=new GeckoResult<>();main.post(()->printPdf(pdf,t.title,r));return r;}
    };}

    // --- desktop version of a page ---------------------------------------------------------
    void desktopMode(Tab t,boolean on){if(t==null)return;t.desktop=on;GeckoSessionSettings st=t.session.getSettings();st.setUserAgentMode(on?GeckoSessionSettings.USER_AGENT_MODE_DESKTOP:GeckoSessionSettings.USER_AGENT_MODE_MOBILE);st.setViewportMode(on?GeckoSessionSettings.VIEWPORT_MODE_DESKTOP:GeckoSessionSettings.VIEWPORT_MODE_MOBILE);t.session.reload();}

    // --- address bar suggestions: search first, then bookmarks and history ------------------
    void setupSuggestions(){address.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence a,int b,int c,int d){}public void onTextChanged(CharSequence a,int b,int c,int d){}public void afterTextChanged(android.text.Editable e){if(address.hasFocus())showSuggestions(e.toString());}});
        address.setOnFocusChangeListener((v,f)->{if(v!=address)return;if(!f&&suggest!=null)suggest.dismiss();expandAddress(f);update();});}
    void showSuggestions(String text){String q=text.trim();if(q.isEmpty()||(current!=null&&q.equals(current.url))){if(suggest!=null)suggest.dismiss();return;}
        if(suggest==null){suggestBox=vertical();suggestBox.setBackground(background(PANEL,0));suggestBox.setPadding(0,dp(4),0,dp(6));suggest=new PopupWindow(suggestBox,-1,-2,false);suggest.setElevation(dp(8));suggest.setInputMethodMode(PopupWindow.INPUT_METHOD_NEEDED);suggest.setOutsideTouchable(true);}
        suggestBox.removeAllViews();String ql=q.toLowerCase(Locale.ROOT);suggestRow("⌕   "+q,MediaRules.http(q)||q.contains(".")&&!q.contains(" ")?L.t("Otwórz"):L.t("Szukaj"),q);
        HashSet<String> seen=new HashSet<>();int n=0;for(JSONArray list:new JSONArray[]{bookmarks,history})for(int i=0;i<list.length()&&n<6;i++){JSONObject o=list.optJSONObject(i);if(o==null)continue;String u=o.optString("url"),tt=o.optString("title");if(!seen.add(u))continue;if(u.toLowerCase(Locale.ROOT).contains(ql)||tt.toLowerCase(Locale.ROOT).contains(ql)){suggestRow((list==bookmarks?"★   ":"◷   ")+(tt.isEmpty()?u:tt),u.replaceFirst("^https?://(www\\.)?",""),u);n++;}}
        if(!suggest.isShowing())try{suggest.showAsDropDown(top,0,0);}catch(Exception ignored){}else suggest.update();}
    void suggestRow(String title,String sub,String target){LinearLayout row=vertical();row.setPadding(dp(18),dp(9),dp(18),dp(9));ripple(row);TextView a=label(title,15,TEXT);a.setSingleLine(true);a.setEllipsize(android.text.TextUtils.TruncateAt.END);TextView b=label(sub,12,MUTED);b.setSingleLine(true);b.setEllipsize(android.text.TextUtils.TruncateAt.END);row.addView(a);row.addView(b);row.setOnClickListener(v->{suggest.dismiss();go(target);});suggestBox.addView(row);}

    // --- settings ----------------------------------------------------------------------------
    static final String[] ENGINES={"Google","DuckDuckGo","Bing","Startpage","Brave Search","Ecosia"};
    static final String[] ENGINE_URLS={"https://www.google.com/search?q=","https://duckduckgo.com/?q=","https://www.bing.com/search?q=","https://www.startpage.com/do/search?query=","https://search.brave.com/search?q=","https://www.ecosia.org/search?q="};
    // Google by default; an engine picked in an older version (stored by its old position) is kept
    int engine(){if(!prefs.contains("searchEngine")){int old=prefs.getInt("engine",0);String[] was={"DuckDuckGo","Google","Bing","Startpage","Brave Search","Ecosia"};int keep=0;if(old>1&&old<was.length)keep=Arrays.asList(ENGINES).indexOf(was[old]);prefs.edit().putInt("searchEngine",Math.max(0,keep)).apply();}return Math.max(0,Math.min(ENGINES.length-1,prefs.getInt("searchEngine",0)));}
    static final int[] TEXT_SIZES={80,90,100,110,120,135,150};
    void applyBrowsingPrefs(){int e=engine();MediaRules.engine=ENGINE_URLS[e];
        try{GeckoRuntimeSettings rs=runtime.getSettings();int size=prefs.getInt("textSize",100);rs.setAutomaticFontSizeAdjustment(size==100);rs.setFontSizeFactor(size/100f);rs.setAllowInsecureConnections(prefs.getBoolean("httpsOnly",true)?GeckoRuntimeSettings.HTTPS_ONLY:GeckoRuntimeSettings.ALLOW_ALL);}catch(Exception ignored){}}
    // Settings in sections, each a card: the current value on the right, switches for on and off, a second line
    // only where the title alone would not say what happens.
    Dialog settingsDialog;
    void showSettings(){if(settingsDialog!=null&&settingsDialog.isShowing())return;LinearLayout list=vertical();Dialog dialog=sheet(L.t("Ustawienia"),list,0);settingsDialog=dialog;dialog.setOnDismissListener(d->{if(settingsDialog==dialog)settingsDialog=null;});populateSettings(list,dialog);}
    void leaveSettings(){if(downloadRulesDialog!=null)downloadRulesDialog.dismiss();if(syncCenterDialog!=null)syncCenterDialog.dismiss();if(settingsDialog!=null)settingsDialog.dismiss();}
    void populateSettings(LinearLayout list,Dialog dialog){Runnable again=()->{list.removeAllViews();populateSettings(list,dialog);};
        LinearLayout look=section(list,L.t("Wygląd"));
        choiceRow(look,L.t("Tryb kolorów"),themeNames(),Math.max(0,Math.min(2,prefs.getInt("theme",0))),i->{prefs.edit().putInt("theme",i).apply();dialog.dismiss();applyTheme();main.postDelayed(this::showSettings,250);});
        valueRow(look,L.t("Motyw kolorystyczny"),null,L.t(BrowserThemes.NAMES[BrowserThemes.index(prefs.getString("browserTheme","classic"))]),()->showBrowserThemes(dialog));
        String[] langKeys={"system","pl","en"},langNames={L.t("Jak w systemie"),"Polski","English"};int langAt=Math.max(0,Arrays.asList(langKeys).indexOf(prefs.getString("lang","system")));
        choiceRow(look,L.t("Język"),langNames,langAt,i->{if(!langKeys[i].equals(prefs.getString("lang","system"))){prefs.edit().putString("lang",langKeys[i]).apply();changeUiLanguage(dialog);}});
        String[] sizes=new String[TEXT_SIZES.length];int at=2;for(int i=0;i<sizes.length;i++){sizes[i]=TEXT_SIZES[i]+"%";if(TEXT_SIZES[i]==prefs.getInt("textSize",100))at=i;}
        choiceRow(look,L.t("Rozmiar tekstu"),sizes,at,i->{prefs.edit().putInt("textSize",TEXT_SIZES[i]).apply();applyBrowsingPrefs();again.run();});
        switchRow(look,L.t("Animacje"),null,!lowMotion,on->{if(on==lowMotion)toggleEffects();});
        switchRow(look,L.t("Wibracje przy dotknięciu"),null,prefs.getBoolean("haptics",true),on->prefs.edit().putBoolean("haptics",on).apply());
        LinearLayout perf=section(list,L.t("Wydajność"));switchRow(perf,L.t("Oszczędzanie pamięci"),L.t("Usuwa nieużywane podglądy, nie zamyka stron"),prefs.getBoolean("memorySaver",true),on->{prefs.edit().putBoolean("memorySaver",on).apply();trimPreviews(false);});switchRow(perf,L.t("Oszczędzanie energii"),L.t("Ogranicza efekty interfejsu, nie odtwarzanie stron"),batterySaver(),on->{prefs.edit().putBoolean("batterySaver",on).apply();systemRefresh();if(home instanceof FrameLayout&&((FrameLayout)home).getChildCount()>0)((FrameLayout)home).getChildAt(0).invalidate();});
        int[] refreshOptions=refreshRates();String[] refreshLabels=new String[refreshOptions.length];int refreshSelected=0;
        int requestedRefresh=prefs.getInt("displayRefreshHz",0);
        for(int i=0;i<refreshOptions.length;i++){refreshLabels[i]=refreshOptions[i]==0?L.t("Jak w systemie"):refreshOptions[i]+" Hz";if(refreshOptions[i]==requestedRefresh)refreshSelected=i;}
        choiceRow(perf,L.t("Częstotliwość odświeżania"),refreshLabels,refreshSelected,i->{prefs.edit().putInt("displayRefreshHz",refreshOptions[i]).apply();systemRefresh();again.run();});
        LinearLayout downloads=section(list,L.t("Pobieranie"));valueRow(downloads,L.t("Katalogi pobierania"),L.t("Reguły zapisu plików"),"›",this::showDownloadRules);
        LinearLayout search=section(list,L.t("Wyszukiwanie"));
        choiceRow(search,L.t("Wyszukiwarka"),ENGINES,engine(),i->{prefs.edit().putInt("searchEngine",i).apply();applyBrowsingPrefs();again.run();});
        LinearLayout safe=section(list,L.t("Prywatność i ochrona"));
        String[] lockKeys={"off","passwords","start"},lockNames={L.t("Wyłączona"),L.t("Hasła"),L.t("Hasła i uruchomienie")};int lockAt=Arrays.asList(lockKeys).indexOf(lockMode());
        choiceRow(safe,L.t("Blokada odciskiem palca"),lockNames,lockAt,i->{Runnable set=()->{prefs.edit().putString("lock",lockKeys[i]).apply();if(Build.VERSION.SDK_INT>=33)setRecentsScreenshotEnabled(!"start".equals(lockKeys[i]));again.run();};if("off".equals(lockMode()))set.run();else{unlockedUntil=0;unlock(L.t("Zmień blokadę"),set,null);}});
        if(!secureDevice()&&!"off".equals(lockMode()))valueRow(safe,L.t("Blokada nie działa"),L.t("Ustaw blokadę ekranu telefonu (PIN, odcisk palca)"),null,()->{try{startActivity(new Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS));}catch(Exception ignored){}});
        String[] consent={L.t("Odrzucaj"),L.t("Akceptuj")};
        choiceRow(safe,L.t("Banery cookies"),consent,consentReject?0:1,i->{boolean r=i==0;consentReject=r;if(shieldPort!=null)try{shieldPort.postMessage(new JSONObject().put("type","consent-mode").put("mode",r?"reject":"accept"));}catch(Exception ignored){}again.run();});
        switchRow(safe,L.t("Tylko HTTPS"),L.t("Ostrzegaj przed stronami bez szyfrowania"),prefs.getBoolean("httpsOnly",true),on->{prefs.edit().putBoolean("httpsOnly",on).apply();applyBrowsingPrefs();});
        String lists="updating".equals(listsState)?L.t("pobieram…"):"error".equals(listsState)?L.t("błąd"):listsDate>0?android.text.format.DateFormat.getMediumDateFormat(this).format(new Date(listsDate)):L.t("brak");
        valueRow(safe,L.t("Filtry reklam"),"error".equals(listsState)?listsError:L.t("Aktualizują się same co tydzień. Dotknij, żeby teraz."),lists,()->{if(shieldPort==null){toast(L.t("Ochrona jeszcze się uruchamia"));return;}try{shieldPort.postMessage(new JSONObject().put("type","update-lists"));}catch(Exception ignored){}listsState="updating";again.run();});
        valueRow(safe,L.t("Ochrona witryny"),null,"›",this::showShield);
        valueRow(safe,L.t("Hasła"),null,null,this::showPasswords);
        valueRow(safe,L.t("Dane formularzy"),null,"›",()->strictFormAuth(L.t("Dane formularzy"),this::editFormProfile));
        valueRow(safe,L.t("Myhrome Sync"),null,"›",this::showSyncCenter);
        valueRow(safe,L.t("Kopia zapasowa"),null,"›",this::showBackup);
        valueRow(safe,L.t("Ochrona przed phishingiem"),null,"›",()->{int n=ThreatProtection.count();String state=n>0?L.t("Adresy na liście: ")+n+" · "+android.text.format.DateFormat.getMediumDateFormat(this).format(new Date(ThreatProtection.updated())):ThreatProtection.running()?L.t("Aktualizuję listę zagrożeń…"):L.t("Lista zagrożeń niedostępna");new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Ochrona przed phishingiem")).setMessage(state).setNegativeButton(L.t("Zamknij"),null).setPositiveButton(L.t("Sprawdź listę zagrożeń"),(d,w)->ThreatProtection.refresh(this)).show();});
        LinearLayout wipe=section(list,L.t("Czyszczenie"));
        valueRow(wipe,L.t("Historia"),null,String.valueOf(history.length()),()->confirm(L.t("Wyczyścić historię?"),null,L.t("Wyczyść"),()->{AutoHistory.clear(prefs);history=new JSONArray();closedTabs.clear();Vault.write(prefs,"history","[]");toast(L.t("Historia wyczyszczona"));again.run();}));
        valueRow(wipe,L.t("Uprawnienia stron"),L.t("Kamera, mikrofon i lokalizacja zapytają ponownie"),null,()->confirm(L.t("Wyczyścić uprawnienia stron?"),null,L.t("Wyczyść"),()->{SharedPreferences.Editor ed=prefs.edit();for(String k:prefs.getAll().keySet())if(k.startsWith("perm:"))ed.remove(k);ed.apply();toast(L.t("Uprawnienia wyczyszczone"));}));
        valueRow(wipe,L.t("Cookies i dane stron"),L.t("Wylogujesz się ze wszystkich stron"),null,()->confirm(L.t("Wyczyścić cookies i dane stron?"),L.t("Zostaniesz wylogowany ze wszystkich stron."),L.t("Wyczyść"),()->{runtime.getStorageController().clearData(StorageController.ClearFlags.ALL);toast(L.t("Dane stron wyczyszczone"));}));
        LinearLayout app=section(list,"Myhrome");
        valueRow(app,L.t("Domyślna przeglądarka"),null,isDefaultBrowser()?L.t("tak"):L.t("nie"),this::makeDefault);
        valueRow(app,L.t("O aplikacji"),null,installedVersion(),this::showAbout);}
    String ruleType(String type){String[] labels={"Obrazy","Wideo","Dźwięk","Dokumenty","Archiwa","Wzorzec nazwy pliku","Wszystkie pliki"};int n=Arrays.asList(DownloadRules.TYPES).indexOf(type);return L.t(labels[Math.max(0,n)]);}
    Dialog downloadRulesDialog;
    void showDownloadRules(){if(downloadRulesDialog!=null&&downloadRulesDialog.isShowing())return;LinearLayout list=vertical();Dialog d=sheet(L.t("Katalogi pobierania"),list,0);downloadRulesDialog=d;d.setOnDismissListener(x->{if(downloadRulesDialog==d)downloadRulesDialog=null;});renderDownloadRules(list);}
    void renderDownloadRules(LinearLayout list){list.removeAllViews();TextView hint=label(L.t("Pierwsza pasująca reguła wygrywa. Tylko na tym urządzeniu."),13,MUTED);hint.setPadding(dp(6),0,dp(6),dp(10));list.addView(hint);
        List<DownloadRules.Rule> rows=DownloadRuleStore.load(this);LinearLayout card=section(list,L.t("Reguły zapisu plików"));
        if(rows.isEmpty())card.addView(label(L.t("Brak reguł. Pobieranie działa jak dotychczas."),14,MUTED));
        for(int i=0;i<rows.size();i++){final int index=i;DownloadRules.Rule r=rows.get(i);String title=ruleType(r.type)+("pattern".equals(r.type)?" · "+r.pattern:"");
            valueRow(card,title,L.t("Pobrane")+"/"+r.folder,"›",()->AppDialogs.choose(this,dark,title,new String[]{L.t("Edytuj"),L.t("Przenieś wyżej"),L.t("Przenieś niżej"),L.t("Usuń")},-1,n->{if(n==0){editDownloadRule(list,index);return;}List<DownloadRules.Rule> next=DownloadRuleStore.load(this);if(index>=next.size())return;if(n==3)next.remove(index);else{int dest=index+(n==1?-1:1);if(dest<0||dest>=next.size())return;Collections.swap(next,index,dest);}if(DownloadRuleStore.save(this,next))renderDownloadRules(list);else toast(L.t("Nieprawidłowa reguła pobierania."));}));
        }
        valueRow(card,L.t("Dodaj regułę"),null,"+",()->editDownloadRule(list,-1));
        TextView fallback=label(L.t("Bez pasującej reguły: Pobrane/Myhrome."),13,MUTED);fallback.setPadding(dp(6),dp(12),0,dp(4));list.addView(fallback);
    }
    void editDownloadRule(LinearLayout list,int index){List<DownloadRules.Rule> rows=DownloadRuleStore.load(this);if(index>=rows.size()||index<0&&rows.size()>=64)return;
        DownloadRules.Rule r=index<0?new DownloadRules.Rule("image","",""):rows.get(index);LinearLayout form=vertical();form.setPadding(dp(20),dp(8),dp(20),dp(8));String[] kinds=new String[DownloadRules.TYPES.length];for(int i=0;i<kinds.length;i++)kinds[i]=ruleType(DownloadRules.TYPES[i]);Spinner select=new Spinner(this);ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,kinds);select.setAdapter(adapter);select.setSelection(Arrays.asList(DownloadRules.TYPES).indexOf(r.type));form.addView(label(L.t("Typ pliku"),13,MUTED));form.addView(select,new LinearLayout.LayoutParams(-1,dp(48)));
        LinearLayout patternBox=vertical();patternBox.addView(label(L.t("Wzorzec nazwy pliku"),13,MUTED));EditText pattern=new EditText(this);pattern.setSingleLine(true);pattern.setHint("mato*.txt");pattern.setText(r.pattern);patternBox.addView(pattern);patternBox.addView(label(L.t("* = dowolny ciąg znaków, ? = jeden znak."),12,MUTED));form.addView(patternBox);patternBox.setVisibility("pattern".equals(r.type)?View.VISIBLE:View.GONE);
        select.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onItemSelected(android.widget.AdapterView<?> p,View v,int pos,long id){patternBox.setVisibility("pattern".equals(DownloadRules.TYPES[pos])?View.VISIBLE:View.GONE);}public void onNothingSelected(android.widget.AdapterView<?> p){}});
        form.addView(label(L.t("Katalog w Pobrane"),13,MUTED));EditText folder=new EditText(this);folder.setSingleLine(true);folder.setHint("xxx/obrazki");folder.setText(r.folder);form.addView(folder);form.addView(label(L.t("Podaj ścieżkę względną. Katalog utworzy się automatycznie."),12,MUTED));
        AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t(index<0?"Dodaj regułę":"Edytuj regułę")).setView(form).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zapisz"),null).create();
        d.setOnShowListener(x->d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{String type=DownloadRules.TYPES[select.getSelectedItemPosition()];DownloadRules.Rule rule=new DownloadRules.Rule(type,"pattern".equals(type)?pattern.getText().toString().trim():"",folder.getText().toString().trim());if(!DownloadRules.valid(rule)){toast(L.t("Nieprawidłowa reguła pobierania."));return;}if(index<0)rows.add(rule);else rows.set(index,rule);if(DownloadRuleStore.save(this,rows)){d.dismiss();renderDownloadRules(list);}else toast(L.t("Nieprawidłowa reguła pobierania."));}));d.show();
    }
    void showBrowserThemes(Dialog settings){LinearLayout list=vertical();Dialog picker=sheet(L.t("Motyw kolorystyczny"),list,0);String selected=prefs.getString("browserTheme","classic");
        for(int i=0;i<BrowserThemes.IDS.length;i++){final int index=i;int[] p=BrowserThemes.palette(BrowserThemes.IDS[i],dark);LinearLayout row=horizontal();row.setPadding(dp(6),dp(8),dp(6),dp(8));ripple(row);
            View swatch=new View(this);GradientDrawable preview=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{p[9],p[2],p[10]});preview.setCornerRadius(dp(8));preview.setStroke(dp(1),p[8]);swatch.setBackground(preview);row.addView(swatch,new LinearLayout.LayoutParams(dp(84),dp(48)));
            TextView title=label(L.t(BrowserThemes.NAMES[i]),16,TEXT);title.setPadding(dp(14),0,0,0);row.addView(title,new LinearLayout.LayoutParams(0,-2,1));if(BrowserThemes.index(selected)==i)row.addView(label("✓",20,ACCENT));
            row.setContentDescription(L.t(BrowserThemes.NAMES[i]));row.setOnClickListener(v->{String id=BrowserThemes.IDS[index];picker.dismiss();if(id.equals(selected))return;settings.dismiss();prefs.edit().putString("browserTheme",id).apply();applyTheme();main.postDelayed(this::showSettings,150);});UiMotion.press(row,.98f);list.addView(row,new LinearLayout.LayoutParams(-1,-2));}
        TextView hint=label(L.t("Animowane tło na nowej karcie. Animacje można wyłączyć w ustawieniach."),13,MUTED);hint.setPadding(dp(6),dp(12),dp(6),0);list.addView(hint);
    }
    void settingRow(LinearLayout list,String title,String value,Runnable run){LinearLayout row=vertical();row.setPadding(dp(4),dp(12),dp(4),dp(12));ripple(row);TextView a=label(title,16,TEXT);TextView b=label(value,13,MUTED);row.addView(a);row.addView(b);row.setOnClickListener(v->run.run());list.addView(row,new LinearLayout.LayoutParams(-1,-2));}
    LinearLayout section(LinearLayout list,String title){TextView h=label(title,13,ACCENT);h.setTypeface(null,Typeface.BOLD);h.setPadding(dp(6),dp(list.getChildCount()==0?2:20),0,dp(8));list.addView(h);
        LinearLayout card=vertical();card.setBackground(background("classic".equals(appliedBrowserTheme)?(dark?0xff252629:0xfff2f4f6):RAISED,0));list.addView(card,new LinearLayout.LayoutParams(-1,-2));return card;}
    LinearLayout baseRow(LinearLayout card,String title,String hint){if(card.getChildCount()>0){View line=new View(this);line.setBackgroundColor(LINE);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,1);lp.setMarginStart(dp(16));card.addView(line,lp);}
        LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setMinimumHeight(dp(54));row.setPadding(dp(16),dp(10),dp(14),dp(10));ripple(row);
        LinearLayout text=vertical();text.addView(label(title,15,TEXT));if(hint!=null&&!hint.isEmpty()){TextView h=label(hint,12,MUTED);h.setPadding(0,dp(2),dp(8),0);text.addView(h);}row.addView(text,new LinearLayout.LayoutParams(0,-2,1));card.addView(row,new LinearLayout.LayoutParams(-1,-2));return row;}
    void valueRow(LinearLayout card,String title,String hint,String value,Runnable run){LinearLayout row=baseRow(card,title,hint);if(value!=null){TextView v=label(value,14,MUTED);v.setSingleLine(true);row.addView(v);}TextView arrow=label("›",20,MUTED);arrow.setPadding(dp(8),0,0,dp(2));row.addView(arrow);row.setOnClickListener(x->run.run());}
    void choiceRow(LinearLayout card,String title,String[] options,int selected,java.util.function.IntConsumer pick){valueRow(card,title,null,options[Math.max(0,Math.min(options.length-1,selected))],()->AppDialogs.choose(this,dark,title,options,selected,i->{if(i!=selected)pick.accept(i);}));}
    void switchRow(LinearLayout card,String title,String hint,boolean on,java.util.function.Consumer<Boolean> change){LinearLayout row=baseRow(card,title,hint);Switch sw=new Switch(this);sw.setChecked(on);sw.setClickable(false);sw.setFocusable(false);
        int[][] st={{android.R.attr.state_checked},{}};sw.setThumbTintList(new android.content.res.ColorStateList(st,new int[]{ACCENT,dark?0xffb0b2b6:0xffffffff}));sw.setTrackTintList(new android.content.res.ColorStateList(st,new int[]{(ACCENT&0x00ffffff)|0x66000000,dark?0xff4a4c50:0xffc5cad0}));row.addView(sw);
        row.setOnClickListener(x->{sw.setChecked(!sw.isChecked());change.accept(sw.isChecked());});}
    void confirm(String title,String message,String action,Runnable run){AlertDialog.Builder b=new AppAlert.Builder(this,dialogTheme()).setTitle(title).setPositiveButton(action,(d,w)->run.run()).setNegativeButton(L.t("Anuluj"),null);if(message!=null)b.setMessage(message);b.show();}
    boolean isDefaultBrowser(){try{android.app.role.RoleManager rm=getSystemService(android.app.role.RoleManager.class);return rm!=null&&rm.isRoleHeld(android.app.role.RoleManager.ROLE_BROWSER);}catch(Exception e){return false;}}
    void makeDefault(){try{android.app.role.RoleManager rm=getSystemService(android.app.role.RoleManager.class);if(rm!=null&&rm.isRoleAvailable(android.app.role.RoleManager.ROLE_BROWSER)&&!rm.isRoleHeld(android.app.role.RoleManager.ROLE_BROWSER)){startActivityForResult(rm.createRequestRoleIntent(android.app.role.RoleManager.ROLE_BROWSER),77);return;}}catch(Exception ignored){}try{startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS));}catch(Exception e){toast(L.t("Ustaw w ustawieniach systemu: Aplikacje domyślne"));}}

    // A single native cover, installed before detaching the old surface. Page veil runs behind it.
    final MainActivity this_=this;FrameLayout fadeLayer;ImageView fade;ProgressBar fadeSpinner;boolean fading,fadeCold,fadeWaiting,fadeChecking,fadeRevealing;int fadeSeq;long fadeStarted;Tab fadeOwner;
    boolean shieldVeil(Tab t){return t!=null&&blockerReady&&MediaRules.http(t.url);}
    boolean cleanPage(Tab t){return t.veilReady||t.motionPaintedAt>0&&SystemClock.elapsedRealtime()-t.motionPaintedAt>=360;}
    boolean needsLoad(Tab t){return TabMotion.cold(t.deferredRestore,t.pendingUrl!=null,t.loading&&!cleanPage(t),t.previewPainted,shieldVeil(t),cleanPage(t));}
    boolean validPreview(Tab t){return t!=null&&!t.priv&&t.thumb!=null&&Objects.equals(t.thumbUrl,t.url);}
    void clearFade(){
        fadeSeq++;fading=false;fadeChecking=false;fadeRevealing=false;fadeWaiting=false;fadeOwner=null;
        if(fadeLayer!=null){fadeLayer.animate().cancel();fadeLayer.setVisibility(View.GONE);fadeLayer.setAlpha(1);}
        if(fade!=null){fade.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)fade.setRenderEffect(null);}
        if(fadeSpinner!=null)fadeSpinner.setVisibility(View.GONE);
    }
    void positionPreview(ImageView image,Bitmap snapshot){
        image.setScaleType(ImageView.ScaleType.MATRIX);image.setImageBitmap(snapshot);
        Matrix matrix=new Matrix();if(snapshot!=null&&content.getWidth()>0){
            float scale=Math.max(content.getWidth()/(float)snapshot.getWidth(),content.getHeight()/(float)snapshot.getHeight());
            matrix.setScale(scale,scale);
        }image.setImageMatrix(matrix);
    }
    void ensureFadeLayer(){
        if(fadeLayer!=null&&fadeLayer.getParent()==content)return;
        fadeLayer=new FrameLayout(this);fadeLayer.setVisibility(View.GONE);fadeLayer.setBackgroundColor(BG);
        fade=new ImageView(this);fadeLayer.addView(fade,new FrameLayout.LayoutParams(-1,-1));
        fadeSpinner=new ProgressBar(this);fadeSpinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(ACCENT));
        fadeLayer.addView(fadeSpinner,new FrameLayout.LayoutParams(dp(36),dp(36),Gravity.CENTER));
        content.addView(fadeLayer,new FrameLayout.LayoutParams(-1,-1));
        fadeLayer.addOnLayoutChangeListener((view,l,top,r,b,ol,ot,orr,ob)->{if(fading&&(r-l!=orr-ol||b-top!=ob-ot)&&fade.getDrawable() instanceof android.graphics.drawable.BitmapDrawable)positionPreview(fade,((android.graphics.drawable.BitmapDrawable)fade.getDrawable()).getBitmap());});
    }
    void coverTab(Tab t,Bitmap snapshot,boolean cold,boolean waitForNavigation){
        if(t==null||t.priv||turning||isDestroyed()||reduceEffects())return;
        clearFade();ensureFadeLayer();fading=true;fadeOwner=t;fadeCold=cold;fadeWaiting=waitForNavigation;fadeStarted=SystemClock.elapsedRealtime();final int generation=fadeSeq;
        // Only the image is blurred. Its opaque parent masks old Gecko frames, including the edges.
        positionPreview(fade,snapshot);
        if(Build.VERSION.SDK_INT>=31)fade.setRenderEffect(cold&&snapshot!=null?android.graphics.RenderEffect.createBlurEffect(dp(14),dp(14),Shader.TileMode.CLAMP):null);
        fadeSpinner.setVisibility(View.GONE);fadeLayer.setAlpha(1);fadeLayer.setVisibility(View.VISIBLE);fadeLayer.bringToFront();
        if(cold)main.postDelayed(()->{if(generation==fadeSeq&&fading&&fadeCold&&!fadeRevealing&&current==t&&!t.previewPainted)fadeSpinner.setVisibility(View.VISIBLE);},TabMotion.SPINNER_DELAY_MS);
        main.postDelayed(()->{if(generation==fadeSeq&&fading&&current==t&&!fadeWaiting)revealCover(generation);},cold?TabMotion.MAX_COVER_MS:380);
        // Startup can be waiting on extension initialization; keep the restored preview visible until navigation starts.
        main.postDelayed(()->{if(generation==fadeSeq&&fading&&current==t)revealCover(generation);},15000);
    }
    void beginTransition(String url){
        Tab t=current;if(t==null||t.priv||!MediaRules.http(url)||turning||reduceEffects()||isDestroyed())return;
        if(fading&&fadeOwner==t&&fadeCold&&!fadeRevealing){fadeWaiting=false;fadeChecking=false;final int g=fadeSeq;main.postDelayed(()->{if(g==fadeSeq&&fading&&current==t)revealCover(g);},TabMotion.MAX_COVER_MS);return;}
        coverTab(t,validPreview(t)?t.thumb:null,true,false);
    }
    boolean coverReady(){
        Tab t=fadeOwner;
        return fading&&t!=null&&current==t&&TabMotion.ready(fadeWaiting,t.previewPainted,fadeCold&&shieldVeil(t),cleanPage(t),t.motionError,SystemClock.elapsedRealtime()-fadeStarted);
    }
    void maybeReveal(){
        if(fadeChecking||fadeRevealing||!coverReady()||web.getSession()!=current.session||web.getVisibility()!=View.VISIBLE)return;
        final int generation=fadeSeq;final Tab t=current;final GeckoSession session=t.session;fadeChecking=true;
        Runnable reveal=()->{if(generation!=fadeSeq||current!=t||t.session!=session||web.getSession()!=session||!fading)return;fadeChecking=false;if(coverReady())revealCover(generation);};
        // Contentful paint on this attachment is the fast path. Do not copy a full-screen bitmap just to fade.
        if(t.surfacePainted||t.motionError){web.postOnAnimation(()->web.postOnAnimation(reveal));return;}
        // Some already-rendered sessions do not emit a new paint event. Only fall back after an actual frame capture.
        web.postOnAnimation(()->{if(generation!=fadeSeq||current!=t||!coverReady())return;try{web.capturePixels().accept(b->{if(b!=null&&!b.isRecycled())web.postOnAnimation(reveal);else if(generation==fadeSeq)fadeChecking=false;},e->{if(generation==fadeSeq)fadeChecking=false;});}catch(Exception ignored){if(generation==fadeSeq)fadeChecking=false;}});
        main.postDelayed(()->{if(generation==fadeSeq&&fadeChecking){fadeChecking=false;if(t.surfacePainted)maybeReveal();else if(!fadeCold&&coverReady())maybeReveal();}},120);
    }
    void revealCover(int generation){
        if(generation!=fadeSeq||!fading||fadeRevealing||fadeLayer==null)return;
        fadeRevealing=true;fadeChecking=false;fadeSpinner.setVisibility(View.GONE);
        final Tab t=fadeOwner;progress.setVisibility(View.GONE);fadeLayer.animate().alpha(0).setDuration(fadeCold?200:140).withEndAction(()->{if(generation==fadeSeq){clearFade();if(current==t)schedulePreview(t,200);}}).start();
    }
    void endTransition(){clearFade();}

    // --- crashed tabs, error pages ----------------------------------------------------------
    boolean ownsSession(Tab t,GeckoSession session){return !isDestroyed()&&tabs.contains(t)&&t.session==session;}
    void revive(Tab t,GeckoSession failed){
        if(!ownsSession(t,failed))return;
        long now=SystemClock.uptimeMillis();boolean retry=CrashRecovery.autoRetry(t.crashedAt,now);t.crashedAt=now;
        String target=t.note!=null?noteUrl(t.note):t.url;
        t.permissionEpoch++;t.canBack=false;t.canForward=false;t.loading=false;t.media.clear();
        t.playing=false;t.mediaSession=null;t.mediaTitle=null;
        if(mediaTab==t){mediaTab=null;MediaService.end(this);}
        ArrayList<WebExtension.Port> oldPorts=new ArrayList<>(t.ports);t.ports.clear();
        for(WebExtension.Port port:oldPorts)try{port.disconnect();}catch(Exception ignored){}
        if(t==current){pageFullscreen=false;top.setVisibility(View.VISIBLE);closeFind();progress.setVisibility(View.GONE);setLevel("brightness",-1);endTransition();}
        if(web.getSession()==failed)web.releaseSession();
        // Install the replacement identity before closing the failed session, so any
        // callbacks posted by the old instance cannot overwrite the restored tab.
        setup(t);try{failed.close();}catch(Exception ignored){}
        t.session.open(runtime);t.session.setActive(t==current&&updateResumed);
        runtime.getWebExtensionController().setTabActive(t.session,t==current);
        if(t==current)web.setSession(t.session);
        t.recoveryPending=true;
        if(retry&&target!=null&&(t.note!=null||MediaRules.http(target))){reloadTab(t);if(t==current)toast(L.t("Strona przestała działać. Wczytuję ją ponownie."));}
        else if(t==current)toast(L.t("Strona znowu przestała działać. Odśwież ją, kiedy zechcesz."));
        saveTabs();update();
    }
    void reloadTab(Tab t){
        if(t==null||!tabs.contains(t))return;
        if(t.recoveryPending){
            String url=t.note!=null?noteUrl(t.note):t.url;
            if(url==null||(!MediaRules.http(url)&&t.note==null))return;
            t.recoveryPending=false;navigate(t,url);return;
        }
        if(!t.url.isEmpty())t.session.reload();
    }
    String errorPage(String url,WebRequestError error){String title=L.t("Nie udało się otworzyć strony"),text=L.t("Sprawdź adres i połączenie z internetem.");int cat=error==null?0:error.category,code=error==null?0:error.code;
        if(cat==WebRequestError.ERROR_CATEGORY_SECURITY){title=L.t("Połączenie nie jest bezpieczne");text=L.t("Certyfikat strony jest nieprawidłowy albo ktoś przechwytuje połączenie. Myhrome nie otworzył tej strony, żeby chronić Twoje dane.");}
        else if(code==WebRequestError.ERROR_UNKNOWN_HOST){title=L.t("Nie znaleziono serwera");text=L.t("Adres może zawierać literówkę albo strona przestała istnieć.");}
        else if(code==WebRequestError.ERROR_OFFLINE){title=L.t("Brak połączenia z internetem");text=L.t("Włącz Wi-Fi lub dane komórkowe i spróbuj ponownie.");}
        else if(code==WebRequestError.ERROR_NET_TIMEOUT){title=L.t("Serwer nie odpowiada");text=L.t("Strona jest przeciążona albo połączenie jest bardzo wolne.");}
        else if(code==WebRequestError.ERROR_CONNECTION_REFUSED){title=L.t("Serwer odrzucił połączenie");text=L.t("Strona może być chwilowo wyłączona.");}
        String safe=url==null?"":url.replace("&","&amp;").replace("<","&lt;").replace("\"","&quot;");
        String html="<!doctype html><html lang=pl><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>"+title+"</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 system-ui,sans-serif;background:#fff;color:#343940}main{max-width:420px;padding:32px;text-align:center}.i{font-size:46px;color:#426d81}h1{font-size:22px;font-weight:600;margin:12px 0}p{color:#68717a}a.b{display:inline-block;margin-top:18px;padding:12px 22px;border-radius:24px;background:#426d81;color:#fff;text-decoration:none;font-weight:600}small{display:block;margin-top:22px;color:#9aa0a6;word-break:break-all}@media(prefers-color-scheme:dark){body{background:#191a1b;color:#eee}p{color:#a9aaae}.i{color:#9dc1d4}a.b{background:#9dc1d4;color:#10232c}}</style><main><div class=i>"+(cat==WebRequestError.ERROR_CATEGORY_SECURITY?"&#9888;":"&#11041;")+"</div><h1>"+title+"</h1><p>"+text+"</p><a class=b href=\""+safe+L.t("\">Spróbuj ponownie</a><small>")+safe+(code!=0?" · "+code:"")+"</small></main></html>";
        try{return "data:text/html;charset=utf-8;base64,"+android.util.Base64.encodeToString(html.getBytes("UTF-8"),android.util.Base64.NO_WRAP);}catch(Exception e){return null;}}

    // --- site permissions: camera, microphone, location; DRM and silent autoplay allowed, notifications never -----
    GeckoSession.PermissionDelegate.Callback androidPermissions;Tab androidPermissionTab;String androidPermissionPage;long androidPermissionEpoch,androidPermissionSelection;String[] androidPermissionNames;long permissionSelection;
    final GeckoSession.PermissionDelegate permissions=new GeckoSession.PermissionDelegate(){
        @Override public void onAndroidPermissionsRequest(GeckoSession session,String[] wanted,Callback callback){
            Tab t=current;if(t==null||t.session!=session||!libraryReady()||!SecurityBoundaries.secureSameOrigin(t.url,t.url)){callback.reject();return;}
            if(wanted==null||wanted.length==0){callback.grant();return;}
            boolean all=true;for(String w:wanted){if(!Manifest.permission.CAMERA.equals(w)&&!Manifest.permission.RECORD_AUDIO.equals(w)&&!Manifest.permission.ACCESS_FINE_LOCATION.equals(w)&&!Manifest.permission.ACCESS_COARSE_LOCATION.equals(w)){callback.reject();return;}if(checkSelfPermission(w)!=PackageManager.PERMISSION_GRANTED)all=false;}
            if(all){callback.grant();return;}if(androidPermissions!=null){callback.reject();return;}
            androidPermissions=callback;androidPermissionTab=t;androidPermissionPage=t.url;androidPermissionEpoch=t.permissionEpoch;androidPermissionSelection=permissionSelection;androidPermissionNames=wanted.clone();
            try{requestPermissions(wanted,96);}catch(Exception e){androidPermissions=null;androidPermissionTab=null;androidPermissionPage=null;androidPermissionNames=null;callback.reject();}
        }
        @Override public GeckoResult<Integer> onContentPermissionRequest(GeckoSession session,ContentPermission perm){switch(perm.permission){
            case PERMISSION_AUTOPLAY_INAUDIBLE:case PERMISSION_MEDIA_KEY_SYSTEM_ACCESS:case PERMISSION_PERSISTENT_STORAGE:case PERMISSION_STORAGE_ACCESS:return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
            case PERMISSION_GEOLOCATION:return ask(session,perm.uri,"location",L.t("Strona chce znać Twoją lokalizację."));
            default:return GeckoResult.fromValue(ContentPermission.VALUE_DENY);}}
        @Override public void onMediaPermissionRequest(GeckoSession session,String uri,MediaSource[] video,MediaSource[] audio,MediaCallback callback){MediaSource cam=null,mic=null;if(video!=null)for(MediaSource m:video){if(cam==null||(m.name!=null&&m.name.toLowerCase(Locale.ROOT).contains("front")))cam=m;}if(audio!=null&&audio.length>0)mic=audio[0];final MediaSource v=cam,a=mic;
            String what=v!=null&&a!=null?L.t("kamery i mikrofonu"):v!=null?"kamery":"mikrofonu";ask(session,uri,v!=null?(a!=null?"camera+mic":"camera"):"mic",L.t("Strona chce użyć ")+what+".").accept(r->{if(r!=null&&r==ContentPermission.VALUE_ALLOW)callback.grant(v,a);else callback.reject();});}
    };
    // Permissions are scoped to an exact web origin. Private choices are never persisted.
    GeckoResult<Integer> ask(GeckoSession session,String uri,String kind,String question){
        final int deny=GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY,allow=GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW;
        final Tab t=current;final String origin=SecurityBoundaries.origin(uri);
        if(t==null||t.session!=session||!libraryReady()||!SecurityBoundaries.secureSameOrigin(t.url,origin))return GeckoResult.fromValue(deny);
        final String page=t.url;final long epoch=t.permissionEpoch,selection=permissionSelection;
        GeckoResult<Integer> result=new GeckoResult<>();main.post(()->{
            if(!libraryReady()||current!=t||t.session!=session||!Objects.equals(page,t.url)||t.permissionEpoch!=epoch||permissionSelection!=selection){try{result.complete(deny);}catch(Exception ignored){}return;}
            AlertDialog dialog=new AppAlert.Builder(this,dialogTheme()).setTitle(origin).setMessage(question)
                .setPositiveButton(L.t("Zezwól"),(d,w)->{boolean valid=libraryReady()&&current==t&&t.session==session&&Objects.equals(page,t.url)&&t.permissionEpoch==epoch&&permissionSelection==selection;try{result.complete(valid?allow:deny);}catch(Exception ignored){}})
                .setNegativeButton(L.t("Odmów"),(d,w)->{try{result.complete(deny);}catch(Exception ignored){}}).create();
            dialog.setOnCancelListener(d->{try{result.complete(deny);}catch(Exception ignored){}});dialog.show();
        });return result;
    }
    boolean restoringTabs;
    void restoreSavedTabs(String launch){restoringTabs=true;try{
        String savedRaw=Vault.read(prefs,"tabs",null),idRaw=Vault.read(prefs,"tabs-preview-ids",null);
        JSONArray saved=new JSONArray(savedRaw==null?"[]":savedRaw),previewIds=new JSONArray(idRaw==null?"[]":idRaw);
        prunePreviewsAfterSave=(savedRaw!=null||!prefs.contains("tabs"))&&(idRaw!=null||!prefs.contains("tabs-preview-ids"));
        HashSet<String> restoredIds=new HashSet<>();try{notes=new JSONObject(Vault.read(prefs,"notes","{}"));}catch(Exception e){notes=new JSONObject();}
        JSONArray pins;try{pins=new JSONArray(Vault.read(prefs,"tabs-pinned","[]"));}catch(Exception e){pins=new JSONArray();}
        JSONArray groups;try{groups=new JSONArray(Vault.read(prefs,"tabs-groups","[]"));}catch(Exception e){groups=new JSONArray();}
        int wanted=-1;try{wanted=Integer.parseInt(Vault.read(prefs,"tabs-active","-1"));}catch(Exception ignored){}Tab selected=null;
        for(int i=0;i<saved.length()&&tabs.size()<24;i++){String entry=saved.optString(i);boolean note=entry.startsWith("note:")&&entry.substring(5).matches("[A-Za-z0-9_-]{1,64}")&&notes.opt(entry.substring(5)) instanceof String;if(!note&&(!MediaRules.http(entry)||UpdateAssets.isDirectApk(entry)))continue;
            Tab t=createTab(false);t.deferredRestore=true;if(note){t.note=entry.substring(5);t.title=L.t("Notatka");String u=noteUrl(t.note);if(u!=null){t.url=u;t.pendingUrl=u;}}else{t.url=entry;t.pendingUrl=entry;t.title=Uri.parse(entry).getHost();if(t.title==null)t.title=entry;}
            String restoredId=previewIds.optString(i,"");if(SnapshotPolicy.validId(restoredId)&&restoredIds.add(restoredId))t.previewId=restoredId;
            t.thumb=previewStore.read(t.previewId,entry);if(t.thumb!=null){t.thumbUrl=t.url;t.previewAt=SystemClock.elapsedRealtime();}
            t.pinned=entry.equals(pins.optString(i,""));JSONObject g=groups.optJSONObject(i);if(!t.pinned&&g!=null&&entry.equals(g.optString("url"))){t.groupName=TabGroups.clean(g.optString("name"));t.groupCollapsed=!t.groupName.isEmpty()&&g.optBoolean("collapsed",false);}if(i==wanted)selected=t;
        }
        sortPinnedTabs();
        // External launch is a new tab; preserve saved tabs if capacity permits.
        if(MediaRules.http(launch)&&tabs.size()<24)newTab(launch);else if(!tabs.isEmpty())select(selected!=null?selected:tabs.get(tabs.size()-1));else newTab(null);
    }catch(Exception e){prunePreviewsAfterSave=false;if(current==null){if(tabs.isEmpty())newTab(null);else select(tabs.get(0));}}finally{restoringTabs=false;saveTabs();}}
    // Gecko opens the popup's session right after onNewSession returns it; the tab is shown once that happened.
    void showPopupTab(Tab n,int tries){if(!tabs.contains(n))return;if(!n.session.isOpen()){if(tries<30)main.postDelayed(()->showPopupTab(n,tries+1),16);else close(n);return;}select(n);saveTabs();}
    // Links to apps (bank and payment apps, BLIK, intent://, tel:, mailto:) go to Android after a question. The intent can
    // only reach a browsable activity of another app: no explicit component, no selector, no URI permission grants.
    long externalAsked;
    void offerExternalApp(Tab t,String url){
        String scheme=url.contains(":")?url.substring(0,url.indexOf(':')).toLowerCase(Locale.ROOT):"";
        if(scheme.isEmpty()||java.util.Arrays.asList("javascript","data","file","content","about","blob","resource","chrome","view-source","moz-extension","jar","wyciwyg").contains(scheme))return;
        if(isFinishing()||t!=current||SystemClock.uptimeMillis()-externalAsked<1500)return;
        Intent intent;
        try{intent="intent".equals(scheme)?Intent.parseUri(url,Intent.URI_INTENT_SCHEME):new Intent(Intent.ACTION_VIEW,android.net.Uri.parse(url));}catch(Exception e){return;}
        intent.addCategory(Intent.CATEGORY_BROWSABLE);intent.setComponent(null);intent.setSelector(null);
        intent.setFlags(intent.getFlags()&~(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION));
        if(getPackageName().equals(intent.getPackage()))return;
        String fallback=intent.getStringExtra("browser_fallback_url");if(fallback!=null&&!MediaRules.http(fallback))fallback=null;
        externalAsked=SystemClock.uptimeMillis();
        String what="intent".equals(scheme)?(intent.getPackage()!=null?intent.getPackage():String.valueOf(intent.getScheme())):scheme+":";
        final String fb=fallback;final Intent go=intent;
        new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Otworzyć w aplikacji?")).setMessage(L.t("Strona chce otworzyć zewnętrzną aplikację")+" ("+what+").").setPositiveButton(L.t("Otwórz"),(x,w)->{
            try{startActivity(go);}catch(Exception e){
                if(fb!=null&&tabs.contains(t)){navigate(t,fb);return;}
                String pkg=go.getPackage();
                if(pkg!=null)try{startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("market://details?id="+android.net.Uri.encode(pkg))).addCategory(Intent.CATEGORY_BROWSABLE));return;}catch(Exception ignored){}
                toast(L.t("Brak aplikacji, która to otworzy."));
            }
        }).setNegativeButton(L.t("Anuluj"),null).show();
    }
    void activateRestoredTab(Tab t){if(t==null||!t.deferredRestore)return;t.deferredRestore=false;if(!t.session.isOpen())t.session.open(runtime);if(t.note!=null&&t.pendingUrl==null){String url=noteUrl(t.note);if(url!=null){t.url=url;t.pendingUrl=url;}}if(extensionsSettled&&t.pendingUrl!=null){String url=t.pendingUrl;t.pendingUrl=null;navigate(t,url);}}
    void newEditableTab(boolean priv){if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}final Tab t=createTab(true,priv);select(t);address.setText("");address.requestFocus();address.setSelection(0);address.post(()->{if(!isDestroyed()&&current==t&&address.hasFocus()&&address.getWindowToken()!=null)((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(address,InputMethodManager.SHOW_IMPLICIT);});main.postDelayed(()->{if(!isDestroyed()&&current==t&&address.hasFocus()&&address.getWindowToken()!=null)((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(address,InputMethodManager.SHOW_IMPLICIT);},180);}
    void newTab(String url){if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}Tab t=createTab(true);if(MediaRules.http(url))t.url=url;select(t);if(MediaRules.http(url))navigate(t,url);}
    void select(Tab t){if(!tabs.contains(t))return;if(current==t&&web.getSession()==t.session){update();schedulePreview(t,180);return;}Tab previous=current;if(current!=null){current.thumbRequest++;current.thumbPending=false;}if(current!=t&&tabSearchDialog!=null)tabSearchDialog.dismiss();
        // Clear transient bitmaps before releasing the protected window state.
        if(t.priv)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(current!=t&&SnapshotPolicy.privateBoundary(current!=null&&current.priv,t.priv)){clearFade();slideId++;slideShown=false;swipeAnimating=false;clearSlideImages();turnShot=null;turnTab=null;if(stageShot!=null)stageShot.setImageDrawable(null);if(stageBlur!=null)stageBlur.setImageDrawable(null);}
        if(previous!=t){
            if((previous==null||!previous.priv)&&!t.priv&&(MediaRules.http(t.url)||t.note!=null)&&!turning&&!reduceEffects()){
                boolean cold=needsLoad(t);
                coverTab(t,validPreview(t)?t.thumb:null,cold,t.deferredRestore||t.pendingUrl!=null||(!t.loading&&!t.previewPainted));
            }else clearFade();
            pageFullscreen=false;top.setVisibility(View.VISIBLE);closeFind();permissionSelection++;stopCapture();
        }address.clearFocus();if(web.getSession()!=null)web.releaseSession();current=t;progress.setVisibility(View.GONE);t.surfacePainted=false;web.coverUntilFirstPaint(BG);if(t.thumb!=null)t.previewAt=SystemClock.elapsedRealtime();trimPreviews(false);activateRestoredTab(t);for(Tab a:tabs){if(a.session.isOpen()){a.session.setActive(a==t);runtime.getWebExtensionController().setTabActive(a.session,a==t);}}if(t.session.isOpen())web.setSession(t.session);else main.post(()->{if(current==t&&t.session.isOpen()){web.setSession(t.session);maybeReveal();}});if(!t.priv)getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);update();maybeReveal();schedulePreview(t,250);schedulePreview(t,1000);}
    void update(){if(isDestroyed()||current==null)return;if(!address.hasFocus())address.setText("about:blank".equals(current.url)?"":current.url);boolean start=current.url.isEmpty()||current.url.equals("about:blank")||!extensionsSettled;home.setVisibility(start?View.VISIBLE:View.GONE);web.setVisibility(start?View.GONE:View.VISIBLE);tabsButton.setText(tabs.size()>99?":D":String.valueOf(tabs.size()));tabsButton.setContentDescription(L.t("Karty: ")+tabs.size());tabsButton.setTextSize(tabs.size()>9?10:12);tabsButton.setTypeface(null,Typeface.BOLD);GradientDrawable sq=new GradientDrawable();sq.setStroke(dp(2),TEXT);sq.setCornerRadius(dp(4));android.graphics.drawable.RippleDrawable rp=new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),new android.graphics.drawable.InsetDrawable(sq,dp(11)),background(0xff000000,24));tabsButton.setBackground(rp);boolean page=MediaRules.http(current.url);boolean marked=page&&bookmarked(current.url);star.setImageDrawable(new Glyph(marked?"star-on":"star",marked?ACCENT:MUTED,dp(20)));star.setContentDescription(marked?L.t("Usuń z zakładek"):L.t("Dodaj do zakładek"));back.setAlpha(current.canBack?1:.3f);forward.setAlpha(current.canForward?1:.3f);media.setText(current.media.isEmpty()?"↓":"↓ "+current.media.size());media.setTextSize(16);address.setBackground(background(current.priv?(dark?0xff3b2f5c:0xffe6defa):RAISED,23));address.setHint(current.priv?L.t("Karta prywatna: wyszukaj lub wpisz adres"):L.t("Wyszukaj lub wpisz adres"));
        if(current.note!=null){if(!address.hasFocus())address.setText("");address.setHint(L.t("Notatka"));}
        syncIcon.setImageDrawable(new Glyph("sync",current.sync!=null?ACCENT:MUTED,dp(20)));syncIcon.setContentDescription(current.sync!=null?L.t("Zsynchronizowano z ")+current.sync.peer.name:L.t("Synchronizuj kartę"));
        refreshAddressPageIcons();addressIcons();}
    // the address text ends before the icons inside the field (sync at the end, the star before it)
    void refreshAddressPageIcons(){if(addressMotion!=null||current==null)return;boolean editing=address.hasFocus();boolean page=MediaRules.http(current.url);boolean[] visible={page&&!editing,(page||current.note!=null)&&!current.priv&&!editing};View[] icons={star,syncIcon};for(int i=0;i<2;i++){icons[i].setVisibility(visible[i]?View.VISIBLE:View.GONE);icons[i].setAlpha(1);icons[i].setClickable(visible[i]);}}
    void addressIcons(){if(address.hasFocus()||current==null)return;boolean st=MediaRules.http(current.url),sv=(st||current.note!=null)&&!current.priv;FrameLayout.LayoutParams lp=(FrameLayout.LayoutParams)star.getLayoutParams();int m=sv?dp(38):0;if(lp.rightMargin!=m){lp.rightMargin=m;star.setLayoutParams(lp);}int end=(sv?dp(38):0)+(st?dp(40):0);address.setPadding(dp(16),0,Math.max(dp(14),end+dp(6)),0);}
    void go(String input){if(suggest!=null)suggest.dismiss();String url=MediaRules.address(input);if(url==null){toast(L.t("Nieprawidłowy lub nieobsługiwany adres"));return;}((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(address.getWindowToken(),0);address.clearFocus();if(current==null)newTab(url);else{navigate(current,url);update();}}
    void showThreatWarning(Tab t,String url){main.post(()->{if(!isDestroyed()&&current==t){String host=SecurityBoundaries.origin(url);new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Zablokowano zgłoszony adres phishingowy.")).setMessage(host==null?"":host).setPositiveButton(L.t("Zamknij"),null).show();}});}
    void navigate(Tab t,String url){if(url==null)return;if(t.deferredRestore){t.url=url;t.pendingUrl=url;return;}if(ThreatProtection.matches(url)){t.pendingUrl=null;showThreatWarning(t,url);return;}t.recoveryPending=false;if(t==current&&!t.priv&&MediaRules.http(url)&&!(fading&&fadeOwner==t&&fadeCold&&!fadeRevealing))coverTab(t,validPreview(t)?t.thumb:null,true,true);if(!Objects.equals(t.url,url))dropPreview(t);t.thumbRequest++;t.thumbPending=false;t.previewPainted=false;t.surfacePainted=false;t.veilReady=false;t.motionError=false;t.motionStopped=0;t.motionPaintedAt=0;t.motionUrl=url;t.url=url;if(!extensionsSettled){t.pendingUrl=url;saveTabs();return;}t.pendingUrl=null;saveTabs();t.session.loadUri(url);}
    void loadPendingTabs(){for(Tab t:tabs){if(!t.deferredRestore&&t.pendingUrl!=null){String url=t.pendingUrl;t.pendingUrl=null;if(ThreatProtection.matches(url))showThreatWarning(t,url);else t.session.loadUri(url);}}}
    // every tab goes; one new empty tab stays, like a fresh start
    void rememberClosed(Tab t){if(t!=null&&!t.priv&&MediaRules.http(t.url)){closedTabs.addLast(t.url);while(closedTabs.size()>20)closedTabs.removeFirst();}}
    void reopenClosedTab(){if(closedTabs.isEmpty()){toast(L.t("Brak zamkniętych kart"));return;}if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}newTab(closedTabs.removeLast());}
    void closeAllTabs(){for(Tab t:new ArrayList<>(tabs)){rememberClosed(t);tabs.remove(t);endTab(t);if(web.getSession()==t.session)web.releaseSession();closeDownloadSession(t.session);}retirePrivateContext();current=null;newTab(null);saveTabs();toast(L.t("Zamknięto wszystkie karty"));}
    void close(Tab t){closeTab(t,true,false);}
    void closeTab(Tab t,boolean remember,boolean retainSession){if(!tabs.remove(t))return;if(remember)rememberClosed(t);endTab(t);if(current==t&&web.getSession()!=null)web.releaseSession();closeDownloadSession(t.session);if(t.priv)retirePrivateContext();if(current==t){clearFade();if(tabs.isEmpty()){current=null;newTab(null);}else select(!remember&&tabs.contains(t.openedFrom)?t.openedFrom:tabs.get(tabs.size()-1));}else update();saveTabs();}
    // Tab switcher: a grid of page snapshots, like Chrome. The current page is captured first, so it is fresh.
    Dialog tabSearchDialog;
    void showTabSearch(){
        if(current==null||isDestroyed()||isFinishing()||lockCover!=null||authenticating)return;
        if(tabSearchDialog!=null&&tabSearchDialog.isShowing())return;
        final boolean privateScope=current.priv;LinearLayout box=vertical();EditText input=new EditText(this);input.setSingleLine(true);input.setHint(L.t("Tytuł lub adres"));input.setTextColor(TEXT);input.setHintTextColor(MUTED);input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(256)});input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);box.addView(input);LinearLayout rows=vertical();box.addView(rows);
        Dialog dialog=sheet(L.t("Szukaj kart"),box,0);tabSearchDialog=dialog;if(privateScope&&dialog.getWindow()!=null)dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        Runnable fill=()->{rows.removeAllViews();int count=0;if(current==null||current.priv!=privateScope){dialog.dismiss();return;}for(Tab t:new ArrayList<>(tabs)){String url=t.note==null?t.url:"";if(!TabSearch.matches(privateScope,t.priv,t.title,url,input.getText().toString()))continue;count++;LinearLayout row=vertical();row.setPadding(dp(4),dp(10),dp(4),dp(10));TextView title=label((t==current?"✓ ":"")+(t.title==null||t.title.isEmpty()?L.t("Nowa karta"):t.title),15,TEXT);title.setSingleLine(true);title.setEllipsize(android.text.TextUtils.TruncateAt.END);row.addView(title);if(url!=null&&!url.isEmpty()){TextView detail=label(url,12,MUTED);detail.setSingleLine(true);detail.setEllipsize(android.text.TextUtils.TruncateAt.END);row.addView(detail);}ripple(row);row.setOnClickListener(v->{if(current!=null&&current.priv==privateScope&&tabs.contains(t)&&t.priv==privateScope){dialog.dismiss();select(t);}else dialog.dismiss();});rows.addView(row);}if(count==0)rows.addView(label(L.t("Nic nie pasuje."),14,MUTED));};
        input.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence s,int x,int y,int z){}public void onTextChanged(CharSequence s,int x,int y,int z){}public void afterTextChanged(android.text.Editable e){fill.run();}});dialog.setOnDismissListener(x->{if(tabSearchDialog==dialog)tabSearchDialog=null;});fill.run();input.requestFocus();if(dialog.getWindow()!=null)dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE|WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }
    void sortPinnedTabs(){ArrayList<Tab> old=new ArrayList<>(tabs);tabs.clear();for(Tab t:old)if(t.pinned)tabs.add(t);HashSet<String> seen=new HashSet<>();for(Tab t:old){if(t.pinned)continue;if(t.groupName.isEmpty()||t.priv){tabs.add(t);continue;}if(seen.add(t.groupName)){boolean folded=t.groupCollapsed;for(Tab member:old)if(!member.pinned&&!member.priv&&member.groupName.equals(t.groupName)){member.groupCollapsed=folded;tabs.add(member);}}}}
    boolean canGroup(Tab t){return canPin(t)&&!t.pinned;}
    String groupNameForDrop(){HashSet<String> names=new HashSet<>();for(Tab t:tabs)if(!t.groupName.isEmpty())names.add(t.groupName);return TabGroups.nextName(names,L.t("Grupa"));}
    boolean dropTab(Tab source,Tab target,String zone){
        if(!canGroup(source)||source==target||(!"end".equals(zone)&&!canGroup(target)))return false;
        String old=source.groupName,name=target==null?"":target.groupName;
        if("center".equals(zone)){
            String group=name.isEmpty()?groupNameForDrop():name;
            source.groupName=group;target.groupName=group;
            for(Tab t:tabs)if(t.groupName.equals(group)&&canGroup(t))t.groupCollapsed=false;
            tabs.remove(source);int at=0;for(int i=0;i<tabs.size();i++)if(tabs.get(i).groupName.equals(group)&&canGroup(tabs.get(i)))at=i+1;tabs.add(at,source);
        }else if("before".equals(zone)||"after".equals(zone)||"end".equals(zone)){
            boolean same=target!=null&&!old.isEmpty()&&old.equals(name);
            source.groupName=same?old:"";source.groupCollapsed=same&&target.groupCollapsed;
            tabs.remove(source);int at=tabs.size();
            if(target!=null){
                at=tabs.indexOf(target);if(!same&&!name.isEmpty()){
                    if("before".equals(zone)){for(int i=0;i<tabs.size();i++)if(canGroup(tabs.get(i))&&tabs.get(i).groupName.equals(name)){at=i;break;}}
                    else for(int i=at;i<tabs.size();i++)if(canGroup(tabs.get(i))&&tabs.get(i).groupName.equals(name))at=i;
                }if("after".equals(zone))at++;
            }tabs.add(at,source);
        }else return false;
        sortPinnedTabs();saveTabs();update();return true;
    }
    void refreshGroupGrid(Dialog dialog){sortPinnedTabs();saveTabs();update();dialog.dismiss();tabGrid();}
    void assignGroup(Tab t,String name,Dialog dialog){if(!canGroup(t))return;String clean=TabGroups.clean(name);if(!name.isEmpty()&&clean.isEmpty()){toast(L.t("Nie można zapisać grupy."));return;}boolean collapsed=!clean.isEmpty()&&t.groupName.equals(clean)&&t.groupCollapsed;for(Tab x:tabs)if(x!=t&&!x.priv&&!x.pinned&&x.groupName.equals(clean)&&!clean.isEmpty()){collapsed=x.groupCollapsed;break;}t.groupName=clean;t.groupCollapsed=collapsed;refreshGroupGrid(dialog);}
    void chooseGroup(Tab t,Dialog dialog){if(!canGroup(t))return;java.util.LinkedHashSet<String> unique=new java.util.LinkedHashSet<>();for(Tab x:tabs)if(!x.priv&&!x.pinned&&!x.groupName.isEmpty())unique.add(x.groupName);ArrayList<String> names=new ArrayList<>(unique);ArrayList<String> options=new ArrayList<>();options.add(L.t("Nowa grupa"));options.addAll(names);new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Dodaj do grupy")).setItems(options.toArray(new String[0]),(d,w)->{if(!canGroup(t))return;if(w>0){assignGroup(t,names.get(w-1),dialog);return;}EditText input=new EditText(this);input.setSingleLine(true);input.setHint(L.t("Nazwa grupy"));input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(40)});input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);AlertDialog editor=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Nowa grupa")).setView(input).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zapisz"),null).create();editor.setOnShowListener(v->editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(vv->{String name=TabGroups.clean(input.getText().toString());if(name.isEmpty()){input.setError(L.t("Nazwa grupy"));return;}editor.dismiss();assignGroup(t,name,dialog);}));editor.show();}).show();}
    boolean tabContext(Tab t,Dialog dialog){if(!canPin(t))return false;ArrayList<String> labels=new ArrayList<>();ArrayList<Runnable> actions=new ArrayList<>();if(t.groupName.isEmpty()){labels.add(L.t(t.pinned?"Odepnij kartę":"Przypnij kartę"));actions.add(()->{if(canPin(t)&&t.groupName.isEmpty()){t.pinned=!t.pinned;refreshGroupGrid(dialog);}});}if(canGroup(t)){labels.add(L.t("Dodaj do grupy"));actions.add(()->chooseGroup(t,dialog));if(!t.groupName.isEmpty()){labels.add(L.t("Usuń z grupy"));actions.add(()->assignGroup(t,"",dialog));}}new AppAlert.Builder(this,dialogTheme()).setItems(labels.toArray(new String[0]),(d,w)->actions.get(w).run()).show();return true;}
    boolean canPin(Tab t){return t!=null&&!t.priv&&tabs.contains(t)&&(t.note!=null||MediaRules.http(t.url));}
    Dialog tabGridDialog;
    final Map<Tab,ImageView> tabGridImages=new HashMap<>();
    void showTabs(){
        if(isDestroyed()||isFinishing()||lockCover!=null||authenticating||tabGridDialog!=null&&tabGridDialog.isShowing())return;
        Tab t=current;
        if(!canCapturePreview(t)){tabGrid();return;}
        final long selection=permissionSelection;
        boolean[] opened={false};Runnable open=()->{if(!opened[0]&&current==t&&permissionSelection==selection&&!isDestroyed()&&!isFinishing()&&lockCover==null&&!authenticating){opened[0]=true;if(tabGridDialog==null||!tabGridDialog.isShowing())tabGrid();}};
        captureThumb(t,open);main.postDelayed(open,350);
    }
    ArrayList<Tab> membersOf(String group){ArrayList<Tab> members=new ArrayList<>();for(Tab t:tabs)if(!t.priv&&!t.pinned&&group.equals(t.groupName))members.add(t);return members;}
    void loadGroupPreview(Tab t,ImageView image,boolean register){
        if(t.priv)return;
        if(t.thumb==null&&previewPage(t)!=null){t.thumb=previewStore.read(t.previewId,previewPage(t));if(t.thumb!=null){t.thumbUrl=t.url;t.previewAt=SystemClock.elapsedRealtime();}}
        if(register)tabGridImages.put(t,image);renderTabPreview(t,image);
        image.addOnLayoutChangeListener((v,l,tp,r,b,ol,ot,or,ob)->fitTabPreview(t,image));
    }
    View groupPreviewCell(Tab t,boolean register){
        FrameLayout cell=new FrameLayout(this);cell.setBackground(background(RAISED,9));cell.setClipToOutline(true);
        ImageView image=new ImageView(this);cell.addView(image,new FrameLayout.LayoutParams(-1,-1));loadGroupPreview(t,image,register);
        if(t.thumb==null){TextView name=label(t.title,11,MUTED);name.setGravity(Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);name.setMaxLines(2);name.setEllipsize(android.text.TextUtils.TruncateAt.END);name.setPadding(dp(4),0,dp(4),dp(6));cell.addView(name,new FrameLayout.LayoutParams(-1,-1));}
        cell.setContentDescription(t.title);return cell;
    }
    // A restrained, continuous outline. The content is inset so it cannot cover the top/sides of the stroke.
    int tabOutline(boolean selected,boolean priv){int accent=priv?0xff8e7cc3:ACCENT;float mix=selected?.58f:priv?.28f:.0f;return Color.rgb(Math.round(Color.red(LINE)*(1-mix)+Color.red(accent)*mix),Math.round(Color.green(LINE)*(1-mix)+Color.green(accent)*mix),Math.round(Color.blue(LINE)*(1-mix)+Color.blue(accent)*mix));}
    GradientDrawable tabCardBackground(boolean selected,boolean priv){GradientDrawable bg=background(PANEL,18);bg.setStroke(dp(1),tabOutline(selected,priv));return bg;}
    View groupCard(String group,ArrayList<Tab> members,Dialog overview){
        LinearLayout card=vertical();boolean selected=members.contains(current);card.setBackground(tabCardBackground(selected,false));card.setClipToOutline(true);card.setPadding(dp(9),dp(9),dp(9),dp(9));card.setElevation(dp(selected?5:2));
        int columns=TabGroups.previewColumns(members.size()),capacity=columns*columns;
        for(int r=0;r<columns;r++){LinearLayout row=horizontal();card.addView(row,new LinearLayout.LayoutParams(-1,0,1));
            for(int c=0;c<columns;c++){
                int i=r*columns+c;View tile;
                if(i==capacity-1&&members.size()>capacity){TextView extra=label("+"+(members.size()-capacity+1),18,TEXT);extra.setGravity(Gravity.CENTER);extra.setBackground(background(RAISED,9));tile=extra;}
                else if(i<members.size()){Tab member=members.get(i);tile=groupPreviewCell(member,true);
                    tile.setOnLongClickListener(v->{if(!canGroup(member))return false;v.setPressed(false);return v.startDragAndDrop(ClipData.newPlainText("Myhrome","tab"),new View.DragShadowBuilder(v),member,0);});
                }else{tile=new View(this);tile.setBackground(background(RAISED,9));tile.setAlpha(.45f);}
                LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-1,1);lp.setMargins(dp(2),dp(2),dp(2),dp(2));row.addView(tile,lp);
                tile.setOnClickListener(v->showGroupMembers(group,overview));UiMotion.press(tile,.97f);
            }
        }
        LinearLayout footer=horizontal();footer.setGravity(Gravity.CENTER_VERTICAL);footer.setPadding(dp(3),dp(8),dp(3),0);
        TextView name=label(group,14,TEXT);name.setSingleLine(true);name.setEllipsize(android.text.TextUtils.TruncateAt.END);name.setTypeface(null,Typeface.BOLD);footer.addView(name,new LinearLayout.LayoutParams(0,-2,1));
        footer.addView(label(String.valueOf(members.size()),13,MUTED));card.addView(footer,new LinearLayout.LayoutParams(-1,dp(35)));
        card.setContentDescription(group+" · "+members.size());card.setOnClickListener(v->showGroupMembers(group,overview));UiMotion.press(card,.98f);return card;
    }
    void renameGroup(String group,Dialog overview,Dialog membersDialog){
        if(membersDialog==null||!membersDialog.isShowing()||membersOf(group).isEmpty())return;
        EditText input=new EditText(this);input.setSingleLine(true);input.setText(group);input.setTextColor(TEXT);input.setHintTextColor(MUTED);input.setHint(L.t("Nazwa grupy"));input.setPadding(dp(12),dp(10),dp(12),dp(10));input.setBackground(background(RAISED,10));input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(40)});input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        AlertDialog editor=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Zmień nazwę grupy")).setView(input).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zapisz"),null).create();
        editor.setOnShowListener(v->{input.requestFocus();input.selectAll();editor.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE|WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(x->{
            String name=TabGroups.clean(input.getText().toString());
            if(name.isEmpty()){input.setError(L.t("Nazwa grupy"));return;}
            if(!name.equals(group)&&!membersOf(name).isEmpty()){input.setError(L.t("Grupa o tej nazwie już istnieje."));return;}
            if(name.equals(group)){editor.dismiss();return;}
            for(Tab member:membersOf(group))member.groupName=name;
            saveTabs();editor.dismiss();membersDialog.dismiss();refreshGroupGrid(overview);
            if(tabGridDialog!=null&&tabGridDialog.isShowing())showGroupMembers(name,tabGridDialog);
        });});editor.show();
    }
    void showGroupMembers(String group,Dialog overview){
        if(!overview.isShowing())return;ArrayList<Tab> members=membersOf(group);if(members.isEmpty())return;
        LinearLayout body=vertical();final Dialog[] groupDialog={null};Dialog dialog=sheet(group+" · "+members.size(),body,0,()->renameGroup(group,overview,groupDialog[0]));groupDialog[0]=dialog;
        int columns=getResources().getDisplayMetrics().widthPixels>dp(600)?3:2;
        TextView outside=label(L.t("Przeciągnij tutaj, aby wyjąć z grupy"),14,MUTED);outside.setGravity(Gravity.CENTER);outside.setPadding(dp(8),dp(14),dp(8),dp(14));outside.setBackground(background(RAISED,10));
        body.addView(outside,new LinearLayout.LayoutParams(-1,-2));outside.setOnDragListener((v,e)->{Object local=e.getLocalState();if(!(local instanceof Tab)||!membersOf(group).contains((Tab)local))return false;
            switch(e.getAction()){
                case DragEvent.ACTION_DRAG_STARTED:return true;
                case DragEvent.ACTION_DRAG_ENTERED:outside.setTextColor(ACCENT);return true;
                case DragEvent.ACTION_DRAG_EXITED:case DragEvent.ACTION_DRAG_ENDED:outside.setTextColor(MUTED);return true;
                case DragEvent.ACTION_DROP:if(dropTab((Tab)local,null,"end")){UiMotion.tick(outside);dialog.dismiss();refreshGroupGrid(overview);return true;}return false;
                default:return true;
            }});
        LinearLayout row=null;
        for(int i=0;i<members.size();i++){Tab t=members.get(i);if(i%columns==0){row=horizontal();body.addView(row,new LinearLayout.LayoutParams(-1,-2));}
            LinearLayout tile=vertical();tile.setBackground(background(RAISED,12));tile.setClipToOutline(true);
            View preview=groupPreviewCell(t,false);tile.addView(preview,new LinearLayout.LayoutParams(-1,dp(150)));
            LinearLayout footer=horizontal();footer.setGravity(Gravity.CENTER_VERTICAL);footer.setPadding(dp(7),dp(3),dp(3),dp(3));TextView name=label(t.title,12,TEXT);name.setSingleLine(true);name.setEllipsize(android.text.TextUtils.TruncateAt.END);footer.addView(name,new LinearLayout.LayoutParams(0,-2,1));tile.addView(footer);
            footer.addView(barIcon("close",L.t("Zamknij kartę ")+t.title,()->{dialog.dismiss();close(t);refreshGroupGrid(overview);if(tabGridDialog!=null&&tabGridDialog.isShowing()&&!membersOf(group).isEmpty())showGroupMembers(group,tabGridDialog);}),new LinearLayout.LayoutParams(dp(36),dp(36)));
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(dp(4),dp(6),dp(4),dp(2));row.addView(tile,lp);
            preview.setOnClickListener(v->{dialog.dismiss();overview.dismiss();select(t);});UiMotion.press(preview,.97f);
            preview.setOnLongClickListener(v->{if(!canGroup(t))return false;v.setPressed(false);return v.startDragAndDrop(ClipData.newPlainText("Myhrome","tab"),new View.DragShadowBuilder(v),t,0);});
        }
        if(row!=null)for(int i=members.size()%columns;i>0&&i<columns;i++)row.addView(new View(this),new LinearLayout.LayoutParams(0,1,1));
    }
    void tabGrid(){if(isDestroyed()||isFinishing()||lockCover!=null||authenticating)return;if(tabGridDialog!=null&&tabGridDialog.isShowing())tabGridDialog.dismiss();Dialog dialog=new Dialog(this,dark?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);tabGridDialog=dialog;tabGridImages.clear();dialog.setOnDismissListener(d->{if(tabGridDialog==dialog){tabGridDialog=null;tabGridImages.clear();}});FrameLayout themedPage=new FrameLayout(this);themedPage.setBackgroundColor(BG);if(!"classic".equals(appliedBrowserTheme))themedPage.addView(new ThemeAmbientView(this,BrowserThemes.palette(appliedBrowserTheme,dark),false),new FrameLayout.LayoutParams(-1,-1));LinearLayout page=vertical();themedPage.addView(page,new FrameLayout.LayoutParams(-1,-1));
        // a real toolbar like the browser's own: panel colour, full width, a shadow line under it
        LinearLayout head=horizontal();head.setGravity(Gravity.CENTER_VERTICAL);head.setBackgroundColor(PANEL);head.setPadding(dp(4),0,dp(6),0);head.setElevation(dp(3));
        head.addView(barIcon("close",L.t("Wróć do strony"),dialog::dismiss),new LinearLayout.LayoutParams(dp(48),dp(48)));
        TextView title=label(tabs.size()==1?L.t("1 karta"):tabs.size()+(tabs.size()<5?L.t(" karty"):L.t(" kart")),18,TEXT);title.setTypeface(null,Typeface.BOLD);title.setPadding(dp(8),0,0,0);head.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        TextView closeAll=label(L.t("Zamknij wszystkie"),14,ACCENT);closeAll.setGravity(Gravity.CENTER);closeAll.setPadding(dp(12),0,dp(12),0);closeAll.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,20)));closeAll.setContentDescription(L.t("Zamknij wszystkie karty"));
        closeAll.setOnClickListener(v->new AppAlert.Builder(this,dialogTheme()).setTitle(tabs.size()==1?L.t("Zamknąć kartę?"):L.t("Zamknąć wszystkie karty (")+tabs.size()+")?").setPositiveButton(L.t("Zamknij"),(d,w)->{dialog.dismiss();closeAllTabs();}).setNegativeButton(L.t("Anuluj"),null).show());
        head.addView(closeAll,new LinearLayout.LayoutParams(-2,dp(40)));
        head.addView(barIcon("private",L.t("Nowa karta prywatna"),()->{dialog.dismiss();newEditableTab(true);}),new LinearLayout.LayoutParams(dp(48),dp(48)));
        head.addView(barIcon("tab",L.t("Nowa karta"),()->{dialog.dismiss();newEditableTab(false);}),new LinearLayout.LayoutParams(dp(48),dp(48)));
        page.addView(head,new LinearLayout.LayoutParams(-1,dp(56)));
        // Android 15 draws this window edge to edge: the toolbar grows under the status bar, the grid ends above the navigation bar
        page.setOnApplyWindowInsetsListener((v,ins)->{int topInset=ins.getSystemWindowInsetTop(),bottomInset=ins.getSystemWindowInsetBottom();head.setPadding(dp(4),topInset,dp(6),0);head.getLayoutParams().height=dp(56)+topInset;head.requestLayout();page.setPadding(0,0,0,bottomInset);return ins;});View shade=new View(this);shade.setBackgroundColor(RAISED);page.addView(shade,new LinearLayout.LayoutParams(-1,1));
        // one row of cards scrolled sideways, like recent apps: swipe a card up to close it. Cards keep one size in any orientation.
        android.util.DisplayMetrics dm=getResources().getDisplayMetrics();int screenW=dm.widthPixels,screenH=dm.heightPixels;int cardH=Math.min(Math.round(Math.min(dp(230),screenW*.62f)*1.6f),screenH-dp(200)),cardW=Math.round(cardH/1.6f);
        HorizontalScrollView scroll=new HorizontalScrollView(this);scroll.setHorizontalScrollBarEnabled(false);scroll.setClipToPadding(false);scroll.setFillViewport(true);LinearLayout grid=horizontal();grid.setGravity(Gravity.CENTER_VERTICAL);grid.setPadding(Math.max(dp(12),(screenW-cardW)/2-dp(8)),0,Math.max(dp(12),(screenW-cardW)/2-dp(8)),0);grid.setClipChildren(false);grid.setClipToPadding(false);scroll.addView(grid,new FrameLayout.LayoutParams(-2,-1));page.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        TextView hint=label(L.t("Przytrzymaj i przeciągnij, aby grupować · Przesuń w górę, aby zamknąć"),13,MUTED);hint.setGravity(Gravity.CENTER);hint.setPadding(0,dp(6),0,dp(18));page.addView(hint,new LinearLayout.LayoutParams(-1,-2));int delay=0;View focus=null;
        HashSet<String> shownGroups=new HashSet<>();
        final Map<View,Tab> dropTargets=new LinkedHashMap<>();
        final View[] marked={null};final String[] dropZone={null};final Tab[] targetTab={null},dragSource={null};final int[] edge={0};
        final Runnable[] autoScroll={null};
        Runnable clearMark=()->{if(marked[0]!=null){marked[0].setForeground(null);marked[0]=null;}targetTab[0]=null;dropZone[0]=null;};
        autoScroll[0]=()->{if(dragSource[0]==null||edge[0]==0)return;scroll.scrollBy(edge[0]*dp(12),0);main.postDelayed(autoScroll[0],32);};
        Runnable stopDrag=()->{edge[0]=0;main.removeCallbacks(autoScroll[0]);clearMark.run();dragSource[0]=null;};
        dialog.setOnDismissListener(d->{stopDrag.run();if(tabGridDialog==dialog){tabGridDialog=null;tabGridImages.clear();}});
        scroll.setOnDragListener((v,event)->{
            switch(event.getAction()){
                case DragEvent.ACTION_DRAG_STARTED:
                    if(!(event.getLocalState() instanceof Tab)||!canGroup((Tab)event.getLocalState()))return false;
                    dragSource[0]=(Tab)event.getLocalState();return true;
                case DragEvent.ACTION_DRAG_LOCATION:{
                    clearMark.run();float x=event.getX()+scroll.getScrollX(),y=event.getY();
                    int direction=event.getX()<dp(42)?-1:event.getX()>scroll.getWidth()-dp(42)?1:0;
                    if(direction!=edge[0]){edge[0]=direction;main.removeCallbacks(autoScroll[0]);if(direction!=0)main.post(autoScroll[0]);}
                    for(Map.Entry<View,Tab> entry:dropTargets.entrySet()){
                        View item=entry.getKey();Tab t=entry.getValue();
                        if(x<item.getLeft()||x>item.getRight()||y<item.getTop()||y>item.getBottom())continue;
                        if(!(item instanceof LinearLayout)&&t==dragSource[0]||!canGroup(t))return true;
                        if(item instanceof LinearLayout&&t==dragSource[0]){for(Tab member:membersOf(t.groupName))if(member!=dragSource[0]){t=member;break;}}
                        float fraction=(x-item.getLeft())/Math.max(1f,item.getWidth());
                        String zone=TabGroups.zone(fraction);if(item instanceof LinearLayout&&dragSource[0]!=null&&Objects.equals(t.groupName,dragSource[0].groupName)){if("center".equals(zone))return true;zone="end";}
                        marked[0]=item;targetTab[0]=t;dropZone[0]=zone;
                        GradientDrawable border=background((ACCENT&0x00ffffff)|0x18000000,14);
                        if("center".equals(zone)||"end".equals(zone))border.setStroke(dp(1),ACCENT);
                        else {android.graphics.drawable.ColorDrawable line=new android.graphics.drawable.ColorDrawable(ACCENT);item.setForeground(new android.graphics.drawable.InsetDrawable(line,"after".equals(zone)?Math.max(0,item.getWidth()-dp(4)):0,0,"before".equals(zone)?Math.max(0,item.getWidth()-dp(4)):0,0));return true;}
                        item.setForeground(border);return true;
                    }
                    // Dropping into the spaces between cards means moving out of the group.
                    for(Map.Entry<View,Tab> entry:dropTargets.entrySet()){
                        View item=entry.getKey();Tab t=entry.getValue();
                        if(x<item.getLeft()&&item.getLeft()-x<dp(28)&&t!=dragSource[0]&&canGroup(t)){
                            marked[0]=item;targetTab[0]=t;dropZone[0]="before";GradientDrawable border=background((ACCENT&0x00ffffff)|0x18000000,14);border.setStroke(dp(1),ACCENT);item.setForeground(border);return true;
                        }
                    }
                    if(x>grid.getWidth()-grid.getPaddingRight()&&y>=0&&y<=scroll.getHeight())dropZone[0]="end";
                    return true;}
                case DragEvent.ACTION_DRAG_EXITED:edge[0]=0;main.removeCallbacks(autoScroll[0]);clearMark.run();return true;
                case DragEvent.ACTION_DROP:{
                    Tab source=dragSource[0],target=targetTab[0];String zone=dropZone[0];stopDrag.run();
                    if(zone!=null&&dropTab(source,"end".equals(zone)?null:target,zone)){UiMotion.tick(scroll);main.post(()->{if(dialog.isShowing())refreshGroupGrid(dialog);});return true;}return false;}
                case DragEvent.ACTION_DRAG_ENDED:stopDrag.run();return true;
                default:return true;
            }
        });
        for(Tab t:new ArrayList<>(tabs)){
            if(!t.groupName.isEmpty()&&!t.priv&&!t.pinned){
                String group=t.groupName;
                if(shownGroups.add(group)){
                    ArrayList<Tab> members=membersOf(group);View tile=groupCard(group,members,dialog);
                    LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(cardW,cardH);cp.setMargins(dp(8),0,dp(8),0);grid.addView(tile,cp);dropTargets.put(tile,t);if(members.contains(current))focus=tile;
                    if(!reduceEffects()){tile.setAlpha(0);tile.setScaleX(.97f);tile.setScaleY(.97f);tile.animate().alpha(1).scaleX(1).scaleY(1).setDuration(180).start();}
                }
                continue;
            }
            FrameLayout card=new FrameLayout(this);GradientDrawable bg=tabCardBackground(t==current,t.priv);card.setBackground(bg);card.setClipToOutline(true);card.setPadding(dp(1),dp(1),dp(1),dp(1));card.setElevation(dp(t==current?5:2));
            LinearLayout col=vertical();ImageView shot=new ImageView(this);shot.setBackgroundColor(t.priv?(dark?0xff2a2440:0xffece6fb):(dark?0xff222326:0xffffffff));
            if(!t.priv&&t.thumb==null&&previewPage(t)!=null){t.thumb=previewStore.read(t.previewId,previewPage(t));if(t.thumb!=null){t.thumbUrl=t.url;t.previewAt=SystemClock.elapsedRealtime();}}
            tabGridImages.put(t,shot);renderTabPreview(t,shot);
            shot.addOnLayoutChangeListener((v,l,tp,r,b,ol,ot,or,ob)->fitTabPreview(t,shot));
            col.addView(shot,new LinearLayout.LayoutParams(-1,0,1));LinearLayout bar=horizontal();bar.setPadding(dp(10),dp(6),dp(2),dp(6));String host=MediaRules.http(t.url)?Uri.parse(t.url).getHost():null;
            TextView name=label((t.pinned?"📌 ":"")+(t.priv?"◐ ":"")+(t.url.isEmpty()||"about:blank".equals(t.url)?L.t("Nowa karta"):t.title),13,TEXT);name.setSingleLine(true);name.setEllipsize(android.text.TextUtils.TruncateAt.END);bar.addView(name,new LinearLayout.LayoutParams(0,-2,1));
            TextView x=label("×",20,MUTED);x.setGravity(Gravity.CENTER);x.setContentDescription(L.t("Zamknij kartę ")+t.title);ripple(x);bar.addView(x,new LinearLayout.LayoutParams(dp(36),dp(32)));col.addView(bar);card.addView(col,new FrameLayout.LayoutParams(-1,-1));
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(cardW,cardH);lp.setMargins(dp(8),0,dp(8),0);grid.addView(card,lp);dropTargets.put(card,t);
            card.setOnClickListener(v->{UiMotion.tick(card);dialog.dismiss();select(t);});card.setOnLongClickListener(v->{if(!canGroup(t))return tabContext(t,dialog);card.setPressed(false);return card.startDragAndDrop(ClipData.newPlainText("Myhrome","tab"),new View.DragShadowBuilder(card),t,0);});
            name.setOnClickListener(v->{dialog.dismiss();select(t);});name.setOnLongClickListener(v->tabContext(t,dialog));ripple(card);card.setBackground(bg);card.setPadding(dp(1),dp(1),dp(1),dp(1));card.setContentDescription((t==current?L.t("Bieżąca karta: "):L.t("Karta: "))+t.title+(host!=null?", "+host:""));
            Runnable gone=()->{if(!reduceEffects())android.transition.TransitionManager.beginDelayedTransition(grid);grid.removeView(card);close(t);int n=tabs.size();title.setText(n==1?L.t("1 karta"):n+(n<5?L.t(" karty"):L.t(" kart")));if(!shownGroups.isEmpty()){dialog.dismiss();if(!tabs.isEmpty())tabGrid();}else if(grid.getChildCount()==0)dialog.dismiss();};
            x.setOnClickListener(v->card.animate().alpha(0).scaleX(.8f).scaleY(.8f).setDuration(reduceEffects()?60:170).withEndAction(gone).start());
            // swipe a card up to close its tab; sideways moves scroll the row
            int slop=android.view.ViewConfiguration.get(this).getScaledTouchSlop();float[] st=new float[2];boolean[] drag={false};android.view.VelocityTracker[] vt={null};
            card.setOnTouchListener((v,e)->{switch(e.getActionMasked()){
                case MotionEvent.ACTION_DOWN:st[0]=e.getRawX();st[1]=e.getRawY();drag[0]=false;if(vt[0]!=null)vt[0].recycle();vt[0]=android.view.VelocityTracker.obtain();vt[0].addMovement(e);return false;
                case MotionEvent.ACTION_MOVE:{if(dragSource[0]!=null)return true;if(vt[0]!=null)vt[0].addMovement(e);float dx=e.getRawX()-st[0],dy=e.getRawY()-st[1];
                    if(!drag[0]&&dy<-slop*.6f&&Math.abs(dy)>Math.abs(dx)*1.2f){drag[0]=true;card.setPressed(false);card.cancelLongPress();v.getParent().requestDisallowInterceptTouchEvent(true);}
                    if(drag[0]){float up=Math.min(0,dy);card.setTranslationY(up);card.setAlpha(Math.max(.15f,1+up/(cardH*1.1f)));return true;}return false;}
                case MotionEvent.ACTION_UP:case MotionEvent.ACTION_CANCEL:{boolean was=drag[0];drag[0]=false;float vy=0;if(vt[0]!=null){vt[0].addMovement(e);vt[0].computeCurrentVelocity(1000);vy=vt[0].getYVelocity();vt[0].recycle();vt[0]=null;}if(!was)return false;
                    if(e.getActionMasked()==MotionEvent.ACTION_UP&&(card.getTranslationY()<-cardH*.3f||vy<-dp(800)))card.animate().translationY(-cardH*1.5f).alpha(0).setDuration(reduceEffects()?60:180).withEndAction(gone).start();
                    else card.animate().translationY(0).alpha(1).setDuration(reduceEffects()?60:200).start();return true;}
                default:return false;}});
            if(!reduceEffects()){card.setAlpha(0);card.setScaleX(.92f);card.setScaleY(.92f);card.animate().alpha(1).scaleX(1).scaleY(1).setStartDelay(delay).setDuration(200).start();delay+=25;}if(t==current)focus=card;}
        dialog.setContentView(themedPage);Window win=dialog.getWindow();if(win!=null){win.setStatusBarColor(PANEL);win.setNavigationBarColor(BG);if(!dark)win.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);UiMotion.window(this,win,false);}
        dialog.show();final View f=focus;if(f!=null)scroll.post(()->scroll.scrollTo(Math.max(0,f.getLeft()-(screenW-cardW)/2),0));}
    void showShield(){String host=current!=null&&MediaRules.http(current.url)?Uri.parse(current.url).getHost():null;boolean allowed=host!=null&&allowedHosts.contains(host);AlertDialog.Builder dialog=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Ochrona witryny")).setMessage(!blockerReady?(blockerError.isEmpty()?L.t("Przygotowuję filtry…"):blockerError):L.t("Ochrona ")+(allowed?L.t("wyłączona dla tej strony"):L.t("aktywna"))+L.t("\nReklamy, trackery, cookies, powiadomienia i nakładki\nZablokowane żądania w tej sesji: ")+blockedTotal).setPositiveButton(L.t("Zamknij"),null);if(blockerReady&&host!=null)dialog.setNeutralButton(allowed?L.t("Włącz dla strony"):L.t("Wyłącz dla strony"),(d,which)->{if(shieldPort==null){toast(L.t("Ochrona ponownie nawiązuje połączenie"));return;}try{JSONObject message=new JSONObject();message.put("type","toggle");message.put("host",host);shieldPort.postMessage(message);}catch(JSONException ignored){}});if(host!=null&&blockerReady)dialog.setNegativeButton(manualHosts.contains(host)?L.t("Cookies: automatycznie"):L.t("Cookies: ręcznie"),(v,w)->{if(shieldPort!=null)try{shieldPort.postMessage(new JSONObject().put("type","consent").put("host",host));}catch(Exception ignored){}});dialog.show();}
    void showMedia(){Tab t=current;if(t==null||!MediaRules.http(t.url)){toast(L.t("Najpierw otwórz stronę"));return;}for(WebExtension.Port port:new ArrayList<>(t.ports))try{JSONObject request=new JSONObject();request.put("type","scan");port.postMessage(request);}catch(Exception ignored){}main.postDelayed(()->{if(!isDestroyed()&&current==t)mediaDialog(t);},350);}
    void mediaDialog(Tab t){ArrayList<String> urls=new ArrayList<>(t.media.keySet());if(urls.isEmpty()){new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Zapisz na później")).setMessage(L.t("Nie wykryto plików. Uruchom odtwarzanie i ponów wyszukiwanie. Materiał może korzystać z chronionego lub nieobsługiwanego odtwarzacza.")).setPositiveButton("OK",null).show();return;}String[] labels=new String[urls.size()];for(int i=0;i<labels.length;i++){String url=urls.get(i);labels[i]=("stream".equals(t.media.get(url))?L.t("Strumień · "):"audio".equals(t.media.get(url))?"Audio · ":L.t("Wideo · "))+MediaRules.filename(url);}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wykryte media")).setItems(labels,(d,i)->confirmDownload(t,urls.get(i),MediaRules.filename(urls.get(i)),t.media.get(urls.get(i)),null)).setNegativeButton(L.t("Zamknij"),null).show();}
    void confirmDownload(Tab t,String url,String name,String kind,WebResponse response){
        if(!MediaRules.http(url))return;
        final boolean[] accepted={false};String mime=response==null?null:DownloadFilename.header(response.headers,"Content-Type");
        boolean apk=DownloadOpenPolicy.isApk(name,mime),risky=ThreatRules.risky(name,mime);
        final String referer=response!=null&&MediaRules.http(t.documentUrl)?t.documentUrl:t.url;LinearLayout body=vertical();
        TextView file=label(name,16,TEXT);file.setTextIsSelectable(true);body.addView(file);
        String outputName="stream".equals(kind)?name.replaceAll("\\.[A-Za-z0-9]{2,6}$","")+".mp4":name;
        String outputMime="stream".equals(kind)?"video/mp4":mime!=null?mime:kind==null?null:kind+"/unknown";
        TextView destination=label(L.t("Zapis do:")+" "+DownloadRuleStore.display(DownloadRuleStore.path(DownloadRuleStore.load(this),outputName,outputMime)),13,MUTED);destination.setPadding(0,dp(8),0,0);body.addView(destination);
        if(risky){TextView warning=label(apk?L.t("Instaluj tylko aplikacje z zaufanych źródeł."):L.t("Pobieraj takie pliki tylko z zaufanych źródeł."),14,TEXT);warning.setPadding(0,dp(12),0,0);body.addView(warning);}
        if("stream".equals(kind)){TextView format=label(L.t("Format zapisu: MP4"),13,MUTED);format.setPadding(0,dp(8),0,0);body.addView(format);}
        boolean audioOption=!risky&&("video".equals(kind)||"stream".equals(kind));
        Dialog dialog=AppDialogs.show(this,dark,apk?L.t("Pobrać aplikację?"):L.t("Pobrać plik?"),body,
            L.t("Pobierz"),()->{accepted[0]=true;acceptFile(t,url,referer,name,kind,"original",response);},
            L.t("Anuluj"),null,audioOption?L.t("Tylko audio"):null,()->{accepted[0]=true;acceptFile(t,url,referer,name,kind,"audio",response);});
        dialog.setOnDismissListener(d->{if(!accepted[0]&&response!=null){try{if(response.body!=null)response.body.close();}catch(Exception ignored){}if(!isDestroyed()&&!isFinishing())finishFileTab(t,false);}});
    }
    boolean temporaryFileTab(Tab t){return DownloadTabPolicy.temporary(t.documentUrl,t.note!=null,t.pinned);}
    void finishFileTab(Tab t,boolean retain){
        if(!tabs.contains(t))return;t.downloadPrompt=false;
        if(temporaryFileTab(t)){closeTab(t,false,retain);return;}
        if(MediaRules.http(t.documentUrl)){t.url=t.documentUrl;t.title=t.documentTitle;}
        t.loading=false;t.pendingUrl=null;t.veilReady=true;t.previewPainted=true;
        if(t==current){clearFade();progress.setVisibility(View.GONE);update();}saveTabs();
    }
    void acceptFile(Tab t,String url,String referer,String name,String kind,String mode,WebResponse response){
        if(response==null){download(url,referer,name,kind,mode,null);return;}
        final boolean temporary=tabs.contains(t)&&temporaryFileTab(t);
        final Runnable release=downloadSessions.retain(t.session);
        final boolean priv=t.priv;if(priv)retainedPrivateDownloads++;
        Runnable finished=()->new android.os.Handler(android.os.Looper.getMainLooper()).post(()->{try{release.run();}finally{if(priv){retainedPrivateDownloads--;retirePrivateContext();}}});
        // All response bodies, not just temporary file tabs, hold a session lease.
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},82);
        boolean queued=DownloadService.enqueueOwned(this,url,referer,name,kind,mode,response,null,finished,!t.priv,false);
        finishFileTab(t,temporary);
        if(queued)toast(L.t("Dodano do pobierania"));
    }
    void download(String url,String referer,String name,String kind,String mode,WebResponse response){download(url,referer,name,kind,mode,response,null);}
    void download(String url,String referer,String name,String kind,String mode,WebResponse response,String variant){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},82);boolean normal=current==null||!current.priv;if(DownloadService.enqueueOwned(this,url,referer,name,kind,mode,response,variant,null,normal,normal&&response==null))toast(L.t("Dodano do pobierania"));}
    void saveClip(Tab t,String ref,JSONObject data){
        double start=data.optDouble("startMs",Double.NaN),end=data.optDouble("endMs",Double.NaN);
        if(!MediaRules.http(ref)||!Double.isFinite(start)||!Double.isFinite(end)||start!=Math.rint(start)||end!=Math.rint(end)||!DownloadService.validClip((long)start,(long)end)){toast(L.t("Nieprawidłowy fragment A–B."));return;}
        long a=(long)start,b=(long)end;String page=t.url,name=t.title!=null&&!t.title.trim().isEmpty()?t.title.trim():L.t("wideo");
        java.util.function.BiConsumer<String,String> queue=(url,kind)->{if(current!=t||!Objects.equals(page,t.url)||!tabs.contains(t))return;if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},82);if(DownloadService.enqueueOwned(this,url,ref,name,kind,"original",null,null,null,!t.priv,!t.priv,a,b))toast(L.t("Dodano do pobierania"));};
        String url=data.optString("url");boolean manifest=MediaRules.http(url)&&"stream".equals(MediaRules.kind(url,""));
        if(MediaRules.http(url)&&!manifest){queue.accept(url,"video");return;}
        JSONArray arr=data.optJSONArray("urls");LinkedHashSet<String> urls=new LinkedHashSet<>();if(manifest)urls.add(url);if(arr!=null)for(int i=0;i<arr.length()&&urls.size()<16;i++){String u=arr.optString(i);if(MediaRules.http(u))urls.add(u);}
        if(urls.isEmpty()){toast(L.t("Nie udało się przygotować fragmentu A–B."));return;}
        if(t.priv){ArrayList<String> choices=new ArrayList<>(urls);String[] labels=new String[choices.size()];for(int i=0;i<labels.length;i++)labels[i]=MediaRules.filename(choices.get(i));AppDialogs.choose(this,dark,L.t("Wybierz materiał"),labels,-1,i->queue.accept(choices.get(i),"stream"));return;}
        if(streamPicker!=null)streamPicker.dismiss();int generation=++streamPickerGeneration;
        Dialog loading=AppDialogs.message(this,dark,L.t("Pobierz wideo"),L.t("Sprawdzam dostępne jakości…"),null,null,L.t("Anuluj"),null);streamPicker=loading;
        final String preferred=manifest?url:null;
        new Thread(()->{List<HlsCatalog.Manifest> roots;try{roots=StreamInspector.inspectAll(getApplicationContext(),new ArrayList<>(urls),ref,preferred);}catch(Exception e){roots=new ArrayList<>();for(String u:urls)roots.add(HlsCatalog.parse(u,null));roots=HlsCatalog.forPlayer(roots,preferred);}final List<HlsCatalog.Manifest> results=roots;
            main.post(()->{if(isDestroyed()||generation!=streamPickerGeneration||!loading.isShowing())return;loading.dismiss();if(current!=t||!Objects.equals(page,t.url)||results.isEmpty())return;
                String[] labels=new String[results.size()];for(int i=0;i<labels.length;i++){HlsCatalog.Manifest m=results.get(i);HlsCatalog.Variant v=HlsCatalog.select(m,null,false);labels[i]=(i+1)+". "+Uri.parse(m.url).getHost()+" / "+MediaRules.filename(m.url)+(v!=null?" · "+quality(v):"");}
                if(results.size()==1)queue.accept(results.get(0).url,"stream");else streamPicker=AppDialogs.choose(this,dark,L.t("Wybierz materiał"),labels,-1,i->queue.accept(results.get(i).url,"stream"));
            });},"Myhrome clip inspection").start();
    }
    Dialog streamPicker;int streamPickerGeneration;
    void showStreamChoices(Tab t,String ref,JSONObject data){if(!MediaRules.http(ref)||t!=current){toast(L.t("Nie można sprawdzić strumieni w tej karcie."));return;}JSONArray input=data.optJSONArray("urls");if(input==null)return;
        LinkedHashSet<String> set=new LinkedHashSet<>();for(int i=0;i<input.length()&&set.size()<16;i++){String u=input.optString(i);if(MediaRules.http(u))set.add(u);}if(set.isEmpty())return;
        String requested=data.optString("preferred","");final String preferred=MediaRules.http(requested)&&set.contains(requested)?requested:null;
        if(t.priv){ArrayList<String> urls=new ArrayList<>(set);String[] labels=new String[urls.size()];for(int i=0;i<labels.length;i++)labels[i]=MediaRules.filename(urls.get(i))+" · "+Uri.parse(urls.get(i)).getHost();String page=t.url;new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz strumień:")).setItems(labels,(x,w)->{if(current==t&&Objects.equals(page,t.url))download(urls.get(w),ref,MediaRules.filename(urls.get(w)),"stream",data.optBoolean("only")||data.optBoolean("audio")?"audio":"original",null);}).setNegativeButton(L.t("Anuluj"),null).show();return;}
        if(streamPicker!=null)streamPicker.dismiss();int generation=++streamPickerGeneration;String page=t.url;boolean only=data.optBoolean("only"),audio=data.optBoolean("audio");
        Dialog loading=AppDialogs.message(this,dark,L.t("Pobierz wideo"),L.t("Sprawdzam dostępne jakości…"),null,null,L.t("Anuluj"),null);streamPicker=loading;
        new Thread(()->{List<HlsCatalog.Manifest> roots;try{roots=StreamInspector.inspectAll(getApplicationContext(),new ArrayList<>(set),ref,preferred);}catch(Exception e){roots=new ArrayList<>();for(String url:set)roots.add(HlsCatalog.parse(url,null));roots=HlsCatalog.forPlayer(roots,preferred);}final List<HlsCatalog.Manifest> results=roots;
            main.post(()->{if(isDestroyed()||generation!=streamPickerGeneration||!loading.isShowing())return;loading.dismiss();if(current!=t||!Objects.equals(page,t.url))return;showStreamRoots(t,ref,results,only,audio,generation,page);});
        },"Myhrome stream inspection").start();
    }
    void showStreamRoots(Tab t,String ref,List<HlsCatalog.Manifest> roots,boolean only,boolean audio,int generation,String page){
        if(roots.isEmpty())return;String[] labels=new String[roots.size()];for(int i=0;i<labels.length;i++){HlsCatalog.Manifest m=roots.get(i);if(m.master&&!m.variants.isEmpty()){HlsCatalog.Variant v=HlsCatalog.select(m,null,only||audio);labels[i]=L.t("Wideo")+" "+(i+1)+(v!=null&&v.height>0?" · "+quality(v):"")+" · "+m.variants.size()+" "+L.t("wariantów");}else labels[i]=(m.live?L.t("Transmisja na żywo"):L.t("Strumień")+" "+(i+1))+" · "+MediaRules.filename(m.url)+" · "+Uri.parse(m.url).getHost();}
        if(roots.size()==1){showStreamQuality(t,ref,roots.get(0),only,audio,generation,page,1);return;}
        streamPicker=AppDialogs.choose(this,dark,L.t("Wybierz materiał"),labels,-1,w->showStreamQuality(t,ref,roots.get(w),only,audio,generation,page,w+1));
    }
    String quality(HlsCatalog.Variant v){String label=v.height>0?(v.width>0?v.width+"×"+v.height:v.height+"p"):L.t("Rozdzielczość nieznana");if(v.fps>0)label+=" · "+String.format(Locale.ROOT,v.fps==Math.rint(v.fps)?"%.0f FPS":"%.2f FPS",v.fps);if(v.bandwidth>0)label+=" · "+String.format(Locale.ROOT,"%.1f Mb/s",v.bandwidth/1000000.0);return label;}
    void showStreamQuality(Tab t,String ref,HlsCatalog.Manifest m,boolean only,boolean audio,int generation,String page,int number){
        if(isDestroyed()||current!=t||generation!=streamPickerGeneration||!Objects.equals(page,t.url))return;
        if(m.live){new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Transmisja na żywo")).setMessage(L.t("Transmisję na żywo można nagrać.")).setPositiveButton("OK",null).show();return;}
        ArrayList<HlsCatalog.Variant> variants=new ArrayList<>();for(HlsCatalog.Variant v:m.variants)if(!v.audioOnly())variants.add(v);
        ArrayList<String> labels=new ArrayList<>();labels.add(only||audio?L.t("Pobierz dźwięk"):variants.isEmpty()?L.t("Pobierz wideo"):L.t("Najlepsza dostępna jakość"));if(!only&&!audio){for(HlsCatalog.Variant v:variants)labels.add(quality(v));labels.add(L.t("Tylko audio"));}
        Dialog d=AppDialogs.choose(this,dark,L.t("Pobierz wideo"),labels.toArray(new String[0]),-1,w->{if(current!=t||!Objects.equals(page,t.url)||generation!=streamPickerGeneration)return;
            boolean sound=only||audio||w==labels.size()-1&&w>0;String variant=!sound&&w>0?variants.get(w-1).url:null;String name=t.title!=null&&!t.title.trim().isEmpty()?t.title.trim():L.t("wideo");if(number>1)name+=" - "+number;download(m.url,ref,name,"stream",sound?"audio":"original",null,variant);
        });streamPicker=d;
    }
    Dialog downloadsDialog;
    static final class DownloadRow {TextView name,detail;ProgressBar bar;TextView cancel;}
    void showDownloads(){
        if(downloadsDialog!=null&&downloadsDialog.isShowing())return;
        LinearLayout list=vertical(),active=vertical(),failed=vertical(),completed=vertical();list.addView(active);list.addView(failed);list.addView(completed);
        Dialog dialog=sheet(L.t("Pobrane"),list,0,null,"settings",L.t("Katalogi pobierania"),this::showDownloadRules);downloadsDialog=dialog;
        Map<Integer,DownloadRow> rows=new LinkedHashMap<>();
        String[] last={null};List<Integer> failedIds=new ArrayList<>();Runnable refresh=new Runnable(){public void run(){
            if(!dialog.isShowing()||isDestroyed())return;
            List<DownloadService.DownloadState> states=DownloadService.activeDownloads();List<Integer> ids=new ArrayList<>();for(DownloadService.DownloadState st:states)ids.add(st.id);
            if(!ids.equals(new ArrayList<>(rows.keySet()))){
                active.removeAllViews();rows.clear();
                if(!states.isEmpty()){TextView heading=label(L.t("Aktywne"),13,MUTED);heading.setPadding(dp(4),dp(6),0,dp(8));active.addView(heading);}
                for(DownloadService.DownloadState st:states){DownloadRow r=new DownloadRow();LinearLayout line=horizontal(),info=vertical();info.setPadding(dp(4),dp(10),dp(10),dp(10));
                    r.name=label(st.name,15,TEXT);r.name.setMaxLines(2);r.name.setEllipsize(android.text.TextUtils.TruncateAt.END);info.addView(r.name);
                    r.detail=label("",12,MUTED);r.detail.setPadding(0,dp(4),0,dp(6));info.addView(r.detail);
                    r.bar=new ProgressBar(MainActivity.this,null,android.R.attr.progressBarStyleHorizontal);r.bar.setMax(100);r.bar.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));r.bar.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(ACCENT));info.addView(r.bar,new LinearLayout.LayoutParams(-1,dp(5)));
                    line.addView(info,new LinearLayout.LayoutParams(0,-2,1));r.cancel=action("×",L.t("Anuluj"),()->DownloadService.cancelDownload(st.id));line.addView(r.cancel);active.addView(line);rows.put(st.id,r);
                }
            }
            for(DownloadService.DownloadState st:states){DownloadRow r=rows.get(st.id);if(r==null)continue;r.name.setText(st.name);String detail=st.cancelled?L.t("Anulowanie…"):st.status;
                if(!st.cancelled&&st.percent>=0&&!detail.endsWith("%"))detail+=" · "+st.percent+"%";
                if(!st.cancelled&&st.total>0&&st.status.endsWith(" MB"))detail=String.format(Locale.getDefault(),"%.1f / %.1f MB",st.received/1048576.0,st.total/1048576.0)+(st.percent>=0?" · "+st.percent+"%":"");
                if(!st.cancelled&&st.speed>=0)detail+=" · "+TransferRate.label(st.speed);
                if(!st.cancelled&&st.eta>=0)detail+=" · "+DownloadService.etaLabel(st.eta,st.etaStage);
                r.detail.setText(detail);boolean unknown=st.percent<0||st.cancelled;if(r.bar.isIndeterminate()!=unknown)r.bar.setIndeterminate(unknown);if(!unknown)r.bar.setProgress(st.percent);r.cancel.setEnabled(!st.cancelled);r.cancel.setAlpha(st.cancelled?.4f:1f);
            }
            List<DownloadService.FailedDownload> failures=DownloadService.failedDownloads();List<Integer> fids=new ArrayList<>();for(DownloadService.FailedDownload f:failures)fids.add(f.id);
            if(!fids.equals(failedIds)){failedIds.clear();failedIds.addAll(fids);failed.removeAllViews();
                if(!failures.isEmpty()){TextView heading=label(L.t("Nieudane"),13,MUTED);heading.setPadding(dp(4),dp(12),0,dp(4));failed.addView(heading);}
                for(DownloadService.FailedDownload f:failures){LinearLayout item=vertical();item.setPadding(dp(4),dp(10),dp(4),dp(8));TextView name=label(f.name,15,TEXT);name.setMaxLines(2);name.setEllipsize(android.text.TextUtils.TruncateAt.END);item.addView(name);
                    item.addView(label(f.error==null?L.t("Nie udało się pobrać pliku"):f.error,12,MUTED));LinearLayout actions=horizontal();
                    if(f.retryable()){TextView retry=action(L.t("Ponów"),L.t("Ponów"),()->DownloadService.retry(MainActivity.this,f.id));retry.setTextColor(ACCENT);actions.addView(retry);}
                    TextView forget=action(L.t("Usuń z listy"),L.t("Usuń z listy"),()->DownloadService.forgetFailed(f.id));actions.addView(forget);item.addView(actions);failed.addView(item);}
            }
            String stored=Vault.read(prefs,"downloads","[]"),key=stored+"|"+states.isEmpty()+"|"+failures.isEmpty();if(!key.equals(last[0])){last[0]=key;completed.removeAllViews();JSONArray entries;try{entries=new JSONArray(stored);}catch(Exception e){entries=new JSONArray();}
                if(entries.length()==0&&states.isEmpty()&&failures.isEmpty()){TextView empty=label(L.t("Brak pobrań"),15,MUTED);empty.setPadding(dp(4),dp(16),dp(4),dp(16));completed.addView(empty);}
                if(entries.length()>0){TextView heading=label(L.t("Ukończone"),13,MUTED);heading.setPadding(dp(4),dp(12),0,dp(4));completed.addView(heading);}
                for(int i=0;i<entries.length()&&i<200;i++){JSONObject item=entries.optJSONObject(i);if(item==null)continue;LinearLayout row=horizontal();TextView name=label(item.optString("name"),15,TEXT);name.setPadding(dp(4),dp(14),dp(8),dp(14));name.setOnClickListener(v->openDownloadedFile(item));row.addView(name,new LinearLayout.LayoutParams(0,-2,1));row.addView(action("×",L.t("Usuń ")+item.optString("name"),()->{dialog.dismiss();removeDownload(item);}));completed.addView(row);}
                if(entries.length()>0){TextView clear=action(L.t("Wyczyść listę"),L.t("Wyczyść listę pobranych"),()->{Vault.write(prefs,"downloads","[]");toast(L.t("Lista wyczyszczona. Pliki pozostały na urządzeniu."));});clear.setTextSize(15);clear.setTextColor(ACCENT);completed.addView(clear);}
            }
            main.postDelayed(this,500);
        }};
        dialog.setOnDismissListener(x->{main.removeCallbacks(refresh);if(downloadsDialog==dialog)downloadsDialog=null;});refresh.run();
    }
    void openDownloadedFile(JSONObject item){
        String raw=item.optString("uri");
        if(!DownloadOpenPolicy.validUri(raw)){toast(L.t("Otwórz folder Pobrane w menedżerze plików"));return;}
        try{startActivity(new Intent(this,DownloadOpenActivity.class).setAction(DownloadOpenActivity.OPEN).setData(Uri.parse(raw)));}
        catch(Exception e){toast(L.t("Nie można otworzyć pliku."));}
    }
    void removeDownload(JSONObject item){String uri=item.optString("uri");new AppAlert.Builder(this,dialogTheme()).setTitle(item.optString("name")).setItems(new String[]{L.t("Usuń plik z telefonu"),L.t("Usuń tylko z listy")},(d,w)->{if(w==1){forgetDownload(uri);showDownloads();return;}deleteFile(Uri.parse(uri));}).setNegativeButton(L.t("Anuluj"),null).show();}
    void deleteFile(Uri uri){try{getContentResolver().delete(uri,null,null);forgetDownload(uri.toString());toast(L.t("Usunięto plik"));showDownloads();}catch(SecurityException e){
            // a file from before a reinstall is no longer ours: Android asks the user to confirm
            if(Build.VERSION.SDK_INT>=30)try{pendingDelete=uri;startIntentSenderForResult(android.provider.MediaStore.createDeleteRequest(getContentResolver(),java.util.Collections.singletonList(uri)).getIntentSender(),95,null,0,0,0);return;}catch(Exception ignored){}
            toast(L.t("Nie udało się usunąć pliku"));}catch(Exception e){forgetDownload(uri.toString());toast(L.t("Plik już nie istnieje, usunięto z listy"));showDownloads();}}
    void forgetDownload(String uri){try{JSONArray old=new JSONArray(Vault.read(prefs,"downloads","[]")),next=new JSONArray();for(int i=0;i<old.length();i++){JSONObject o=old.optJSONObject(i);if(o!=null&&!uri.equals(o.optString("uri")))next.put(o);}Vault.write(prefs,"downloads",next.toString());}catch(Exception ignored){}}
    void remember(Tab t,String key){if(!MediaRules.http(t.url)||(t.priv&&key.equals("history")))return;try{JSONArray old=key.equals("history")?history:bookmarks,next=new JSONArray();JSONObject item=new JSONObject();item.put("url",t.url);item.put("title",t.title);if(key.equals("history"))item.put("time",System.currentTimeMillis());next.put(item);for(int i=0;i<old.length()&&(!key.equals("history")||next.length()<200);i++){JSONObject value=old.optJSONObject(i);if(value!=null&&!t.url.equals(value.optString("url")))next.put(value);}if(key.equals("history"))history=next;else{AutoSync.mark(prefs,t.url,false);bookmarks=next;}Vault.write(prefs,key,next.toString());}catch(Exception ignored){}}
    void showList(JSONArray list,String title){String[] names=new String[list.length()];for(int i=0;i<names.length;i++)names[i]=list.optJSONObject(i).optString("title");new AppAlert.Builder(this,dialogTheme()).setTitle(title).setItems(names,(d,i)->go(list.optJSONObject(i).optString("url"))).setNegativeButton(L.t("Zamknij"),null).show();}
    // Menu like Chrome's: page navigation as an icon row on top, then the rest.
    // The menu: navigation icons on top, then what you do with tabs, with this page, with your own things, settings.
    void showMenu(){if(CaptureService.active){new AppAlert.Builder(this,dialogTheme()).setItems(new String[]{L.t("Zakończ nagrywanie")},(d,i)->stopCapture()).show();return;}
        LinearLayout box=vertical();box.setPadding(0,dp(6),0,dp(8));ScrollView scroll=new ScrollView(this);scroll.setVerticalScrollBarEnabled(true);scroll.setScrollbarFadingEnabled(true);scroll.setFillViewport(false);scroll.setBackground(background(PANEL,20));scroll.setClipToOutline(true);scroll.addView(box,new ScrollView.LayoutParams(-1,-2));
        PopupWindow pop=new PopupWindow(scroll,dp(284),-2,true);pop.setElevation(dp(16));pop.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));pop.setAnimationStyle(UiMotion.enabled(this)?R.style.MyhromePopupMotion:R.style.MyhromeNoMotion);pop.setClippingEnabled(true);pop.setIsClippedToScreen(true);pop.setIsLaidOutInScreen(true);pop.setInputMethodMode(PopupWindow.INPUT_METHOD_NOT_NEEDED);
        Tab t=current;boolean page=t!=null&&MediaRules.http(t.url);
        LinearLayout icons=horizontal();icons.setPadding(dp(6),0,dp(6),dp(2));
        icons.addView(menuIcon(pop,"back",L.t("Wstecz"),t!=null&&t.canBack,()->current.session.goBack()),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"forward",L.t("Dalej"),t!=null&&t.canForward,()->current.session.goForward()),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"find",L.t("Znajdź na stronie"),page,this::find),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"share",L.t("Udostępnij"),page,()->share(current.title,current.url)),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"reload",L.t("Odśwież"),page||t!=null&&t.note!=null,()->reloadTab(current)),new LinearLayout.LayoutParams(0,dp(52),1));
        box.addView(icons);
        menuDivider(box);
        menuRow(box,pop,"tab",L.t("Nowa karta"),null,false,()->newEditableTab(false));
        menuRow(box,pop,"note",L.t("Nowa notatka"),null,false,()->newNote(""));
        menuRow(box,pop,"private",L.t("Nowa karta prywatna"),null,false,()->newEditableTab(true));
        if(page)menuRow(box,pop,"reader",L.t("Narzędzia strony"),"›",false,()->showPageTools(t));
        menuDivider(box);
        menuRow(box,pop,"star",L.t("Zakładki"),null,false,()->showLibrary("bookmarks"));
        menuRow(box,pop,"history",L.t("Historia"),null,false,()->showLibrary("history"));
        if(!closedTabs.isEmpty())menuRow(box,pop,"tab",L.t("Przywróć zamkniętą kartę"),null,false,this::reopenClosedTab);
        menuRow(box,pop,"download",L.t("Pobrane"),null,false,this::showDownloads);
        menuDivider(box);
        menuRow(box,pop,"settings",L.t("Ustawienia"),null,false,this::showSettings);
        // Screen coordinates throughout: intersect the visible window with the root's
        // inset-adjusted content area. A popup anchored via showAsDropDown can be
        // flipped above the anchor by Android and clip its first or last rows.
        Rect visible=new Rect();root.getWindowVisibleDisplayFrame(visible);
        int[] rootAt=new int[2],anchorAt=new int[2];root.getLocationOnScreen(rootAt);menuButton.getLocationOnScreen(anchorAt);
        Rect safe=new Rect(rootAt[0]+root.getPaddingLeft(),rootAt[1]+root.getPaddingTop(),
            rootAt[0]+root.getWidth()-root.getPaddingRight(),rootAt[1]+root.getHeight()-root.getPaddingBottom());
        if(!safe.intersect(visible)||safe.width()<=0||safe.height()<=0)return;
        int width=MenuBounds.width(safe.left,safe.right,dp(284),dp(8));
        if(width<=0)return;
        box.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        int[] bounds=MenuBounds.place(safe.left,safe.top,safe.right,safe.bottom,anchorAt[0]+menuButton.getWidth(),anchorAt[1],width,box.getMeasuredHeight(),dp(8));
        if(bounds==null)return;
        pop.setWidth(bounds[2]);pop.setHeight(bounds[3]);
        View.OnLayoutChangeListener changed=(view,l,tt,rr,bb,ol,ot,orr,ob)->{if(l!=ol||tt!=ot||rr!=orr||bb!=ob)pop.dismiss();};
        root.addOnLayoutChangeListener(changed);pop.setOnDismissListener(()->root.removeOnLayoutChangeListener(changed));
        try{pop.showAtLocation(root,Gravity.TOP|Gravity.LEFT,bounds[0],bounds[1]);}catch(RuntimeException e){root.removeOnLayoutChangeListener(changed);}
    }
    void showPageTools(Tab t){
        if(t!=current||!MediaRules.http(t.url))return;
        final String url=t.url;LinearLayout list=vertical();Dialog dialog=sheet(L.t("Narzędzia strony"),list,0);
        Runnable valid=()->dialog.dismiss();
        java.util.function.Consumer<Runnable> run=action->{if(current!=t||!tabs.contains(t)||!url.equals(t.url)){dialog.dismiss();return;}valid.run();action.run();};
        LinearLayout reading=section(list,L.t("Strona"));
        valueRow(reading,L.t("Tryb czytania"),null,null,()->run.accept(()->{for(WebExtension.Port p:new ArrayList<>(t.ports))try{p.postMessage(new JSONObject().put("type","reader"));}catch(Exception ignored){}}));
        valueRow(reading,L.t("Przetłumacz stronę"),null,null,()->run.accept(()->translatePage(t)));
        switchRow(reading,L.t("Wersja na komputer"),null,t.desktop,on->run.accept(()->desktopMode(t,on)));
        LinearLayout files=section(list,L.t("Pobieranie"));
        valueRow(files,L.t("Pobierz wideo i audio"),null,null,()->run.accept(this::showMedia));
        valueRow(files,L.t("Drukuj lub zapisz PDF"),null,null,()->run.accept(()->printPage(t)));
        if(!t.priv)valueRow(files,L.t("Zapisz stronę offline (PDF)"),null,null,()->run.accept(()->saveOfflinePdf(t)));
        if(!t.priv&&url.startsWith("https:")){LinearLayout forms=section(list,L.t("Formularze"));valueRow(forms,L.t("Uzupełnij formularz"),null,null,()->run.accept(this::fillCurrentForm));}
    }
    void strictFormAuth(String reason,Runnable run){
        if(!secureDevice()||authenticating){toast(L.t("Nie potwierdzono tożsamości."));return;}authenticating=true;
        try{android.hardware.biometrics.BiometricPrompt.Builder b=new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Myhrome").setSubtitle(reason);
            if(Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK|android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(new CancellationSignal(),getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){authenticating=false;if(!isDestroyed()&&!isFinishing())run.run();}
                @Override public void onAuthenticationError(int code,CharSequence msg){authenticating=false;}
            });
        }catch(Exception e){authenticating=false;toast(L.t("Nie potwierdzono tożsamości."));}
    }
    void editFormProfile(){
        final JSONObject data;try{data=FormProfile.read(prefs);}catch(Exception e){toast(L.t("Nie udało się odczytać danych formularzy."));return;}
        String[] names={"Imię","Nazwisko","E-mail","Telefon","Firma","Ulica i numer","Lokal","Miasto","Region","Kod pocztowy","Kraj"};
        LinearLayout form=vertical();Dialog dialog=sheet(L.t("Dane formularzy"),form,0);if(dialog.getWindow()!=null)dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        EditText[] inputs=new EditText[FormProfile.KEYS.length];for(int i=0;i<inputs.length;i++){EditText field=new EditText(this);field.setSingleLine(true);field.setHint(L.t(names[i]));field.setText(data.optString(FormProfile.KEYS[i]));field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(512)});field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);inputs[i]=field;form.addView(label(L.t(names[i]),12,MUTED));form.addView(field);}
        valueRow(form,L.t("Zapisz"),null,"",()->{try{JSONObject p=new JSONObject();for(int i=0;i<inputs.length;i++)p.put(FormProfile.KEYS[i],inputs[i].getText().toString());FormProfile.write(prefs,p);dialog.dismiss();toast(L.t("Dane formularzy zapisane."));}catch(Exception e){toast(L.t("Nie udało się zapisać danych formularzy."));}});
        valueRow(form,L.t("Usuń"),null,"",()->confirm(L.t("Usunąć zapisane dane formularzy?"),null,L.t("Usuń"),()->{try{FormProfile.write(prefs,new JSONObject());dialog.dismiss();toast(L.t("Dane formularzy zapisane."));}catch(Exception e){toast(L.t("Nie udało się zapisać danych formularzy."));}}));
    }
    String pendingFormToken;
    void fillCurrentForm(){
        Tab t=current;if(t==null||t.priv||!MediaRules.http(t.url)||!t.url.startsWith("https:")||t.loading)return;String expected=t.url;
        strictFormAuth(L.t("Uzupełnij formularz"),()->{if(current!=t||t.priv||t.loading||!expected.equals(t.url))return;
            final JSONObject p;try{p=FormProfile.read(prefs);}catch(Exception e){toast(L.t("Nie udało się odczytać danych formularzy."));return;}
            if(p.length()==0){toast(L.t("Najpierw zapisz dane formularzy w ustawieniach."));return;}
            Uri u=Uri.parse(expected);String origin=u.getScheme()+"://"+u.getEncodedAuthority();
            confirm(origin,L.t("Uzupełnić puste pola formularza zapisanymi danymi? Strona będzie mogła je odczytać."),L.t("Uzupełnij"),()->{
                if(current!=t||t.priv||t.loading||!expected.equals(t.url))return;
                try{for(WebExtension.Port port:new ArrayList<>(t.ports)){
                    if(port.sender.session!=t.session||!port.sender.isTopLevel()||!expected.equals(port.sender.url))continue;
                    pendingFormToken=UUID.randomUUID().toString();
                    port.postMessage(new JSONObject().put("type","fill-form").put("url",expected).put("token",pendingFormToken).put("profile",FormProfile.expanded(p)));return;
                }}catch(Exception ignored){}
                toast(L.t("Nie znaleziono odpowiednich pustych pól formularza."));
            });
        });
    }
    private static boolean startupUpdateChecked;
    private boolean updateChecking,updateResumed;
    private UpdateCheck.Result pendingUpdate;
    private Dialog pendingUpdateParent;
    private Dialog updateDialog;
    String installedVersion(){try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "";}}
    void checkUpdates(boolean manual,Dialog parent){
        if(isFinishing()||isDestroyed()||updateChecking||(updateDialog!=null&&updateDialog.isShowing()))return;
        if(!manual){if(startupUpdateChecked)return;startupUpdateChecked=true;}
        if(manual)toast(L.t("Sprawdzam aktualizacje…"));
        updateChecking=true;String local=installedVersion();
        new Thread(()->{
            UpdateCheck.Result result;
            try{result=UpdateCheck.check(local);}catch(Exception e){result=new UpdateCheck.Result("error",null);}
            final UpdateCheck.Result r=result;
            main.post(()->{updateChecking=false;if(isFinishing()||isDestroyed())return;
                if("available".equals(r.status)){pendingUpdate=r;pendingUpdateParent=parent;showPendingUpdate();}
                else if(manual&&updateResumed){String msg=L.t("current".equals(r.status)?"Masz aktualną wersję.":"building".equals(r.status)?"Nowe wydanie jest jeszcze przygotowywane. Spróbuj później.":"Nie udało się sprawdzić aktualizacji. Spróbuj ponownie.");new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Aktualizacja Myhrome")).setMessage(msg).setPositiveButton("OK",null).show();}
            });
        },"Myhrome update check").start();
    }
    void showPendingUpdate(){
        if(pendingUpdate==null||!updateResumed||lockCover!=null||authenticating||isFinishing()||isDestroyed()||(updateDialog!=null&&updateDialog.isShowing()))return;
        UpdateCheck.Result r=pendingUpdate;Dialog parent=pendingUpdateParent;
        if(!hasWindowFocus()&&(parent==null||!parent.isShowing()))return;
        pendingUpdate=null;pendingUpdateParent=null;
        updateDialog=AppDialogs.message(this,dark,L.t("Dostępna jest nowa wersja"),installedVersion()+" → "+r.version,L.t("Pobierz"),()->{if(parent!=null&&parent.isShowing())parent.dismiss();if(r.url!=null&&UpdateAssets.isDirectApk(r.url)){leaveSettings();download(r.url,null,MediaRules.filename(r.url),null,"original",null);}},L.t("Później"),null);
        updateDialog.setOnDismissListener(d->updateDialog=null);
    }
    @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused)showPendingUpdate();}
    // About: who made it and what it is, then a live look at what the browser is using right now
    boolean memorySampleRunning;
    void showAbout(){LinearLayout list=vertical();Dialog dialog=sheet(L.t("O aplikacji"),list,0);
        LinearLayout top=horizontal();top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(4),0,0,dp(14));ImageView logo=new ImageView(this);logo.setImageResource(getApplicationInfo().icon);top.addView(logo,new LinearLayout.LayoutParams(dp(56),dp(56)));
        LinearLayout name=vertical();name.setPadding(dp(16),0,0,0);TextView n=label("Myhrome",24,TEXT);n.setTypeface(null,Typeface.BOLD);name.addView(n);name.addView(label(L.t("Twój internet. Bez zbędnych reklam, z większą kontrolą."),14,MUTED));top.addView(name,new LinearLayout.LayoutParams(0,-2,1));list.addView(top);
        String ver="0.3";long build=0;try{android.content.pm.PackageInfo pi=getPackageManager().getPackageInfo(getPackageName(),0);ver=pi.versionName;build=pi.getLongVersionCode();}catch(Exception ignored){}
        LinearLayout prog=section(list,L.t("Program"));
        infoRow(prog,L.t("Wersja"),ver+" (build "+build+")");
        valueRow(prog,L.t("Sprawdź aktualizacje"),null,"›",()->checkUpdates(true,dialog));
        infoRow(prog,L.t("Autor"),L.t("Mateusz Kanik"));
        valueRow(prog,L.t("Strona"),null,"kanik.dev",()->{dialog.dismiss();leaveSettings();newTab("https://kanik.dev");});valueRow(prog,L.t("Kod źródłowy"),L.t("Licencja GPLv3"),"GitHub",()->{dialog.dismiss();leaveSettings();newTab("https://github.com/m6a6t6i-hue/Myhrome");});
        String gecko="?";try{gecko=org.mozilla.geckoview.BuildConfig.MOZ_APP_VERSION;}catch(Throwable ignored){}
        infoRow(prog,L.t("Silnik"),"GeckoView "+gecko);
        infoRow(prog,L.t("Ochrona"),blockerReady?L.t("Myhrome Shield, filtry z ")+(listsDate>0?android.text.format.DateFormat.getMediumDateFormat(this).format(new Date(listsDate)):"wbudowanych list"):L.t("uruchamia się"));
        infoRow(prog,L.t("Urządzenie"),Build.MANUFACTURER+" "+Build.MODEL+", Android "+Build.VERSION.RELEASE);
        LinearLayout live=section(list,L.t("Diagnostyka"));
        TextView tabsV=infoRow(live,L.t("Otwarte karty"),""),memV=infoRow(live,L.t("Pamięć aplikacji"),""),heapV=infoRow(live,L.t("Pamięć interfejsu"),""),devV=infoRow(live,L.t("Pamięć urządzenia"),""),diskV=infoRow(live,L.t("Dane na dysku"),L.t("liczę…")),upV=infoRow(live,L.t("Działa od"),""),cpuV=infoRow(live,L.t("CPU procesu interfejsu"),"—"),uiV=infoRow(live,L.t("Start interfejsu"),"—"),shieldV=infoRow(live,L.t("Gotowość ochrony"),"—"),pageV=infoRow(live,L.t("Pierwszy render strony"),"—");
        final long[] lastWall={SystemClock.elapsedRealtime()},lastCpu={android.os.Process.getElapsedCpuTime()};final JSONObject[] report={null};valueRow(live,L.t("Kopiuj diagnostykę"),null,null,()->{if(report[0]!=null){((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Myhrome diagnostics",report[0].toString()));toast(L.t("Skopiowano diagnostykę"));}});
        LinearLayout mine=section(list,L.t("Twoje dane"));
        int downloads=0;try{downloads=new JSONArray(Vault.read(prefs,"downloads","[]")).length();}catch(Exception ignored){}
        infoRow(mine,L.t("Zakładki"),String.valueOf(bookmarks.length()));infoRow(mine,L.t("Historia"),String.valueOf(history.length()));infoRow(mine,L.t("Pobrane"),String.valueOf(downloads));infoRow(mine,L.t("Hasła"),String.valueOf(Passwords.load(this).length()));
        TextView foot=label("© "+Calendar.getInstance().get(Calendar.YEAR)+" Mateusz Kanik · kanik.dev",12,MUTED);foot.setGravity(Gravity.CENTER);foot.setPadding(0,dp(20),0,dp(4));list.addView(foot,new LinearLayout.LayoutParams(-1,-2));
        new Thread(()->{long size=dirSize(new File(getApplicationInfo().dataDir));main.post(()->diskV.setText(mb(size)));}).start();
        Runnable[] tick=new Runnable[1];tick[0]=()->{if(!dialog.isShowing())return;
            int priv=0;for(Tab t:tabs)if(t.priv)priv++;tabsV.setText(tabs.size()+(priv>0?" (prywatne: "+priv+")":""));
            long wall=SystemClock.elapsedRealtime(),cpu=android.os.Process.getElapsedCpuTime(),dt=wall-lastWall[0];double cpuPercent=dt>=500?100.0*Math.max(0,cpu-lastCpu[0])/dt:-1;if(dt>=500){lastWall[0]=wall;lastCpu[0]=cpu;}cpuV.setText(cpuPercent<0?"—":String.format(Locale.US,"%.1f%%",cpuPercent));uiV.setText(perfTime(perfUi));shieldV.setText(perfTime(perfShield));pageV.setText(perfTime(perfPage));int deferredCount=0;for(Tab t:tabs)if(t.deferredRestore)deferredCount++;final int tabCount=tabs.size(),privateCount=priv,deferred=deferredCount;final long previews=previewBytes(),released=previewReleasedBytes;final boolean saver=prefs.getBoolean("memorySaver",true),energy=batterySaver();final float refresh=getDisplay()==null?0:getDisplay().getRefreshRate();final long ui=perfUi,shield=perfShield,page=perfPage;if(!memorySampleRunning){memorySampleRunning=true;new Thread(()->{long[] sample;try{sample=appMemory();}catch(Exception e){sample=new long[]{0,0,1};}final long[] app=sample;main.post(()->{memorySampleRunning=false;if(!dialog.isShowing()||isDestroyed())return;String method=app[2]==1?"PSS (UI)":"RSS";memV.setText(app[0]>0?mb(app[0])+" · "+method+" · "+app[1]:L.t("niedostępne"));try{report[0]=new JSONObject().put("version",installedVersion()).put("platform","android").put("tabs",tabCount).put("privateTabs",privateCount).put("deferredTabs",deferred).put("previewBytes",previews).put("previewReleasedBytes",released).put("memorySaver",saver).put("batterySaver",energy).put("displayRefreshHz",refresh>0?refresh:JSONObject.NULL).put("requestedRefreshHz",prefs.getInt("displayRefreshHz",0)).put("memoryBytes",app[0]).put("memoryMethod",method).put("visibleProcesses",app[1]).put("uiProcessCpuPercent",cpuPercent<0?JSONObject.NULL:cpuPercent).put("uiReadyMs",ui<0?JSONObject.NULL:ui).put("shieldReadyMs",shield<0?JSONObject.NULL:shield).put("firstPagePaintMs",page<0?JSONObject.NULL:page);}catch(Exception ignored){}});}).start();}
            Runtime rt=Runtime.getRuntime();heapV.setText(mb(rt.totalMemory()-rt.freeMemory())+L.t(" z ")+mb(rt.maxMemory()));
            ActivityManager.MemoryInfo mi=new ActivityManager.MemoryInfo();((ActivityManager)getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);devV.setText("wolne "+mb(mi.availMem)+L.t(" z ")+mb(mi.totalMem));
            long up=(SystemClock.elapsedRealtime()-android.os.Process.getStartElapsedRealtime())/1000;upV.setText(up>=3600?(up/3600)+" h "+(up%3600/60)+" min":up>=60?(up/60)+" min "+(up%60)+" s":up+" s");
            main.postDelayed(tick[0],2000);};tick[0].run();}
    String perfTime(long ms){return ms<0?"—":String.format(Locale.US,"%.2f s",ms/1000.0);}
    TextView infoRow(LinearLayout card,String title,String value){LinearLayout row=baseRow(card,title,null);row.setBackground(null);TextView v=label(value,14,MUTED);v.setGravity(Gravity.END);row.addView(v,new LinearLayout.LayoutParams(-2,-2));return v;}
    static String mb(long bytes){double m=bytes/1048576.0;return m>=1024?String.format(Locale.US,"%.1f GB",m/1024):String.format(Locale.US,"%.0f MB",m);}
    static long dirSize(File f){if(f==null)return 0;if(f.isFile())return f.length();long sum=0;File[] all=f.listFiles();if(all!=null)for(File c:all)if(!java.nio.file.Files.isSymbolicLink(c.toPath()))sum+=dirSize(c);return sum;}
    // resident memory of all the browser's processes (interface, Gecko parent, tabs, GPU); [bytes, processes]
    long[] appMemory(){long sum=0,count=0;String pkg=getPackageName();File[] procs=new File("/proc").listFiles();if(procs!=null)for(File p:procs){String id=p.getName();if(!id.matches("\\d+"))continue;try{String cmd=new String(java.nio.file.Files.readAllBytes(new File(p,"cmdline").toPath())).trim();if(!cmd.equals(pkg)&&!cmd.startsWith(pkg+":")&&!cmd.startsWith(pkg+"\u0000"))continue;for(String line:java.nio.file.Files.readAllLines(new File(p,"status").toPath()))if(line.startsWith("VmRSS:")){sum+=Long.parseLong(line.replaceAll("\\D+",""))*1024;count++;break;}}catch(Exception ignored){}}
        if(count==0){Debug.MemoryInfo m=new Debug.MemoryInfo();Debug.getMemoryInfo(m);return new long[]{m.getTotalPss()*1024L,1,1};}return new long[]{sum,count,0};}
    View menuIcon(PopupWindow pop,String glyph,String description,boolean enabled,Runnable run){ImageView v=new ImageView(this);v.setImageDrawable(new Glyph(glyph,TEXT,dp(22)));v.setScaleType(ImageView.ScaleType.CENTER);v.setContentDescription(description);v.setAlpha(enabled?1:.28f);v.setEnabled(enabled);
        android.graphics.drawable.RippleDrawable r=new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24));v.setBackground(r);v.setOnClickListener(x->{pop.dismiss();if(current!=null)run.run();});UiMotion.press(v,.92f);return v;}
    void menuDivider(LinearLayout box){View line=new View(this);line.setBackgroundColor(RAISED);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(1));lp.setMargins(0,dp(5),0,dp(5));box.addView(line,lp);}
    void menuRow(LinearLayout box,PopupWindow pop,String glyph,String text,String detail,boolean checked,Runnable run){LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(18),dp(6),dp(16),dp(6));row.setMinimumHeight(dp(46));ripple(row);
        ImageView icon=new ImageView(this);icon.setImageDrawable(new Glyph(glyph,MUTED,dp(20)));row.addView(icon,new LinearLayout.LayoutParams(dp(20),dp(20)));
        TextView v=label(text,15,TEXT);v.setSingleLine(false);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMarginStart(dp(18));row.addView(v,lp);
        if(detail!=null){TextView d=label(detail,13,MUTED);d.setMaxWidth(dp(88));d.setGravity(Gravity.END);LinearLayout.LayoutParams detailLp=new LinearLayout.LayoutParams(-2,-2);detailLp.setMarginStart(dp(8));row.addView(d,detailLp);}
        if(checked){ImageView c=new ImageView(this);c.setImageDrawable(new Glyph("check",ACCENT,dp(20)));row.addView(c,new LinearLayout.LayoutParams(dp(20),dp(20)));}
        row.setOnClickListener(x->{pop.dismiss();run.run();});box.addView(row,new LinearLayout.LayoutParams(-1,-2));}
    void ripple(View v){android.util.TypedValue tv=new android.util.TypedValue();if(getTheme().resolveAttribute(android.R.attr.selectableItemBackground,tv,true))v.setBackgroundResource(tv.resourceId);UiMotion.press(v,.98f);}

    // --- day / night, following the system -------------------------------------------------
    static boolean night(android.content.res.Configuration c){return (c.uiMode&android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;}
    // 0 = follow the system, 1 = light, 2 = dark; pages get the same through prefers-color-scheme
    static String[] themeNames(){return new String[]{L.t("Jak w systemie"),L.t("Jasny"),L.t("Ciemny")};}
    boolean wantsDark(android.content.res.Configuration c){int t=prefs==null?0:prefs.getInt("theme",0);return t==2||(t==0&&night(c));}
    void applyTheme(){try{int t=prefs.getInt("theme",0);runtime.getSettings().setPreferredColorScheme(t==1?GeckoRuntimeSettings.COLOR_SCHEME_LIGHT:t==2?GeckoRuntimeSettings.COLOR_SCHEME_DARK:GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM);}catch(Exception ignored){}
        boolean d=wantsDark(getResources().getConfiguration());String id=BrowserThemes.IDS[BrowserThemes.index(prefs.getString("browserTheme","classic"))];if((d==dark&&id.equals(appliedBrowserTheme))||root==null)return;dark=d;palette();broadcastPlayerTheme();bars();Tab cur=current;puller=null;clearFade();fadeLayer=null;fade=null;fadeSpinner=null;stage=null;stageShot=null;stageBlur=null;slide=null;turning=false;if(web!=null&&web.getSession()!=null)web.releaseSession();buildUi();if(cur!=null&&cur.session.isOpen())web.setSession(cur.session);update();}
    int dialogTheme(){return dark?R.style.MyhromeAlertDark:R.style.MyhromeAlertLight;}
    JSONObject playerThemeMessage() throws org.json.JSONException {return new JSONObject().put("type","player-theme").put("accent",String.format(java.util.Locale.ROOT,"#%06x",BrowserThemes.palette(appliedBrowserTheme,true)[6]&0xffffff));}
    void broadcastPlayerTheme(){for(Tab t:tabs)for(WebExtension.Port port:new ArrayList<>(t.ports))try{port.postMessage(playerThemeMessage());}catch(Exception ignored){}}
    void palette(){appliedBrowserTheme=BrowserThemes.IDS[BrowserThemes.index(prefs.getString("browserTheme","classic"))];int[] p=BrowserThemes.palette(appliedBrowserTheme,dark);BG=p[0];PANEL=p[2];RAISED=p[3];TEXT=p[4];MUTED=p[5];ACCENT=p[6];ON_ACCENT=p[7];LINE=p[8];}
    void bars(){getWindow().setStatusBarColor(PANEL);getWindow().setNavigationBarColor(BG);getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);}
    @Override public void onConfigurationChanged(android.content.res.Configuration c){super.onConfigurationChanged(c);if(pendingTurn)settleTurn();if(address!=null&&address.hasFocus())applyAddressWidth(true);boolean d=wantsDark(c);if(d==dark||root==null)return;dark=d;palette();bars();
        // rebuild the chrome in the new colours; the tabs (and their pages) stay as they are
        Tab t=current;puller=null;clearFade();fadeLayer=null;fade=null;fadeSpinner=null;stage=null;stageShot=null;stageBlur=null;slide=null;turning=false;if(web!=null&&web.getSession()!=null)web.releaseSession();buildUi();if(t!=null&&t.session.isOpen())web.setSession(t.session);update();}
    // --- swiping between tabs ---------------------------------------------------------------
    // The current page slides away with the finger and uncovers the neighbouring tab (its last snapshot) that grows
    // from behind. Only where the page does not scroll sideways itself (SwipeGeckoView asks Gecko per touch).
    FrameLayout makeUnder(){FrameLayout f=new FrameLayout(this);f.setBackgroundColor(BG);f.setVisibility(View.GONE);underShot=new ImageView(this);underShot.setScaleType(ImageView.ScaleType.FIT_START);f.addView(underShot,new FrameLayout.LayoutParams(-1,-1));
        underTitle=label("",18,TEXT);underTitle.setGravity(Gravity.CENTER);underTitle.setPadding(dp(32),0,dp(32),0);f.addView(underTitle,new FrameLayout.LayoutParams(-1,-1));
        underDots=label("",11,ACCENT);underDots.setGravity(Gravity.CENTER);underDots.setLetterSpacing(.35f);underDots.setPadding(dp(14),dp(6),dp(14),dp(6));underDots.setBackground(background(PANEL,14));underDots.setElevation(dp(4));FrameLayout.LayoutParams dl=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);dl.bottomMargin=dp(22);f.addView(underDots,dl);
        return f;}
    View front(){return web.getVisibility()==View.VISIBLE?web:home;}
    static final long PREVIEW_LIMIT=12L*1024*1024;
    long previewReleasedBytes;
    long previewBytes(Tab t){return t.thumb==null?0:t.thumb.getAllocationByteCount();}
    long previewBytes(){long total=0;for(Tab t:tabs)total+=previewBytes(t);return total;}
    void dropPreview(Tab t){previewReleasedBytes+=previewBytes(t);t.thumb=null;t.thumbUrl=null;ImageView shot=tabGridImages.get(t);if(shot!=null)renderTabPreview(t,shot);}
    void trimPreviews(boolean pressure){
        for(Tab t:tabs)if(t.priv&&t.thumb!=null)dropPreview(t);
        if(!pressure&&!prefs.getBoolean("memorySaver",true))return;
        long total=previewBytes();ArrayList<Tab> candidates=new ArrayList<>();
        for(Tab t:tabs)if(t!=current&&t.thumb!=null)candidates.add(t);
        candidates.sort(Comparator.comparingLong(t->t.previewAt));
        for(Tab t:candidates){if(pressure||total>PREVIEW_LIMIT){total-=previewBytes(t);dropPreview(t);}}
    }
    String previewPage(Tab t){return t.note!=null?"note:"+t.note:MediaRules.http(t.url)?t.url:null;}
    boolean canCapturePreview(Tab t){return t!=null&&!isDestroyed()&&!isFinishing()&&updateResumed&&lockCover==null&&!authenticating&&!pageFullscreen&&t==current&&!t.priv&&tabs.contains(t)&&web.getVisibility()==View.VISIBLE&&web.getSession()==t.session&&!t.deferredRestore&&t.previewPainted&&(!shieldVeil(t)||cleanPage(t))&&!fading&&previewPage(t)!=null;}
    void fitTabPreview(Tab t,ImageView shot){
        if(t.priv||t.thumb==null||!Objects.equals(t.thumbUrl,t.url)||shot.getWidth()<=0)return;
        float scale=shot.getWidth()/(float)t.thumb.getWidth();Matrix matrix=new Matrix();matrix.setScale(scale,scale);shot.setImageMatrix(matrix);
    }
    void renderTabPreview(Tab t,ImageView shot){
        if(!t.priv&&t.thumb!=null&&Objects.equals(t.thumbUrl,t.url)){shot.setImageAlpha(255);shot.setScaleType(ImageView.ScaleType.MATRIX);shot.setImageBitmap(t.thumb);fitTabPreview(t,shot);}
        else{shot.setScaleType(ImageView.ScaleType.CENTER);shot.setImageDrawable(getDrawable(R.mipmap.ic_launcher));shot.setImageAlpha(t.priv?38:60);}
    }
    void cachePreview(Tab t,Bitmap b){
        if(b==null||b.isRecycled()||!canCapturePreview(t))return;
        int[] size=SnapshotPolicy.previewSize(b.getWidth(),b.getHeight());
        if(size[0]<=0||size[1]<=0)return;
        // A 320 x 480 RGB565 preview costs at most 300 KiB, keeping all 24 visited tabs within the budget.
        Bitmap small=Bitmap.createBitmap(size[0],size[1],Bitmap.Config.RGB_565);
        new Canvas(small).drawBitmap(b,null,new Rect(0,0,size[0],size[1]),new Paint(Paint.FILTER_BITMAP_FLAG));
        t.thumb=small;t.thumbUrl=t.url;t.previewAt=SystemClock.elapsedRealtime();trimPreviews(false);
        // Save immediately after a valid capture, not only in onDestroy (Android may kill the process).
        saveTabs();previewStore.writeAsync(t.previewId,previewPage(t),small);
        ImageView shot=tabGridImages.get(t);if(shot!=null)renderTabPreview(t,shot);
    }
    final Runnable previewTick=new Runnable(){public void run(){if(isDestroyed())return;trimPreviews(false);main.postDelayed(this,60000);}};
    void schedulePreview(Tab t,long delay){if(t==null||t.priv)return;final GeckoSession session=t.session;final long epoch=t.permissionEpoch;main.postDelayed(()->automaticPreview(t,session,epoch),delay);}
    void retryPreview(Tab t,GeckoSession session,long epoch,long wait){
        if(t.previewRetry!=null){if(t.previewRetryEpoch==epoch)return;main.removeCallbacks(t.previewRetry);}
        t.previewRetryEpoch=epoch;t.previewRetry=()->{t.previewRetry=null;automaticPreview(t,session,epoch);};main.postDelayed(t.previewRetry,Math.max(32,wait));
    }
    void automaticPreview(Tab t,GeckoSession session,long epoch){
        if(t.session!=session||t.permissionEpoch!=epoch||!canCapturePreview(t))return;
        long wait=web.previewDelay();if(wait>0){retryPreview(t,session,epoch,wait);return;}
        if(t.thumb!=null&&Objects.equals(t.thumbUrl,t.url)&&SystemClock.elapsedRealtime()-t.previewAt<1500)return;
        captureThumb(t,()->{},true);
    }
    void captureThumb(Tab t,Runnable done){captureThumb(t,done,false);}
    void captureThumb(Tab t,Runnable done,boolean automatic){
        if(!canCapturePreview(t)){done.run();return;}
        if(t.thumbPending){done.run();return;}
        final GeckoSession session=t.session;final String url=t.url;final long epoch=t.permissionEpoch,selection=permissionSelection,request=++t.thumbRequest;
        t.thumbPending=true;
        Runnable finish=()->{if(t.thumbRequest==request)t.thumbPending=false;done.run();};
        try{web.capturePixels().accept(b->{if(t.thumbRequest==request&&canCapturePreview(t)&&t.session==session&&t.permissionEpoch==epoch&&permissionSelection==selection&&Objects.equals(url,t.url)){long wait=automatic?web.previewDelay():0;if(wait>0)retryPreview(t,session,epoch,wait);else cachePreview(t,b);}finish.run();},e->finish.run());}
        catch(Exception ignored){finish.run();}
        main.postDelayed(()->{if(t.thumbRequest==request&&t.thumbPending){t.thumbRequest++;t.thumbPending=false;done.run();}},1200);
    }
    String dots(int at){StringBuilder b=new StringBuilder();for(int i=0;i<tabs.size()&&i<12;i++)b.append(i==at?"●":"○");return b.toString();}
    final SwipeGeckoView.Listener swipes=new SwipeGeckoView.Listener(){
        @Override public boolean swipeStart(int dir){if(swipeAnimating||current==null||tabs.size()<2||address.hasFocus()||pageFullscreen)return false;int i=tabs.indexOf(current)+dir;swipeTarget=i>=0&&i<tabs.size()?tabs.get(i):null;swipeDir=dir;beginSlide();return true;}
        @Override public void swipeMove(float dx){slideDx=dx;if(slideShown)slideTo(dx);}
        @Override public void swipeEnd(float dx,float vx){endSlide(dx,vx);}
        @Override public void rotatePrepare(){prepareTurn();}
        @Override public boolean rotateStart(){try{return startTurn();}catch(Throwable e){turnFailed(e);return false;}}
        @Override public void rotateMove(float deg,float scale,float dx,float dy){try{turnTo(deg,scale,dx,dy);}catch(Throwable e){turnFailed(e);}}
        @Override public void rotateEnd(float deg){try{endTurn(deg);}catch(Throwable e){turnFailed(e);}}
        @Override public boolean pullStart(){if(current==null||!MediaRules.http(current.url)||swipeAnimating||turning)return false;if(puller==null){puller=label("↻",22,ACCENT);puller.setGravity(Gravity.CENTER);GradientDrawable c=new GradientDrawable();c.setShape(GradientDrawable.OVAL);c.setColor(PANEL);puller.setBackground(c);puller.setElevation(dp(6));content.addView(puller,new FrameLayout.LayoutParams(dp(44),dp(44),Gravity.TOP|Gravity.CENTER_HORIZONTAL));}puller.animate().cancel();puller.bringToFront();puller.setVisibility(View.VISIBLE);puller.setTranslationY(-dp(50));puller.setAlpha(0);return true;}
        @Override public void pullMove(float dy){if(puller==null)return;float d=Math.min(dy*.5f,dp(130));puller.setTranslationY(d-dp(50));puller.setRotation(dy*.8f);puller.setAlpha(Math.min(1,d/dp(70)));puller.setTextColor(d>dp(80)?ACCENT:MUTED);}
        @Override public void pullEnd(float dy){if(puller==null)return;boolean go=dy*.5f>dp(80)&&current!=null;if(go){reloadTab(current);puller.animate().translationY(dp(24)).rotationBy(720).setDuration(reduceEffects()?150:700).withEndAction(()->puller.animate().alpha(0).translationY(-dp(50)).setDuration(200).withEndAction(()->puller.setVisibility(View.GONE)).start()).start();}else puller.animate().alpha(0).translationY(-dp(50)).setDuration(180).withEndAction(()->puller.setVisibility(View.GONE)).start();}
    };
    TextView puller;
    // --- turning the page with two fingers: the page snapshot follows the fingers, on release it settles on the
    // nearest quarter turn and the screen switches orientation (0 = portrait as set by the system)
    // The page stays a SurfaceView (smooth scrolling); while turning, a full screen stage with the page snapshot
    // covers it and turns with the fingers. The snapshot is taken as soon as the second finger lands.
    int turned=0;boolean turning,pendingTurn;FrameLayout stage;ImageView stageShot,stageBlur;android.graphics.Bitmap turnShot;Tab turnTab;long turnId;
    void prepareTurn(){if(turning||current==null||web.getVisibility()!=View.VISIBLE)return;final Tab t=current;turnTab=t;turnShot=null;if(t.priv)return;
        try{web.capturePixels().accept(b->{if(b==null||turnTab!=t||current!=t||t.priv||isDestroyed())return;turnShot=b;if(turning)showShot(b);},e->{});}catch(Exception ignored){}}
    boolean startTurn(){if(turning||swipeAnimating||current==null||web.getVisibility()!=View.VISIBLE)return false;turning=true;
        if(stage==null){stage=new FrameLayout(this);
            // behind the page: the same snapshot, blurred, darkened and large enough to cover the screen at any angle,
            // so the corners show the page running on instead of black (a phone page has nothing beside it to render)
            stageBlur=new ImageView(this);stageBlur.setScaleType(ImageView.ScaleType.FIT_XY);stageBlur.setColorFilter(0x55000000);stage.addView(stageBlur,new FrameLayout.LayoutParams(-1,-1));
            stageShot=new ImageView(this);stageShot.setScaleType(ImageView.ScaleType.FIT_XY);stageShot.setElevation(dp(10));stageShot.setOutlineProvider(android.view.ViewOutlineProvider.BOUNDS);stage.addView(stageShot,new FrameLayout.LayoutParams(-1,-1));content.addView(stage,new FrameLayout.LayoutParams(-1,-1));}
        stage.animate().cancel();stage.setBackgroundColor(dark?0xff0b0c0e:0xff2a2d31);stage.setAlpha(1);stageShot.animate().cancel();stageShot.setRotation(0);stageShot.setScaleX(1);stageShot.setScaleY(1);stageShot.setTranslationX(0);stageShot.setTranslationY(0);
        stageShot.setImageDrawable(null);stageBlur.setImageDrawable(null);stageBlur.setRotation(0);stageBlur.setScaleX(1);stageBlur.setScaleY(1);stageBlur.setScaleType(ImageView.ScaleType.FIT_XY);if(turnTab==current&&turnShot!=null)showShot(turnShot);stage.bringToFront();stage.setVisibility(View.VISIBLE);final long id=++turnId;main.postDelayed(()->{if(turning&&turnId==id&&!web.twisting&&!pendingTurn)hideStage(0);},4000);return true;}
    void showShot(Bitmap b){if(stageShot==null)return;stageShot.setImageBitmap(b);try{stageBlur.setImageBitmap(soft(b));}catch(Throwable ignored){}}
    // tiny copy of the page, box blurred three times: scaled up it reads as a soft continuation of the page
    static Bitmap soft(Bitmap b){if(b.getConfig()==Bitmap.Config.HARDWARE)b=b.copy(Bitmap.Config.ARGB_8888,false);int w=Math.max(8,b.getWidth()/18),h=Math.max(8,b.getHeight()/18);Bitmap m=Bitmap.createScaledBitmap(b,w,h,true);int[] px=new int[w*h],tmp=new int[w*h];m.getPixels(px,0,w,0,0,w,h);
        for(int pass=0;pass<3;pass++){blurLine(px,tmp,w,h,true);blurLine(tmp,px,w,h,false);}Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);out.setPixels(px,0,w,0,0,w,h);return out;}
    static void blurLine(int[] in,int[] out,int w,int h,boolean across){int R=2;int n=across?w:h,lines=across?h:w;for(int l=0;l<lines;l++)for(int i=0;i<n;i++){int r=0,g=0,bl=0,c=0;for(int k=-R;k<=R;k++){int j=Math.max(0,Math.min(n-1,i+k));int p=across?in[l*w+j]:in[j*w+l];r+=(p>>16)&255;g+=(p>>8)&255;bl+=p&255;c++;}out[across?l*w+i:i*w+l]=0xff000000|((r/c)<<16)|((g/c)<<8)|(bl/c);}}
    // scale at which the page turned by deg covers the whole screen
    float cover(float deg){double r=Math.toRadians(deg);double c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));float w=content.getWidth(),h=content.getHeight();if(w<=0||h<=0)return 1;return (float)Math.max((w*c+h*s)/w,(w*s+h*c)/h);}
    void turnFailed(Throwable e){turning=false;pendingTurn=false;turnShot=null;turnTab=null;if(stage!=null){stage.animate().cancel();stage.setVisibility(View.GONE);}if(stageShot!=null)stageShot.setImageDrawable(null);if(stageBlur!=null)stageBlur.setImageDrawable(null);toast(L.t("Obrót: ")+e.getClass().getSimpleName()+(e.getMessage()==null?"":" "+e.getMessage()));}
    float fit(float deg){float w=content.getWidth(),h=content.getHeight();if(w<=0||h<=0)return 1;double r=Math.toRadians(deg);double c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));return (float)Math.min(w/(w*c+h*s),h/(w*s+h*c));}
    void turnTo(float deg,float scale,float dx,float dy){if(stageShot==null)return;float k=cover(deg)*Math.max(1f,Math.min(3f,scale))*1.12f;stageBlur.setRotation(deg);stageBlur.setScaleX(k);stageBlur.setScaleY(k);stageBlur.setTranslationX(dx*.5f);stageBlur.setTranslationY(dy*.5f);stageShot.setRotation(deg);float f=fit(deg)*Math.max(.4f,Math.min(3f,scale));stageShot.setScaleX(f);stageShot.setScaleY(f);stageShot.setTranslationX(dx);stageShot.setTranslationY(dy);}
    void endTurn(float deg){if(stageShot==null){turning=false;return;}int steps=Math.round(deg/90f);float target=steps*90f;int next=((turned+steps*90)%360+360)%360;float f=fit(target);
        float k=cover(target)*1.12f;stageBlur.animate().rotation(target).scaleX(k).scaleY(k).translationX(0).translationY(0).setDuration(reduceEffects()?90:260).start();stageShot.animate().rotation(target).scaleX(f).scaleY(f).translationX(0).translationY(0).setDuration(reduceEffects()?90:260).setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f)).withEndAction(()->{
            if(next==turned){hideStage(0);return;}
            turned=next;WindowManager.LayoutParams lp=getWindow().getAttributes();lp.rotationAnimation=WindowManager.LayoutParams.ROTATION_ANIMATION_JUMPCUT;getWindow().setAttributes(lp);
            pendingTurn=true;setRequestedOrientation(turned==0?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED:turned==90?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE:turned==270?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE:android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT);
            main.postDelayed(this::settleTurn,900);}).start();}
    // the window has turned: the snapshot stands straight in the new shape, then fades onto the live page once Gecko
    // has laid it out again
    void settleTurn(){if(!turning)return;if(pendingTurn){pendingTurn=false;if(stageShot!=null){stageShot.animate().cancel();stageShot.setRotation(0);stageShot.setScaleX(1);stageShot.setScaleY(1);stageShot.setTranslationX(0);stageShot.setTranslationY(0);stageShot.setScaleType(ImageView.ScaleType.FIT_CENTER);}if(stageBlur!=null){stageBlur.animate().cancel();stageBlur.setRotation(0);stageBlur.setScaleX(1.12f);stageBlur.setScaleY(1.12f);stageBlur.setTranslationX(0);stageBlur.setTranslationY(0);stageBlur.setScaleType(ImageView.ScaleType.CENTER_CROP);}}hideStage(reduceEffects()?60:280);}
    void hideStage(long wait){turning=false;turnShot=null;turnTab=null;if(stage==null)return;final FrameLayout st=stage;st.animate().cancel();final long generation=turnId;main.postDelayed(()->{if(!turning&&generation==turnId&&st==stage&&st.getVisibility()==View.VISIBLE){st.animate().cancel();st.setVisibility(View.GONE);st.setAlpha(1);if(stageShot!=null)stageShot.setImageDrawable(null);if(stageBlur!=null)stageBlur.setImageDrawable(null);}},wait+600);st.animate().alpha(0).setStartDelay(wait).setDuration(reduceEffects()?80:200).withEndAction(()->{st.setVisibility(View.GONE);st.setAlpha(1);if(stageShot!=null){stageShot.setImageDrawable(null);stageShot.setScaleType(ImageView.ScaleType.FIT_XY);}if(stageBlur!=null)stageBlur.setImageDrawable(null);}).start();}
    // --- sliding between tabs: the live page never moves (a SurfaceView moved by hand jitters and flashes). A stage
    // with the page's snapshot and the neighbour tab's card side by side follows the finger; the tab is switched
    // under the stage and the stage fades onto the live page.
    FrameLayout slide,slideA,slideB;ImageView slideShotA,slideShotB,slideMark;TextView slideTitle,slideDots;float slideDx;boolean slideShown,slideEnding;long slideId;
    void beginSlide(){if(SnapshotPolicy.privateBoundary(current!=null&&current.priv,swipeTarget!=null&&swipeTarget.priv)){clearSlideImages();slideShown=false;slideEnding=false;slideDx=0;slideId++;return;}if(slide==null){slide=new FrameLayout(this);slideA=new FrameLayout(this);slideB=new FrameLayout(this);slideShotA=new ImageView(this);slideShotA.setScaleType(ImageView.ScaleType.FIT_XY);slideA.addView(slideShotA,new FrameLayout.LayoutParams(-1,-1));
            slideShotB=new ImageView(this);slideShotB.setScaleType(ImageView.ScaleType.MATRIX);slideB.addView(slideShotB,new FrameLayout.LayoutParams(-1,-1));slideMark=new ImageView(this);slideMark.setImageDrawable(getDrawable(R.mipmap.ic_launcher));ColorMatrix gray=new ColorMatrix();gray.setSaturation(0);slideMark.setColorFilter(new ColorMatrixColorFilter(gray));slideB.addView(slideMark,new FrameLayout.LayoutParams(dp(132),dp(132),Gravity.CENTER));
            slideTitle=label("",17,MUTED);slideTitle.setGravity(Gravity.CENTER);slideTitle.setPadding(dp(32),dp(190),dp(32),0);slideB.addView(slideTitle,new FrameLayout.LayoutParams(-1,-1));
            slide.addView(slideB,new FrameLayout.LayoutParams(-1,-1));slide.addView(slideA,new FrameLayout.LayoutParams(-1,-1));
            slideDots=label("",11,ACCENT);slideDots.setGravity(Gravity.CENTER);slideDots.setLetterSpacing(.35f);slideDots.setPadding(dp(14),dp(6),dp(14),dp(6));slideDots.setBackground(background(PANEL,14));slideDots.setElevation(dp(4));FrameLayout.LayoutParams dl=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);dl.bottomMargin=dp(22);slide.addView(slideDots,dl);
            slide.setVisibility(View.GONE);content.addView(slide,new FrameLayout.LayoutParams(-1,-1));}
        slide.animate().cancel();slideShotA.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)slideShotA.setRenderEffect(null);slideShotB.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)slideShotB.setRenderEffect(null);slide.setAlpha(1);slide.setBackgroundColor(dark?0xff0b0c0d:0xffc9ced3);slideA.setBackgroundColor(BG);slideB.setBackgroundColor(BG);slideShown=false;slideEnding=false;slideDx=0;final long id=++slideId;
        Tab t=swipeTarget;slideB.setVisibility(t==null?View.INVISIBLE:View.VISIBLE);
        if(t!=null){boolean blank=t.url.isEmpty()||"about:blank".equals(t.url);if(validPreview(t)&&!blank){final Bitmap bm=t.thumb;positionPreview(slideShotB,bm);slideShotB.setVisibility(View.VISIBLE);slideMark.setVisibility(View.GONE);slideTitle.setVisibility(View.GONE);if(Build.VERSION.SDK_INT>=31&&needsLoad(t))slideShotB.setRenderEffect(android.graphics.RenderEffect.createBlurEffect(dp(18),dp(18),Shader.TileMode.CLAMP));}
            else{slideShotB.setImageDrawable(null);slideShotB.setVisibility(View.GONE);slideMark.setVisibility(View.VISIBLE);slideMark.setAlpha(dark?.16f:.11f);slideTitle.setVisibility(blank?View.GONE:View.VISIBLE);slideTitle.setText(t.title);}}
        slideDots.setText(dots(tabs.indexOf(t==null?current:t)));
        if(web.getVisibility()==View.VISIBLE){final Tab source=current;Runnable cached=()->{if(id==slideId&&!slideEnding&&!slideShown&&current==source&&validPreview(source)){positionPreview(slideShotA,source.thumb);if(Build.VERSION.SDK_INT>=31&&needsLoad(source))slideShotA.setRenderEffect(android.graphics.RenderEffect.createBlurEffect(dp(18),dp(18),Shader.TileMode.CLAMP));showSlide();}};
            if(fading&&fadeOwner==source){cached.run();if(!slideShown){slideShotA.setImageDrawable(null);showSlide();}}
            else{if(validPreview(source))cached.run();else try{web.capturePixels().accept(b->{if(b!=null&&id==slideId&&!slideEnding&&!slideShown&&current==source&&source!=null&&!source.priv&&!isDestroyed()){positionPreview(slideShotA,b);showSlide();}},e->cached.run());}catch(Exception e){cached.run();}}}
        else{View f=front();int w=f.getWidth(),h=f.getHeight();if(w>0&&h>0){Bitmap b=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);f.draw(new Canvas(b));positionPreview(slideShotA,b);showSlide();}}}
    void showSlide(){slideShown=true;slide.bringToFront();slide.setVisibility(View.VISIBLE);slideTo(slideDx);}
    float slideOffset(float dx){float w=content.getWidth();float d=swipeDir>0?Math.min(0,dx):Math.max(0,dx);if(swipeTarget==null)d=d*.22f;return Math.max(-w,Math.min(w,d));}
    void slideAt(float d){float w=content.getWidth(),gap=0;float p=Math.min(1,Math.abs(d)/Math.max(1,w));slideA.setTranslationX(d);float sa=1;slideA.setScaleX(sa);slideA.setScaleY(sa);slideB.setTranslationX(d+swipeDir*(w+gap));float sb=1;slideB.setScaleX(sb);slideB.setScaleY(sb);}
    void slideTo(float dx){slideAt(slideOffset(dx));}
    void clearSlideImages(){if(slide!=null){slide.animate().cancel();slide.setVisibility(View.GONE);slide.setAlpha(1);}if(slideShotA!=null){slideShotA.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)slideShotA.setRenderEffect(null);}if(slideShotB!=null){slideShotB.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)slideShotB.setRenderEffect(null);}}
    void endSlide(float dx,float vx){slideEnding=true;Tab t=swipeTarget;float w=content.getWidth(),gap=0;float d=slideOffset(dx);boolean fling=Math.abs(vx)>dp(650)&&Math.signum(vx)==-swipeDir&&Math.abs(d)>dp(20);boolean go=t!=null&&(Math.abs(d)>w*.3f||fling);
        if(!slideShown){clearSlideImages();if(go)select(t);return;}
        float to=go?-swipeDir*(w+gap):0;long ms=reduceEffects()?100:(long)Math.max(90,Math.min(200,Math.abs(to-d)/Math.max(1,w)*(fling?145:220)));swipeAnimating=true;
        final long gesture=slideId;ValueAnimator va=ValueAnimator.ofFloat(d,to);va.setDuration(ms);va.setInterpolator(new android.view.animation.DecelerateInterpolator(go&&fling?2.2f:1.6f));va.addUpdateListener(an->{if(gesture==slideId&&!isDestroyed())slideAt((float)an.getAnimatedValue());});
        va.addListener(new android.animation.AnimatorListenerAdapter(){@Override public void onAnimationEnd(android.animation.Animator an){
            if(gesture!=slideId||isDestroyed())return;
            if(!go||!tabs.contains(t)){clearSlideImages();swipeAnimating=false;return;}
            select(t);if(gesture==slideId){clearSlideImages();swipeAnimating=false;maybeReveal();}}});va.start();}
    @Override public void onTrimMemory(int level){super.onTrimMemory(level);if(level>=TRIM_MEMORY_RUNNING_LOW&&prefs!=null)trimPreviews(true);}

    Tab captureTab;boolean audioCapture,pendingCapture;
    final BroadcastReceiver captureState=new BroadcastReceiver(){public void onReceive(Context c,Intent i){String msg=i.getStringExtra("message");if(msg!=null)toast(msg);}};
    void requestCapture(Tab t,boolean audio){if(pendingCapture||CaptureService.active){toast(L.t("Trwa nagrywanie."));return;}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Nagraj od tego miejsca")).setMessage(audio?L.t("Nagrać dźwięk Myhrome?"):L.t("W oknie systemowym wybierz Myhrome, jeśli dostępny jest wybór aplikacji. Zatrzymasz zapis w powiadomieniu lub menu.")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Nagraj"),(d,i)->{if(t!=current)return;captureTab=t;audioCapture=audio;pendingCapture=true;if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},93);else projectionConsent();}).show();}
    void projectionConsent(){if(current!=captureTab){pendingCapture=false;return;}startActivityForResult(getSystemService(android.media.projection.MediaProjectionManager.class).createScreenCaptureIntent(),94);}
    void stopCapture(){if(CaptureService.active)startService(new Intent(this,CaptureService.class).setAction(CaptureService.STOP));}
    @Override public void onRequestPermissionsResult(int id,String[] p,int[] v){super.onRequestPermissionsResult(id,p,v);if(id==96&&androidPermissions!=null){GeckoSession.PermissionDelegate.Callback cb=androidPermissions;Tab t=androidPermissionTab;boolean ok=!isDestroyed()&&t!=null&&current==t&&tabs.contains(t)&&Objects.equals(androidPermissionPage,t.url)&&androidPermissionEpoch==t.permissionEpoch&&androidPermissionSelection==permissionSelection&&Arrays.equals(p,androidPermissionNames)&&v.length==p.length&&v.length>0;androidPermissions=null;androidPermissionTab=null;androidPermissionPage=null;androidPermissionNames=null;for(int r:v)if(r!=PackageManager.PERMISSION_GRANTED)ok=false;if(ok)cb.grant();else cb.reject();return;}if(id==93){if(v.length>0&&v[0]==PackageManager.PERMISSION_GRANTED)projectionConsent();else{pendingCapture=false;toast(L.t("Brak uprawnienia do nagrania dźwięku."));}}}
    @Override protected void onStop(){super.onStop();stopCapture();}
    // Find in page: a bar above the keyboard with a live count and previous / next.
    EditText findInput;TextView findCount;
    void find(){if(current==null)return;closeFind();LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(8),dp(6),dp(6),dp(6));findInput=new EditText(this);findInput.setSingleLine(true);findInput.setHint(L.t("Znajdź na stronie"));findInput.setTextColor(TEXT);findInput.setHintTextColor(MUTED);findInput.setTextSize(15);findInput.setPadding(dp(14),0,dp(14),0);findInput.setBackground(background(RAISED,22));findInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH|EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        findCount=label("",13,MUTED);findCount.setPadding(dp(10),0,dp(4),0);row.addView(findInput,new LinearLayout.LayoutParams(0,dp(44),1));row.addView(findCount);row.addView(action("↑",L.t("Poprzednie"),()->findStep(true)));row.addView(action("↓",L.t("Następne"),()->findStep(false)));row.addView(action("✕",L.t("Zamknij szukanie"),this::closeFind));bottom.addView(row);bottom.setVisibility(View.VISIBLE);
        try{current.session.getFinder().setDisplayFlags(GeckoSession.FINDER_DISPLAY_HIGHLIGHT_ALL);}catch(Exception ignored){}
        findInput.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence a,int b,int c,int d){}public void onTextChanged(CharSequence a,int b,int c,int d){}public void afterTextChanged(android.text.Editable e){findText(e.toString());}});
        findInput.setOnEditorActionListener((v,a,e)->{findStep(false);return true;});findInput.requestFocus();showFindKeyboard(findInput);}
    // The menu popup still owns window focus when find() runs; Android ignores keyboard requests until it comes back.
    void showFindKeyboard(EditText field){
        Runnable show=()->{if(field==findInput&&field.hasFocus())((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(field,InputMethodManager.SHOW_IMPLICIT);};
        if(field.hasWindowFocus()){field.post(show);return;}
        field.getViewTreeObserver().addOnWindowFocusChangeListener(new ViewTreeObserver.OnWindowFocusChangeListener(){@Override public void onWindowFocusChanged(boolean focused){if(!focused&&field==findInput)return;root.getViewTreeObserver().removeOnWindowFocusChangeListener(this);if(focused)field.post(show);}});
    }
    void findText(String q){if(current==null||findCount==null)return;if(q.isEmpty()){current.session.getFinder().clear();findCount.setText("");return;}current.session.getFinder().find(q,0).accept(x->{if(findInput!=null&&q.contentEquals(findInput.getText()))showFind(x);},e->{});}
    void findStep(boolean back){if(current==null||findInput==null||findInput.getText().length()==0)return;current.session.getFinder().find(null,back?GeckoSession.FINDER_FIND_BACKWARDS:0).accept(this::showFind,e->{});}
    void showFind(GeckoSession.FinderResult r){if(r==null||findCount==null)return;findCount.setText(r.total>0?r.current+" / "+r.total:"0 / 0");findCount.setTextColor(r.found?MUTED:0xffd93025);}
    void closeFind(){
        if(findInput==null)return;
        EditText field=findInput;findInput=null;findCount=null;
        if(current!=null)try{current.session.getFinder().clear();}catch(Exception ignored){}
        ((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(field.getWindowToken(),0);
        // Same as cancelAddressEdit: park focus on root so the address field does not grab it.
        if(field.hasFocus())root.requestFocus();
        bottom.setVisibility(View.GONE);bottom.removeAllViews();
    }

    // Bookmarks and history: search, open, remove one by one.
    void showLibrary(String key){boolean hist=key.equals("history");LinearLayout box=vertical();EditText filter=new EditText(this);filter.setHint(L.t(hist?"Szukaj w historii":"Szukaj w zakładkach"));filter.setSingleLine(true);filter.setTextColor(TEXT);filter.setHintTextColor(MUTED);box.addView(filter);LinearLayout rows=vertical();box.addView(rows);Dialog dialog=sheet(hist?L.t("Historia"):L.t("Zakładki"),box,0);Runnable[] fill=new Runnable[1];final String[] chosenFolder={""};TextView folderFilter=label(L.t("Wszystkie foldery")+"  ›",14,ACCENT);folderFilter.setPadding(dp(4),dp(10),dp(4),dp(10));if(!hist){box.addView(folderFilter,0);folderFilter.setOnClickListener(v->{LinkedHashSet<String> set=new LinkedHashSet<>();set.add("");for(int j=0;j<bookmarks.length();j++){JSONObject b=bookmarks.optJSONObject(j);if(b!=null&&!b.optString("folder").isEmpty()){String path="";for(String part:b.optString("folder").split("/")){if(part.isEmpty())continue;path=path.isEmpty()?part:path+"/"+part;set.add(path);}}}String[] values=set.toArray(new String[0]),labels=values.clone();labels[0]=L.t("Wszystkie foldery");new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Folder")).setItems(labels,(d,w)->{chosenFolder[0]=values[w];folderFilter.setText(labels[w]+"  ›");fill[0].run();}).show();});}
        {LinearLayout tools=horizontal();TextView imp=action(L.t("Importuj"),L.t(hist?"Importuj historię":"Importuj zakładki"),()->{dialog.dismiss();if(hist)chooseHistoryFile(false);else chooseBookmarkFile(false);});imp.setTextSize(15);TextView exp=action(L.t("Eksportuj"),L.t(hist?"Eksportuj historię":"Eksportuj zakładki"),()->{dialog.dismiss();if(hist)chooseHistoryFile(true);else chooseBookmarkFile(true);});exp.setTextSize(15);tools.addView(imp,new LinearLayout.LayoutParams(0,-2,1));tools.addView(exp,new LinearLayout.LayoutParams(0,-2,1));box.addView(tools,0);}
        fill[0]=()->{rows.removeAllViews();JSONArray list=hist?history:bookmarks;String q=filter.getText().toString().trim().toLowerCase(Locale.ROOT);int n=0;for(int i=0;i<list.length()&&(!hist||n<300);i++){JSONObject o=list.optJSONObject(i);if(o==null)continue;String url=o.optString("url"),title=o.optString("title");if(!hist&&!chosenFolder[0].isEmpty()&&!chosenFolder[0].equals(o.optString("folder"))&&!o.optString("folder").startsWith(chosenFolder[0]+"/"))continue;if(!q.isEmpty()&&!url.toLowerCase(Locale.ROOT).contains(q)&&!title.toLowerCase(Locale.ROOT).contains(q))continue;n++;
            LinearLayout row=horizontal();LinearLayout text=vertical();text.setPadding(dp(4),dp(9),dp(8),dp(9));ripple(text);TextView a=label(title.isEmpty()?url:title,15,TEXT);a.setSingleLine(true);a.setEllipsize(android.text.TextUtils.TruncateAt.END);TextView b=label(url.replaceFirst("^https?://(www\\.)?","")+(!hist&&!o.optString("folder").isEmpty()?" · "+o.optString("folder"):""),12,MUTED);b.setSingleLine(true);b.setEllipsize(android.text.TextUtils.TruncateAt.END);text.addView(a);text.addView(b);text.setOnClickListener(v->{dialog.dismiss();go(url);});
            row.addView(text,new LinearLayout.LayoutParams(0,-2,1));if(!hist)row.addView(action("⋯",L.t("Edytuj"),()->editBookmark(o,fill[0])));row.addView(action("×",L.t("Usuń ")+title,()->{removeEntry(key,url);fill[0].run();}));rows.addView(row);}
            if(n==0)rows.addView(label(q.isEmpty()?L.t("Brak pozycji."):L.t("Nic nie pasuje."),14,MUTED));};
        filter.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence a,int b,int c,int d){}public void onTextChanged(CharSequence a,int b,int c,int d){}public void afterTextChanged(android.text.Editable e){fill[0].run();}});fill[0].run();}
    void editBookmark(JSONObject item,Runnable refresh){
        LinearLayout form=vertical();form.setPadding(dp(24),dp(8),dp(24),0);EditText title=new EditText(this),folder=new EditText(this);title.setSingleLine(true);folder.setSingleLine(true);title.setHint(L.t("Nazwa zakładki"));folder.setHint(L.t("Folder / Podfolder"));title.setText(item.optString("title"));folder.setText(item.optString("folder"));title.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(512)});folder.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(512)});form.addView(title);form.addView(folder);
        new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Edytuj")).setView(form).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zapisz"),(d,w)->{try{String t=title.getText().toString().trim();item.put("title",t.isEmpty()?item.optString("url"):t);ArrayList<String> parts=new ArrayList<>();for(String part:folder.getText().toString().split("/")){if(!part.trim().isEmpty()&&parts.size()<16)parts.add(part.trim());}item.put("folder",String.join("/",parts));Vault.write(prefs,"bookmarks",bookmarks.toString());update();refresh.run();}catch(Exception ignored){}}).show();
    }
    boolean backupBusy;
    void showBackup(){if(backupBusy||!settingsReady())return;AppDialogs.choose(this,dark,L.t("Kopia zapasowa"),new String[]{L.t("Utwórz kopię zapasową"),L.t("Przywróć kopię zapasową")},-1,w->{Intent i=new Intent(w==0?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(w==0?"application/octet-stream":"*/*");if(w==0)i.putExtra(Intent.EXTRA_TITLE,"Myhrome-backup.myhb");try{startActivityForResult(i,w==0?101:102);}catch(Exception e){toast(L.t("Nie udało się otworzyć pliku."));}});}
    void backupPassword(Uri uri,boolean exp){if(backupBusy||isDestroyed()||current==null||current.priv)return;LinearLayout form=vertical();form.setPadding(dp(24),dp(8),dp(24),0);EditText p=new EditText(this),again=new EditText(this);for(EditText field:new EditText[]{p,again}){field.setSingleLine(true);field.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(128)});field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);}
        p.setHint(L.t("Hasło kopii (min. 12 znaków)"));form.addView(p);CheckBox hist=new CheckBox(this);hist.setText(L.t("Dołącz historię"));if(exp){again.setHint(L.t("Powtórz hasło"));form.addView(again);form.addView(hist);form.addView(label(L.t("Bez hasła nie odzyskasz kopii. Hasła stron nie są zapisywane."),13,MUTED));}
        AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t(exp?"Utwórz kopię zapasową":"Przywróć kopię zapasową")).setView(form).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t(exp?"Zapisz kopię":"Przywróć"),null).create();if(d.getWindow()!=null)d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.setOnShowListener(x->d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{String value=p.getText().toString();char[] pass=value.toCharArray();try{BackupCrypto.password(pass);if(exp&&!value.equals(again.getText().toString()))throw new IllegalArgumentException();}catch(Exception e){Arrays.fill(pass,'\0');p.setError(L.t("Hasło musi mieć co najmniej 12 znaków i oba pola muszą być zgodne."));return;}p.setText("");again.setText("");d.dismiss();backupWork(uri,exp,hist.isChecked(),pass);}));d.show();}
    void backupWork(Uri uri,boolean exp,boolean includeHistory,char[] pass){if(backupBusy||isDestroyed()||current==null||current.priv){Arrays.fill(pass,'\0');return;}backupBusy=true;final String snapshot;try{if(prefs.contains("bookmarks")&&Vault.read(prefs,"bookmarks",null)==null||prefs.contains("history")&&Vault.read(prefs,"history",null)==null)throw new IllegalStateException();snapshot=exp?BackupLibrary.pack(bookmarks,history,includeHistory):null;}catch(Exception e){backupBusy=false;Arrays.fill(pass,'\0');toast(L.t("Nie udało się wykonać kopii. Sprawdź hasło i plik."));return;}
        new Thread(()->{try{if(exp){byte[] data=BackupCrypto.encrypt(snapshot,pass);try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new java.io.IOException();out.write(data);}main.post(()->{backupBusy=false;if(!isDestroyed())toast(L.t("Kopia zapisana"));});}
            else{JSONObject data=BackupLibrary.unpack(BackupCrypto.decrypt(BackupCrypto.read(getContentResolver().openInputStream(uri)),pass));main.post(()->previewBackup(data));}
        }catch(Exception e){main.post(()->{backupBusy=false;if(!isDestroyed())toast(L.t("Nie udało się wykonać kopii. Sprawdź hasło i plik."));});}finally{Arrays.fill(pass,'\0');}},"Myhrome backup").start();}
    String backupSummary(String title,BackupCounts.Count c){return L.t(title)+"\n"+L.t("Do dodania")+": "+c.added+" · "+L.t("Już istnieją")+": "+c.duplicates+(c.limited>0?" · "+L.t("Poza limitem")+": "+c.limited:"");}
    void previewBackup(JSONObject data){
        if(!settingsReady()){backupBusy=false;return;}
        BackupCounts.Count[] preview=BackupLibrary.preview(bookmarks,history,data);
        String message=backupSummary("Zakładki",preview[0])+(data.has("history")?"\n\n"+backupSummary("Historia",preview[1]):"")+"\n\n"+L.t("Istniejące dane pozostaną bez zmian. Dodane zostaną brakujące wpisy w ramach limitów.");
        Dialog d=AppDialogs.message(this,dark,L.t("Przywróć kopię zapasową"),message,L.t("Przywróć"),()->{
            if(!settingsReady())return;
            if(!Arrays.equals(preview,BackupLibrary.preview(bookmarks,history,data))){toast(L.t("Dane zmieniły się podczas podglądu. Otwórz kopię ponownie."));return;}
            try{
                if(prefs.contains("bookmarks")&&Vault.read(prefs,"bookmarks",null)==null||prefs.contains("history")&&Vault.read(prefs,"history",null)==null)throw new IllegalStateException();
                JSONArray[] next=BackupLibrary.merge(bookmarks,history,data);int count=next[0].length()-bookmarks.length()+next[1].length()-history.length();
                String b=Vault.seal(next[0].toString()),hh=Vault.seal(next[1].toString());if(!b.startsWith("v1:")||!hh.startsWith("v1:")||!prefs.edit().putString("bookmarks",b).putString("history",hh).commit())throw new IllegalStateException();
                bookmarks=next[0];history=next[1];update();toast(L.t("Przywrócono wpisy: ")+count);
            }catch(Exception e){toast(L.t("Nie udało się wykonać kopii. Sprawdź hasło i plik."));}
        },L.t("Anuluj"),null);
        d.setOnDismissListener(x->backupBusy=false);
    }
    void chooseHistoryFile(boolean export){
        Intent i=new Intent(export?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(export?"application/json":"*/*");
        if(export)i.putExtra(Intent.EXTRA_TITLE,"Myhrome-history.json");
        try{startActivityForResult(i,export?100:99);}catch(Exception e){toast(L.t("Nie udało się otworzyć pliku."));}
    }
    void historyFile(Uri uri,boolean export){
        final String snapshot;try{snapshot=export?HistoryIO.serialize(history):null;}catch(Exception e){toast(L.t("Nie udało się odczytać lub zapisać historii."));return;}
        new Thread(()->{try{
            if(export){try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new java.io.IOException();out.write(snapshot.getBytes(java.nio.charset.StandardCharsets.UTF_8));}main.post(()->{if(!isDestroyed()){toast(L.t("Historia zapisana"));showLibrary("history");}});}
            else{JSONArray incoming=HistoryIO.parse(BookmarkIO.read(getContentResolver().openInputStream(uri)));main.post(()->{if(isDestroyed())return;int before=history.length();history=HistoryIO.merge(history,incoming);Vault.write(prefs,"history",history.toString());toast(L.t("Dodano wpisy historii: ")+(history.length()-before));showLibrary("history");});}
        }catch(Exception e){main.post(()->toast(L.t("Nie udało się odczytać lub zapisać historii.")));}},"Myhrome history").start();
    }
    void chooseBookmarkFile(boolean export){
        Intent i=new Intent(export?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(export?"text/html":"*/*");
        if(export)i.putExtra(Intent.EXTRA_TITLE,"Myhrome-bookmarks.html");
        try{startActivityForResult(i,export?97:96);}catch(Exception e){toast(L.t("Nie udało się otworzyć pliku."));}
    }
    void bookmarkFile(Uri uri,boolean export){
        final String snapshot=export?BookmarkIO.serialize(bookmarks):null;
        new Thread(()->{try{
            if(export){try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new java.io.IOException();out.write(snapshot.getBytes(java.nio.charset.StandardCharsets.UTF_8));}main.post(()->{toast(L.t("Zakładki zapisane"));if(!isDestroyed())showLibrary("bookmarks");});}
            else {JSONArray incoming=BookmarkIO.parse(BookmarkIO.read(getContentResolver().openInputStream(uri)));main.post(()->{if(isDestroyed())return;int before=bookmarks.length();bookmarks=BookmarkIO.merge(bookmarks,incoming);Vault.write(prefs,"bookmarks",bookmarks.toString());update();toast(L.t("Dodano zakładki: ")+(bookmarks.length()-before));showLibrary("bookmarks");});}
        }catch(Exception e){main.post(()->toast(L.t("Nie udało się odczytać lub zapisać zakładek.")));}},"Myhrome bookmarks").start();
    }
    void removeEntry(String key,String url){JSONArray old=key.equals("history")?history:bookmarks,next=new JSONArray();for(int i=0;i<old.length();i++){JSONObject o=old.optJSONObject(i);if(o!=null&&!url.equals(o.optString("url")))next.put(o);}if(key.equals("history")){if(next.length()<old.length())AutoHistory.mark(prefs,url);history=next;}else{if(next.length()<old.length())AutoSync.mark(prefs,url,true);bookmarks=next;}Vault.write(prefs,key,next.toString());}
    void toggleBookmark(){if(current==null||!MediaRules.http(current.url))return;if(bookmarked(current.url)){removeEntry("bookmarks",current.url);toast(L.t("Usunięto z zakładek"));}else{remember(current,"bookmarks");toast(L.t("Dodano do zakładek"));}
        if(!reduceEffects())star.animate().scaleX(1.35f).scaleY(1.35f).setDuration(110).withEndAction(()->star.animate().scaleX(1).scaleY(1).setDuration(160).start()).start();update();}
    boolean bookmarked(String url){for(int i=0;i<bookmarks.length();i++){JSONObject o=bookmarks.optJSONObject(i);if(o!=null&&url.equals(o.optString("url")))return true;}return false;}
    void toggleEffects(){lowMotion=!lowMotion;prefs.edit().putBoolean("lowMotion",lowMotion).apply();if(home instanceof FrameLayout&&((FrameLayout)home).getChildCount()>0)((FrameLayout)home).getChildAt(0).invalidate();toast(lowMotion?L.t("Efekty ograniczone"):L.t("Animacje włączone"));}
    Dialog sheet(String title,View view,int height){return sheet(title,view,height,null);}
    Dialog sheet(String title,View view,int height,Runnable rename){return sheet(title,view,height,rename,null,null,null);}
    Dialog sheet(String title,View view,int height,Runnable rename,String actionGlyph,String actionLabel,Runnable actionRun){LinearLayout layout=vertical();layout.setPadding(dp(20),dp(15),dp(20),dp(24));layout.setBackground(background(PANEL,0));LinearLayout head=horizontal();head.setGravity(Gravity.CENTER_VERTICAL);head.setPadding(0,0,0,dp(12));TextView heading=label(title,20,TEXT);heading.setTypeface(null,Typeface.BOLD);head.addView(heading,new LinearLayout.LayoutParams(0,-2,1));if(rename!=null){heading.setOnClickListener(v->rename.run());UiMotion.press(heading,.98f);head.addView(barIcon("edit",L.t("Zmień nazwę grupy"),rename),new LinearLayout.LayoutParams(dp(44),dp(44)));}if(actionRun!=null)head.addView(barIcon(actionGlyph,actionLabel,actionRun),new LinearLayout.LayoutParams(dp(44),dp(44)));ImageView close=new ImageView(this);close.setImageDrawable(new Glyph("close",TEXT,dp(22)));close.setScaleType(ImageView.ScaleType.CENTER);close.setContentDescription(L.t("Zamknij"));close.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24)));head.addView(close,new LinearLayout.LayoutParams(dp(44),dp(44)));layout.addView(head);ScrollView scroll=new ScrollView(this);if(view instanceof GeckoView)layout.addView(view,new LinearLayout.LayoutParams(-1,height));else{scroll.setFillViewport(true);scroll.addView(view);layout.addView(scroll,new LinearLayout.LayoutParams(-1,-2));}Dialog dialog=new Dialog(this);close.setOnClickListener(x->dialog.dismiss());UiMotion.press(close,.92f);dialog.setContentView(layout);Window window=dialog.getWindow();if(window!=null){window.setBackgroundDrawableResource(android.R.color.transparent);window.setGravity(Gravity.BOTTOM);window.setDimAmount(.45f);window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);window.setLayout(-1,-2);UiMotion.window(this,window,true);}dialog.show();if(window!=null)window.setLayout(-1,-2);return dialog;}
    final GeckoSession.PromptDelegate prompts=new GeckoSession.PromptDelegate(){
        @Override public GeckoResult<PromptResponse> onAlertPrompt(GeckoSession session,AlertPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setPositiveButton("OK",(d,i)->result.complete(prompt.dismiss())).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onButtonPrompt(GeckoSession session,ButtonPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setPositiveButton("OK",(d,i)->result.complete(prompt.confirm(ButtonPrompt.Type.POSITIVE))).setNegativeButton(L.t("Anuluj"),(d,i)->result.complete(prompt.confirm(ButtonPrompt.Type.NEGATIVE))).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onTextPrompt(GeckoSession session,TextPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();EditText value=new EditText(MainActivity.this);value.setText(prompt.defaultValue);new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setView(value).setPositiveButton("OK",(d,i)->result.complete(prompt.confirm(value.getText().toString()))).setNegativeButton(L.t("Anuluj"),(d,i)->result.complete(prompt.dismiss())).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onFilePrompt(GeckoSession session,FilePrompt prompt){if(fileResult!=null)return GeckoResult.fromValue(prompt.dismiss());filePrompt=prompt;fileResult=new GeckoResult<>();Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");if(prompt.mimeTypes!=null&&prompt.mimeTypes.length>0)choose.putExtra(Intent.EXTRA_MIME_TYPES,prompt.mimeTypes);choose.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,prompt.type==FilePrompt.Type.MULTIPLE);try{startActivityForResult(choose,90);}catch(Exception error){GeckoResult<PromptResponse> result=fileResult;fileResult=null;filePrompt=null;result.complete(prompt.dismiss());return result;}return fileResult;}
        @Override public GeckoResult<PromptResponse> onLoginSave(GeckoSession session,AutocompleteRequest<Autocomplete.LoginSaveOption> request){if(request.options==null||request.options.length==0||privateSession(session))return GeckoResult.fromValue(request.dismiss());Autocomplete.LoginSaveOption option=request.options[0];Autocomplete.LoginEntry e=option.value;String host=hostOf(e.origin);
            if(prefs.getStringSet("neverSave",new HashSet<>()).contains(host))return GeckoResult.fromValue(request.dismiss());GeckoResult<PromptResponse> result=new GeckoResult<>();boolean update=findLogin(e)>=0;
            AlertDialog dialog=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(update?L.t("Zaktualizować hasło?"):L.t("Zapisać hasło?")).setMessage(host+(e.username!=null&&!e.username.isEmpty()?"\n"+e.username:"")).setPositiveButton(update?L.t("Zaktualizuj"):L.t("Zapisz"),(d,w)->finish(result,request.confirm(option))).setNegativeButton(L.t("Nie teraz"),(d,w)->finish(result,request.dismiss())).setNeutralButton(L.t("Nigdy tutaj"),(d,w)->{HashSet<String> never=new HashSet<>(prefs.getStringSet("neverSave",new HashSet<>()));never.add(host);prefs.edit().putStringSet("neverSave",never).apply();finish(result,request.dismiss());}).create();dialog.setOnCancelListener(d->finish(result,request.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onLoginSelect(GeckoSession session,AutocompleteRequest<Autocomplete.LoginSelectOption> request){if(request.options==null||request.options.length==0||privateSession(session))return GeckoResult.fromValue(request.dismiss());GeckoResult<PromptResponse> result=new GeckoResult<>();String[] names=new String[request.options.length];for(int i=0;i<names.length;i++){String u=request.options[i].value.username;names[i]=u==null||u.isEmpty()?L.t("(bez nazwy użytkownika)"):u;}
            AlertDialog dialog=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Zaloguj jako")).setItems(names,(d,i)->finish(result,request.confirm(request.options[i]))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,request.dismiss())).create();dialog.setOnCancelListener(d->finish(result,request.dismiss()));dialog.show();return result;}
        // <select>: single, multiple and menu lists, option groups as headers
        @Override public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession session,ChoicePrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();ArrayList<ChoicePrompt.Choice> flat=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();flatten(prompt.choices,flat,labels,"");
            if(flat.isEmpty())return GeckoResult.fromValue(prompt.dismiss());String[] items=labels.toArray(new String[0]);AlertDialog.Builder b=new AppAlert.Builder(MainActivity.this,dialogTheme());if(prompt.title!=null&&!prompt.title.isEmpty())b.setTitle(prompt.title);
            if(prompt.type==ChoicePrompt.Type.MULTIPLE){boolean[] checked=new boolean[flat.size()];for(int i=0;i<checked.length;i++)checked[i]=flat.get(i).selected;b.setMultiChoiceItems(items,checked,(d,i,c)->checked[i]=c);b.setPositiveButton("OK",(d,w)->{ArrayList<String> ids=new ArrayList<>();for(int i=0;i<checked.length;i++){ChoicePrompt.Choice c=flat.get(i);if(checked[i]&&!c.disabled&&c.items==null)ids.add(c.id);}finish(result,prompt.confirm(ids.toArray(new String[0])));});b.setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss()));}
            else{int at=-1;for(int i=0;i<flat.size();i++)if(flat.get(i).selected&&flat.get(i).items==null)at=i;b.setSingleChoiceItems(items,at,(d,i)->{ChoicePrompt.Choice c=flat.get(i);if(c.disabled||c.items!=null)return;d.dismiss();finish(result,prompt.confirm(c));});}
            AlertDialog dialog=b.create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onDateTimePrompt(GeckoSession session,DateTimePrompt prompt){return dateTime(prompt);}
        @Override public GeckoResult<PromptResponse> onColorPrompt(GeckoSession session,ColorPrompt prompt){return color(prompt);}
        @Override public GeckoResult<PromptResponse> onAuthPrompt(GeckoSession session,AuthPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();boolean onlyPassword=(prompt.authOptions.flags&AuthPrompt.AuthOptions.Flags.ONLY_PASSWORD)!=0;LinearLayout box=vertical();box.setPadding(dp(22),dp(6),dp(22),0);
            EditText user=new EditText(MainActivity.this);user.setHint(L.t("Użytkownik"));user.setSingleLine(true);if(prompt.authOptions.username!=null)user.setText(prompt.authOptions.username);EditText pass=new EditText(MainActivity.this);pass.setHint(L.t("Hasło"));pass.setSingleLine(true);pass.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);if(!onlyPassword)box.addView(user);box.addView(pass);
            AlertDialog dialog=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title!=null&&!prompt.title.isEmpty()?prompt.title:L.t("Logowanie")).setMessage(prompt.message).setView(box).setPositiveButton(L.t("Zaloguj"),(d,w)->finish(result,onlyPassword?prompt.confirm(pass.getText().toString()):prompt.confirm(user.getText().toString(),pass.getText().toString()))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss())).create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onSharePrompt(GeckoSession session,SharePrompt prompt){StringBuilder text=new StringBuilder();if(prompt.text!=null&&!prompt.text.isEmpty())text.append(prompt.text);if(prompt.uri!=null&&!prompt.uri.isEmpty()){if(text.length()>0)text.append("\n");text.append(prompt.uri);}share(prompt.title,text.toString());return GeckoResult.fromValue(prompt.confirm(SharePrompt.Result.SUCCESS));}
        @Override public GeckoResult<PromptResponse> onBeforeUnloadPrompt(GeckoSession session,BeforeUnloadPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();AlertDialog dialog=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Opuścić stronę?")).setMessage(L.t("Wprowadzone zmiany mogą nie zostać zapisane.")).setPositiveButton(L.t("Opuść"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.ALLOW))).setNegativeButton(L.t("Zostań"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.DENY))).create();dialog.setOnCancelListener(d->finish(result,prompt.confirm(AllowOrDeny.DENY)));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onRepostConfirmPrompt(GeckoSession session,RepostConfirmPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();AlertDialog dialog=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Wysłać formularz ponownie?")).setMessage(L.t("Strona może powtórzyć wcześniejszą operację, na przykład płatność.")).setPositiveButton(L.t("Wyślij"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.ALLOW))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.DENY))).create();dialog.setOnCancelListener(d->finish(result,prompt.confirm(AllowOrDeny.DENY)));dialog.show();return result;}
    };
    static void finish(GeckoResult<GeckoSession.PromptDelegate.PromptResponse> r,GeckoSession.PromptDelegate.PromptResponse v){try{r.complete(v);}catch(Exception ignored){}}
    static void flatten(GeckoSession.PromptDelegate.ChoicePrompt.Choice[] list,ArrayList<GeckoSession.PromptDelegate.ChoicePrompt.Choice> flat,ArrayList<String> labels,String indent){if(list==null)return;for(GeckoSession.PromptDelegate.ChoicePrompt.Choice c:list){if(c.separator)continue;if(c.items!=null){flat.add(c);labels.add(c.label==null?"":c.label.toUpperCase(Locale.ROOT));flatten(c.items,flat,labels,indent+"    ");}else{flat.add(c);labels.add(indent+(c.label==null?"":c.label));}}}
    void share(String title,String text){try{startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT,title==null?"":title).putExtra(Intent.EXTRA_TEXT,text),L.t("Udostępnij")));}catch(Exception e){toast(L.t("Brak aplikacji do udostępniania"));}}
    // <input type=date|month|week|time|datetime-local>
    GeckoResult<GeckoSession.PromptDelegate.PromptResponse> dateTime(GeckoSession.PromptDelegate.DateTimePrompt prompt){GeckoResult<GeckoSession.PromptDelegate.PromptResponse> result=new GeckoResult<>();int type=prompt.type;String v=prompt.defaultValue==null?"":prompt.defaultValue;Calendar c=Calendar.getInstance();c.setFirstDayOfWeek(Calendar.MONDAY);c.setMinimalDaysInFirstWeek(4);
        try{java.util.regex.Matcher m=java.util.regex.Pattern.compile("(\\d{4})-(\\d{2})(?:-(\\d{2}))?").matcher(v);if(m.find()){c.set(Calendar.YEAR,Integer.parseInt(m.group(1)));c.set(Calendar.MONTH,Integer.parseInt(m.group(2))-1);if(m.group(3)!=null)c.set(Calendar.DAY_OF_MONTH,Integer.parseInt(m.group(3)));}m=java.util.regex.Pattern.compile("(\\d{4})-W(\\d{2})").matcher(v);if(m.find()){c.setWeekDate(Integer.parseInt(m.group(1)),Integer.parseInt(m.group(2)),Calendar.MONDAY);}m=java.util.regex.Pattern.compile("(\\d{2}):(\\d{2})").matcher(v);if(m.find()){c.set(Calendar.HOUR_OF_DAY,Integer.parseInt(m.group(1)));c.set(Calendar.MINUTE,Integer.parseInt(m.group(2)));}}catch(Exception ignored){}
        int theme=dark?android.R.style.Theme_Material_Dialog:android.R.style.Theme_Material_Light_Dialog;
        Runnable time=()->{TimePickerDialog t=new TimePickerDialog(this,theme,(view,h,min)->{c.set(Calendar.HOUR_OF_DAY,h);c.set(Calendar.MINUTE,min);String hm=String.format(Locale.ROOT,"%02d:%02d",h,min);finish(result,prompt.confirm(type==GeckoSession.PromptDelegate.DateTimePrompt.Type.TIME?hm:String.format(Locale.ROOT,"%04d-%02d-%02dT%s",c.get(Calendar.YEAR),c.get(Calendar.MONTH)+1,c.get(Calendar.DAY_OF_MONTH),hm)));},c.get(Calendar.HOUR_OF_DAY),c.get(Calendar.MINUTE),true);t.setOnCancelListener(d->finish(result,prompt.dismiss()));t.setButton(DialogInterface.BUTTON_NEUTRAL,L.t("Wyczyść"),(d,w)->finish(result,prompt.confirm("")));t.show();};
        if(type==GeckoSession.PromptDelegate.DateTimePrompt.Type.TIME){time.run();return result;}
        DatePickerDialog d=new DatePickerDialog(this,theme,(view,y,mo,day)->{c.set(y,mo,day);if(type==GeckoSession.PromptDelegate.DateTimePrompt.Type.DATETIME_LOCAL){time.run();return;}String out;if(type==GeckoSession.PromptDelegate.DateTimePrompt.Type.MONTH)out=String.format(Locale.ROOT,"%04d-%02d",y,mo+1);else if(type==GeckoSession.PromptDelegate.DateTimePrompt.Type.WEEK)out=String.format(Locale.ROOT,L.t("%04d-W%02d"),c.getWeekYear(),c.get(Calendar.WEEK_OF_YEAR));else out=String.format(Locale.ROOT,"%04d-%02d-%02d",y,mo+1,day);finish(result,prompt.confirm(out));},c.get(Calendar.YEAR),c.get(Calendar.MONTH),c.get(Calendar.DAY_OF_MONTH));
        try{java.text.SimpleDateFormat f=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.ROOT);if(prompt.minValue!=null&&prompt.minValue.length()>=10)d.getDatePicker().setMinDate(f.parse(prompt.minValue.substring(0,10)).getTime());if(prompt.maxValue!=null&&prompt.maxValue.length()>=10)d.getDatePicker().setMaxDate(f.parse(prompt.maxValue.substring(0,10)).getTime());}catch(Exception ignored){}
        d.setOnCancelListener(x->finish(result,prompt.dismiss()));d.setButton(DialogInterface.BUTTON_NEUTRAL,L.t("Wyczyść"),(x,w)->finish(result,prompt.confirm("")));d.show();return result;}
    // <input type=color>: a palette plus a hex field
    GeckoResult<GeckoSession.PromptDelegate.PromptResponse> color(GeckoSession.PromptDelegate.ColorPrompt prompt){GeckoResult<GeckoSession.PromptDelegate.PromptResponse> result=new GeckoResult<>();int[] palette={0xff000000,0xff5f6368,0xff9aa0a6,0xffffffff,0xffd93025,0xffe8710a,0xfff9ab00,0xff1e8e3e,0xff12b5cb,0xff1a73e8,0xff9334e6,0xffe52592,0xff8d6e63,0xfff28b82,0xfffdd663,0xff81c995,0xff78d9ec,0xff8ab4f8,0xffc58af9,0xffff8bcb};
        LinearLayout box=vertical();box.setPadding(dp(18),dp(8),dp(18),0);GridLayout grid=new GridLayout(this);grid.setColumnCount(5);EditText hex=new EditText(this);hex.setSingleLine(true);hex.setText(prompt.defaultValue==null?"#000000":prompt.defaultValue);
        for(int col:palette){View sw=new View(this);GradientDrawable g=new GradientDrawable();g.setColor(col);g.setCornerRadius(dp(10));g.setStroke(dp(1),MUTED);sw.setBackground(g);GridLayout.LayoutParams lp=new GridLayout.LayoutParams();lp.width=dp(44);lp.height=dp(44);lp.setMargins(dp(5),dp(5),dp(5),dp(5));sw.setOnClickListener(v->hex.setText(String.format(Locale.ROOT,"#%06x",col&0xffffff)));grid.addView(sw,lp);}
        box.addView(grid);box.addView(hex);AlertDialog dialog=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Kolor")).setView(box).setPositiveButton("OK",(d,w)->{String h=hex.getText().toString().trim();if(!h.startsWith("#"))h="#"+h;finish(result,h.matches("#[0-9a-fA-F]{6}")?prompt.confirm(h.toLowerCase(Locale.ROOT)):prompt.dismiss());}).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss())).create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==104){finishOfflinePdf(result,data);return;}if(request==103){if(result==RESULT_OK&&data!=null){String raw=data.getStringExtra("SCAN_RESULT");PairQR.Invite invite=PairQR.parse(raw);if(invite==null){toast(L.t("Nieprawidłowy kod Myhrome."));return;}pendingQRScan=invite;if(updateResumed)main.post(this::finishQRScan);}return;}if(request==101||request==102){if(result==RESULT_OK&&data!=null&&data.getData()!=null){Uri uri=data.getData();main.post(()->strictFormAuth(L.t("Kopia zapasowa"),()->backupPassword(uri,request==101)));}return;}if(request>=20000&&request<=59999){finishWebAuthn(request,result,data);return;}if(request==99||request==100){if(result==RESULT_OK&&data!=null&&data.getData()!=null)historyFile(data.getData(),request==100);return;}if(request==98){if(result==RESULT_OK&&data!=null&&data.getData()!=null)importPasswordCSV(data.getData());return;}if(request==96||request==97){if(result==RESULT_OK&&data!=null&&data.getData()!=null)bookmarkFile(data.getData(),request==97);return;}if(request==95){if(result==RESULT_OK&&pendingDelete!=null){forgetDownload(pendingDelete.toString());toast(L.t("Usunięto plik"));showDownloads();}pendingDelete=null;return;}if(request==94){pendingCapture=false;if(result==RESULT_OK&&data!=null&&captureTab==current)startForegroundService(new Intent(this,CaptureService.class).putExtra("grant",data).putExtra("audio",audioCapture));return;}if(request==91){Tab t=notePick;notePick=null;if(t==null||!tabs.contains(t))return;ArrayList<Uri> uris=new ArrayList<>();if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount()&&i<20;i++)uris.add(data.getClipData().getItemAt(i).getUri());}else if(data.getData()!=null)uris.add(data.getData());}if(uris.isEmpty())return;
            // pictures from the gallery are read and scaled here, then put into the note one by one
            try{JSONObject w=new JSONObject();w.put("type","note-picking");w.put("count",uris.size());toPorts(t,w);}catch(Exception ignored){}
            SyncHub.thread("note-pick",()->{int ok=0;for(Uri u:uris){String src=null;try(java.io.InputStream in=getContentResolver().openInputStream(u)){if(in!=null){java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();byte[] b=new byte[65536];int n;while((n=in.read(b))>0){out.write(b,0,n);if(out.size()>60*1024*1024)break;}if(out.size()<=60*1024*1024)src=jpegData(out.toByteArray());}}catch(Throwable ignored){}if(src!=null){ok++;String s1=src;main.post(()->{try{JSONObject m=new JSONObject();m.put("type","note-insert");m.put("src",s1);toPorts(t,m);}catch(Exception ignored){}});}}
                int done=ok;main.post(()->{try{JSONObject m=new JSONObject();m.put("type","note-picked");m.put("ok",done);m.put("count",uris.size());toPorts(t,m);}catch(Exception ignored){}});});return;}
        if(request==90&&fileResult!=null&&filePrompt!=null){GeckoResult<GeckoSession.PromptDelegate.PromptResponse> pending=fileResult;GeckoSession.PromptDelegate.FilePrompt prompt=filePrompt;fileResult=null;filePrompt=null;if(result==RESULT_OK&&data!=null){ArrayList<Uri> uris=new ArrayList<>();if(data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount()&&i<30;i++)uris.add(data.getClipData().getItemAt(i).getUri());}else if(data.getData()!=null)uris.add(data.getData());if(!uris.isEmpty()){pending.complete(prompt.confirm(this,uris.toArray(new Uri[0])));return;}}pending.complete(prompt.dismiss());}}
    void changeUiLanguage(Dialog parent){
        if(isDestroyed()||isFinishing())return;
        if(suggest!=null)suggest.dismiss();if(address.hasFocus())cancelAddressEdit();stopAddressMotion();
        L.init(this);
        // Keep the original GeckoView, its surface, sessions, scroll position, and in-flight downloads.
        // Language is chrome-only; the current document must not be reloaded.
        BrowserRuntime.call(runtime.getSettings(),"setLocales",L.locales(),String[].class);
        for(Tab t:tabs){
            if(t.note!=null)t.title=L.t("Notatka");else if(t.url.isEmpty()||"about:blank".equals(t.url))t.title=L.t("Nowa karta");
            for(WebExtension.Port port:new ArrayList<>(t.ports))try{port.postMessage(new JSONObject().put("type","ui-language").put("lang",L.english()?"en":"pl"));}catch(Exception ignored){}
        }
        if(parent!=null)parent.dismiss();settingsDialog=null;
        if(address!=null)address.setOnFocusChangeListener(null);if(top!=null)root.removeView(top);top=horizontal();top.setBackgroundColor(PANEL);root.addView(top,0);
        buildAddressChrome();root.requestFocus();update();saveTabs();
        showSettings();
    }
    // ---- notepad tabs ----
    String noteUrl(String id){if(bridge==null)return null;String base=bridge.metaData.baseUrl;if(base.endsWith("/"))base=base.substring(0,base.length()-1);return base+"/note/note.html#"+id;}
    Tab openNote(String id){Tab t=createTab(true);t.note=id;t.title=L.t("Notatka");String u=noteUrl(id);if(u!=null){t.url=u;navigate(t,u);}select(t);return t;}
    Tab newNote(String html){if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return null;}String id=UUID.randomUUID().toString().replace("-","").substring(0,16);try{notes.put(id,html==null?"":html);}catch(Exception ignored){}saveNotes();return openNote(id);}
    void saveNotes(){if(prefs==null)return;Vault.write(prefs,"notes",notes.toString());}
    void endTab(Tab t){t.thumbRequest++;t.thumbPending=false;if(!t.priv)previewStore.deleteAsync(t.previewId);dropPreview(t);if(t.sync!=null){SyncHub.Link l=t.sync;t.sync=null;l.close(true);}if(t.note!=null){notes.remove(t.note);saveNotes();}}
    Tab gestureMediaTab;
    void mediaScrollGesture(boolean active){Tab owner=active?current:gestureMediaTab;if(active)gestureMediaTab=owner;else gestureMediaTab=null;if(owner!=null)try{toPorts(owner,new JSONObject().put("type","scroll-gesture").put("active",active));}catch(Exception ignored){}}
    void toPorts(Tab t,JSONObject m){for(WebExtension.Port p:new ArrayList<>(t.ports))try{p.postMessage(m);}catch(Exception ignored){}}
    // ---- tab sync over the local network ----
    String deviceId(){String id=prefs.getString("deviceId",null);if(id==null){id=UUID.randomUUID().toString();prefs.edit().putString("deviceId",id).apply();}return id;}
    boolean libraryBusy;JSONObject pendingLibraryOffer;int autoOffset;
    final Runnable autoTick=new Runnable(){public void run(){if(isDestroyed()||!updateResumed)return;try{autoExchange();}finally{scheduleAutoSync();}}};
    boolean autoReady(){return libraryReady()&&hasWindowFocus()&&current!=null&&!current.priv;}
    boolean autoEnabled(JSONObject c){return AutoHistory.valid(c)?AutoHistory.enabled(prefs):AutoSync.valid(c)&&prefs.getBoolean("autoSync",false)&&!prefs.getBoolean("autoSyncUnsafe",false);}
    boolean autoAllowed(SyncHub.Peer peer,JSONObject c){try{return autoReady()&&autoEnabled(c)&&Pairing.autoAllows(Pairing.get(prefs,peer.id),c);}catch(Exception e){return false;}}
    JSONObject autoPayload(JSONObject c)throws Exception{return AutoHistory.valid(c)?AutoHistory.payload(prefs,history,c):LibrarySync.payload(bookmarks,history,c);}
    final BookmarkConflicts bookmarkConflicts=new BookmarkConflicts();
    void applyAuto(JSONObject data,JSONObject c,SyncHub.Peer peer)throws Exception{boolean hist=AutoHistory.valid(c);String key=hist?"history":"bookmarks";JSONArray old=hist?history:bookmarks;if(prefs.contains(key)&&Vault.read(prefs,key,null)==null)throw new IllegalStateException();JSONArray next=hist?AutoHistory.merge(prefs,old,data):AutoSync.merge(prefs,old,data);if(next.length()==old.length()){if(!hist)bookmarkConflicts.observe(bookmarks,data,AutoSync.read(prefs),peer.id,peer.name,bookmarkDecisionSnapshot());recordSyncReceived(peer,c);return;}String sealed=Vault.seal(next.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString(key,sealed).commit())throw new IllegalStateException();if(hist)history=next;else{bookmarks=next;bookmarkConflicts.observe(bookmarks,data,AutoSync.read(prefs),peer.id,peer.name,bookmarkDecisionSnapshot());}recordSyncReceived(peer,c);update();}
    void recordSyncReceived(SyncHub.Peer peer,JSONObject c){try{SyncStatus.received(prefs,Pairing.get(prefs,peer.id),c);}catch(Exception ignored){}}
    void autoExchange(){autoExchange(null,null);}
    void autoExchange(String requestedId,String requestedKind){boolean manual=requestedId!=null;if(libraryBusy||!autoReady()){if(manual)toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));return;}try{JSONObject[] scopes={AutoSync.scope(),AutoHistory.scope()};JSONArray pairs=Pairing.read(prefs);String me=deviceId();boolean eligible=false;for(int i=0;i<pairs.length();i++){JSONObject p=pairs.getJSONObject(i);for(JSONObject c:scopes)if((manual?requestedId.equals(p.optString("id"))&&requestedKind.equals(c.optString("kind")):me.compareTo(p.optString("id"))<0)&&autoEnabled(c)&&Pairing.autoAllows(p,c))eligible=true;}if(!eligible){if(manual)toast(L.t("Włącz synchronizację na obu urządzeniach."));return;}libraryBusy=true;
        syncHub.scan((devices,error)->main.post(()->{try{if(!autoReady()||error!=null||devices==null){libraryBusy=false;if(manual)toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));return;}ArrayList<SyncHub.Device> found=new ArrayList<>(devices);found.sort((x,y)->x.id.compareTo(y.id));ArrayList<SyncHub.Device> targets=new ArrayList<>();ArrayList<JSONObject> selected=new ArrayList<>(),saved=new ArrayList<>();
            for(SyncHub.Device d:found)if(manual?requestedId.equals(d.id):me.compareTo(d.id)<0){JSONObject p=Pairing.get(prefs,d.id);for(JSONObject c:scopes)if((!manual||requestedKind.equals(c.optString("kind")))&&autoEnabled(c)&&Pairing.autoAllows(p,c)){targets.add(d);selected.add(c);saved.add(p);}}
            if(targets.isEmpty()){libraryBusy=false;if(manual)toast(L.t("Nie znaleziono dostępnego urządzenia."));return;}int i=Math.floorMod(autoOffset++,targets.size());sendAuto(targets.get(i),selected.get(i),saved.get(i),manual);}catch(Exception e){libraryBusy=false;if(manual)toast(L.t("Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));}}));
    }catch(Exception e){libraryBusy=false;if(manual)toast(L.t("Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));}}
    void sendAuto(SyncHub.Device device,JSONObject c,JSONObject saved,boolean manual){syncHub.offer(device,c,(link,answer)->main.post(()->answer.accept(device.id.equals(link.peer.id)&&autoAllowed(link.peer,c))),(link,error)->main.post(()->{if(link==null||!autoAllowed(link.peer,c)){if(link!=null)link.close(true);libraryBusy=false;if(manual)toast(L.t("Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));return;}boolean[] authorized={false},done={false},success={false};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;try{if(!autoAllowed(link.peer,c))throw new IllegalStateException();if(!authorized[0]){if(!"library-auth-ok".equals(msg.optString("t"))||!Pairing.verify(msg.optString("proof"),link.pairProof(saved.optString("secret"),"receiver",c)))throw new IllegalStateException();authorized[0]=true;link.send(autoPayload(c));return;}if(!"library-auto-return".equals(msg.optString("t")))throw new IllegalStateException();applyAuto(msg.getJSONObject("data"),c,link.peer);done[0]=true;success[0]=true;link.close(true);}catch(Exception e){done[0]=true;link.close(true);}});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(manual)toast(L.t(success[0]?"Synchronizacja zakończona na tym urządzeniu.":"Nie udało się zsynchronizować. Sprawdź ustawienia na obu urządzeniach."));});}});main.postDelayed(timeout,30000);try{link.send(new JSONObject().put("t","library-auth").put("proof",link.pairProof(saved.optString("secret"),"sender",c)));}catch(Exception e){link.close(true);}}));}
    void receiveAuto(SyncHub.Link link,JSONObject c){if(!autoAllowed(link.peer,c)){libraryBusy=false;link.close(true);return;}boolean[] authorized={false},done={false};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;try{if(!autoAllowed(link.peer,c))throw new IllegalStateException();JSONObject saved=Pairing.get(prefs,link.peer.id);if(!authorized[0]){if(!"library-auth".equals(msg.optString("t"))||!Pairing.verify(msg.optString("proof"),link.pairProof(saved.optString("secret"),"sender",c)))throw new IllegalStateException();authorized[0]=true;link.send(new JSONObject().put("t","library-auth-ok").put("proof",link.pairProof(saved.optString("secret"),"receiver",c)));return;}if(!"library-data".equals(msg.optString("t")))throw new IllegalStateException();done[0]=true;applyAuto(msg,c,link.peer);link.send(new JSONObject().put("t","library-auto-return").put("data",autoPayload(c)));link.close(true);}catch(Exception e){done[0]=true;link.close(true);}});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;});}});main.postDelayed(timeout,30000);}

    void managePairs(){if(libraryBusy||!settingsReady())return;try{JSONArray rows=Pairing.read(prefs);if(rows.length()==0){toast(L.t("Brak sparowanych urządzeń"));return;}String[] labels=new String[rows.length()];for(int i=0;i<labels.length;i++){JSONObject p=rows.getJSONObject(i);labels[i]=p.optString("name")+" · "+deviceDescription(p);}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Sparowane urządzenia")).setItems(labels,(d,w)->{JSONObject p=rows.optJSONObject(w);if(p!=null)editPairScope(p.optString("id"),p.optString("secret"));}).setNegativeButton(L.t("Zamknij"),null).show();}catch(Exception e){toast(L.t("Nie udało się odczytać parowania."));}}
    void editPairScope(String id,String secret){if(libraryBusy||!settingsReady())return;try{JSONObject p=Pairing.get(prefs,id);if(p==null||!secret.equals(p.optString("secret")))return;LinearLayout form=vertical();form.setPadding(dp(24),dp(10),dp(24),dp(10));form.addView(label(L.t("Kliknij kategorię, aby włączyć lub wstrzymać wymianę automatyczną i na żądanie. Karty i notatki oraz ręczny transfer pozostają bez zmian."),14,TEXT));CheckBox b=new CheckBox(this),h=new CheckBox(this);b.setText(L.t("Zakładki"));h.setText(L.t("Historia"));b.setChecked(Pairing.autoBookmarks(p));h.setChecked(Pairing.autoHistory(p));b.setEnabled(p.optBoolean("bookmarks"));h.setEnabled(p.optBoolean("history"));form.addView(b);form.addView(h);new AppAlert.Builder(this,dialogTheme()).setTitle(p.optString("name")).setView(form).setNegativeButton(L.t("Anuluj"),null).setNeutralButton(L.t("Usuń parowanie"),(d,w)->new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Usunąć parowanie?")).setMessage(p.optString("name")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Usuń"),(x,z)->{if(libraryBusy||!settingsReady())return;try{JSONObject current=Pairing.get(prefs,id);if(current!=null&&secret.equals(current.optString("secret"))){Pairing.remove(prefs,id);revokeLive(id);toast(L.t("Usunięto parowanie"));}}catch(Exception ignored){}}).show()).setPositiveButton(L.t("Zapisz"),(d,w)->{if(libraryBusy||!settingsReady())return;try{Pairing.setAuto(prefs,id,secret,b.isChecked(),h.isChecked());}catch(Exception e){toast(L.t("Nie udało się odczytać parowania."));}}).show();}catch(Exception e){toast(L.t("Nie udało się odczytać parowania."));}}
    String libraryDescription(JSONObject c){return c.optBoolean("bookmarks")&&c.optBoolean("history")?L.t("Zakładki i historia"):c.optBoolean("bookmarks")?L.t("Zakładki"):c.optBoolean("history")?L.t("Historia"):"";}
    String deviceDescription(JSONObject c){String lib=libraryDescription(c);return L.t("Karty i notatki")+(lib.isEmpty()?"":" + "+lib);}
    boolean libraryReady(){return !isDestroyed()&&!isFinishing()&&updateResumed&&lockCover==null&&!authenticating;}
    void verifyLibrary(SyncHub.Peer peer,String code,JSONObject c,boolean receive,SyncHub.Answer answer){
        if(!libraryReady()){answer.accept(false);return;}boolean[] done={false};
        AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Myhrome Sync")).setMessage(code+"\n\n"+L.t(receive?"Odbierz dane od ":"Wyślij dane do ")+peer.name+"\n"+libraryDescription(c)+(Pairing.PAIR.equals(c.optString("kind"))?"\n"+L.t("Zapamiętaj urządzenie i zezwól na kolejne transfery tych danych."):"")+"\n\n"+L.t("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny.")).setNegativeButton(L.t("Anuluj"),(x,w)->{done[0]=true;answer.accept(false);}).setPositiveButton(L.t("Kod jest zgodny"),(x,w)->{done[0]=true;answer.accept(libraryReady());}).create();
        d.setOnDismissListener(x->{if(!done[0]){done[0]=true;answer.accept(false);}});d.show();
    }
    JSONArray bookmarkDecisionSnapshot(){try{return BookmarkConflicts.decisions(prefs);}catch(Exception e){return new JSONArray();}}
    boolean conflictAllowed(String id){try{return settingsReady()&&autoEnabled(AutoSync.scope())&&Pairing.autoAllows(Pairing.get(prefs,id),AutoSync.scope());}catch(Exception e){return false;}}
    ArrayList<BookmarkConflicts.Conflict> visibleConflicts(){ArrayList<BookmarkConflicts.Conflict> rows=bookmarkConflicts.list(bookmarks);rows.removeIf(c->!conflictAllowed(c.peer));return rows;}
    void showBookmarkConflicts(){showBookmarkConflicts(null);}
    void showBookmarkConflicts(String peerId){if(!settingsReady()||libraryBusy)return;ArrayList<BookmarkConflicts.Conflict> rows=visibleConflicts();if(peerId!=null)rows.removeIf(c->!peerId.equals(c.peer));if(rows.isEmpty()){toast(L.t("Brak konfliktów zakładek"));return;}String[] labels=new String[rows.size()];for(int i=0;i<labels.length;i++){BookmarkConflicts.Conflict c=rows.get(i);labels[i]=c.title+" · "+c.name;}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Konflikty zakładek")).setItems(labels,(d,w)->compareBookmarkConflict(rows.get(w))).setNegativeButton(L.t("Zamknij"),null).show();}
    void compareBookmarkConflict(BookmarkConflicts.Conflict c){if(!conflictAllowed(c.peer)||!bookmarkConflicts.current(c,bookmarks))return;String local=c.title+"\n"+L.t("Folder")+": "+(c.folder.isEmpty()?L.t("Bez folderu"):c.folder),remote=c.remoteTitle+"\n"+L.t("Folder")+": "+(c.remoteFolder.isEmpty()?L.t("Bez folderu"):c.remoteFolder);new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Konflikty zakładek")).setMessage(c.url+"\n\n"+L.t("Na tym urządzeniu")+"\n"+local+"\n\n"+c.name+"\n"+remote).setNegativeButton(L.t("Anuluj"),null).setNeutralButton(L.t("Zachowaj lokalną"),(d,w)->{if(!conflictAllowed(c.peer)||!bookmarkConflicts.current(c,bookmarks))return;try{if(BookmarkConflicts.remember(prefs,c))bookmarkConflicts.dismiss(c);}catch(Exception ignored){}}).setPositiveButton(L.t("Użyj wersji z urządzenia"),(d,w)->{if(!conflictAllowed(c.peer))return;try{if(prefs.contains("bookmarks")&&Vault.read(prefs,"bookmarks",null)==null)throw new IllegalStateException();JSONArray next=bookmarkConflicts.resolve(c,bookmarks);if(next==null){toast(L.t("Zakładka zmieniła się. Porównaj ponownie."));return;}String sealed=Vault.seal(next.toString());if(!sealed.startsWith("v1:")||!prefs.edit().putString("bookmarks",sealed).commit())return;bookmarks=next;bookmarkConflicts.dismiss(c);update();}catch(Exception ignored){}}).show();}
    String syncLabel(JSONObject p,JSONObject c){return p.optString("name")+" · "+libraryDescription(c)+" · "+L.t(autoEnabled(c)&&Pairing.autoAllows(p,c)?"Włączone":"Wyłączone");}
    String syncDate(JSONObject p,JSONObject c){long t=SyncStatus.last(prefs,p,c);return t>0?java.text.DateFormat.getDateTimeInstance().format(new Date(t)):L.t("Brak udanej synchronizacji");}
    void showSyncStatus(){if(!settingsReady())return;try{JSONArray pairs=Pairing.read(prefs);ArrayList<String> rows=new ArrayList<>();for(int i=0;i<pairs.length();i++){JSONObject p=pairs.getJSONObject(i);for(JSONObject c:new JSONObject[]{AutoSync.scope(),AutoHistory.scope()})if(Pairing.allows(p,c))rows.add(syncLabel(p,c)+"\n"+syncDate(p,c));}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Status urządzeń")).setMessage(L.t("Ostatnio odebrano dane")+"\n\n"+(rows.isEmpty()?L.t("Brak urządzeń z uprawnieniami do synchronizacji."):String.join("\n\n",rows))).setPositiveButton(L.t("Zamknij"),null).show();}catch(Exception e){toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));}}
    void chooseSyncNow(){if(!settingsReady()||libraryBusy){toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));return;}try{JSONArray pairs=Pairing.read(prefs);ArrayList<String> names=new ArrayList<>(),ids=new ArrayList<>(),kinds=new ArrayList<>();for(int i=0;i<pairs.length();i++){JSONObject p=pairs.getJSONObject(i);for(JSONObject c:new JSONObject[]{AutoSync.scope(),AutoHistory.scope()})if(autoEnabled(c)&&Pairing.autoAllows(p,c)){names.add(syncLabel(p,c));ids.add(p.optString("id"));kinds.add(c.optString("kind"));}}if(names.isEmpty()){toast(L.t("Włącz synchronizację na obu urządzeniach."));return;}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz urządzenie i dane")).setItems(names.toArray(new String[0]),(d,w)->{toast(L.t("Synchronizuję…"));main.postDelayed(()->autoExchange(ids.get(w),kinds.get(w)),200);}).setNegativeButton(L.t("Anuluj"),null).show();}catch(Exception e){toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));}}
    JSONObject remotePair(String id){try{JSONObject p=Pairing.get(prefs,id);return RemoteTabs.allowed(p)?p:null;}catch(Exception e){return null;}}
    boolean remotePairMatches(String id,String secret){JSONObject p=remotePair(id);return p!=null&&secret.equals(p.optString("secret"));}
    JSONArray remoteTabRows()throws Exception{JSONArray rows=new JSONArray();for(Tab t:tabs){if(t.priv||t.note!=null)continue;JSONObject x=RemoteTabs.item(t.url,t.title);if(x!=null)rows.put(x);if(rows.length()>=RemoteTabs.LIMIT)break;}return rows;}
    void requestRemoteTabs(){requestRemoteTabs(null);}
    void requestRemoteTabs(String peerId){if(libraryBusy||!settingsReady()){toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));return;}libraryBusy=true;syncHub.scan((devices,error)->main.post(()->{try{if(!settingsReady()||error!=null||devices==null)throw new IllegalStateException();ArrayList<SyncHub.Device> found=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();for(SyncHub.Device d:devices){JSONObject p=remotePair(d.id);if(p!=null&&(peerId==null||peerId.equals(d.id))){found.add(d);labels.add(p.optString("name"));}}if(found.isEmpty()){libraryBusy=false;toast(L.t("Nie znaleziono dostępnego sparowanego urządzenia."));return;}if(peerId!=null){sendRemoteTabRequest(found.get(0));return;}boolean[] picked={false};AlertDialog dialog=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Karty z innych urządzeń")).setItems(labels.toArray(new String[0]),(x,w)->{picked[0]=true;sendRemoteTabRequest(found.get(w));}).setNegativeButton(L.t("Anuluj"),null).create();dialog.setOnDismissListener(x->{if(!picked[0])libraryBusy=false;});dialog.show();}catch(Exception e){libraryBusy=false;toast(L.t("Nie udało się pobrać kart lub odmówiono dostępu."));}}));}
    void sendRemoteTabRequest(SyncHub.Device d){try{JSONObject p=remotePair(d.id);if(p==null||!settingsReady())throw new IllegalStateException();String secret=p.getString("secret");JSONObject scope=RemoteTabs.scope();syncHub.offer(d,scope,(link,answer)->main.post(()->answer.accept(settingsReady()&&d.id.equals(link.peer.id)&&remotePairMatches(d.id,secret))),(link,error)->main.post(()->{if(link==null||!settingsReady()||!remotePairMatches(d.id,secret)){if(link!=null)link.close(true);libraryBusy=false;toast(L.t("Nie udało się pobrać kart lub odmówiono dostępu."));return;}toast(L.t("Czekam na zgodę na drugim urządzeniu…"));boolean[] ok={false},done={false};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;done[0]=true;try{if(!settingsReady()||!remotePairMatches(d.id,secret)||!"remote-tabs-data".equals(msg.optString("t"))||!Pairing.verify(msg.optString("proof"),link.pairProof(secret,"receiver",scope)))throw new IllegalStateException();JSONArray rows=RemoteTabs.validate(msg.getJSONArray("rows"));ok[0]=true;showRemoteTabRows(d.id,secret,p.optString("name"),rows);}catch(Exception ignored){}finally{link.close(true);}});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(!ok[0])toast(L.t("Nie udało się pobrać kart lub odmówiono dostępu."));});}});main.postDelayed(timeout,50000);try{link.send(new JSONObject().put("t","remote-tabs-auth").put("proof",link.pairProof(secret,"sender",scope)));}catch(Exception e){link.close(true);}}));}catch(Exception e){libraryBusy=false;toast(L.t("Nie udało się pobrać kart lub odmówiono dostępu."));}}
    void showRemoteTabRows(String id,String secret,String name,JSONArray rows){if(!settingsReady()||!remotePairMatches(id,secret))return;if(rows.length()==0){toast(L.t("Brak otwartych stron do udostępnienia."));return;}long expires=SystemClock.elapsedRealtime()+120000;String[] labels=new String[rows.length()];for(int i=0;i<labels.length;i++){JSONObject t=rows.optJSONObject(i);labels[i]=t.optString("title")+"\n"+t.optString("url");}AlertDialog dialog=new AppAlert.Builder(this,dialogTheme()).setTitle(name).setItems(labels,(d,w)->{if(settingsReady()&&SystemClock.elapsedRealtime()<expires&&remotePairMatches(id,secret))newTab(rows.optJSONObject(w).optString("url"));}).setNegativeButton(L.t("Zamknij"),null).create();dialog.show();main.postDelayed(()->{if(dialog.isShowing())dialog.dismiss();},120000);}
    void receiveRemoteTabs(SyncHub.Link link,JSONObject scope){if(!settingsReady()||remotePair(link.peer.id)==null){libraryBusy=false;link.close(true);return;}boolean[] started={false},closed={false};AlertDialog[] prompt={null};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(started[0]||closed[0]||!link.id.equals(msg.optString("link")))return;started[0]=true;try{JSONObject p=remotePair(link.peer.id);if(p==null||!settingsReady()||!"remote-tabs-auth".equals(msg.optString("t"))||!Pairing.verify(msg.optString("proof"),link.pairProof(p.getString("secret"),"sender",scope)))throw new IllegalStateException();String secret=p.getString("secret");AlertDialog d=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Udostępnić otwarte karty?")).setMessage(p.optString("name")+"\n\n"+L.t("Udostępnij jednorazowo adresy i tytuły zwykłych kart. Karty prywatne i notatki nie są wysyłane.")).setNegativeButton(L.t("Odrzuć"),null).setPositiveButton(L.t("Udostępnij"),(x,w)->{try{if(!closed[0]&&!link.closed()&&settingsReady()&&remotePairMatches(link.peer.id,secret))link.send(new JSONObject().put("t","remote-tabs-data").put("proof",link.pairProof(secret,"receiver",scope)).put("rows",remoteTabRows()));}catch(Exception ignored){}finally{link.close(true);}}).create();prompt[0]=d;d.setOnDismissListener(x->link.close(true));d.show();}catch(Exception e){link.close(true);}});}public void closed(){main.post(()->{closed[0]=true;main.removeCallbacks(timeout);libraryBusy=false;if(prompt[0]!=null)prompt[0].dismiss();});}});main.postDelayed(timeout,50000);}
    String deviceSyncSummary(JSONObject p){try{ArrayList<String> active=new ArrayList<>();long last=0;for(JSONObject c:new JSONObject[]{AutoSync.scope(),AutoHistory.scope()}){if(Pairing.allows(p,c))last=Math.max(last,SyncStatus.last(prefs,p,c));if(autoEnabled(c)&&Pairing.autoAllows(p,c))active.add(libraryDescription(c));}String summary=active.isEmpty()?L.t("Brak aktywnej wymiany danych"):String.join(" · ",active);return last>0?summary+"\n"+L.t("Ostatnio odebrano dane")+": "+java.text.DateFormat.getDateTimeInstance().format(new Date(last)):summary;}catch(Exception e){return L.t("Synchronizacja niedostępna");}}
    void showSyncDevice(String id,String secret){if(!settingsReady())return;try{JSONObject p=Pairing.get(prefs,id);if(p==null||!secret.equals(p.optString("secret"))){showSyncCenter();return;}LinearLayout list=vertical();Dialog dialog=sheet(p.optString("name"),list,0);Runnable again=()->{dialog.dismiss();showSyncDevice(id,secret);};LinearLayout cards=section(list,L.t("Urządzenie"));valueRow(cards,L.t("Wróć"),null,null,dialog::dismiss);valueRow(cards,L.t("Karty z innych urządzeń"),null,null,()->main.postDelayed(()->{if(remotePairMatches(id,secret))requestRemoteTabs(id);},150));int conflicts=0;for(BookmarkConflicts.Conflict conflict:visibleConflicts())if(id.equals(conflict.peer))conflicts++;if(conflicts>0)valueRow(cards,L.t("Konflikty zakładek"),null,String.valueOf(conflicts),()->showBookmarkConflicts(id));
      LinearLayout data=section(list,L.t("Synchronizacja z tym urządzeniem"));for(JSONObject c:new JSONObject[]{AutoSync.scope(),AutoHistory.scope()}){boolean bookmarks=c.optBoolean("bookmarks");String name=libraryDescription(c);if(!Pairing.allows(p,c)){baseRow(data,name,L.t("Brak uprawnienia"));continue;}boolean local=Pairing.autoAllows(p,c);String hint=L.t("Ostatnio odebrano dane")+": "+syncDate(p,c);switchRow(data,name,hint,local,on->{try{if(libraryBusy||!settingsReady())throw new IllegalStateException();JSONObject current=Pairing.get(prefs,id);if(current==null||!secret.equals(current.optString("secret")))throw new IllegalStateException();Pairing.setAuto(prefs,id,secret,bookmarks?on:Pairing.autoBookmarks(current),bookmarks?Pairing.autoHistory(current):on);}catch(Exception e){toast(L.t("Synchronizacja niedostępna lub trwa już wymiana."));}again.run();});if(local&&autoEnabled(c))valueRow(data,L.t("Synchronizuj teraz")+" · "+name,null,null,()->main.postDelayed(()->{if(remotePairMatches(id,secret))autoExchange(id,c.optString("kind"));},200));else if(local)baseRow(data,L.t("Synchronizacja wyłączona globalnie"),null);}
      LinearLayout manage=section(list,L.t("Zarządzanie"));valueRow(manage,L.t("Usuń parowanie"),null,null,()->{confirm(L.t("Usunąć parowanie?"),p.optString("name"),L.t("Usuń"),()->{try{if(!libraryBusy&&settingsReady()&&remotePairMatches(id,secret)){Pairing.remove(prefs,id);revokeLive(id);toast(L.t("Usunięto parowanie"));}}catch(Exception e){toast(L.t("Nie udało się odczytać parowania."));}if(!remotePairMatches(id,secret))dialog.dismiss();refreshSyncCenter();});});
    }catch(Exception e){toast(L.t("Nie udało się odczytać parowania."));}}
    Dialog syncCenterDialog;Runnable syncCenterRefresh;
    void refreshSyncCenter(){if(syncCenterDialog!=null&&syncCenterDialog.isShowing()&&syncCenterRefresh!=null)syncCenterRefresh.run();}
    void showSyncCenter(){
        if(syncCenterDialog!=null&&syncCenterDialog.isShowing()){refreshSyncCenter();return;}
        LinearLayout list=vertical();Dialog dialog=sheet(L.t("Myhrome Sync"),list,0);syncCenterDialog=dialog;
        syncCenterRefresh=()->{list.removeAllViews();populateSyncCenter(list,dialog);};
        dialog.setOnDismissListener(d->{if(syncCenterDialog==dialog){syncCenterDialog=null;syncCenterRefresh=null;}});
        populateSyncCenter(list,dialog);
    }
    void populateSyncCenter(LinearLayout list,Dialog dialog){Runnable again=this::refreshSyncCenter;LinearLayout devices=section(list,L.t("Sparowane urządzenia"));
        if(!settingsReady())baseRow(devices,L.t("Synchronizacja niedostępna"),null);else try{JSONArray pairs=Pairing.read(prefs);if(pairs.length()==0)baseRow(devices,L.t("Brak sparowanych urządzeń"),null);for(int i=0;i<pairs.length();i++){JSONObject p=pairs.getJSONObject(i);String id=p.getString("id"),secret=p.getString("secret");valueRow(devices,p.optString("name"),deviceSyncSummary(p),null,()->showSyncDevice(id,secret));}}catch(Exception e){baseRow(devices,L.t("Nie udało się odczytać parowania."),null);}
        valueRow(devices,L.t("Sparuj urządzenie"),null,null,this::showPairDevice);valueRow(devices,L.t("Zeskanuj kod QR"),null,null,this::scanPairQR);valueRow(devices,L.t("Pokaż kod QR"),null,null,this::showPairQR);
        LinearLayout transfers=section(list,L.t("Transfer jednorazowy"));if(current!=null&&!current.priv)valueRow(transfers,L.t("Synchronizuj kartę"),null,null,this::showSync);
        valueRow(transfers,L.t("Wyślij zakładki lub historię"),null,null,this::showLibrarySync);valueRow(transfers,L.t("Przenieś ustawienia"),null,null,this::showSettingsTransfer);
        LinearLayout safe=section(list,L.t("Na tym urządzeniu"));
        switchRow(safe,L.t("Automatyczna synchronizacja zakładek"),null,prefs.getBoolean("autoSync",false)&&!prefs.getBoolean("autoSyncUnsafe",false),on->{if(!on){prefs.edit().putBoolean("autoSync",false).commit();return;}if(prefs.getBoolean("autoSyncUnsafe",false)){toast(L.t("Automatyczna synchronizacja niedostępna."));again.run();return;}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Automatyczna synchronizacja zakładek")).setMessage(L.t("Wymieniaj zakładki z zaufanymi urządzeniami, gdy Myhrome jest aktywne. Włącz na obu urządzeniach.")+"\n\n"+L.t("Historia i hasła nie są wysyłane. Usunięcia pozostają lokalne. Różnice nazw i folderów możesz rozwiązać w Myhrome Sync.")).setNegativeButton(L.t("Anuluj"),(d,w)->again.run()).setPositiveButton(L.t("Włącz"),(d,w)->{prefs.edit().putBoolean("autoSync",true).commit();again.run();}).setOnCancelListener(d->again.run()).show();});
        switchRow(safe,L.t("Automatyczna synchronizacja historii"),null,AutoHistory.enabled(prefs),on->{if(!on){prefs.edit().putBoolean("autoHistory",false).commit();return;}if(prefs.getBoolean("autoHistoryUnsafe",false)){toast(L.t("Automatyczna synchronizacja niedostępna."));again.run();return;}new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Automatyczna synchronizacja historii")).setMessage(L.t("Udostępniaj nowe wizyty zaufanym urządzeniom. Włącz na obu urządzeniach.")+"\n\n"+L.t("Tylko wizyty od momentu włączenia. Wyczyszczenie historii wyłącza synchronizację. Hasła nie są wysyłane.")).setNegativeButton(L.t("Anuluj"),(d,w)->again.run()).setPositiveButton(L.t("Włącz"),(d,w)->{if(!AutoHistory.enabled(prefs))prefs.edit().putBoolean("autoHistory",true).putLong("autoHistorySince",System.currentTimeMillis()).commit();again.run();}).setOnCancelListener(d->again.run()).show();});
    }
    void verifyDevice(SyncHub.Peer peer,String code,JSONObject c,SyncHub.Answer answer){if(!settingsReady()){answer.accept(false);return;}boolean[] done={false};AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Sparuj urządzenie")).setMessage(code+"\n\n"+peer.name+"\n"+deviceDescription(c)+"\n\n"+L.t("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny.")+"\n"+L.t("Karty i notatki nadal wymagają osobnej akceptacji.")).setNegativeButton(L.t("Anuluj"),(x,w)->{done[0]=true;answer.accept(false);}).setPositiveButton(L.t("Kod jest zgodny"),(x,w)->{done[0]=true;answer.accept(settingsReady());}).create();d.setOnDismissListener(x->{if(!done[0]){done[0]=true;answer.accept(false);}});d.show();}
    PairQR.Invitation qrInvitation;PairQR.Invite pendingQRScan;
    void finishQRScan(){PairQR.Invite invite=pendingQRScan;pendingQRScan=null;if(invite!=null){if(settingsReady())showPairDevice(invite);else toast(L.t("Nie udało się sparować urządzenia. Jeśli widnieje na drugim urządzeniu, usuń tam parowanie i spróbuj ponownie."));}}
    void scanPairQR(){if(libraryBusy||!settingsReady())return;try{new com.google.zxing.integration.android.IntentIntegrator(this).setRequestCode(103).setDesiredBarcodeFormats(com.google.zxing.integration.android.IntentIntegrator.QR_CODE).setPrompt(L.t("Zeskanuj kod QR")).setBeepEnabled(false).setOrientationLocked(false).initiateScan();}catch(Exception e){toast(L.t("Nie udało się uruchomić skanera."));}}
    void showPairQR(){
        if(libraryBusy||!settingsReady())return;
        LinearLayout content=vertical();
        TextView description=label(L.t("Zeskanuj kod w Myhrome na telefonie. Następnie potwierdź kod bezpieczeństwa na obu urządzeniach."),15,TEXT);
        description.setLineSpacing(dp(3),1f);content.addView(description);
        ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.FIT_CENTER);image.setContentDescription(L.t("Kod QR"));
        LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,dp(232));ip.topMargin=dp(16);ip.bottomMargin=dp(12);content.addView(image,ip);
        TextView timer=label("",13,MUTED);timer.setGravity(Gravity.CENTER);content.addView(timer);
        final PairQR.Invitation[] activeInvite={null};
        Runnable expire=()->{if(qrInvitation==activeInvite[0])qrInvitation=null;image.setImageDrawable(null);timer.setText(L.t("Kod wygasł. Wygeneruj nowy."));};
        Runnable renew=()->{
            if(libraryBusy||!settingsReady())return;
            try{
                PairQR.Invitation invite=PairQR.create(deviceId());
                com.google.zxing.common.BitMatrix matrix=new com.google.zxing.qrcode.QRCodeWriter().encode(invite.text,com.google.zxing.BarcodeFormat.QR_CODE,512,512);
                Bitmap bmp=Bitmap.createBitmap(matrix.getWidth(),matrix.getHeight(),Bitmap.Config.ARGB_8888);int[] colors=new int[matrix.getWidth()*matrix.getHeight()];
                for(int y=0;y<matrix.getHeight();y++)for(int x=0;x<matrix.getWidth();x++)colors[y*matrix.getWidth()+x]=matrix.get(x,y)?Color.BLACK:Color.WHITE;
                bmp.setPixels(colors,0,matrix.getWidth(),0,0,matrix.getWidth(),matrix.getHeight());
                qrInvitation=invite;activeInvite[0]=invite;image.setImageBitmap(bmp);timer.setText(L.t("Ważny przez 2 minuty"));
                main.removeCallbacks(expire);main.postDelayed(expire,PairQR.TTL);
            }catch(Exception e){expire.run();pairFailed();}
        };
        LinearLayout.LayoutParams bp=new LinearLayout.LayoutParams(-1,-2);bp.topMargin=dp(16);
        content.addView(AppDialogs.button(this,dark,L.t("Wygeneruj nowy kod"),true,renew),bp);
        Dialog dialog=AppDialogs.show(this,dark,L.t("Kod QR"),content,null,null,L.t("Zamknij"),null,null,null);
        dialog.setOnDismissListener(d->{main.removeCallbacks(expire);if(qrInvitation==activeInvite[0])qrInvitation=null;image.setImageDrawable(null);});
        dialog.getWindow().getDecorView().getViewTreeObserver().addOnWindowFocusChangeListener(focused->{if(focused&&qrInvitation!=activeInvite[0])expire.run();});
        renew.run();
    }
    void showPairDevice(){showPairDevice(null);}
    void showPairDevice(PairQR.Invite invite){if(libraryBusy||!settingsReady())return;new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz zakres parowania")).setItems(new String[]{L.t("Tylko karty i notatki"),L.t("Karty, notatki i zakładki"),L.t("Karty, notatki i historia"),L.t("Wszystkie powyższe")},(d,w)->{if(libraryBusy||!settingsReady())return;try{JSONObject c=new JSONObject().put("kind",Pairing.DEVICE).put("bookmarks",w==1||w==3).put("history",w==2||w==3);if(invite!=null)c.put("qrToken",invite.token);JSONArray known=Pairing.read(prefs);HashSet<String> ids=new HashSet<>();for(int i=0;i<known.length();i++)ids.add(known.getJSONObject(i).optString("id"));libraryBusy=true;
        syncHub.scan((found,error)->main.post(()->{if(!settingsReady()){libraryBusy=false;return;}ArrayList<SyncHub.Device> devices=new ArrayList<>();for(SyncHub.Device dev:found)if(Pairing.validId(dev.id)&&(invite==null||invite.id.equals(dev.id))&&!ids.contains(dev.id)&&devices.size()<30)devices.add(dev);if(devices.isEmpty()){libraryBusy=false;toast(L.t("Nie znaleziono nowych urządzeń."));return;}if(invite!=null){pairDevice(devices.get(0),c);return;}String[] labels=new String[devices.size()];for(int i=0;i<labels.length;i++)labels[i]=devices.get(i).name+" · "+devices.get(i).platform;boolean[] picked={false};AlertDialog pick=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz urządzenie")).setItems(labels,(x,i)->{picked[0]=true;pairDevice(devices.get(i),c);}).setNegativeButton(L.t("Anuluj"),null).create();pick.setOnDismissListener(x->{if(!picked[0])libraryBusy=false;});pick.show();}));
    }catch(Exception e){libraryBusy=false;pairFailed();}}).setNegativeButton(L.t("Anuluj"),null).show();}
    void pairFailed(){toast(L.t("Nie udało się sparować urządzenia. Jeśli widnieje na drugim urządzeniu, usuń tam parowanie i spróbuj ponownie."));}
    void pairDevice(SyncHub.Device device,JSONObject c){syncHub.offer(device,c,(link,answer)->main.post(()->{try{if(!device.id.equals(link.peer.id)){answer.accept(false);return;}verifyDevice(link.peer,link.verificationCode(),c,answer);}catch(Exception e){answer.accept(false);}}),(link,error)->main.post(()->{if(link==null||!settingsReady()){if(link!=null)link.close(true);libraryBusy=false;pairFailed();return;}boolean[] done={false},ok={false};Runnable timeout=()->link.close(true);
        link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;done[0]=true;try{if(!"device-pair-ack".equals(msg.optString("t"))||!settingsReady()||Pairing.get(prefs,device.id)!=null)throw new IllegalStateException();Pairing.put(prefs,link.peer,link.pairSecret(),c);ok[0]=true;toast(L.t("Urządzenie sparowane"));refreshSyncCenter();}catch(Exception ignored){}finally{link.close(true);}});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(!ok[0])pairFailed();});}});main.postDelayed(timeout,30000);try{link.send(new JSONObject().put("t","device-pair-save"));}catch(Exception e){link.close(true);}
    }));}
    void receiveDevicePair(SyncHub.Link link,JSONObject c){if(!settingsReady()||!Pairing.deviceScope(c)){libraryBusy=false;link.close(true);return;}boolean[] done={false};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;done[0]=true;try{if(!"device-pair-save".equals(msg.optString("t"))||!settingsReady()||Pairing.get(prefs,link.peer.id)!=null)throw new IllegalStateException();Pairing.put(prefs,link.peer,link.pairSecret(),c);link.send(new JSONObject().put("t","device-pair-ack"));toast(L.t("Urządzenie sparowane"));refreshSyncCenter();}catch(Exception e){try{link.send(new JSONObject().put("t","device-pair-error"));}catch(Exception ignored){}}finally{link.close(true);}});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;});}});main.postDelayed(timeout,30000);}
    void showLibrarySync(){
        if(libraryBusy||!libraryReady())return;
        new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Co chcesz wysłać?")).setItems(new String[]{L.t("Zakładki"),L.t("Historia"),L.t("Zakładki i historia")},(d,w)->{
            if(libraryBusy)return;try{JSONObject c=new JSONObject().put("kind",LibrarySync.KIND).put("bookmarks",w!=1).put("history",w!=0);libraryBusy=true;
                toast(L.t("Szukam Myhrome w tej sieci…"));syncHub.scan((devices,err)->main.post(()->{if(!libraryReady()||devices.isEmpty()){libraryBusy=false;toast(L.t("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."));return;}
                    String[] names=new String[Math.min(30,devices.size())];for(int i=0;i<names.length;i++)names[i]=devices.get(i).name+" · "+devices.get(i).platform;
                    boolean[] selected={false};AlertDialog pick=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz urządzenie")).setItems(names,(x,i)->{selected[0]=true;choosePairMode(devices.get(i),c);}).setNegativeButton(L.t("Anuluj"),null).create();pick.setOnDismissListener(x->{if(!selected[0])libraryBusy=false;});pick.show();
                }));
            }catch(Exception e){libraryBusy=false;}
        }).setNegativeButton(L.t("Anuluj"),null).show();
    }
    void choosePairMode(SyncHub.Device device,JSONObject c){try{JSONObject saved=Pairing.get(prefs,device.id);if(Pairing.allows(saved,c)){c.put("kind",Pairing.TRUSTED);sendLibrary(device,c,saved);return;}boolean[] selected={false};AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Zapamiętać urządzenie?")).setMessage(L.t("Zapamiętaj urządzenie i zezwól na kolejne transfery tych danych.")).setNegativeButton(L.t("Anuluj"),null).setNeutralButton(L.t("Tylko raz"),(x,w)->{selected[0]=true;sendLibrary(device,c,null);}).setPositiveButton(L.t("Sparuj"),(x,w)->{selected[0]=true;try{c.put("kind",Pairing.PAIR);sendLibrary(device,c,null);}catch(Exception e){libraryBusy=false;}}).create();d.setOnDismissListener(x->{if(!selected[0])libraryBusy=false;});d.show();}catch(Exception e){libraryBusy=false;toast(L.t("Nie udało się odczytać parowania."));}}
    void sendLibrary(SyncHub.Device device,JSONObject c,JSONObject saved){
        syncHub.offer(device,c,(link,answer)->main.post(()->{try{if(!device.id.equals(link.peer.id)){answer.accept(false);return;}if(Pairing.TRUSTED.equals(c.optString("kind")))answer.accept(libraryReady());else verifyLibrary(link.peer,link.verificationCode(),c,false,answer);}catch(Exception e){answer.accept(false);}}),(link,error)->main.post(()->{
            if(link==null||!libraryReady()){if(link!=null)link.close(true);libraryBusy=false;toast(L.t("Nie udało się zsynchronizować danych."));return;}
            try{JSONObject payload=LibrarySync.payload(bookmarks,history,c);final boolean[] done={false},authorized={!Pairing.TRUSTED.equals(c.optString("kind"))};Runnable timeout=()->link.close(true);
                link.listen(new SyncHub.Listener(){
                    public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;try{if(!libraryReady())throw new IllegalStateException();if("library-auth-ok".equals(msg.optString("t"))&&!authorized[0]){if(saved==null||!Pairing.verify(msg.optString("proof"),link.pairProof(saved.optString("secret"),"receiver",c)))throw new IllegalStateException();authorized[0]=true;link.send(payload);}else if("library-ack".equals(msg.optString("t"))&&authorized[0]){int n=msg.optInt("added",-1);if(n>=0&&n<=1300){if(Pairing.PAIR.equals(c.optString("kind"))){if(!msg.optBoolean("paired"))throw new IllegalStateException();Pairing.put(prefs,link.peer,link.pairSecret(),c);}done[0]=true;toast(L.t("Synchronizacja zakończona. Dodano: ")+n);link.close(true);}}else if("library-error".equals(msg.optString("t")))link.close(true);}catch(Exception e){link.close(true);}});}
                    public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(!done[0])toast(L.t("Nie udało się zsynchronizować danych."));});}
                });main.postDelayed(timeout,30000);if(authorized[0])link.send(payload);else link.send(new JSONObject().put("t","library-auth").put("proof",link.pairProof(saved.optString("secret"),"sender",c)));
            }catch(Exception e){link.close(true);libraryBusy=false;toast(L.t("Nie udało się zsynchronizować danych."));}
        }));
    }
    void receiveLibrary(SyncHub.Link link,JSONObject c){
        if(!libraryReady()||!LibrarySync.valid(c)){libraryBusy=false;link.close(true);return;}boolean[] done={false},authorized={!Pairing.TRUSTED.equals(c.optString("kind"))};Runnable timeout=()->link.close(true);
        link.listen(new SyncHub.Listener(){
            public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;if(!authorized[0]){try{JSONObject p=Pairing.get(prefs,link.peer.id);if(!libraryReady()||!"library-auth".equals(msg.optString("t"))||!Pairing.allows(p,c)||!Pairing.verify(msg.optString("proof"),link.pairProof(p.optString("secret"),"sender",c)))throw new IllegalStateException();authorized[0]=true;link.send(new JSONObject().put("t","library-auth-ok").put("proof",link.pairProof(p.optString("secret"),"receiver",c)));}catch(Exception e){done[0]=true;link.close(true);}return;}if(!"library-data".equals(msg.optString("t")))return;done[0]=true;
                try{if(!libraryReady())throw new IllegalStateException();if(prefs.contains("bookmarks")&&Vault.read(prefs,"bookmarks",null)==null||prefs.contains("history")&&Vault.read(prefs,"history",null)==null)throw new IllegalStateException();
                    JSONArray[] next=LibrarySync.merge(bookmarks,history,msg,c);int count=next[0].length()-bookmarks.length()+next[1].length()-history.length();String b=Vault.seal(next[0].toString()),h=Vault.seal(next[1].toString());if(!b.startsWith("v1:")||!h.startsWith("v1:")||!prefs.edit().putString("bookmarks",b).putString("history",h).commit())throw new IllegalStateException();
                    bookmarks=next[0];history=next[1];update();if(Pairing.PAIR.equals(c.optString("kind")))Pairing.put(prefs,link.peer,link.pairSecret(),c);link.send(new JSONObject().put("t","library-ack").put("added",count).put("paired",Pairing.PAIR.equals(c.optString("kind"))));toast(L.t("Synchronizacja zakończona. Dodano: ")+count);
                }catch(Exception e){try{link.send(new JSONObject().put("t","library-error"));}catch(Exception ignored){}}finally{link.close(true);}
            });}
            public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;});}
        });main.postDelayed(timeout,30000);
    }
    boolean settingsReady(){return libraryReady()&&current!=null&&!current.priv;}
    String settingsDescription(JSONObject p){int t=SettingsTransfer.THEMES.indexOf(p.optString("theme"));return L.t("Motyw")+": "+themeNames()[Math.max(0,t)]+"\n"+L.t("Wyszukiwarka")+": "+p.optString("engine")+"\n"+L.t("Animacje")+": "+L.t(p.optBoolean("lowMotion")?"Wyłączone":"Włączone");}
    void verifySettings(SyncHub.Peer peer,String code,boolean receive,SyncHub.Answer answer){if(!settingsReady()){answer.accept(false);return;}boolean[] done={false};AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Przenieś ustawienia")).setMessage(code+"\n\n"+L.t(receive?"Odbierz dane od ":"Wyślij dane do ")+peer.name+"\n"+L.t("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny.")).setNegativeButton(L.t("Anuluj"),(x,w)->{done[0]=true;answer.accept(false);}).setPositiveButton(L.t("Kod jest zgodny"),(x,w)->{done[0]=true;answer.accept(settingsReady());}).create();d.setOnDismissListener(x->{if(!done[0])answer.accept(false);});d.show();}
    void showSettingsTransfer(){if(libraryBusy||!settingsReady())return;try{JSONObject data=SettingsTransfer.payload(prefs.getInt("theme",0),ENGINES[engine()],lowMotion);libraryBusy=true;
        syncHub.scan((devices,error)->main.post(()->{if(!settingsReady()||devices.isEmpty()){libraryBusy=false;toast(L.t("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."));return;}String[] labels=new String[Math.min(30,devices.size())];for(int i=0;i<labels.length;i++)labels[i]=devices.get(i).name+" · "+devices.get(i).platform;boolean[] picked={false};AlertDialog d=new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Wybierz urządzenie")).setItems(labels,(x,w)->{picked[0]=true;sendSettings(devices.get(w),data);}).setNegativeButton(L.t("Anuluj"),null).create();d.setOnDismissListener(x->{if(!picked[0])libraryBusy=false;});d.show();}));
    }catch(Exception e){libraryBusy=false;toast(L.t("Nie udało się przenieść ustawień."));}}
    void sendSettings(SyncHub.Device device,JSONObject data){try{JSONObject offer=new JSONObject().put("kind",SettingsTransfer.KIND);syncHub.offer(device,offer,(link,answer)->main.post(()->{try{if(!device.id.equals(link.peer.id)){answer.accept(false);return;}verifySettings(link.peer,link.verificationCode(),false,answer);}catch(Exception e){answer.accept(false);}}),(link,error)->main.post(()->{if(link==null||!settingsReady()){if(link!=null)link.close(true);libraryBusy=false;toast(L.t("Nie udało się przenieść ustawień."));return;}boolean[] ok={false};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(!link.id.equals(msg.optString("link")))return;if("settings-ack".equals(msg.optString("t"))){ok[0]=true;toast(L.t("Ustawienia przeniesione"));link.close(true);}else if("settings-reject".equals(msg.optString("t")))link.close(true);});}public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(!ok[0])toast(L.t("Nie udało się przenieść ustawień."));});}});main.postDelayed(timeout,60000);try{link.send(new JSONObject().put("t","settings-data").put("data",data));}catch(Exception e){link.close(true);}}));}catch(Exception e){libraryBusy=false;toast(L.t("Nie udało się przenieść ustawień."));}}
    void receiveSettings(SyncHub.Link link){if(!settingsReady()){libraryBusy=false;link.close(true);return;}boolean[] received={false},closed={false};AlertDialog[] preview={null};Runnable timeout=()->link.close(true);link.listen(new SyncHub.Listener(){public void message(JSONObject msg){main.post(()->{if(received[0]||closed[0]||!link.id.equals(msg.optString("link")))return;received[0]=true;try{if(!settingsReady()||!"settings-data".equals(msg.optString("t"))||msg.toString().length()>2048)throw new IllegalArgumentException();JSONObject p=SettingsTransfer.validate(msg.getJSONObject("data"));int theme=SettingsTransfer.THEMES.indexOf(p.getString("theme")),search=Arrays.asList(ENGINES).indexOf(p.getString("engine"));boolean motion=p.getBoolean("lowMotion");if(search<0)throw new IllegalArgumentException();boolean[] applied={false};
        String[] options={L.t("Wszystkie ustawienia"),L.t("Tylko motyw"),L.t("Tylko wyszukiwarka"),L.t("Tylko animacje")};final int[] choice={0};LinearLayout form=vertical();form.setPadding(dp(24),dp(10),dp(24),dp(10));form.addView(label(settingsDescription(p)+"\n\n"+L.t("Pozostałe ustawienia pozostaną bez zmian."),14,TEXT));RadioGroup radio=new RadioGroup(MainActivity.this);for(int i=0;i<options.length;i++){RadioButton rb=new RadioButton(MainActivity.this);rb.setId(i+1);rb.setText(options[i]);radio.addView(rb);}radio.check(1);radio.setOnCheckedChangeListener((g,id)->choice[0]=id-1);form.addView(radio);AlertDialog d=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Zastosować ustawienia?")).setView(form).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zastosuj"),(x,w)->{if(closed[0]||!settingsReady())return;try{SharedPreferences.Editor editor=prefs.edit();int mask=SettingsTransfer.selection(choice[0]+1);if((mask&1)!=0)editor.putInt("theme",theme);if((mask&2)!=0)editor.putInt("searchEngine",search);if((mask&4)!=0)editor.putBoolean("lowMotion",motion);if(!editor.commit())throw new IllegalStateException();if((mask&4)!=0)lowMotion=motion;applyBrowsingPrefs();applied[0]=true;link.send(new JSONObject().put("t","settings-ack"));toast(L.t("Ustawienia przeniesione"));if((mask&1)!=0)main.post(()->{if(!isDestroyed())applyTheme();});}catch(Exception e){toast(L.t("Nie udało się przenieść ustawień."));}}).create();
        preview[0]=d;d.setOnDismissListener(x->{if(!closed[0]){if(!applied[0])try{link.send(new JSONObject().put("t","settings-reject"));}catch(Exception ignored){}link.close(true);}});d.show();
      }catch(Exception e){link.close(true);}});}public void closed(){main.post(()->{closed[0]=true;main.removeCallbacks(timeout);if(preview[0]!=null)preview[0].dismiss();libraryBusy=false;});}});main.postDelayed(timeout,60000);}
    JSONObject livePair(String id){try{return Pairing.get(prefs,id);}catch(Exception e){return null;}}
    void revokeLive(String id){for(Tab t:tabs)if(t.sync!=null&&t.sync.authenticatedLive&&id.equals(t.sync.peer.id))t.sync.close(true);}
    final SyncHub.Host syncHost=new SyncHub.Host(){
        @Override public String liveSecret(SyncHub.Peer peer){JSONObject p=livePair(peer.id);return p==null?null:p.optString("secret");}
        @Override public void offered(JSONObject offer,SyncHub.Peer peer,String code,boolean authenticatedLive,SyncHub.Answer answer){main.post(()->{if(Pairing.DEVICE.equals(offer.optString("kind"))){if(libraryBusy||!settingsReady()||!Pairing.deviceScope(offer)||!Pairing.validId(peer.id)){answer.accept(false);return;}try{if(Pairing.get(prefs,peer.id)!=null){answer.accept(false);return;}}catch(Exception e){answer.accept(false);return;}if(offer.has("qrToken")){if(!PairQR.valid(qrInvitation,offer.optString("qrToken"))){answer.accept(false);return;}qrInvitation=null;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;answer.accept(false);}},59000);verifyDevice(peer,code,offer,ok->{if(pendingLibraryOffer!=offer){answer.accept(false);return;}if(!ok){pendingLibraryOffer=null;libraryBusy=false;}answer.accept(ok);});return;}if(RemoteTabs.valid(offer)){if(libraryBusy||!settingsReady()||remotePair(peer.id)==null){answer.accept(false);return;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;}},59000);answer.accept(true);return;}if(SettingsTransfer.KIND.equals(offer.optString("kind"))){if(libraryBusy||!settingsReady()){answer.accept(false);return;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;answer.accept(false);}},59000);verifySettings(peer,code,true,ok->{if(pendingLibraryOffer!=offer){answer.accept(false);return;}if(!ok){pendingLibraryOffer=null;libraryBusy=false;}answer.accept(ok);});return;}if(AutoSync.valid(offer)||AutoHistory.valid(offer)){if(libraryBusy||!autoAllowed(peer,offer)){answer.accept(false);return;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;}},59000);answer.accept(true);return;}if(LibrarySync.isLibrary(offer.optString("kind"))){if(libraryBusy||!libraryReady()||!LibrarySync.valid(offer)||!Pairing.validId(peer.id)){answer.accept(false);return;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;answer.accept(false);}},59000);SyncHub.Answer verified=ok->{if(pendingLibraryOffer!=offer){answer.accept(false);return;}if(!ok){pendingLibraryOffer=null;libraryBusy=false;}answer.accept(ok);};if(Pairing.TRUSTED.equals(offer.optString("kind"))){try{verified.accept(Pairing.allows(Pairing.get(prefs,peer.id),offer));}catch(Exception e){verified.accept(false);}}else verifyLibrary(peer,code,offer,true,verified);return;}if(!"web".equals(offer.optString("kind"))&&!"note".equals(offer.optString("kind"))){answer.accept(false);return;}if(isDestroyed()||tabs.size()>=24||tabOfferOpen||SystemClock.uptimeMillis()<tabOfferQuietUntil){answer.accept(false);return;}tabOfferOpen=true;String what="note".equals(offer.optString("kind"))?L.t("notatkę"):offer.optString("url");boolean[] done={false};SyncHub.Answer finish=ok->{if(done[0])return;done[0]=true;tabOfferOpen=false;tabOfferQuietUntil=SystemClock.uptimeMillis()+3000;answer.accept(ok);};AlertDialog d=new AppAlert.Builder(MainActivity.this,dialogTheme()).setTitle(peer.name+L.t(" chce zsynchronizować kartę")).setMessage((authenticatedLive?L.t("Urządzenie uwierzytelnione"):L.t("Połączenie jednorazowe (bez weryfikacji urządzenia)")+"\n"+L.t("Kod połączenia: ")+code+"\n"+L.t("Akceptuj tylko, jeśli ten sam kod widać na urządzeniu wysyłającym."))+"\n\n"+SyncHub.cut(offer.optString("title"),120)+"\n"+SyncHub.cut(what,200)).setPositiveButton(L.t("Akceptuj"),(x,w)->finish.accept(true)).setNegativeButton(L.t("Odrzuć"),(x,w)->finish.accept(false)).create();d.setOnDismissListener(x->finish.accept(false));main.postDelayed(()->{if(!done[0]){finish.accept(false);try{d.dismiss();}catch(Exception ignored){}}},59000);d.show();});}
        boolean tabOfferOpen=false;long tabOfferQuietUntil=0;
        @Override public void linked(SyncHub.Link link,JSONObject offer){main.post(()->{if(Pairing.DEVICE.equals(offer.optString("kind"))){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveDevicePair(link,offer);return;}if(RemoteTabs.valid(offer)){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveRemoteTabs(link,offer);return;}if(SettingsTransfer.KIND.equals(offer.optString("kind"))){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveSettings(link);return;}if(AutoSync.valid(offer)||AutoHistory.valid(offer)){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveAuto(link,offer);return;}if(LibrarySync.isLibrary(offer.optString("kind"))){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveLibrary(link,offer);return;}if(isDestroyed()||tabs.size()>=24){link.close(true);return;}Tab t;if("note".equals(offer.optString("kind"))){t=newNote(offer.optString("note",""));}else{String u=offer.optString("url");if(!MediaRules.http(u)||tabs.size()>=24){link.close(true);return;}t=createTab(true);t.url=u;t.syncQuiet=SystemClock.uptimeMillis()+2500;t.syncRemote=u;select(t);navigate(t,u);}if(t==null){link.close(true);return;}attachSync(t,link);toast(L.t("Karta zsynchronizowana z ")+link.peer.name);});}
    };
    static String bare(String u){try{Uri x=Uri.parse(u);String h=x.getHost()==null?"":x.getHost().replaceFirst("^(www|m|mobile)\\.","");String p=x.getPath()==null?"":x.getPath().replaceFirst("/$","");return h+p+(x.getQuery()==null?"":"?"+x.getQuery());}catch(Exception e){return u;}}
    void attachSync(Tab t,SyncHub.Link link){if(link.closed())return;t.syncApply=null;t.syncRemote=null;t.syncQuiet=0;t.sync=link;link.listen(new SyncHub.Listener(){
        @Override public void message(JSONObject m){main.post(()->{if(!tabs.contains(t)||t.sync!=link||link.closed()||!"update".equals(m.optString("t")))return;
            if(m.has("note")&&t.note!=null){String html=m.optString("note"),previous=notes.optString(t.note,"");if(html.length()>40*1024*1024)return;try{notes.put(t.note,html);if(!Vault.writeDurable(prefs,"notes",notes.toString())){notes.put(t.note,previous);warnStorage();return;}JSONObject r=new JSONObject();r.put("type","note-remote");r.put("html",html);toPorts(t,r);}catch(Exception ignored){}if(m.has("title"))t.title=m.optString("title");}
            if(m.has("url")&&t.note==null){String u=m.optString("url");if(MediaRules.http(u)&&!bare(u).equals(bare(t.url))){t.syncQuiet=SystemClock.uptimeMillis()+1500;t.syncRemote=u;navigate(t,u);if(t==current)update();}}
            if(m.has("scroll")||m.has("video")){try{if(t.syncApply==null)t.syncApply=new JSONObject();JSONObject a=new JSONObject();a.put("type","sync-apply");if(m.has("scroll")){a.put("scroll",m.optDouble("scroll"));t.syncApply.put("scroll",m.optDouble("scroll"));}if(m.has("video")){a.put("video",m.optJSONObject("video"));t.syncApply.put("video",m.optJSONObject("video"));}toPorts(t,a);}catch(Exception ignored){}}
        });}
        @Override public void closed(){main.post(()->{if(t.sync!=link)return;t.sync=null;t.syncApply=null;t.syncRemote=null;t.syncQuiet=0;try{JSONObject off=new JSONObject();off.put("type","sync");off.put("on",false);toPorts(t,off);}catch(Exception ignored){}if(tabs.contains(t)){toast(L.t("Zakończono synchronizację z ")+link.peer.name);if(t==current)update();}});}
    });try{JSONObject on=new JSONObject();on.put("type","sync");on.put("on",true);on.put("report",true);toPorts(t,on);}catch(Exception ignored){}if(t==current)update();}
    void syncLocation(Tab t,String url){if(t.sync==null||t.note!=null||!MediaRules.http(url))return;if(SystemClock.uptimeMillis()<t.syncQuiet||(t.syncRemote!=null&&bare(url).equals(bare(t.syncRemote))))return;t.syncRemote=url;t.syncApply=null;try{JSONObject m=new JSONObject();m.put("t","update");m.put("url",url);m.put("title",t.title);t.sync.send(m);}catch(Exception ignored){}}
    // messages from page scripts that belong to sync and the notepad
    boolean handleSync(Tab t,JSONObject data,WebExtension.Port p){String type=data.optString("type");
        if("sync-state".equals(type)){if(t.sync!=null){try{JSONObject m=new JSONObject();m.put("t","update");if(data.has("scroll"))m.put("scroll",Math.max(0,Math.min(1,data.optDouble("scroll",0))));JSONObject v=data.optJSONObject("video");if(v!=null)m.put("video",v);if(m.length()>1)t.sync.send(m);}catch(Exception ignored){}}return true;}
        if("note-pick".equals(type)){if(t.note==null)return true;notePick=t;Intent pick;if(Build.VERSION.SDK_INT>=33){pick=new Intent(android.provider.MediaStore.ACTION_PICK_IMAGES);pick.putExtra(android.provider.MediaStore.EXTRA_PICK_IMAGES_MAX,20);}else{pick=new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);}try{startActivityForResult(pick,91);}catch(Exception e){try{startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true),91);}catch(Exception ignored){notePick=null;}}return true;}
        if("note-decode".equals(type)){if(t.note==null)return true;String d=data.optString("data"),req=data.optString("req");SyncHub.thread("note-decode",()->{String src=null;try{int comma=d.indexOf(',');if(comma>0&&d.length()<60*1024*1024)src=jpegData(android.util.Base64.decode(d.substring(comma+1),android.util.Base64.DEFAULT));}catch(Throwable ignored){}String out=src;main.post(()->{try{JSONObject r=new JSONObject();r.put("type","note-image");r.put("req",req);if(out!=null)r.put("src",out);p.postMessage(r);}catch(Exception ignored){}});});return true;}
        if("note-image".equals(type)){if(t.note==null)return true;String url=data.optString("url"),req=data.optString("req");SyncHub.thread("note-image",()->{String src=noteImage(url);main.post(()->{try{JSONObject r=new JSONObject();r.put("type","note-image");r.put("req",req);if(src!=null)r.put("src",src);p.postMessage(r);}catch(Exception ignored){}});});return true;}
        if("note-load".equals(type)){if(t.note==null)return true;try{JSONObject r=new JSONObject();r.put("type","note");r.put("ok",Vault.canRead("notes"));r.put("html",notes.optString(t.note,""));p.postMessage(r);}catch(Exception ignored){}return true;}
        if("note-save".equals(type)){String html=data.optString("html",""),expected=data.optString("expected","");boolean ok=false,conflict=false;
            if(t.note!=null&&html.length()<=40*1024*1024){String previous=notes.optString(t.note,"");conflict=!previous.equals(expected)&&!previous.equals(html);
                if(!conflict)try{notes.put(t.note,html);ok=Vault.writeDurable(prefs,"notes",notes.toString());if(!ok)notes.put(t.note,previous);}catch(Exception ignored){}
                if(ok){String title=data.optString("title","");if(!title.isEmpty())t.title=title.length()>180?title.substring(0,180):title;if(t.sync!=null)try{JSONObject m=new JSONObject();m.put("t","update");m.put("note",html);m.put("title",t.title);t.sync.send(m);}catch(Exception ignored){}}
            }
            try{p.postMessage(new JSONObject().put("type","note-saved").put("req",data.optString("req")).put("ok",ok).put("conflict",conflict));}catch(Exception ignored){}return true;}

        return false;}
    // a picture pasted into a note as its web address (that is how phones copy images from a page)
    static String noteImage(String url){if(!MediaRules.http(url))return null;java.net.HttpURLConnection c=null;try{c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();c.setConnectTimeout(10000);c.setReadTimeout(20000);c.setInstanceFollowRedirects(true);c.setRequestProperty("User-Agent","Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0");c.setRequestProperty("Accept","image/webp,image/jpeg,image/png,image/*;q=0.8,*/*;q=0.5");try{Uri u=Uri.parse(url);c.setRequestProperty("Referer",u.getScheme()+"://"+u.getHost()+"/");}catch(Exception ignored){}
        if(c.getResponseCode()>=400)return null;java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();try(java.io.InputStream in=c.getInputStream()){byte[] b=new byte[65536];int n;while((n=in.read(b))>0){out.write(b,0,n);if(out.size()>25*1024*1024)return null;}}return jpegData(out.toByteArray());}catch(Exception e){return null;}finally{if(c!=null)c.disconnect();}}
    // any picture Android can decode (JPEG, PNG, WebP, HEIC, AVIF on newer phones) as a JPEG data address, at most 1600 px
    static String jpegData(byte[] bytes){try{
        BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);if(o.outWidth<=0||o.outHeight<=0)return null;int sample=1;while(Math.max(o.outWidth,o.outHeight)/(sample*2)>=1600)sample*=2;o=new BitmapFactory.Options();o.inSampleSize=sample;Bitmap bm=BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);if(bm==null)return null;
        int deg=0;try{int or=new android.media.ExifInterface(new java.io.ByteArrayInputStream(bytes)).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION,1);deg=or==6?90:or==3?180:or==8?270:0;}catch(Throwable ignored){}if(deg!=0){android.graphics.Matrix rm=new android.graphics.Matrix();rm.postRotate(deg);Bitmap r=Bitmap.createBitmap(bm,0,0,bm.getWidth(),bm.getHeight(),rm,true);if(r!=bm)bm.recycle();bm=r;}
        float k=Math.min(1f,1600f/Math.max(bm.getWidth(),bm.getHeight()));if(k<1f){Bitmap sc=Bitmap.createScaledBitmap(bm,Math.round(bm.getWidth()*k),Math.round(bm.getHeight()*k),true);if(sc!=bm)bm.recycle();bm=sc;}
        Bitmap flat=Bitmap.createBitmap(bm.getWidth(),bm.getHeight(),Bitmap.Config.ARGB_8888);new Canvas(flat).drawColor(0xffffffff);new Canvas(flat).drawBitmap(bm,0,0,null);bm.recycle();java.io.ByteArrayOutputStream jpg=new java.io.ByteArrayOutputStream();flat.compress(Bitmap.CompressFormat.JPEG,86,jpg);flat.recycle();
        return "data:image/jpeg;base64,"+android.util.Base64.encodeToString(jpg.toByteArray(),android.util.Base64.NO_WRAP);}catch(Throwable e){return null;}}
    void showSync(){if(current==null||current.priv)return;Tab t=current;
        if(t.sync!=null){new AppAlert.Builder(this,dialogTheme()).setTitle(L.t("Zsynchronizowano z ")+t.sync.peer.name).setMessage(L.t("Zmiany adresu, przewijania, wideo i treści notatki przechodzą w obie strony.")).setPositiveButton(L.t("Zakończ synchronizację"),(d,w)->{if(t.sync!=null){SyncHub.Link l=t.sync;l.close(true);}}).setNegativeButton(L.t("Zamknij"),null).show();return;}
        LinearLayout list=vertical();list.setPadding(dp(4),dp(4),dp(4),dp(12));TextView info=new TextView(this);info.setTextColor(MUTED);info.setTextSize(14);info.setPadding(dp(16),dp(8),dp(16),dp(12));info.setText(L.t("Szukam Myhrome w tej sieci…"));list.addView(info);Dialog dialog=sheet(L.t("Synchronizuj kartę"),list,0);
        syncHub.scan((devices,err)->main.post(()->{if(!dialog.isShowing())return;info.setText(devices.isEmpty()?L.t("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."):L.t("Wybierz urządzenie. Na nim pojawi się pytanie o zgodę."));
            for(SyncHub.Device d:devices){LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(16),dp(12),dp(16),dp(12));ImageView ic=new ImageView(this);ic.setImageDrawable(new Glyph("android".equals(d.platform)?"tab":"desktop",TEXT,dp(22)));row.addView(ic,new LinearLayout.LayoutParams(dp(28),dp(28)));LinearLayout txt=vertical();txt.setPadding(dp(14),0,0,0);TextView n=new TextView(this);n.setText(d.name);n.setTextColor(TEXT);n.setTextSize(16);TextView k=new TextView(this);k.setText(("android".equals(d.platform)?"Android":"Windows")+(livePair(d.id)!=null?" · "+L.t("Sparowane"):""));k.setTextColor(MUTED);k.setTextSize(13);txt.addView(n);txt.addView(k);row.addView(txt);row.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,new android.graphics.drawable.ColorDrawable(0xffffffff)));
                row.setOnClickListener(v->{dialog.dismiss();offerTab(t,d);});list.addView(row);}
            TextView again=new TextView(this);again.setText(L.t("Szukaj ponownie"));again.setTextColor(ACCENT);again.setTextSize(15);again.setPadding(dp(16),dp(14),dp(16),dp(8));again.setOnClickListener(v->{dialog.dismiss();showSync();});list.addView(again);}));}
    void offerTab(Tab t,SyncHub.Device d){if(!tabs.contains(t)||t.priv)return;try{JSONObject saved=Pairing.get(prefs,d.id);String secret=saved==null?null:saved.optString("secret");JSONObject offer=new JSONObject();offer.put("kind",t.note!=null?"note":"web");offer.put("title",t.title);if(t.note!=null)offer.put("note",notes.optString(t.note,""));else offer.put("url",t.url);toast(L.t("Czekam na akceptację na ")+d.name+"…");
        syncHub.offer(d,offer,secret!=null?null:(link,answer)->main.post(()->{String c;try{c=link.verificationCode();}catch(Exception e){answer.accept(false);return;}android.widget.Toast.makeText(this,L.t("Kod połączenia: ")+c+" "+L.t("Porównaj go na ")+d.name+".",android.widget.Toast.LENGTH_LONG).show();answer.accept(true);}),secret,(link,err)->main.post(()->{if(link==null){toast("rejected".equals(err)?d.name+L.t(" odrzucił synchronizację."):L.t("Nie udało się połączyć z ")+d.name+".");return;}if(!tabs.contains(t)||t.priv||secret!=null&&(livePair(d.id)==null||!secret.equals(livePair(d.id).optString("secret")))){link.close(true);return;}if(t.sync!=null)t.sync.close(true);attachSync(t,link);toast(L.t("Karta zsynchronizowana z ")+d.name);}));}catch(Exception ignored){toast(L.t("Nie udało się połączyć z ")+d.name+".");}}
    final SessionWriteMemo sessionWriteMemo=new SessionWriteMemo();
    void saveTabs(){if(prefs==null||restoringTabs)return;JSONArray result=new JSONArray(),pins=new JSONArray(),groups=new JSONArray(),previewIds=new JSONArray();int selected=-1;for(Tab t:tabs)if(!t.priv&&result.length()<24){String page=t.downloadPrompt?t.documentUrl:t.url;String entry=t.note!=null?"note:"+t.note:MediaRules.http(page)&&!UpdateAssets.isDirectApk(page)?page:null;if(entry!=null){if(t==current)selected=result.length();result.put(entry);previewIds.put(t.previewId);pins.put(t.pinned?entry:JSONObject.NULL);JSONObject g=null;if(!t.pinned&&!TabGroups.clean(t.groupName).isEmpty())try{g=new JSONObject().put("url",entry).put("name",t.groupName).put("collapsed",t.groupCollapsed);}catch(Exception ignored){}groups.put(g==null?JSONObject.NULL:g);}}
        String list=result.toString(),index=String.valueOf(selected),pinList=pins.toString(),groupList=groups.toString(),previewList=previewIds.toString(),signature=list+"\n"+pinList+"\n"+groupList+"\n"+previewList;
        if(sessionWriteMemo.unchanged(signature,index,prefs.getString("tabs",null)+"\n"+prefs.getString("tabs-pinned",null)+"\n"+prefs.getString("tabs-groups",null)+"\n"+prefs.getString("tabs-preview-ids",null),prefs.getString("tabs-active",null),prefs.getString("notes",null)))return;
        if(prefs.contains("notes")&&Vault.read(prefs,"notes",null)==null){warnStorage();return;}
        java.util.Map<String,String> values=new java.util.LinkedHashMap<>();values.put("tabs",list);values.put("tabs-active",index);values.put("tabs-pinned",pinList);values.put("tabs-groups",groupList);values.put("tabs-preview-ids",previewList);
        if(Vault.writeAll(prefs,values)){sessionWriteMemo.saved(signature,index,prefs.getString("tabs",null)+"\n"+prefs.getString("tabs-pinned",null)+"\n"+prefs.getString("tabs-groups",null)+"\n"+prefs.getString("tabs-preview-ids",null),prefs.getString("tabs-active",null),prefs.getString("notes",null));if(prunePreviewsAfterSave){prunePreviewsAfterSave=false;HashSet<String> live=new HashSet<>();for(Tab t:tabs)if(!t.priv)live.add(t.previewId);previewStore.pruneAsync(live);}}else warnStorage();
    }
    boolean storageWarned;
    void warnStorage(){if(!storageWarned&&!isDestroyed()&&updateResumed){storageWarned=true;toast(L.t("Nie można bezpiecznie zapisać danych. Poprzedni zapis pozostaje bez zmian."));}}
    void toast(String text){if(!isDestroyed())Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(MediaRules.http(intent.getDataString()))newTab(intent.getDataString());if(intent.getBooleanExtra("downloads",false))showDownloads();}
    @Override public void onBackPressed(){if(address!=null&&address.hasFocus()){cancelAddressEdit();return;}if(findInput!=null){closeFind();return;}if(top.getVisibility()==View.GONE&&current!=null){current.session.exitFullScreen();return;}if(current!=null&&current.canBack)current.session.goBack();else if(tabs.size()>1)close(current);else super.onBackPressed();}
    // GeckoView owns WebAuthn and RP validation; only relay the OS-provided PendingIntent.
    private static int nextWebAuthnRequest=20000;
    private static synchronized int webAuthnRequestCode(){return nextWebAuthnRequest<=59999?nextWebAuthnRequest++:-1;}
    private GeckoResult<Intent> webAuthnResult;
    private int webAuthnCode=-1;
    private Tab webAuthnTab;
    private GeckoSession webAuthnSession;
    private String webAuthnPage;
    private final GeckoRuntime.ActivityDelegate webAuthnDelegate=intent->{
        GeckoResult<Intent> result=new GeckoResult<>();
        if(webAuthnResult!=null||isDestroyed()||isFinishing()||!updateResumed||lockCover!=null||authenticating||current==null||SecurityBoundaries.origin(current.url)==null||!current.url.startsWith("https:")){
            result.completeExceptionally(new IllegalStateException("WebAuthn unavailable"));return result;
        }
        int code=webAuthnRequestCode();if(code<0){result.completeExceptionally(new IllegalStateException("WebAuthn unavailable"));return result;}
        webAuthnResult=result;webAuthnCode=code;webAuthnTab=current;webAuthnSession=current.session;webAuthnPage=current.url;
        try{if(top.getVisibility()==View.GONE)current.session.exitFullScreen();startIntentSenderForResult(intent.getIntentSender(),code,null,0,0,0);}
        catch(Exception e){cancelWebAuthn();}
        return result;
    };
    void installWebAuthn(){runtime.setActivityDelegate(webAuthnDelegate);}
    void clearWebAuthn(){webAuthnResult=null;webAuthnCode=-1;webAuthnTab=null;webAuthnSession=null;webAuthnPage=null;}
    void cancelWebAuthn(){GeckoResult<Intent> pending=webAuthnResult;clearWebAuthn();if(pending!=null)try{pending.completeExceptionally(new IllegalStateException("WebAuthn cancelled"));}catch(Exception ignored){}}
    void finishWebAuthn(int request,int result,Intent data){
        if(webAuthnResult==null||request!=webAuthnCode)return;
        GeckoResult<Intent> pending=webAuthnResult;
        boolean valid=result==RESULT_OK&&data!=null&&current==webAuthnTab&&current!=null&&current.session==webAuthnSession&&Objects.equals(current.url,webAuthnPage)&&!isDestroyed()&&!isFinishing();
        clearWebAuthn();try{if(valid)pending.complete(data);else pending.completeExceptionally(new IllegalStateException("WebAuthn cancelled"));}catch(Exception ignored){}
    }
    @Override protected void onPause(){qrInvitation=null;updateResumed=false;super.onPause();main.removeCallbacks(previewTick);main.removeCallbacks(autoTick);if(!authenticating)backgroundAt=SystemClock.elapsedRealtime();saveTabs();if(current!=null&&current.session.isOpen())current.session.setActive(false);}
    @Override protected void onResume(){super.onResume();main.removeCallbacks(previewTick);main.postDelayed(previewTick,60000);updateResumed=true;if(Vault.hasFailure())warnStorage();systemRefresh();scheduleAutoSync();lockStart();if(current!=null&&current.session.isOpen())current.session.setActive(true);schedulePreview(current,350);main.post(this::showPendingUpdate);if(pendingQRScan!=null)main.post(this::finishQRScan);}
    @Override protected void onDestroy(){stopAddressMotion();if(androidPermissions!=null){androidPermissions.reject();androidPermissions=null;androidPermissionTab=null;androidPermissionPage=null;androidPermissionNames=null;}cancelWebAuthn();if(runtime!=null&&runtime.getActivityDelegate()==webAuthnDelegate)runtime.setActivityDelegate(null);if(updateDialog!=null)updateDialog.dismiss();if(tabSearchDialog!=null)tabSearchDialog.dismiss();if(tabGridDialog!=null)tabGridDialog.dismiss();if(downloadsDialog!=null)downloadsDialog.dismiss();if(syncHub!=null)syncHub.stop();MediaService.controls=null;MediaService.end(this);unregisterReceiver(captureState);stopCapture();saveTabs();if(fileResult!=null&&filePrompt!=null)fileResult.complete(filePrompt.dismiss());if(web.getSession()!=null)web.releaseSession();for(Tab t:tabs)closeDownloadSession(t.session);tabs.clear();retirePrivateContext();if(ublock!=null)ublock.setMessageDelegate(null,"myhrome_shield");if(shieldPort!=null)shieldPort.disconnect();main.removeCallbacksAndMessages(null);super.onDestroy();}
}

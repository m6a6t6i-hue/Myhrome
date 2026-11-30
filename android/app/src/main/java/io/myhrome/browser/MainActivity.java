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
    int BG=0xff10131c,PANEL=0xff181c27,RAISED=0xff242a39,TEXT=0xfff0f3fa,MUTED=0xffa1adc1,ACCENT=0xff55e2cb;
    final ArrayList<Tab> tabs=new ArrayList<>();
    final Handler main=new Handler(Looper.getMainLooper());
    GeckoRuntime runtime;Tab notePick;ImageView star,syncIcon;SyncHub syncHub;JSONObject notes=new JSONObject();boolean consentReject;long listsDate;String listsState="",listsError="";PopupWindow suggest;LinearLayout suggestBox;SwipeGeckoView web;View menuButton;boolean dark;Uri pendingDelete;FrameLayout under;ImageView underShot;TextView underTitle,underDots;Tab swipeTarget;int swipeDir;boolean swipeAnimating;Tab current;LinearLayout root,top,bottom;FrameLayout content;View home;EditText address;TextView shield,media,tabsButton,back,forward,effects;ProgressBar progress;SharedPreferences prefs;
    WebExtension ublock,bridge;WebExtension.Port shieldPort;int blockedTotal=0;final HashSet<String> manualHosts=new HashSet<>();final HashSet<String> allowedHosts=new HashSet<>();WebExtension.Action defaultAction;boolean blockerReady=false,extensionsSettled=false,lowMotion=false;String blockerError="";long tapGuardUntil=0,tapToastAt=0;
    final ArrayDeque<String> closedTabs=new ArrayDeque<>();
    JSONArray history=new JSONArray(),bookmarks=new JSONArray();GeckoSession.PromptDelegate.FilePrompt filePrompt;GeckoResult<GeckoSession.PromptDelegate.PromptResponse> fileResult;
    static final class Tab { GeckoSession session;String url="",title=L.t("Nowa karta"),pendingUrl;boolean canBack,canForward,loading;final LinkedHashMap<String,String> media=new LinkedHashMap<>();final ArrayList<WebExtension.Port> ports=new ArrayList<>();WebExtension.Action action;Bitmap thumb;boolean priv,desktop,playing;long crashedAt;MediaSession mediaSession;String mediaTitle;String note;SyncHub.Link sync;long syncQuiet;String syncRemote;JSONObject syncApply; }
    int dp(float value){return Math.round(value*getResources().getDisplayMetrics().density);}
    GradientDrawable background(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
    TextView label(String text,int size,int color){TextView v=new TextView(this);v.setText(text);v.setTextSize(size);v.setTextColor(color);return v;}
    LinearLayout vertical(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    LinearLayout horizontal(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
    View barIcon(String glyph,String description,Runnable run){ImageView v=new ImageView(this);v.setImageDrawable(new Glyph(glyph,TEXT,dp(22)));v.setScaleType(ImageView.ScaleType.CENTER);v.setContentDescription(description);v.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24)));v.setOnClickListener(x->run.run());return v;}
    TextView action(String text,String description,Runnable callback){TextView v=label(text,21,TEXT);v.setGravity(Gravity.CENTER);v.setMinWidth(dp(40));v.setMinHeight(dp(48));v.setContentDescription(description);v.setBackground(background(PANEL,12));v.setOnClickListener(x->callback.run());v.setOnTouchListener((x,event)->{if(!lowMotion&&ValueAnimator.areAnimatorsEnabled()){if(event.getAction()==MotionEvent.ACTION_DOWN)x.animate().scaleX(.9f).scaleY(.9f).setDuration(90).start();else if(event.getAction()==MotionEvent.ACTION_UP||event.getAction()==MotionEvent.ACTION_CANCEL)x.animate().scaleX(1).scaleY(1).setDuration(160).start();}return false;});return v;}
    // ask for the panel's fastest mode (120 Hz on most flagships); without it Samsung and others may keep the
    // browser at 60 Hz, which is what makes flings look stepped
    // a crash is written down and shown on the next start, so it can be copied and sent
    void catchCrashes(){final Thread.UncaughtExceptionHandler prev=Thread.getDefaultUncaughtExceptionHandler();final Context c=getApplicationContext();Thread.setDefaultUncaughtExceptionHandler((th,e)->{try{java.io.StringWriter sw=new java.io.StringWriter();e.printStackTrace(new java.io.PrintWriter(sw));c.getSharedPreferences("myhrome",MODE_PRIVATE).edit().putString("crash",sw.toString()).commit();}catch(Throwable ignored){}if(prev!=null)prev.uncaughtException(th,e);});}
    void reportCrash(){final String trace=prefs.getString("crash",null);if(trace==null||isFinishing())return;prefs.edit().remove("crash").apply();new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Myhrome się wcześniej zamknął")).setMessage(trace.length()>1500?trace.substring(0,1500)+"…":trace).setPositiveButton(L.t("Kopiuj"),(d,w)->((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("crash",trace))).setNegativeButton(L.t("Zamknij"),null).show();}
    // swipes in fullscreen video: the phone's media volume (without the system slider) and this window's brightness
    float volumeLevel(){android.media.AudioManager am=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);int max=am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);return max>0?am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)/(float)max:0;}
    float brightnessLevel(){float b=getWindow().getAttributes().screenBrightness;if(b>=0)return Math.min(1,b);try{return Math.min(1,android.provider.Settings.System.getInt(getContentResolver(),android.provider.Settings.System.SCREEN_BRIGHTNESS)/255f);}catch(Exception e){return .5f;}}
    void setLevel(String kind,double value){if("volume".equals(kind)){android.media.AudioManager am=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);int max=am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC,(int)Math.round(Math.max(0,Math.min(1,value))*max),0);return;}
        WindowManager.LayoutParams lp=getWindow().getAttributes();lp.screenBrightness=value<0?WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE:(float)Math.max(.01,Math.min(1,value));getWindow().setAttributes(lp);}
    final List<View> addrSide=new ArrayList<>();LinearLayout addrTools;View addressHome,addressCancel;
    void expandAddress(boolean on){if(addrTools==null)return;
        // leaving the field: wait a moment, a focus that flickers while the bar re-lays out must not undo it
        if(!on){main.postDelayed(()->{if(!address.hasFocus())applyAddressWidth(false);},120);return;}applyAddressWidth(true);
        // the bar re-lays out on the first tap and the system drops its keyboard request: ask again once it settled
        address.post(()->{if(address.hasFocus())((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(address,InputMethodManager.SHOW_IMPLICIT);});}
    void applyAddressWidth(boolean on){boolean wide=on&&getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_PORTRAIT;
        // Cancel is deliberately outside addrSide: it must survive the expanded edit layout.
        for(View v:addrSide)v.setVisibility(wide||(on&&v==addressHome)?View.GONE:View.VISIBLE);
        addressCancel.setVisibility(on?View.VISIBLE:View.GONE);
        addrTools.setVisibility(on?View.VISIBLE:View.GONE);if(on)address.setPadding(dp(16),0,dp(86),0);else addressIcons();}
    void cancelAddressEdit(){
        if(suggest!=null)suggest.dismiss();
        ((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(address.getWindowToken(),0);
        // Move focus to a touch-focusable non-editor, rather than allowing Android to refocus the address.
        root.requestFocus();if(address.hasFocus())address.clearFocus();
        applyAddressWidth(false);update();
    }
    void fastest(){try{android.view.Display d=getDisplay();if(d==null)return;android.view.Display.Mode cur=d.getMode(),best=cur;for(android.view.Display.Mode m:d.getSupportedModes())if(m.getPhysicalWidth()==cur.getPhysicalWidth()&&m.getPhysicalHeight()==cur.getPhysicalHeight()&&m.getRefreshRate()>best.getRefreshRate()+.5f)best=m;WindowManager.LayoutParams lp=getWindow().getAttributes();lp.preferredDisplayModeId=best.getModeId();lp.preferredRefreshRate=best.getRefreshRate();getWindow().setAttributes(lp);}catch(Exception ignored){}}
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
    @Override public void onCreate(Bundle saved){super.onCreate(saved);prefs=getSharedPreferences("myhrome",MODE_PRIVATE);Vault.migrate(prefs,"history","bookmarks","tabs","downloads");if(Build.VERSION.SDK_INT>=33)setRecentsScreenshotEnabled(!"start".equals(lockMode()));lowMotion=prefs.getBoolean("lowMotion",false);try{history=new JSONArray(Vault.read(prefs,"history","[]"));bookmarks=new JSONArray(Vault.read(prefs,"bookmarks","[]"));}catch(Exception ignored){}
        dark=wantsDark(getResources().getConfiguration());
        fastest();catchCrashes();main.postDelayed(this::reportCrash,1500);
        palette();
        setTheme(dark?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);bars();
        
        ThreatProtection.refresh(this);runtime=BrowserRuntime.get(this);installWebAuthn();MediaService.controls=mediaControls;applyBrowsingPrefs();try{int th=prefs.getInt("theme",0);runtime.getSettings().setPreferredColorScheme(th==1?GeckoRuntimeSettings.COLOR_SCHEME_LIGHT:th==2?GeckoRuntimeSettings.COLOR_SCHEME_DARK:GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM);}catch(Exception ignored){}runtime.setAutocompleteStorageDelegate(logins);buildUi();if(Build.VERSION.SDK_INT>=33)registerReceiver(captureState,new IntentFilter(CaptureService.STATE),RECEIVER_NOT_EXPORTED);else registerReceiver(captureState,new IntentFilter(CaptureService.STATE));installExtensions();
        syncHub=new SyncHub(this,deviceId(),Build.MANUFACTURER.equalsIgnoreCase("samsung")?"Galaxy "+Build.MODEL:Build.MODEL,syncHost);main.postDelayed(()->{if(!isDestroyed())syncHub.start();},1500);
        String launch=getIntent().getDataString();if(MediaRules.http(launch))newTab(launch);else{try{JSONArray savedTabs=new JSONArray(Vault.read(prefs,"tabs","[]"));try{notes=new JSONObject(Vault.read(prefs,"notes","{}"));}catch(Exception e){notes=new JSONObject();}for(int i=0;i<savedTabs.length()&&tabs.size()<15;i++){String entry=savedTabs.optString(i);if(entry.startsWith("note:")&&notes.has(entry.substring(5)))openNote(entry.substring(5));else if(MediaRules.http(entry))newTab(entry);}}catch(Exception ignored){}if(tabs.isEmpty())newTab(null);}
        if(getIntent().getBooleanExtra("downloads",false))main.postDelayed(this::showDownloads,500);
        main.postDelayed(()->checkUpdates(false,null),2500);
    }
    void buildUi(){root=vertical();root.setFocusableInTouchMode(true);root.setBackgroundColor(BG);setContentView(root);
        root.setOnApplyWindowInsetsListener((view,insets)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());view.setPadding(bars.left,bars.top,bars.right,bars.bottom);}else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});
        top=horizontal();top.setBackgroundColor(PANEL);root.addView(top);
        content=new FrameLayout(this);root.addView(content,new LinearLayout.LayoutParams(-1,0,1));under=makeUnder();content.addView(under,new FrameLayout.LayoutParams(-1,-1));web=new SwipeGeckoView(this);web.listener=swipes;content.setBackgroundColor(BG);content.addView(web,new FrameLayout.LayoutParams(-1,-1));home=makeHome();content.addView(home,new FrameLayout.LayoutParams(-1,-1));
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setMax(100);progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ACCENT));progress.setVisibility(View.GONE);root.addView(progress,new LinearLayout.LayoutParams(-1,dp(2)));
        // address bar: every control 44 dp high and centred on one line; one icon family
        bottom=vertical();bottom.setBackgroundColor(PANEL);LinearLayout addressRow=horizontal();addressRow.setGravity(Gravity.CENTER_VERTICAL);addressRow.setPadding(dp(4),0,dp(4),0);
        addressHome=barIcon("home",L.t("Start"),()->newTab(null));addressRow.addView(addressHome,new LinearLayout.LayoutParams(dp(44),dp(44)));
        address=new EditText(this);address.setSingleLine(true);address.setSelectAllOnFocus(true);address.setTextColor(TEXT);address.setTextSize(15);address.setGravity(Gravity.CENTER_VERTICAL|Gravity.START);address.setIncludeFontPadding(false);address.setHintTextColor(MUTED);address.setHint(L.t("Wyszukaj lub wpisz adres"));address.setPadding(dp(12),0,dp(12),0);address.setBackground(background(RAISED,21));address.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);address.setImeOptions(EditorInfo.IME_ACTION_GO);FrameLayout field=new FrameLayout(this);field.addView(address,new FrameLayout.LayoutParams(-1,-1));address.setPadding(dp(16),0,dp(82),0);star=new ImageView(this);star.setImageDrawable(new Glyph("star",MUTED,dp(20)));star.setScaleType(ImageView.ScaleType.CENTER);star.setContentDescription(L.t("Dodaj do zakładek"));star.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));star.setOnClickListener(v->toggleBookmark());FrameLayout.LayoutParams sp=new FrameLayout.LayoutParams(dp(40),-1,Gravity.END|Gravity.CENTER_VERTICAL);sp.rightMargin=dp(38);field.addView(star,sp);syncIcon=new ImageView(this);syncIcon.setImageDrawable(new Glyph("sync",MUTED,dp(20)));syncIcon.setScaleType(ImageView.ScaleType.CENTER);syncIcon.setContentDescription(L.t("Synchronizuj kartę"));syncIcon.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));syncIcon.setOnClickListener(v->showSync());field.addView(syncIcon,new FrameLayout.LayoutParams(dp(40),-1,Gravity.END|Gravity.CENTER_VERTICAL));LinearLayout.LayoutParams fl=new LinearLayout.LayoutParams(0,dp(42),1);fl.setMargins(dp(2),0,dp(2),0);addressRow.addView(field,fl);
        address.setOnKeyListener((v,key,event)->{if(key==KeyEvent.KEYCODE_ESCAPE&&event.getAction()==KeyEvent.ACTION_DOWN&&address.hasFocus()){cancelAddressEdit();return true;}return false;});
        address.setOnEditorActionListener((v,action,event)->{if(action==EditorInfo.IME_ACTION_GO||action==EditorInfo.IME_ACTION_DONE||action==EditorInfo.IME_ACTION_SEARCH||action==EditorInfo.IME_ACTION_SEND||(event!=null&&event.getAction()==KeyEvent.ACTION_DOWN&&event.getKeyCode()==KeyEvent.KEYCODE_ENTER)){go(address.getText().toString());return true;}return false;});
        media=action("↓",L.t("Zapisz wideo lub audio"),this::showMedia);media.setTextColor(ACCENT);addressRow.addView(barIcon("plus",L.t("Nowa karta"),()->newTab(null)),new LinearLayout.LayoutParams(dp(44),dp(44)));
        LinearLayout navigation=horizontal();navigation.setPadding(dp(6),0,dp(6),dp(4));back=action("‹",L.t("Wstecz"),()->{if(current!=null&&current.canBack)current.session.goBack();});forward=action("›",L.t("Dalej"),()->{if(current!=null&&current.canForward)current.session.goForward();});TextView reload=action("↻",L.t("Odśwież"),()->{if(current!=null&&!current.url.isEmpty())current.session.reload();});tabsButton=action("▢",L.t("Otwarte karty"),this::showTabs);
        tabsButton.setGravity(Gravity.CENTER);tabsButton.setIncludeFontPadding(false);tabsButton.setOnTouchListener(null);addressRow.addView(tabsButton,new LinearLayout.LayoutParams(dp(44),dp(44)));menuButton=barIcon("more",L.t("Menu"),this::showMenu);addressRow.addView(menuButton,new LinearLayout.LayoutParams(dp(40),dp(44)));top.addView(addressRow,new LinearLayout.LayoutParams(-1,dp(56)));
        // While typing, replace Home with Cancel; keep clear and copy at the field's end.
        addrSide.clear();for(int i=0;i<addressRow.getChildCount();i++){View c=addressRow.getChildAt(i);if(c!=field)addrSide.add(c);}
        addressCancel=barIcon("close",L.t("Anuluj wpisywanie adresu"),this::cancelAddressEdit);
        addressCancel.setFocusable(false);addressCancel.setVisibility(View.GONE);
        addressRow.addView(addressCancel,0,new LinearLayout.LayoutParams(dp(44),dp(44)));
        addrTools=horizontal();addrTools.setGravity(Gravity.CENTER_VERTICAL);addrTools.setVisibility(View.GONE);
        ImageView clear=new ImageView(this);clear.setImageDrawable(new Glyph("close",MUTED,dp(18)));clear.setScaleType(ImageView.ScaleType.CENTER);clear.setContentDescription(L.t("Wyczyść adres"));clear.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));clear.setOnClickListener(v->{address.setText("");address.requestFocus();});
        ImageView copy=new ImageView(this);copy.setImageDrawable(new Glyph("copy",MUTED,dp(18)));copy.setScaleType(ImageView.ScaleType.CENTER);copy.setContentDescription(L.t("Kopiuj adres"));copy.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,null));copy.setOnClickListener(v->{String text=address.getText().toString().trim();if(text.isEmpty()&&current!=null)text=current.url;if(text.isEmpty())return;((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("adres"),text));toast(L.t("Skopiowano adres"));});
        addrTools.addView(copy,new LinearLayout.LayoutParams(dp(40),dp(40)));addrTools.addView(clear,new LinearLayout.LayoutParams(dp(40),dp(40)));field.addView(addrTools,new FrameLayout.LayoutParams(-2,-1,Gravity.END|Gravity.CENTER_VERTICAL));bottom.setVisibility(View.GONE);suggest=null;setupSuggestions();
    }
    float hx,hy;boolean hSwiping,hLocked;VelocityTracker hv;
    // the start page swipes between tabs too (no page to ask there)
    View makeHome(){FrameLayout view=new FrameLayout(this);view.setBackgroundColor(BG);ImageView mark=new ImageView(this);mark.setImageDrawable(getDrawable(R.mipmap.ic_launcher));ColorMatrix gray=new ColorMatrix();gray.setSaturation(0);mark.setColorFilter(new ColorMatrixColorFilter(gray));mark.setAlpha(dark?.16f:.11f);mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);view.addView(mark,new FrameLayout.LayoutParams(dp(132),dp(132),Gravity.CENTER));view.setOnTouchListener((v,e)->{int a=e.getActionMasked();if(a==MotionEvent.ACTION_DOWN){hx=e.getX();hy=e.getY();hSwiping=false;hLocked=false;if(hv!=null)hv.recycle();hv=VelocityTracker.obtain();}if(hv!=null)hv.addMovement(e);float dx=e.getX()-hx,dy=e.getY()-hy;
        if(hSwiping){if(a==MotionEvent.ACTION_MOVE)swipes.swipeMove(dx);else if(a==MotionEvent.ACTION_UP||a==MotionEvent.ACTION_CANCEL){float vx=0;if(hv!=null){hv.computeCurrentVelocity(1000);vx=hv.getXVelocity();}hSwiping=false;swipes.swipeEnd(dx,a==MotionEvent.ACTION_UP?vx:0);}return true;}
        if(a==MotionEvent.ACTION_MOVE&&!hLocked){if(Math.abs(dy)>dp(26))hLocked=true;else if(Math.abs(dx)>dp(26)&&Math.abs(dx)>2.2f*Math.abs(dy)){hLocked=true;if(swipes.swipeStart(dx<0?1:-1)){hSwiping=true;swipes.swipeMove(dx);}}}return true;});return view;}
    void installExtensions(){
        // Retire the incompatible bundled add-on after an upgrade.
        runtime.getWebExtensionController().list().accept(items->main.post(()->{for(WebExtension old:items)if("uBlock0@raymondhill.net".equals(old.id))runtime.getWebExtensionController().uninstall(old);}),error->{});
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/shield/","shield@myhrome.local").accept(extension->main.post(()->{if(isDestroyed())return;ublock=extension;ublock.setMessageDelegate(shieldMessages,"myhrome_shield");}),error->main.post(()->shieldFailure(error)));
        runtime.getWebExtensionController().ensureBuiltIn("resource://android/assets/media-bridge/","media@myhrome.local").accept(extension->main.post(()->{if(isDestroyed())return;bridge=extension;bridge.setMessageDelegate(messages,"myhrome");for(Tab t:tabs){t.session.getWebExtensionController().setMessageDelegate(bridge,messages,"myhrome");if(t.note!=null&&!t.url.startsWith("moz-extension:"))navigate(t,noteUrl(t.note));}}),error->main.post(()->toast(L.t("Nie udało się uruchomić wykrywania mediów"))));
        main.postDelayed(()->{if(!isDestroyed()&&!blockerReady&&blockerError.isEmpty())shieldFailure(new IllegalStateException(L.t("Przekroczono czas przygotowania filtrów")));},90000);
    }
    void shieldFailure(Throwable error){if(isDestroyed())return;blockerError=L.t("Nie udało się uruchomić ochrony: ")+error.getClass().getSimpleName()+". "+String.valueOf(error.getMessage());android.util.Log.e("MyhromeShield",blockerError,error);blockerReady=false;extensionsSettled=true;toast(L.t("Ochrona reklam nie jest aktywna — szczegóły pod ikoną tarczy"));loadPendingTabs();update();}
    final WebExtension.MessageDelegate shieldMessages=new WebExtension.MessageDelegate(){
        @Override public void onConnect(WebExtension.Port port){if(port.sender.session!=null){port.disconnect();return;}shieldPort=port;port.setDelegate(new WebExtension.PortDelegate(){
            @Override public void onPortMessage(Object value,WebExtension.Port p){if(!(value instanceof JSONObject))return;JSONObject message=(JSONObject)value;main.post(()->{if(isDestroyed())return;String type=message.optString("type");if("error".equals(type)){shieldFailure(new IllegalStateException(message.optString("message")));return;}if("lists".equals(type)){listsDate=message.optLong("listsDate",listsDate);listsState=message.optString("listsState");listsError=message.optString("listsError");return;}if("ready".equals(type)||"settings".equals(type)){listsDate=message.optLong("listsDate",listsDate);consentReject="reject".equals(message.optString("consentMode","accept"));manualHosts.clear();JSONArray ms=message.optJSONArray("manual");if(ms!=null)for(int j=0;j<ms.length();j++)manualHosts.add(ms.optString(j));allowedHosts.clear();JSONArray hosts=message.optJSONArray("allow");if(hosts!=null)for(int i=0;i<hosts.length();i++)allowedHosts.add(hosts.optString(i));}if("tap-guard".equals(type)){tapGuardUntil=message.optBoolean("on")?SystemClock.uptimeMillis()+1600:0;return;}blockedTotal=message.optInt("total",blockedTotal);if("ready".equals(type)){blockerReady=true;extensionsSettled=true;blockerError="";android.util.Log.i("MyhromeShield","READY: bundled network and cosmetic filters");loadPendingTabs();}if("settings".equals(type)&&current!=null&&MediaRules.http(current.url))current.session.reload();update();});}
            @Override public void onDisconnect(WebExtension.Port p){if(shieldPort==p)shieldPort=null;}
        });try{JSONObject request=new JSONObject();request.put("type","status");port.postMessage(request);}catch(JSONException ignored){}}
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
        @Override public void onConnect(WebExtension.Port port){Tab owner=null;for(Tab t:tabs)if(port.sender.session!=null&&t.session==port.sender.session)owner=t;if(owner==null&&port.sender.url!=null&&port.sender.url.contains("/note/note.html#"))for(Tab t:tabs)if(t.note!=null&&port.sender.url.endsWith("#"+t.note))owner=t;if(owner==null||owner.ports.size()>=12){port.disconnect();return;}final Tab t=owner;t.ports.add(port);if(t.sync!=null)main.post(()->{try{JSONObject on=new JSONObject();on.put("type","sync");on.put("on",true);port.postMessage(on);if(t.syncApply!=null){JSONObject a=new JSONObject(t.syncApply.toString());a.put("type","sync-apply");port.postMessage(a);}}catch(Exception ignored){}});port.setDelegate(new WebExtension.PortDelegate(){
            @Override public void onPortMessage(Object message,WebExtension.Port p){if(!(message instanceof JSONObject)||!tabs.contains(t))return;JSONObject data=(JSONObject)message;if("form-filled".equals(data.optString("type"))){if(t==current&&!t.priv&&p.sender.session==t.session&&p.sender.isTopLevel()&&t.url.equals(p.sender.url)&&pendingFormToken!=null&&pendingFormToken.equals(data.optString("token"))){pendingFormToken=null;int n=data.optInt("count",0);toast(n>0?L.t("Uzupełniono pola: ")+n:L.t("Nie znaleziono odpowiednich pustych pól formularza."));}return;}if(handleSync(t,data,p))return;if("levels".equals(data.optString("type"))){try{JSONObject r=new JSONObject();r.put("type","levels");r.put("volume",volumeLevel());r.put("brightness",brightnessLevel());p.postMessage(r);}catch(Exception ignored){}return;}
                if("level".equals(data.optString("type"))&&t==current){setLevel(data.optString("kind"),data.optDouble("value",0));return;}
                if("open-tab".equals(data.optString("type"))){String u=data.optString("url");if(MediaRules.http(u)&&tabs.size()<24){Tab n=createTab(true,t.priv);navigate(n,u);toast(L.t("Otwarto w nowej karcie"));}return;}if("toast".equals(data.optString("type"))){if(t==current)toast(data.optString("text"));return;}if("capture".equals(data.optString("type"))&&t==current){requestCapture(t,data.optBoolean("audio"));return;}if("save-player".equals(data.optString("type"))&&current==t&&data.optBoolean("resolve")){String page=data.optString("page");if(MediaRules.http(page)&&Extract.supported(page))download(page,page,t.title!=null&&!t.title.isEmpty()?t.title:L.t("wideo"),"extract",data.optBoolean("audio")?"audio":"original",null);else toast(L.t("Ta strona nie udostępnia pliku. Możesz go nagrać podczas odtwarzania."));return;}
                if("save-player".equals(data.optString("type"))&&current==t){String u=data.optString("url");if(MediaRules.http(u)){String k=data.optBoolean("image")?"image":data.optBoolean("stream")?"stream":MediaRules.kind(u,"");download(u,p.sender.url,MediaRules.filename(u),k!=null?k:data.optBoolean("audio")?"audio":"video",data.optBoolean("only")?"audio":"original",null);}return;}if(!"media".equals(data.optString("type")))return;JSONArray items=data.optJSONArray("items");if(items==null)return;for(int i=0;i<items.length()&&i<150&&t.media.size()<150;i++){JSONObject item=items.optJSONObject(i);if(item==null)continue;String url=item.optString("url"),kind=MediaRules.kind(url,item.optString("type"));if(kind==null&&MediaRules.http(url)){String tag=item.optString("tag");if("VIDEO".equals(tag)||"AUDIO".equals(tag))kind=tag.toLowerCase(Locale.ROOT);}if(kind!=null&&MediaRules.http(url))t.media.put(url,kind);}if(t==current)update();}
            @Override public void onDisconnect(WebExtension.Port p){t.ports.remove(p);}
        });}
    };
    Tab createTab(boolean open){return createTab(open,false);}
    Tab createTab(boolean open,boolean priv){Tab t=new Tab();t.priv=priv;setup(t);tabs.add(t);if(open)t.session.open(runtime);return t;}
    // A tab's GeckoSession with every delegate; also used to bring a crashed tab back.
    String privateContextId;
    String privateContext(){if(privateContextId==null)privateContextId="myhrome-private-"+UUID.randomUUID();return privateContextId;}
    void retirePrivateContext(){if(privateContextId==null)return;for(Tab t:tabs)if(t.priv)return;String id=privateContextId;privateContextId=null;try{runtime.getStorageController().clearDataForSessionContext(id);}catch(Exception ignored){}}
    void setup(Tab t){GeckoSessionSettings.Builder settings=new GeckoSessionSettings.Builder().usePrivateMode(t.priv);if(t.priv)settings.contextId(privateContext());t.session=new GeckoSession(settings.build());if(t.desktop){t.session.getSettings().setUserAgentMode(GeckoSessionSettings.USER_AGENT_MODE_DESKTOP);t.session.getSettings().setViewportMode(GeckoSessionSettings.VIEWPORT_MODE_DESKTOP);}t.session.setNavigationDelegate(new GeckoSession.NavigationDelegate(){
        @Override public void onLocationChange(GeckoSession session,String url,List<GeckoSession.PermissionDelegate.ContentPermission> permissions,Boolean gesture){if(url==null||url.startsWith("data:"))return;if("about:blank".equals(url)){if(t.pendingUrl==null&&!MediaRules.http(t.url))t.url="";}else t.url=url;syncLocation(t,url);if(t==current)update();saveTabs();}
        @Override public void onCanGoBack(GeckoSession session,boolean value){t.canBack=value;if(t==current)update();}
        @Override public void onCanGoForward(GeckoSession session,boolean value){t.canForward=value;if(t==current)update();}
        @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession session,LoadRequest request){String url=request.uri;boolean internal=url.startsWith("moz-extension://")||url.equals("about:blank");if(!MediaRules.http(url)&&!internal)return GeckoResult.fromValue(AllowOrDeny.DENY);if(ThreatProtection.matches(url)){showThreatWarning(t,url);return GeckoResult.fromValue(AllowOrDeny.DENY);}if(SystemClock.uptimeMillis()<tapGuardUntil&&MediaRules.http(url)&&(request.target==TARGET_WINDOW_NEW||!sameSite(t.url,url))){tapRefused();return GeckoResult.fromValue(AllowOrDeny.DENY);}// tracking parameters never reach the server: load the clean address instead
                if(request.target!=TARGET_WINDOW_NEW&&MediaRules.http(url)){String clean=MediaRules.clean(url);if(!clean.equals(url)){session.loadUri(clean);return GeckoResult.fromValue(AllowOrDeny.DENY);}}
                if(request.target==TARGET_WINDOW_NEW&&MediaRules.http(url)){if(request.hasUserGesture&&tabs.size()<24){Tab n=createTab(true,t.priv);n.url=url;select(n);navigate(n,url);}return GeckoResult.fromValue(AllowOrDeny.DENY);}return GeckoResult.fromValue(AllowOrDeny.ALLOW);}
        @Override public GeckoResult<String> onLoadError(GeckoSession session,String url,WebRequestError error){return GeckoResult.fromValue(errorPage(url,error));}
    });t.session.setProgressDelegate(new GeckoSession.ProgressDelegate(){
        @Override public void onPageStart(GeckoSession session,String url){t.loading=true;t.media.clear();if(t==current)beginTransition(url);if(t==current){progress.setVisibility(View.VISIBLE);progress.setProgress(5);}}
        @Override public void onProgressChange(GeckoSession session,int value){if(t==current)progress.setProgress(value);}
        @Override public void onPageStop(GeckoSession session,boolean success){t.loading=false;if(t==current)main.postDelayed(this_::endTransition,300);if(MediaRules.http(t.url))remember(t,"history");if(t==current){progress.setVisibility(View.GONE);update();main.postDelayed(()->captureThumb(t),1200);}}
    });t.session.setContentDelegate(new GeckoSession.ContentDelegate(){
        @Override public void onTitleChange(GeckoSession session,String title){if(title!=null&&!title.isEmpty())t.title=title.length()>180?title.substring(0,180):title;}
        @Override public void onCloseRequest(GeckoSession session){if(tabs.contains(t))close(t);}
        @Override public void onFirstContentfulPaint(GeckoSession session){if(t==current)main.postDelayed(this_::endTransition,60);}
        @Override public void onCrash(GeckoSession session){main.post(()->revive(t));}
        @Override public void onKill(GeckoSession session){main.post(()->revive(t));}
        @Override public void onFullScreen(GeckoSession session,boolean full){if(!full)setLevel("brightness",-1);top.setVisibility(full?View.GONE:View.VISIBLE);bottom.setVisibility(full?View.GONE:View.VISIBLE);}
        @Override public void onExternalResponse(GeckoSession session,WebResponse response){String url=response.uri;if(!MediaRules.http(url)){try{if(response.body!=null)response.body.close();}catch(Exception ignored){}toast(L.t("Ten rodzaj pobierania nie jest obsługiwany"));return;}String kind=MediaRules.kind(url,DownloadFilename.header(response.headers,"Content-Type"));String name="stream".equals(kind)?MediaRules.filename(url):DownloadFilename.resolve(url,response.headers,null);confirmDownload(t,url,name,kind,response);}
        @Override public void onContextMenu(GeckoSession session,int x,int y,ContextElement element){if(MediaRules.http(element.linkUri)){new AlertDialog.Builder(MainActivity.this,dialogTheme()).setItems(new String[]{L.t("Otwórz w nowej karcie"),L.t("Kopiuj adres")},(d,index)->{if(index==0)newTab(element.linkUri);else{((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("Adres"),element.linkUri));toast(L.t("Skopiowano adres"));}}).show();}}
    });t.session.setPromptDelegate(prompts);
        if(bridge!=null)t.session.getWebExtensionController().setMessageDelegate(bridge,messages,"myhrome");if(ublock!=null)t.session.getWebExtensionController().setActionDelegate(ublock,actions);t.session.setPermissionDelegate(permissions);t.session.setMediaSessionDelegate(media(t));t.session.setPrintDelegate(printing(t));
    }
    // A tap on a video armed the guard (video-guard.cjs): the page may not leave the site or open windows.
    static String siteOf(String url){try{String h=Uri.parse(url).getHost();if(h==null)return "";String[] p=h.toLowerCase(Locale.ROOT).split("\\.");if(p.length<=2)return h.toLowerCase(Locale.ROOT);boolean shortSecond=p[p.length-2].matches("com|net|org|gov|edu|ac|co|or|ne|go|mil|biz|info|waw|wroc|krakow|gda|poznan|lodz|art|med|pc|sklep");int n=shortSecond?3:2;StringBuilder b=new StringBuilder();for(int i=p.length-n;i<p.length;i++){if(b.length()>0)b.append('.');b.append(p[i]);}return b.toString();}catch(Exception e){return "";}}
    static boolean sameSite(String a,String b){String x=siteOf(a);return !x.isEmpty()&&x.equals(siteOf(b));}
    void tapRefused(){blockedTotal++;long now=SystemClock.uptimeMillis();if(now-tapToastAt>8000){tapToastAt=now;main.post(()->toast(L.t("Zablokowano przejście z filmu na inną stronę")));}}
    // --- media: keeps playing with the screen off, lock-screen controls, picture in picture -----
    Tab mediaTab;boolean videoFullscreen;android.util.Rational videoAspect=new android.util.Rational(16,9);
    MediaSession.Delegate media(Tab t){return new MediaSession.Delegate(){
        @Override public void onActivated(GeckoSession s,MediaSession ms){t.mediaSession=ms;}
        @Override public void onDeactivated(GeckoSession s,MediaSession ms){if(t.mediaSession==ms)t.mediaSession=null;t.playing=false;if(mediaTab==t){mediaTab=null;MediaService.end(MainActivity.this);}}
        @Override public void onMetadata(GeckoSession s,MediaSession ms,MediaSession.Metadata meta){t.mediaTitle=meta==null?null:meta.title;if(mediaTab==t)reportMedia(t);}
        @Override public void onPlay(GeckoSession s,MediaSession ms){t.mediaSession=ms;t.playing=true;mediaTab=t;reportMedia(t);}
        @Override public void onPause(GeckoSession s,MediaSession ms){t.playing=false;if(mediaTab==t)reportMedia(t);}
        @Override public void onStop(GeckoSession s,MediaSession ms){t.playing=false;if(mediaTab==t){mediaTab=null;MediaService.end(MainActivity.this);}}
        @Override public void onFullscreen(GeckoSession s,MediaSession ms,boolean enabled,MediaSession.ElementMetadata meta){if(t!=current)return;videoFullscreen=enabled;if(meta!=null&&meta.width>0&&meta.height>0){double r=Math.max(1/2.3,Math.min(2.3,(double)meta.width/meta.height));videoAspect=new android.util.Rational((int)Math.round(r*1000),1000);}}
    };}
    void reportMedia(Tab t){String title=t.mediaTitle!=null&&!t.mediaTitle.isEmpty()?t.mediaTitle:t.title;String site=MediaRules.http(t.url)?Uri.parse(t.url).getHost():"";MediaService.report(this,title,site,t.playing);}
    final MediaService.Controls mediaControls=new MediaService.Controls(){
        @Override public void play(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.play();});}
        @Override public void pause(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.pause();});}
        @Override public void stop(){main.post(()->{if(mediaTab!=null&&mediaTab.mediaSession!=null)mediaTab.mediaSession.pause();});}
    };
    @Override protected void onUserLeaveHint(){super.onUserLeaveHint();if(videoFullscreen&&current!=null&&current.playing&&Build.VERSION.SDK_INT>=26)try{enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(videoAspect).build());}catch(Exception ignored){}}
    @Override public void onPictureInPictureModeChanged(boolean pip,android.content.res.Configuration c){super.onPictureInPictureModeChanged(pip,c);if(top!=null&&!videoFullscreen)top.setVisibility(pip?View.GONE:View.VISIBLE);}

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
    void showPasswordsNow(){JSONArray all=Passwords.load(this);LinearLayout list=vertical();Dialog dialog=sheet(L.t("Hasła"),list,0);settingRow(list,L.t("Importuj hasła"),null,()->{dialog.dismiss();choosePasswordCSV();});if(all.length()==0)list.addView(label(L.t("Nie masz jeszcze zapisanych haseł. Myhrome zapyta o zapis po zalogowaniu na stronie."),14,MUTED));
        for(int i=0;i<all.length();i++){JSONObject o=all.optJSONObject(i);if(o==null)continue;String host=hostOf(o.optString("origin")),user=o.optString("username");settingRow(list,host,user.isEmpty()?L.t("(bez nazwy użytkownika)"):user,()->{TextView secret=label("••••••••",17,TEXT);secret.setPadding(dp(22),dp(8),dp(22),dp(4));secret.setTextIsSelectable(true);
            AlertDialog d=new AlertDialog.Builder(this,dialogTheme()).setTitle(host).setMessage(user).setView(secret).setPositiveButton(L.t("Kopiuj hasło"),(x,w)->{((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(L.t("Hasło"),o.optString("password")));toast(L.t("Skopiowano hasło"));}).setNeutralButton(L.t("Pokaż"),null).setNegativeButton(L.t("Usuń"),(x,w)->{JSONArray next=new JSONArray(),cur=Passwords.load(this);for(int k=0;k<cur.length();k++){JSONObject c=cur.optJSONObject(k);if(c!=null&&!o.optString("guid").equals(c.optString("guid")))next.put(c);}Passwords.save(this,next);dialog.dismiss();toast(L.t("Usunięto hasło"));showPasswordsNow();}).create();
            d.setOnShowListener(x->d.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v->secret.setText(o.optString("password"))));d.show();});}}

    void choosePasswordCSV(){
        if(!secureDevice()){toast(L.t("Import wymaga potwierdzenia tożsamości i szyfrowania."));return;}
        try{android.hardware.biometrics.BiometricPrompt.Builder b=new android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle(L.t("Importuj hasła"));
            if(Build.VERSION.SDK_INT>=30)b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_WEAK|android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(new CancellationSignal(),getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){if(isDestroyed())return;new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Importuj hasła")).setMessage(L.t("Plik CSV zawiera jawne hasła. Po imporcie usuń go ręcznie. Istniejące hasła nie zostaną nadpisane.")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Importuj"),(d,w)->{try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),98);}catch(Exception e){toast(L.t("Nie udało się otworzyć pliku."));}}).show();}
            });
        }catch(Exception e){toast(L.t("Import wymaga potwierdzenia tożsamości i szyfrowania."));}
    }
    void importPasswordCSV(Uri uri){
        new Thread(()->{try{PasswordCSV.Result parsed=PasswordCSV.parse(BookmarkIO.read(getContentResolver().openInputStream(uri)));main.post(()->{if(isDestroyed())return;try{int[] counts=Passwords.importCSV(this,parsed);toast(L.t("Dodano hasła: ")+counts[0]+L.t(" · Pominięto: ")+counts[1]);showPasswords();}catch(Exception e){toast(L.t("Nie udało się zaimportować haseł."));}});}catch(Exception e){main.post(()->toast(L.t("Nie udało się zaimportować haseł.")));}},"Myhrome password import").start();
    }
    // --- printing: the page as PDF from Gecko, handed to Android's print service (printers, Save as PDF) ------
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
        address.setOnFocusChangeListener((v,f)->{if(!f&&suggest!=null)suggest.dismiss();expandAddress(f);update();});}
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
    void showSettings(){LinearLayout list=vertical();Dialog dialog=sheet(L.t("Ustawienia"),list,0);Runnable again=()->{dialog.dismiss();showSettings();};
        LinearLayout look=section(list,L.t("Wygląd"));
        choiceRow(look,L.t("Motyw"),THEMES,Math.max(0,Math.min(2,prefs.getInt("theme",0))),i->{prefs.edit().putInt("theme",i).apply();dialog.dismiss();applyTheme();main.postDelayed(this::showSettings,250);});
        String[] langKeys={"system","pl","en"},langNames={L.t("Jak w systemie"),"Polski","English"};int langAt=Math.max(0,Arrays.asList(langKeys).indexOf(prefs.getString("lang","system")));
        choiceRow(look,L.t("Język"),langNames,langAt,i->{prefs.edit().putString("lang",langKeys[i]).commit();dialog.dismiss();restartApp();});
        String[] sizes=new String[TEXT_SIZES.length];int at=2;for(int i=0;i<sizes.length;i++){sizes[i]=TEXT_SIZES[i]+"%";if(TEXT_SIZES[i]==prefs.getInt("textSize",100))at=i;}
        choiceRow(look,L.t("Rozmiar tekstu"),sizes,at,i->{prefs.edit().putInt("textSize",TEXT_SIZES[i]).apply();applyBrowsingPrefs();again.run();});
        switchRow(look,L.t("Animacje"),null,!lowMotion,on->{if(on==lowMotion)toggleEffects();});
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
        valueRow(safe,L.t("Hasła"),null,String.valueOf(Passwords.load(this).length()),()->{dialog.dismiss();showPasswords();});
        valueRow(safe,L.t("Dane formularzy"),null,"›",()->{dialog.dismiss();strictFormAuth(L.t("Dane formularzy"),this::editFormProfile);});
        valueRow(safe,L.t("Myhrome Sync"),null,"›",()->{dialog.dismiss();showLibrarySync();});
        valueRow(safe,L.t("Ochrona przed phishingiem"),null,"›",()->{int n=ThreatProtection.count();String state=n>0?L.t("Adresy na liście: ")+n+" · "+android.text.format.DateFormat.getMediumDateFormat(this).format(new Date(ThreatProtection.updated())):ThreatProtection.running()?L.t("Aktualizuję listę zagrożeń…"):L.t("Lista zagrożeń niedostępna");new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Ochrona przed phishingiem")).setMessage(state).setNegativeButton(L.t("Zamknij"),null).setPositiveButton(L.t("Sprawdź listę zagrożeń"),(d,w)->ThreatProtection.refresh(this)).show();});
        LinearLayout wipe=section(list,L.t("Czyszczenie"));
        valueRow(wipe,L.t("Historia"),null,String.valueOf(history.length()),()->confirm(L.t("Wyczyścić historię?"),null,L.t("Wyczyść"),()->{history=new JSONArray();closedTabs.clear();Vault.write(prefs,"history","[]");toast(L.t("Historia wyczyszczona"));again.run();}));
        valueRow(wipe,L.t("Uprawnienia stron"),L.t("Kamera, mikrofon i lokalizacja zapytają ponownie"),null,()->confirm(L.t("Wyczyścić uprawnienia stron?"),null,L.t("Wyczyść"),()->{SharedPreferences.Editor ed=prefs.edit();for(String k:prefs.getAll().keySet())if(k.startsWith("perm:"))ed.remove(k);ed.apply();toast(L.t("Uprawnienia wyczyszczone"));}));
        valueRow(wipe,L.t("Cookies i dane stron"),L.t("Wylogujesz się ze wszystkich stron"),null,()->confirm(L.t("Wyczyścić cookies i dane stron?"),L.t("Zostaniesz wylogowany ze wszystkich stron."),L.t("Wyczyść"),()->{runtime.getStorageController().clearData(StorageController.ClearFlags.ALL);toast(L.t("Dane stron wyczyszczone"));}));
        LinearLayout app=section(list,"Myhrome");
        valueRow(app,L.t("Domyślna przeglądarka"),null,isDefaultBrowser()?L.t("tak"):L.t("nie"),()->{dialog.dismiss();makeDefault();});
        valueRow(app,L.t("O aplikacji"),null,installedVersion(),()->{dialog.dismiss();showAbout();});}
    void settingRow(LinearLayout list,String title,String value,Runnable run){LinearLayout row=vertical();row.setPadding(dp(4),dp(12),dp(4),dp(12));ripple(row);TextView a=label(title,16,TEXT);TextView b=label(value,13,MUTED);row.addView(a);row.addView(b);row.setOnClickListener(v->run.run());list.addView(row,new LinearLayout.LayoutParams(-1,-2));}
    LinearLayout section(LinearLayout list,String title){TextView h=label(title,13,ACCENT);h.setTypeface(null,Typeface.BOLD);h.setPadding(dp(6),dp(list.getChildCount()==0?2:20),0,dp(8));list.addView(h);
        LinearLayout card=vertical();card.setBackground(background(dark?0xff252629:0xfff2f4f6,0));list.addView(card,new LinearLayout.LayoutParams(-1,-2));return card;}
    LinearLayout baseRow(LinearLayout card,String title,String hint){if(card.getChildCount()>0){View line=new View(this);line.setBackgroundColor(dark?0xff313236:0xffe3e6ea);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,1);lp.setMarginStart(dp(16));card.addView(line,lp);}
        LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setMinimumHeight(dp(54));row.setPadding(dp(16),dp(10),dp(14),dp(10));ripple(row);
        LinearLayout text=vertical();text.addView(label(title,15,TEXT));if(hint!=null&&!hint.isEmpty()){TextView h=label(hint,12,MUTED);h.setPadding(0,dp(2),dp(8),0);text.addView(h);}row.addView(text,new LinearLayout.LayoutParams(0,-2,1));card.addView(row,new LinearLayout.LayoutParams(-1,-2));return row;}
    void valueRow(LinearLayout card,String title,String hint,String value,Runnable run){LinearLayout row=baseRow(card,title,hint);if(value!=null){TextView v=label(value,14,MUTED);v.setSingleLine(true);row.addView(v);}TextView arrow=label("›",20,MUTED);arrow.setPadding(dp(8),0,0,dp(2));row.addView(arrow);row.setOnClickListener(x->run.run());}
    void choiceRow(LinearLayout card,String title,String[] options,int selected,java.util.function.IntConsumer pick){valueRow(card,title,null,options[Math.max(0,Math.min(options.length-1,selected))],()->new AlertDialog.Builder(this,dialogTheme()).setTitle(title).setSingleChoiceItems(options,selected,(d,i)->{d.dismiss();if(i!=selected)pick.accept(i);}).show());}
    void switchRow(LinearLayout card,String title,String hint,boolean on,java.util.function.Consumer<Boolean> change){LinearLayout row=baseRow(card,title,hint);Switch sw=new Switch(this);sw.setChecked(on);sw.setClickable(false);sw.setFocusable(false);
        int[][] st={{android.R.attr.state_checked},{}};sw.setThumbTintList(new android.content.res.ColorStateList(st,new int[]{ACCENT,dark?0xffb0b2b6:0xffffffff}));sw.setTrackTintList(new android.content.res.ColorStateList(st,new int[]{(ACCENT&0x00ffffff)|0x66000000,dark?0xff4a4c50:0xffc5cad0}));row.addView(sw);
        row.setOnClickListener(x->{sw.setChecked(!sw.isChecked());change.accept(sw.isChecked());});}
    void confirm(String title,String message,String action,Runnable run){AlertDialog.Builder b=new AlertDialog.Builder(this,dialogTheme()).setTitle(title).setPositiveButton(action,(d,w)->run.run()).setNegativeButton(L.t("Anuluj"),null);if(message!=null)b.setMessage(message);b.show();}
    boolean isDefaultBrowser(){try{android.app.role.RoleManager rm=getSystemService(android.app.role.RoleManager.class);return rm!=null&&rm.isRoleHeld(android.app.role.RoleManager.ROLE_BROWSER);}catch(Exception e){return false;}}
    void makeDefault(){try{android.app.role.RoleManager rm=getSystemService(android.app.role.RoleManager.class);if(rm!=null&&rm.isRoleAvailable(android.app.role.RoleManager.ROLE_BROWSER)&&!rm.isRoleHeld(android.app.role.RoleManager.ROLE_BROWSER)){startActivityForResult(rm.createRequestRoleIntent(android.app.role.RoleManager.ROLE_BROWSER),77);return;}}catch(Exception ignored){}try{startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS));}catch(Exception e){toast(L.t("Ustaw w ustawieniach systemu: Aplikacje domyślne"));}}

    // --- page to page: the old page (snapshot) melts into a blur, the new page fades in under it, still blurred
    // behind its veil (page-veil.cjs), and then comes into focus.
    final MainActivity this_=this;ImageView fade;boolean fading;int fadeSeq;
    void beginTransition(String url){if(!MediaRules.http(url)||fading||swipeAnimating||turning||lowMotion||isDestroyed())return;fading=true;int seq=++fadeSeq;
        if(fade==null||fade.getParent()!=content){fade=new ImageView(this);fade.setScaleType(ImageView.ScaleType.FIT_XY);content.addView(fade,new FrameLayout.LayoutParams(-1,-1));}
        fade.animate().cancel();fade.setAlpha(1f);fade.setImageDrawable(null);
        if(web.getVisibility()==View.VISIBLE){try{web.capturePixels().accept(b->{if(b!=null&&fading&&seq==fadeSeq)showFade(b);},e->{});}catch(Exception e){fading=false;}}
        else if(home.getWidth()>0){Bitmap b=Bitmap.createBitmap(home.getWidth(),home.getHeight(),Bitmap.Config.ARGB_8888);home.draw(new Canvas(b));showFade(b);}
        main.postDelayed(()->{if(seq==fadeSeq)endTransition();},3500);}
    void showFade(Bitmap b){fade.setImageBitmap(b);fade.setVisibility(View.VISIBLE);fade.bringToFront();if(puller!=null)puller.bringToFront();
        if(Build.VERSION.SDK_INT>=31){ValueAnimator a=ValueAnimator.ofFloat(0f,22f);a.setDuration(340);a.addUpdateListener(v->{float r=(float)v.getAnimatedValue();if(fade!=null)fade.setRenderEffect(r<.5f?null:android.graphics.RenderEffect.createBlurEffect(r,r,Shader.TileMode.CLAMP));});a.start();}}
    void endTransition(){if(!fading)return;fading=false;fadeSeq++;if(fade==null||fade.getVisibility()!=View.VISIBLE)return;fade.animate().alpha(0f).setDuration(420).withEndAction(()->{fade.setVisibility(View.GONE);fade.setImageDrawable(null);if(Build.VERSION.SDK_INT>=31)fade.setRenderEffect(null);fade.setAlpha(1f);}).start();}

    // --- crashed tabs, error pages ----------------------------------------------------------
    void revive(Tab t){if(!tabs.contains(t)||isDestroyed())return;long now=SystemClock.uptimeMillis();boolean again=now-t.crashedAt<20000;t.crashedAt=now;boolean shown=web.getSession()==t.session;if(shown)web.releaseSession();try{t.session.close();}catch(Exception ignored){}
        setup(t);t.session.open(runtime);if(t==current){web.setSession(t.session);t.session.setActive(true);}
        if(MediaRules.http(t.url)&&!again){t.session.loadUri(t.url);if(t==current)toast(L.t("Strona przestała działać. Wczytuję ją ponownie."));}else if(t==current)toast(L.t("Strona znowu przestała działać. Odśwież ją, kiedy zechcesz."));update();}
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
    GeckoSession.PermissionDelegate.Callback androidPermissions;
    final GeckoSession.PermissionDelegate permissions=new GeckoSession.PermissionDelegate(){
        @Override public void onAndroidPermissionsRequest(GeckoSession session,String[] wanted,Callback callback){if(wanted==null||wanted.length==0){callback.grant();return;}boolean all=true;for(String w:wanted)if(checkSelfPermission(w)!=PackageManager.PERMISSION_GRANTED)all=false;if(all){callback.grant();return;}if(androidPermissions!=null)androidPermissions.reject();androidPermissions=callback;requestPermissions(wanted,96);}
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
        if(t==null||t.session!=session||origin==null)return GeckoResult.fromValue(deny);
        final String page=t.url,key="perm:origin:"+origin+":"+kind;
        String saved=t.priv?null:prefs.getString(key,null);
        if("allow".equals(saved))return GeckoResult.fromValue(allow);if("deny".equals(saved))return GeckoResult.fromValue(deny);
        GeckoResult<Integer> result=new GeckoResult<>();main.post(()->{
            if(isDestroyed()||current!=t||t.session!=session||!Objects.equals(page,t.url)){try{result.complete(deny);}catch(Exception ignored){}return;}
            AlertDialog dialog=new AlertDialog.Builder(this,dialogTheme()).setTitle(origin).setMessage(question)
                .setPositiveButton(L.t("Zezwól"),(d,w)->{boolean valid=current==t&&t.session==session&&Objects.equals(page,t.url)&&!isDestroyed();if(valid&&!t.priv)prefs.edit().putString(key,"allow").apply();try{result.complete(valid?allow:deny);}catch(Exception ignored){}})
                .setNegativeButton(L.t("Odmów"),(d,w)->{if(!t.priv&&current==t&&t.session==session&&Objects.equals(page,t.url))prefs.edit().putString(key,"deny").apply();try{result.complete(deny);}catch(Exception ignored){}}).create();
            dialog.setOnCancelListener(d->{try{result.complete(deny);}catch(Exception ignored){}});dialog.show();
        });return result;
    }
    void newTab(String url){if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}Tab t=createTab(true);if(MediaRules.http(url))t.url=url;select(t);if(MediaRules.http(url))navigate(t,url);}
    void select(Tab t){if(!tabs.contains(t))return;
        // a private tab never shows up in screenshots, screen recording or the recent apps preview
        if(t.priv)getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);if(current!=t)stopCapture();address.clearFocus();for(Tab a:tabs){a.session.setActive(a==t);if(a.session.isOpen())runtime.getWebExtensionController().setTabActive(a.session,a==t);}if(web.getSession()!=null)web.releaseSession();current=t;if(t.session.isOpen())web.setSession(t.session);else main.post(()->{if(current==t&&t.session.isOpen())web.setSession(t.session);});update();}
    void update(){if(isDestroyed()||current==null)return;if(!address.hasFocus())address.setText("about:blank".equals(current.url)?"":current.url);boolean start=current.url.isEmpty()||current.url.equals("about:blank")||!extensionsSettled;home.setVisibility(start?View.VISIBLE:View.GONE);web.setVisibility(start?View.GONE:View.VISIBLE);tabsButton.setText(tabs.size()>99?":D":String.valueOf(tabs.size()));tabsButton.setContentDescription(L.t("Karty: ")+tabs.size());tabsButton.setTextSize(tabs.size()>9?10:12);tabsButton.setTypeface(null,Typeface.BOLD);GradientDrawable sq=new GradientDrawable();sq.setStroke(dp(2),TEXT);sq.setCornerRadius(dp(4));android.graphics.drawable.RippleDrawable rp=new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),new android.graphics.drawable.InsetDrawable(sq,dp(11)),background(0xff000000,24));tabsButton.setBackground(rp);boolean page=MediaRules.http(current.url);boolean marked=page&&bookmarked(current.url);star.setVisibility(page&&!address.hasFocus()?View.VISIBLE:View.GONE);star.setImageDrawable(new Glyph(marked?"star-on":"star",marked?ACCENT:MUTED,dp(20)));star.setContentDescription(marked?L.t("Usuń z zakładek"):L.t("Dodaj do zakładek"));back.setAlpha(current.canBack?1:.3f);forward.setAlpha(current.canForward?1:.3f);media.setText(current.media.isEmpty()?"↓":"↓ "+current.media.size());media.setTextSize(16);address.setBackground(background(current.priv?(dark?0xff3b2f5c:0xffe6defa):RAISED,23));address.setHint(current.priv?L.t("Karta prywatna: wyszukaj lub wpisz adres"):L.t("Wyszukaj lub wpisz adres"));
        if(current.note!=null){if(!address.hasFocus())address.setText("");address.setHint(L.t("Notatka"));}
        boolean syncable=(page||current.note!=null)&&!current.priv;syncIcon.setVisibility(syncable&&!address.hasFocus()?View.VISIBLE:View.GONE);syncIcon.setImageDrawable(new Glyph("sync",current.sync!=null?ACCENT:MUTED,dp(20)));syncIcon.setContentDescription(current.sync!=null?L.t("Zsynchronizowano z ")+current.sync.peer.name:L.t("Synchronizuj kartę"));
        star.setVisibility(page&&!address.hasFocus()?View.VISIBLE:View.GONE);addressIcons();}
    // the address text ends before the icons inside the field (sync at the end, the star before it)
    void addressIcons(){if(address.hasFocus())return;boolean sv=syncIcon.getVisibility()==View.VISIBLE,st=star.getVisibility()==View.VISIBLE;FrameLayout.LayoutParams lp=(FrameLayout.LayoutParams)star.getLayoutParams();int m=sv?dp(38):0;if(lp.rightMargin!=m){lp.rightMargin=m;star.setLayoutParams(lp);}int end=(sv?dp(38):0)+(st?dp(40):0);address.setPadding(dp(16),0,Math.max(dp(14),end+dp(6)),0);}
    void go(String input){if(suggest!=null)suggest.dismiss();String url=MediaRules.address(input);if(url==null){toast(L.t("Nieprawidłowy lub nieobsługiwany adres"));return;}((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(address.getWindowToken(),0);address.clearFocus();if(current==null)newTab(url);else{navigate(current,url);update();}}
    void showThreatWarning(Tab t,String url){main.post(()->{if(!isDestroyed()&&current==t){String host=SecurityBoundaries.origin(url);new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Zablokowano zgłoszony adres phishingowy.")).setMessage(host==null?"":host).setPositiveButton(L.t("Zamknij"),null).show();}});}
    void navigate(Tab t,String url){if(ThreatProtection.matches(url)){t.pendingUrl=null;showThreatWarning(t,url);return;}t.url=url;if(!extensionsSettled){t.pendingUrl=url;return;}t.pendingUrl=null;t.session.loadUri(url);}
    void loadPendingTabs(){for(Tab t:tabs){if(t.pendingUrl!=null){String url=t.pendingUrl;t.pendingUrl=null;if(ThreatProtection.matches(url))showThreatWarning(t,url);else t.session.loadUri(url);}}}
    // every tab goes; one new empty tab stays, like a fresh start
    void rememberClosed(Tab t){if(t!=null&&!t.priv&&MediaRules.http(t.url)){closedTabs.addLast(t.url);while(closedTabs.size()>20)closedTabs.removeFirst();}}
    void reopenClosedTab(){if(closedTabs.isEmpty()){toast(L.t("Brak zamkniętych kart"));return;}if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return;}newTab(closedTabs.removeLast());}
    void closeAllTabs(){for(Tab t:new ArrayList<>(tabs)){rememberClosed(t);tabs.remove(t);endTab(t);if(web.getSession()==t.session)web.releaseSession();t.session.close();}retirePrivateContext();current=null;newTab(null);saveTabs();toast(L.t("Zamknięto wszystkie karty"));}
    void close(Tab t){if(!tabs.remove(t))return;rememberClosed(t);endTab(t);if(current==t&&web.getSession()!=null)web.releaseSession();t.session.close();if(t.priv)retirePrivateContext();if(current==t){if(tabs.isEmpty())newTab(null);else select(tabs.get(tabs.size()-1));}else update();saveTabs();}
    // Tab switcher: a grid of page snapshots, like Chrome. The current page is captured first, so it is fresh.
    void showTabs(){if(current!=null&&web.getVisibility()==View.VISIBLE&&web.getSession()==current.session){Tab t=current;boolean[] shown={false};Runnable open=()->{if(!shown[0]){shown[0]=true;tabGrid();}};try{web.capturePixels().accept(b->{if(b!=null){int w=Math.max(1,b.getWidth()*2/3),h=Math.max(1,b.getHeight()*2/3);t.thumb=Bitmap.createScaledBitmap(b,w,h,true);}main.post(open);},e->main.post(open));}catch(Exception e){open.run();}main.postDelayed(open,350);}else tabGrid();}
    void tabGrid(){Dialog dialog=new Dialog(this,dark?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);LinearLayout page=vertical();page.setBackgroundColor(dark?0xff111213:0xfff1f3f4);
        // a real toolbar like the browser's own: panel colour, full width, a shadow line under it
        LinearLayout head=horizontal();head.setGravity(Gravity.CENTER_VERTICAL);head.setBackgroundColor(PANEL);head.setPadding(dp(4),0,dp(6),0);head.setElevation(dp(3));
        head.addView(barIcon("close",L.t("Wróć do strony"),dialog::dismiss),new LinearLayout.LayoutParams(dp(48),dp(48)));
        TextView title=label(tabs.size()==1?L.t("1 karta"):tabs.size()+(tabs.size()<5?L.t(" karty"):L.t(" kart")),18,TEXT);title.setTypeface(null,Typeface.BOLD);title.setPadding(dp(8),0,0,0);head.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        TextView closeAll=label(L.t("Zamknij wszystkie"),14,ACCENT);closeAll.setGravity(Gravity.CENTER);closeAll.setPadding(dp(12),0,dp(12),0);closeAll.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,20)));closeAll.setContentDescription(L.t("Zamknij wszystkie karty"));
        closeAll.setOnClickListener(v->new AlertDialog.Builder(this,dialogTheme()).setTitle(tabs.size()==1?L.t("Zamknąć kartę?"):L.t("Zamknąć wszystkie karty (")+tabs.size()+")?").setPositiveButton(L.t("Zamknij"),(d,w)->{dialog.dismiss();closeAllTabs();}).setNegativeButton(L.t("Anuluj"),null).show());
        head.addView(closeAll,new LinearLayout.LayoutParams(-2,dp(40)));
        head.addView(barIcon("private",L.t("Nowa karta prywatna"),()->{dialog.dismiss();select(createTab(true,true));}),new LinearLayout.LayoutParams(dp(48),dp(48)));
        head.addView(barIcon("tab",L.t("Nowa karta"),()->{dialog.dismiss();newTab(null);}),new LinearLayout.LayoutParams(dp(48),dp(48)));
        page.addView(head,new LinearLayout.LayoutParams(-1,dp(56)));
        // Android 15 draws this window edge to edge: the toolbar grows under the status bar, the grid ends above the navigation bar
        page.setOnApplyWindowInsetsListener((v,ins)->{int topInset=ins.getSystemWindowInsetTop(),bottomInset=ins.getSystemWindowInsetBottom();head.setPadding(dp(4),topInset,dp(6),0);head.getLayoutParams().height=dp(56)+topInset;head.requestLayout();page.setPadding(0,0,0,bottomInset);return ins;});View shade=new View(this);shade.setBackgroundColor(RAISED);page.addView(shade,new LinearLayout.LayoutParams(-1,1));
        // one row of cards scrolled sideways, like recent apps: swipe a card up to close it. Cards keep one size in any orientation.
        android.util.DisplayMetrics dm=getResources().getDisplayMetrics();int screenW=dm.widthPixels,screenH=dm.heightPixels;int cardH=Math.min(Math.round(Math.min(dp(230),screenW*.62f)*1.6f),screenH-dp(200)),cardW=Math.round(cardH/1.6f);
        HorizontalScrollView scroll=new HorizontalScrollView(this);scroll.setHorizontalScrollBarEnabled(false);scroll.setClipToPadding(false);scroll.setFillViewport(true);LinearLayout grid=horizontal();grid.setGravity(Gravity.CENTER_VERTICAL);grid.setPadding(Math.max(dp(12),(screenW-cardW)/2-dp(8)),0,Math.max(dp(12),(screenW-cardW)/2-dp(8)),0);grid.setClipChildren(false);grid.setClipToPadding(false);scroll.addView(grid,new FrameLayout.LayoutParams(-2,-1));page.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        TextView hint=label(L.t("Przesuń kartę w górę, aby ją zamknąć"),13,MUTED);hint.setGravity(Gravity.CENTER);hint.setPadding(0,dp(6),0,dp(18));page.addView(hint,new LinearLayout.LayoutParams(-1,-2));int delay=0;View focus=null;
        for(Tab t:new ArrayList<>(tabs)){FrameLayout card=new FrameLayout(this);GradientDrawable bg=background(PANEL,18);if(t==current)bg.setStroke(dp(3),ACCENT);else if(t.priv)bg.setStroke(dp(2),0xff8e7cc3);card.setBackground(bg);card.setClipToOutline(true);card.setElevation(dp(t==current?6:2));
            LinearLayout col=vertical();ImageView shot=new ImageView(this);shot.setBackgroundColor(t.priv?(dark?0xff2a2440:0xffece6fb):(dark?0xff222326:0xffffffff));
            if(t.thumb!=null){Bitmap bm=t.thumb;shot.setImageBitmap(bm);shot.setScaleType(ImageView.ScaleType.MATRIX);shot.addOnLayoutChangeListener((v,l,tp,r,b,ol,ot,or,ob)->{if(r-l<=0)return;float sc=(r-l)/(float)bm.getWidth();android.graphics.Matrix m=new android.graphics.Matrix();m.setScale(sc,sc);shot.setImageMatrix(m);});}
            else{shot.setScaleType(ImageView.ScaleType.CENTER);if(t.url.isEmpty()||"about:blank".equals(t.url)){shot.setImageDrawable(getDrawable(R.mipmap.ic_launcher));shot.setImageAlpha(60);}}
            col.addView(shot,new LinearLayout.LayoutParams(-1,0,1));LinearLayout bar=horizontal();bar.setPadding(dp(10),dp(6),dp(2),dp(6));String host=MediaRules.http(t.url)?Uri.parse(t.url).getHost():null;
            TextView name=label((t.priv?"◐ ":"")+(t.url.isEmpty()||"about:blank".equals(t.url)?L.t("Nowa karta"):t.title),13,TEXT);name.setSingleLine(true);name.setEllipsize(android.text.TextUtils.TruncateAt.END);bar.addView(name,new LinearLayout.LayoutParams(0,-2,1));
            TextView x=label("×",20,MUTED);x.setGravity(Gravity.CENTER);x.setContentDescription(L.t("Zamknij kartę ")+t.title);ripple(x);bar.addView(x,new LinearLayout.LayoutParams(dp(36),dp(32)));col.addView(bar);card.addView(col,new FrameLayout.LayoutParams(-1,-1));
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(cardW,cardH);lp.setMargins(dp(8),0,dp(8),0);grid.addView(card,lp);
            card.setOnClickListener(v->{dialog.dismiss();select(t);});ripple(card);card.setBackground(bg);card.setContentDescription((t==current?L.t("Bieżąca karta: "):L.t("Karta: "))+t.title+(host!=null?", "+host:""));
            Runnable gone=()->{if(!lowMotion)android.transition.TransitionManager.beginDelayedTransition(grid);grid.removeView(card);close(t);int n=tabs.size();title.setText(n==1?L.t("1 karta"):n+(n<5?L.t(" karty"):L.t(" kart")));if(grid.getChildCount()==0)dialog.dismiss();};
            x.setOnClickListener(v->card.animate().alpha(0).scaleX(.8f).scaleY(.8f).setDuration(lowMotion?60:170).withEndAction(gone).start());
            // swipe a card up to close its tab; sideways moves scroll the row
            int slop=android.view.ViewConfiguration.get(this).getScaledTouchSlop();float[] st=new float[2];boolean[] drag={false};android.view.VelocityTracker[] vt={null};
            card.setOnTouchListener((v,e)->{switch(e.getActionMasked()){
                case MotionEvent.ACTION_DOWN:st[0]=e.getRawX();st[1]=e.getRawY();drag[0]=false;if(vt[0]!=null)vt[0].recycle();vt[0]=android.view.VelocityTracker.obtain();vt[0].addMovement(e);return false;
                case MotionEvent.ACTION_MOVE:{if(vt[0]!=null)vt[0].addMovement(e);float dx=e.getRawX()-st[0],dy=e.getRawY()-st[1];
                    if(!drag[0]&&dy<-slop*.6f&&Math.abs(dy)>Math.abs(dx)*1.2f){drag[0]=true;card.setPressed(false);card.cancelLongPress();v.getParent().requestDisallowInterceptTouchEvent(true);}
                    if(drag[0]){float up=Math.min(0,dy);card.setTranslationY(up);card.setAlpha(Math.max(.15f,1+up/(cardH*1.1f)));return true;}return false;}
                case MotionEvent.ACTION_UP:case MotionEvent.ACTION_CANCEL:{boolean was=drag[0];drag[0]=false;float vy=0;if(vt[0]!=null){vt[0].addMovement(e);vt[0].computeCurrentVelocity(1000);vy=vt[0].getYVelocity();vt[0].recycle();vt[0]=null;}if(!was)return false;
                    if(e.getActionMasked()==MotionEvent.ACTION_UP&&(card.getTranslationY()<-cardH*.3f||vy<-dp(800)))card.animate().translationY(-cardH*1.5f).alpha(0).setDuration(lowMotion?60:180).withEndAction(gone).start();
                    else card.animate().translationY(0).alpha(1).setDuration(lowMotion?60:200).start();return true;}
                default:return false;}});
            if(!lowMotion){card.setAlpha(0);card.setScaleX(.92f);card.setScaleY(.92f);card.animate().alpha(1).scaleX(1).scaleY(1).setStartDelay(delay).setDuration(200).start();delay+=25;}if(t==current)focus=card;}
        dialog.setContentView(page);Window win=dialog.getWindow();if(win!=null){win.setStatusBarColor(PANEL);win.setNavigationBarColor(dark?0xff111213:0xfff1f3f4);if(!dark)win.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);if(!lowMotion)win.setWindowAnimations(android.R.style.Animation_Dialog);}
        dialog.show();final View f=focus;if(f!=null)scroll.post(()->scroll.scrollTo(Math.max(0,f.getLeft()-(screenW-cardW)/2),0));}
    void showShield(){String host=current!=null&&MediaRules.http(current.url)?Uri.parse(current.url).getHost():null;boolean allowed=host!=null&&allowedHosts.contains(host);AlertDialog.Builder dialog=new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Ochrona witryny")).setMessage(!blockerReady?(blockerError.isEmpty()?L.t("Przygotowuję filtry…"):blockerError):L.t("Ochrona ")+(allowed?L.t("wyłączona dla tej strony"):"aktywna")+L.t("\nReklamy, trackery, cookies, powiadomienia i nakładki\nZablokowane żądania w tej sesji: ")+blockedTotal).setPositiveButton(L.t("Zamknij"),null);if(blockerReady&&host!=null)dialog.setNeutralButton(allowed?L.t("Włącz dla strony"):L.t("Wyłącz dla strony"),(d,which)->{if(shieldPort==null){toast(L.t("Ochrona ponownie nawiązuje połączenie"));return;}try{JSONObject message=new JSONObject();message.put("type","toggle");message.put("host",host);shieldPort.postMessage(message);}catch(JSONException ignored){}});if(host!=null&&blockerReady)dialog.setNegativeButton(manualHosts.contains(host)?"Cookies: automatycznie":L.t("Cookies: ręcznie"),(v,w)->{if(shieldPort!=null)try{shieldPort.postMessage(new JSONObject().put("type","consent").put("host",host));}catch(Exception ignored){}});dialog.show();}
    void showMedia(){Tab t=current;if(t==null||!MediaRules.http(t.url)){toast(L.t("Najpierw otwórz stronę"));return;}for(WebExtension.Port port:new ArrayList<>(t.ports))try{JSONObject request=new JSONObject();request.put("type","scan");port.postMessage(request);}catch(Exception ignored){}main.postDelayed(()->{if(!isDestroyed()&&current==t)mediaDialog(t);},350);}
    void mediaDialog(Tab t){ArrayList<String> urls=new ArrayList<>(t.media.keySet());if(urls.isEmpty()){new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Zapisz na później")).setMessage(L.t("Nie wykryto plików. Uruchom odtwarzanie i ponów wyszukiwanie. Materiał może korzystać z chronionego lub nieobsługiwanego odtwarzacza.")).setPositiveButton("OK",null).show();return;}String[] labels=new String[urls.size()];for(int i=0;i<labels.length;i++){String url=urls.get(i);labels[i]=("stream".equals(t.media.get(url))?L.t("Strumień · "):"audio".equals(t.media.get(url))?"Audio · ":L.t("Wideo · "))+MediaRules.filename(url);}new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Wykryte media")).setItems(labels,(d,i)->confirmDownload(t,urls.get(i),MediaRules.filename(urls.get(i)),t.media.get(urls.get(i)),null)).setNegativeButton(L.t("Zamknij"),null).show();}
    void confirmDownload(Tab t,String url,String name,String kind,WebResponse response){if(!MediaRules.http(url))return;final boolean[] accepted={false};boolean risky=ThreatRules.risky(name,response==null?null:DownloadFilename.header(response.headers,"Content-Type"));AlertDialog dialog=new AlertDialog.Builder(this,dialogTheme()).setTitle(risky?L.t("Uwaga: plik wykonywalny"):L.t("Zapisz na później")).setMessage(name+(risky?"\n\n"+L.t("Zapisz tylko z zaufanego źródła."):"")+"\n\nPobrane / Myhrome"+("stream".equals(kind)?L.t("\nZapis HLS / DASH do MP4."):"")).setPositiveButton(L.t("Zapisz plik"),(d,i)->{accepted[0]=true;download(url,t.url,name,kind,"original",response);}).setNegativeButton(L.t("Anuluj"),null).create();if("video".equals(kind)||"stream".equals(kind))dialog.setButton(AlertDialog.BUTTON_NEUTRAL,L.t("Tylko audio"),(d,i)->{accepted[0]=true;download(url,t.url,name,kind,"audio",response);});dialog.setOnDismissListener(d->{if(!accepted[0]&&response!=null&&response.body!=null)try{response.body.close();}catch(Exception ignored){}});dialog.show();}
    void download(String url,String referer,String name,String kind,String mode,WebResponse response){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},82);DownloadService.enqueue(this,url,referer,name,kind,mode,response);toast(L.t("Dodano do pobierania"));}
    Dialog downloadsDialog;
    static final class DownloadRow {TextView name,detail;ProgressBar bar;TextView cancel;}
    void showDownloads(){
        if(downloadsDialog!=null&&downloadsDialog.isShowing())return;
        LinearLayout list=vertical(),active=vertical(),completed=vertical();list.addView(active);list.addView(completed);
        Dialog dialog=sheet(L.t("Pobrane"),list,0);downloadsDialog=dialog;
        Map<Integer,DownloadRow> rows=new LinkedHashMap<>();
        String[] last={null};Runnable refresh=new Runnable(){public void run(){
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
                r.detail.setText(detail);boolean unknown=st.percent<0||st.cancelled;if(r.bar.isIndeterminate()!=unknown)r.bar.setIndeterminate(unknown);if(!unknown)r.bar.setProgress(st.percent);r.cancel.setEnabled(!st.cancelled);r.cancel.setAlpha(st.cancelled?.4f:1f);
            }
            String stored=Vault.read(prefs,"downloads","[]"),key=stored+"|"+states.isEmpty();if(!key.equals(last[0])){last[0]=key;completed.removeAllViews();JSONArray entries;try{entries=new JSONArray(stored);}catch(Exception e){entries=new JSONArray();}
                if(entries.length()==0&&states.isEmpty()){TextView empty=label(L.t("Brak pobrań"),15,MUTED);empty.setPadding(dp(4),dp(16),dp(4),dp(16));completed.addView(empty);}
                if(entries.length()>0){TextView heading=label(L.t("Ukończone"),13,MUTED);heading.setPadding(dp(4),dp(12),0,dp(4));completed.addView(heading);}
                for(int i=0;i<entries.length()&&i<200;i++){JSONObject item=entries.optJSONObject(i);if(item==null)continue;LinearLayout row=horizontal();TextView name=label(item.optString("name"),15,TEXT);name.setPadding(dp(4),dp(14),dp(8),dp(14));name.setOnClickListener(v->openDownloadedFile(item));row.addView(name,new LinearLayout.LayoutParams(0,-2,1));row.addView(action("×",L.t("Usuń ")+item.optString("name"),()->{dialog.dismiss();removeDownload(item);}));completed.addView(row);}
                if(entries.length()>0){TextView clear=action(L.t("Wyczyść listę"),L.t("Wyczyść listę pobranych"),()->{Vault.write(prefs,"downloads","[]");toast(L.t("Lista wyczyszczona. Pliki zostały w Pobrane / Myhrome."));});clear.setTextSize(15);clear.setTextColor(ACCENT);completed.addView(clear);}
            }
            main.postDelayed(this,500);
        }};
        dialog.setOnDismissListener(x->{main.removeCallbacks(refresh);if(downloadsDialog==dialog)downloadsDialog=null;});refresh.run();
    }
    void openDownloadedFile(JSONObject item){String name=item.optString("name"),mime=item.optString("mime");Runnable open=()->{try{Uri uri=Uri.parse(item.getString("uri"));if(!"content".equals(uri.getScheme()))return;startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));}catch(Exception error){toast(L.t("Otwórz folder Pobrane / Myhrome w menedżerze plików"));}};if(ThreatRules.risky(name,mime))new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Uwaga: plik wykonywalny")).setMessage(name+"\n\n"+L.t("Otwieraj tylko pliki z zaufanego źródła.")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Otwórz"),(d,w)->open.run()).show();else open.run();}
    void removeDownload(JSONObject item){String uri=item.optString("uri");new AlertDialog.Builder(this,dialogTheme()).setTitle(item.optString("name")).setItems(new String[]{L.t("Usuń plik z telefonu"),L.t("Usuń tylko z listy")},(d,w)->{if(w==1){forgetDownload(uri);showDownloads();return;}deleteFile(Uri.parse(uri));}).setNegativeButton(L.t("Anuluj"),null).show();}
    void deleteFile(Uri uri){try{getContentResolver().delete(uri,null,null);forgetDownload(uri.toString());toast(L.t("Usunięto plik"));showDownloads();}catch(SecurityException e){
            // a file from before a reinstall is no longer ours: Android asks the user to confirm
            if(Build.VERSION.SDK_INT>=30)try{pendingDelete=uri;startIntentSenderForResult(android.provider.MediaStore.createDeleteRequest(getContentResolver(),java.util.Collections.singletonList(uri)).getIntentSender(),95,null,0,0,0);return;}catch(Exception ignored){}
            toast(L.t("Nie udało się usunąć pliku"));}catch(Exception e){forgetDownload(uri.toString());toast(L.t("Plik już nie istnieje, usunięto z listy"));showDownloads();}}
    void forgetDownload(String uri){try{JSONArray old=new JSONArray(Vault.read(prefs,"downloads","[]")),next=new JSONArray();for(int i=0;i<old.length();i++){JSONObject o=old.optJSONObject(i);if(o!=null&&!uri.equals(o.optString("uri")))next.put(o);}Vault.write(prefs,"downloads",next.toString());}catch(Exception ignored){}}
    void remember(Tab t,String key){if(!MediaRules.http(t.url)||(t.priv&&key.equals("history")))return;try{JSONArray old=key.equals("history")?history:bookmarks,next=new JSONArray();JSONObject item=new JSONObject();item.put("url",t.url);item.put("title",t.title);if(key.equals("history"))item.put("time",System.currentTimeMillis());next.put(item);for(int i=0;i<old.length()&&next.length()<(key.equals("history")?200:BookmarkIO.LIMIT);i++){JSONObject value=old.optJSONObject(i);if(value!=null&&!t.url.equals(value.optString("url")))next.put(value);}if(key.equals("history"))history=next;else bookmarks=next;Vault.write(prefs,key,next.toString());}catch(Exception ignored){}}
    void showList(JSONArray list,String title){String[] names=new String[list.length()];for(int i=0;i<names.length;i++)names[i]=list.optJSONObject(i).optString("title");new AlertDialog.Builder(this,dialogTheme()).setTitle(title).setItems(names,(d,i)->go(list.optJSONObject(i).optString("url"))).setNegativeButton(L.t("Zamknij"),null).show();}
    // Menu like Chrome's: page navigation as an icon row on top, then the rest.
    // The menu: navigation icons on top, then what you do with tabs, with this page, with your own things, settings.
    void showMenu(){if(CaptureService.active){new AlertDialog.Builder(this,dialogTheme()).setItems(new String[]{L.t("Zakończ nagrywanie")},(d,i)->stopCapture()).show();return;}
        LinearLayout box=vertical();box.setPadding(0,dp(6),0,dp(8));ScrollView scroll=new ScrollView(this);scroll.setVerticalScrollBarEnabled(false);scroll.setBackground(background(PANEL,20));scroll.setClipToOutline(true);scroll.addView(box);
        PopupWindow pop=new PopupWindow(scroll,dp(284),-2,true);pop.setElevation(dp(16));pop.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));pop.setAnimationStyle(android.R.style.Animation_Dialog);
        Tab t=current;boolean page=t!=null&&MediaRules.http(t.url);
        LinearLayout icons=horizontal();icons.setPadding(dp(6),0,dp(6),dp(2));
        icons.addView(menuIcon(pop,"back",L.t("Wstecz"),t!=null&&t.canBack,()->current.session.goBack()),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"forward",L.t("Dalej"),t!=null&&t.canForward,()->current.session.goForward()),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"find",L.t("Znajdź na stronie"),page,this::find),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"share",L.t("Udostępnij"),page,()->share(current.title,current.url)),new LinearLayout.LayoutParams(0,dp(52),1));
        icons.addView(menuIcon(pop,"reload",L.t("Odśwież"),page,()->current.session.reload()),new LinearLayout.LayoutParams(0,dp(52),1));
        box.addView(icons);
        menuDivider(box);
        menuRow(box,pop,"tab",L.t("Nowa karta"),null,false,()->newTab(null));
        menuRow(box,pop,"note",L.t("Nowa notatka"),null,false,()->newNote(""));
        menuRow(box,pop,"private",L.t("Nowa karta prywatna"),null,false,()->{Tab p=createTab(true,true);select(p);toast(L.t("Karta prywatna: bez historii i bez zapisanych danych po zamknięciu"));});
        if(page){menuDivider(box);
            menuRow(box,pop,"reader",L.t("Tryb czytania"),null,false,()->{for(WebExtension.Port p:new ArrayList<>(current.ports))try{p.postMessage(new JSONObject().put("type","reader"));}catch(Exception ignored){}});
            menuRow(box,pop,"translate",L.t("Przetłumacz na polski"),null,false,()->{try{current.session.loadUri("https://translate.google.com/translate?sl=auto&tl="+(L.english()?"en":"pl")+"&u="+java.net.URLEncoder.encode(current.url,"UTF-8"));}catch(Exception ignored){}});
            menuRow(box,pop,"media",L.t("Pobierz wideo i audio"),null,false,this::showMedia);
            menuRow(box,pop,"print",L.t("Drukuj lub zapisz PDF"),null,false,()->printPage(current));
            if(!t.priv&&t.url.startsWith("https:"))menuRow(box,pop,"note",L.t("Uzupełnij formularz"),null,false,this::fillCurrentForm);
            menuRow(box,pop,"desktop",L.t("Wersja na komputer"),null,t.desktop,()->desktopMode(current,!current.desktop));
            String host=Uri.parse(t.url).getHost();menuRow(box,pop,"shield",L.t("Ochrona witryny"),!blockerReady?"startuje":host!=null&&allowedHosts.contains(host)?L.t("wyłączona"):L.t("włączona"),false,this::showShield);}
        menuDivider(box);
        menuRow(box,pop,"star",L.t("Zakładki"),null,false,()->showLibrary("bookmarks"));
        menuRow(box,pop,"history",L.t("Historia"),null,false,()->showLibrary("history"));
        if(!closedTabs.isEmpty())menuRow(box,pop,"tab",L.t("Przywróć zamkniętą kartę"),null,false,this::reopenClosedTab);
        menuRow(box,pop,"download",L.t("Pobrane"),null,false,this::showDownloads);
        menuRow(box,pop,"key",L.t("Hasła"),null,false,this::showPasswords);
        menuDivider(box);
        menuRow(box,pop,"settings",L.t("Ustawienia"),null,false,this::showSettings);
        // never taller than the screen: the list scrolls instead
        box.measure(View.MeasureSpec.makeMeasureSpec(dp(284),View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));int room=root.getHeight()-dp(16);if(room>0&&box.getMeasuredHeight()>room)pop.setHeight(room);
        pop.showAsDropDown(menuButton,0,-menuButton.getHeight(),Gravity.END);}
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
    private AlertDialog updateDialog;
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
                else if(manual&&updateResumed){String msg=L.t("current".equals(r.status)?"Masz aktualną wersję.":"building".equals(r.status)?"Nowe wydanie jest jeszcze przygotowywane. Spróbuj później.":"Nie udało się sprawdzić aktualizacji. Spróbuj ponownie.");new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Aktualizacja Myhrome")).setMessage(msg).setPositiveButton("OK",null).show();}
            });
        },"Myhrome update check").start();
    }
    void showPendingUpdate(){
        if(pendingUpdate==null||!updateResumed||lockCover!=null||authenticating||isFinishing()||isDestroyed()||(updateDialog!=null&&updateDialog.isShowing()))return;
        UpdateCheck.Result r=pendingUpdate;Dialog parent=pendingUpdateParent;
        if(!hasWindowFocus()&&(parent==null||!parent.isShowing()))return;
        pendingUpdate=null;pendingUpdateParent=null;
        updateDialog=new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Dostępna jest nowa wersja")).setMessage(installedVersion()+" → "+r.version)
            .setNegativeButton(L.t("Później"),null).setPositiveButton(L.t("Przejdź do pobrania"),(d,w)->{if(parent!=null&&parent.isShowing())parent.dismiss();newTab(UpdateCheck.PAGE);}).create();
        updateDialog.setOnDismissListener(d->updateDialog=null);updateDialog.show();
    }
    @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);if(focused)showPendingUpdate();}
    // About: who made it and what it is, then a live look at what the browser is using right now
    void showAbout(){LinearLayout list=vertical();Dialog dialog=sheet("O aplikacji",list,0);
        LinearLayout top=horizontal();top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(4),0,0,dp(14));ImageView logo=new ImageView(this);logo.setImageResource(getApplicationInfo().icon);top.addView(logo,new LinearLayout.LayoutParams(dp(56),dp(56)));
        LinearLayout name=vertical();name.setPadding(dp(16),0,0,0);TextView n=label("Myhrome",24,TEXT);n.setTypeface(null,Typeface.BOLD);name.addView(n);name.addView(label(L.t("Przeglądarka bez reklam"),14,MUTED));top.addView(name);list.addView(top);
        String ver="0.3";long build=0;try{android.content.pm.PackageInfo pi=getPackageManager().getPackageInfo(getPackageName(),0);ver=pi.versionName;build=pi.getLongVersionCode();}catch(Exception ignored){}
        LinearLayout prog=section(list,L.t("Program"));
        infoRow(prog,L.t("Wersja"),ver+" (build "+build+")");
        valueRow(prog,L.t("Sprawdź aktualizacje"),null,"›",()->checkUpdates(true,dialog));
        infoRow(prog,L.t("Autor"),L.t("Mateusz Kanik"));
        valueRow(prog,L.t("Strona"),null,"kanik.dev",()->{dialog.dismiss();newTab("https://kanik.dev");});valueRow(prog,L.t("Kod źródłowy"),L.t("Licencja GPLv3"),"GitHub",()->{dialog.dismiss();newTab("https://github.com/m6a6t6i-hue/Myhrome");});
        String gecko="?";try{gecko=org.mozilla.geckoview.BuildConfig.MOZ_APP_VERSION;}catch(Throwable ignored){}
        infoRow(prog,L.t("Silnik"),"GeckoView "+gecko);
        infoRow(prog,L.t("Ochrona"),blockerReady?L.t("Myhrome Shield, filtry z ")+(listsDate>0?android.text.format.DateFormat.getMediumDateFormat(this).format(new Date(listsDate)):"wbudowanych list"):L.t("uruchamia się"));
        infoRow(prog,L.t("Urządzenie"),Build.MANUFACTURER+" "+Build.MODEL+", Android "+Build.VERSION.RELEASE);
        LinearLayout live=section(list,L.t("Teraz"));
        TextView tabsV=infoRow(live,L.t("Otwarte karty"),""),memV=infoRow(live,L.t("Pamięć aplikacji"),""),heapV=infoRow(live,L.t("Pamięć interfejsu"),""),devV=infoRow(live,L.t("Pamięć urządzenia"),""),diskV=infoRow(live,L.t("Dane na dysku"),L.t("liczę…")),upV=infoRow(live,L.t("Działa od"),"");
        LinearLayout mine=section(list,L.t("Twoje dane"));
        int downloads=0;try{downloads=new JSONArray(Vault.read(prefs,"downloads","[]")).length();}catch(Exception ignored){}
        infoRow(mine,L.t("Zakładki"),String.valueOf(bookmarks.length()));infoRow(mine,L.t("Historia"),String.valueOf(history.length()));infoRow(mine,L.t("Pobrane"),String.valueOf(downloads));infoRow(mine,L.t("Hasła"),String.valueOf(Passwords.load(this).length()));
        TextView foot=label("© "+Calendar.getInstance().get(Calendar.YEAR)+" Mateusz Kanik · kanik.dev",12,MUTED);foot.setGravity(Gravity.CENTER);foot.setPadding(0,dp(20),0,dp(4));list.addView(foot,new LinearLayout.LayoutParams(-1,-2));
        new Thread(()->{long size=dirSize(new File(getApplicationInfo().dataDir));main.post(()->diskV.setText(mb(size)));}).start();
        Runnable[] tick=new Runnable[1];tick[0]=()->{if(!dialog.isShowing())return;
            int priv=0;for(Tab t:tabs)if(t.priv)priv++;tabsV.setText(tabs.size()+(priv>0?" (prywatne: "+priv+")":""));
            long[] app=appMemory();memV.setText(app[0]>0?mb(app[0])+" · procesy: "+app[1]:L.t("niedostępne"));
            Runtime rt=Runtime.getRuntime();heapV.setText(mb(rt.totalMemory()-rt.freeMemory())+L.t(" z ")+mb(rt.maxMemory()));
            ActivityManager.MemoryInfo mi=new ActivityManager.MemoryInfo();((ActivityManager)getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);devV.setText("wolne "+mb(mi.availMem)+L.t(" z ")+mb(mi.totalMem));
            long up=(SystemClock.elapsedRealtime()-android.os.Process.getStartElapsedRealtime())/1000;upV.setText(up>=3600?(up/3600)+" h "+(up%3600/60)+" min":up>=60?(up/60)+" min "+(up%60)+" s":up+" s");
            main.postDelayed(tick[0],2000);};tick[0].run();}
    TextView infoRow(LinearLayout card,String title,String value){LinearLayout row=baseRow(card,title,null);row.setBackground(null);TextView v=label(value,14,MUTED);v.setGravity(Gravity.END);row.addView(v,new LinearLayout.LayoutParams(-2,-2));return v;}
    static String mb(long bytes){double m=bytes/1048576.0;return m>=1024?String.format(Locale.US,"%.1f GB",m/1024):String.format(Locale.US,"%.0f MB",m);}
    static long dirSize(File f){if(f==null)return 0;if(f.isFile())return f.length();long sum=0;File[] all=f.listFiles();if(all!=null)for(File c:all)if(!java.nio.file.Files.isSymbolicLink(c.toPath()))sum+=dirSize(c);return sum;}
    // resident memory of all the browser's processes (interface, Gecko parent, tabs, GPU); [bytes, processes]
    long[] appMemory(){long sum=0,count=0;String pkg=getPackageName();File[] procs=new File("/proc").listFiles();if(procs!=null)for(File p:procs){String id=p.getName();if(!id.matches("\\d+"))continue;try{String cmd=new String(java.nio.file.Files.readAllBytes(new File(p,"cmdline").toPath())).trim();if(!cmd.startsWith(pkg))continue;for(String line:java.nio.file.Files.readAllLines(new File(p,"status").toPath()))if(line.startsWith("VmRSS:")){sum+=Long.parseLong(line.replaceAll("\\D+",""))*1024;count++;break;}}catch(Exception ignored){}}
        if(count==0){Debug.MemoryInfo m=new Debug.MemoryInfo();Debug.getMemoryInfo(m);return new long[]{m.getTotalPss()*1024L,1};}return new long[]{sum,count};}
    View menuIcon(PopupWindow pop,String glyph,String description,boolean enabled,Runnable run){ImageView v=new ImageView(this);v.setImageDrawable(new Glyph(glyph,TEXT,dp(22)));v.setScaleType(ImageView.ScaleType.CENTER);v.setContentDescription(description);v.setAlpha(enabled?1:.28f);v.setEnabled(enabled);
        android.graphics.drawable.RippleDrawable r=new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24));v.setBackground(r);v.setOnClickListener(x->{pop.dismiss();if(current!=null)run.run();});return v;}
    void menuDivider(LinearLayout box){View line=new View(this);line.setBackgroundColor(RAISED);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(1));lp.setMargins(0,dp(5),0,dp(5));box.addView(line,lp);}
    void menuRow(LinearLayout box,PopupWindow pop,String glyph,String text,String detail,boolean checked,Runnable run){LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(18),0,dp(16),0);ripple(row);
        ImageView icon=new ImageView(this);icon.setImageDrawable(new Glyph(glyph,MUTED,dp(20)));row.addView(icon,new LinearLayout.LayoutParams(dp(20),dp(20)));
        TextView v=label(text,15,TEXT);v.setSingleLine(true);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMarginStart(dp(18));row.addView(v,lp);
        if(detail!=null){TextView d=label(detail,13,MUTED);row.addView(d);}
        if(checked){ImageView c=new ImageView(this);c.setImageDrawable(new Glyph("check",ACCENT,dp(20)));row.addView(c,new LinearLayout.LayoutParams(dp(20),dp(20)));}
        row.setOnClickListener(x->{pop.dismiss();run.run();});box.addView(row,new LinearLayout.LayoutParams(-1,dp(46)));}
    void ripple(View v){android.util.TypedValue tv=new android.util.TypedValue();if(getTheme().resolveAttribute(android.R.attr.selectableItemBackground,tv,true))v.setBackgroundResource(tv.resourceId);}

    // --- day / night, following the system -------------------------------------------------
    static boolean night(android.content.res.Configuration c){return (c.uiMode&android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;}
    // 0 = follow the system, 1 = light, 2 = dark; pages get the same through prefers-color-scheme
    static final String[] THEMES={L.t("Jak w systemie"),L.t("Jasny"),L.t("Ciemny")};
    boolean wantsDark(android.content.res.Configuration c){int t=prefs==null?0:prefs.getInt("theme",0);return t==2||(t==0&&night(c));}
    void applyTheme(){try{int t=prefs.getInt("theme",0);runtime.getSettings().setPreferredColorScheme(t==1?GeckoRuntimeSettings.COLOR_SCHEME_LIGHT:t==2?GeckoRuntimeSettings.COLOR_SCHEME_DARK:GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM);}catch(Exception ignored){}
        boolean d=wantsDark(getResources().getConfiguration());if(d==dark||root==null)return;dark=d;palette();bars();Tab cur=current;puller=null;fade=null;fading=false;stage=null;stageShot=null;stageBlur=null;slide=null;turning=false;if(web!=null&&web.getSession()!=null)web.releaseSession();buildUi();if(cur!=null&&cur.session.isOpen())web.setSession(cur.session);update();}
    int dialogTheme(){return dark?android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert;}
    void palette(){BG=dark?0xff191a1b:0xffffffff;PANEL=dark?0xff303133:0xffffffff;RAISED=dark?0xff252627:0xffedf0f2;TEXT=dark?0xffeeeeee:0xff343940;MUTED=dark?0xffa9aaae:0xff68717a;ACCENT=dark?0xff9dc1d4:0xff426d81;}
    void bars(){getWindow().setStatusBarColor(PANEL);getWindow().setNavigationBarColor(BG);getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);}
    @Override public void onConfigurationChanged(android.content.res.Configuration c){super.onConfigurationChanged(c);if(pendingTurn)settleTurn();boolean d=wantsDark(c);if(d==dark||root==null)return;dark=d;palette();bars();
        // rebuild the chrome in the new colours; the tabs (and their pages) stay as they are
        Tab t=current;puller=null;fade=null;fading=false;stage=null;stageShot=null;stageBlur=null;slide=null;turning=false;if(web!=null&&web.getSession()!=null)web.releaseSession();buildUi();if(t!=null&&t.session.isOpen())web.setSession(t.session);update();}
    // --- swiping between tabs ---------------------------------------------------------------
    // The current page slides away with the finger and uncovers the neighbouring tab (its last snapshot) that grows
    // from behind. Only where the page does not scroll sideways itself (SwipeGeckoView asks Gecko per touch).
    FrameLayout makeUnder(){FrameLayout f=new FrameLayout(this);f.setBackgroundColor(BG);f.setVisibility(View.GONE);underShot=new ImageView(this);underShot.setScaleType(ImageView.ScaleType.FIT_START);f.addView(underShot,new FrameLayout.LayoutParams(-1,-1));
        underTitle=label("",18,TEXT);underTitle.setGravity(Gravity.CENTER);underTitle.setPadding(dp(32),0,dp(32),0);f.addView(underTitle,new FrameLayout.LayoutParams(-1,-1));
        underDots=label("",11,ACCENT);underDots.setGravity(Gravity.CENTER);underDots.setLetterSpacing(.35f);underDots.setPadding(dp(14),dp(6),dp(14),dp(6));underDots.setBackground(background(PANEL,14));underDots.setElevation(dp(4));FrameLayout.LayoutParams dl=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);dl.bottomMargin=dp(22);f.addView(underDots,dl);
        return f;}
    View front(){return web.getVisibility()==View.VISIBLE?web:home;}
    void captureThumb(Tab t){if(t!=current||web.getVisibility()!=View.VISIBLE||web.getSession()!=t.session)return;try{web.capturePixels().accept(b->{if(b==null||isDestroyed())return;int w=Math.max(1,b.getWidth()*2/3),h=Math.max(1,b.getHeight()*2/3);t.thumb=Bitmap.createScaledBitmap(b,w,h,true);},e->{});}catch(Exception ignored){}}
    String dots(int at){StringBuilder b=new StringBuilder();for(int i=0;i<tabs.size()&&i<12;i++)b.append(i==at?"●":"○");return b.toString();}
    final SwipeGeckoView.Listener swipes=new SwipeGeckoView.Listener(){
        @Override public boolean swipeStart(int dir){if(swipeAnimating||current==null||tabs.size()<2||address.hasFocus())return false;int i=tabs.indexOf(current)+dir;swipeTarget=i>=0&&i<tabs.size()?tabs.get(i):null;swipeDir=dir;beginSlide();return true;}
        @Override public void swipeMove(float dx){slideDx=dx;if(slideShown)slideTo(dx);}
        @Override public void swipeEnd(float dx,float vx){endSlide(dx,vx);}
        @Override public void rotatePrepare(){prepareTurn();}
        @Override public boolean rotateStart(){try{return startTurn();}catch(Throwable e){turnFailed(e);return false;}}
        @Override public void rotateMove(float deg,float scale,float dx,float dy){try{turnTo(deg,scale,dx,dy);}catch(Throwable e){turnFailed(e);}}
        @Override public void rotateEnd(float deg){try{endTurn(deg);}catch(Throwable e){turnFailed(e);}}
        @Override public boolean pullStart(){if(current==null||!MediaRules.http(current.url)||swipeAnimating||turning)return false;if(puller==null){puller=label("↻",22,ACCENT);puller.setGravity(Gravity.CENTER);GradientDrawable c=new GradientDrawable();c.setShape(GradientDrawable.OVAL);c.setColor(PANEL);puller.setBackground(c);puller.setElevation(dp(6));content.addView(puller,new FrameLayout.LayoutParams(dp(44),dp(44),Gravity.TOP|Gravity.CENTER_HORIZONTAL));}puller.animate().cancel();puller.bringToFront();puller.setVisibility(View.VISIBLE);puller.setTranslationY(-dp(50));puller.setAlpha(0);return true;}
        @Override public void pullMove(float dy){if(puller==null)return;float d=Math.min(dy*.5f,dp(130));puller.setTranslationY(d-dp(50));puller.setRotation(dy*.8f);puller.setAlpha(Math.min(1,d/dp(70)));puller.setTextColor(d>dp(80)?ACCENT:MUTED);}
        @Override public void pullEnd(float dy){if(puller==null)return;boolean go=dy*.5f>dp(80)&&current!=null;if(go){current.session.reload();puller.animate().translationY(dp(24)).rotationBy(720).setDuration(lowMotion?150:700).withEndAction(()->puller.animate().alpha(0).translationY(-dp(50)).setDuration(200).withEndAction(()->puller.setVisibility(View.GONE)).start()).start();}else puller.animate().alpha(0).translationY(-dp(50)).setDuration(180).withEndAction(()->puller.setVisibility(View.GONE)).start();}
    };
    TextView puller;
    // --- turning the page with two fingers: the page snapshot follows the fingers, on release it settles on the
    // nearest quarter turn and the screen switches orientation (0 = portrait as set by the system)
    // The page stays a SurfaceView (smooth scrolling); while turning, a full screen stage with the page snapshot
    // covers it and turns with the fingers. The snapshot is taken as soon as the second finger lands.
    int turned=0;boolean turning,pendingTurn;FrameLayout stage;ImageView stageShot,stageBlur;android.graphics.Bitmap turnShot;Tab turnTab;long turnId;
    void prepareTurn(){if(turning||current==null||web.getVisibility()!=View.VISIBLE)return;final Tab t=current;turnTab=t;turnShot=null;
        try{web.capturePixels().accept(b->{if(b==null||turnTab!=t)return;turnShot=b;if(turning)showShot(b);},e->{});}catch(Exception ignored){}}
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
    void turnFailed(Throwable e){turning=false;pendingTurn=false;if(stage!=null){stage.animate().cancel();stage.setVisibility(View.GONE);}toast(L.t("Obrót: ")+e.getClass().getSimpleName()+(e.getMessage()==null?"":" "+e.getMessage()));}
    float fit(float deg){float w=content.getWidth(),h=content.getHeight();if(w<=0||h<=0)return 1;double r=Math.toRadians(deg);double c=Math.abs(Math.cos(r)),s=Math.abs(Math.sin(r));return (float)Math.min(w/(w*c+h*s),h/(w*s+h*c));}
    void turnTo(float deg,float scale,float dx,float dy){if(stageShot==null)return;float k=cover(deg)*Math.max(1f,Math.min(3f,scale))*1.12f;stageBlur.setRotation(deg);stageBlur.setScaleX(k);stageBlur.setScaleY(k);stageBlur.setTranslationX(dx*.5f);stageBlur.setTranslationY(dy*.5f);stageShot.setRotation(deg);float f=fit(deg)*Math.max(.4f,Math.min(3f,scale));stageShot.setScaleX(f);stageShot.setScaleY(f);stageShot.setTranslationX(dx);stageShot.setTranslationY(dy);}
    void endTurn(float deg){if(stageShot==null){turning=false;return;}int steps=Math.round(deg/90f);float target=steps*90f;int next=((turned+steps*90)%360+360)%360;float f=fit(target);
        float k=cover(target)*1.12f;stageBlur.animate().rotation(target).scaleX(k).scaleY(k).translationX(0).translationY(0).setDuration(lowMotion?90:260).start();stageShot.animate().rotation(target).scaleX(f).scaleY(f).translationX(0).translationY(0).setDuration(lowMotion?90:260).setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f)).withEndAction(()->{
            if(next==turned){hideStage(0);return;}
            turned=next;WindowManager.LayoutParams lp=getWindow().getAttributes();lp.rotationAnimation=WindowManager.LayoutParams.ROTATION_ANIMATION_JUMPCUT;getWindow().setAttributes(lp);
            pendingTurn=true;setRequestedOrientation(turned==0?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED:turned==90?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE:turned==270?android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE:android.content.pm.ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT);
            main.postDelayed(this::settleTurn,900);}).start();}
    // the window has turned: the snapshot stands straight in the new shape, then fades onto the live page once Gecko
    // has laid it out again
    void settleTurn(){if(!turning)return;if(pendingTurn){pendingTurn=false;if(stageShot!=null){stageShot.animate().cancel();stageShot.setRotation(0);stageShot.setScaleX(1);stageShot.setScaleY(1);stageShot.setTranslationX(0);stageShot.setTranslationY(0);stageShot.setScaleType(ImageView.ScaleType.FIT_CENTER);}if(stageBlur!=null){stageBlur.animate().cancel();stageBlur.setRotation(0);stageBlur.setScaleX(1.12f);stageBlur.setScaleY(1.12f);stageBlur.setTranslationX(0);stageBlur.setTranslationY(0);stageBlur.setScaleType(ImageView.ScaleType.CENTER_CROP);}}hideStage(lowMotion?60:280);}
    void hideStage(long wait){turning=false;turnShot=null;turnTab=null;if(stage==null)return;final FrameLayout st=stage;st.animate().cancel();main.postDelayed(()->{if(!turning&&st.getVisibility()==View.VISIBLE){st.animate().cancel();st.setVisibility(View.GONE);st.setAlpha(1);}},wait+600);st.animate().alpha(0).setStartDelay(wait).setDuration(lowMotion?80:200).withEndAction(()->{st.setVisibility(View.GONE);st.setAlpha(1);if(stageShot!=null){stageShot.setImageDrawable(null);stageShot.setScaleType(ImageView.ScaleType.FIT_XY);}if(stageBlur!=null)stageBlur.setImageDrawable(null);}).start();}
    // --- sliding between tabs: the live page never moves (a SurfaceView moved by hand jitters and flashes). A stage
    // with the page's snapshot and the neighbour tab's card side by side follows the finger; the tab is switched
    // under the stage and the stage fades onto the live page.
    FrameLayout slide,slideA,slideB;ImageView slideShotA,slideShotB,slideMark;TextView slideTitle,slideDots;float slideDx;boolean slideShown,slideEnding;long slideId;
    void beginSlide(){if(slide==null){slide=new FrameLayout(this);slideA=new FrameLayout(this);slideB=new FrameLayout(this);slideShotA=new ImageView(this);slideShotA.setScaleType(ImageView.ScaleType.FIT_XY);slideA.addView(slideShotA,new FrameLayout.LayoutParams(-1,-1));
            slideShotB=new ImageView(this);slideShotB.setScaleType(ImageView.ScaleType.MATRIX);slideB.addView(slideShotB,new FrameLayout.LayoutParams(-1,-1));slideMark=new ImageView(this);slideMark.setImageDrawable(getDrawable(R.mipmap.ic_launcher));ColorMatrix gray=new ColorMatrix();gray.setSaturation(0);slideMark.setColorFilter(new ColorMatrixColorFilter(gray));slideB.addView(slideMark,new FrameLayout.LayoutParams(dp(132),dp(132),Gravity.CENTER));
            slideTitle=label("",17,MUTED);slideTitle.setGravity(Gravity.CENTER);slideTitle.setPadding(dp(32),dp(190),dp(32),0);slideB.addView(slideTitle,new FrameLayout.LayoutParams(-1,-1));
            slide.addView(slideB,new FrameLayout.LayoutParams(-1,-1));slide.addView(slideA,new FrameLayout.LayoutParams(-1,-1));
            slideDots=label("",11,ACCENT);slideDots.setGravity(Gravity.CENTER);slideDots.setLetterSpacing(.35f);slideDots.setPadding(dp(14),dp(6),dp(14),dp(6));slideDots.setBackground(background(PANEL,14));slideDots.setElevation(dp(4));FrameLayout.LayoutParams dl=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);dl.bottomMargin=dp(22);slide.addView(slideDots,dl);
            slide.setVisibility(View.GONE);content.addView(slide,new FrameLayout.LayoutParams(-1,-1));}
        slide.animate().cancel();slide.setAlpha(1);slide.setBackgroundColor(dark?0xff0b0c0d:0xffc9ced3);slideA.setBackgroundColor(BG);slideB.setBackgroundColor(BG);slideShown=false;slideEnding=false;slideDx=0;final long id=++slideId;
        Tab t=swipeTarget;slideB.setVisibility(t==null?View.INVISIBLE:View.VISIBLE);
        if(t!=null){boolean blank=t.url.isEmpty()||"about:blank".equals(t.url);if(t.thumb!=null&&!blank){final Bitmap bm=t.thumb;slideShotB.setImageBitmap(bm);slideShotB.setVisibility(View.VISIBLE);slideMark.setVisibility(View.GONE);slideTitle.setVisibility(View.GONE);float sc=content.getWidth()/(float)Math.max(1,bm.getWidth());Matrix m=new Matrix();m.setScale(sc,sc);slideShotB.setImageMatrix(m);}
            else{slideShotB.setImageDrawable(null);slideShotB.setVisibility(View.GONE);slideMark.setVisibility(View.VISIBLE);slideMark.setAlpha(dark?.16f:.11f);slideTitle.setVisibility(blank?View.GONE:View.VISIBLE);slideTitle.setText(t.title);}}
        slideDots.setText(dots(tabs.indexOf(t==null?current:t)));
        if(web.getVisibility()==View.VISIBLE){try{web.capturePixels().accept(b->{if(b!=null&&id==slideId&&!slideEnding){slideShotA.setImageBitmap(b);showSlide();}},e->{});}catch(Exception e){}}
        else{View f=front();int w=f.getWidth(),h=f.getHeight();if(w>0&&h>0){Bitmap b=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);f.draw(new Canvas(b));slideShotA.setImageBitmap(b);showSlide();}}}
    void showSlide(){slideShown=true;slide.bringToFront();slide.setVisibility(View.VISIBLE);slideTo(slideDx);}
    float slideOffset(float dx){float w=content.getWidth();float d=swipeDir>0?Math.min(0,dx):Math.max(0,dx);if(swipeTarget==null)d=d*.22f;return Math.max(-w,Math.min(w,d));}
    void slideAt(float d){float w=content.getWidth(),gap=dp(14);float p=Math.min(1,Math.abs(d)/Math.max(1,w));slideA.setTranslationX(d);float sa=1-.05f*p;slideA.setScaleX(sa);slideA.setScaleY(sa);slideB.setTranslationX(d+swipeDir*(w+gap));float sb=.95f+.05f*p;slideB.setScaleX(sb);slideB.setScaleY(sb);}
    void slideTo(float dx){slideAt(slideOffset(dx));}
    void endSlide(float dx,float vx){slideEnding=true;Tab t=swipeTarget;float w=content.getWidth(),gap=dp(14);float d=slideOffset(dx);boolean fling=Math.abs(vx)>dp(650)&&Math.signum(vx)==-swipeDir&&Math.abs(d)>dp(20);boolean go=t!=null&&(Math.abs(d)>w*.3f||fling);
        if(!slideShown){if(go)select(t);return;}
        float to=go?-swipeDir*(w+gap):0;long ms=lowMotion?100:(long)Math.max(150,Math.min(300,Math.abs(to-d)/Math.max(1,w)*(fling?220:340)));swipeAnimating=true;
        ValueAnimator va=ValueAnimator.ofFloat(d,to);va.setDuration(ms);va.setInterpolator(new android.view.animation.DecelerateInterpolator(go&&fling?2.2f:1.6f));va.addUpdateListener(an->slideAt((float)an.getAnimatedValue()));
        va.addListener(new android.animation.AnimatorListenerAdapter(){@Override public void onAnimationEnd(android.animation.Animator an){
            if(!go){slide.setVisibility(View.GONE);slideShotA.setImageDrawable(null);swipeAnimating=false;return;}
            select(t);slide.animate().alpha(0).setStartDelay(lowMotion?40:170).setDuration(lowMotion?60:160).withEndAction(()->{slide.setVisibility(View.GONE);slide.setAlpha(1);slideShotA.setImageDrawable(null);swipeAnimating=false;}).start();}});va.start();}
    @Override public void onTrimMemory(int level){super.onTrimMemory(level);if(level>=TRIM_MEMORY_RUNNING_LOW)for(Tab t:tabs)if(t!=current)t.thumb=null;}

    Tab captureTab;boolean audioCapture,pendingCapture;
    final BroadcastReceiver captureState=new BroadcastReceiver(){public void onReceive(Context c,Intent i){String msg=i.getStringExtra("message");if(msg!=null)toast(msg);}};
    void requestCapture(Tab t,boolean audio){if(pendingCapture||CaptureService.active){toast(L.t("Trwa nagrywanie."));return;}new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Nagraj od tego miejsca")).setMessage(audio?L.t("Nagrać dźwięk Myhrome?"):L.t("W oknie systemowym wybierz Myhrome, jeśli dostępny jest wybór aplikacji. Zatrzymasz zapis w powiadomieniu lub menu.")).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Nagraj"),(d,i)->{if(t!=current)return;captureTab=t;audioCapture=audio;pendingCapture=true;if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},93);else projectionConsent();}).show();}
    void projectionConsent(){if(current!=captureTab){pendingCapture=false;return;}startActivityForResult(getSystemService(android.media.projection.MediaProjectionManager.class).createScreenCaptureIntent(),94);}
    void stopCapture(){if(CaptureService.active)startService(new Intent(this,CaptureService.class).setAction(CaptureService.STOP));}
    @Override public void onRequestPermissionsResult(int id,String[] p,int[] v){super.onRequestPermissionsResult(id,p,v);if(id==96&&androidPermissions!=null){GeckoSession.PermissionDelegate.Callback cb=androidPermissions;androidPermissions=null;boolean ok=v.length>0;for(int r:v)if(r!=PackageManager.PERMISSION_GRANTED)ok=false;if(ok)cb.grant();else cb.reject();return;}if(id==93){if(v.length>0&&v[0]==PackageManager.PERMISSION_GRANTED)projectionConsent();else{pendingCapture=false;toast(L.t("Brak uprawnienia do nagrania dźwięku."));}}}
    @Override protected void onStop(){super.onStop();stopCapture();}
    // Find in page: a bar above the keyboard with a live count and previous / next.
    EditText findInput;TextView findCount;
    void find(){if(current==null)return;bottom.removeAllViews();LinearLayout row=horizontal();row.setPadding(dp(8),dp(6),dp(6),dp(6));findInput=new EditText(this);findInput.setSingleLine(true);findInput.setHint(L.t("Znajdź na stronie"));findInput.setTextColor(TEXT);findInput.setHintTextColor(MUTED);findInput.setTextSize(15);findInput.setPadding(dp(14),0,dp(14),0);findInput.setBackground(background(RAISED,22));findInput.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        findCount=label("",13,MUTED);findCount.setPadding(dp(10),0,dp(4),0);row.addView(findInput,new LinearLayout.LayoutParams(0,dp(44),1));row.addView(findCount);row.addView(action("↑",L.t("Poprzednie"),()->findStep(true)));row.addView(action("↓",L.t("Następne"),()->findStep(false)));row.addView(action("✕",L.t("Zamknij szukanie"),this::closeFind));bottom.addView(row);bottom.setVisibility(View.VISIBLE);
        try{current.session.getFinder().setDisplayFlags(GeckoSession.FINDER_DISPLAY_HIGHLIGHT_ALL);}catch(Exception ignored){}
        findInput.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence a,int b,int c,int d){}public void onTextChanged(CharSequence a,int b,int c,int d){}public void afterTextChanged(android.text.Editable e){findText(e.toString());}});
        findInput.setOnEditorActionListener((v,a,e)->{findStep(false);return true;});findInput.requestFocus();((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(findInput,InputMethodManager.SHOW_IMPLICIT);}
    void findText(String q){if(current==null||findCount==null)return;if(q.isEmpty()){current.session.getFinder().clear();findCount.setText("");return;}current.session.getFinder().find(q,0).accept(this::showFind,e->{});}
    void findStep(boolean back){if(current==null||findInput==null||findInput.getText().length()==0)return;current.session.getFinder().find(null,back?GeckoSession.FINDER_FIND_BACKWARDS:0).accept(this::showFind,e->{});}
    void showFind(GeckoSession.FinderResult r){if(r==null||findCount==null)return;findCount.setText(r.total>0?r.current+" / "+r.total:"0 / 0");findCount.setTextColor(r.found?MUTED:0xffd93025);}
    void closeFind(){if(current!=null)try{current.session.getFinder().clear();}catch(Exception ignored){}if(findInput!=null)((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(findInput.getWindowToken(),0);bottom.setVisibility(View.GONE);bottom.removeAllViews();findInput=null;findCount=null;}

    // Bookmarks and history: search, open, remove one by one.
    void showLibrary(String key){boolean hist=key.equals("history");LinearLayout box=vertical();EditText filter=new EditText(this);filter.setHint(L.t("Szukaj w ")+(hist?"historii":L.t("zakładkach")));filter.setSingleLine(true);filter.setTextColor(TEXT);filter.setHintTextColor(MUTED);box.addView(filter);LinearLayout rows=vertical();box.addView(rows);Dialog dialog=sheet(hist?L.t("Historia"):L.t("Zakładki"),box,0);Runnable[] fill=new Runnable[1];final String[] chosenFolder={""};TextView folderFilter=label(L.t("Wszystkie foldery")+"  ›",14,ACCENT);folderFilter.setPadding(dp(4),dp(10),dp(4),dp(10));if(!hist){box.addView(folderFilter,0);folderFilter.setOnClickListener(v->{LinkedHashSet<String> set=new LinkedHashSet<>();set.add("");for(int j=0;j<bookmarks.length();j++){JSONObject b=bookmarks.optJSONObject(j);if(b!=null&&!b.optString("folder").isEmpty()){String path="";for(String part:b.optString("folder").split("/")){if(part.isEmpty())continue;path=path.isEmpty()?part:path+"/"+part;set.add(path);}}}String[] values=set.toArray(new String[0]),labels=values.clone();labels[0]=L.t("Wszystkie foldery");new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Folder")).setItems(labels,(d,w)->{chosenFolder[0]=values[w];folderFilter.setText(labels[w]+"  ›");fill[0].run();}).show();});}
        {LinearLayout tools=horizontal();TextView imp=action(L.t("Importuj"),L.t(hist?"Importuj historię":"Importuj zakładki"),()->{dialog.dismiss();if(hist)chooseHistoryFile(false);else chooseBookmarkFile(false);});imp.setTextSize(15);TextView exp=action(L.t("Eksportuj"),L.t(hist?"Eksportuj historię":"Eksportuj zakładki"),()->{dialog.dismiss();if(hist)chooseHistoryFile(true);else chooseBookmarkFile(true);});exp.setTextSize(15);tools.addView(imp,new LinearLayout.LayoutParams(0,-2,1));tools.addView(exp,new LinearLayout.LayoutParams(0,-2,1));box.addView(tools,0);}
        fill[0]=()->{rows.removeAllViews();JSONArray list=hist?history:bookmarks;String q=filter.getText().toString().trim().toLowerCase(Locale.ROOT);int n=0;for(int i=0;i<list.length()&&n<(hist?300:BookmarkIO.LIMIT);i++){JSONObject o=list.optJSONObject(i);if(o==null)continue;String url=o.optString("url"),title=o.optString("title");if(!hist&&!chosenFolder[0].isEmpty()&&!chosenFolder[0].equals(o.optString("folder"))&&!o.optString("folder").startsWith(chosenFolder[0]+"/"))continue;if(!q.isEmpty()&&!url.toLowerCase(Locale.ROOT).contains(q)&&!title.toLowerCase(Locale.ROOT).contains(q))continue;n++;
            LinearLayout row=horizontal();LinearLayout text=vertical();text.setPadding(dp(4),dp(9),dp(8),dp(9));ripple(text);TextView a=label(title.isEmpty()?url:title,15,TEXT);a.setSingleLine(true);a.setEllipsize(android.text.TextUtils.TruncateAt.END);TextView b=label(url.replaceFirst("^https?://(www\\.)?","")+(!hist&&!o.optString("folder").isEmpty()?" · "+o.optString("folder"):""),12,MUTED);b.setSingleLine(true);b.setEllipsize(android.text.TextUtils.TruncateAt.END);text.addView(a);text.addView(b);text.setOnClickListener(v->{dialog.dismiss();go(url);});
            row.addView(text,new LinearLayout.LayoutParams(0,-2,1));if(!hist)row.addView(action("⋯",L.t("Edytuj"),()->editBookmark(o,fill[0])));row.addView(action("×",L.t("Usuń ")+title,()->{removeEntry(key,url);fill[0].run();}));rows.addView(row);}
            if(n==0)rows.addView(label(q.isEmpty()?L.t("Brak pozycji."):L.t("Nic nie pasuje."),14,MUTED));};
        filter.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence a,int b,int c,int d){}public void onTextChanged(CharSequence a,int b,int c,int d){}public void afterTextChanged(android.text.Editable e){fill[0].run();}});fill[0].run();}
    void editBookmark(JSONObject item,Runnable refresh){
        LinearLayout form=vertical();form.setPadding(dp(24),dp(8),dp(24),0);EditText title=new EditText(this),folder=new EditText(this);title.setSingleLine(true);folder.setSingleLine(true);title.setHint(L.t("Nazwa zakładki"));folder.setHint(L.t("Folder / Podfolder"));title.setText(item.optString("title"));folder.setText(item.optString("folder"));title.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(512)});folder.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(512)});form.addView(title);form.addView(folder);
        new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Edytuj")).setView(form).setNegativeButton(L.t("Anuluj"),null).setPositiveButton(L.t("Zapisz"),(d,w)->{try{String t=title.getText().toString().trim();item.put("title",t.isEmpty()?item.optString("url"):t);ArrayList<String> parts=new ArrayList<>();for(String part:folder.getText().toString().split("/")){if(!part.trim().isEmpty()&&parts.size()<16)parts.add(part.trim());}item.put("folder",String.join("/",parts));Vault.write(prefs,"bookmarks",bookmarks.toString());update();refresh.run();}catch(Exception ignored){}}).show();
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
    void removeEntry(String key,String url){JSONArray old=key.equals("history")?history:bookmarks,next=new JSONArray();for(int i=0;i<old.length();i++){JSONObject o=old.optJSONObject(i);if(o!=null&&!url.equals(o.optString("url")))next.put(o);}if(key.equals("history"))history=next;else bookmarks=next;Vault.write(prefs,key,next.toString());}
    void toggleBookmark(){if(current==null||!MediaRules.http(current.url))return;if(bookmarked(current.url)){removeEntry("bookmarks",current.url);toast(L.t("Usunięto z zakładek"));}else{remember(current,"bookmarks");toast(L.t("Dodano do zakładek"));}
        if(!lowMotion)star.animate().scaleX(1.35f).scaleY(1.35f).setDuration(110).withEndAction(()->star.animate().scaleX(1).scaleY(1).setDuration(160).start()).start();update();}
    boolean bookmarked(String url){for(int i=0;i<bookmarks.length();i++){JSONObject o=bookmarks.optJSONObject(i);if(o!=null&&url.equals(o.optString("url")))return true;}return false;}
    void toggleEffects(){lowMotion=!lowMotion;prefs.edit().putBoolean("lowMotion",lowMotion).apply();toast(lowMotion?L.t("Efekty ograniczone"):L.t("Animacje włączone"));}
    Dialog sheet(String title,View view,int height){LinearLayout layout=vertical();layout.setPadding(dp(20),dp(15),dp(20),dp(24));layout.setBackground(background(PANEL,0));LinearLayout head=horizontal();head.setGravity(Gravity.CENTER_VERTICAL);head.setPadding(0,0,0,dp(12));TextView heading=label(title,20,TEXT);heading.setTypeface(null,Typeface.BOLD);head.addView(heading,new LinearLayout.LayoutParams(0,-2,1));ImageView close=new ImageView(this);close.setImageDrawable(new Glyph("close",TEXT,dp(22)));close.setScaleType(ImageView.ScaleType.CENTER);close.setContentDescription(L.t("Zamknij"));close.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,background(0xff000000,24)));head.addView(close,new LinearLayout.LayoutParams(dp(44),dp(44)));layout.addView(head);ScrollView scroll=new ScrollView(this);if(view instanceof GeckoView)layout.addView(view,new LinearLayout.LayoutParams(-1,height));else{scroll.setFillViewport(true);scroll.addView(view);layout.addView(scroll,new LinearLayout.LayoutParams(-1,-2));}Dialog dialog=new Dialog(this);close.setOnClickListener(x->dialog.dismiss());dialog.setContentView(layout);Window window=dialog.getWindow();if(window!=null){window.setBackgroundDrawableResource(android.R.color.transparent);window.setGravity(Gravity.BOTTOM);window.setDimAmount(.45f);window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);window.setLayout(-1,-2);}dialog.show();if(window!=null)window.setLayout(-1,-2);if(!lowMotion&&ValueAnimator.areAnimatorsEnabled()){layout.setTranslationY(dp(70));layout.setAlpha(.5f);layout.animate().translationY(0).alpha(1).setDuration(240).start();}return dialog;}
    final GeckoSession.PromptDelegate prompts=new GeckoSession.PromptDelegate(){
        @Override public GeckoResult<PromptResponse> onAlertPrompt(GeckoSession session,AlertPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setPositiveButton("OK",(d,i)->result.complete(prompt.dismiss())).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onButtonPrompt(GeckoSession session,ButtonPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setPositiveButton("OK",(d,i)->result.complete(prompt.confirm(ButtonPrompt.Type.POSITIVE))).setNegativeButton(L.t("Anuluj"),(d,i)->result.complete(prompt.confirm(ButtonPrompt.Type.NEGATIVE))).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onTextPrompt(GeckoSession session,TextPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();EditText value=new EditText(MainActivity.this);value.setText(prompt.defaultValue);new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title).setMessage(prompt.message).setView(value).setPositiveButton("OK",(d,i)->result.complete(prompt.confirm(value.getText().toString()))).setNegativeButton(L.t("Anuluj"),(d,i)->result.complete(prompt.dismiss())).setOnCancelListener(d->result.complete(prompt.dismiss())).show();return result;}
        @Override public GeckoResult<PromptResponse> onFilePrompt(GeckoSession session,FilePrompt prompt){if(fileResult!=null)return GeckoResult.fromValue(prompt.dismiss());filePrompt=prompt;fileResult=new GeckoResult<>();Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");if(prompt.mimeTypes!=null&&prompt.mimeTypes.length>0)choose.putExtra(Intent.EXTRA_MIME_TYPES,prompt.mimeTypes);choose.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,prompt.type==FilePrompt.Type.MULTIPLE);try{startActivityForResult(choose,90);}catch(Exception error){GeckoResult<PromptResponse> result=fileResult;fileResult=null;filePrompt=null;result.complete(prompt.dismiss());return result;}return fileResult;}
        @Override public GeckoResult<PromptResponse> onLoginSave(GeckoSession session,AutocompleteRequest<Autocomplete.LoginSaveOption> request){if(request.options==null||request.options.length==0||privateSession(session))return GeckoResult.fromValue(request.dismiss());Autocomplete.LoginSaveOption option=request.options[0];Autocomplete.LoginEntry e=option.value;String host=hostOf(e.origin);
            if(prefs.getStringSet("neverSave",new HashSet<>()).contains(host))return GeckoResult.fromValue(request.dismiss());GeckoResult<PromptResponse> result=new GeckoResult<>();boolean update=findLogin(e)>=0;
            AlertDialog dialog=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(update?L.t("Zaktualizować hasło?"):L.t("Zapisać hasło?")).setMessage(host+(e.username!=null&&!e.username.isEmpty()?"\n"+e.username:"")).setPositiveButton(update?L.t("Zaktualizuj"):L.t("Zapisz"),(d,w)->finish(result,request.confirm(option))).setNegativeButton(L.t("Nie teraz"),(d,w)->finish(result,request.dismiss())).setNeutralButton(L.t("Nigdy tutaj"),(d,w)->{HashSet<String> never=new HashSet<>(prefs.getStringSet("neverSave",new HashSet<>()));never.add(host);prefs.edit().putStringSet("neverSave",never).apply();finish(result,request.dismiss());}).create();dialog.setOnCancelListener(d->finish(result,request.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onLoginSelect(GeckoSession session,AutocompleteRequest<Autocomplete.LoginSelectOption> request){if(request.options==null||request.options.length==0||privateSession(session))return GeckoResult.fromValue(request.dismiss());GeckoResult<PromptResponse> result=new GeckoResult<>();String[] names=new String[request.options.length];for(int i=0;i<names.length;i++){String u=request.options[i].value.username;names[i]=u==null||u.isEmpty()?L.t("(bez nazwy użytkownika)"):u;}
            AlertDialog dialog=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Zaloguj jako")).setItems(names,(d,i)->finish(result,request.confirm(request.options[i]))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,request.dismiss())).create();dialog.setOnCancelListener(d->finish(result,request.dismiss()));dialog.show();return result;}
        // <select>: single, multiple and menu lists, option groups as headers
        @Override public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession session,ChoicePrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();ArrayList<ChoicePrompt.Choice> flat=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();flatten(prompt.choices,flat,labels,"");
            if(flat.isEmpty())return GeckoResult.fromValue(prompt.dismiss());String[] items=labels.toArray(new String[0]);AlertDialog.Builder b=new AlertDialog.Builder(MainActivity.this,dialogTheme());if(prompt.title!=null&&!prompt.title.isEmpty())b.setTitle(prompt.title);
            if(prompt.type==ChoicePrompt.Type.MULTIPLE){boolean[] checked=new boolean[flat.size()];for(int i=0;i<checked.length;i++)checked[i]=flat.get(i).selected;b.setMultiChoiceItems(items,checked,(d,i,c)->checked[i]=c);b.setPositiveButton("OK",(d,w)->{ArrayList<String> ids=new ArrayList<>();for(int i=0;i<checked.length;i++){ChoicePrompt.Choice c=flat.get(i);if(checked[i]&&!c.disabled&&c.items==null)ids.add(c.id);}finish(result,prompt.confirm(ids.toArray(new String[0])));});b.setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss()));}
            else{int at=-1;for(int i=0;i<flat.size();i++)if(flat.get(i).selected&&flat.get(i).items==null)at=i;b.setSingleChoiceItems(items,at,(d,i)->{ChoicePrompt.Choice c=flat.get(i);if(c.disabled||c.items!=null)return;d.dismiss();finish(result,prompt.confirm(c));});}
            AlertDialog dialog=b.create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onDateTimePrompt(GeckoSession session,DateTimePrompt prompt){return dateTime(prompt);}
        @Override public GeckoResult<PromptResponse> onColorPrompt(GeckoSession session,ColorPrompt prompt){return color(prompt);}
        @Override public GeckoResult<PromptResponse> onAuthPrompt(GeckoSession session,AuthPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();boolean onlyPassword=(prompt.authOptions.flags&AuthPrompt.AuthOptions.Flags.ONLY_PASSWORD)!=0;LinearLayout box=vertical();box.setPadding(dp(22),dp(6),dp(22),0);
            EditText user=new EditText(MainActivity.this);user.setHint(L.t("Użytkownik"));user.setSingleLine(true);if(prompt.authOptions.username!=null)user.setText(prompt.authOptions.username);EditText pass=new EditText(MainActivity.this);pass.setHint(L.t("Hasło"));pass.setSingleLine(true);pass.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);if(!onlyPassword)box.addView(user);box.addView(pass);
            AlertDialog dialog=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(prompt.title!=null&&!prompt.title.isEmpty()?prompt.title:L.t("Logowanie")).setMessage(prompt.message).setView(box).setPositiveButton(L.t("Zaloguj"),(d,w)->finish(result,onlyPassword?prompt.confirm(pass.getText().toString()):prompt.confirm(user.getText().toString(),pass.getText().toString()))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss())).create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onSharePrompt(GeckoSession session,SharePrompt prompt){StringBuilder text=new StringBuilder();if(prompt.text!=null&&!prompt.text.isEmpty())text.append(prompt.text);if(prompt.uri!=null&&!prompt.uri.isEmpty()){if(text.length()>0)text.append("\n");text.append(prompt.uri);}share(prompt.title,text.toString());return GeckoResult.fromValue(prompt.confirm(SharePrompt.Result.SUCCESS));}
        @Override public GeckoResult<PromptResponse> onBeforeUnloadPrompt(GeckoSession session,BeforeUnloadPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();AlertDialog dialog=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Opuścić stronę?")).setMessage(L.t("Wprowadzone zmiany mogą nie zostać zapisane.")).setPositiveButton(L.t("Opuść"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.ALLOW))).setNegativeButton(L.t("Zostań"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.DENY))).create();dialog.setOnCancelListener(d->finish(result,prompt.confirm(AllowOrDeny.DENY)));dialog.show();return result;}
        @Override public GeckoResult<PromptResponse> onRepostConfirmPrompt(GeckoSession session,RepostConfirmPrompt prompt){GeckoResult<PromptResponse> result=new GeckoResult<>();AlertDialog dialog=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(L.t("Wysłać formularz ponownie?")).setMessage(L.t("Strona może powtórzyć wcześniejszą operację, na przykład płatność.")).setPositiveButton(L.t("Wyślij"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.ALLOW))).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.confirm(AllowOrDeny.DENY))).create();dialog.setOnCancelListener(d->finish(result,prompt.confirm(AllowOrDeny.DENY)));dialog.show();return result;}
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
        box.addView(grid);box.addView(hex);AlertDialog dialog=new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Kolor")).setView(box).setPositiveButton("OK",(d,w)->{String h=hex.getText().toString().trim();if(!h.startsWith("#"))h="#"+h;finish(result,h.matches("#[0-9a-fA-F]{6}")?prompt.confirm(h.toLowerCase(Locale.ROOT)):prompt.dismiss());}).setNegativeButton(L.t("Anuluj"),(d,w)->finish(result,prompt.dismiss())).create();dialog.setOnCancelListener(d->finish(result,prompt.dismiss()));dialog.show();return result;}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request>=20000&&request<=59999){finishWebAuthn(request,result,data);return;}if(request==99||request==100){if(result==RESULT_OK&&data!=null&&data.getData()!=null)historyFile(data.getData(),request==100);return;}if(request==98){if(result==RESULT_OK&&data!=null&&data.getData()!=null)importPasswordCSV(data.getData());return;}if(request==96||request==97){if(result==RESULT_OK&&data!=null&&data.getData()!=null)bookmarkFile(data.getData(),request==97);return;}if(request==95){if(result==RESULT_OK&&pendingDelete!=null){forgetDownload(pendingDelete.toString());toast(L.t("Usunięto plik"));showDownloads();}pendingDelete=null;return;}if(request==94){pendingCapture=false;if(result==RESULT_OK&&data!=null&&captureTab==current)startForegroundService(new Intent(this,CaptureService.class).putExtra("grant",data).putExtra("audio",audioCapture));return;}if(request==91){Tab t=notePick;notePick=null;if(t==null||!tabs.contains(t))return;ArrayList<Uri> uris=new ArrayList<>();if(result==RESULT_OK&&data!=null){if(data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount()&&i<20;i++)uris.add(data.getClipData().getItemAt(i).getUri());}else if(data.getData()!=null)uris.add(data.getData());}if(uris.isEmpty())return;
            // pictures from the gallery are read and scaled here, then put into the note one by one
            try{JSONObject w=new JSONObject();w.put("type","note-picking");w.put("count",uris.size());toPorts(t,w);}catch(Exception ignored){}
            SyncHub.thread("note-pick",()->{int ok=0;for(Uri u:uris){String src=null;try(java.io.InputStream in=getContentResolver().openInputStream(u)){if(in!=null){java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();byte[] b=new byte[65536];int n;while((n=in.read(b))>0){out.write(b,0,n);if(out.size()>60*1024*1024)break;}if(out.size()<=60*1024*1024)src=jpegData(out.toByteArray());}}catch(Throwable ignored){}if(src!=null){ok++;String s1=src;main.post(()->{try{JSONObject m=new JSONObject();m.put("type","note-insert");m.put("src",s1);toPorts(t,m);}catch(Exception ignored){}});}}
                int done=ok;main.post(()->{try{JSONObject m=new JSONObject();m.put("type","note-picked");m.put("ok",done);m.put("count",uris.size());toPorts(t,m);}catch(Exception ignored){}});});return;}
        if(request==90&&fileResult!=null&&filePrompt!=null){GeckoResult<GeckoSession.PromptDelegate.PromptResponse> pending=fileResult;GeckoSession.PromptDelegate.FilePrompt prompt=filePrompt;fileResult=null;filePrompt=null;if(result==RESULT_OK&&data!=null){ArrayList<Uri> uris=new ArrayList<>();if(data.getClipData()!=null){for(int i=0;i<data.getClipData().getItemCount()&&i<30;i++)uris.add(data.getClipData().getItemAt(i).getUri());}else if(data.getData()!=null)uris.add(data.getData());if(!uris.isEmpty()){pending.complete(prompt.confirm(this,uris.toArray(new Uri[0])));return;}}pending.complete(prompt.dismiss());}}
    void restartApp(){saveTabs();Intent again=getPackageManager().getLaunchIntentForPackage(getPackageName());if(again!=null){again.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TASK);android.app.PendingIntent pi=android.app.PendingIntent.getActivity(this,7,again,android.app.PendingIntent.FLAG_IMMUTABLE|android.app.PendingIntent.FLAG_CANCEL_CURRENT);((android.app.AlarmManager)getSystemService(ALARM_SERVICE)).set(android.app.AlarmManager.ELAPSED_REALTIME,SystemClock.elapsedRealtime()+350,pi);}finishAffinity();main.postDelayed(()->Runtime.getRuntime().exit(0),150);}
    // ---- notepad tabs ----
    String noteUrl(String id){if(bridge==null)return null;String base=bridge.metaData.baseUrl;if(base.endsWith("/"))base=base.substring(0,base.length()-1);return base+"/note/note.html#"+id;}
    Tab openNote(String id){Tab t=createTab(true);t.note=id;t.title=L.t("Notatka");String u=noteUrl(id);if(u!=null){t.url=u;navigate(t,u);}select(t);return t;}
    Tab newNote(String html){if(tabs.size()>=24){toast(L.t("Możesz otworzyć do 24 kart"));return null;}String id=UUID.randomUUID().toString().replace("-","").substring(0,16);try{notes.put(id,html==null?"":html);}catch(Exception ignored){}saveNotes();return openNote(id);}
    void saveNotes(){if(prefs==null)return;Vault.write(prefs,"notes",notes.toString());}
    void endTab(Tab t){if(t.sync!=null){SyncHub.Link l=t.sync;t.sync=null;l.close(true);}if(t.note!=null){notes.remove(t.note);saveNotes();}}
    void toPorts(Tab t,JSONObject m){for(WebExtension.Port p:new ArrayList<>(t.ports))try{p.postMessage(m);}catch(Exception ignored){}}
    // ---- tab sync over the local network ----
    String deviceId(){String id=prefs.getString("deviceId",null);if(id==null){id=UUID.randomUUID().toString();prefs.edit().putString("deviceId",id).apply();}return id;}
    boolean libraryBusy;JSONObject pendingLibraryOffer;
    String libraryDescription(JSONObject c){return c.optBoolean("bookmarks")&&c.optBoolean("history")?L.t("Zakładki i historia"):c.optBoolean("bookmarks")?L.t("Zakładki"):L.t("Historia");}
    boolean libraryReady(){return !isDestroyed()&&!isFinishing()&&updateResumed&&lockCover==null&&!authenticating;}
    void verifyLibrary(SyncHub.Peer peer,String code,JSONObject c,boolean receive,SyncHub.Answer answer){
        if(!libraryReady()){answer.accept(false);return;}boolean[] done={false};
        AlertDialog d=new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Myhrome Sync")).setMessage(code+"\n\n"+L.t(receive?"Odbierz dane od ":"Wyślij dane do ")+peer.name+"\n"+libraryDescription(c)+"\n\n"+L.t("Porównaj kod na obu urządzeniach. Potwierdź tylko, jeśli jest identyczny.")).setNegativeButton(L.t("Anuluj"),(x,w)->{done[0]=true;answer.accept(false);}).setPositiveButton(L.t("Kod jest zgodny"),(x,w)->{done[0]=true;answer.accept(libraryReady());}).create();
        d.setOnDismissListener(x->{if(!done[0]){done[0]=true;answer.accept(false);}});d.show();
    }
    void showLibrarySync(){
        if(libraryBusy||!libraryReady())return;
        new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Co chcesz wysłać?")).setItems(new String[]{L.t("Zakładki"),L.t("Historia"),L.t("Zakładki i historia")},(d,w)->{
            if(libraryBusy)return;try{JSONObject c=new JSONObject().put("kind",LibrarySync.KIND).put("bookmarks",w!=1).put("history",w!=0);libraryBusy=true;
                toast(L.t("Szukam Myhrome w tej sieci…"));syncHub.scan((devices,err)->main.post(()->{if(!libraryReady()||devices.isEmpty()){libraryBusy=false;toast(L.t("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."));return;}
                    String[] names=new String[Math.min(30,devices.size())];for(int i=0;i<names.length;i++)names[i]=devices.get(i).name+" · "+devices.get(i).platform;
                    boolean[] selected={false};AlertDialog pick=new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Wybierz urządzenie")).setItems(names,(x,i)->{selected[0]=true;sendLibrary(devices.get(i),c);}).setNegativeButton(L.t("Anuluj"),null).create();pick.setOnDismissListener(x->{if(!selected[0])libraryBusy=false;});pick.show();
                }));
            }catch(Exception e){libraryBusy=false;}
        }).setNegativeButton(L.t("Anuluj"),null).show();
    }
    void sendLibrary(SyncHub.Device device,JSONObject c){
        syncHub.offer(device,c,(link,answer)->main.post(()->{try{verifyLibrary(link.peer,link.verificationCode(),c,false,answer);}catch(Exception e){answer.accept(false);}}),(link,error)->main.post(()->{
            if(link==null||!libraryReady()){if(link!=null)link.close(true);libraryBusy=false;toast(L.t("Nie udało się zsynchronizować danych."));return;}
            try{JSONObject payload=LibrarySync.payload(bookmarks,history,c);final boolean[] done={false};Runnable timeout=()->link.close(true);
                link.listen(new SyncHub.Listener(){
                    public void message(JSONObject msg){main.post(()->{if(done[0]||!link.id.equals(msg.optString("link")))return;if("library-ack".equals(msg.optString("t"))){int n=msg.optInt("added",-1);if(n>=0&&n<=1300){done[0]=true;toast(L.t("Synchronizacja zakończona. Dodano: ")+n);link.close(true);}}else if("library-error".equals(msg.optString("t")))link.close(true);});}
                    public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;if(!done[0])toast(L.t("Nie udało się zsynchronizować danych."));});}
                });main.postDelayed(timeout,30000);link.send(payload);
            }catch(Exception e){link.close(true);libraryBusy=false;toast(L.t("Nie udało się zsynchronizować danych."));}
        }));
    }
    void receiveLibrary(SyncHub.Link link,JSONObject c){
        if(!libraryReady()||!LibrarySync.valid(c)){libraryBusy=false;link.close(true);return;}boolean[] done={false};Runnable timeout=()->link.close(true);
        link.listen(new SyncHub.Listener(){
            public void message(JSONObject msg){main.post(()->{if(done[0]||!"library-data".equals(msg.optString("t"))||!link.id.equals(msg.optString("link")))return;done[0]=true;
                try{if(!libraryReady())throw new IllegalStateException();if(prefs.contains("bookmarks")&&Vault.read(prefs,"bookmarks",null)==null||prefs.contains("history")&&Vault.read(prefs,"history",null)==null)throw new IllegalStateException();
                    JSONArray[] next=LibrarySync.merge(bookmarks,history,msg,c);int count=next[0].length()-bookmarks.length()+next[1].length()-history.length();String b=Vault.seal(next[0].toString()),h=Vault.seal(next[1].toString());if(!b.startsWith("v1:")||!h.startsWith("v1:")||!prefs.edit().putString("bookmarks",b).putString("history",h).commit())throw new IllegalStateException();
                    bookmarks=next[0];history=next[1];update();link.send(new JSONObject().put("t","library-ack").put("added",count));toast(L.t("Synchronizacja zakończona. Dodano: ")+count);
                }catch(Exception e){try{link.send(new JSONObject().put("t","library-error"));}catch(Exception ignored){}}finally{link.close(true);}
            });}
            public void closed(){main.post(()->{main.removeCallbacks(timeout);libraryBusy=false;});}
        });main.postDelayed(timeout,30000);
    }
    final SyncHub.Host syncHost=new SyncHub.Host(){
        @Override public void offered(JSONObject offer,SyncHub.Peer peer,String code,SyncHub.Answer answer){main.post(()->{if(LibrarySync.KIND.equals(offer.optString("kind"))){if(libraryBusy||!libraryReady()||!LibrarySync.valid(offer)){answer.accept(false);return;}libraryBusy=true;pendingLibraryOffer=offer;main.postDelayed(()->{if(pendingLibraryOffer==offer){pendingLibraryOffer=null;libraryBusy=false;answer.accept(false);}},59000);verifyLibrary(peer,code,offer,true,ok->{if(pendingLibraryOffer!=offer){answer.accept(false);return;}if(!ok){pendingLibraryOffer=null;libraryBusy=false;}answer.accept(ok);});return;}if(!"web".equals(offer.optString("kind"))&&!"note".equals(offer.optString("kind"))){answer.accept(false);return;}if(isDestroyed()||tabs.size()>=24){answer.accept(false);return;}String what="note".equals(offer.optString("kind"))?L.t("notatkę"):offer.optString("url");boolean[] done={false};AlertDialog d=new AlertDialog.Builder(MainActivity.this,dialogTheme()).setTitle(peer.name+L.t(" chce zsynchronizować kartę")).setMessage(SyncHub.cut(offer.optString("title"),120)+"\n"+SyncHub.cut(what,200)).setPositiveButton(L.t("Akceptuj"),(x,w)->{done[0]=true;answer.accept(true);}).setNegativeButton(L.t("Odrzuć"),(x,w)->{done[0]=true;answer.accept(false);}).create();d.setOnDismissListener(x->{if(!done[0]){done[0]=true;answer.accept(false);}});d.show();});}
        @Override public void linked(SyncHub.Link link,JSONObject offer){main.post(()->{if(LibrarySync.KIND.equals(offer.optString("kind"))){if(pendingLibraryOffer!=offer){link.close(true);return;}pendingLibraryOffer=null;receiveLibrary(link,offer);return;}if(isDestroyed()){link.close(true);return;}Tab t;if("note".equals(offer.optString("kind"))){t=newNote(offer.optString("note",""));}else{String u=offer.optString("url");if(!MediaRules.http(u)||tabs.size()>=24){link.close(true);return;}t=createTab(true);t.url=u;t.syncQuiet=SystemClock.uptimeMillis()+2500;t.syncRemote=u;select(t);navigate(t,u);}if(t==null){link.close(true);return;}attachSync(t,link);toast(L.t("Karta zsynchronizowana z ")+link.peer.name);});}
    };
    static String bare(String u){try{Uri x=Uri.parse(u);String h=x.getHost()==null?"":x.getHost().replaceFirst("^(www|m|mobile)\\.","");String p=x.getPath()==null?"":x.getPath().replaceFirst("/$","");return h+p+(x.getQuery()==null?"":"?"+x.getQuery());}catch(Exception e){return u;}}
    void attachSync(Tab t,SyncHub.Link link){t.sync=link;link.listen(new SyncHub.Listener(){
        @Override public void message(JSONObject m){main.post(()->{if(!tabs.contains(t)||t.sync!=link||!"update".equals(m.optString("t")))return;
            if(m.has("note")&&t.note!=null){String html=m.optString("note");try{notes.put(t.note,html);}catch(Exception ignored){}saveNotes();try{JSONObject r=new JSONObject();r.put("type","note-remote");r.put("html",html);toPorts(t,r);}catch(Exception ignored){}if(m.has("title"))t.title=m.optString("title");}
            if(m.has("url")&&t.note==null){String u=m.optString("url");if(MediaRules.http(u)&&!bare(u).equals(bare(t.url))){t.syncQuiet=SystemClock.uptimeMillis()+1500;t.syncRemote=u;navigate(t,u);if(t==current)update();}}
            if(m.has("scroll")||m.has("video")){try{if(t.syncApply==null)t.syncApply=new JSONObject();JSONObject a=new JSONObject();a.put("type","sync-apply");if(m.has("scroll")){a.put("scroll",m.optDouble("scroll"));t.syncApply.put("scroll",m.optDouble("scroll"));}if(m.has("video")){a.put("video",m.optJSONObject("video"));t.syncApply.put("video",m.optJSONObject("video"));}toPorts(t,a);}catch(Exception ignored){}}
        });}
        @Override public void closed(){main.post(()->{if(t.sync!=link)return;t.sync=null;t.syncApply=null;try{JSONObject off=new JSONObject();off.put("type","sync");off.put("on",false);toPorts(t,off);}catch(Exception ignored){}if(tabs.contains(t)){toast(L.t("Zakończono synchronizację z ")+link.peer.name);if(t==current)update();}});}
    });try{JSONObject on=new JSONObject();on.put("type","sync");on.put("on",true);on.put("report",true);toPorts(t,on);}catch(Exception ignored){}if(t==current)update();}
    void syncLocation(Tab t,String url){if(t.sync==null||t.note!=null||!MediaRules.http(url))return;if(SystemClock.uptimeMillis()<t.syncQuiet||(t.syncRemote!=null&&bare(url).equals(bare(t.syncRemote))))return;t.syncRemote=url;t.syncApply=null;try{JSONObject m=new JSONObject();m.put("t","update");m.put("url",url);m.put("title",t.title);t.sync.send(m);}catch(Exception ignored){}}
    // messages from page scripts that belong to sync and the notepad
    boolean handleSync(Tab t,JSONObject data,WebExtension.Port p){String type=data.optString("type");
        if("sync-state".equals(type)){if(t.sync!=null){try{JSONObject m=new JSONObject();m.put("t","update");if(data.has("scroll"))m.put("scroll",Math.max(0,Math.min(1,data.optDouble("scroll",0))));JSONObject v=data.optJSONObject("video");if(v!=null)m.put("video",v);if(m.length()>1)t.sync.send(m);}catch(Exception ignored){}}return true;}
        if("note-pick".equals(type)){if(t.note==null)return true;notePick=t;Intent pick;if(Build.VERSION.SDK_INT>=33){pick=new Intent(android.provider.MediaStore.ACTION_PICK_IMAGES);pick.putExtra(android.provider.MediaStore.EXTRA_PICK_IMAGES_MAX,20);}else{pick=new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);}try{startActivityForResult(pick,91);}catch(Exception e){try{startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true),91);}catch(Exception ignored){notePick=null;}}return true;}
        if("note-decode".equals(type)){if(t.note==null)return true;String d=data.optString("data"),req=data.optString("req");SyncHub.thread("note-decode",()->{String src=null;try{int comma=d.indexOf(',');if(comma>0&&d.length()<60*1024*1024)src=jpegData(android.util.Base64.decode(d.substring(comma+1),android.util.Base64.DEFAULT));}catch(Throwable ignored){}String out=src;main.post(()->{try{JSONObject r=new JSONObject();r.put("type","note-image");r.put("req",req);if(out!=null)r.put("src",out);p.postMessage(r);}catch(Exception ignored){}});});return true;}
        if("note-image".equals(type)){if(t.note==null)return true;String url=data.optString("url"),req=data.optString("req");SyncHub.thread("note-image",()->{String src=noteImage(url);main.post(()->{try{JSONObject r=new JSONObject();r.put("type","note-image");r.put("req",req);if(src!=null)r.put("src",src);p.postMessage(r);}catch(Exception ignored){}});});return true;}
        if("note-load".equals(type)){if(t.note==null)return true;try{JSONObject r=new JSONObject();r.put("type","note");r.put("html",notes.optString(t.note,""));p.postMessage(r);}catch(Exception ignored){}return true;}
        if("note-save".equals(type)){if(t.note==null)return true;String html=data.optString("html","");if(html.length()>40*1024*1024)return true;try{notes.put(t.note,html);}catch(Exception ignored){}saveNotes();String title=data.optString("title","");if(!title.isEmpty())t.title=title.length()>180?title.substring(0,180):title;if(t.sync!=null){try{JSONObject m=new JSONObject();m.put("t","update");m.put("note",html);m.put("title",t.title);t.sync.send(m);}catch(Exception ignored){}}return true;}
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
    void showSync(){if(current==null)return;Tab t=current;
        if(t.sync!=null){new AlertDialog.Builder(this,dialogTheme()).setTitle(L.t("Zsynchronizowano z ")+t.sync.peer.name).setMessage(L.t("Zmiany adresu, przewijania, wideo i treści notatki przechodzą w obie strony.")).setPositiveButton(L.t("Zakończ synchronizację"),(d,w)->{if(t.sync!=null){SyncHub.Link l=t.sync;t.sync=null;l.close(true);toast(L.t("Zakończono synchronizację z ")+l.peer.name);update();}}).setNegativeButton(L.t("Zamknij"),null).show();return;}
        LinearLayout list=vertical();list.setPadding(dp(4),dp(4),dp(4),dp(12));TextView info=new TextView(this);info.setTextColor(MUTED);info.setTextSize(14);info.setPadding(dp(16),dp(8),dp(16),dp(12));info.setText(L.t("Szukam Myhrome w tej sieci…"));list.addView(info);Dialog dialog=sheet(L.t("Synchronizuj kartę"),list,0);
        syncHub.scan((devices,err)->main.post(()->{if(!dialog.isShowing())return;info.setText(devices.isEmpty()?L.t("Nie znaleziono. Otwórz Myhrome na drugim urządzeniu w tej samej sieci Wi-Fi."):L.t("Wybierz urządzenie. Na nim pojawi się pytanie o zgodę."));
            for(SyncHub.Device d:devices){LinearLayout row=horizontal();row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(16),dp(12),dp(16),dp(12));ImageView ic=new ImageView(this);ic.setImageDrawable(new Glyph("android".equals(d.platform)?"tab":"desktop",TEXT,dp(22)));row.addView(ic,new LinearLayout.LayoutParams(dp(28),dp(28)));LinearLayout txt=vertical();txt.setPadding(dp(14),0,0,0);TextView n=new TextView(this);n.setText(d.name);n.setTextColor(TEXT);n.setTextSize(16);TextView k=new TextView(this);k.setText("android".equals(d.platform)?"Android":"Windows");k.setTextColor(MUTED);k.setTextSize(13);txt.addView(n);txt.addView(k);row.addView(txt);row.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(RAISED),null,new android.graphics.drawable.ColorDrawable(0xffffffff)));
                row.setOnClickListener(v->{dialog.dismiss();offerTab(t,d);});list.addView(row);}
            TextView again=new TextView(this);again.setText(L.t("Szukaj ponownie"));again.setTextColor(ACCENT);again.setTextSize(15);again.setPadding(dp(16),dp(14),dp(16),dp(8));again.setOnClickListener(v->{dialog.dismiss();showSync();});list.addView(again);}));}
    void offerTab(Tab t,SyncHub.Device d){if(!tabs.contains(t))return;try{JSONObject offer=new JSONObject();offer.put("kind",t.note!=null?"note":"web");offer.put("title",t.title);if(t.note!=null)offer.put("note",notes.optString(t.note,""));else offer.put("url",t.url);toast(L.t("Czekam na akceptację na ")+d.name+"…");
        syncHub.offer(d,offer,(link,err)->main.post(()->{if(link==null){toast("rejected".equals(err)?d.name+L.t(" odrzucił synchronizację."):L.t("Nie udało się połączyć z ")+d.name+".");return;}if(!tabs.contains(t)){link.close(true);return;}if(t.sync!=null)t.sync.close(true);attachSync(t,link);toast(L.t("Karta zsynchronizowana z ")+d.name);}));}catch(Exception ignored){}}
    void saveTabs(){if(prefs==null)return;JSONArray result=new JSONArray();for(Tab t:tabs)if(!t.priv&&result.length()<15){if(t.note!=null)result.put("note:"+t.note);else if(MediaRules.http(t.url))result.put(t.url);}Vault.write(prefs,"tabs",result.toString());}
    void toast(String text){if(!isDestroyed())Toast.makeText(this,text,Toast.LENGTH_SHORT).show();}
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if(MediaRules.http(intent.getDataString()))newTab(intent.getDataString());if(intent.getBooleanExtra("downloads",false))showDownloads();}
    @Override public void onBackPressed(){if(address!=null&&address.hasFocus()){cancelAddressEdit();return;}if(top.getVisibility()==View.GONE&&current!=null){current.session.exitFullScreen();return;}if(current!=null&&current.canBack)current.session.goBack();else if(tabs.size()>1)close(current);else super.onBackPressed();}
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
    @Override protected void onPause(){updateResumed=false;super.onPause();if(!authenticating)backgroundAt=SystemClock.elapsedRealtime();saveTabs();if(current!=null)current.session.setActive(false);}
    @Override protected void onResume(){super.onResume();updateResumed=true;lockStart();if(current!=null)current.session.setActive(true);main.post(this::showPendingUpdate);}
    @Override protected void onDestroy(){cancelWebAuthn();if(runtime!=null&&runtime.getActivityDelegate()==webAuthnDelegate)runtime.setActivityDelegate(null);if(updateDialog!=null)updateDialog.dismiss();if(downloadsDialog!=null)downloadsDialog.dismiss();if(syncHub!=null)syncHub.stop();MediaService.controls=null;MediaService.end(this);unregisterReceiver(captureState);stopCapture();saveTabs();if(fileResult!=null&&filePrompt!=null)fileResult.complete(filePrompt.dismiss());if(web.getSession()!=null)web.releaseSession();for(Tab t:tabs)t.session.close();tabs.clear();retirePrivateContext();if(ublock!=null)ublock.setMessageDelegate(null,"myhrome_shield");if(shieldPort!=null)shieldPort.disconnect();main.removeCallbacksAndMessages(null);super.onDestroy();}
}

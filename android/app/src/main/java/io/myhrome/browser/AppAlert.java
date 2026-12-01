package io.myhrome.browser;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

/** Style native alerts while preserving callbacks, keyboard, list semantics and security flags. */
final class AppAlert {
    static final class Builder extends AlertDialog.Builder {
        private final Activity activity;
        Builder(Activity activity,int theme){super(activity,theme);this.activity=activity;}
        @Override public AlertDialog create(){
            AlertDialog dialog=super.create();
            Window window=dialog.getWindow();
            if(window!=null){
                UiMotion.window(activity,window,false);
                View decor=window.getDecorView();
                decor.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener(){
                    public void onViewAttachedToWindow(View view){view.post(()->{if(dialog.isShowing())style(activity,dialog);});}
                    public void onViewDetachedFromWindow(View view){}
                });
                if(decor.isAttachedToWindow())decor.post(()->{if(dialog.isShowing())style(activity,dialog);});
            }
            return dialog;
        }
    }
    private static void style(Activity a,AlertDialog d){
        boolean dark=AppDialogs.dark(a);Window w=d.getWindow();if(w==null)return;
        w.setBackgroundDrawable(AppDialogs.bg(a,AppDialogs.color(a,dark,2),18));
        w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);w.setDimAmount(.45f);
        w.setLayout(Math.min(AppDialogs.dp(a,440),Math.max(AppDialogs.dp(a,160),a.getResources().getDisplayMetrics().widthPixels-AppDialogs.dp(a,32))),-2);
        int titleId=a.getResources().getIdentifier("alertTitle","id","android");
        View title=d.findViewById(titleId);
        if(title instanceof TextView){TextView t=(TextView)title;t.setTextSize(20);t.setTextColor(AppDialogs.color(a,dark,4));t.setTypeface(null,Typeface.BOLD);}
        TextView message=d.findViewById(android.R.id.message);
        if(message!=null){message.setTextSize(15);message.setTextColor(AppDialogs.color(a,dark,4));message.setLineSpacing(AppDialogs.dp(a,3),1f);}
        for(int which:new int[]{AlertDialog.BUTTON_POSITIVE,AlertDialog.BUTTON_NEGATIVE,AlertDialog.BUTTON_NEUTRAL}){
            Button b=d.getButton(which);if(b==null||b.getVisibility()!=View.VISIBLE)continue;
            boolean primary=which==AlertDialog.BUTTON_POSITIVE;
            b.setAllCaps(false);b.setTextSize(14);b.setTextColor(primary?AppDialogs.color(a,dark,7):AppDialogs.color(a,dark,4));
            b.setMinHeight(AppDialogs.dp(a,44));b.setMinimumHeight(AppDialogs.dp(a,44));b.setPadding(AppDialogs.dp(a,12),AppDialogs.dp(a,8),AppDialogs.dp(a,12),AppDialogs.dp(a,8));
            b.setBackground(new RippleDrawable(ColorStateList.valueOf(dark?0x22ffffff:0x22000000),AppDialogs.bg(a,primary?AppDialogs.color(a,dark,6):AppDialogs.color(a,dark,3),10),null));UiMotion.press(b,.97f);
        }
    }
}

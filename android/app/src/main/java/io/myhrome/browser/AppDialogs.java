package io.myhrome.browser;

import android.app.Activity;
import android.app.Dialog;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.function.IntConsumer;

/** Myhrome-owned dialogs share the Settings palette. Android security prompts remain native. */
final class AppDialogs {
    static boolean dark(Activity a){int t=a.getSharedPreferences("myhrome",0).getInt("theme",0);return t==2||(t==0&&(a.getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES);}
    static int dp(Activity a,int n){return Math.round(n*a.getResources().getDisplayMetrics().density);}
    static int color(Activity a,boolean dark,int index){return BrowserThemes.palette(a.getSharedPreferences("myhrome",0).getString("browserTheme","classic"),dark)[index];}
    static int text(boolean dark){return dark?0xffeeeeee:0xff343940;}
    static int muted(boolean dark){return dark?0xffa9aaae:0xff68717a;}
    static int panel(boolean dark){return dark?0xff303133:Color.WHITE;}
    static int raised(boolean dark){return dark?0xff252627:0xffedf0f2;}
    static int accent(boolean dark){return dark?0xff9dc1d4:0xff426d81;}
    static GradientDrawable bg(Activity a,int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(a,radius));return d;}
    static TextView label(Activity a,String value,int size,int color){TextView v=new TextView(a);v.setText(value);v.setTextSize(size);v.setTextColor(color);return v;}
    static LinearLayout column(Activity a){LinearLayout l=new LinearLayout(a);l.setOrientation(LinearLayout.VERTICAL);return l;}
    static Dialog message(Activity a,boolean dark,String title,String message,String primary,Runnable run,String secondary,Runnable cancel){
        TextView body=label(a,message,15,color(a,dark,4));body.setLineSpacing(dp(a,3),1f);
        return show(a,dark,title,body,primary,run,secondary,cancel,null,null);
    }
    static Button button(Activity a,boolean dark,String name,boolean primary,Runnable run){
        Button b=new Button(a);b.setAllCaps(false);b.setText(name);b.setTextSize(15);b.setTextColor(primary?color(a,dark,7):color(a,dark,4));b.setMinHeight(dp(a,46));b.setMinimumHeight(dp(a,46));b.setPadding(dp(a,12),dp(a,9),dp(a,12),dp(a,9));b.setElevation(0);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(dark?0x22ffffff:0x22000000),bg(a,primary?color(a,dark,6):color(a,dark,3),10),null));b.setOnClickListener(v->run.run());UiMotion.press(b,.97f);return b;
    }
    static Dialog show(Activity a,boolean dark,String title,View body,String primary,Runnable run,String secondary,Runnable cancel,String extra,Runnable extraRun){
        Dialog d=new Dialog(a);d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout content=column(a);content.setPadding(dp(a,20),dp(a,18),dp(a,20),dp(a,18));content.setBackground(bg(a,color(a,dark,2),18));
        TextView heading=label(a,title,20,color(a,dark,4));heading.setTypeface(null,Typeface.BOLD);heading.setPadding(0,0,0,dp(a,14));content.addView(heading,new LinearLayout.LayoutParams(-1,-2));
        content.addView(body,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout actions=column(a);actions.setPadding(0,dp(a,16),0,0);
        if(primary!=null)actions.addView(button(a,dark,primary,true,()->{d.dismiss();if(run!=null)run.run();}),new LinearLayout.LayoutParams(-1,-2));
        if(extra!=null){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(a,8);actions.addView(button(a,dark,extra,false,()->{d.dismiss();if(extraRun!=null)extraRun.run();}),lp);}
        if(secondary!=null){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(a,8);actions.addView(button(a,dark,secondary,false,()->{d.dismiss();if(cancel!=null)cancel.run();}),lp);}
        if(actions.getChildCount()>0)content.addView(actions);
        ScrollView scroll=new ScrollView(a);scroll.setFillViewport(false);scroll.setClipToPadding(false);scroll.addView(content,new ScrollView.LayoutParams(-1,-2));d.setContentView(scroll);
        Window w=d.getWindow();if(w!=null){w.setBackgroundDrawableResource(android.R.color.transparent);w.setGravity(Gravity.CENTER);w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);w.setDimAmount(.45f);UiMotion.window(a,w,false);}
        d.show();if(w!=null)w.setLayout(Math.min(dp(a,440),Math.max(dp(a,160),a.getResources().getDisplayMetrics().widthPixels-dp(a,32))),-2);return d;
    }
    static Dialog choose(Activity a,boolean dark,String title,String[] options,int selected,IntConsumer select){
        LinearLayout list=column(a);list.setBackground(bg(a,color(a,dark,3),10));list.setClipToOutline(true);
        final Dialog[] holder=new Dialog[1];
        for(int i=0;i<options.length;i++){final int index=i;if(i>0){View divider=new View(a);divider.setBackgroundColor(color(a,dark,8));list.addView(divider,new LinearLayout.LayoutParams(-1,1));}
            Button row=button(a,dark,options[i]+(i==selected?"  ✓":""),false,()->{holder[0].dismiss();select.accept(index);});row.setGravity(Gravity.CENTER_VERTICAL|Gravity.START);row.setTextColor(i==selected?color(a,dark,6):color(a,dark,4));row.setPadding(dp(a,14),dp(a,10),dp(a,14),dp(a,10));list.addView(row,new LinearLayout.LayoutParams(-1,-2));}
        holder[0]=show(a,dark,title,list,null,null,L.t("Zamknij"),null,null,null);return holder[0];
    }
}

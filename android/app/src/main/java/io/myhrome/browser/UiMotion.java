package io.myhrome.browser;
import android.animation.ValueAnimator;
import android.content.Context;
import android.content.SharedPreferences;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.animation.DecelerateInterpolator;

/** Only browser controls, not web content. Never consume a touch or defer the action. */
final class UiMotion {
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("myhrome",Context.MODE_PRIVATE);}
    static boolean enabled(Context c){SharedPreferences p=prefs(c);return !p.getBoolean("lowMotion",false)&&!p.getBoolean("batterySaver",false)&&ValueAnimator.areAnimatorsEnabled();}
    static void tick(View v){if(v.isEnabled()&&prefs(v.getContext()).getBoolean("haptics",true))v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);}
    static void press(View v,float scale){
        v.setOnTouchListener(new View.OnTouchListener(){
            boolean down=false;
            @Override public boolean onTouch(View view,MotionEvent event){
                int action=event.getActionMasked();
                if(action==MotionEvent.ACTION_DOWN){
                    down=view.isEnabled()&&view.isClickable();
                    if(down&&enabled(view.getContext()))view.animate().scaleX(scale).scaleY(scale).setDuration(75).setInterpolator(new DecelerateInterpolator()).start();
                }else if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){
                    if(down){
                        boolean click=action==MotionEvent.ACTION_UP&&view.isPressed()&&event.getX()>=0&&event.getX()<view.getWidth()&&event.getY()>=0&&event.getY()<view.getHeight();
                        view.animate().cancel();if(enabled(view.getContext()))view.animate().scaleX(1).scaleY(1).setDuration(130).setInterpolator(new DecelerateInterpolator()).start();else{view.setScaleX(1);view.setScaleY(1);}
                        if(click)tick(view);
                    }down=false;
                }else if(action==MotionEvent.ACTION_MOVE&&down&&(event.getX()<0||event.getX()>view.getWidth()||event.getY()<0||event.getY()>view.getHeight())){
                    down=false;view.animate().cancel();view.animate().scaleX(1).scaleY(1).setDuration(90).start();
                }
                return false;
            }
        });
    }
    static void window(Context c,Window w,boolean sheet){if(w!=null)w.setWindowAnimations(enabled(c)?(sheet?R.style.MyhromeSheetMotion:R.style.MyhromePopupMotion):R.style.MyhromeNoMotion);}
}

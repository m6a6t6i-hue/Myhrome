package io.myhrome.browser;
import android.content.Context;
import android.graphics.*;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.View;
/** Theme glow for the new-tab surface and static tab overview. No bitmap allocations. */
final class ThemeAmbientView extends View {
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);private final Matrix matrix=new Matrix();private final RadialGradient a,b;private final float radius=1f;private final PowerManager power;private final boolean animated;
 ThemeAmbientView(Context c,int[] p){this(c,p,true);}
 ThemeAmbientView(Context c,int[] p,boolean animated){super(c);this.animated=animated;int alpha=(p[0]==0xfff2faf8||p[0]==0xfffbf3ff||p[0]==0xffedf8ff||p[0]==0xfffff5ee||p[0]==0xfff1f8ed)?72:85;a=gradient(p[9],alpha);b=gradient(p[10],alpha);power=(PowerManager)c.getSystemService(Context.POWER_SERVICE);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
 private RadialGradient gradient(int color,int alpha){return new RadialGradient(0,0,radius,new int[]{(color&0xffffff)|(alpha<<24),(color&0xffffff)|((alpha/3)<<24),color&0xffffff},new float[]{0,.45f,1},Shader.TileMode.CLAMP);}
 private void drawGlow(Canvas c,RadialGradient g,float x,float y,float r){matrix.reset();matrix.setScale(r,r);matrix.postTranslate(x,y);g.setLocalMatrix(matrix);paint.setShader(g);c.drawRect(0,0,getWidth(),getHeight(),paint);}
 @Override protected void onDraw(Canvas c){super.onDraw(c);boolean animate=animated&&isShown()&&hasWindowFocus()&&getWindowVisibility()==VISIBLE&&UiMotion.enabled(getContext())&&(power==null||!power.isPowerSaveMode());double phase=animate?(SystemClock.uptimeMillis()%24000L)*Math.PI*2/24000:0;float w=getWidth(),h=getHeight(),r=Math.max(w,h)*.67f;drawGlow(c,a,w*(.27f+.13f*(float)Math.sin(phase)),h*(.27f+.10f*(float)Math.cos(phase)),r);drawGlow(c,b,w*(.72f-.12f*(float)Math.sin(phase)),h*(.73f-.13f*(float)Math.cos(phase)),r);if(animate)postInvalidateDelayed(50);}
 @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);invalidate();}
 @Override protected void onVisibilityChanged(View v,int visibility){super.onVisibilityChanged(v,visibility);if(visibility==VISIBLE)invalidate();}
}

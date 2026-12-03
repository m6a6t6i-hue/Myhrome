package io.myhrome.browser;

import android.content.Context;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.PanZoomController;

// GeckoView that turns a horizontal finger swipe into a tab switch, but only where the page itself does not
// scroll sideways or consume the touch (carousels, maps, sliders). Gecko reports both per touch sequence.
public class SwipeGeckoView extends GeckoView {
    public interface Listener {
        boolean swipeStart(int dir); // dir: +1 = next tab (finger moves left), -1 = previous tab
        void swipeMove(float dx);
        void swipeEnd(float dx, float velocityX);
        void rotatePrepare(); // second finger down: a turn may follow, get a snapshot ready
        boolean rotateStart();
        void rotateMove(float degrees, float scale, float dx, float dy);
        void rotateEnd(float degrees);
        boolean pullStart();
        void pullMove(float dy);
        void pullEnd(float dy);
    }

    Listener listener;
    // true while the page itself handles two-finger turns (an image opened on its own): fingers go straight to Gecko
    java.util.function.BooleanSupplier pageTwist;
    java.util.function.Consumer<Boolean> motionListener;
    boolean motionDown;
    void motion(boolean down){if(motionDown==down)return;motionDown=down;if(motionListener!=null)motionListener.accept(down);}
    final int slop;
    float downX, downY;
    boolean swiping, locked, twisting, swallow, pulling;
    float twistStart, twistDistance, midX, midY;
    boolean holding, zooming;
    MotionEvent held;
    PanZoomController.InputResultDetail detail, twistDetail;
    VelocityTracker velocity;
    private final PreviewIdlePolicy previewIdle=new PreviewIdlePolicy();
    long previewDelay(){return previewIdle.delay(android.os.SystemClock.uptimeMillis());}
    @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(!focus){previewIdle.cancel(android.os.SystemClock.uptimeMillis());motion(false);}}

    public SwipeGeckoView(Context context) {
        super(context);
        slop = Math.round(26 * context.getResources().getDisplayMetrics().density);
    }

    void cancelToPage(MotionEvent e) {
        MotionEvent cancel = MotionEvent.obtain(e);
        cancel.setAction(MotionEvent.ACTION_CANCEL);
        super.onTouchEvent(cancel);
        cancel.recycle();
    }

    float lastTwist;
    static float mid(MotionEvent e, int axis) {
        return axis == 0 ? (e.getRawX(0) + e.getRawX(1)) / 2 : (e.getRawY(0) + e.getRawY(1)) / 2;
    }
    // the gesture is a zoom after all: give Gecko the held second finger, then the current event
    void release(MotionEvent current) {
        holding = false;
        zooming = true;
        if (held != null) {
            super.onTouchEvent(held);
            held.recycle();
            held = null;
        }
        if (current != null) super.onTouchEvent(current);
    }
    // screen coordinates: the view itself turns and scales during the gesture, its own coordinates would follow it
    static float rawAngle(MotionEvent e) {
        return (float) Math.toDegrees(Math.atan2(e.getRawY(1) - e.getRawY(0), e.getRawX(1) - e.getRawX(0)));
    }
    static float distance(MotionEvent e) {
        return (float) Math.hypot(e.getRawX(1) - e.getRawX(0), e.getRawY(1) - e.getRawY(0));
    }
    float twistAngle(MotionEvent e) {
        if (e.getPointerCount() < 2) return lastTwist;
        float d = rawAngle(e) - twistStart;
        while (d > 180) d -= 360;
        while (d < -180) d += 360;
        return lastTwist = d;
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int action = e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN)motion(true);else if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL)motion(false);
        previewIdle.touch(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL,android.os.SystemClock.uptimeMillis());
        if (action == MotionEvent.ACTION_DOWN) {
            downX = e.getX();
            downY = e.getY();
            swiping = false;
            locked = false;
            pulling = false;
            holding = false;
            zooming = false;
            twisting = false;
            swallow = false;
            twistDistance = 0;
            detail = null;
            if (velocity != null) velocity.recycle();
            velocity = VelocityTracker.obtain();
            velocity.addMovement(e);
            onTouchEventForDetailResult(e).accept(d -> detail = d);
            return true;
        }
        if (velocity != null) velocity.addMovement(e);
        // Two fingers: the second finger is held back from Gecko until the gesture is clear. Spreading the fingers
        // hands everything to Gecko (native zoom); a twist turns, zooms and moves the page with the fingers.
        if (twisting) {
            if (action == MotionEvent.ACTION_MOVE && e.getPointerCount() >= 2) listener.rotateMove(twistAngle(e), distance(e) / twistDistance, mid(e, 0) - midX, mid(e, 1) - midY);
            else if (action == MotionEvent.ACTION_POINTER_UP || action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                twisting = false;
                swallow = action != MotionEvent.ACTION_UP && action != MotionEvent.ACTION_CANCEL;
                listener.rotateEnd(lastTwist);
            }
            return true;
        }
        if (swallow) {
            if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) swallow = false;
            return true;
        }
        if (action == MotionEvent.ACTION_POINTER_DOWN && e.getPointerCount() == 2 && !swiping && !pulling && !zooming && listener != null && (pageTwist == null || !pageTwist.getAsBoolean())) {
            twistStart = rawAngle(e);
            twistDistance = Math.max(1, distance(e));
            midX = mid(e, 0);
            midY = mid(e, 1);
            lastTwist = 0;
            if (held != null) held.recycle();
            held = MotionEvent.obtain(e);
            holding = true;
            listener.rotatePrepare();
            return true;
        }
        if (holding) {
            if (action == MotionEvent.ACTION_MOVE && e.getPointerCount() >= 2) {
                float deg = twistAngle(e), scale = distance(e) / twistDistance;
                if (Math.abs(deg) > 12 && listener.rotateStart()) {
                    holding = false;
                    twisting = true;
                    cancelToPage(e);
                    listener.rotateMove(deg, scale, mid(e, 0) - midX, mid(e, 1) - midY);
                    return true;
                }
                // a clear spread without much twist is a zoom; while the fingers also turn, keep waiting
                if (Math.abs(scale - 1) > 0.08f && Math.abs(deg) < 7) release(e);
                else if (Math.abs(scale - 1) > 0.3f) release(e);
                return true;
            }
            release(null);
        }
        // pull down at the top of the page: refresh
        if (pulling) {
            if (action == MotionEvent.ACTION_MOVE) listener.pullMove(e.getY() - downY);
            else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                pulling = false;
                listener.pullEnd(action == MotionEvent.ACTION_UP ? e.getY() - downY : 0);
            }
            return true;
        }
        if (swiping) {
            if (action == MotionEvent.ACTION_MOVE) listener.swipeMove(e.getX() - downX);
            else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
                float vx = 0;
                if (velocity != null) {
                    velocity.computeCurrentVelocity(1000);
                    vx = velocity.getXVelocity();
                }
                swiping = false;
                listener.swipeEnd(action == MotionEvent.ACTION_UP ? e.getX() - downX : 0, action == MotionEvent.ACTION_UP ? vx : 0);
            }
            return true;
        }
        if (e.getPointerCount() > 1) locked = true;
        if (action == MotionEvent.ACTION_MOVE && !locked && listener != null) {
            float dx = e.getX() - downX, dy = e.getY() - downY;
            if (Math.abs(dy) > slop && Math.abs(dy) >= Math.abs(dx)) {
                locked = true;
                boolean atTop = detail != null && detail.handledResult() != PanZoomController.INPUT_RESULT_HANDLED_CONTENT && (detail.scrollableDirections() & PanZoomController.SCROLLABLE_FLAG_TOP) == 0;
                if (dy > 0 && atTop && e.getPointerCount() == 1 && listener.pullStart()) {
                    pulling = true;
                    cancelToPage(e);
                    listener.pullMove(dy);
                    return true;
                }
            }
            else if (Math.abs(dx) > slop && Math.abs(dx) > 2.2f * Math.abs(dy)) {
                locked = true;
                int sideways = dx < 0 ? PanZoomController.SCROLLABLE_FLAG_RIGHT : PanZoomController.SCROLLABLE_FLAG_LEFT;
                boolean pageWants = detail == null
                        || detail.handledResult() == PanZoomController.INPUT_RESULT_HANDLED_CONTENT
                        || (detail.scrollableDirections() & sideways) != 0;
                if (!pageWants && listener.swipeStart(dx < 0 ? 1 : -1)) {
                    swiping = true;
                    cancelToPage(e);
                    listener.swipeMove(dx);
                    return true;
                }
            }
        }
        return super.onTouchEvent(e);
    }
}

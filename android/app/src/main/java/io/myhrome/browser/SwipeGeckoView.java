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
        boolean rotateStart();
        void rotateMove(float degrees);
        void rotateEnd(float degrees);
        boolean pullStart();
        void pullMove(float dy);
        void pullEnd(float dy);
    }

    Listener listener;
    final int slop;
    float downX, downY;
    boolean swiping, locked, twisting, swallow, pulling;
    float twistStart, twistDistance;
    PanZoomController.InputResultDetail detail, twistDetail;
    VelocityTracker velocity;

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
    static float rawAngle(MotionEvent e) {
        return (float) Math.toDegrees(Math.atan2(e.getY(1) - e.getY(0), e.getX(1) - e.getX(0)));
    }
    static float distance(MotionEvent e) {
        return (float) Math.hypot(e.getX(1) - e.getX(0), e.getY(1) - e.getY(0));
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
        if (action == MotionEvent.ACTION_DOWN) {
            downX = e.getX();
            downY = e.getY();
            swiping = false;
            locked = false;
            pulling = false;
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
        // two-finger twist turns the whole page (pinch zoom stays with Gecko: a twist must clearly beat the pinch)
        if (twisting) {
            float deg = twistAngle(e);
            if (action == MotionEvent.ACTION_MOVE && e.getPointerCount() >= 2) listener.rotateMove(deg);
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
        if (action == MotionEvent.ACTION_POINTER_DOWN && e.getPointerCount() == 2 && !swiping) {
            twistStart = rawAngle(e);
            twistDistance = distance(e);
            twistDetail = null;
            onTouchEventForDetailResult(e).accept(d -> twistDetail = d);
            return true;
        }
        if (action == MotionEvent.ACTION_MOVE && e.getPointerCount() == 2 && !swiping && listener != null && twistDistance > 0) {
            float deg = twistAngle(e), scale = distance(e) / twistDistance;
            boolean content = twistDetail != null && twistDetail.handledResult() == PanZoomController.INPUT_RESULT_HANDLED_CONTENT;
            if (Math.abs(deg) > 24 && Math.abs(scale - 1) < 0.2f && !content && listener.rotateStart()) {
                twisting = true;
                cancelToPage(e);
                listener.rotateMove(deg);
                return true;
            }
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

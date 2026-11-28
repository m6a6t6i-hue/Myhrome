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
    }

    Listener listener;
    final int slop;
    float downX, downY;
    boolean swiping, locked;
    PanZoomController.InputResultDetail detail;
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

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            downX = e.getX();
            downY = e.getY();
            swiping = false;
            locked = false;
            detail = null;
            if (velocity != null) velocity.recycle();
            velocity = VelocityTracker.obtain();
            velocity.addMovement(e);
            onTouchEventForDetailResult(e).accept(d -> detail = d);
            return true;
        }
        if (velocity != null) velocity.addMovement(e);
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
            if (Math.abs(dy) > slop && Math.abs(dy) >= Math.abs(dx)) locked = true;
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

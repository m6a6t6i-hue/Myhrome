package io.myhrome.browser;
/** Pure geometry in absolute screen pixels, independent of Android UI classes. */
final class MenuBounds {
    static int width(int left,int right,int preferred,int margin) {
        return Math.max(0,Math.min(preferred,right-left-2*Math.max(0,margin)));
    }
    static int[] place(int left,int top,int right,int bottom,int anchorRight,int anchorTop,int width,int contentHeight,int margin) {
        margin=Math.max(0,margin);
        int l=left+margin,t=top+margin,r=right-margin,b=bottom-margin;
        int w=Math.min(width,r-l),h=Math.min(contentHeight,b-t);
        if(w<=0||h<=0)return null;
        int x=Math.max(l,Math.min(anchorRight-w,r-w));
        int y=Math.max(t,Math.min(anchorTop,b-h));
        return new int[]{x,y,w,h};
    }
}

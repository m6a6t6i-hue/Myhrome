package io.myhrome.browser;
// Private tabs never participate in image-based tab transitions.
final class SnapshotPolicy{
 static int[] previewSize(int width,int height){if(width<=0||height<=0)return new int[]{0,0};double scale=Math.min(1.0,Math.min(320.0/width,480.0/height));return new int[]{Math.max(1,(int)Math.round(width*scale)),Math.max(1,(int)Math.round(height*scale))};}
 static boolean privateBoundary(boolean sourcePrivate,boolean targetPrivate){return sourcePrivate||targetPrivate;}
}

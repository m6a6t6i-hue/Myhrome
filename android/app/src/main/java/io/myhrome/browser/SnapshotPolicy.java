package io.myhrome.browser;
// Private tabs never participate in image-based tab transitions.
final class SnapshotPolicy{
 static int[] previewSize(int width,int height){if(width<=0||height<=0)return new int[]{0,0};double scale=Math.min(1.0,Math.min(320.0/width,480.0/height));return new int[]{Math.max(1,(int)Math.round(width*scale)),Math.max(1,(int)Math.round(height*scale))};}
 static boolean validId(String id){return id!=null&&id.matches("[0-9a-f]{32}");}
 static boolean matches(String id,String expected,String storedId,String storedPage){return validId(id)&&id.equals(storedId)&&expected!=null&&expected.equals(storedPage);}
 static boolean privateBoundary(boolean sourcePrivate,boolean targetPrivate){return sourcePrivate||targetPrivate;}
}

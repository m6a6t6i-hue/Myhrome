package io.myhrome.browser;
// Private tabs never participate in image-based tab transitions.
final class SnapshotPolicy{
 static boolean privateBoundary(boolean sourcePrivate,boolean targetPrivate){return sourcePrivate||targetPrivate;}
}

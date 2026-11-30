package io.myhrome.browser;
public final class SnapshotPolicyTest{
 public static void main(String[] args){if(SnapshotPolicy.privateBoundary(false,false)||!SnapshotPolicy.privateBoundary(true,false)||!SnapshotPolicy.privateBoundary(false,true)||!SnapshotPolicy.privateBoundary(true,true))throw new AssertionError();}
}

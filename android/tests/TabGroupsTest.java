package io.myhrome.browser;
public final class TabGroupsTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){check(TabGroups.clean("  Łódź & Work  ").equals("Łódź & Work"));check(TabGroups.clean("x\nz").isEmpty());check(TabGroups.clean("x".repeat(41)).isEmpty());check(TabGroups.clean(null).isEmpty());}
}

package io.myhrome.browser;
public final class TabGroupsTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){check(TabGroups.clean("  Łódź & Work  ").equals("Łódź & Work"));check(TabGroups.clean("x\nz").isEmpty());check(TabGroups.clean("x".repeat(41)).isEmpty());check(TabGroups.clean(null).isEmpty());check(TabGroups.nextName(java.util.Set.of("Group 1","Group 3"),"Group").equals("Group 2"));check(TabGroups.previewColumns(1)==2);check(TabGroups.previewColumns(4)==2);check(TabGroups.previewColumns(5)==3);check(TabGroups.previewColumns(24)==3);check(TabGroups.zone(.1f).equals("before"));check(TabGroups.zone(.5f).equals("center"));check(TabGroups.zone(.9f).equals("after"));}
}

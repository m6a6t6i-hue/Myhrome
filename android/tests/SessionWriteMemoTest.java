package io.myhrome.browser;
public final class SessionWriteMemoTest{
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args){SessionWriteMemo m=new SessionWriteMemo();check(!m.unchanged("[]","0","cipher1","cipher2",null));m.saved("[]","0","cipher1","cipher2",null);check(m.unchanged("[]","0","cipher1","cipher2",null));check(!m.unchanged("[]","1","cipher1","cipher2",null));check(!m.unchanged("[]","0","bad","cipher2",null));check(!m.unchanged("[]","0","cipher1","cipher2","new notes"));check(!m.unchanged("[1]","0","cipher1","cipher2",null));}
}

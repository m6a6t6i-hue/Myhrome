package io.myhrome.browser;
final class TabGroups{
 static String nextName(java.util.Set<String> names,String prefix){int n=1;while(names.contains(prefix+" "+n))n++;return prefix+" "+n;}
 static int previewColumns(int count){return count<=4?2:3;}
 static String zone(float fraction){return fraction<.24f?"before":fraction>.76f?"after":"center";}
 static String clean(String value){if(value==null)return "";String name=value.trim();if(name.length()>40)return "";for(int i=0;i<name.length();){int cp=name.codePointAt(i),type=Character.getType(cp);if(type==Character.CONTROL||type==Character.FORMAT)return "";i+=Character.charCount(cp);}return name;}
}

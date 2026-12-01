package io.myhrome.browser;
final class DownloadResumePolicy {
 static boolean retryableHttp(int code){return code==408||code==429||code>=500&&code<=599;}
 static boolean matches(String range,long offset,long total){
  if(range==null||offset<0)return false;
  java.util.regex.Matcher m=java.util.regex.Pattern.compile("(?i)^bytes (\\d+)-(\\d+)/(\\d+|\\*)$").matcher(range.trim());
  if(!m.matches())return false;
  try{long start=Long.parseLong(m.group(1)),end=Long.parseLong(m.group(2)),size="*".equals(m.group(3))?-1:Long.parseLong(m.group(3));return start==offset&&end>=start&&(size<0?total<=0:end<size&&(total<=0||size==total));}catch(NumberFormatException e){return false;}
 }
}

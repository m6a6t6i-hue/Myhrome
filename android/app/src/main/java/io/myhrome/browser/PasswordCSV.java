package io.myhrome.browser;
import java.util.*;
import java.net.URI;
final class PasswordCSV {
 static final int LIMIT=2000;
 static final class Item {final String origin,user,password;Item(String o,String u,String p){origin=o;user=u;password=p;}}
 static final class Result {final List<Item> items=new ArrayList<>();int skipped;}
 static List<List<String>> rows(String text){
  if(text.startsWith("\uFEFF"))text=text.substring(1);
  List<List<String>> all=new ArrayList<>();List<String> row=new ArrayList<>();StringBuilder f=new StringBuilder();boolean quoted=false,after=false;
  for(int i=0;i<text.length();i++){char c=text.charAt(i);
   if(quoted){if(c=='"'){if(i+1<text.length()&&text.charAt(i+1)=='"'){f.append('"');i++;}else{quoted=false;after=true;}}else f.append(c);}
   else if(c==','||c=='\r'||c=='\n'){row.add(f.toString());f.setLength(0);after=false;if(row.size()>64)throw new IllegalArgumentException();if(c!=','){if(c=='\r'&&i+1<text.length()&&text.charAt(i+1)=='\n')i++;if(row.stream().anyMatch(x->!x.isEmpty()))all.add(row);row=new ArrayList<>();if(all.size()>10001)throw new IllegalArgumentException();}}
   else if(c=='"'&&f.length()==0&&!after)quoted=true;else{if(after||c=='"')throw new IllegalArgumentException();f.append(c);}
  }
  if(quoted)throw new IllegalArgumentException();if(f.length()>0||!row.isEmpty()||after){row.add(f.toString());if(row.size()>64)throw new IllegalArgumentException();all.add(row);}return all;
 }
 static String at(List<String> r,int i){return i<r.size()?r.get(i):"";}
 static Result parse(String text){
  List<List<String>> all=rows(text);if(all.isEmpty())throw new IllegalArgumentException();List<String> h=all.remove(0);h.replaceAll(x->x.trim().toLowerCase(Locale.ROOT));int u=h.indexOf("url"),n=h.indexOf("username"),p=h.indexOf("password");if(u<0||n<0||p<0)throw new IllegalArgumentException();
  Result out=new Result();for(List<String> r:all)try{String raw=at(r,u).trim(),user=at(r,n),password=at(r,p);URI uri=new URI(raw);
   if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getRawUserInfo()!=null||user.length()>300||password.isEmpty()||password.length()>16384||user.indexOf('\0')>=0||password.indexOf('\0')>=0||out.items.size()>=LIMIT)throw new IllegalArgumentException();
   String origin="https://"+uri.getHost().toLowerCase(Locale.ROOT)+(uri.getPort()!=-1&&uri.getPort()!=443?":"+uri.getPort():"");out.items.add(new Item(origin,user,password));
  }catch(Exception e){out.skipped++;}return out;
 }
}

package io.myhrome.browser;
public final class PasswordCSVTest{
 public static void main(String[] args){
  PasswordCSV.Result r=PasswordCSV.parse("\uFEFFname,url,username,password\r\na,https://example.org/path,\"u,ser\",\"p\"\"ass\nword\"\r\nb,http://example.org,u,p");
  if(r.items.size()!=1||r.skipped!=1||!r.items.get(0).origin.equals("https://example.org")||!r.items.get(0).user.equals("u,ser")||!r.items.get(0).password.equals("p\"ass\nword"))throw new AssertionError();
  try{PasswordCSV.parse("url,username,password\nhttps://example.org,u,\"broken");throw new AssertionError();}catch(IllegalArgumentException expected){}
  System.out.println("PasswordCSV tests passed");
 }
}

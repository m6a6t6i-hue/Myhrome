package io.myhrome.browser;
public final class BrowserThemesTest{
 static double channel(int v){double x=v/255.0;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);}
 static double lum(int c){return .2126*channel(c>>16&255)+.7152*channel(c>>8&255)+.0722*channel(c&255);}
 static void contrast(int a,int b){double x=lum(a),y=lum(b);if((Math.max(x,y)+.05)/(Math.min(x,y)+.05)<4.5)throw new AssertionError("contrast "+Integer.toHexString(a)+" "+Integer.toHexString(b));}
 public static void main(String[] args){if(BrowserThemes.index("bad")!=0||BrowserThemes.index(null)!=0)throw new AssertionError();for(String id:BrowserThemes.IDS)if(!id.equals("classic"))for(boolean dark:new boolean[]{false,true}){int[] p=BrowserThemes.palette(id,dark);contrast(p[4],p[2]);contrast(p[4],p[3]);contrast(p[5],p[2]);contrast(p[6],p[7]);}}
}

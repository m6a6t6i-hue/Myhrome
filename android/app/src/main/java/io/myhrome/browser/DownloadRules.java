package io.myhrome.browser;
import java.util.*;
final class DownloadRules {
    static final String[] TYPES={"image","video","audio","document","archive","pattern","all"};
    static final String DEFAULT="Myhrome";
    static final class Rule {final String type,pattern,folder;Rule(String t,String p,String f){type=t;pattern=p;folder=f;}}
    static boolean validPattern(String p){return p!=null&&!p.isEmpty()&&p.length()<=160&&p.equals(p.trim())&&!p.matches("(?s).*[\\\\/:\\x00-\\x1f].*");}
    static boolean validFolder(String p){if(p==null||p.isEmpty()||p.length()>240||!p.equals(p.trim()))return false;for(String part:p.split("/",-1)){if(part.isEmpty()||part.startsWith(".")||part.endsWith(".")||!part.equals(part.trim())||part.matches("(?s).*[\\\\:*?\"<>|\\x00-\\x1f].*"))return false;}return true;}
    static boolean valid(Rule r){return r!=null&&Arrays.asList(TYPES).contains(r.type)&&validFolder(r.folder)&&(!"pattern".equals(r.type)||validPattern(r.pattern));}
    static boolean glob(String p,String n){p=p.toLowerCase(Locale.ROOT);n=n.toLowerCase(Locale.ROOT);int i=0,j=0,star=-1,mark=0;while(i<n.length()){if(j<p.length()&&(p.charAt(j)=='?'||p.charAt(j)==n.charAt(i))){i++;j++;}else if(j<p.length()&&p.charAt(j)=='*'){star=j++;mark=i;}else if(star>=0){j=star+1;i=++mark;}else return false;}while(j<p.length()&&p.charAt(j)=='*')j++;return j==p.length();}
    static String extensions(String t){switch(t){case "image":return "jpg jpeg png gif webp avif bmp svg ico heic heif tiff tif raw dng nef cr2 cr3 arw";case "video":return "mp4 webm mov mkv avi m4v mpeg mpg wmv flv 3gp";case "audio":return "mp3 wav flac m4a aac ogg opus wma aiff alac";case "document":return "txt pdf doc docx odt rtf xls xlsx ods csv ppt pptx odp md epub json xml";case "archive":return "zip rar 7z tar gz bz2 xz tgz";default:return "";}}
    static boolean matches(Rule r,String name,String mime){if(!valid(r))return false;name=name==null?"":name.replace('\\','/');name=name.substring(name.lastIndexOf('/')+1);String m=mime==null?"":mime.toLowerCase(Locale.ROOT),n=name.toLowerCase(Locale.ROOT);if("pattern".equals(r.type))return glob(r.pattern,n);if("all".equals(r.type))return true;if(Arrays.asList("image","audio","video").contains(r.type)&&m.startsWith(r.type+"/"))return true;int i=n.lastIndexOf('.');return i>=0&&i<n.length()-1&&Arrays.asList(extensions(r.type).split(" ")).contains(n.substring(i+1));}
    static String folder(List<Rule> rules,String name,String mime){for(Rule r:rules)if(matches(r,name,mime))return r.folder;return DEFAULT;}
}

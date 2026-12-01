package io.myhrome.browser;
import java.util.*;
public class DownloadRulesTest {
 public static void main(String[] args){List<DownloadRules.Rule> rules=Arrays.asList(new DownloadRules.Rule("pattern","mato*.txt","moje/teksty"),new DownloadRules.Rule("document","","dokumenty"),new DownloadRules.Rule("image","","xxx/obrazki"));
 if(!DownloadRules.folder(rules,"MATO-2.TXT","text/plain").equals("moje/teksty"))throw new AssertionError("priority");
 if(!DownloadRules.folder(rules,"notes.txt","").equals("dokumenty"))throw new AssertionError("document");
 if(!DownloadRules.folder(rules,"image","image/png").equals("xxx/obrazki"))throw new AssertionError("mime");
 if(!DownloadRules.folder(rules,"photo.NEF","application/octet-stream").equals("xxx/obrazki"))throw new AssertionError("extension");
 if(!DownloadRules.folder(rules,"app.apk","").equals("Myhrome"))throw new AssertionError("default");
 for(String p:new String[]{"../x","/x","x/../y","x//y","x\\y","x:y",".hidden"})if(DownloadRules.validFolder(p))throw new AssertionError(p);
 if(!DownloadRules.folder(rules,"download","application/pdf").equals("dokumenty"))throw new AssertionError("document MIME");
 if(!DownloadRules.folder(rules,"jpg","application/octet-stream").equals("Myhrome"))throw new AssertionError("bare filename");
 if(!DownloadRules.glob("file?.txt","file1.txt")||DownloadRules.glob("file?.txt","file12.txt"))throw new AssertionError("glob");
 }
}

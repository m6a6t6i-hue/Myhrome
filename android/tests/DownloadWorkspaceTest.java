package io.myhrome.browser;
import java.io.File;
import java.nio.file.Files;
public final class DownloadWorkspaceTest {
    public static void main(String[] args) throws Exception {
        File root=Files.createTempDirectory("myhrome-test").toFile();
        try {
            File cache=new File(root,"cache");cache.mkdir();
            File outside=new File(root,"keep.mp4");Files.writeString(outside.toPath(),"user");
            File unrelated=new File(cache,"gecko-cache");unrelated.mkdir();
            File scratch=DownloadWorkspace.create(cache);File segment=new File(scratch,"segment.ts");Files.writeString(segment.toPath(),"temp");
            File old=new File(cache,"myhrome-hls-1-2");old.mkdir();
            File legacy=new File(cache,"myhrome-export-1234.mp4");Files.writeString(legacy.toPath(),"old");
            Files.createSymbolicLink(new File(scratch,"link").toPath(),outside.toPath());
            DownloadWorkspace.cleanOrphans(cache);
            if(scratch.exists()||old.exists()||legacy.exists()||!outside.exists()||!unrelated.exists())throw new AssertionError("Unsafe or incomplete cleanup");
            File a=DownloadWorkspace.create(cache),b=DownloadWorkspace.create(cache);
            DownloadWorkspace.deleteTree(a);if(a.exists()||!b.exists())throw new AssertionError("Cross-task deletion");
            System.out.println("DownloadWorkspace: cleanup and isolation tests passed");
        } finally {DownloadWorkspace.deleteTree(root);}
    }
}

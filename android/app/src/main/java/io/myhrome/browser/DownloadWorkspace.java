package io.myhrome.browser;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;

/** Only download-owned scratch files, never the public Downloads directory. */
final class DownloadWorkspace {
    private DownloadWorkspace() {}
    static File create(File cache) throws IOException {
        return Files.createTempDirectory(cache.toPath(),"myhrome-download-").toFile();
    }
    static boolean owned(File file) {
        String n=file.getName();
        return n.startsWith("myhrome-download-") || n.startsWith("myhrome-hls-")
            || n.matches("myhrome-(export-|a-|v-)[0-9]+\\.(mp4|webm|m4a)")
            || n.matches("myhrome-[0-9]+\\.media");
    }
    static void cleanOrphans(File cache) {
        File[] entries=cache.listFiles();
        if(entries!=null)for(File f:entries)if(owned(f))deleteTree(f);
    }
    static void deleteTree(File f) {
        if(f==null)return;
        try {
            if(!Files.isSymbolicLink(f.toPath())){
                File[] children=f.listFiles();
                if(children!=null)for(File c:children)deleteTree(c);
            }
            Files.deleteIfExists(f.toPath());
        }catch(IOException|SecurityException ignored){}
    }
}

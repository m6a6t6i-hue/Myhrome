package io.myhrome.browser;
import java.util.Map;
public final class DownloadFilenameTest {
    private static void check(String expected, String url, Map<String,String> headers, String fallback) {
        String actual = DownloadFilename.resolve(url, headers, fallback);
        if (!expected.equals(actual)) throw new AssertionError(expected + " != " + actual);
    }
    public static void main(String[] args) {
        String cdn = "https://cdn.example.com/8f29a7bc91d045e2?token=abc";
        check("Mytify.apk", cdn, Map.of("content-disposition", "attachment; filename=\"Mytify.apk\""), null);
        check("Zażółć gęślą.apk", cdn, Map.of("Content-Disposition", "attachment; filename=old.apk; filename*=UTF-8''Za%C5%BC%C3%B3%C5%82%C4%87%20g%C4%99%C5%9Bl%C4%85.apk"), null);
        check("a+b.pdf", cdn, Map.of("Content-Disposition", "attachment; filename*=UTF-8''a+b.pdf"), null);
        check("plain.zip", cdn, Map.of("Content-Disposition", "attachment; filename=plain.zip; filename*=UTF-8''%ZZ"), null);
        check("file; 1.pdf", cdn, Map.of("Content-Disposition", "attachment; filename=\"file; 1.pdf\""), null);
        check("safe.apk", cdn, Map.of("Content-Disposition", "attachment; filename=\"../../safe.apk\""), null);
        check("8f29a7bc91d045e2.apk", cdn, Map.of("Content-Type","application/vnd.android.package-archive"), null);
        check("original.zip", cdn, Map.of(), "original.zip");
        check("photo + 1.jpg", "https://example.com/photo%20+%201.jpg", Map.of(), null);
        check("download", "https://example.com/", Map.of(), null);
        check("archive.zip", cdn, Map.of("Content-Disposition", "attachment; filename=archive.zip","Content-Type","application/octet-stream"), null);
        check("x".repeat(106)+".apk", cdn, Map.of("Content-Disposition","attachment; filename="+"x".repeat(150)+".apk"), null);
        System.out.println("DownloadFilename: 12 tests passed");
    }
}

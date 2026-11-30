package io.myhrome.browser;
final class DownloadTabPolicy {
    static boolean temporary(String document,boolean note,boolean pinned){return !note&&!pinned&&(document==null||document.isEmpty()||"about:blank".equals(document));}
}

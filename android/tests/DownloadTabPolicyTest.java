package io.myhrome.browser;
public final class DownloadTabPolicyTest {public static void main(String[] args){if(!DownloadTabPolicy.temporary("",false,false)||DownloadTabPolicy.temporary("https://example.org",false,false)||DownloadTabPolicy.temporary("",true,false)||DownloadTabPolicy.temporary("",false,true))throw new AssertionError("download source preservation");}}

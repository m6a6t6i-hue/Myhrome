package io.myhrome.browser;
import java.util.List;
public final class UpdateAssetsTest {
    static final String DIGEST="sha256:"+"a".repeat(64);
    static UpdateAssets.Entry asset(String n){return new UpdateAssets.Entry(n,"uploaded",42,DIGEST);}
    static void require(boolean ok){if(!ok)throw new AssertionError("Update asset policy");}
    public static void main(String[] args){
        String old="Myhrome-0.8.6-arm64.apk",next="Myhrome-0.9.0-arm64.apk";
        UpdateAssets.Entry a=asset(old),c=asset(old+".sha256"),b=asset(next),d=asset(next+".sha256");
        require(UpdateAssets.select(List.of(a,c,b)).version.equals("0.8.6"));
        UpdateAssets.Asset picked=UpdateAssets.select(List.of(a,c,b,d));
        require(picked.version.equals("0.9.0")&&picked.url.equals("https://github.com/m6a6t6i-hue/Myhrome/releases/download/build-latest/"+next));
        require(UpdateAssets.select(List.of(b,d,b))==null);
        require(UpdateAssets.select(List.of(b,new UpdateAssets.Entry(next+".sha256","uploaded",42,"")))==null);
        require(UpdateAssets.select(List.of(new UpdateAssets.Entry(next,"new",42,DIGEST),d))==null);
        require(UpdateAssets.select(List.of(new UpdateAssets.Entry(next,"uploaded",0,DIGEST),d))==null);
        require(UpdateAssets.select(List.of(asset("Myhrome-0.9.0-Setup.exe"),asset("Myhrome-0.9.0-Setup.exe.sha256")))==null);
        System.out.println("UpdateAssets: tests passed");
    }
}

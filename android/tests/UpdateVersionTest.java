package io.myhrome.browser;
public final class UpdateVersionTest {
    public static void main(String[] args){
        if(!UpdateVersion.newer("0.3.10","0.3.9")||UpdateVersion.newer("0.3.3","0.3.3")||UpdateVersion.newer("0.3.2","0.3.3")||!UpdateVersion.newer("1.0.0","0.99.99"))throw new AssertionError("Version comparison");
        try{UpdateVersion.newer("invalid","0.3.3");throw new AssertionError("Invalid version accepted");}catch(IllegalArgumentException expected){}
        System.out.println("UpdateVersion: tests passed");
    }
}

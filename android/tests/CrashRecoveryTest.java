package io.myhrome.browser;
public final class CrashRecoveryTest {
    static void check(boolean b){if(!b)throw new AssertionError("Crash recovery retry");}
    public static void main(String[] args){
        check(CrashRecovery.autoRetry(-1,500));
        check(!CrashRecovery.autoRetry(0,1));
        check(!CrashRecovery.autoRetry(1000,20999));
        check(CrashRecovery.autoRetry(1000,21000));
        check(CrashRecovery.autoRetry(10000,500));
        System.out.println("CrashRecovery: tests passed");
    }
}

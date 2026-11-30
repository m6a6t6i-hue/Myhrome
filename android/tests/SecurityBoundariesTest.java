package io.myhrome.browser;
public final class SecurityBoundariesTest{
 static void expect(String a,String b){if(!java.util.Objects.equals(a,b))throw new AssertionError(a+" != "+b);}
 public static void main(String[] args){expect(SecurityBoundaries.origin("https://EXAMPLE.test:443/a"),"https://example.test");expect(SecurityBoundaries.origin("http://example.test:8080/a"),"http://example.test:8080");expect(SecurityBoundaries.origin("https://u:p@example.test"),null);expect(SecurityBoundaries.origin("data:text/html,x"),null);expect(SecurityBoundaries.origin("https://example.test:99999"),null);System.out.println("Security boundaries tests passed");}
}

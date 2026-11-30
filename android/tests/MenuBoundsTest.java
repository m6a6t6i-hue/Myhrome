package io.myhrome.browser;
import java.util.Arrays;
public final class MenuBoundsTest {
    static void same(int[] actual,int... expected){if(!Arrays.equals(actual,expected))throw new AssertionError(Arrays.toString(actual)+" != "+Arrays.toString(expected));}
    static void check(boolean b){if(!b)throw new AssertionError("Menu bounds");}
    public static void main(String[] args){
        check(MenuBounds.width(0,384,284,8)==284);
        same(MenuBounds.place(0,24,384,810,376,54,284,1100,8),92,32,284,770);
        same(MenuBounds.place(0,24,384,810,376,700,284,200,8),92,602,284,200);
        same(MenuBounds.place(30,0,800,360,795,25,284,1100,8),508,8,284,344);
        check(MenuBounds.width(20,220,284,8)==184);
        same(MenuBounds.place(20,50,220,500,500,-100,184,1000,8),28,58,184,434);
        check(MenuBounds.place(0,0,10,10,0,0,284,1000,8)==null);
        for(int w=120;w<=900;w+=37)for(int h=100;h<=1100;h+=53)for(int a=-40;a<=h+40;a+=49){
            int width=MenuBounds.width(17,w,284,8);
            int[] p=MenuBounds.place(17,21,w,h,w+20,a,width,1300,8);
            check(p!=null&&p[0]>=25&&p[1]>=29&&p[0]+p[2]<=w-8&&p[1]+p[3]<=h-8);
        }
        System.out.println("MenuBounds: tests passed");
    }
}

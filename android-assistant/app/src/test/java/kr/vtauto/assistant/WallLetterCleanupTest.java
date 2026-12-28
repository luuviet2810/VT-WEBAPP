package kr.vtauto.assistant;
import org.junit.Test;
import java.util.Arrays;
import static org.junit.Assert.*;
public class WallLetterCleanupTest {
 static final int W=600,H=450,BG=0xff536970,INK=0xffeeeeee;
 static class Frame implements WallInpaint.Pixels{
   final int[] px=new int[W*H];Frame(){Arrays.fill(px,BG);}
   public int get(int x,int y){return px[y*W+x];}public void set(int x,int y,int color){px[y*W+x]=color;}
   void box(int l,int t,int r,int b,int c){for(int y=t;y<b;y++)for(int x=l;x<r;x++)set(x,y,c);}
 }
 @Test public void repeatedAndClippedLettersWithRoof(){
   Frame f=new Frame();
   // Synthetic strokes on the actual style of backdrop: repeated logo, cut-off D and roof next to it.
   for(int x:new int[]{24,35,46,57,68,79,90,300,311,322,333,344,595}){f.box(x,76,Math.min(W,x+3),88,INK);f.box(x,76,Math.min(W,x+7),79,INK);}
   f.box(155,91,460,220,INK);f.box(180,109,435,180,0xff191919);f.box(255,250,340,270,INK);
   int[] before=f.px.clone();assertTrue(WallLetterCleanup.clean(f,W,H)>0);
   for(int x:new int[]{24,35,46,57,68,79,90,300,311,322,333,344,595})assertEquals("clipped/repeated stroke",BG,f.get(x,80));
   for(int y=95;y<H;y++)for(int x=0;x<W;x++)assertEquals("vehicle details unchanged",before[y*W+x],f.get(x,y));
 }
 @Test public void noLogoOrNonWallIsUnchanged(){Frame f=new Frame();assertEquals(0,WallLetterCleanup.clean(f,W,H));Arrays.fill(f.px,0xffeeeeee);assertEquals(0,WallLetterCleanup.clean(f,W,H));}
}

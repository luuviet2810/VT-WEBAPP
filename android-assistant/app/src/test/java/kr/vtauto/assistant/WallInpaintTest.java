package kr.vtauto.assistant;
import org.junit.Test;
import java.util.Arrays;
import static org.junit.Assert.*;
public class WallInpaintTest {
    static final int W=400,H=300,BG=0xff51656d,WHITE=0xffeeeeee;
    static class Frame implements WallInpaint.Pixels{
        final int[] pixels=new int[W*H];Frame(){Arrays.fill(pixels,BG);}
        public int get(int x,int y){return pixels[y*W+x];}
        public void set(int x,int y,int v){pixels[y*W+x]=v;}
    }
    @Test public void flatWallOnlyChangesMask(){
        Frame f=new Frame();for(int y=25;y<36;y++)for(int x=40;x<90;x++)if(x%5<2)f.set(x,y,WHITE);
        int[] old=f.pixels.clone();assertTrue(WallInpaint.safe(f,W,H,36,21,94,40));
        WallInpaint.fill(f,36,21,94,40);
        for(int y=0;y<H;y++)for(int x=0;x<W;x++){
            if(x>=36&&x<94&&y>=21&&y<40)assertEquals(BG,f.get(x,y));
            else assertEquals(old[y*W+x],f.get(x,y));
        }
    }
    @Test public void darkAndColoredTextOnBrightWall(){
        Frame f=new Frame();Arrays.fill(f.pixels,0xffeeeeee);
        for(int y=45;y<60;y++)for(int x=40;x<240;x++)if(x%7<3)f.set(x,y,0xff083b73);
        assertTrue(WallInpaint.safe(f,W,H,36,41,244,65));
        WallInpaint.fill(f,36,41,244,65);
        for(int pixel:f.pixels)assertEquals(0xffeeeeee,pixel);
    }
    @Test public void rejectsVehicleEdgeAndLowerPhoto(){
        Frame f=new Frame();for(int y=25;y<36;y++)for(int x=40;x<90;x++)if(x%5<2)f.set(x,y,WHITE);
        f.set(35,40,WHITE);assertFalse(WallInpaint.safe(f,W,H,36,21,94,40));
        assertFalse(WallInpaint.safe(f,W,H,36,150,94,170));assertFalse(WallInpaint.safe(f,W,H,0,20,94,40));
    }
}

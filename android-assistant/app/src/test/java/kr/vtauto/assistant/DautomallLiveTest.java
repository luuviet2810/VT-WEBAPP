package kr.vtauto.assistant;

import org.junit.Test;
import org.junit.Assume;
import java.net.URL;
import java.util.*;
import static org.junit.Assert.*;
public class DautomallLiveTest {
    @Test public void fetchRealAlbumsAndImages()throws Exception{
        Assume.assumeTrue("true".equals(System.getenv("DAUTOMALL_LIVE")));
        DautomallImport.Vehicle a=DautomallImport.fetch(DautomallImportTest.AVANTE);
        DautomallImport.Vehicle b=DautomallImport.fetch(DautomallImportTest.CASPER);
        assertEquals("A144766",a.albumId);assertEquals(20,a.images.size());assertEquals(81376,a.km);assertEquals(15500000,a.sourcePrice);
        assertEquals("A144768",b.albumId);assertEquals(20,b.images.size());assertEquals(78509,b.km);
        assertTrue(Collections.disjoint(a.images,b.images));assertTrue(a.options.contains("Smart Key"));assertFalse(a.options.contains("Cửa sổ trời"));
        long total=0;for(String url:a.images){byte[] bytes=DautomallImport.read(new URL(url),DautomallImport.MAX_PHOTO,true);assertTrue("Empty image",bytes.length>1024);assertTrue("JPEG signature",bytes[0]==(byte)255&&bytes[1]==(byte)216);total+=bytes.length;}
        assertTrue(total<DautomallImport.MAX_TOTAL);
        System.out.println("LIVE PASS: Avante 20 JPEG files, "+total+" bytes; Casper 20 distinct URLs; verified options and prices.");
    }
    @Test public void fetchUserMobileListing()throws Exception {
        Assume.assumeTrue("true".equals(System.getenv("DAUTOMALL_LIVE")));
        DautomallImport.Vehicle v=DautomallImport.fetch(DautomallImportTest.NEW_MOBILE);
        assertFalse(v.title.isEmpty());assertTrue(v.km>=0);assertTrue(v.sourcePrice>0);
        assertFalse(v.images.isEmpty());
        long total=0;
        for(String url:v.images){
            byte[] bytes=DautomallImport.read(new URL(url),DautomallImport.MAX_PHOTO,true);
            assertTrue(bytes.length>1024);total+=bytes.length;
        }
        assertTrue(total<DautomallImport.MAX_TOTAL);
        System.out.println("MOBILE LIVE PASS: "+v.title+"; album "+v.albumId+"; "+v.images.size()+" images; "+total+" bytes.");
    }
}

package kr.vtauto.assistant;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.*;

public class DautomallImportTest {
    static final String AVANTE="https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=95GAF52gRqfsC/Txf8liTA==";
    static final String CASPER="https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=x/dmDx0xPmz4NUBMqBV31A==";
    static final String MOBILE="https://m.dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=QGV6T/28AeAqFtw7G+Zaiw==&sLogReadRegDate=20261227184756";
    static final String NEW_MOBILE="https://m.dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=YouOaGyteeR/7YXkv3KCoQ==&sLogReadRegDate=20261228112429";
    @Test public void pastedFullLink()throws Exception{
        String expected="https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=YouOaGyteeR/7YXkv3KCoQ==";
        for(String value:new String[]{NEW_MOBILE,NEW_MOBILE.replace("&","&amp;"),NEW_MOBILE.replace("20261228112429",""),NEW_MOBILE.replace("20261228112429","expired")," "+NEW_MOBILE+"\n\u200B",NEW_MOBILE.replace("/7YX","%2F7YX"),NEW_MOBILE.replace("&","＆"),NEW_MOBILE.replace("&","&#x26;"),NEW_MOBILE.replace("&sLogReadRegDate=","%26sLogReadRegDate%3D"),NEW_MOBILE+"&trackingId=123&",NEW_MOBILE+"&sLogReadRegDate=20260101000000",NEW_MOBILE+"#details",NEW_MOBILE.replace("&sLog", "&\u2060sLog")})assertEquals(expected,DautomallImport.validate(value).toString());
    }
    @Test public void mobileLinkCanonicalization()throws Exception{
        String expected="https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=QGV6T/28AeAqFtw7G%2BZaiw==";
        assertEquals(expected,DautomallImport.validate(MOBILE).toString());
        assertEquals(expected,DautomallImport.validate(expected).toString());
        assertEquals(expected,DautomallImport.validate(MOBILE.replace("+","%2B")).toString());
        assertEquals(expected,DautomallImport.validate("https://www.dautomall.com/sub_buycar/buycarView.aspx?sLogReadRegDate=20261227184756&sCarProductCode=QGV6T%2F28AeAqFtw7G%2BZaiw%3D%3D").toString());
        for(String bad:new String[]{MOBILE+"&sCarProductCode=12345678",MOBILE.replace("m.dautomall.com","m.dautomall.com.evil.com"),MOBILE.replace("G+Z","G%26Z")}) {
            try{DautomallImport.validate(bad);fail("Unexpected accepted URL");}catch(java.io.IOException expectedFailure){}
        }
    }
    private static String fixture(String model,String grade,String date,String km,String price,String album,String[] names,String[] selected){
        StringBuilder h=new StringBuilder("<html><div class='product_slider_top'><div class='swiper-wrapper'>");
        h.append("<div class='swiper-slide swiper-slide-duplicate' style='background-image:url(https://image.dautomall.com/image_product/A999/duplicate.jpg)'></div>");
        for(String f:names)h.append("<div class='swiper-slide' style=\"background-image: url('https://image.dautomall.com/image_product/").append(album).append("/").append(f).append("')\"></div>");
        h.append("</div></div><div class='product_slider_thumbs'><div class='swiper-slide' style='background-image:url(https://image.dautomall.com/image_product/A999/thumb.jpg)'></div></div>");
        h.append("<h3><span id='Label_sCarNames'>").append(model).append("</span></h3><h5><span id='Label_sCarSubNames'>").append(grade).append("</span></h5>");
        h.append("<span id='Label_sCarProductFirstRegDate_sCarProductYearMonth'>").append(date).append("</span><span id='Label_BASIC_sCarProductMileage'>").append(km).append("</span>");
        h.append("<span id='Label_BASIC_sCarFuelName'>가솔린</span><span id='Label_BASIC_sCarTransmissionName'>오토</span><p class='ft_exo Mark_price'><span>").append(price).append("</span><em>만원</em></p>");
        h.append("<span id='BuyCarPopup_Option1_Label_Table'><table class='tb03'><tbody><tr><td><div><i></i>선루프</div></td></tr>");
        for(String option:selected)h.append("<tr><td><div class='pointer'><i></i>").append(option).append("</div></td></tr>");
        h.append("</tbody></table></span><div id='DealerHaveCar'><img src='https://image.dautomall.com/image_product/A999/recommend.jpg'></div></html>");
        return h.toString();
    }
    // Sanitized minimal fixtures transcribed from the observed live DOM (2026-12-27), not invented model facts.
    @Test public void observedAvanteAndCasper()throws Exception{
        String[] av={"15344520261224_754564327_437481472.JPG","15344520261224_779512050_993151223.JPG","15344520261224_171068507_536458524.JPG","15344520261224_520979988_302086107.JPG","15344520261224_351717374_988895887.jpg","15344520261224_511889300_866793990.jpg","15344520261224_547987306_779721486.jpg","15344520261224_408864544_384184555.jpg","15344520261224_187552965_128159914.jpg","15344520261224_138778184_823559919.jpg","15344520261224_929641987_642151727.jpg","15344520261224_783417585_726846001.jpg","15344520261224_972132642_222992461.jpg","15344520261224_104952116_380169168.JPG","15344520261224_467069378_309834855.jpg","15344520261224_444169795_419999737.jpg","15344520261224_472627754_922814182.JPG","15344520261224_622485413_497596646.jpg","15344520261224_255277423_768270476.jpg","15344520261224_881138427_676552376.jpg"};
        String[] avOptions={"전동접이 사이드 미러","알루미늄 휠","열선 스티어링 휠","ECM 룸미러","하이패스","파워 도어록","파워 스티어링 휠","파워 윈도우","에어백(운전석, 동승석)","에어백(사이드)","에어백(커튼)","브레이크 잠김 방지(ABS)","미끄럼 방지(TCS)","타이어 공기압센서(TPMS)","차선이탈 경보 시스템(LDWS)","주차감지센서","후측방 경보 시스템","후방 카메라","자동 에어컨","스마트키","무선도어 잠금장치","오토 라이트","내비게이션","블루투스","USB 단자","가죽시트","전동시트(운전석, 동승석)","열선시트","메모리 시트(운전석, 동승석)","통풍시트"};
        DautomallImport.Vehicle a=DautomallImport.parse(fixture("현대 아반떼 (CN7) (20년~23년)","가솔린 1600cc 1.6","2022년 10월(2023년식)","81,376km","1,550","A144766",av,avOptions));
        assertEquals("Hyundai Avante (CN7)",a.title);assertEquals("1.6",a.grade);assertEquals(2023,a.modelYear);assertEquals(81376,a.km);assertEquals(15500000,a.sourcePrice);assertEquals(20,a.images.size());assertEquals(30,a.options.size());assertFalse(a.options.contains("Cửa sổ trời"));
        assertTrue(a.images.stream().allMatch(s->s.contains("/A144766/")));assertTrue(a.images.get(0).endsWith(av[0]));
        String caption=a.caption(16900000);assertTrue(caption.contains("16.900.000"));assertFalse(caption.contains("15.500.000"));assertFalse(caption.contains("dautomall.com"));assertFalse(caption.contains("Màu xe"));assertTrue(caption.contains("https://dxehan.click/tim-xe"));assertTrue(caption.contains("\n• Smart Key"));
        String[] ca={"16372420261224_667402835_127035082.JPG","16372420261224_625118296_689691698.JPG","16372420261224_427044219_435514246.JPG","16372420261224_689863781_351221410.JPG","16372420261224_640477015_293143546.jpg","16372420261224_728019536_832678315.jpg","16372420261224_279696596_118891428.jpg","16372420261224_629427977_474009327.JPG","16372420261224_718518747_659839303.jpg","16372420261224_916445131_795663627.jpg","16372420261224_119164822_386843640.jpg","16372420261224_270422955_304879340.jpg","16372420261224_971909741_194323683.jpg","16372420261224_404816941_377185028.jpg","16372420261224_394189495_266594554.jpg","16372420261224_993683446_981586548.JPG","16372420261224_748669541_562171298.JPG","16372420261224_297194137_647512367.jpg","16372420261224_474003711_406858593.jpg","16372420261224_566425788_692048673.jpg"};
        String[] caOptions={"전동접이 사이드 미러","파워 도어록","파워 스티어링 휠","파워 윈도우","에어백(운전석, 동승석)","브레이크 잠김 방지(ABS)","타이어 공기압센서(TPMS)","주차감지센서","후방 카메라","자동 에어컨","스마트키","무선도어 잠금장치","오토 라이트","내비게이션","블루투스","USB 단자","가죽시트","열선시트","통풍시트"};
        DautomallImport.Vehicle c=DautomallImport.parse(fixture("현대 캐스퍼 (21년~24년)","가솔린 1000cc 밴","2023년 06월(2024년식)","78,509km","1,050","A144768",ca,caOptions));
        assertEquals("Hyundai Casper",c.title);assertEquals("Van",c.grade);assertEquals(2024,c.modelYear);assertEquals(78509,c.km);assertEquals(10500000,c.sourcePrice);assertEquals(20,c.images.size());assertEquals(19,c.options.size());assertTrue(Collections.disjoint(a.images,c.images));
    }
    @Test public void validateDomainAndMixedAlbum()throws Exception{
        assertEquals("dautomall.com",DautomallImport.validate(AVANTE).getHost());
        assertEquals(AVANTE,DautomallImport.validate(AVANTE+"&unknown=1#test").toString());
        for(String invalid:new String[]{"http://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=12345678","https://dautomall.com.evil.com/sub_buycar/buycarView.aspx?sCarProductCode=12345678","https://dautomall.com@evil.com/sub_buycar/buycarView.aspx?sCarProductCode=12345678","https://dautomall.com/sub_buycar/buycarView.aspx?x=1#sCarProductCode=12345678"}) {
            try{DautomallImport.validate(invalid);fail("Unexpected accepted URL: "+invalid);}catch(java.io.IOException expected){}
        }
        String f=fixture("현대 캐스퍼","가솔린","2024년 01월(2024년식)","10km","1,000","A1",new String[]{"a.jpg","b.jpg"},new String[]{"스마트키"});
        try{DautomallImport.parse(f.replace("A1/b.jpg","A2/b.jpg"));fail("Mixed album accepted");}catch(java.io.IOException expected){}
    }
}

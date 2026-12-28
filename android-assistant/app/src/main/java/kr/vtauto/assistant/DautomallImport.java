package kr.vtauto.assistant;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;

/** Dautomall adapter. No production API or browser session is used. */
final class DautomallImport {
    static final int MAX_IMAGES = 99; // Facebook: leave one slot for the bundled guide
    static final long MAX_PAGE = 8L * 1024 * 1024, MAX_PHOTO = 20L * 1024 * 1024, MAX_TOTAL = 250L * 1024 * 1024;
    private static final Pattern IMAGE = Pattern.compile("https://image\\.dautomall\\.com/image_product/(A[0-9]+)/[A-Za-z0-9_.-]+\\.(?:jpg|jpeg|png|webp)", Pattern.CASE_INSENSITIVE);
    private static final Pattern LISTING_PREFIX = Pattern.compile(
            "^https://(?:m\\.|www\\.)?dautomall\\.com(?::443)?/sub_buycar/buycarView\\.aspx\\?", Pattern.CASE_INSENSITIVE);
    static URL validate(String input) throws Exception {
        if(input==null||input.length()>8192)throw new IOException("Link Dautomall không hợp lệ.");
        // Do not pass the pasted tracking tail to URL or to the network. Some Android
        // keyboards/clipboard sources insert formatting characters or HTML entities.
        String pasted=input.replaceAll("[\\p{Z}\\p{Cf}\\p{Cc}]", "")
                .replaceAll("(?i)&amp;|&#38;|&#x26;", "&").replace('＆','&');
        // Also accept a tracking delimiter encoded by a share sheet, without decoding
        // arbitrary reserved characters in the vehicle ID.
        pasted=pasted.replaceAll("(?i)%26sLogReadRegDate(?:%3D|=)", "&sLogReadRegDate=");
        Matcher prefix=LISTING_PREFIX.matcher(pasted);
        if(!prefix.find())throw new IOException("Hãy sao chép link chi tiết xe từ Dautomall (https://).");
        String query=pasted.substring(prefix.end());
        int fragment=query.indexOf('#');if(fragment>=0)query=query.substring(0,fragment);
        String code=null;
        for(String param:query.split("[&?]",-1)){
            int eq=param.indexOf('=');if(eq<1)continue;
            if(!"sCarProductCode".equalsIgnoreCase(param.substring(0,eq)))continue;
            if(code!=null)throw new IOException("Link có nhiều mã xe. Hãy sao chép lại.");
            String value=param.substring(eq+1);
            if(!value.matches("(?:[A-Za-z0-9+/=_-]|%[0-9A-Fa-f]{2}){8,260}"))throw new IOException("Mã xe Dautomall không hợp lệ.");
            // A literal '+' belongs to the listing identifier, not a form-encoded space.
            code=URLDecoder.decode(value.replace("+","%2B"),"UTF-8");
            if(!code.matches("[A-Za-z0-9+/=_-]{8,200}"))throw new IOException("Mã xe Dautomall không hợp lệ.");
        }
        if(code==null)throw new IOException("Link Dautomall thiếu mã xe.");
        // Build a trusted URL from the one validated identifier. All other parameters,
        // including duplicated/expired read timestamps, are deliberately discarded.
        return new URL("https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode="+code.replace("+","%2B"));
    }

    static final class Vehicle {
        String title, grade, registration, fuel, transmission, albumId;
        int modelYear, km;
        long sourcePrice;
        final ArrayList<String> images = new ArrayList<>();
        final LinkedHashSet<String> options = new LinkedHashSet<>();
        final LinkedHashSet<String> untranslated = new LinkedHashSet<>();
        String details() {
            return title + (grade.isEmpty() ? "" : "\nPhiên bản: "+grade) +
                    "\nĐăng ký: "+registration+" · Model: "+(modelYear>0?modelYear:"Chưa rõ")+
                    "\n"+number(km)+" km · "+fuel+" · "+transmission+
                    "\nGiá nguồn (nội bộ): "+number(sourcePrice)+" ₩"+
                    "\n"+options.size()+" option đã dịch"+(untranslated.isEmpty()?"":" · "+untranslated.size()+" option cần kiểm tra: "+String.join(", ",untranslated));
        }
        String caption(long sale) {
            StringBuilder c = new StringBuilder("🚘 ").append(title.toUpperCase(Locale.ROOT));
            if (!grade.isEmpty()) c.append(" ").append(grade);
            if (modelYear>0) c.append(" — ").append(modelYear);
            c.append("\n\n💰 Giá xe: ").append(sale>0?number(sale)+" ₩":"[Nhập giá bán] ₩");
            if (!fuel.equals("Chưa rõ")) c.append("\n• Nhiên liệu: ").append(fuel);
            if (km>=0) c.append("\n• Đã chạy: ").append(String.format(Locale.US,"%.1f",km/10000.0).replace('.',',')).append(" vạn km");
            if (!transmission.equals("Chưa rõ")) c.append("\n• Hộp số: ").append(transmission);
            if (!options.isEmpty()) {
                c.append("\n\n⭐ Option:");
                for (String item:options) c.append("\n• ").append(item);
            }
            c.append("\n\n✅ Hỗ trợ trả góp 100% cho cả D2 D10\n✅ Giao xe trong ngày\n✅ Sang tên vắng mặt")
             .append("\n\nXe tìm theo yêu cầu — liên hệ xác nhận tình trạng còn xe.\n\n")
             .append("📞 VT AUTO: 010-2592-5885\n\nMọi người cần tìm xe gì hãy điền vào link này nhé!\nhttps://dxehan.click/tim-xe");
            return c.toString();
        }
    }

    static Vehicle parse(String html) throws Exception {
        Document d = Jsoup.parse(html, "https://dautomall.com/");
        Vehicle v = new Vehicle();
        String name = field(d,"#Label_sCarNames");
        if (name.isEmpty()) throw new IOException("Không tìm thấy thông tin xe. Xe có thể đã bán.");
        v.title = translateName(name.replaceAll("\\(\\d{2,4}년\\s*~\\s*(?:\\d{2,4}년|현재)\\)","").trim());
        String sub = field(d,"#Label_sCarSubNames");
        v.grade = sub.replaceFirst("^(?:가솔린\\+전기|디젤\\+전기|가솔린|디젤|LPG|전기|하이브리드)\\s*","")
                .replaceFirst("^\\d+\\s*cc\\s*","").trim();
        if (v.grade.equals("밴")) v.grade="Van";
        else v.grade=v.grade.replace("프리미엄","Premium").replace("모던","Modern").replace("인스퍼레이션","Inspiration")
                .replace("스마트","Smart").replace("플러스","Plus").replace("노블레스","Noblesse").replace("시그니처","Signature");
        String date = field(d,"#Label_sCarProductFirstRegDate_sCarProductYearMonth");
        if (date.isEmpty()) date = field(d,"#Label_BASIC_sCarProductFirstRegDate");
        Matcher reg=Pattern.compile("(\\d{4})년\\s*(\\d{1,2})월").matcher(date);
        v.registration=reg.find()?reg.group(2)+"/"+reg.group(1):"Chưa rõ";
        Matcher model=Pattern.compile("\\((\\d{2,4})년(?:식|형)\\)").matcher(date);
        if(model.find()) {v.modelYear=Integer.parseInt(model.group(1)); if(v.modelYear<100) v.modelYear += v.modelYear>=80?1900:2000;}
        v.km=(int)parseNumber(field(d,"#Label_BASIC_sCarProductMileage"),-1);
        v.fuel = fuel(field(d,"#Label_BASIC_sCarFuelName"));
        String trans=field(d,"#Label_BASIC_sCarTransmissionName");
        v.transmission=trans.equals("오토")?"Tự động":trans.equals("수동")?"Số sàn":"Chưa rõ";
        String price = field(d,".Mark_price");
        Matcher money=Pattern.compile("([\\d,]+)\\s*만원").matcher(price);
        v.sourcePrice=money.find()?parseNumber(money.group(1),-1)*10000L:-1;
        if (v.sourcePrice<=0 || v.km<0 || v.title.isEmpty()) throw new IOException("Thiếu giá nguồn hoặc thông số chính. Không tạo bài đoán.");

        // Only the main carousel; the thumbnail carousel, recent cars and dealer recommendations are excluded.
        Element gallery=d.selectFirst(".product_slider_top");
        if(gallery==null) throw new IOException("Không tìm thấy album chính của xe.");
        LinkedHashSet<String> distinct=new LinkedHashSet<>();
        for (Element slide:gallery.select(".swiper-slide:not(.swiper-slide-duplicate)")) {
            Matcher m=IMAGE.matcher(slide.outerHtml().replace("\\/","/"));
            if(!m.find()) throw new IOException("Một ảnh trong album không hợp lệ.");
            String url=m.group(); String album=m.group(1);
            if(v.albumId==null) v.albumId=album;
            if(!v.albumId.equals(album)) throw new IOException("Album chứa ảnh của nhiều xe. Đã dừng.");
            if(m.find() && !url.equals(m.group())) throw new IOException("Một slide có nhiều ảnh khác nhau.");
            distinct.add(url);
        }
        if(distinct.isEmpty() || distinct.size()>MAX_IMAGES) throw new IOException("Album trống hoặc vượt giới hạn 99 ảnh xe.");
        v.images.addAll(distinct);
        Element full = d.selectFirst("#BuyCarPopup_Option1_Label_Table");
        if(full!=null && !full.select("table.tb03").isEmpty()) {
            for(Element selected:full.select("table.tb03 td div.pointer")) addOption(v,selected.text());
        } else {
            for(Element selected:d.select("#option_Infr li.on img[alt]")) addOption(v,selected.attr("alt"));
        }
        return v;
    }

    private static String field(Document d,String selector) {Element e=d.selectFirst(selector);return e==null?"":e.text().trim();}
    private static long parseNumber(String text,long fallback) {
        try {String digits=text.replaceAll("[^0-9]","");return digits.isEmpty()?fallback:Long.parseLong(digits);}
        catch(Exception e){return fallback;}
    }
    static String number(long n) { return String.format(Locale.US,"%,d",n).replace(',','.'); }
    private static String fuel(String s) {
        if(s.contains("전기") && (s.contains("가솔린")||s.contains("디젤")))return "Hybrid";
        if(s.contains("하이브리드"))return "Hybrid";
        if(s.contains("가솔린")||s.contains("휘발유"))return "Xăng";
        if(s.contains("디젤")||s.contains("경유"))return "Dầu";
        if(s.toUpperCase(Locale.ROOT).contains("LPG"))return "Gas LPG";
        if(s.contains("전기"))return "Điện";
        if(s.contains("수소"))return "Hydro";
        return "Chưa rõ";
    }
    private static String translateName(String s) {
        String[][] pairs={{"현대","Hyundai"},{"기아","KIA"},{"제네시스","Genesis"},{"쉐보레","Chevrolet"},{"르노코리아","Renault Korea"},{"르노삼성","Renault Samsung"},{"쌍용","SsangYong"},{"KG모빌리티","KGM"},{"벤츠","Mercedes-Benz"},{"아우디","Audi"},{"폭스바겐","Volkswagen"},{"아반떼","Avante"},{"캐스퍼","Casper"},{"그랜저","Grandeur"},{"쏘나타","Sonata"},{"싼타페","Santa Fe"},{"투싼","Tucson"},{"팰리세이드","Palisade"},{"베뉴","Venue"},{"코나","Kona"},{"스타리아","Staria"},{"포터","Porter"},{"카니발","Carnival"},{"쏘렌토","Sorento"},{"스포티지","Sportage"},{"모닝","Morning"},{"레이","Ray"},{"셀토스","Seltos"},{"니로","Niro"},{"티볼리","Tivoli"},{"렉스턴","Rexton"},{"토레스","Torres"},{"트랙스","Trax"},{"스파크","Spark"},{"크루즈","Cruze"},{"말리부","Malibu"},{"하이브리드","Hybrid"},{"더 뉴","The New"},{"올 뉴","All New"}};
        for(String[] p:pairs)s=s.replace(p[0],p[1]);
        return s.replaceAll("\\s+"," ").trim();
    }
    private static void addOption(Vehicle v,String name) {
        String s=name.trim().replaceAll("\\s+"," ");
        String translated=OPTIONS.get(s);
        if(translated!=null)v.options.add(translated);
        else if(!s.isEmpty())v.untranslated.add(s);
    }
    private static final Map<String,String> OPTIONS = new HashMap<>();
    static {
        OPTIONS.put("전동접이 사이드 미러","Gương gập điện");
        OPTIONS.put("알루미늄 휠","Mâm hợp kim");
        OPTIONS.put("열선 스티어링 휠","Sưởi vô lăng");
        OPTIONS.put("ECM 룸미러","Gương chống chói ECM");
        OPTIONS.put("하이패스","Hi-Pass");
        OPTIONS.put("하이패스룸미러","Gương Hi-Pass");
        OPTIONS.put("파워 도어록","Khóa cửa điện");
        OPTIONS.put("파워 스티어링 휠","Trợ lực lái");
        OPTIONS.put("파워 윈도우","Kính điện");
        OPTIONS.put("에어백(운전석, 동승석)","Túi khí trước");
        OPTIONS.put("에어백(사이드)","Túi khí bên");
        OPTIONS.put("에어백(커튼)","Túi khí rèm");
        OPTIONS.put("에어백(운전석)","Túi khí lái");
        OPTIONS.put("브레이크 잠김 방지(ABS)","Phanh ABS");
        OPTIONS.put("미끄럼 방지(TCS)","Kiểm soát lực kéo TCS");
        OPTIONS.put("차체자세 제어장치(ESC)","Cân bằng điện tử ESC");
        OPTIONS.put("타이어 공기압센서(TPMS)","Cảm biến áp suất lốp");
        OPTIONS.put("차선이탈 경보 시스템(LDWS)","Cảnh báo lệch làn");
        OPTIONS.put("주차감지센서","Cảm biến đỗ xe");
        OPTIONS.put("후방감지센서","Cảm biến lùi");
        OPTIONS.put("후측방 경보 시스템","Cảnh báo điểm mù");
        OPTIONS.put("후방 카메라","Camera lùi");
        OPTIONS.put("후방카메라","Camera lùi");
        OPTIONS.put("자동 에어컨","Điều hòa tự động");
        OPTIONS.put("스마트키","Smart Key");
        OPTIONS.put("무선도어 잠금장치","Khóa cửa từ xa");
        OPTIONS.put("오토 라이트","Đèn tự động");
        OPTIONS.put("내비게이션","Bản đồ Navi");
        OPTIONS.put("네비게이션","Bản đồ Navi");
        OPTIONS.put("블루투스","Bluetooth");
        OPTIONS.put("USB 단자","Cổng USB");
        OPTIONS.put("가죽시트","Ghế da");
        OPTIONS.put("전동시트(운전석, 동승석)","Ghế trước chỉnh điện");
        OPTIONS.put("열선시트","Sưởi ghế");
        OPTIONS.put("메모리 시트(운전석, 동승석)","Nhớ vị trí ghế trước");
        OPTIONS.put("통풍시트","Làm mát ghế");
        OPTIONS.put("통풍시트(뒷좌석)","Làm mát ghế sau");
        OPTIONS.put("선루프","Cửa sổ trời");
        OPTIONS.put("썬루프","Cửa sổ trời");
        OPTIONS.put("헤드램프(HID)","Đèn HID");
        OPTIONS.put("파워 전동 트렁크","Cốp điện");
        OPTIONS.put("고스트 도어 클로징","Cửa hít");
        OPTIONS.put("루프랙","Giá nóc");
        OPTIONS.put("전동 조절 스티어링 휠","Vô lăng chỉnh điện");
        OPTIONS.put("패들 시프트","Lẫy chuyển số");
        OPTIONS.put("스티어링 휠 리모컨","Nút điều khiển vô lăng");
        OPTIONS.put("전자제어 서스펜션(ECS)","Treo điều khiển điện tử");
        OPTIONS.put("360도 어라운드 뷰","Camera 360");
        OPTIONS.put("크루즈 컨트롤(일반, 어댑티브)","Cruise Control");
        OPTIONS.put("헤드업 디스플레이(HUD)","HUD");
        OPTIONS.put("전자식 주차브레이크(EPB)","Phanh tay điện tử");
        OPTIONS.put("레인센서","Cảm biến mưa");
        OPTIONS.put("커튼/블라인드(뒷좌석, 후방)","Rèm ghế sau");
        OPTIONS.put("앞좌석 AV 모니터","Màn hình trước");
        OPTIONS.put("뒷좌석 AV 모니터","Màn hình sau");
        OPTIONS.put("CD 플레이어","Đầu CD");
        OPTIONS.put("AUX 단자","Cổng AUX");
        OPTIONS.put("전동시트(뒷좌석)","Ghế sau chỉnh điện");
        OPTIONS.put("마사지 시트","Ghế massage");
    }
    static boolean validImage(String address) {return IMAGE.matcher(address).matches();}
    static byte[] read(URL url,long limit, boolean photo) throws Exception {
        if(photo&&!validImage(url.toString()))throw new IOException("URL ảnh không hợp lệ.");
        if(!photo)url=validate(url.toString());
        IOException last=null;
        for(int attempt=0;attempt<2;attempt++){
            if(Thread.currentThread().isInterrupted())throw new InterruptedException();
            HttpURLConnection h=(HttpURLConnection)url.openConnection();
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(12000);h.setReadTimeout(20000);
            h.setRequestProperty("User-Agent","VT AUTO Assistant/0.2");
            h.setRequestProperty("Accept",photo?"image/*":"text/html");
            try {
                int code=h.getResponseCode();
                if(code!=200){if(code<500)throw new IOException("Nguồn trả HTTP "+code);throw new IOException("Máy chủ nguồn tạm thời lỗi ("+code+").");}
                if(h.getContentLengthLong()>limit)throw new IOException("Tệp vượt giới hạn dung lượng.");
                try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buffer=new byte[16384];int n;
                    while((n=in.read(buffer))!=-1){
                        if(Thread.currentThread().isInterrupted())throw new InterruptedException();
                        if((long)out.size()+n>limit)throw new IOException("Tệp vượt giới hạn dung lượng.");
                        out.write(buffer,0,n);
                    }
                    return out.toByteArray();
                }
            }catch(IOException e){last=e;}
            finally{h.disconnect();}
        }
        throw last==null?new IOException("Không tải được dữ liệu."):last;
    }
    static Vehicle fetch(String link) throws Exception {return parse(new String(read(validate(link),MAX_PAGE,false),StandardCharsets.UTF_8));}
}

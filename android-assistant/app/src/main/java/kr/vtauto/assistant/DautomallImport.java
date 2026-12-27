package kr.vtauto.assistant;
import java.net.URL;
import java.util.*;
import java.util.regex.*;
final class DautomallImport {
 static URL validate(String input) throws Exception {
  URL u=new URL(input.trim());
  if(!"https".equals(u.getProtocol()) || !"dautomall.com".equalsIgnoreCase(u.getHost()) || u.getUserInfo()!=null || (u.getPort()!=-1 && u.getPort()!=443) || !"/sub_buycar/buycarView.aspx".equalsIgnoreCase(u.getPath()) || u.getQuery()==null || !u.getQuery().matches("sCarProductCode=[A-Za-z0-9+/=%_-]+")) throw new Exception("Link Dautomall không hợp lệ.");
  return u;
 }
 static ArrayList<String> album(String html) throws Exception {
  Matcher m=Pattern.compile("https://image\\.dautomall\\.com/image_product/(A[0-9]+)/[A-Za-z0-9_.-]+\\.(?:jpg|jpeg|png|webp)",Pattern.CASE_INSENSITIVE).matcher(html.replace("\\/", "/"));
  Map<String,LinkedHashSet<String>> groups=new LinkedHashMap<>();
  while(m.find()) groups.computeIfAbsent(m.group(1),k->new LinkedHashSet<>()).add(m.group());
  LinkedHashSet<String> best=null;
  for(LinkedHashSet<String> g:groups.values()) if(g.size()>1){if(best!=null)throw new Exception("Không xác định được album duy nhất.");best=g;}
  if(best==null || best.size()>100)throw new Exception("Không xác định được album xe.");
  return new ArrayList<>(best);
 }
}

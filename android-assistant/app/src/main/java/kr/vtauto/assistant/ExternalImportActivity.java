package kr.vtauto.assistant;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.text.InputType;
import android.view.View;
import android.widget.*;
import androidx.core.content.FileProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.*;
import java.net.URL;
import java.util.*;
import java.util.concurrent.*;

public final class ExternalImportActivity extends Activity {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile boolean destroyed;
    private boolean working, filling, reviewingNeeded, normalizingLink;
    private EditText link, sale, caption;
    private TextView status, detail, counts;
    private Button start, copy, share;
    private CheckBox review;
    private LinearLayout result, previews;
    private ProgressBar progress;
    private DautomallImport.Vehicle vehicle;
    private final ArrayList<Photo> photos=new ArrayList<>();
    private File guide;
    private PostPhotoSelection selection;
    private static final int NAVY=Color.rgb(19,35,59);
    private static final class Photo {
        File original, current;
        final File edited;
        final BrandPhotoProcessor.Kind kind;
        final String reason;
        Photo(File original,BrandPhotoProcessor.Result r){this.original=original;this.current=r.file;this.edited=r.file;this.kind=r.kind;this.reason=r.reason;}
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        buildUi();
        File root=new File(getCacheDir(),"posts");
        cleanup(root);
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int size){
        TextView v=new TextView(this);v.setText(value);v.setTextSize(size);v.setTextColor(NAVY);v.setPadding(0,dp(8),0,dp(8));return v;
    }
    private Button button(String value,Runnable action){
        Button b=new Button(this);b.setAllCaps(false);b.setText(value);b.setOnClickListener(v->action.run());return b;
    }
    private LinearLayout column(){LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);return box;}
    private void buildUi(){
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);
        LinearLayout layout=column();int padding=dp(18);layout.setBackgroundColor(Color.rgb(242,246,249));
        ViewCompat.setOnApplyWindowInsetsListener(layout,(v,insets)->{
            androidx.core.graphics.Insets bars=insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(padding+bars.left,padding+bars.top,padding+bars.right,padding+bars.bottom);return insets;
        });layout.setPadding(padding,padding,padding,padding);
        TextView title=text("Đăng xe từ link",25);title.setTypeface(null,android.graphics.Typeface.BOLD);layout.addView(title);
        String version="";try{version=" · v"+getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception ignored){}
        layout.addView(text("Dautomall"+version+" · Xử lý trên điện thoại, không tải lên server.",13));
        link=new EditText(this);link.setHint("https://dautomall.com/sub_buycar/…");link.setSingleLine();link.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);layout.addView(link);
        layout.addView(button("Dán link",()->{
            ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
            if(cm.hasPrimaryClip()&&cm.getPrimaryClip()!=null){CharSequence pasted=cm.getPrimaryClip().getItemAt(0).coerceToText(this);if(pasted!=null){link.setText(pasted.toString());link.setSelection(link.length());}}
        }));
        start=button("Lấy ảnh và thông tin xe",this::load);layout.addView(start);
        status=text("Dán nguyên link xe. Ứng dụng tự bỏ ngày tháng và tham số phụ.",15);layout.addView(status);
        // Works for both the app's clipboard button and Android's long-press Paste.
        link.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int st,int count,int after){}
            public void onTextChanged(CharSequence s,int st,int before,int count){}
            public void afterTextChanged(Editable e){
                if(normalizingLink||working)return;
                String raw=e.toString();
                // During ordinary typing, wait until there is a tracking suffix to remove.
                if(!raw.contains("&")&&!raw.contains("＆")&&!raw.contains("#")&&!raw.toLowerCase(Locale.ROOT).contains("%26slogreadregdate"))return;
                try{
                    String cleaned=DautomallImport.validate(raw).toString();
                    if(!cleaned.equals(raw)){
                        normalizingLink=true;
                        try{e.replace(0,e.length(),cleaned);link.setSelection(e.length());}
                        finally{normalizingLink=false;}
                        status.setText("Đã tự bỏ ngày tháng và tham số phụ. Bấm lấy thông tin xe.");
                    }
                }catch(Exception ignored){/* Keep the input intact until a complete valid code is present. */}
            }
        });
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setVisibility(View.GONE);layout.addView(progress);
        result=column();result.setVisibility(View.GONE);layout.addView(result);
        detail=text("",15);detail.setTextIsSelectable(true);result.addView(detail);
        counts=text("",14);result.addView(counts);
        result.addView(text("Giá bán (won)",15));sale=new EditText(this);sale.setInputType(InputType.TYPE_CLASS_NUMBER);sale.setHint("Nhập giá bán — không tự lấy giá nguồn");sale.setSingleLine(true);result.addView(sale);
        result.addView(text("Album ảnh · xem, bỏ hoặc khôi phục ảnh trước khi đăng",15));
        previews=column();result.addView(previews);
        review=new CheckBox(this);review.setText("Tôi đã kiểm tra các ảnh được đánh dấu cần xem lại");review.setVisibility(View.GONE);result.addView(review);
        result.addView(text("Nội dung bài đăng",15));
        caption=new EditText(this);caption.setGravity(android.view.Gravity.TOP);caption.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);caption.setMinLines(7);result.addView(caption);
        copy=button("Sao chép bài đăng",()->{if(validateReady(false))copyText();});result.addView(copy);
        share=button("Chia sẻ toàn bộ ảnh",this::shareAll);result.addView(share);
        layout.addView(button("Quay lại Assistant",this::finish));scroll.addView(layout);setContentView(scroll);
        sale.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int st,int count,int after){}
            public void onTextChanged(CharSequence s,int st,int before,int count){}
            public void afterTextChanged(Editable e){if(!filling&&vehicle!=null){String updated=caption.getText().toString();String priceLine="💰 Giá xe: "+(salePrice()>0?DautomallImport.number(salePrice())+" ₩":"[Nhập giá bán] ₩");
                if(updated.contains("💰 Giá xe:"))caption.setText(updated.replaceFirst("(?m)^💰 Giá xe:.*$",java.util.regex.Matcher.quoteReplacement(priceLine)));
                else caption.setText(vehicle.caption(salePrice()));
            }}
        });
    }
    private void ui(Runnable r){runOnUiThread(()->{if(!destroyed&&!isFinishing())r.run();});}
    private long salePrice(){try{long n=Long.parseLong(sale.getText().toString());return n>0&&n<=10_000_000_000L?n:0;}catch(Exception e){return 0;}}
    private void load(){
        if(working)return;
        final String url;
        try{url=DautomallImport.validate(link.getText().toString()).toString();link.setText(url);}catch(Exception e){status.setText(safe(e.getMessage()));return;}
        working=true;start.setEnabled(false);link.setEnabled(false);result.setVisibility(View.GONE);photos.clear();vehicle=null;guide=null;selection=null;
        progress.setVisibility(View.VISIBLE);progress.setIndeterminate(true);status.setText("Đang đọc thông tin xe và album…");
        worker.execute(()->{
            File job=null;
            try{
                DautomallImport.Vehicle loaded=DautomallImport.fetch(url);
                job=new File(new File(getCacheDir(),"posts"),"external-"+UUID.randomUUID());
                File originals=new File(job,"original"),processed=new File(job,"processed");
                if(!originals.mkdirs()||!processed.mkdirs())throw new IOException("Không tạo được thư mục lưu ảnh.");
                ArrayList<File> downloaded=new ArrayList<>();long bytes=0;
                final int total=loaded.images.size();
                ui(()->{progress.setIndeterminate(false);progress.setMax(total);progress.setProgress(0);status.setText("Đang tải 0/"+total+" ảnh…");});
                for(int i=0;i<total;i++){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedException();
                    byte[] data=DautomallImport.read(new URL(loaded.images.get(i)),DautomallImport.MAX_PHOTO,true);
                    File f=saveOriginal(originals,i,data);bytes+=f.length();
                    if(bytes>DautomallImport.MAX_TOTAL)throw new IOException("Album vượt 250 MB.");
                    downloaded.add(f);final int count=i+1;
                    ui(()->{progress.setProgress(count);status.setText("Đang tải "+count+"/"+total+" ảnh…");});
                }
                ArrayList<Photo> output=new ArrayList<>();
                ui(()->{progress.setProgress(0);status.setText("Đã tải đủ "+total+" ảnh. Đang kiểm tra chữ…");});
                int changed=0,unchanged=0,needsReview=0;
                try(BrandPhotoProcessor processor=new BrandPhotoProcessor()){
                    for(int i=0;i<total;i++){
                        if(Thread.currentThread().isInterrupted())throw new InterruptedException();
                        File original=downloaded.get(i), out=new File(processed,String.format(Locale.ROOT,"%03d.png",i+1));
                        BrandPhotoProcessor.Result r=processor.process(original,out,i);
                        if(!r.file.equals(original)){
                            if(bytes+r.file.length()>DautomallImport.MAX_TOTAL){r.file.delete();r=new BrandPhotoProcessor.Result(original,BrandPhotoProcessor.Kind.REVIEW,"Giới hạn cache; giữ ảnh gốc");}
                            else bytes+=r.file.length();
                        }
                        if(!r.file.equals(original))changed++;else unchanged++;
                        if(r.kind==BrandPhotoProcessor.Kind.REVIEW)needsReview++;
                        output.add(new Photo(original,r));
                        final int done=i+1,c=changed,u=unchanged,n=needsReview;
                        ui(()->{progress.setProgress(done);status.setText("Đang xử lý "+done+"/"+total+" · chỉnh "+c+" · giữ "+u+" · cần xem "+n);});
                    }
                }
                final File last=new File(job,"request-guide.jpg");
                try(InputStream in=getAssets().open("request-guide.webp")){
                    Bitmap b=BitmapFactory.decodeStream(in);if(b==null)throw new IOException("Không đọc được ảnh hướng dẫn.");
                    try(FileOutputStream stream=new FileOutputStream(last)){if(!b.compress(Bitmap.CompressFormat.JPEG,95,stream))throw new IOException("Không lưu được ảnh hướng dẫn.");}
                    finally{b.recycle();}
                }
                if(last.length()==0||bytes+last.length()>DautomallImport.MAX_TOTAL)throw new IOException("Album vượt giới hạn cache khi thêm ảnh hướng dẫn.");
                ui(()->{vehicle=loaded;photos.addAll(output);guide=last;working=false;start.setEnabled(true);link.setEnabled(true);progress.setVisibility(View.GONE);showResult();});
            }catch(Exception e){
                if(job!=null)delete(job);
                ui(()->{working=false;start.setEnabled(true);link.setEnabled(true);progress.setVisibility(View.GONE);status.setText("Không nhập được xe. "+safe(e.getMessage()));});
            }
        });
    }
    private String safe(String s){return s==null||s.contains("http")||s.length()>160?"Vui lòng thử lại.":s;}
    private static File saveOriginal(File dir,int index,byte[] d)throws Exception{
        String ext;
        if(d.length>=3&&(d[0]&255)==255&&(d[1]&255)==216&&(d[2]&255)==255)ext="jpg";
        else if(d.length>=8&&(d[0]&255)==137&&d[1]==80&&d[2]==78&&d[3]==71&&d[4]==13&&d[5]==10&&d[6]==26&&d[7]==10)ext="png";
        else if(d.length>=12&&new String(d,0,4,java.nio.charset.StandardCharsets.US_ASCII).equals("RIFF")&&new String(d,8,4,java.nio.charset.StandardCharsets.US_ASCII).equals("WEBP"))ext="webp";
        else throw new IOException("Nguồn trả tệp không phải ảnh.");
        BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(d,0,d.length,o);
        if(o.outWidth<1||o.outHeight<1||(long)o.outWidth*o.outHeight>25_000_000L)throw new IOException("Kích thước ảnh không hợp lệ.");
        File f=new File(dir,String.format(Locale.ROOT,"%03d.%s",index+1,ext));try(FileOutputStream out=new FileOutputStream(f)){out.write(d);}return f;
    }
    private void showResult(){
        filling=true;sale.setText("");caption.setText(vehicle.caption(0));filling=false;
        detail.setText(vehicle.details());review.setChecked(false);selection=new PostPhotoSelection(photos.size());renderAlbum();
        result.setVisibility(View.VISIBLE);
        status.setText("Đã tải đủ "+photos.size()+" ảnh xe + 1 ảnh hướng dẫn. Nhập giá bán, kiểm tra ảnh và chia sẻ.");
    }
    private void renderAlbum(){
        previews.removeAllViews();int edited=0,reviewCount=0;
        int selected=selection.count();
        for(int i=0;i<photos.size();i++){if(!selection.includes(i))continue;Photo p=photos.get(i);if(!p.current.equals(p.original))edited++;if(needsReview(p))reviewCount++;}
        reviewingNeeded=reviewCount>0;review.setVisibility(reviewingNeeded?View.VISIBLE:View.GONE);
        counts.setText("Đã tải: "+photos.size()+"   ·   Chọn đăng: "+selected+"   ·   Bỏ: "+(photos.size()-selected)+"\nĐã chỉnh: "+edited+"   ·   Giữ nguyên: "+(selected-edited)+"   ·   Cần xem: "+reviewCount+"\nẢnh hướng dẫn: 1 (cuối album)");
        share.setText("Chia sẻ "+(selected+1)+" ảnh");share.setEnabled(selected>0);
        for(int i=0;i<photos.size();i+=2){
            LinearLayout row=new LinearLayout(this);
            for(int j=i;j<Math.min(i+2,photos.size());j++){
                final int n=j;Photo p=photos.get(j);LinearLayout card=column();card.setPadding(dp(3),dp(4),dp(3),dp(4));
                ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.CENTER_CROP);image.setImageBitmap(thumb(p.current,320));image.setContentDescription("Ảnh xe "+(j+1));card.addView(image,new LinearLayout.LayoutParams(-1,dp(105)));
                String flag=needsReview(p)?"Cần xem":p.current.equals(p.original)?"Giữ nguyên":"Đã chỉnh";
                TextView label=text((j+1)+". "+flag,12);if(needsReview(p))label.setTextColor(Color.rgb(166,95,0));card.addView(label);
                boolean included=selection.includes(n);
                image.setAlpha(included?1f:.38f);if(!included){label.setText((j+1)+". Đã bỏ khỏi bài");label.setTextColor(Color.GRAY);}
                Button exclude=button(included?"Bỏ ảnh":"Khôi phục",()->togglePhoto(n));exclude.setTextSize(12);card.addView(exclude);
                card.setOnClickListener(v->preview(n));row.addView(card,new LinearLayout.LayoutParams(0,-2,1));
            }
            if(i+1==photos.size())row.addView(new View(this),new LinearLayout.LayoutParams(0,1,1));
            previews.addView(row);
        }
        TextView last=text("Ảnh hướng dẫn tìm xe — luôn đứng cuối",13);previews.addView(last);
        ImageView image=new ImageView(this);image.setImageBitmap(thumb(guide,500));image.setAdjustViewBounds(true);previews.addView(image,new LinearLayout.LayoutParams(-1,dp(180)));
    }
    private static Bitmap thumb(File f,int size){
        if(f==null)return null;BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;BitmapFactory.decodeFile(f.getAbsolutePath(),opt);
        int sample=1;while(Math.max(opt.outWidth,opt.outHeight)/sample>size)sample*=2;opt.inJustDecodeBounds=false;opt.inSampleSize=sample;return BitmapFactory.decodeFile(f.getAbsolutePath(),opt);
    }
    private boolean needsReview(Photo p){return p.kind==BrandPhotoProcessor.Kind.REVIEW||(!p.edited.equals(p.original)&&p.current.equals(p.original));}
    private void togglePhoto(int n){selection.toggle(n);review.setChecked(false);renderAlbum();}
    private void preview(int n){
        Photo p=photos.get(n);LinearLayout body=column();ScrollView scroll=new ScrollView(this);
        body.addView(text(p.reason,13));
        for(File f:new File[]{p.original,p.current}){
            body.addView(text(f.equals(p.original)?"Ảnh gốc":"Ảnh hiện tại",13));
            ImageView view=new ImageView(this);view.setImageBitmap(thumb(f,1000));view.setAdjustViewBounds(true);body.addView(view,new LinearLayout.LayoutParams(-1,dp(240)));
        }
        scroll.addView(body);
        AlertDialog.Builder dialog=new AlertDialog.Builder(this).setTitle("Ảnh "+(n+1)).setView(scroll).setNegativeButton("Đóng",null).setNeutralButton(selection.includes(n)?"Bỏ ảnh":"Khôi phục",(d,w)->togglePhoto(n));
        if(!p.edited.equals(p.original))dialog.setPositiveButton(p.current.equals(p.original)?"Dùng ảnh đã chỉnh":"Dùng ảnh gốc",(d,w)->{p.current=p.current.equals(p.original)?p.edited:p.original;review.setChecked(false);renderAlbum();});
        dialog.show();
    }
    private boolean validateReady(boolean checkReview){
        if(working||vehicle==null||photos.size()!=vehicle.images.size()||guide==null||selection==null){status.setText("Chưa chuẩn bị đủ album.");return false;}
        if(checkReview&&selection.count()==0){status.setText("Chọn ít nhất 1 ảnh xe để đăng.");return false;}
        if(salePrice()==0){sale.setError("Nhập giá bán");sale.requestFocus();status.setText("Cần nhập giá bán trước.");return false;}
        String c=caption.getText().toString();
        if(c.trim().isEmpty()||!c.contains("💰 Giá xe: "+DautomallImport.number(salePrice())+" ₩")||c.contains("[Nhập giá bán]")||c.toLowerCase(Locale.ROOT).contains("dautomall.com")||c.contains("Giá nguồn")){
            status.setText("Kiểm tra caption: không được có giá nguồn, link Dautomall hoặc giá trống.");return false;
        }
        if(checkReview&&reviewingNeeded&&!review.isChecked()){status.setText("Hãy kiểm tra các ảnh cần xem và tích xác nhận trước khi chia sẻ.");review.requestFocus();return false;}
        return true;
    }
    private void copyText(){
        ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
        cm.setPrimaryClip(ClipData.newPlainText("VT AUTO",caption.getText().toString()));
        status.setText("Đã sao chép caption. Nếu Facebook bỏ qua chữ, hãy dán vào bài đăng.");
    }
    private void shareAll(){
        if(!validateReady(true))return;
        try{
            ArrayList<Uri> uris=new ArrayList<>();
            ArrayList<File> current=new ArrayList<>();for(Photo p:photos)current.add(p.current);
            for(File file:selection.withGuide(current,guide))uris.add(FileProvider.getUriForFile(this,getPackageName()+".share",file));
            copyText();
            Intent send=shareIntent(uris);
            startActivity(Intent.createChooser(send,"Chọn Facebook"));
            status.setText("Đã gửi "+uris.size()+" ảnh (ảnh tìm xe cuối). Facebook có thể nhận ít hơn; hãy kiểm tra số ảnh trước khi đăng. Caption đã sao chép.");
        }catch(Exception e){status.setText("Không mở được chia sẻ. "+safe(e.getMessage()));}
    }
    Intent shareIntent(ArrayList<Uri> uris){
        Intent send=new Intent(Intent.ACTION_SEND_MULTIPLE);send.setType("image/*");send.putParcelableArrayListExtra(Intent.EXTRA_STREAM,uris);
        ClipData grants=ClipData.newUri(getContentResolver(),"VT AUTO photos",uris.get(0));
        for(int i=1;i<uris.size();i++)grants.addItem(new ClipData.Item(uris.get(i)));
        send.setClipData(grants);send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);return send;
    }
    private static void cleanup(File root){File[] children=root.listFiles();if(children!=null)for(File f:children)if(f.getName().startsWith("external-")&&f.lastModified()<System.currentTimeMillis()-24*60*60*1000L)delete(f);}
    private static void delete(File f){File[] dirs=f.listFiles();if(dirs!=null)for(File c:dirs)delete(c);f.delete();}
    @Override protected void onDestroy(){destroyed=true;worker.shutdownNow();super.onDestroy();}
}

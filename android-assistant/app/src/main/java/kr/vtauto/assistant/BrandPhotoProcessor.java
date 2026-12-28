package kr.vtauto.assistant;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions;
import java.io.*;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** Multi-scale on-device OCR; no remote service and no destructive changes to originals. */
final class BrandPhotoProcessor implements AutoCloseable {
    enum Kind { EDITED, UNCHANGED, REVIEW }
    static final class Result {
        final File file;final Kind kind;final String reason;
        Result(File file,Kind kind,String reason){this.file=file;this.kind=kind;this.reason=reason;}
    }
    private final TextRecognizer latin=TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
    private final TextRecognizer korean=TextRecognition.getClient(new KoreanTextRecognizerOptions.Builder().build());
    static String normalized(String s){return s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9가-힣]","");}
    static boolean exactBrand(String s){
        String n=normalized(s).replace("0","O");
        return n.equals("DAUTOMALL")||n.equals("AUTOMALL")||n.equals("DAUTOMAL")
            ||n.equals("디오토몰")||n.equals("대전오토몰")||n.equals("대전오토몰주식회사")
            ||n.equals("DAUTOMALL대전오토몰주식회사")||n.equals("DAUTOMALL디오토몰")||n.equals("DAUTOMALLCOM");
    }
    static boolean fragmentBrand(String s){
        String n=normalized(s).replace("0","O");
        return Arrays.asList("D","DA","DAU","DAUT","DAUTO","AUTO","AUTOM","AUTOMA","AUTOMAL","MALL","MAL","ALL","디오","디오토","오토몰","토몰","몰").contains(n);
    }
    static boolean suspectBrand(String s){
        String n=normalized(s).replace("0","O");
        return n.contains("AUTOMAL")||n.contains("DAUTO")||n.contains("오토몰")||n.contains("디오토")||n.equals("DA")||n.equals("DAU")||n.equals("MALL")||n.equals("디오")||n.equals("토몰");
    }
    static final class Word {
        final String text;final Rect box;
        Word(String s,Rect r){text=s;box=r;}
    }
    static final class Scan {
        final ArrayList<Rect> masks=new ArrayList<>(),suspects=new ArrayList<>(),fragments=new ArrayList<>();
    }
    private static Rect map(Rect r,int x,int y,float sx,float sy){
        return new Rect(x+(int)Math.floor(r.left*sx),y+(int)Math.floor(r.top*sy),x+(int)Math.ceil(r.right*sx),y+(int)Math.ceil(r.bottom*sy));
    }
    private static void addMask(Scan scan,Rect r,int w,int h){
        int margin=Math.max(4,Math.round(r.height()*.14f));
        Rect padded=new Rect(Math.max(3,r.left-margin),Math.max(3,r.top-margin),Math.min(w-3,r.right+margin),Math.min(h-3,r.bottom+margin));
        if(padded.width()<8||padded.height()<4)return;
        // Deduplicate detections from both languages and overlapping crops.
        for(int i=scan.masks.size()-1;i>=0;i--){
            Rect prev=scan.masks.get(i),overlap=new Rect(prev);
            if(overlap.intersect(padded) && (long)overlap.width()*overlap.height()>=Math.min((long)prev.width()*prev.height(),(long)padded.width()*padded.height())*.55){
                padded.union(scan.masks.remove(i));
            }
        }
        scan.masks.add(padded);
    }
    private static boolean near(Rect a,Rect b){
        int height=Math.max(a.height(),b.height());
        int xgap=Math.max(0,Math.max(a.left,b.left)-Math.min(a.right,b.right));
        int ygap=Math.max(0,Math.max(a.top,b.top)-Math.min(a.bottom,b.bottom));
        return xgap<=height*1.7 && ygap<=height*.8;
    }
    private void detect(Bitmap photo,int left,int top,int right,int bottom,int max,Scan scan)throws Exception{
        Bitmap crop=null,scaled=null;
        try{
            crop=Bitmap.createBitmap(photo,left,top,right-left,bottom-top);
            int longest=Math.max(crop.getWidth(),crop.getHeight());
            float factor=Math.min(2f,(float)max/longest);
            scaled=Math.abs(factor-1)<.02?crop:Bitmap.createScaledBitmap(crop,Math.max(1,Math.round(crop.getWidth()*factor)),Math.max(1,Math.round(crop.getHeight()*factor)),true);
            float sx=(float)(right-left)/scaled.getWidth(),sy=(float)(bottom-top)/scaled.getHeight();
            InputImage in=InputImage.fromBitmap(scaled,0);
            // Run sequentially to cap native memory; recognize English and Korean text.
            for(TextRecognizer recognizer:new TextRecognizer[]{latin,korean}){
                Text tx=Tasks.await(recognizer.process(in),25,TimeUnit.SECONDS);
                ArrayList<Word> lines=new ArrayList<>();
                for(Text.TextBlock block:tx.getTextBlocks())for(Text.Line line:block.getLines()){
                    Rect lb=line.getBoundingBox();if(lb==null)continue;
                    Rect r=map(lb,left,top,sx,sy);
                    String s=normalized(line.getText());
                    lines.add(new Word(s,r));
                    if(exactBrand(s)){addMask(scan,r,photo.getWidth(),photo.getHeight());continue;}
                    if(suspectBrand(s))scan.suspects.add(r);
                    if(fragmentBrand(s))scan.fragments.add(r);
                    // Match just the brand substring if an OCR line also includes unrelated text.
                    List<Text.Element> es=line.getElements();
                    for(int i=0;i<es.size();i++){
                        StringBuilder joined=new StringBuilder();Rect box=null;
                        for(int j=i;j<Math.min(es.size(),i+8);j++){
                            Rect eb=es.get(j).getBoundingBox();if(eb==null)break;
                            if(box==null)box=new Rect(eb);else box.union(eb);
                            joined.append(normalized(es.get(j).getText()));
                            if(fragmentBrand(joined.toString()))scan.fragments.add(map(box,left,top,sx,sy));
                            if(exactBrand(joined.toString()))addMask(scan,map(box,left,top,sx,sy),photo.getWidth(),photo.getHeight());
                        }
                    }
                }
                // A logo may be read as two distinct text lines or blocks, e.g. D-AUTO / MALL.
                for(int i=0;i<lines.size();i++)for(int j=0;j<lines.size();j++)if(i!=j){
                    Word a=lines.get(i),b=lines.get(j);
                    if(near(a.box,b.box)&&exactBrand(a.text+b.text)){
                        Rect both=new Rect(a.box);both.union(b.box);
                        addMask(scan,both,photo.getWidth(),photo.getHeight());
                    }
                }
            }
        } finally {
            if(scaled!=null&&scaled!=crop&&scaled!=photo)scaled.recycle();
            if(crop!=null&&crop!=photo)crop.recycle();
        }
    }
    private static boolean covered(Rect r,List<Rect> masks){
        for(Rect m:masks){Rect o=new Rect(r);if(o.intersect(m)&&(long)o.width()*o.height()>=.75*r.width()*r.height())return true;}
        return false;
    }
    private static WallInpaint.Pixels pixels(final Bitmap b){return new WallInpaint.Pixels(){public int get(int x,int y){return b.getPixel(x,y);}public void set(int x,int y,int c){if(b.isMutable())b.setPixel(x,y,c);else throw new UnsupportedOperationException();}};}
    Result process(File original,File output,int index) throws InterruptedException {
        Bitmap image=null, edited=null;
        try {
            BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;BitmapFactory.decodeFile(original.getAbsolutePath(),bounds);
            if(bounds.outWidth<1||bounds.outHeight<1||(long)bounds.outWidth*bounds.outHeight>12_000_000L)return new Result(original,Kind.REVIEW,"Ảnh quá lớn để OCR an toàn");
            image=BitmapFactory.decodeFile(original.getAbsolutePath());
            if(image==null)return new Result(original,Kind.REVIEW,"Không đọc được ảnh");
            int w=image.getWidth(),h=image.getHeight();Scan scan=new Scan();
            detect(image,0,0,w,h,1800,scan);
            int upper=Math.min(h,Math.max(1,(int)(h*.48)));
            // Enlarge overlapping wall crops on exterior photos and whenever a brand is suspected.
            if(index<6||!scan.suspects.isEmpty()||!scan.masks.isEmpty()){
                detect(image,0,0,Math.max(1,(int)(w*.65)),upper,1700,scan);
                detect(image,Math.min(w-1,(int)(w*.35)),0,w,upper,1700,scan);
            }
            WallInpaint.Pixels source=pixels(image);
            ArrayList<Rect> safe=new ArrayList<>();
            for(Rect r:scan.masks)if(WallInpaint.safe(source,w,h,r.left,r.top,r.right,r.bottom))safe.add(r);
            // The wall-specific pass uses all repeated lettering, including fragments missed by OCR.
            // Run it before the rectangular OCR edits so intact letters can establish their row.
            boolean exterior=WallLetterCleanup.looksLikeWall(source,w,h);
            if(exterior){
                Scan fragments=new Scan();for(Rect r:scan.fragments)addMask(fragments,r,w,h);
                for(Rect r:fragments.masks)if(!covered(r,safe)&&WallInpaint.safe(source,w,h,r.left,r.top,r.right,r.bottom))safe.add(r);
            }
            if(safe.isEmpty()&&!exterior)return new Result(original,scan.masks.isEmpty()&&scan.suspects.isEmpty()?Kind.UNCHANGED:Kind.REVIEW,"Không xác định được vùng chữ thương hiệu an toàn");
            edited=image.copy(Bitmap.Config.ARGB_8888,true);
            WallInpaint.Pixels dest=pixels(edited);
            int wallPixels=exterior?WallLetterCleanup.clean(dest,w,h):0;
            for(Rect r:safe)WallInpaint.fillFrom(source,dest,r.left,r.top,r.right,r.bottom);
            if(safe.isEmpty()&&wallPixels==0)return new Result(original,(index<4||!scan.suspects.isEmpty()||!scan.masks.isEmpty())?Kind.REVIEW:Kind.UNCHANGED,"Không xác định được vùng chữ thương hiệu an toàn");
            // Confirm any remaining brand via OCR; do not paint uncertain vehicle edges.
            Scan second=new Scan();detect(edited,0,0,w,upper,2200,second);
            ArrayList<Rect> secondSafe=new ArrayList<>();boolean refused=false;
            for(Rect r:second.masks)if(WallInpaint.safe(dest,w,h,r.left,r.top,r.right,r.bottom)){
                WallInpaint.fill(dest,r.left,r.top,r.right,r.bottom);secondSafe.add(r);
            }else refused=true;
            for(Rect r:second.suspects)if(!covered(r,secondSafe))refused=true;
            if(exterior)for(Rect r:second.fragments)if(!covered(r,secondSafe))refused=true;
            // OCR may not recognize one cut-off glyph, or text touching the silhouette.
            // Flag the exterior when a previously identified logo was not a safe rectangle.
            for(Rect r:scan.masks)if(!covered(r,safe))refused=true;
            for(Rect r:scan.suspects)if(!covered(r,safe))refused=true;
            try(FileOutputStream out=new FileOutputStream(output)){
                if(!edited.compress(Bitmap.CompressFormat.PNG,100,out))throw new IOException("Không lưu được ảnh");
            }
            if(output.length()>DautomallImport.MAX_PHOTO||output.length()==0){output.delete();return new Result(original,Kind.REVIEW,"Ảnh chỉnh sửa vượt dung lượng; giữ nguyên");}
            return new Result(output,refused?Kind.REVIEW:Kind.EDITED,refused?"Đã xử lý chữ nền và vùng sát mép; kiểm tra lại vùng gần xe":"Đã xử lý chữ Dautomall trên nền");
        }catch(InterruptedException ex){throw ex;}
        catch(Exception|OutOfMemoryError ex){output.delete();return new Result(original,Kind.REVIEW,"OCR hoặc xử lý ảnh chưa hoàn tất; giữ nguyên");}
        finally{if(edited!=null)edited.recycle();if(image!=null)image.recycle();}
    }
    @Override public void close(){latin.close();korean.close();}
}

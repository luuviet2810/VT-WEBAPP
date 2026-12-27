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

/** On-device OCR. Only exact brand lines and smooth wall patches may be changed.
 * Original bytes are never overwritten; refused images remain shareable after review. */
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
        String n=normalized(s);
        return n.equals("DAUTOMALL")||n.equals("디오토몰")||n.equals("대전오토몰")||n.equals("대전오토몰주식회사")||n.equals("DAUTOMALL대전오토몰주식회사");
    }
    static boolean suspectBrand(String s){
        String n=normalized(s);
        return n.contains("AUTOMALL")||n.contains("DAUTO")||n.contains("오토몰")||n.contains("디오토")||n.equals("DA")||n.equals("MALL");
    }
    Result process(File original,File output,int index) throws InterruptedException {
        Bitmap image=null, scan=null, edited=null;
        try {
            BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;BitmapFactory.decodeFile(original.getAbsolutePath(),bounds);
            if(bounds.outWidth<1||bounds.outHeight<1||(long)bounds.outWidth*bounds.outHeight>12_000_000L)
                return new Result(original,Kind.REVIEW,"Ảnh quá lớn để OCR an toàn");
            image=BitmapFactory.decodeFile(original.getAbsolutePath());
            if(image==null)return new Result(original,Kind.REVIEW,"Không đọc được ảnh");
            int max=Math.max(image.getWidth(),image.getHeight());
            scan=max>1800?Bitmap.createScaledBitmap(image,Math.round(image.getWidth()*1800f/max),Math.round(image.getHeight()*1800f/max),true):image;
            InputImage input=InputImage.fromBitmap(scan,0);
            Text a=Tasks.await(latin.process(input),25,TimeUnit.SECONDS);
            Text k=Tasks.await(korean.process(input),25,TimeUnit.SECONDS);
            ArrayList<Rect> masks=new ArrayList<>();boolean ambiguous=false;
            for(Text result:new Text[]{a,k}) for(Text.TextBlock block:result.getTextBlocks()) for(Text.Line line:block.getLines()){
                Rect r=line.getBoundingBox();if(r==null)continue;
                if(exactBrand(line.getText())){
                    if(line.getConfidence()>0 && line.getConfidence()<0.65f){ambiguous=true;continue;}
                    float sx=(float)image.getWidth()/scan.getWidth(), sy=(float)image.getHeight()/scan.getHeight();
                    int margin=Math.max(3,Math.round(r.height()*sy*.20f));
                    Rect mapped=new Rect((int)Math.floor(r.left*sx)-margin,(int)Math.floor(r.top*sy)-margin,(int)Math.ceil(r.right*sx)+margin,(int)Math.ceil(r.bottom*sy)+margin);
                    // Merge actual overlapping detections from both recognizers.
                    for(int i=masks.size()-1;i>=0;i--)if(Rect.intersects(masks.get(i),mapped)){mapped.union(masks.remove(i));}
                    masks.add(mapped);
                } else if(suspectBrand(line.getText())) {
                    // Partial detections from another recognizer are not a reason to edit; mark only if not covered.
                    ambiguous=true;
                }
            }
            if(masks.isEmpty())return new Result(original,(ambiguous||index<4)?Kind.REVIEW:Kind.UNCHANGED,(ambiguous||index<4)?"Kiểm tra chữ trên ảnh":"Không nhận diện chữ thương hiệu");
            final Bitmap orig=image;
            WallInpaint.Pixels source=new WallInpaint.Pixels(){public int get(int x,int y){return orig.getPixel(x,y);}public void set(int x,int y,int color){throw new UnsupportedOperationException();}};
            // Check every rectangle against the untouched image; no vehicle parts may be reconstructed.
            ArrayList<Rect> safe=new ArrayList<>();boolean refused=ambiguous;
            for(Rect r:masks){
                if(!WallInpaint.safe(source,image.getWidth(),image.getHeight(),r.left,r.top,r.right,r.bottom)){refused=true;continue;}
                safe.add(r);
            }
            if(safe.isEmpty())return new Result(original,Kind.REVIEW,"Nền không đủ an toàn; giữ nguyên");
            edited=image.copy(Bitmap.Config.ARGB_8888,true);
            final Bitmap dst=edited;
            WallInpaint.Pixels pixels=new WallInpaint.Pixels(){public int get(int x,int y){return dst.getPixel(x,y);}public void set(int x,int y,int color){dst.setPixel(x,y,color);}};
            for(Rect r:safe)WallInpaint.fill(pixels,r.left,r.top,r.right,r.bottom);
            try(FileOutputStream out=new FileOutputStream(output)){
                // Lossless so all pixels outside the selected rectangles stay identical.
                if(!edited.compress(Bitmap.CompressFormat.PNG,100,out))throw new IOException("Không lưu được ảnh");
            }
            if(output.length()>DautomallImport.MAX_PHOTO||output.length()==0){output.delete();return new Result(original,Kind.REVIEW,"Ảnh chỉnh sửa vượt dung lượng; giữ nguyên");}
            return new Result(output,refused?Kind.REVIEW:Kind.EDITED,refused?"Đã xử lý vùng an toàn; còn vùng cần xem":"Đã xử lý chữ trên nền phẳng");
        }catch(InterruptedException ex){throw ex;}
        catch(Exception|OutOfMemoryError ex){output.delete();return new Result(original,Kind.REVIEW,"OCR hoặc xử lý ảnh chưa hoàn tất; giữ nguyên");}
        finally{if(edited!=null)edited.recycle();if(scan!=null&&scan!=image)scan.recycle();if(image!=null)image.recycle();}
    }
    @Override public void close(){latin.close();korean.close();}
}

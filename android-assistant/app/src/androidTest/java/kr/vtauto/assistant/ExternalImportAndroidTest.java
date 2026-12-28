package kr.vtauto.assistant;

import android.content.Intent;
import android.content.ClipboardManager;
import android.content.ClipData;
import android.content.Context;
import android.graphics.*;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.Button;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.core.content.FileProvider;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.*;
import java.util.*;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class ExternalImportAndroidTest {
    private <T extends View> T findView(View root,Class<T> type,java.util.function.Predicate<T> condition){
        if(type.isInstance(root)&&condition.test(type.cast(root)))return type.cast(root);
        if(root instanceof ViewGroup){ViewGroup group=(ViewGroup)root;for(int i=0;i<group.getChildCount();i++){
            T found=findView(group.getChildAt(i),type,condition);if(found!=null)return found;
        }}return null;
    }
    @Test public void fullDautoLinkIsCleanedInActualInput()throws Exception{
        String full="https://m.dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=YouOaGyteeR/7YXkv3KCoQ==&sLogReadRegDate=20261228112429";
        String expected="https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=YouOaGyteeR/7YXkv3KCoQ==";
        try(ActivityScenario<ExternalImportActivity> scenario=ActivityScenario.launch(ExternalImportActivity.class)){
            scenario.onActivity(activity->{
                View root=activity.getWindow().getDecorView();
                EditText input=findView(root,EditText.class,v->v.getHint()!=null&&v.getHint().toString().startsWith("https://"));
                Button paste=findView(root,Button.class,v->"Dán link".contentEquals(v.getText()));
                assertNotNull(input);assertNotNull(paste);
                input.setText(full);assertEquals(expected,input.getText().toString());
                ClipboardManager cm=(ClipboardManager)activity.getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("Dauto",full+"&utm_source=copy"));
                input.setText("");paste.performClick();assertEquals(expected,input.getText().toString());
                input.setText("");input.requestFocus();input.onTextContextMenuItem(android.R.id.paste);
                assertEquals(expected,input.getText().toString());
            });
        }
    }
    @Test public void nativeShareAllAndClipboard() throws Exception {
        try(ActivityScenario<ExternalImportActivity> scenario=ActivityScenario.launch(ExternalImportActivity.class)){
            scenario.onActivity(activity->{
                try {
                    File job=new File(activity.getCacheDir(),"posts/android-test");job.mkdirs();
                    ArrayList<Uri> uris=new ArrayList<>();
                    for(int i=0;i<21;i++){
                        File file=new File(job,i+".jpg");try(FileOutputStream out=new FileOutputStream(file)){out.write(new byte[]{1,2,3});}
                        uris.add(FileProvider.getUriForFile(activity,activity.getPackageName()+".share",file));
                    }
                    Intent intent=activity.shareIntent(uris);
                    assertEquals(Intent.ACTION_SEND_MULTIPLE,intent.getAction());
                    assertEquals(21,intent.getClipData().getItemCount());
                    assertEquals(uris,intent.<Uri>getParcelableArrayListExtra(Intent.EXTRA_STREAM));
                    assertTrue((intent.getFlags()&Intent.FLAG_GRANT_READ_URI_PERMISSION)!=0);
                    try(InputStream in=activity.getContentResolver().openInputStream(uris.get(20))){assertEquals(1,in.read());}
                    ClipboardManager cm=(ClipboardManager)activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newPlainText("VT AUTO","Bài viết kiểm thử"));
                    assertEquals("Bài viết kiểm thử",cm.getPrimaryClip().getItemAt(0).getText().toString());
                }catch(Exception e){throw new AssertionError(e);}
            });
        }
    }
    @Test public void onDeviceOcrAndConservativeWallEdit()throws Exception{
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();
        File original=new File(c.getCacheDir(),"synthetic-wall.png"),out=new File(c.getCacheDir(),"synthetic-edit.png"),plain=new File(c.getCacheDir(),"synthetic-plain.png"),plainOut=new File(c.getCacheDir(),"plain-edit.png");
        Bitmap photo=Bitmap.createBitmap(900,700,Bitmap.Config.ARGB_8888);photo.eraseColor(0xff51656d);
        try(FileOutputStream f=new FileOutputStream(plain)){photo.compress(Bitmap.CompressFormat.PNG,100,f);}
        Canvas canvas=new Canvas(photo);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setColor(Color.WHITE);paint.setTextSize(36);paint.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));canvas.drawText("D-AUTO MALL",110,110,paint);
        try(FileOutputStream f=new FileOutputStream(original)){photo.compress(Bitmap.CompressFormat.PNG,100,f);}
        try(BrandPhotoProcessor processor=new BrandPhotoProcessor()){
            BrandPhotoProcessor.Result gone=processor.process(original,out,0);
            assertEquals("OCR should find exact brand on smooth test wall",out,gone.file);
            Bitmap changed=BitmapFactory.decodeFile(out.getAbsolutePath());assertNotNull(changed);
            int differences=0;
            for(int y=0;y<700;y++)for(int x=0;x<900;x++)if(photo.getPixel(x,y)!=changed.getPixel(x,y)){differences++;assertTrue(y<336);assertTrue(x>50&&x<500);}
            assertTrue(differences>0);changed.recycle();
            BrandPhotoProcessor.Result no=processor.process(plain,plainOut,5);
            assertEquals(plain,no.file);assertFalse(plainOut.exists());assertEquals(BrandPhotoProcessor.Kind.UNCHANGED,no.kind);
        }finally{photo.recycle();}
    }
    @Test public void splitBrandOnLightWall()throws Exception{
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();
        File original=new File(c.getCacheDir(),"split-brand.png"),out=new File(c.getCacheDir(),"split-brand-edit.png");
        Bitmap b=Bitmap.createBitmap(1000,700,Bitmap.Config.ARGB_8888);b.eraseColor(0xffeeeeee);
        Canvas canvas=new Canvas(b);Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(0xff164981);p.setTextSize(38);p.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));
        canvas.drawText("D-AUTO",90,85,p);canvas.drawText("MALL",90,135,p);
        try(FileOutputStream stream=new FileOutputStream(original)){b.compress(Bitmap.CompressFormat.PNG,100,stream);}
        try(BrandPhotoProcessor processor=new BrandPhotoProcessor()){
            BrandPhotoProcessor.Result r=processor.process(original,out,0);
            assertEquals(out,r.file);Bitmap after=BitmapFactory.decodeFile(out.getAbsolutePath());assertNotNull(after);
            int remaining=0;
            for(int y=40;y<145;y++)for(int x=70;x<300;x++)if(after.getPixel(x,y)!=0xffeeeeee)remaining++;
            assertTrue("Brand lettering remaining: "+remaining,remaining<60);after.recycle();
        }finally{b.recycle();}
    }
    @Test public void realAlbumOcrPreservesOriginals() throws Exception {
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();
        testAlbum("https://dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=95GAF52gRqfsC/Txf8liTA==");
    }
    @Test public void userSeltosAlbumOcr() throws Exception {
        testAlbum("https://m.dautomall.com/sub_buycar/buycarView.aspx?sCarProductCode=QGV6T/28AeAqFtw7G+Zaiw==&sLogReadRegDate=20261227184756");
    }
    private void testAlbum(String address) throws Exception {
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();
        DautomallImport.Vehicle v=DautomallImport.fetch(address);
        assertEquals(20,v.images.size());
        File dir=new File(c.getCacheDir(),"real-ocr-"+v.albumId);assertTrue(dir.mkdirs()||dir.isDirectory());
        int edited=0,unchanged=0,review=0;
        try(BrandPhotoProcessor processor=new BrandPhotoProcessor()){
            for(int i=0;i<v.images.size();i++){
                byte[] originalBytes=DautomallImport.read(new java.net.URL(v.images.get(i)),DautomallImport.MAX_PHOTO,true);
                File original=new File(dir,"original-"+i+".jpg"),out=new File(dir,"processed-"+i+".png");
                try(FileOutputStream stream=new FileOutputStream(original)){stream.write(originalBytes);}
                BrandPhotoProcessor.Result r=processor.process(original,out,i);
                assertArrayEquals(originalBytes,java.nio.file.Files.readAllBytes(original.toPath()));
                if(r.kind==BrandPhotoProcessor.Kind.REVIEW)review++;
                if(r.file.equals(original))unchanged++;
                else {
                    edited++;
                    Bitmap before=BitmapFactory.decodeFile(original.getAbsolutePath()),after=BitmapFactory.decodeFile(r.file.getAbsolutePath());
                    assertNotNull(before);assertNotNull(after);assertEquals(before.getWidth(),after.getWidth());assertEquals(before.getHeight(),after.getHeight());
                    int[] rowA=new int[before.getWidth()],rowB=new int[after.getWidth()];
                    for(int y=(int)Math.ceil(before.getHeight()*.48);y<before.getHeight();y++){
                        before.getPixels(rowA,0,rowA.length,0,y,rowA.length,1);
                        after.getPixels(rowB,0,rowB.length,0,y,rowB.length,1);
                        assertArrayEquals("Vehicle region must remain unchanged",rowA,rowB);
                    }
                    before.recycle();after.recycle();
                }
                android.util.Log.i("VT_AUTO_OCR","Photo "+(i+1)+": "+r.kind+" "+r.reason);
            }
        }
        android.util.Log.i("VT_AUTO_OCR","REAL ALBUM "+v.albumId+": edited="+edited+", unchanged="+unchanged+", review="+review);
        assertEquals(20,edited+unchanged);
    }
}

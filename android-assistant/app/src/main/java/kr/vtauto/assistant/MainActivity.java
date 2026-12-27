package kr.vtauto.assistant;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.core.content.FileProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String API = "https://yagemqvxkgowmjemzxzo.supabase.co/functions/v1/vtauto-api/api/public/vehicles/";
    private static final String ADMIN = "https://admin-vtauto.vercel.app/pre-web";
    private static final long MAX_PHOTO = 20L * 1024 * 1024;
    private static final long MAX_TOTAL = 250L * 1024 * 1024;
    private static final long DRAFT_AGE = 5 * 60_000L;
    private static final int NAVY = Color.rgb(19, 35, 59);
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private TextView title, status, caption;
    private Button share, copy, retry;
    private ProgressBar progress;
    private String vehicleId, postText, updatedAt;
    private int expected;
    private boolean includeGuide;
    private long preparedAt;
    private ArrayList<Uri> ready = new ArrayList<>();
    private boolean working;
    private boolean externalDraft;
    private EditText externalUrl, externalCaption;
    private volatile boolean destroyed;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        buildUi();
        cleanupOldCache(new File(getCacheDir(), "posts"));
        Uri data = getIntent().getData();
        if (data == null) {
            status.setText("Dán link Dautomall hoặc mở bản nháp từ Admin.");
            return;
        }
        try {
            if (!"vtauto-assistant".equals(data.getScheme()) || !"post".equals(data.getHost())) throw new Exception();
            vehicleId = data.getQueryParameter("id");
            postText = data.getQueryParameter("text");
            expected = Integer.parseInt(data.getQueryParameter("count"));
            includeGuide = "1".equals(data.getQueryParameter("guide"));
            preparedAt = Long.parseLong(data.getQueryParameter("t"));
            if (vehicleId == null || !vehicleId.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}") ||
                postText == null || postText.trim().isEmpty() || postText.length() > 6000 ||
                expected < 1 || expected > 100 || expectedTotal() > 100 || !fresh()) throw new Exception();
            caption.setText(postText);
            copy.setVisibility(View.VISIBLE);
            prepare();
        } catch (Exception e) {
            status.setText("Bản nháp không hợp lệ hoặc đã hết hạn. Mở Admin và chọn lại xe.");
        }
    }

    private int expectedTotal() { return expected + (includeGuide ? 1 : 0); }

    private boolean fresh() {
        long now = System.currentTimeMillis();
        return preparedAt >= now - DRAFT_AGE && preparedAt <= now + 60_000;
    }

    private void buildUi() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(22);
        layout.setPadding(pad, pad, pad, pad);
        layout.setBackgroundColor(Color.rgb(242,246,249));
        ViewCompat.setOnApplyWindowInsetsListener(layout, (view, insets) -> {
            androidx.core.graphics.Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(pad + bars.left, pad + bars.top, pad + bars.right, pad + bars.bottom);
            return insets;
        });
        title = label("VT AUTO Assistant", 26);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        layout.addView(title);
        status = label("Đang mở bản nháp…", 16);
        layout.addView(status);
        externalUrl = new EditText(this);
        externalUrl.setHint("Link xe Dautomall");
        externalUrl.setSingleLine(true);
        layout.addView(externalUrl);
        layout.addView(button("Nhập xe từ link (thử nghiệm)", this::importExternal));
        externalCaption = new EditText(this);
        externalCaption.setHint("Nội dung và giá bán — kiểm tra trước khi chia sẻ");
        externalCaption.setVisibility(View.GONE);
        layout.addView(externalCaption);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.GONE);
        layout.addView(progress);
        share = button("Chia sẻ toàn bộ ảnh", () -> verifyAndShare());
        share.setEnabled(false);
        share.setVisibility(View.GONE);
        layout.addView(share);
        copy = button("Sao chép nội dung", this::copyCaption);
        copy.setVisibility(View.GONE);
        layout.addView(copy);
        retry = button("Thử lại", this::prepare);
        retry.setVisibility(View.GONE);
        layout.addView(retry);
        layout.addView(button("Về Admin VT AUTO", () -> {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(ADMIN)));
            finish();
        }));
        caption = label("", 15);
        caption.setTextIsSelectable(true);
        layout.addView(caption);
        scroll.addView(layout);
        setContentView(scroll);
    }

    private TextView label(String content, int size) {
        TextView t = new TextView(this);
        t.setText(content);
        t.setTextColor(NAVY);
        t.setTextSize(size);
        t.setPadding(0, dp(8), 0, dp(8));
        return t;
    }

    private Button button(String text, Runnable action) {
        Button button = new Button(this);
        button.setText(text);
        button.setAllCaps(false);
        button.setOnClickListener(v -> action.run());
        return button;
    }

    private int dp(int px) { return Math.round(px * getResources().getDisplayMetrics().density); }
    private void ui(Runnable action) { runOnUiThread(() -> { if (!destroyed && !isFinishing()) action.run(); }); }

    private void prepare() {
        if (working || vehicleId == null) return;
        if (!fresh()) { status.setText("Bản nháp đã hết hạn. Vui lòng chọn lại xe trên Admin."); return; }
        working = true;
        ready.clear();
        share.setVisibility(View.GONE);
        retry.setVisibility(View.GONE);
        progress.setMax(expectedTotal());
        progress.setProgress(0);
        progress.setVisibility(View.VISIBLE);
        status.setText("Đang kiểm tra xe và tải ảnh…");
        worker.execute(() -> {
            File job = null;
            try {
                JSONObject vehicle = publicVehicle();
                String version = vehicle.optString("updatedAt", "");
                JSONArray images = envelope(API + vehicleId + "/images").getJSONArray("data");
                if (images.length() != expected) throw new Exception("Số ảnh đã thay đổi. Vui lòng chọn lại xe trên Admin.");
                ArrayList<JSONObject> ordered = new ArrayList<>();
                HashSet<String> ids = new HashSet<>();
                for (int i=0; i<images.length(); i++) {
                    JSONObject image = images.getJSONObject(i);
                    if (!vehicleId.equals(image.getString("vehicleId")) || !ids.add(image.getString("id")))
                        throw new Exception("Danh sách ảnh không hợp lệ.");
                    ordered.add(image);
                }
                ordered.sort(Comparator.comparingInt(o -> o.optInt("sortOrder", 0)));
                job = new File(new File(getCacheDir(), "posts"), UUID.randomUUID().toString());
                if (!job.mkdirs()) throw new Exception("Không tạo được thư mục ảnh.");
                ArrayList<Uri> uris = new ArrayList<>();
                long total = 0;
                for (int i=0; i<ordered.size(); i++) {
                    if (destroyed || Thread.currentThread().isInterrupted()) throw new InterruptedException();
                    String url = ordered.get(i).getString("url");
                    byte[] bytes = read(url, MAX_PHOTO, true);
                    File photo = writeImage(job, i, bytes);
                    total += photo.length();
                    if (photo.length() > MAX_PHOTO || total > MAX_TOTAL) throw new Exception("Bộ ảnh vượt giới hạn dung lượng của ứng dụng.");
                    uris.add(FileProvider.getUriForFile(this, getPackageName() + ".share", photo));
                    final int done = i + 1;
                    ui(() -> { progress.setProgress(done); status.setText("Đang tải " + done + "/" + expectedTotal() + " ảnh…"); });
                }
                if (includeGuide) {
                    // One bundled shared asset, independent of the vehicle image API.
                    byte[] guide;
                    try (InputStream in = getAssets().open("request-guide.webp");
                         ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                        byte[] buffer = new byte[16384];
                        int length;
                        while ((length = in.read(buffer)) != -1) {
                            if ((long)out.size() + length > MAX_PHOTO) throw new Exception("Ảnh hướng dẫn quá lớn.");
                            out.write(buffer, 0, length);
                        }
                        guide = out.toByteArray();
                    }
                    File photo = writeImage(job, ordered.size(), guide);
                    total += photo.length();
                    if (photo.length() > MAX_PHOTO || total > MAX_TOTAL)
                        throw new Exception("Bộ ảnh vượt giới hạn dung lượng của ứng dụng.");
                    uris.add(FileProvider.getUriForFile(this, getPackageName() + ".share", photo));
                    ui(() -> progress.setProgress(expectedTotal()));
                }
                JSONObject current = publicVehicle();
                if (!version.equals(current.optString("updatedAt", "")) || !fresh())
                    throw new Exception("Thông tin xe đã thay đổi hoặc bản nháp hết hạn. Vui lòng chọn lại xe.");
                ui(() -> {
                    updatedAt = version;
                    ready = uris;
                    working = false;
                    progress.setVisibility(View.GONE);
                    status.setText("Đã chuẩn bị đủ " + ready.size() + "/" + expectedTotal() + " ảnh." + (includeGuide ? " Ảnh tìm xe được đặt cuối." : "") + " Chọn Facebook và kiểm tra số ảnh trong bài viết.");
                    share.setText("Chia sẻ " + ready.size() + " ảnh");
                    share.setVisibility(View.VISIBLE);
                    share.setEnabled(true);
                });
            } catch (Exception ex) {
                if (job != null) deleteTree(job);
                String message = ex.getMessage();
                ui(() -> {
                    working = false;
                    progress.setVisibility(View.GONE);
                    status.setText("Không chuẩn bị được đủ ảnh. " + safeMessage(message));
                    retry.setVisibility(View.VISIBLE);
                });
            }
        });
    }

    private JSONObject publicVehicle() throws Exception {
        JSONObject vehicle = envelope(API + vehicleId).getJSONObject("data");
        if (!vehicleId.equals(vehicle.optString("id")) || !vehicle.optBoolean("isPublic", false) || vehicle.optBoolean("isComingSoon", true))
            throw new Exception("Xe không còn hiển thị công khai.");
        return vehicle;
    }

    private JSONObject envelope(String url) throws Exception {
        JSONObject root = new JSONObject(new String(read(url, 2 * 1024 * 1024, false), StandardCharsets.UTF_8));
        if (!root.optBoolean("ok", false)) throw new Exception("Không đọc được dữ liệu xe công khai.");
        return root;
    }

    private byte[] read(String address, long limit, boolean image) throws Exception {
        URL url = new URL(address);
        String host = url.getHost().toLowerCase(Locale.ROOT);
        boolean allowed = image
            ? host.endsWith(".r2.cloudflarestorage.com") || host.endsWith(".supabase.co") || host.equals("image.dautomall.com")
            : host.equals("yagemqvxkgowmjemzxzo.supabase.co") || host.equals("dautomall.com");
        if (!"https".equals(url.getProtocol()) || !allowed || url.getUserInfo() != null || (url.getPort() != -1 && url.getPort() != 443))
            throw new Exception("Nguồn ảnh không được hỗ trợ.");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        if (!image && !host.equals("dautomall.com")) connection.setRequestProperty("Origin", "https://dxehan.click");
        try {
            if (connection.getResponseCode() != 200) throw new Exception("Máy chủ chưa trả dữ liệu hợp lệ.");
            if (connection.getContentLengthLong() > limit) throw new Exception("Tệp quá lớn.");
            try (InputStream in = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16384];
                int length;
                while ((length = in.read(buffer)) != -1) {
                    if (destroyed || Thread.currentThread().isInterrupted()) throw new InterruptedException();
                    if ((long)out.size() + length > limit) throw new Exception("Tệp quá lớn.");
                    out.write(buffer, 0, length);
                }
                return out.toByteArray();
            }
        } finally { connection.disconnect(); }
    }

    private File writeImage(File dir, int index, byte[] bytes) throws Exception {
        boolean jpg = bytes.length >= 3 && (bytes[0]&255)==255 && (bytes[1]&255)==216 && (bytes[2]&255)==255;
        boolean png = bytes.length >= 8 && (bytes[0]&255)==137 && bytes[1]==80 && bytes[2]==78 && bytes[3]==71 &&
            bytes[4]==13 && bytes[5]==10 && bytes[6]==26 && bytes[7]==10;
        boolean webp = bytes.length >= 12 && new String(bytes,0,4,StandardCharsets.US_ASCII).equals("RIFF")
            && new String(bytes,8,4,StandardCharsets.US_ASCII).equals("WEBP");
        if (!jpg && !png && !webp) throw new Exception("Định dạng ảnh không hỗ trợ.");
        File file = new File(dir, String.format(Locale.ROOT,"%03d.%s",index+1,png?"png":"jpg"));
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,bounds);
        if (bounds.outWidth < 1 || bounds.outHeight < 1 || (long)bounds.outWidth * bounds.outHeight > 25_000_000L)
            throw new Exception("Kích thước ảnh không hợp lệ hoặc quá lớn.");
        try (FileOutputStream out = new FileOutputStream(file)) {
            if (webp) {
                Bitmap bitmap = BitmapFactory.decodeByteArray(bytes,0,bytes.length);
                if (bitmap == null) throw new Exception("Không đọc được ảnh WebP.");
                try {
                    if (!bitmap.compress(Bitmap.CompressFormat.JPEG,95,out)) throw new Exception("Không chuyển được ảnh WebP.");
                } finally { bitmap.recycle(); }
            } else out.write(bytes);
        }
        return file;
    }

    private void copyCaption() {
        if (externalDraft) postText = externalCaption.getText().toString();
        if (postText == null || !fresh()) { status.setText("Bản nháp hết hạn. Vui lòng chọn lại xe."); return; }
        ClipboardManager clipboard = (ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
        clipboard.setPrimaryClip(ClipData.newPlainText("VT AUTO", postText));
        status.setText("Đã sao chép nội dung. Dán vào Facebook nếu chưa có chữ.");
    }

    private void verifyAndShare() {
        if (working || ready.size() != expectedTotal() || !fresh()) { status.setText("Bản nháp chưa sẵn sàng hoặc đã hết hạn."); return; }
        working = true;
        share.setEnabled(false);
        status.setText("Đang kiểm tra trạng thái xe…");
        worker.execute(() -> {
            try {
                if (!externalDraft && (!publicVehicle().optString("updatedAt","").equals(updatedAt) ||
                    envelope(API + vehicleId + "/images").getJSONArray("data").length() != expected || !fresh()))
                    throw new Exception("Thông tin xe hoặc số ảnh đã thay đổi.");
                ui(() -> {
                    working = false;
                    share.setEnabled(true);
                    copyCaption();
                    Intent send = new Intent(Intent.ACTION_SEND_MULTIPLE);
                    send.setType("image/*");
                    send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, new ArrayList<>(ready));
                    ClipData grants = ClipData.newUri(getContentResolver(), "VT AUTO photos", ready.get(0));
                    for (int i=1; i<ready.size(); i++) grants.addItem(new ClipData.Item(ready.get(i)));
                    send.setClipData(grants);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        startActivity(Intent.createChooser(send, "Chọn Facebook"));
                        status.setText("Đã gửi yêu cầu chia sẻ " + ready.size() + " ảnh. Facebook quyết định số ảnh nhận được. Dán nội dung và kiểm tra trước khi đăng.");
                    } catch (Exception e) { status.setText("Không mở được bảng chia sẻ."); }
                });
            } catch (Exception e) {
                ui(() -> { working = false; share.setEnabled(true); status.setText("Không thể chia sẻ. " + safeMessage(e.getMessage())); });
            }
        });
    }

    private void importExternal() {
        if (working) return;
        final String link = externalUrl.getText().toString();
        working = true;
        ready.clear();
        share.setVisibility(View.GONE);
        copy.setVisibility(View.GONE);
        retry.setVisibility(View.GONE);
        externalCaption.setVisibility(View.GONE);
        status.setText("Đang đọc album Dautomall…");
        worker.execute(() -> {
            File job = null;
            try {
                URL page = DautomallImport.validate(link);
                String html = new String(read(page.toString(), 4 * 1024 * 1024, false), StandardCharsets.UTF_8);
                ArrayList<String> urls = DautomallImport.album(html);
                final String draft = externalDraftText(html);
                job = new File(new File(getCacheDir(), "posts"), UUID.randomUUID().toString());
                if (!job.mkdirs()) throw new Exception("Không tạo được thư mục ảnh.");
                ArrayList<Uri> uris = new ArrayList<>();
                long total = 0;
                for (String address : urls) {
                    File photo = writeImage(job, uris.size(), read(address, MAX_PHOTO, true));
                    total += photo.length();
                    if (total > MAX_TOTAL) throw new Exception("Bộ ảnh quá lớn.");
                    uris.add(FileProvider.getUriForFile(this, getPackageName()+".share", photo));
                    final int done = uris.size();
                    ui(() -> status.setText("Đã tải "+done+"/"+urls.size()+" ảnh"));
                }
                ui(() -> {
                    externalDraft = true;
                    vehicleId = null;
                    expected = uris.size();
                    includeGuide = false;
                    preparedAt = System.currentTimeMillis();
                    ready = uris;
                    working = false;
                    postText = draft;
                    externalCaption.setText(postText);
                    externalCaption.setVisibility(View.VISIBLE);
                    caption.setText("");
                    copy.setVisibility(View.VISIBLE);
                    share.setText("Chia sẻ "+ready.size()+" ảnh gốc");
                    share.setEnabled(true);
                    share.setVisibility(View.VISIBLE);
                    status.setText("Đã tải "+ready.size()+" ảnh gốc. Chưa xử lý logo; kiểm tra thông tin và nhập giá bán trước khi chia sẻ.");
                });
            } catch (Exception ex) {
                if(job!=null) deleteTree(job);
                ui(() -> { working=false; status.setText("Không nhập được album. "+safeMessage(ex.getMessage())); });
            }
        });
    }

    private String externalDraftText(String html) {
        String plain = android.text.Html.fromHtml(html.replaceAll("(?is)<(script|style)\\b[^>]*>.*?</\\1>", ""), 0).toString().replaceAll("\\s+", " ");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{4})년\\s*(\\d{1,2})월\\s*(?:\\((\\d{4})년식\\))?\\s*([\\d,]+)\\s*km\\s*(오토|수동)").matcher(plain);
        String details = "• Đời xe, số km: [Kiểm tra]";
        if (m.find()) {
            details = "• Đăng ký: "+m.group(2)+"/"+m.group(1)+"\n"
                + (m.group(3)==null?"":"• Model: "+m.group(3)+"\n")
                + "• Đã chạy: "+m.group(4)+" km\n• Hộp số: "+("오토".equals(m.group(5))?"Tự động":"Số sàn");
        }
        return "🚘 [Tên xe — kiểm tra]\n\n💰 Giá xe: [Nhập giá bán] ₩\n"+details+
            "\n\nMọi người cần tìm xe gì hãy điền vào link này nhé!\nhttps://dxehan.click";
    }

    private String safeMessage(String message) {
        // Never display signed image URLs or detailed network errors.
        return message != null && message.length() < 180 && !message.contains("http") ? message : "Vui lòng thử lại.";
    }
    private static void cleanupOldCache(File dir) {
        File[] children = dir.listFiles();
        if (children == null) return;
        long cutoff = System.currentTimeMillis()-24*60*60*1000L;
        for (File child : children) if (child.lastModified() < cutoff) deleteTree(child);
    }
    private static void deleteTree(File f) {
        File[] children = f.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
    @Override protected void onDestroy() {
        destroyed = true;
        worker.shutdownNow();
        super.onDestroy();
    }
}

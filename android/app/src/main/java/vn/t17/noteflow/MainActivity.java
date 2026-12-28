package vn.t17.noteflow;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Shows the web app from the APK's assets and gives it files, sharing, printing and a screen that stays on. */
public class MainActivity extends Activity {
    private static final String HOST = "noteflow.local"; // never looked up: every request is answered from the assets
    private static final int OPEN = 1, SAVE = 2, CAMERA = 3, PDF = 4;

    private static long lastGone = -30_001;

    private WebView web;
    private Frame frame;
    private ValueCallback<Uri[]> picked;
    private byte[] toSave;
    private String photo; // file name of the picture the camera app is taking
    private boolean playing, practising;
    private final PdfPages pdf = new PdfPages();

    /** Keeps the page clear of the status bar, navigation bar, camera cut-out and keyboard, and paints the strips behind them. */
    private static class Frame extends FrameLayout {
        Frame(Context c) {
            super(c);
            setBackgroundColor(c.getColor(R.color.navy)); // the system's white icons and buttons stay readable on it, day and night
            setOnApplyWindowInsetsListener((v, in) -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    setPadding(i.left, i.top, i.right, i.bottom);
                    return WindowInsets.CONSUMED;
                }
                setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            });
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) photo = state.getString("photo");
        frame = new Frame(this);
        web = new WebView(this);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else frame.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // songs and settings
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setTextZoom(100); // the layout is sized for this; note and text sizes have their own controls
        web.setBackgroundColor(getColor(R.color.navy));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "NFAndroid");
        web.setWebViewClient(new Assets());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (picked != null) picked.onReceiveValue(null);
                picked = cb;
                try {
                    if (params.isCaptureEnabled()) { takePhoto(); return true; }
                    startActivityForResult(chooser(params), OPEN);
                    return true;
                } catch (ActivityNotFoundException | IOException e) {
                    picked = null;
                    if (params.isCaptureEnabled()) toast("Máy này không có ứng dụng chụp ảnh");
                    return false;
                }
            }
        });
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Pictures get the picture types, several at once when the page asks for it. Songs saved by other apps often have no type: any file. */
    private static Intent chooser(WebChromeClient.FileChooserParams params) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        List<String> types = new ArrayList<>();
        for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("image/")) types.add(t);
        if (!types.isEmpty()) i.setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        return i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
    }

    /** The camera app of the device takes the picture, so this app needs no camera permission. */
    private void takePhoto() throws IOException {
        File dir = ShareProvider.photos(this);
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > 86_400_000L) f.delete();
        dir.mkdirs();
        File f = File.createTempFile("photo", ".jpg", dir);
        photo = f.getName();
        Uri to = ShareProvider.uri(this, f);
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, to).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri("photo", to));
        startActivityForResult(i, CAMERA);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("photo", photo);
    }

    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_BACKGROUND) js("window.NFUI && NFUI.freeWorker()");
    }

    private void toast(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    @Override protected void onPause() {
        js("window.NFMobile && NFMobile.background()");
        super.onPause();
    }

    @Override protected void onDestroy() {
        frame.removeAllViews();
        web.destroy();
        pdf.close();
        super.onDestroy();
    }

    /** Back closes the open sheet or the editor first, then leaves the app. */
    @SuppressLint("GestureBackNavigation") // Android 12 and older only; from 13 on the dispatcher in onCreate calls back()
    @Override public void onBackPressed() { back(); }

    private void back() {
        web.evaluateJavascript("!!(window.NFMobile && NFMobile.back())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    private void js(String code) { web.evaluateJavascript(code, null); }

    private void saved(boolean ok, String msg) { js("NFMobile.saved(" + ok + "," + (msg == null ? "null" : JSONObject.quote(msg)) + ")"); }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        Uri uri = res == RESULT_OK && data != null ? data.getData() : null;
        if (req == OPEN && picked != null) {
            Uri[] all = uri == null ? null : new Uri[]{uri};
            ClipData many = res == RESULT_OK && data != null ? data.getClipData() : null;
            if (many != null && many.getItemCount() > 0) {
                all = new Uri[many.getItemCount()];
                for (int i = 0; i < all.length; i++) all[i] = many.getItemAt(i).getUri();
            }
            picked.onReceiveValue(all);
            picked = null;
        } else if (req == CAMERA) {
            File f = photo == null ? null : new File(ShareProvider.photos(this), photo);
            boolean ok = res == RESULT_OK && f != null && f.length() > 0;
            if (picked != null) { picked.onReceiveValue(ok ? new Uri[]{ShareProvider.uri(this, f)} : null); picked = null; photo = null; }
            else if (!ok) photo = null; // otherwise Android closed this app while the camera was open: the page asks for the photo when it has started again
        } else if (req == PDF) {
            if (uri == null) js("NFPdf.picked(null)"); else new Thread(() -> openPdf(uri)).start();
        } else if (req == SAVE) {
            byte[] bytes = toSave;
            toSave = null;
            if (uri == null || bytes == null) { saved(false, null); return; }
            new Thread(() -> {
                String error = null;
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) { out.write(bytes); }
                catch (Exception e) { error = String.valueOf(e.getMessage()); }
                String msg = error;
                runOnUiThread(() -> saved(msg == null, msg == null ? "Đã lưu file" : "Không lưu được: " + msg));
            }).start();
        } else super.onActivityResult(req, res, data);
    }

    private void openPdf(Uri uri) {
        String answer;
        try {
            String name = "PDF";
            try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0); }
            try (InputStream in = getContentResolver().openInputStream(uri)) { pdf.open(new File(getCacheDir(), "scan.pdf"), in); }
            answer = new JSONObject().put("token", pdf.token()).put("pages", pdf.count()).put("name", name).toString();
        } catch (SecurityException e) { answer = "{\"error\":\"password\"}"; }
        catch (Exception e) { answer = "{\"error\":\"unreadable\"}"; }
        String a = answer;
        runOnUiThread(() -> js("NFPdf.picked(" + a + ")"));
    }

    /** Called from mobile.js. Only pages from the APK are ever loaded, so nothing else can reach this. */
    private class Bridge {
        @JavascriptInterface public void save(String name, String mime, String base64, boolean share) {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                try {
                    if (share) share(name, mime, bytes);
                    else {
                        toSave = bytes;
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name), SAVE);
                    }
                } catch (Exception e) { toSave = null; saved(false, "Không lưu được: " + e.getMessage()); }
            });
        }

        @JavascriptInterface public void setPlaying(boolean on) {
            runOnUiThread(() -> { playing = on; awake(); });
        }

        @JavascriptInterface public void keepScreen(boolean on) { runOnUiThread(() -> { practising = on; awake(); }); }

        private void awake() { // the screen stays on while the music plays and in practice mode
            runOnUiThread(() -> {
                if (playing || practising) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Total memory of the device in MB; below about 4600 (a "4 GB" phone) pages are processed in the careful way. */
        @JavascriptInterface public int memoryMb() {
            ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
            ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(m);
            return (int) (m.totalMem >> 20);
        }

        @JavascriptInterface public void pickPdf() {
            runOnUiThread(() -> {
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"), PDF); }
                catch (ActivityNotFoundException e) { js("NFPdf.picked({error:'unreadable'})"); }
            });
        }

        @JavascriptInterface public void closePdf() { pdf.close(); }

        /** Address of a photo taken while Android had closed this app, once; empty when there is none. */
        @JavascriptInterface public String pendingPhoto() {
            String p = picked == null ? photo : null;
            if (p == null || new File(ShareProvider.photos(MainActivity.this), p).length() == 0) return "";
            photo = null;
            return "photo/" + p;
        }

        @JavascriptInterface public void showKeyboard() {
            runOnUiThread(() -> { web.requestFocus(); ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(web, 0); });
        }

        @JavascriptInterface public void print(String name, String base64) {
            byte[] pdf = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, new PdfPrint(name, pdf), new PrintAttributes.Builder().build()));
        }
    }

    private void share(String name, String mime, byte[] bytes) throws IOException {
        File dir = ShareProvider.dir(this);
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        dir.mkdirs();
        File f = new File(dir, new File(name).getName());
        try (OutputStream out = new FileOutputStream(f)) { out.write(bytes); }
        Uri uri = ShareProvider.uri(this, f);
        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri(f.getName(), uri));
        startActivity(Intent.createChooser(i, name));
        saved(true, null);
    }

    private static class PdfPrint extends PrintDocumentAdapter {
        private final String name;
        private final byte[] pdf;

        PdfPrint(String name, byte[] pdf) { this.name = name; this.pdf = pdf; }

        @Override public void onLayout(PrintAttributes before, PrintAttributes after, CancellationSignal cancel, LayoutResultCallback cb, Bundle extras) {
            if (cancel.isCanceled()) { cb.onLayoutCancelled(); return; }
            cb.onLayoutFinished(new PrintDocumentInfo.Builder(name + ".pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), !after.equals(before));
        }

        @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor to, CancellationSignal cancel, WriteResultCallback cb) {
            try (OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(to)) {
                out.write(pdf);
                cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
            } catch (IOException e) { cb.onWriteFailed(e.getMessage()); }
        }
    }

    /** Answers https://noteflow.local/ from the assets folder; everything else is refused. */
    private class Assets extends WebViewClient {
        private final Map<String, String> types = new HashMap<>();

        Assets() {
            String[] t = {"html", "text/html", "js", "text/javascript", "css", "text/css", "png", "image/png", "ttf", "font/ttf", "txt", "text/plain", "wasm", "application/wasm"};
            for (int i = 0; i < t.length; i += 2) types.put(t[i], t[i + 1]);
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if ("blob".equals(u.getScheme()) || "data".equals(u.getScheme())) return null;
            String path = u.getPath() == null ? "" : u.getPath();
            if (HOST.equals(u.getHost()) && !path.contains("..")) {
                try {
                    if (path.startsWith("/pdf/")) { // /pdf/<token>/<page>?w=<width>
                        String[] q = path.split("/");
                        return new WebResourceResponse("image/jpeg", null, new ByteArrayInputStream(pdf.page(q[2], Integer.parseInt(q[3]), Integer.parseInt(String.valueOf(u.getQueryParameter("w"))))));
                    }
                    if (path.startsWith("/photo/")) return new WebResourceResponse("image/jpeg", null, new FileInputStream(new File(ShareProvider.photos(MainActivity.this), new File(path).getName())));
                    InputStream in = getAssets().open("www" + path);
                    String type = types.get(path.substring(path.lastIndexOf('.') + 1));
                    boolean text = type != null && type.startsWith("text/");
                    return new WebResourceResponse(type != null ? type : "application/octet-stream", text ? "utf-8" : null, in);
                } catch (IOException | RuntimeException | OutOfMemoryError ignored) { /* not in the APK, or a page that cannot be drawn */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }

        // the web engine can be killed in the background when memory is low: start the page again, the song is saved as it is typed
        @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
            long now = android.os.SystemClock.elapsedRealtime();
            if (now - lastGone > 30_000) recreate(); else finish(); // do not restart for ever if it keeps failing
            lastGone = now;
            return true;
        }
    }
}

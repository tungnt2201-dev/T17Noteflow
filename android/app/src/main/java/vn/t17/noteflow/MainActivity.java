package vn.t17.noteflow;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.graphics.Paint;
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

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the web app from the APK's assets and gives it files, sharing, printing and a screen that stays on. */
public class MainActivity extends Activity {
    private static final String HOST = "noteflow.local"; // never looked up: every request is answered from the assets
    private static final int OPEN = 1, SAVE = 2;

    private WebView web;
    private Frame frame;
    private ValueCallback<Uri[]> picked;
    private byte[] toSave;

    /** Keeps the page clear of the status bar, navigation bar, camera cut-out and keyboard, and paints the strips behind them. */
    private static class Frame extends FrameLayout {
        private final Paint top = new Paint(), bottom = new Paint();

        Frame(Context c) {
            super(c);
            setWillNotDraw(false);
            top.setColor(c.getColor(R.color.navy));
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

        void colours(boolean dark) { bottom.setColor(dark ? 0xFF111C40 : 0xFFFFFFFF); invalidate(); }

        @Override protected void onDraw(Canvas c) {
            c.drawRect(0, 0, getWidth(), getPaddingTop(), top);
            c.drawRect(0, getPaddingTop(), getWidth(), getHeight(), bottom);
        }
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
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
        colours(getResources().getConfiguration());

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
                // songs saved by other apps often have no text type, so every file can be picked
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, OPEN); return true; }
                catch (ActivityNotFoundException e) { picked = null; return false; }
            }
        });
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private void colours(Configuration c) {
        boolean dark = (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        frame.colours(dark);
        // white status bar icons on navy; navigation bar icons follow the theme
        View d = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            int nav = android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS, status = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
            d.post(() -> { if (d.getWindowInsetsController() != null) d.getWindowInsetsController().setSystemBarsAppearance(dark ? 0 : nav, nav | status); });
        } else if (Build.VERSION.SDK_INT >= 26) {
            int f = d.getSystemUiVisibility() & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            d.setSystemUiVisibility(dark ? f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        } else getWindow().setNavigationBarColor(0xFF16265A); // Android 7 always has white buttons
    }

    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); colours(c); }

    @Override protected void onPause() {
        js("window.NFMobile && NFMobile.background()");
        super.onPause();
    }

    @Override protected void onDestroy() {
        frame.removeAllViews();
        web.destroy();
        super.onDestroy();
    }

    /** Back closes the open sheet or the editor first, then leaves the app. */
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.NFMobile && NFMobile.back())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }

    private void js(String code) { web.evaluateJavascript(code, null); }

    private void saved(boolean ok, String msg) { js("NFMobile.saved(" + ok + "," + (msg == null ? "null" : JSONObject.quote(msg)) + ")"); }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        Uri uri = res == RESULT_OK && data != null ? data.getData() : null;
        if (req == OPEN && picked != null) {
            picked.onReceiveValue(uri == null ? null : new Uri[]{uri});
            picked = null;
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
            runOnUiThread(() -> { // the screen stays on while the music plays
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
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
        Uri uri = new Uri.Builder().scheme("content").authority(getPackageName() + ".share").appendPath(f.getName()).build();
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
            String[] t = {"html", "text/html", "js", "text/javascript", "css", "text/css", "png", "image/png", "ttf", "font/ttf"};
            for (int i = 0; i < t.length; i += 2) types.put(t[i], t[i + 1]);
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if ("blob".equals(u.getScheme()) || "data".equals(u.getScheme())) return null;
            String path = u.getPath() == null ? "" : u.getPath();
            if (HOST.equals(u.getHost()) && !path.contains("..")) {
                try {
                    InputStream in = getAssets().open("www" + path);
                    String type = types.get(path.substring(path.lastIndexOf('.') + 1));
                    boolean text = type != null && type.startsWith("text/");
                    return new WebResourceResponse(type != null ? type : "application/octet-stream", text ? "utf-8" : null, in);
                } catch (IOException ignored) { /* not in the APK */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }

        // the web engine can be killed in the background when memory is low: start the page again, the song is saved as it is typed
        @android.annotation.TargetApi(26)
        @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
    }
}

package com.sona3.app;

import android.app.Activity;
import android.graphics.Color;
import android.view.View;
import android.widget.FrameLayout;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.graphics.Insets;
import android.os.Bundle;
import android.os.Build;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.content.Intent;
import android.net.Uri;
import java.io.InputStream;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri;
    private byte[] pendingExport;

    private Intent cameraIntent() throws java.io.IOException {
        java.io.File directory = new java.io.File(getCacheDir(), "capture");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new java.io.IOException("Camera cache");
        java.io.File image = java.io.File.createTempFile("image-", ".jpg", directory);
        captureUri = androidx.core.content.FileProvider.getUriForFile(this, getPackageName() + ".files", image);
        Intent capture = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
        capture.putExtra(android.provider.MediaStore.EXTRA_OUTPUT, captureUri);
        capture.setClipData(android.content.ClipData.newRawUri("image", captureUri));
        capture.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        return capture;
    }

    private void exportError() {
        android.widget.Toast.makeText(this, "تعذر تصدير الملف", android.widget.Toast.LENGTH_SHORT).show();
    }

    private final class PlatformBridge {
        @JavascriptInterface public String platform() { return "android"; }
        @JavascriptInterface public void exportFile(String filename, String mime, String encoded) {
            if (encoded == null || encoded.length() > 28_000_000) return;
            runOnUiThread(() -> {
                if (pendingExport != null) { exportError(); return; }
                try {
                    pendingExport = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                    save.setType(mime != null && mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+") ? mime : "application/octet-stream");
                    save.putExtra(Intent.EXTRA_TITLE, filename.replace('/', '_').replace('\\', '_'));
                    startActivityForResult(save, 43);
                } catch (RuntimeException e) { pendingExport = null; exportError(); }
            });
        }
        @JavascriptInterface public void printPage() {
            runOnUiThread(() -> {
                android.print.PrintManager manager = (android.print.PrintManager)getSystemService(PRINT_SERVICE);
                manager.print("Sona3", web.createPrintDocumentAdapter("Sona3"), new android.print.PrintAttributes.Builder().build());
            });
        }
        @JavascriptInterface public boolean networkOnline() {
            android.net.ConnectivityManager manager = (android.net.ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);
            android.net.NetworkCapabilities caps = manager.getNetworkCapabilities(manager.getActiveNetwork());
            return caps != null && caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(true);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        // Native layout owns system insets. The Web viewport begins below system bars,
        // so CSS safe-area values must not be added a second time.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(232, 246, 249));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                return WindowInsets.CONSUMED;
            }
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new PlatformBridge(), "Sona3Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!ORIGIN.equals(uri.getScheme() + "://" + uri.getAuthority())) return null;
                String path = uri.getPath();
                if (path == null || path.contains("..")) return null;
                if ("/".equals(path)) path = "/index.html";
                try {
                    InputStream stream = getAssets().open("web" + path);
                    String mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(android.webkit.MimeTypeMap.getFileExtensionFromUrl(path));
                    return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, "UTF-8", stream);
                } catch (Exception ignored) { return null; }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !ORIGIN.equals(request.getUrl().getScheme() + "://" + request.getUrl().getAuthority());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                captureUri = null;
                try {
                    Intent picker = params.createIntent();
                    boolean images = java.util.Arrays.stream(params.getAcceptTypes()).anyMatch(type -> type.startsWith("image/"));
                    if (images) {
                        try {
                            Intent camera = cameraIntent();
                            if (params.isCaptureEnabled()) {
                                try { startActivityForResult(camera, 42); return true; }
                                catch (android.content.ActivityNotFoundException ignored) { captureUri = null; }
                            } else {
                                picker = Intent.createChooser(picker, "اختر صورة")
                                    .putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                            }
                        } catch (java.io.IOException | IllegalArgumentException ignored) { captureUri = null; }
                    }
                    startActivityForResult(picker, 42);
                } catch (RuntimeException e) { fileCallback = null; callback.onReceiveValue(null); }
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        root.requestApplyInsets();
        web.loadUrl(ORIGIN + "/index.html");
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 42 && fileCallback != null) {
            Uri[] selected = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            if (selected == null && resultCode == RESULT_OK && captureUri != null) selected = new Uri[]{captureUri};
            if (selected != null) selected = java.util.Arrays.stream(selected)
                .filter(uri -> "content".equals(uri.getScheme())).toArray(Uri[]::new);
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            captureUri = null;
            callback.onReceiveValue(selected);
        }
        if (requestCode == 43) {
            byte[] bytes = pendingExport;
            pendingExport = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            Uri target = data.getData();
            new Thread(() -> {
                try (java.io.OutputStream stream = getContentResolver().openOutputStream(target, "wt")) {
                    if (stream == null) throw new java.io.IOException("Export destination unavailable");
                    stream.write(bytes);
                } catch (java.io.IOException | RuntimeException e) { runOnUiThread(this::exportError); }
            }).start();
        }
    }
    @Override public void onBackPressed() {
        // Let the shared UI dismiss its drawer/modal before navigating away.
        web.evaluateJavascript("(function(){var e=document.querySelector('[role=dialog]:not([hidden]),.side-overlay.active,.modal-overlay.active');if(e){var b=e.querySelector('[aria-label*=close],.close,[data-action=close]');if(b)b.click();else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true}return false})()", result -> {
            if ("true".equals(result)) return;
            if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
        });
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        web.removeJavascriptInterface("Sona3Native"); web.destroy(); super.onDestroy();
    }
}

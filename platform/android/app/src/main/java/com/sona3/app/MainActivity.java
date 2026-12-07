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
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.ScriptHandler;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.util.Collections;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.content.Intent;
import android.net.Uri;
import java.io.InputStream;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private WebView web;
    private static volatile MainActivity resumedActivity;
    static boolean updateNoticeForeground(){return resumedActivity!=null;}
    static void signalUpdateNotice(){MainActivity a=resumedActivity;if(a!=null)a.runOnUiThread(()->{if(resumedActivity==a&&a.pageReady&&!a.isDestroyed())a.web.evaluateJavascript("window.dispatchEvent(new Event('sona3-update-notice'))",null);});}
    private int pushPermissionRequestId = -1;
    private androidx.webkit.JavaScriptReplyProxy pushPermissionReply;

    void requestPilotPushPermission(int id, androidx.webkit.JavaScriptReplyProxy reply) {
        if (pushPermissionReply != null) { PilotMessagingService.failure(reply,id,"permission-pending"); return; }
        pushPermissionRequestId=id; pushPermissionReply=reply;
        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},601);
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if(code!=601 || pushPermissionReply==null)return;
        int id=pushPermissionRequestId; androidx.webkit.JavaScriptReplyProxy reply=pushPermissionReply;
        pushPermissionReply=null; pushPermissionRequestId=-1;
        if(results.length>0 && results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)
            PilotMessagingService.enable(this,false,id,reply);
        else PilotMessagingService.failure(reply,id,"permission-denied");
    }
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri;
    private byte[] pendingExport;

    private Intent cameraIntent() throws java.io.IOException {
        java.io.File directory = new java.io.File(getCacheDir(), "capture");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new java.io.IOException("Camera cache");
        java.io.File[] old = directory.listFiles();
        if (old != null) for (java.io.File file : old) {
            if (System.currentTimeMillis() - file.lastModified() > 3600000) file.delete();
        }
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

    private SessionVault vault;
    private SessionVault pairingVault;
    private String storedPairing;
    private ScriptHandler bootstrap;
    private String storedSession;
    private android.net.ConnectivityManager connectivity;
    private boolean connectivityRegistered;
    private boolean pageReady;

    private boolean online() {
        android.net.NetworkCapabilities caps = connectivity.getNetworkCapabilities(connectivity.getActiveNetwork());
        return caps != null && caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private void publishConnectivity() {
        runOnUiThread(() -> {
            if (pageReady && !isDestroyed()) web.evaluateJavascript(
                "window.Sona3Platform?.setNetworkOnline(" + online() + ")", null);
        });
    }

    private final android.net.ConnectivityManager.NetworkCallback networkCallback =
        new android.net.ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(android.net.Network network) { publishConnectivity(); }
            @Override public void onLost(android.net.Network network) { publishConnectivity(); }
            @Override public void onCapabilitiesChanged(android.net.Network network, android.net.NetworkCapabilities caps) {
                publishConnectivity();
            }
        };

    private void refreshBootstrap() {
        if (bootstrap != null) bootstrap.remove();
        String session = storedSession == null ? "null" : JSONObject.quote(storedSession);
        String pairing = storedPairing == null ? "null" : JSONObject.quote(storedPairing);
        bootstrap = WebViewCompat.addDocumentStartJavaScript(web,
            "if(window===top){"
                + "if(['/','/index.html'].includes(location.pathname)){window.__sona3NativeStart={session:" + session + ",pairing:" + pairing + ",online:" + online() + "};}"
                + "else if(location.pathname==='/developer-center/index.html'){window.__sona3DeveloperSession=" + session + ";}"
                + "}",
            Collections.singleton(ORIGIN));
    }

    private void printPage() {
        android.print.PrintManager manager = (android.print.PrintManager)getSystemService(PRINT_SERVICE);
        manager.print("Sona3", web.createPrintDocumentAdapter("Sona3"), new android.print.PrintAttributes.Builder().build());
    }

    private java.io.File cacheDocument(String filename, byte[] bytes) throws java.io.IOException {
        java.io.File directory = new java.io.File(getCacheDir(), "documents");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new java.io.IOException("Document cache");
        java.io.File[] old = directory.listFiles();
        if (old != null) for (java.io.File file : old) {
            if (System.currentTimeMillis() - file.lastModified() > 3600000) file.delete();
        }
        java.io.File file = java.io.File.createTempFile("sona3-", "-" + filename, directory);
        try (java.io.FileOutputStream stream = new java.io.FileOutputStream(file)) { stream.write(bytes); }
        return file;
    }

    private void openDocument(JSONObject request, String operation) throws Exception {
        String encoded = request.getString("data");
        if (encoded.length() > 28_000_000) throw new java.io.IOException("Document too large");
        String filename = request.getString("name").replaceAll("[/\\\\\\p{Cntrl}]", "_");
        if (filename.length() > 100) filename = filename.substring(filename.length() - 100);
        String mime = request.optString("mime");
        if (!mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")) mime = "application/octet-stream";
        byte[] bytes = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
        if ("save".equals(operation)) {
            if (pendingExport != null) throw new IllegalStateException("Export already open");
            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime).putExtra(Intent.EXTRA_TITLE, filename);
            pendingExport = bytes;
            try { startActivityForResult(save, 43); }
            catch (RuntimeException error) { pendingExport = null; throw error; }
            return;
        }
        if ("pdf".equals(operation) && !"application/pdf".equals(mime)) throw new IllegalArgumentException("PDF required");
        java.io.File file = cacheDocument(filename, bytes);
        Uri document = androidx.core.content.FileProvider.getUriForFile(this, getPackageName() + ".files", file);
        if ("pdf".equals(operation)) {
            startActivity(new Intent(this, PdfActivity.class).setData(document));
        } else {
            Intent share = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, document);
                share.setClipData(android.content.ClipData.newRawUri(filename, document));
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(share, "مشاركة الملف"));
        }
    }

    private static boolean trustedHomeOrigin(Uri uri) {
        return uri!=null&&"https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())
            &&uri.getUserInfo()==null&&(uri.getPort()==-1||uri.getPort()==443);
    }
    private void attachBridge() {
        WebViewCompat.addWebMessageListener(web, "Sona3Native", Collections.singleton(ORIGIN),
            (view, message, source, mainFrame, reply) -> {
                // Match the trusted origin and document path, not the SPA fragment.
                if (!mainFrame || !trustedHomeOrigin(source)) return;
                Uri current=Uri.parse(view.getUrl()==null?"":view.getUrl());
                if(!trustedHomeOrigin(current)||!("/index.html".equals(current.getPath())||"/".equals(current.getPath())))return;
                int id = -1;
                try {
                    String data = message.getData();
                    if (data == null || data.length() > 28_005_000) return;
                    JSONObject request = new JSONObject(data);
                    id = request.getInt("id");
                    String operation = request.getString("op");
                    switch (operation) {
                        case "session":
                            String value = request.isNull("value") ? null : request.getString("value");
                            if (value != null && value.length() > 65536) throw new IllegalArgumentException("Session too large");
                            vault.write(value);
                            storedSession = value;
                            refreshBootstrap();
                            break;
                        case "pilot-pairing":
                            String pairing = request.isNull("value") ? null : request.getString("value");
                            if (pairing != null && (pairing.length() > 128
                                || !new JSONObject(pairing).getString("token").matches("[a-f0-9]{64}"))) {
                                throw new IllegalArgumentException("Invalid pairing");
                            }
                            if (pairing == null || !pairing.equals(storedPairing)) PilotCrashCounter.setEnabled(this,false);
                            pairingVault.write(pairing);
                            storedPairing = pairing;
                            refreshBootstrap();
                            break;
                        case "save": case "share": case "pdf": openDocument(request, operation); break;
                        case "print": printPage(); break;
                        case "metrics-consent":
                            PilotCrashCounter.setEnabled(this, request.getBoolean("enabled"));
                            break;
                        case "metrics-peek":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true)
                                .put("value",PilotCrashCounter.peek(this)).toString());
                            return;
                        case "metrics-ack":
                            PilotCrashCounter.ack(this,request.getInt("count"));
                            break;
                        case "start-update":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",VerifiedPilotApk.start(this,request)).toString());return;
                        case "update-status":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",VerifiedPilotApk.status(this)).toString());return;
                        case "install-update":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",VerifiedPilotApk.install(this)).toString());return;
                        case "cancel-update": VerifiedPilotApk.cancel(this); break;
                        case "native-version":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",BuildConfig.VERSION_CODE).toString());return;
                        case "push-permission":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",PilotMessagingService.permitted(this)).toString());return;
                        case "operational-consent":
                            AppCoreV2State.consent(this,request.getBoolean("metrics"),request.getBoolean("broadcast"));
                            PilotMessagingService.syncUpdateTopic(this,UpdateNoticeV2.allowed(this));
                            break;
                        case "update-notice-take":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",UpdateNoticeV2.take(this)).toString());return;
                        case "update-notice-reconcile":
                            UpdateNoticeV2.reconcile(this,request.getInt("versionCode"),request.optString("language"));break;
                        case "operational-metrics":
                            reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value",AppCoreV2State.metrics(this)).toString());return;
                        case "broadcast-topics":
                            PilotMessagingService.topics(this,request.getBoolean("enabled"),id,reply);return;
                        case "push-enable":
                            PilotMessagingService.enable(this, request.optBoolean("interactive"), id, reply);
                            return;
                        case "push-disable":
                            PilotMessagingService.disable(this, id, reply);
                            return;
                        default: throw new IllegalArgumentException("Unknown operation");
                    }
                    reply.postMessage(new JSONObject().put("id", id).put("ok", true).toString());
                } catch (VerifiedPilotApk.UpdateError error) {
                    reply.postMessage("{\"id\":"+id+",\"ok\":false,\"code\":"+JSONObject.quote(error.code)+"}");
                } catch (Exception error) {
                    reply.postMessage("{\"id\":" + id + ",\"ok\":false,\"code\":\"native_operation_failed\"}");
                }
            });
    }

    private static boolean isHomeLink(Intent intent) {
        Uri uri = intent.getData();
        return Intent.ACTION_VIEW.equals(intent.getAction()) && uri != null
            && "sona3".equals(uri.getScheme()) && "open".equals(uri.getEncodedAuthority())
            && (uri.getPath() == null || uri.getPath().isEmpty() || "/".equals(uri.getPath()))
            && uri.getEncodedQuery() == null && uri.getEncodedFragment() == null;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        noteNotificationOpen(getIntent());
        UpdateNoticeV2.tap(this,getIntent());
        PilotCrashCounter.install(getApplicationContext());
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
        // Screenshots allowed in the main application; sensitive PDF viewer remains protected.
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowFileAccessFromFileURLs(false);
        web.getSettings().setAllowUniversalAccessFromFileURLs(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
            || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            android.widget.TextView notice = new android.widget.TextView(this);
            notice.setText("حدّث Android System WebView أو Chrome لتشغيل صُنّاع الحياة.");
            root.addView(notice);
            setContentView(root);
            return;
        }
        connectivity = (android.net.ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);
        vault = new SessionVault(this);
        pairingVault = new SessionVault(this, "encrypted_pilot_pairing", "sona3-pilot-pairing-v1");
        try { storedPairing = pairingVault.read(); } catch (Exception ignored) { storedPairing = null; }
        try { storedSession = vault.read(); } catch (Exception ignored) { storedSession = null; }
        refreshBootstrap();
        attachBridge();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!ORIGIN.equals(uri.getScheme() + "://" + uri.getAuthority())) return null;
                String path = uri.getPath();
                if (path == null || path.contains("..")) return localNotFound();
                if ("/".equals(path)) path = "/index.html";
                try {
                    InputStream stream = getAssets().open("web" + path);
                    String mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(android.webkit.MimeTypeMap.getFileExtensionFromUrl(path));
                    if(path.endsWith(".mjs"))mime="text/javascript";
                    return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, "UTF-8", stream);
                } catch (Exception ignored) { return localNotFound(); }
            }
            @Override public void onPageFinished(WebView view, String url) {
                pageReady = url != null && url.startsWith(ORIGIN + "/");
                publishConnectivity();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !ORIGIN.equals(request.getUrl().getScheme() + "://" + request.getUrl().getAuthority());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(android.webkit.PermissionRequest request) {
                request.deny();
            }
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
        if (Intent.ACTION_VIEW.equals(getIntent().getAction()) && !isHomeLink(getIntent())) {
            finish();
            return;
        }
        web.loadUrl(ORIGIN + "/index.html");
    }
    private WebResourceResponse localNotFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
    private void noteNotificationOpen(Intent intent){
        if(intent==null)return;
        String id=intent.getStringExtra("sona3ReceiptId");
        if(AppCoreV2State.valid(id))AppCoreV2State.event(this,id,true);
        intent.removeExtra("sona3ReceiptId");
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        noteNotificationOpen(intent);
        UpdateNoticeV2.tap(this,intent);
        signalUpdateNotice();
        if (isHomeLink(intent)) setIntent(intent);
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 42 && fileCallback != null) {
            Uri[] selected = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            if (selected == null && resultCode == RESULT_OK && captureUri != null) selected = new Uri[]{captureUri};
            if (selected != null) selected = java.util.Arrays.stream(selected)
                .filter(uri -> "content".equals(uri.getScheme())
                    && (!((getPackageName() + ".files").equals(uri.getAuthority())) || uri.equals(captureUri)))
                .toArray(Uri[]::new);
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
        if (connectivity == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(function(){var update=document.querySelector('dialog.sona3-update-popup[open]');if(update){update.dispatchEvent(new Event('cancel',{cancelable:true}));return true}var e=document.querySelector('[role=dialog]:not([hidden]),.side-overlay.active,.modal-overlay.active');if(e){var b=e.querySelector('[aria-label*=close],.close,[data-action=close]');if(b)b.click();else document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true}return false})()", result -> {
            if ("true".equals(result)) return;
            if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
        });
    }
    @Override protected void onPause() { if(resumedActivity==this)resumedActivity=null; web.onPause(); super.onPause(); }
    @Override protected void onStart() {
        super.onStart();
        if (connectivity != null) {
            connectivity.registerDefaultNetworkCallback(networkCallback);
            connectivityRegistered = true;
            publishConnectivity();
        }
    }
    @Override protected void onStop() {
        if (connectivityRegistered) {
            connectivity.unregisterNetworkCallback(networkCallback);
            connectivityRegistered = false;
        }
        super.onStop();
    }
    @Override protected void onResume() {
        super.onResume();
        resumedActivity=this;
        UpdateNoticeV2.reconcile(this,-1,null);
        PilotMessagingService.syncUpdateTopic(this,UpdateNoticeV2.allowed(this));
        if(web!=null){
            web.onResume();
            if(pageReady)web.evaluateJavascript("window.dispatchEvent(new Event('sona3-native-resume'))",null);
            signalUpdateNotice();
        }
    }
    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (bootstrap != null) bootstrap.remove();
        web.destroy(); super.onDestroy();
    }
}

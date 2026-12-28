package com.fitrehber.app;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.Intent;
import android.location.Criteria;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import android.util.Base64;

public final class MainActivity extends Activity {
    private WebView webView;
    private WebView externalWebView;
    private FrameLayout mainContentRoot;
    private Uri pendingAuthLink;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingBackup;
    private int pendingLocationCallbackId;
    private volatile boolean profilePhotoViewerOpen;
    private LocationManager pendingLocationManager;
    private LocationListener pendingLocationListener;
    private Runnable pendingLocationTimeout;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static final int EXPORT_BACKUP = 101;
    private static final int IMPORT_BACKUP = 102;
    private static final String SUPABASE_URL = "https://rwloomhfuxihcekhpatk.supabase.co";
    private static final String SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1890ywq59zwbbeOtkcG7Zw_tHFROSHh";
    private final ExecutorService cloudRequests = Executors.newFixedThreadPool(3);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setStatusBarColor(android.graphics.Color.TRANSPARENT);
            getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
        } else {
            getWindow().setStatusBarColor(android.graphics.Color.rgb(11, 15, 25));
            getWindow().setNavigationBarColor(android.graphics.Color.rgb(13, 19, 32));
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        webView = new WebView(this);
        mainContentRoot = createInsetRoot(webView);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                dispatchPendingAuthLink();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) {
                    openExternal(url);
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] acceptTypes = params.getAcceptTypes();
                boolean wantsImage = false;
                if (acceptTypes != null) {
                    for (String type : acceptTypes) {
                        if (type != null && type.startsWith("image/")) wantsImage = true;
                    }
                }

                intent.setType(wantsImage ? "image/*" : "application/json");
                try {
                    startActivityForResult(intent, IMPORT_BACKUP);
                } catch (android.content.ActivityNotFoundException e) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                    android.widget.Toast.makeText(MainActivity.this, "Dosya seçici bulunamadı", android.widget.Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.getSettings().setAllowContentAccess(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(new BackupBridge(), "FitRehberBackup");
        webView.addJavascriptInterface(new SupabaseBridge(), "FitRehberApi");
        webView.addJavascriptInterface(new LocationBridge(), "FitRehberLocation");
        webView.addJavascriptInterface(new PhotoViewerBridge(), "FitRehberUi");
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        setContentView(mainContentRoot);
        if (Build.VERSION.SDK_INT >= 30) mainContentRoot.requestApplyInsets();
        webView.loadUrl("file:///android_asset/index.html");
        captureAuthLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureAuthLink(intent);
    }

    private void captureAuthLink(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"fitrehber".equals(data.getScheme()) ||
                !"auth".equals(data.getHost()) || !"/callback".equals(data.getPath())) return;
        pendingAuthLink = data;
        dispatchPendingAuthLink();
    }

    private void dispatchPendingAuthLink() {
        if (pendingAuthLink == null || webView == null) return;
        Uri link = pendingAuthLink;
        pendingAuthLink = null;
        setIntent(new Intent(this, MainActivity.class));
        webView.evaluateJavascript(
                "window.fitRehberHandleAuthLink && window.fitRehberHandleAuthLink(" +
                        JSONObject.quote(link.toString()) + ")",
                null
        );
    }

    private void openExternal(Uri uri) {
        externalWebView = new WebView(this);
        externalWebView.getSettings().setJavaScriptEnabled(true);
        externalWebView.getSettings().setDomStorageEnabled(true);
        externalWebView.getSettings().setAllowFileAccess(false);
        externalWebView.getSettings().setAllowContentAccess(false);
        TextView host = new TextView(this);
        host.setText(uri.getHost());
        host.setPadding(12, 12, 12, 12);
        externalWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                return !"https".equals(scheme) && !"http".equals(scheme);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                Uri current = Uri.parse(url);
                host.setText(current.getHost());
            }
        });
        externalWebView.setWebChromeClient(new WebChromeClient());
        Button close = new Button(this);
        close.setText("← Forma dön");
        close.setOnClickListener(v -> closeExternal());
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.addView(close);
        toolbar.addView(host);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.addView(toolbar);
        layout.addView(externalWebView, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(createInsetRoot(layout));
        externalWebView.loadUrl(uri.toString());
    }

    private FrameLayout createInsetRoot(View content) {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(android.graphics.Color.rgb(11, 15, 25));
        root.addView(content, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets systemBars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                );
                view.setPadding(
                        systemBars.left,
                        systemBars.top,
                        systemBars.right,
                        systemBars.bottom
                );
                return insets;
            });
        }
        return root;
    }

    private void closeExternal() {
        if (externalWebView == null) return;
        externalWebView.stopLoading();
        externalWebView.destroy();
        externalWebView = null;
        setContentView(mainContentRoot);
        if (Build.VERSION.SDK_INT >= 30) mainContentRoot.requestApplyInsets();
    }

    public final class BackupBridge {
        @JavascriptInterface
        public void exportBackup(String data) {
            runOnUiThread(() -> {
                if (pendingBackup != null || data == null || data.length() > 5_000_000) {
                    android.widget.Toast.makeText(MainActivity.this, "Yedek oluşturulamadı", android.widget.Toast.LENGTH_LONG).show();
                    return;
                }
                pendingBackup = data;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, "FitCrew-yedek.json");
                try {
                    startActivityForResult(intent, EXPORT_BACKUP);
                } catch (android.content.ActivityNotFoundException e) {
                    pendingBackup = null;
                    android.widget.Toast.makeText(MainActivity.this, "Dosya kaydedici bulunamadı", android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    public final class PhotoViewerBridge {
        @JavascriptInterface
        public void setPhotoViewerOpen(boolean open) {
            profilePhotoViewerOpen = open;
        }
    }

    private static final int REQUEST_APPROXIMATE_LOCATION = 103;

    public final class LocationBridge {
        @JavascriptInterface
        public void requestApproximateLocation(int callbackId) {
            if (callbackId < 1 || callbackId > 2_000_000_000) return;
            runOnUiThread(() -> {
                if (pendingLocationCallbackId != 0) {
                    respondLocation(callbackId, null, null, "Başka bir konum isteği sürüyor.");
                    return;
                }
                pendingLocationCallbackId = callbackId;
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(
                            new String[]{Manifest.permission.ACCESS_COARSE_LOCATION},
                            REQUEST_APPROXIMATE_LOCATION
                    );
                } else {
                    requestOneLocation();
                }
            });
        }

        @JavascriptInterface
        public void cancelApproximateLocation(int callbackId) {
            runOnUiThread(() -> clearPendingLocation(callbackId));
        }
    }

    private void requestOneLocation() {
        if (pendingLocationCallbackId == 0) return;
        final int callbackId = pendingLocationCallbackId;
        try {
            LocationManager manager = (LocationManager) getSystemService(LOCATION_SERVICE);
            Criteria criteria = new Criteria();
            criteria.setAccuracy(Criteria.ACCURACY_COARSE);
            String provider = manager == null ? null : manager.getBestProvider(criteria, true);
            if (provider == null) {
                respondLocation(callbackId, null, null, "Konum sağlayıcısı kapalı. Cihaz konumunu açın.");
                return;
            }
            LocationListener listener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    double latitude = Math.round(location.getLatitude() * 100.0) / 100.0;
                    double longitude = Math.round(location.getLongitude() * 100.0) / 100.0;
                    respondLocation(callbackId, latitude, longitude, null);
                }

                @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
                @Override public void onProviderEnabled(String provider) { }
                @Override public void onProviderDisabled(String provider) {
                    respondLocation(callbackId, null, null, "Konum sağlayıcısı kapatıldı.");
                }
            };
            pendingLocationManager = manager;
            pendingLocationListener = listener;
            manager.requestSingleUpdate(provider, listener, Looper.getMainLooper());
            pendingLocationTimeout = () -> respondLocation(
                    callbackId, null, null, "Konum alınamadı. Cihaz konumunu kontrol edip tekrar deneyin."
            );
            mainHandler.postDelayed(pendingLocationTimeout, 40_000);
        } catch (SecurityException e) {
            respondLocation(callbackId, null, null, "Konum izni verilmedi.");
        } catch (RuntimeException e) {
            respondLocation(callbackId, null, null, "Konum alınamadı. Tekrar deneyin.");
        }
    }

    private void respondLocation(int callbackId, Double latitude, Double longitude, String error) {
        if (callbackId < 1 || callbackId > 2_000_000_000) return;
        clearPendingLocation(callbackId);
        JSONObject result = new JSONObject();
        try {
            if (error != null) {
                result.put("error", error);
            } else {
                result.put("latitude", latitude);
                result.put("longitude", longitude);
            }
        } catch (org.json.JSONException e) {
            return;
        }
        String script = "window.fitRehberLocationResponse(" + callbackId + "," + result + ")";
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(script, null);
        });
    }

    private void clearPendingLocation(int callbackId) {
        if (pendingLocationCallbackId != callbackId) return;
        pendingLocationCallbackId = 0;
        if (pendingLocationTimeout != null) mainHandler.removeCallbacks(pendingLocationTimeout);
        pendingLocationTimeout = null;
        if (pendingLocationManager != null && pendingLocationListener != null) {
            try {
                pendingLocationManager.removeUpdates(pendingLocationListener);
            } catch (SecurityException e) {
                android.util.Log.w("FitRehber", "Konum isteği temizlenemedi", e);
            }
        }
        pendingLocationManager = null;
        pendingLocationListener = null;
    }

    public final class SupabaseBridge {
        @JavascriptInterface
        public String config() {
            JSONObject config = new JSONObject();
            try {
                config.put("url", SUPABASE_URL);
                config.put("publishableKey", SUPABASE_PUBLISHABLE_KEY);
            } catch (org.json.JSONException e) {
                return "{}";
            }
            return config.toString();
        }

        @JavascriptInterface
        public void request(int callbackId, String method, String path, String accessToken,
                            String body, String contentType, boolean base64Body,
                            boolean upsert, String prefer) {
            if (callbackId < 1 || callbackId > 2_000_000_000 ||
                    !("GET".equals(method) || "POST".equals(method) || "DELETE".equals(method)) ||
                    path == null || path.length() > 4096 || path.contains("..") ||
                    path.contains("//") || path.contains("\r") || path.contains("\n") ||
                    !(path.startsWith("/auth/v1/") || path.startsWith("/rest/v1/") ||
                            path.startsWith("/storage/v1/")) ||
                    body != null && body.length() > 8_000_000) {
                respond(callbackId, 0, "Invalid request");
                return;
            }
            cloudRequests.execute(() -> {
                HttpURLConnection connection = null;
                int status = 0;
                String response = "";
                try {
                    connection = (HttpURLConnection) new URL(SUPABASE_URL + path).openConnection();
                    connection.setRequestMethod(method);
                    connection.setConnectTimeout(12_000);
                    connection.setReadTimeout(20_000);
                    connection.setRequestProperty("apikey", SUPABASE_PUBLISHABLE_KEY);
                    if (accessToken != null && !accessToken.isEmpty()) {
                        connection.setRequestProperty("Authorization", "Bearer " + accessToken);
                    }
                    if (contentType != null && !contentType.isEmpty()) {
                        connection.setRequestProperty("Content-Type", contentType);
                    }
                    if (upsert) connection.setRequestProperty("x-upsert", "true");
                    if (prefer != null && !prefer.isEmpty() && prefer.length() < 128) {
                        connection.setRequestProperty("Prefer", prefer);
                    }
                    if (body != null && !body.isEmpty()) {
                        connection.setDoOutput(true);
                        byte[] bytes = base64Body
                                ? Base64.decode(body, Base64.DEFAULT)
                                : body.getBytes(StandardCharsets.UTF_8);
                        try (OutputStream out = connection.getOutputStream()) {
                            out.write(bytes);
                        }
                    }
                    status = connection.getResponseCode();
                    InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                    if (stream != null) {
                        try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                            byte[] buffer = new byte[8192];
                            int count;
                            while ((count = input.read(buffer)) != -1) {
                                output.write(buffer, 0, count);
                                if (output.size() > 2_000_000) throw new java.io.IOException("Response too large");
                            }
                            response = output.toString(StandardCharsets.UTF_8.name());
                        }
                    }
                } catch (Exception e) {
                    response = "{\"message\":\"Supabase bağlantısı başarısız\"}";
                } finally {
                    if (connection != null) connection.disconnect();
                }
                respond(callbackId, status, response);
            });
        }

        private void respond(int callbackId, int status, String body) {
            if (callbackId < 1 || callbackId > 2_000_000_000) return;
            String result = "{\"status\":" + status + ",\"body\":" + JSONObject.quote(body == null ? "" : body) + "}";
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript("window.fitRehberCloudResponse(" + callbackId + "," + JSONObject.quote(result) + ")", null);
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == IMPORT_BACKUP && fileCallback != null) {
            Uri[] result = resultCode == RESULT_OK && data != null && data.getData() != null
                    ? new Uri[]{data.getData()} : null;
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        } else if (requestCode == EXPORT_BACKUP) {
            String backup = pendingBackup;
            pendingBackup = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || backup == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out == null) throw new java.io.IOException("No output stream");
                out.write(backup.getBytes(StandardCharsets.UTF_8));
                android.widget.Toast.makeText(this, "Yedek kaydedildi", android.widget.Toast.LENGTH_LONG).show();
            } catch (java.io.IOException | SecurityException e) {
                android.widget.Toast.makeText(this, "Yedek kaydedilemedi", android.widget.Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_APPROXIMATE_LOCATION || pendingLocationCallbackId == 0) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            requestOneLocation();
        } else {
            respondLocation(pendingLocationCallbackId, null, null, "Yakındakiler için yaklaşık konum izni gerekli.");
        }
    }

    @Override
    public void onBackPressed() {
        if (externalWebView != null) {
            if (externalWebView.canGoBack()) externalWebView.goBack();
            else closeExternal();
        } else if (profilePhotoViewerOpen && webView != null) {
            profilePhotoViewerOpen = false;
            webView.evaluateJavascript(
                    "window.fitRehberClosePhotoViewer && window.fitRehberClosePhotoViewer()",
                    null
            );
        } else if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (externalWebView != null) {
            externalWebView.destroy();
            externalWebView = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        cloudRequests.shutdownNow();
        super.onDestroy();
    }
}

package com.fitrehber.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private WebView webView;
    private WebView externalWebView;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingBackup;
    private static final int EXPORT_BACKUP = 101;
    private static final int IMPORT_BACKUP = 102;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        webView.setWebViewClient(new WebViewClient() {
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
                intent.setType("application/json");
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
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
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
        setContentView(layout);
        externalWebView.loadUrl(uri.toString());
    }

    private void closeExternal() {
        if (externalWebView == null) return;
        externalWebView.stopLoading();
        externalWebView.destroy();
        externalWebView = null;
        setContentView(webView);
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
                intent.putExtra(Intent.EXTRA_TITLE, "FitRehber-yedek.json");
                try {
                    startActivityForResult(intent, EXPORT_BACKUP);
                } catch (android.content.ActivityNotFoundException e) {
                    pendingBackup = null;
                    android.widget.Toast.makeText(MainActivity.this, "Dosya kaydedici bulunamadı", android.widget.Toast.LENGTH_LONG).show();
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
    public void onBackPressed() {
        if (externalWebView != null) {
            if (externalWebView.canGoBack()) externalWebView.goBack();
            else closeExternal();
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
        super.onDestroy();
    }
}

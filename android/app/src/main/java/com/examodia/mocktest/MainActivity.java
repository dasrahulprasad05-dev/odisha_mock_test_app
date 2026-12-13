package com.examodia.mocktest;

import android.app.DownloadManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_INSTALL_UNKNOWN_APPS = 4091;
    private volatile boolean isUpdatingApk = false;
    private volatile String updateState = "idle";
    private volatile int updateProgress = 0;
    private volatile String updateMessage = "";
    private File pendingInstallApk = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep system status bar, punch-hole/cutout, and bottom navigation bar separated
        // from WebView content on Android 15+ (targetSdk 35) edge-to-edge devices.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        getWindow().setStatusBarColor(Color.parseColor("#FFFFFF"));
        getWindow().setNavigationBarColor(Color.parseColor("#FFFFFF"));
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        View root = findViewById(android.R.id.content);
        if (root != null) {
            root.setBackgroundColor(Color.parseColor("#FFFFFF"));
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                                | WindowInsetsCompat.Type.displayCutout()
                                | WindowInsetsCompat.Type.ime()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(root);
        }

        WebView bridgeWebView = getBridge() != null ? getBridge().getWebView() : null;
        if (bridgeWebView != null) {
            bridgeWebView.addJavascriptInterface(new ExamOdiaBridge(), "ExamOdiaAndroid");
            bridgeWebView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
                if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                    return;
                }
                try {
                    String guessedName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    String safeName = sanitizeFileName(guessedName, "ExamOdia-Download.png");
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimetype);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        req.addRequestHeader("Cookie", cookies);
                    }
                    if (userAgent != null && !userAgent.isEmpty()) {
                        req.addRequestHeader("User-Agent", userAgent);
                    }
                    req.setTitle(safeName);
                    req.setDescription("Downloading from Exam Odia");
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName);
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(this, "Downloading " + safeName + "...", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception ignored) {
                    Toast.makeText(this, "Download could not start.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        if (savedInstanceState == null) {
            handleAppDeepLink(getIntent());
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleAppDeepLink(intent);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_INSTALL_UNKNOWN_APPS && pendingInstallApk != null) {
            File apkFile = pendingInstallApk;
            pendingInstallApk = null;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                launchApkInstaller(apkFile);
            } else {
                isUpdatingApk = false;
                updateState = "error";
                updateMessage = "Allow 'Install unknown apps' for Exam Odia in Settings, then tap Update again.";
            }
        }
    }

    private void launchApkInstallerOrRequestPermission(File apkFile) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingInstallApk = apkFile;
            updateState = "permission";
            updateProgress = 100;
            updateMessage = "Enable 'Allow from this source' once, then return to install.";
            try {
                Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())
                );
                startActivityForResult(permIntent, REQ_INSTALL_UNKNOWN_APPS);
            } catch (Exception ignored) {
                isUpdatingApk = false;
                updateState = "error";
                updateMessage = "Open Android Settings -> Install unknown apps -> Allow Exam Odia.";
            }
            return;
        }
        launchApkInstaller(apkFile);
    }

    private void launchApkInstaller(File apkFile) {
        try {
            Uri apkUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(installIntent);
            isUpdatingApk = false;
            updateState = "installing";
            updateProgress = 100;
            updateMessage = "Installer opened. Tap Install to finish updating.";
        } catch (Exception ignored) {
            isUpdatingApk = false;
            updateState = "error";
            updateMessage = "Could not open Android package installer.";
        }
    }

    private void handleAppDeepLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri data = intent.getData();
        if (data == null || !"https".equalsIgnoreCase(data.getScheme())) {
            return;
        }
        String host = data.getHost();
        if (host == null || (!"www.examodia.online".equalsIgnoreCase(host) && !"examodia.online".equalsIgnoreCase(host))) {
            return;
        }
        String safeUrl = data.buildUpon().scheme("https").authority("www.examodia.online").build().toString();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.post(() -> webView.loadUrl(safeUrl));
        }
    }

    private static String sanitizeFileName(String rawName, String fallback) {
        if (rawName == null) {
            return fallback;
        }
        String cleaned = rawName.trim().replaceAll("[^A-Za-z0-9._-]", "_");
        return cleaned.isEmpty() ? fallback : cleaned;
    }

    private final class ExamOdiaBridge {
        @JavascriptInterface
        public int getVersionCode() {
            try {
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                return (int) PackageInfoCompat.getLongVersionCode(pInfo);
            } catch (Exception ignored) {
                return 0;
            }
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                return pInfo.versionName != null ? pInfo.versionName : "";
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public String getUpdateStatus() {
            String safeMsg = updateMessage
                    .replace("\\", "\\\\")
                    .replace("\"", "\\\"");
            return "{\"state\":\"" + updateState + "\",\"progress\":" + updateProgress + ",\"message\":\"" + safeMsg + "\"}";
        }

        @JavascriptInterface
        public boolean installApkUpdate(String rawUrl) {
            String targetUrl = (rawUrl != null && !rawUrl.trim().isEmpty())
                    ? rawUrl.trim()
                    : "https://www.examodia.online/downloads/ExamOdia.apk";
            Uri parsed = Uri.parse(targetUrl);
            String scheme = parsed.getScheme();
            String host = parsed.getHost();
            if (!"https".equalsIgnoreCase(scheme) || host == null
                    || (!"www.examodia.online".equalsIgnoreCase(host) && !"examodia.online".equalsIgnoreCase(host))) {
                updateState = "error";
                updateMessage = "Invalid update download URL.";
                return false;
            }
            if (isUpdatingApk) {
                return true;
            }
            isUpdatingApk = true;
            updateState = "downloading";
            updateProgress = 0;
            updateMessage = "Starting download...";

            new Thread(() -> {
                HttpURLConnection conn = null;
                File tmpFile = new File(getCacheDir(), "ExamOdia-update.apk.tmp");
                File outFile = new File(getCacheDir(), "ExamOdia-update.apk");
                try {
                    String currentUrl = targetUrl;
                    for (int hops = 0; hops < 5; hops++) {
                        conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(30000);
                        int code = conn.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String location = conn.getHeaderField("Location");
                            conn.disconnect();
                            if (location == null || location.isEmpty()) {
                                throw new IllegalStateException("Empty redirect location");
                            }
                            Uri redir = Uri.parse(location);
                            if (redir.getHost() == null) {
                                location = new URL(new URL(currentUrl), location).toString();
                                redir = Uri.parse(location);
                            }
                            if (!"https".equalsIgnoreCase(redir.getScheme())) {
                                throw new SecurityException("Insecure redirect blocked");
                            }
                            currentUrl = location;
                            continue;
                        }
                        break;
                    }
                    if (conn == null || conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                        throw new IllegalStateException("Download failed");
                    }
                    long total = conn.getContentLengthLong();
                    try (InputStream in = conn.getInputStream();
                         FileOutputStream out = new FileOutputStream(tmpFile)) {
                        byte[] buf = new byte[16384];
                        long readTotal = 0;
                        int n;
                        while ((n = in.read(buf)) != -1) {
                            out.write(buf, 0, n);
                            readTotal += n;
                            if (total > 0) {
                                updateProgress = (int) Math.min(99, (readTotal * 100L) / total);
                            }
                        }
                        out.flush();
                    }
                    if (outFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        outFile.delete();
                    }
                    if (!tmpFile.renameTo(outFile)) {
                        throw new IllegalStateException("Could not save APK file");
                    }
                    runOnUiThread(() -> launchApkInstallerOrRequestPermission(outFile));
                } catch (Exception ignored) {
                    isUpdatingApk = false;
                    updateState = "error";
                    updateMessage = "Download failed. Check your internet and try again.";
                } finally {
                    if (conn != null) {
                        conn.disconnect();
                    }
                }
            }).start();
            return true;
        }

        @JavascriptInterface
        public boolean saveBase64Image(String dataUrl, String rawFileName) {
            if (dataUrl == null || dataUrl.isEmpty()) {
                return false;
            }
            try {
                String base64Part = dataUrl;
                int commaIdx = dataUrl.indexOf(',');
                if (commaIdx >= 0) {
                    base64Part = dataUrl.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(base64Part, Base64.DEFAULT);
                if (bytes == null || bytes.length == 0) {
                    return false;
                }
                String fileName = sanitizeFileName(rawFileName, "ExamOdia-UPI-QR.png");

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ExamOdia");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);

                    Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return false;
                    }
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) {
                            return false;
                        }
                        out.write(bytes);
                    }
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContentResolver().update(uri, values, null, null);
                } else {
                    File dir = new File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                            "ExamOdia"
                    );
                    if (!dir.exists() && !dir.mkdirs()) {
                        return false;
                    }
                    File outFile = new File(dir, fileName);
                    try (FileOutputStream out = new FileOutputStream(outFile)) {
                        out.write(bytes);
                    }
                    MediaScannerConnection.scanFile(
                            MainActivity.this,
                            new String[]{outFile.getAbsolutePath()},
                            new String[]{"image/png"},
                            null
                    );
                }

                runOnUiThread(() ->
                        Toast.makeText(
                                MainActivity.this,
                                "QR saved to Gallery (Pictures/ExamOdia)",
                                Toast.LENGTH_LONG
                        ).show()
                );
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }
}

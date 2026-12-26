package io.github.toukir048.khelaghor;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Shows the Khelaghor site full screen. Pictures, models and sounds come from the app itself; with no internet, everything does. */
public class Main extends Activity {
  static final String HOST = "toukir048.github.io", ROOT = "/khelaghor/", HOME = "https://" + HOST + ROOT;
  static final int FILE = 1, MIC = 2;
  WebView web;
  ValueCallback<Uri[]> chooser;
  PermissionRequest asking;
  long backAt;
  volatile boolean offline;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) try {      // draw beside the camera notch too
      WindowManager.LayoutParams p = getWindow().getAttributes();
      p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1);
      getWindow().setAttributes(p);
    } catch (Exception e) { /* keep the default */ }
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(43, 15, 51));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setTextZoom(100);
    web.setWebViewClient(new Pages());
    web.setWebChromeClient(new Chrome());
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String agent, String about, String type, long size) { say("To save this file, open the site in Chrome."); }
    });
    setContentView(web);
    offline = !online();
    open();
  }

  /** Always asks the site for its newest page, so an old saved copy is never played. */
  void open() {
    Map<String, String> h = new HashMap<String, String>();
    h.put("Cache-Control", "no-cache");
    h.put("Pragma", "no-cache");
    web.loadUrl(HOME, h);
  }

  boolean online() {
    ConnectivityManager c = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
    NetworkInfo n = c == null ? null : c.getActiveNetworkInfo();
    return n != null && n.isConnected();
  }

  void say(String text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }

  void full() {
    web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  static String type(String path) {
    String e = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    switch (e) {
      case "html": return "text/html";
      case "js": return "application/javascript";
      case "css": return "text/css";
      case "json": return "application/json";
      case "webmanifest": return "application/manifest+json";
      case "webp": return "image/webp";
      case "png": return "image/png";
      case "mp3": return "audio/mpeg";
      case "glb": return "model/gltf-binary";
      default: return "application/octet-stream";
    }
  }

  class Pages extends WebViewClient {
    @Override @SuppressWarnings("deprecation") public boolean shouldOverrideUrlLoading(WebView v, String url) {
      Uri u = Uri.parse(url);
      if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(ROOT)) return false;
      try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { say("No app can open this link."); }
      return true;
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      String path = u.getPath();
      if (!"GET".equals(r.getMethod()) || !HOST.equals(u.getHost()) || path == null || !path.startsWith(ROOT)) return null;
      String file = path.substring(ROOT.length());
      if (file.isEmpty()) file = "index.html";
      // The big files carry a version. Only the version packed in the app is served from it.
      String q = u.getQuery() == null ? "" : u.getQuery();
      boolean packed = file.startsWith("textures/") && q.equals(Packed.TEXTURES) || file.startsWith("audio/") && q.equals(Packed.AUDIO) || file.startsWith("models/") && q.equals(file.endsWith(".json") ? Packed.MOVES : Packed.MODELS);
      if (!packed && !offline) return null;
      try {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-cache");
        String t = type(file);
        WebResourceResponse a = new WebResourceResponse(t, t.startsWith("text/") || t.contains("json") || t.contains("javascript") ? "utf-8" : null, getAssets().open("www/" + file));
        a.setResponseHeaders(h);
        return a;
      } catch (IOException e) { return null; }
    }

    @Override public void onReceivedError(final WebView v, WebResourceRequest r, WebResourceError e) {
      if (r.isForMainFrame() && !offline) { offline = true; v.post(new Runnable() { @Override public void run() { v.loadUrl(HOME); } }); }
    }
  }

  class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
      if (chooser != null) chooser.onReceiveValue(null);
      chooser = done;
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
      try { startActivityForResult(Intent.createChooser(i, "Choose a file"), FILE); } catch (ActivityNotFoundException e) { chooser = null; return false; }
      return true;
    }

    @Override public void onPermissionRequest(final PermissionRequest r) {
      runOnUiThread(new Runnable() { @Override public void run() {
        boolean mic = false;
        for (String s : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(s)) mic = true;
        if (!mic || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfMic()) r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        else { asking = r; if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MIC); }
      } });
    }
  }

  boolean checkSelfMic() { return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }

  @Override public void onRequestPermissionsResult(int code, String[] names, int[] got) {
    if (code != MIC || asking == null) return;
    if (checkSelfMic()) asking.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); else asking.deny();
    asking = null;
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code != FILE || chooser == null) return;
    chooser.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
    chooser = null;
  }

  @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) full(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); full(); }
  @Override protected void onPause() { web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  /** Back opens the menu of a running match; twice leaves the app. */
  @Override public void onBackPressed() {
    long t = System.currentTimeMillis();
    if (t - backAt < 2000) { finish(); return; }
    backAt = t;
    web.evaluateJavascript("(function(){var e=new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true});document.body.dispatchEvent(e)})()", null);
    say("Press back again to leave.");
  }
}

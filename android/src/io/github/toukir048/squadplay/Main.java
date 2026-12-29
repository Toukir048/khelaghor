package io.github.toukir048.squadplay;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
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
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shows the SquadPlay site full screen. Pictures, models and sounds come from the app itself; with no internet, everything does. */
public class Main extends Activity {
  private TextToSpeech speech; private volatile boolean speechReady;
  static final String HOST = "toukir048.github.io", ROOT = "/squadplay/", HOME = "https://" + HOST + ROOT;
  static final int FILE = 1, MIC = 2;
  WebView web;
  ValueCallback<Uri[]> chooser;
  PermissionRequest asking;
  long backAt;
  volatile boolean offline;
  volatile boolean updating;
  static Main live;
  String login = "";
  int held;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    live = this;
    turn(false);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) try {      // draw beside the camera notch too
      WindowManager.LayoutParams p = getWindow().getAttributes();
      p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1);
      getWindow().setAttributes(p);
    } catch (Exception e) { /* keep the default */ }
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(85, 192, 208));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Phone(), "SquadPhone");
    try { speech = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() { @Override public void onInit(int s) { speechReady = s == TextToSpeech.SUCCESS; } }); } catch (Exception e) { speech = null; }
    web.setWebViewClient(new Pages());
    web.setWebChromeClient(new Chrome());
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String agent, String about, String type, long size) { say("To save this file, open the site in Chrome."); }
    });
    setContentView(web);
    pack();
    backKey();
    offline = !online();
    if (state == null) signed(getIntent());
    open();
  }

  /** Back from the Google login in the browser: the page fetches the pass with SquadPhone.login(), and only takes it when it asked for one. */
  boolean signed(Intent i) {
    Uri u = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : i.getData();
    if (u == null || !"squadplay".equals(u.getScheme()) || !u.isHierarchical()) return false;
    String t = u.getQueryParameter("t");
    if (t == null || !t.matches("[A-Za-z0-9._-]{20,4000}")) return false;
    synchronized (this) { login = t; }
    return true;
  }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (signed(i)) web.evaluateJavascript("window.onGoogle&&onGoogle()", null);
  }

  /** Always asks the site for its newest page, so an old saved copy is never played. */
  void open() {
    Map<String, String> h = new HashMap<String, String>();
    h.put("Cache-Control", "no-cache");
    h.put("Pragma", "no-cache");
    web.loadUrl(HOME, h);
  }

  /** The files that lie in the app with exactly the version that the site asks for are read from the app. */
  final Set<String> packed = new HashSet<String>();
  String version = "";
  String read(String file) throws IOException {
    InputStream in = getAssets().open("www/" + file);
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] part = new byte[16384];
    int k;
    while ((k = in.read(part)) > 0) out.write(part, 0, k);
    in.close();
    return out.toString("UTF-8");
  }
  void pack() {
    try {
      Matcher m = Pattern.compile("\"((?:textures|models|audio|js/vendor)/[^\"]+)\"").matcher(read("js/packs.js"));
      while (m.find()) packed.add(m.group(1));
      m = Pattern.compile("js/app\\.js\\?v=(\\d+)").matcher(read("index.html"));
      if (m.find()) version = "v=" + m.group(1);
    } catch (IOException e) { /* then everything comes from the site */ }
  }

  /** From Android 16 on, the back gesture comes through a callback instead of onBackPressed. */
  void backKey() {
    if (Build.VERSION.SDK_INT < 36) return;
    try {
      final Class<?> type = Class.forName("android.window.OnBackInvokedCallback");
      Object call = Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] { type }, new InvocationHandler() {
        @Override public Object invoke(Object self, Method m, Object[] a) {
          if ("onBackInvoked".equals(m.getName())) { onBackPressed(); return null; }
          if ("equals".equals(m.getName())) return self == a[0];
          if ("hashCode".equals(m.getName())) return System.identityHashCode(self);
          return "toString".equals(m.getName()) ? "back" : null;
        }
      });
      Object to = Activity.class.getMethod("getOnBackInvokedDispatcher").invoke(this);
      Class.forName("android.window.OnBackInvokedDispatcher").getMethod("registerOnBackInvokedCallback", int.class, type).invoke(to, 0, call);
    } catch (Exception e) { /* the system's own way back stays */ }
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

  /** Sideways for a match, upright for the list of games. Once a match lies sideways it stays on that side, however the phone is tilted. */
  void turn(final boolean side) {
    final int n = ++held;
    if (!side) { setRequestedOrientation(getResources().getConfiguration().smallestScreenWidthDp >= 600 ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT); return; }
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
    getWindow().getDecorView().postDelayed(new Runnable() { @Override public void run() {
      if (n == held && getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LOCKED);
    } }, 1500);
  }

  /** The fastest the screen can go at the size it has now. */
  int rate() {
    Display d = getWindowManager().getDefaultDisplay(); float top = d.getRefreshRate();
    if (Build.VERSION.SDK_INT >= 23) { Display.Mode now = d.getMode(); for (Display.Mode m : d.getSupportedModes()) if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight()) top = Math.max(top, m.getRefreshRate()); }
    return Math.round(top);
  }

  /** Asks the screen for the slowest mode that still shows this many pictures a second. */
  void frames(int fps) {
    if (Build.VERSION.SDK_INT < 23) return; Display d = getWindowManager().getDefaultDisplay(); Display.Mode now = d.getMode(), best = null, top = now;
    for (Display.Mode m : d.getSupportedModes()) {
      if (m.getPhysicalWidth() != now.getPhysicalWidth() || m.getPhysicalHeight() != now.getPhysicalHeight()) continue;
      if (m.getRefreshRate() > top.getRefreshRate()) top = m;
      if (m.getRefreshRate() >= Math.max(60, fps) - 1.5f && (best == null || m.getRefreshRate() < best.getRefreshRate())) best = m;
    }
    WindowManager.LayoutParams p = getWindow().getAttributes(); p.preferredDisplayModeId = (best == null ? top : best).getModeId(); getWindow().setAttributes(p);
  }

  /** What the page may ask of the app. */
  class Phone {
    @JavascriptInterface public int version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (PackageManager.NameNotFoundException e) { return 0; } }
    @JavascriptInterface public String name() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (PackageManager.NameNotFoundException e) { return ""; } }
    @JavascriptInterface public void turn(final String how) { runOnUiThread(new Runnable() { @Override public void run() { Main.this.turn("side".equals(how)); } }); }
    @JavascriptInterface public int rate() { return Main.this.rate(); }
    @JavascriptInterface public void frames(final int fps) { runOnUiThread(new Runnable() { @Override public void run() { Main.this.frames(fps); } }); }
    @JavascriptInterface public void update() { runOnUiThread(new Runnable() { @Override public void run() { Updater.go(Main.this); } }); }
    @JavascriptInterface public String login() { synchronized (Main.this) { String t = login; login = ""; return t; } }
    /** The phone's own voice, for the directions of the driving game. */
    @JavascriptInterface public boolean speaks(String lang) { try { return speech != null && speechReady && speech.isLanguageAvailable(new Locale(lang)) >= 0; } catch (Exception e) { return false; } }
    @JavascriptInterface public void speak(String text, String lang) { try { if (speech == null || !speechReady || text == null || text.length() > 300) return; speech.setLanguage("bn".equals(lang) ? new Locale("bn", "BD") : Locale.US); speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, "way"); } catch (Exception e) { /* no voice on this phone */ } }
    @JavascriptInterface public void hush() { try { if (speech != null) speech.stop(); } catch (Exception e) { /* nothing to stop */ } }
    /** Where this copy came from: play or site. */
    @JavascriptInterface public String store() { return Updater.STORE; }
  }

  void tell(final String state, final int n) {
    runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript("window.onAppUpdate&&onAppUpdate('" + state + "'," + n + ")", null); } });
  }

  static String type(String path) {
    String e = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    switch (e) {
      case "html": return "text/html";
      case "js": return "application/javascript";
      case "css": return "text/css";
      case "json": return "application/json";
      case "webmanifest": return "application/manifest+json";
      case "svg": return "image/svg+xml";
      case "woff2": return "font/woff2";
      case "jpg": return "image/jpeg";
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
      String q = u.getQuery();
      boolean here = packed.contains(q == null ? file : file + "?" + q) || !version.isEmpty() && version.equals(q) && (file.startsWith("js/") || file.endsWith(".css")) || file.startsWith("img/") || file.startsWith("fonts/");
      if (!here && !offline) return null;
      try {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-cache");
        String t = type(file);
        WebResourceResponse a = new WebResourceResponse(t, t.startsWith("text/") || t.contains("json") || t.contains("javascript") || t.contains("svg") ? "utf-8" : null, getAssets().open("www/" + file));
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
  @Override protected void onPause() { if (speech != null) speech.stop(); web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { if (live == this) live = null; if (speech != null) speech.shutdown(); web.destroy(); super.onDestroy(); }

  /** Back opens the menu of a running match or returns to the list of games; twice on the list leaves the app. */
  @Override public void onBackPressed() {
    String at = web.getUrl();
    if (at != null && at.split("[?#]")[0].endsWith(".html") && web.canGoBack()) { web.goBack(); return; }
    web.evaluateJavascript("window.goBack?goBack():false", new ValueCallback<String>() { @Override public void onReceiveValue(String done) {
      if ("true".equals(done)) return;
      long t = System.currentTimeMillis();
      if (t - backAt < 2000) { finish(); return; }
      backAt = t;
      say("Press back again to leave.");
    } });
  }
}

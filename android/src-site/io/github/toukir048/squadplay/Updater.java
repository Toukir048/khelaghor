package io.github.toukir048.squadplay;

import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Fetches the new version from the site and hands it to Android, which checks that it is signed with the same key and asks before installing. */
class Updater implements Runnable {
  static final String STORE = "site";
  final Main app;
  Updater(Main m) { app = m; }
  static void go(Main m) { if (m.updating) return; m.updating = true; new Thread(new Updater(m)).start(); }
    @Override public void run() {
      PackageInstaller.Session s = null;
      HttpURLConnection c = null;
      try {
        c = (HttpURLConnection) new URL(Main.HOME + "app/SquadPlay.apk?t=" + System.currentTimeMillis()).openConnection();
        c.setUseCaches(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Accept-Encoding", "identity");
        if (c.getResponseCode() != 200) throw new IOException("no file");
        long all = c.getContentLength(), got = 0;
        PackageInstaller p = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams o = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        o.setAppPackageName(app.getPackageName());
        int id = p.createSession(o);
        s = p.openSession(id);
        InputStream in = c.getInputStream();
        OutputStream out = s.openWrite("squadplay", 0, all);
        byte[] part = new byte[65536];
        int k, shown = -1;
        while ((k = in.read(part)) > 0) {
          out.write(part, 0, k);
          got += k;
          int pc = all > 0 ? (int) (got * 100 / all) : 0;
          if (pc != shown) { shown = pc; app.tell("load", pc); }
        }
        if (all > 0 && got != all) throw new IOException("cut off");
        s.fsync(out);
        out.close();
        in.close();
        Intent done = new Intent(app, Installed.class);
        s.commit(PendingIntent.getBroadcast(app, id, done, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 1 << 25 : 0)).getIntentSender());
        s.close();
      } catch (Exception e) {
        if (s != null) try { s.abandon(); } catch (Exception f) { /* already closed */ }
        app.tell("fail", 0);
      } finally { if (c != null) c.disconnect(); app.updating = false; }
    }
  }

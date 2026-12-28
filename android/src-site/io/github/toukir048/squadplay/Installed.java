package io.github.toukir048.squadplay;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Android's answer about an update: it wants to ask the player, it was stopped, or it failed. */
public class Installed extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
    Main m = Main.live;
    if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
      if (ask == null || m == null) return;
      m.tell("ask", 0);
      m.startActivity(ask);
    } else if (s != PackageInstaller.STATUS_SUCCESS && m != null) m.tell(s == PackageInstaller.STATUS_FAILURE_ABORTED ? "stop" : "fail", 0);
  }
}

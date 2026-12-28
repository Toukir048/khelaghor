package io.github.toukir048.squadplay;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

/** Google Play brings new versions by itself; this opens the store page. */
class Updater {
  static final String STORE = "play";
  static void go(Main m) {
    try { m.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + m.getPackageName()))); }
    catch (ActivityNotFoundException e) { m.say("Open Google Play to update."); }
  }
}

package app.espejo.phone;

import static android.Manifest.permission.POST_NOTIFICATIONS;

import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;

import org.json.JSONException;

/** window.EspejoPhone: what the page asks of the phone. These run on a thread of their own. */
final class PhoneBridge {
    private final MainActivity activity;

    PhoneBridge(MainActivity activity) {
        this.activity = activity;
    }

    /** "on", "off" if somebody said no, or "ask". */
    @JavascriptInterface
    public String reminders() {
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return Reminders.refused(activity) || activity.shouldShowRequestPermissionRationale(POST_NOTIFICATIONS) ? "off" : "ask";
        }
        return Reminders.visible(activity) ? "on" : "off";
    }

    /** The answer reaches the page as an event called "reminders". */
    @JavascriptInterface
    public void askReminders() {
        activity.runOnUiThread(activity::askReminders);
    }

    /** Replaces every reminder there was. If something is wrong with the list, the page gets an error and nothing changes. */
    @JavascriptInterface
    public void remind(String json) throws JSONException {
        Reminders.replace(activity, json);
    }

    @JavascriptInterface
    public void share(String text) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, Reminders.cut(text, 20_000));
        // This app takes shared text too, but not from itself.
        Intent sheet = Intent.createChooser(send, null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new ComponentName[] {activity.getComponentName()});
        activity.runOnUiThread(() -> activity.startActivity(sheet));
    }

    @JavascriptInterface
    public String version() throws PackageManager.NameNotFoundException {
        return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
    }
}

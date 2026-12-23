package app.espejo.phone;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/** The app's only screen: a web page that travels inside the app. */
public final class MainActivity extends Activity {
    private FrameLayout frame;
    private WebView web;
    private boolean starting;
    private OnBackInvokedCallback back;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Only a build made with --debug lets a computer look inside the page.
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);

        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        // This is where people practise with strangers: no real password belongs here.
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        web.addJavascriptInterface(new PhoneBridge(this), "EspejoPhone");
        web.setWebViewClient(new AppPages(this));

        frame = new FrameLayout(this);
        frame.addView(web);
        // Since Android 15 a page runs under the bars, the camera and the keyboard unless it
        // is told where they are. Before that, the system kept it clear of them by itself.
        if (Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets taken = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(taken.left, taken.top, taken.right, taken.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);

        if (saved == null || web.restoreState(saved) == null) start(linkIn(getIntent()));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String link = linkIn(intent);
        if (link != null) start(link);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onDestroy() {
        frame.removeView(web);
        web.destroy();
        super.onDestroy();
    }

    /** The team's link that opened the app, if it was one. */
    private String linkIn(Intent intent) {
        // Coming back from the list of recent apps repeats the old intent, link and all.
        boolean again = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        String message = again ? null : TeamLink.messageOf(intent);
        if (message == null) return null;
        String link = TeamLink.findIn(message);
        if (link == null) Toast.makeText(this, R.string.no_link, Toast.LENGTH_LONG).show();
        return link;
    }

    /** Opens the first page. It gets the link after the #, the part that is never sent anywhere. */
    private void start(String link) {
        starting = true;
        // With the same address only the # would change, and an open page would not start again.
        // The number makes it a new one.
        web.loadUrl(link == null ? AppPages.START : AppPages.START + "?" + System.currentTimeMillis() + "#l=" + Uri.encode(link));
    }

    /** The page went somewhere: another address, or another screen of its own. */
    void moved() {
        // What was open before a link arrived is not a place to go back to.
        if (starting) web.clearHistory();
        starting = false;

        // From Android 13 the app asks for the back button only while it needs it. The rest of
        // the time the system closes the app, with its own animation.
        if (Build.VERSION.SDK_INT < 33 || canGoBack() == (back != null)) return;
        OnBackInvokedDispatcher buttons = getOnBackInvokedDispatcher();
        if (back == null) {
            back = this::goBack;
            buttons.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, back);
        } else {
            buttons.unregisterOnBackInvokedCallback(back);
            back = null;
        }
    }

    /** The back button up to Android 12. */
    @Override
    public void onBackPressed() {
        if (canGoBack()) goBack();
        else super.onBackPressed();
    }

    // Not WebView.canGoBack() and goBack(): those pass over every screen that a page opened
    // without being touched. That is how a browser stands up to other people's pages, and
    // these are ours.
    private boolean canGoBack() {
        return web.copyBackForwardList().getCurrentIndex() > 0;
    }

    private void goBack() {
        web.evaluateJavascript("history.back()", null);
    }

    /** Shows Android's own question about notifications, or goes straight on where there is none. */
    void askReminders() {
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        else answered();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        // Android offers to explain only after a real no, not when the question was brushed away.
        if (shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) Reminders.refuse(this);
        answered();
    }

    private void answered() {
        web.evaluateJavascript("dispatchEvent(new CustomEvent('reminders'))", null);
    }
}

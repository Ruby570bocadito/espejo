package app.espejo.phone;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Hands the pages inside the APK to the WebView as if a site had sent them, and decides where
 * a link may go. Google keeps this address for exactly this: it counts as a secure one, and
 * there is nobody behind it.
 */
final class AppPages extends WebViewClient {
    private static final String SITE = "appassets.androidplatform.net";
    static final String START = "https://" + SITE + "/app/";

    // Every name starts with a letter, a number, _ or -. That leaves out "..", hidden files,
    // and whatever somebody writes as %2F.
    private static final Pattern PATH = Pattern.compile("(/[\\w-][\\w.-]*)*/?");

    private final MainActivity activity;
    private final AssetManager assets;
    private final Map<String, String> headers;

    AppPages(MainActivity activity) {
        this.activity = activity;
        assets = activity.getAssets();
        headers = headers(assets);
    }

    /* ---- pages ---- */

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (isOurs(url)) return page(url.getPath());
        // What the page fetches goes out as usual, but no other site ever fills this window.
        return request.isForMainFrame() ? words(403, "Forbidden") : null;
    }

    private WebResourceResponse page(String path) {
        String file = path.endsWith("/") ? path + "index.html" : path;
        if (PATH.matcher(path).matches()) {
            try {
                return answer(200, "OK", typeOf(file), assets.open("public" + file));
            } catch (IOException missing) {
                // The same answer as for a name that is not allowed.
            }
        }
        return words(404, "Not Found");
    }

    private WebResourceResponse words(int status, String reason) {
        return answer(status, reason, "text/plain", new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private WebResourceResponse answer(int status, String reason, String type, InputStream body) {
        String charset = type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null;
        return new WebResourceResponse(type, charset, status, reason, headers, body);
    }

    private static String typeOf(String file) {
        return switch (file.substring(file.lastIndexOf('.') + 1)) {
            case "html" -> "text/html";
            case "css" -> "text/css";
            case "js" -> "text/javascript";
            case "json" -> "application/json";
            case "webmanifest" -> "application/manifest+json";
            case "svg" -> "image/svg+xml";
            case "png" -> "image/png";
            case "woff2" -> "font/woff2";
            case "txt" -> "text/plain";
            default -> "application/octet-stream";
        };
    }

    /**
     * The headers the site sends, from the same file: vercel.json travels with the pages. Only
     * one line changes. The site talks to itself, and this page to its company's server.
     */
    private static Map<String, String> headers(AssetManager assets) {
        try (BufferedReader file = new BufferedReader(new InputStreamReader(assets.open("vercel.json"), StandardCharsets.UTF_8))) {
            JSONArray rules = new JSONObject(file.lines().collect(Collectors.joining())).getJSONArray("headers");
            JSONArray list = rules.getJSONObject(0).getJSONArray("headers");
            Map<String, String> headers = new HashMap<>();
            for (int i = 0; i < list.length(); i++) {
                JSONObject one = list.getJSONObject(i);
                headers.put(one.getString("key"), one.getString("value").replaceFirst("connect-src [^;]*", "connect-src https: http://localhost:* http://127.0.0.1:*"));
            }
            return headers;
        } catch (IOException | JSONException broken) {
            throw new IllegalStateException("The headers in vercel.json are not where they were", broken);
        }
    }

    /* ---- links ---- */

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (isOurs(url)) return false;
        if ("tel".equals(url.getScheme())) open(new Intent(Intent.ACTION_DIAL, url));
        else if ("https".equals(url.getScheme()) && request.hasGesture()) open(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        return true;
    }

    private void open(Intent intent) {
        try {
            activity.startActivity(intent);
        } catch (ActivityNotFoundException nobody) {
            Toast.makeText(activity, R.string.no_app, Toast.LENGTH_LONG).show();
        }
    }

    private static boolean isOurs(Uri url) {
        return "https".equals(url.getScheme()) && SITE.equals(url.getAuthority());
    }

    /* ---- what happens to the page ---- */

    @Override
    public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
        activity.moved();
    }

    // Android may stop the process that draws the page to get its memory back. Without this the
    // whole app would close with it; this way it opens again where it was.
    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        activity.recreate();
        return true;
    }
}

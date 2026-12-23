package app.espejo.phone;

import android.content.Intent;
import android.net.Uri;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds a team's link in whatever opened the app. Any app and any web page can send one, so it
 * is only ever handed to the page as text: nothing here opens it.
 */
final class TeamLink {
    private static final Pattern LINK = Pattern.compile("(https://[^\\s#]+|http://(localhost|127\\.0\\.0\\.1)(:\\d+)?(/[^\\s#]*)?)#t=[\\w-]+");
    private static final int LONGEST = 4000;

    /** What came with espejo://join?l=… or was shared from another app, or null if it was neither. */
    static String messageOf(Intent intent) {
        String message = null;
        Uri address = intent.getData();
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            message = shared == null ? "" : shared.toString();
        } else if (address != null && address.isHierarchical()) {
            message = address.getQueryParameter("l");
        }
        return message == null || message.length() <= LONGEST ? message : message.substring(0, LONGEST);
    }

    static String findIn(String message) {
        Matcher link = LINK.matcher(message);
        return link.find() ? link.group() : null;
    }
}

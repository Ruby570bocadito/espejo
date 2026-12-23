package app.espejo.phone;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The reminders the page asked for. They are written down, because Android forgets its alarms
 * when the phone restarts. Only the next one has an alarm; when that goes off, the one after it
 * gets its own.
 */
final class Reminders {
    private static final int MOST = 60;
    private static final long TOO_LATE = 24 * 60 * 60 * 1000L;
    private static final String CHANNEL = "reminders";
    private static final String LIST = "list";
    private static final String REFUSED = "refused";

    /** Takes [{id, at, title, text}], with "at" in milliseconds since 1970. */
    static synchronized void replace(Context context, String json) throws JSONException {
        JSONArray asked = new JSONArray(json);
        JSONArray list = new JSONArray();
        for (int i = 0; i < asked.length() && list.length() < MOST; i++) {
            JSONObject one = asked.getJSONObject(i);
            if (one.getLong("at") <= System.currentTimeMillis()) continue;
            list.put(new JSONObject()
                .put("id", cut(one.getString("id"), 100))
                .put("at", one.getLong("at"))
                .put("title", cut(one.getString("title"), 100))
                .put("text", cut(one.getString("text"), 500)));
        }
        keep(context, list);
    }

    /** Shows what is due and sets the next alarm. The same after an alarm, a restart or an update. */
    static synchronized void showDue(Context context) throws JSONException {
        long now = System.currentTimeMillis();
        JSONArray all = new JSONArray(store(context).getString(LIST, "[]"));
        JSONArray later = new JSONArray();
        for (int i = 0; i < all.length(); i++) {
            JSONObject one = all.getJSONObject(i);
            long at = one.getLong("at");
            if (at > now) later.put(one);
            else if (now - at < TOO_LATE) show(context, one); // the phone may have been off
        }
        keep(context, later);
    }

    private static void keep(Context context, JSONArray list) throws JSONException {
        store(context).edit().putString(LIST, list.toString()).apply();

        long next = Long.MAX_VALUE;
        for (int i = 0; i < list.length(); i++) next = Math.min(next, list.getJSONObject(i).getLong("at"));

        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 0, new Intent(context, ReminderReceiver.class), PendingIntent.FLAG_IMMUTABLE);
        if (list.length() == 0) alarms.cancel(alarm);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm);
    }

    private static void show(Context context, JSONObject one) throws JSONException {
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.reminders), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(context.getString(R.string.reminders_about));
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(channel);

        // The same as touching the app's icon, so going back works the same way too.
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        String text = one.getString("text");
        notifications.notify(one.getString("id"), 0, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.eyes_one_colour)
            .setColor(context.getColor(R.color.night))
            .setContentTitle(one.getString("title"))
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setContentIntent(PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build());
    }

    /** Whether a reminder would be seen: people can also switch them off in Android's settings. */
    static boolean visible(Context context) {
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = notifications.getNotificationChannel(CHANNEL);
        return notifications.areNotificationsEnabled() && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    // Android does not say whether it has asked already, so a no is written down here.
    static void refuse(Context context) {
        store(context).edit().putBoolean(REFUSED, true).apply();
    }

    static boolean refused(Context context) {
        return store(context).getBoolean(REFUSED, false);
    }

    static String cut(String text, int most) {
        return text.length() <= most ? text : text.substring(0, most);
    }

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }
}

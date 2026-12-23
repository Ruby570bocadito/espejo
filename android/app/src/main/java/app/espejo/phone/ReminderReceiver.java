package app.espejo.phone;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONException;

/** Wakes up for a reminder, after a restart of the phone and after an update of the app. */
public final class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            Reminders.showDue(context);
        } catch (JSONException broken) {
            throw new IllegalStateException("Reminders wrote a list it cannot read", broken);
        }
    }
}

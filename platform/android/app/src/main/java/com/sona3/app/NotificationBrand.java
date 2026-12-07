package com.sona3.app;

import android.app.Notification;
import android.content.Context;
import android.graphics.drawable.Icon;

/** Keep the Android status glyph and full-color home-screen launcher identity distinct. */
final class NotificationBrand {
    private NotificationBrand() {}

    static Notification.Builder apply(Context context, Notification.Builder notification) {
        int launcher = context.getApplicationInfo().icon;
        if (launcher == 0) launcher = R.mipmap.ic_launcher;
        return notification
            .setSmallIcon(R.drawable.sona3_notification_brand)
            .setLargeIcon(Icon.createWithResource(context, launcher));
    }
}

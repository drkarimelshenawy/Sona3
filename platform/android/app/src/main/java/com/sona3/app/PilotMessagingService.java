package com.sona3.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.webkit.JavaScriptReplyProxy;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;

public final class PilotMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL = "sona3-appcore-pilot";
    private static boolean configured(Context context) {
        if (!BuildConfig.SONA3_FIREBASE_ANDROID_APP_ID.matches("1:316863421809:android:[a-f0-9]+") ||
            !BuildConfig.SONA3_FIREBASE_API_KEY.matches("AIza[A-Za-z0-9_-]{35}")) return false;
        if (FirebaseApp.getApps(context).isEmpty()) FirebaseApp.initializeApp(context,
            new FirebaseOptions.Builder().setApplicationId(BuildConfig.SONA3_FIREBASE_ANDROID_APP_ID)
                .setApiKey(BuildConfig.SONA3_FIREBASE_API_KEY).setProjectId("appcore-2026")
                .setGcmSenderId("316863421809").build());
        return true;
    }
    private static void reply(JavaScriptReplyProxy response,int id,boolean ok,String value) {
        try { response.postMessage(new JSONObject().put("id",id).put("ok",ok).put("value",value).toString()); }
        catch (org.json.JSONException ignored) { }
    }
    private static boolean permitted(Context context) {
        return Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED;
    }
    static void enable(Activity activity,boolean interactive,int id,JavaScriptReplyProxy response) {
        if (!configured(activity)) { reply(response,id,false,null); return; }
        if (!permitted(activity)) {
            if (interactive && Build.VERSION.SDK_INT >= 33)
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},601);
            reply(response,id,false,null);
            return;
        }
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if(task.isSuccessful())activity.getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE)
                .edit().putBoolean("enabled",true).apply();
            reply(response,id,task.isSuccessful(),task.isSuccessful()?task.getResult():null);
        });
    }
    static void disable(Activity activity,int id,JavaScriptReplyProxy response) {
        activity.getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE).edit().putBoolean("enabled",false).apply();
        if(!configured(activity)){reply(response,id,true,null);return;}
        FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener(task->reply(response,id,task.isSuccessful(),null));
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        if(!"sona3_test".equals(message.getData().get("type"))||!permitted(this)||
            !getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE).getBoolean("enabled",false))return;
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"اختبار AppCore",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open=PendingIntent.getActivity(this,603,new Intent(this,MainActivity.class),
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        manager.notify(603,new android.app.Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("صُنّاع الحياة").setContentText("إشعار AppCore اختباري")
            .setContentIntent(open).setAutoCancel(true).build());
    }
}

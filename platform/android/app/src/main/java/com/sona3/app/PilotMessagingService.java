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
    static void failure(JavaScriptReplyProxy response,int id,String code) {
        try { response.postMessage(new JSONObject().put("id",id).put("ok",false).put("code",code).toString()); }
        catch (Exception ignored) { }
    }
    static boolean permitted(Context context) {
        return context.getSystemService(NotificationManager.class).areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED);
    }
    static void enable(Activity activity,boolean interactive,int id,JavaScriptReplyProxy response) {
        try {
            if (!configured(activity)) { failure(response,id,"firebase-unconfigured"); return; }
            if (!permitted(activity)) {
                if (interactive && Build.VERSION.SDK_INT >= 33 && activity instanceof MainActivity)
                    ((MainActivity)activity).requestPilotPushPermission(id,response);
                else failure(response,id,"permission-denied");
                return;
            }
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if(task.isSuccessful() && task.getResult()!=null) {
                    activity.getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE)
                        .edit().putBoolean("enabled",true).apply();
                    syncUpdateTopic(activity,true);
                    reply(response,id,true,task.getResult());
                } else {
                    String message=task.getException()==null?"":String.valueOf(task.getException().getMessage());
                    String code=message.contains("SERVICE_NOT_AVAILABLE")?"fcm-service-unavailable":
                        message.contains("FIS_AUTH_ERROR")?"firebase-installation-auth":
                        message.contains("AUTHENTICATION_FAILED")?"fcm-authentication":"fcm-token-failed";
                    failure(response,id,code);
                }
            });
        } catch(RuntimeException error) { failure(response,id,"firebase-init-failed"); }
    }
    static void disable(Activity activity,int id,JavaScriptReplyProxy response) {
        activity.getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE).edit().putBoolean("enabled",false).apply();
        syncUpdateTopic(activity,false);
        if(!configured(activity)){reply(response,id,true,null);return;}
        FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener(task->reply(response,id,task.isSuccessful(),null));
    }
    private static final String ALL="appcore_v2_sona3_android_all",VERSION="appcore_v2_sona3_android_v";
    private static boolean topicBusy=false;
    private static boolean updateTopicBusy=false;
    private static Boolean queuedUpdateTopic;
    // Keep the update topic independent: failure cannot change the existing broadcast result.
    static void syncUpdateTopic(Context context,boolean wanted){
        Context c=context.getApplicationContext();
        if(android.os.Looper.myLooper()!=android.os.Looper.getMainLooper()){
            new android.os.Handler(android.os.Looper.getMainLooper()).post(()->syncUpdateTopic(c,wanted));return;
        }
        boolean enable=wanted&&UpdateNoticeV2.allowed(c);
        if(!enable)UpdateNoticeV2.reconcile(c,-1,null);
        android.content.SharedPreferences p=AppCoreV2State.prefs(c);
        if(updateTopicBusy){queuedUpdateTopic=enable;return;}
        if(!enable&&!p.getBoolean("topicUpdate",false))return;
        if(!configured(c))return;
        updateTopicBusy=true;
        FirebaseMessaging f=FirebaseMessaging.getInstance();
        if(enable)p.edit().putBoolean("topicUpdate",true).commit();
        (enable?f.subscribeToTopic(UpdateNoticeContract.TOPIC):f.unsubscribeFromTopic(UpdateNoticeContract.TOPIC))
            .addOnCompleteListener(result->{
                updateTopicBusy=false;
                if(result.isSuccessful()&&!enable)p.edit().remove("topicUpdate").commit();
                Boolean queued=queuedUpdateTopic;queuedUpdateTopic=null;
                boolean desired=(queued==null?enable:queued)&&UpdateNoticeV2.allowed(c);
                if(desired!=enable)syncUpdateTopic(c,desired);
            });
    }
    static void topics(Activity activity,boolean wanted,int id,JavaScriptReplyProxy response){
        if(topicBusy){failure(response,id,"topics_busy");return;}
        boolean enable=wanted&&AppCoreV2State.broadcast(activity)&&permitted(activity);
        syncUpdateTopic(activity,enable);
        android.content.SharedPreferences p=AppCoreV2State.prefs(activity);
        int old=p.getInt("topicVersion",0);
        if(!enable&&old==0&&!p.getBoolean("topicAll",false)){reply(response,id,true,"disabled");return;}
        if(!configured(activity)){failure(response,id,"firebase_unconfigured");return;}
        topicBusy=true;
        FirebaseMessaging f=FirebaseMessaging.getInstance();
        // Persist attempted targets before subscribing; failures can be safely reconciled later.
        com.google.android.gms.tasks.Task<Void> task=com.google.android.gms.tasks.Tasks.forResult(null);
        if(old>0&&(!enable||old!=BuildConfig.VERSION_CODE))task=task.onSuccessTask(v->f.unsubscribeFromTopic(VERSION+old));
        if(!enable){
            task=task.onSuccessTask(v->f.unsubscribeFromTopic(VERSION+BuildConfig.VERSION_CODE)).onSuccessTask(v->f.unsubscribeFromTopic(ALL));
        }else{
            task=task.onSuccessTask(v->{
                if(!AppCoreV2State.broadcast(activity)||!permitted(activity))throw new IllegalStateException("Consent withdrawn");
                p.edit().putInt("topicVersion",BuildConfig.VERSION_CODE).putBoolean("topicAll",true).commit();
                return f.subscribeToTopic(ALL);
            }).onSuccessTask(v->{if(!AppCoreV2State.broadcast(activity)||!permitted(activity))throw new IllegalStateException("Consent withdrawn");return f.subscribeToTopic(VERSION+BuildConfig.VERSION_CODE);});
        }
        task.addOnCompleteListener(result->{
            topicBusy=false;
            if(result.isSuccessful()){
                if(!enable)p.edit().remove("topicVersion").remove("topicAll").commit();
                reply(response,id,true,enable?"enabled":"disabled");
            }else failure(response,id,"topic_sync_failed");
        });
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        String type=message.getData().get("type"),broadcastId=message.getData().get("appcoreNotificationId");
        if(UpdateNoticeContract.TYPE.equals(type)){UpdateNoticeV2.receive(this,message);return;}
        boolean group=broadcastId!=null&&broadcastId.matches("[a-f0-9-]{36}")&&"sona3".equals(message.getData().get("projectId"));
        if(!permitted(this))return;
        if(group){
            if(!AppCoreV2State.broadcast(this))return;
            String audience=message.getData().get("audience");
            if(!"appcore_broadcast_v2".equals(type)||!("all".equals(audience)&&"0".equals(message.getData().get("versionCode")))&&!("version".equals(audience)&&String.valueOf(BuildConfig.VERSION_CODE).equals(message.getData().get("versionCode"))))return;
        }else if(!getSharedPreferences("sona3-pilot-notifications",MODE_PRIVATE).getBoolean("enabled",false)||!("sona3_test".equals(type)||"sona3_notice".equals(type)))return;
        String title="صُنّاع الحياة",body="إشعار AppCore اختباري";
        if(group||"sona3_notice".equals(type)){
            title=message.getData().get("title");body=message.getData().get("body");
            if(group&&message.getNotification()!=null){if(title==null)title=message.getNotification().getTitle();if(body==null)body=message.getNotification().getBody();}
            if(title==null||title.trim().isEmpty()||title.length()>80||body==null||body.trim().isEmpty()||body.length()>400)return;
        }
        String raw=message.getMessageId();
        String receiptId=group?broadcastId:AppCoreV2State.valid(raw)?"legacy:"+raw:null;
        if(receiptId!=null&&!AppCoreV2State.reserve(this,receiptId))return;
        NotificationManager manager=getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"إشعارات صُنّاع الحياة",NotificationManager.IMPORTANCE_DEFAULT));
        int notificationId=receiptId==null?603:receiptId.hashCode();
        Intent launch=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if(receiptId!=null)launch.putExtra("sona3ReceiptId",receiptId);
        PendingIntent open=PendingIntent.getActivity(this,notificationId,launch,
            PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        try{manager.notify(notificationId,new android.app.Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.sona3_notification_brand)
            .setLargeIcon(android.graphics.BitmapFactory.decodeResource(getResources(),R.drawable.sona3_icon))
            .setContentTitle(title).setContentText(body).setStyle(new android.app.Notification.BigTextStyle().bigText(body))
            .setContentIntent(open).setAutoCancel(true).build());
            if(receiptId!=null)AppCoreV2State.event(this,receiptId,false);
        }catch(RuntimeException e){if(receiptId!=null)AppCoreV2State.release(this,receiptId);}
    }
}

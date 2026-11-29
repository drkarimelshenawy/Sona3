package com.sona3.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.content.Context;
import androidx.webkit.JavaScriptReplyProxy;
import com.google.firebase.FirebaseApp;
import com.google.firebase.analytics.FirebaseAnalytics;
import com.google.firebase.perf.FirebasePerformance;
import com.google.firebase.perf.metrics.Trace;
import java.util.EnumMap;
import org.json.JSONObject;

/** Separate opt-in for the owner-paired pilot, never forwarded from case content. */
final class FirebasePilotDiagnostics {
    private static final String APP_ID = "1:316863421809:android:b61b97bc7e38ab5c4f2ad0";
    private static final String PREF = "sona3-firebase-diagnostics-consent";
    private static final String KEY = "enabled";
    private static boolean configured(Context c) {
        return APP_ID.equals(BuildConfig.SONA3_FIREBASE_ANDROID_APP_ID) &&
            !FirebaseApp.getApps(c).isEmpty() &&
            APP_ID.equals(FirebaseApp.getInstance().getOptions().getApplicationId());
    }
    static boolean enabled(Context c) {
        return c.getSharedPreferences(PREF,Context.MODE_PRIVATE).getBoolean(KEY,false);
    }
    private static void consent(FirebaseAnalytics analytics, boolean allowed) {
        EnumMap<FirebaseAnalytics.ConsentType,FirebaseAnalytics.ConsentStatus> values =
            new EnumMap<>(FirebaseAnalytics.ConsentType.class);
        for(FirebaseAnalytics.ConsentType type:FirebaseAnalytics.ConsentType.values())
            values.put(type,FirebaseAnalytics.ConsentStatus.DENIED);
        if(allowed) values.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE,FirebaseAnalytics.ConsentStatus.GRANTED);
        analytics.setConsent(values);
    }
    static void disable(Context c) {
        c.getSharedPreferences(PREF,Context.MODE_PRIVATE).edit().putBoolean(KEY,false).commit();
        if(!configured(c))return;
        FirebaseAnalytics a=FirebaseAnalytics.getInstance(c);
        a.setAnalyticsCollectionEnabled(false);
        consent(a,false);
        a.resetAnalyticsData();
        FirebasePerformance.getInstance().setPerformanceCollectionEnabled(false);
    }
    static void start(Activity a, boolean paired, int id, JavaScriptReplyProxy reply) {
        if(!paired || !configured(a)){PilotMessagingService.failure(reply,id,"firebase-diagnostics-unavailable");return;}
        new AlertDialog.Builder(a).setTitle("تشخيص Google الاختباري")
            .setMessage("للجهاز التجريبي فقط. يسمح بجمع أحداث تشغيل وبيانات تقنية ومعرّف تثبيت لدى Google Analytics وقياسات أداء أصلية حتى الإيقاف. لا نرسل بيانات الحالات أو المستندات أو نصوص الأخطاء. لا تستخدمه على جهاز يحتوي بيانات حقيقية. هل توافق؟")
            .setNegativeButton("إلغاء",(d,w)->PilotMessagingService.failure(reply,id,"firebase-diagnostics-cancelled"))
            .setOnCancelListener(d->PilotMessagingService.failure(reply,id,"firebase-diagnostics-cancelled"))
            .setPositiveButton("موافق",(d,w)->{
                try {
                    if(!configured(a))throw new IllegalStateException();
                    FirebaseAnalytics analytics=FirebaseAnalytics.getInstance(a);
                    consent(analytics,true);
                    analytics.setAnalyticsCollectionEnabled(true);
                    FirebasePerformance perf=FirebasePerformance.getInstance();
                    perf.setPerformanceCollectionEnabled(true);
                    a.getSharedPreferences(PREF,Context.MODE_PRIVATE).edit().putBoolean(KEY,true).commit();
                    Bundle event=new Bundle();
                    event.putLong("test_only",1);
                    analytics.logEvent("sona3_pilot_diagnostic",event);
                    Trace trace=perf.newTrace("sona3_pilot_probe");
                    trace.start();
                    trace.incrementMetric("checks",1);
                    trace.stop();
                    reply.postMessage(new JSONObject().put("id",id).put("ok",true).put("value","queued").toString());
                } catch(Exception e){
                    try{disable(a);}catch(RuntimeException ignored){}
                    PilotMessagingService.failure(reply,id,"firebase-diagnostics-failed");
                }
            }).show();
    }
}

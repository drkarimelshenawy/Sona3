package com.sona3.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

/** Receipt gate only; the existing Smart Update UI owns downloads, verification and installation. */
final class UpdateNoticeV2 {
    static final String ACTION="com.sona3.app.CHECK_UPDATE_NOTICE";
    static final String EXTRA="sona3UpdateBuild";
    private static final String TAG="sona3-update-v2", CHANNEL="sona3-appcore-pilot";
    private static final int ID=620;
    private static final String ENDPOINT="https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/simpleReleases/sona3_android_production";
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("sona3-update-notices-v2",Context.MODE_PRIVATE);}
    static boolean allowed(Context c){
        NotificationChannel channel=c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);
        return AppCoreV2State.broadcast(c)&&PilotMessagingService.permitted(c)
            &&c.getSharedPreferences("sona3-pilot-notifications",Context.MODE_PRIVATE).getBoolean("enabled",false)
            &&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    private static String str(JSONObject fields,String k)throws Exception{return fields.getJSONObject(k).getString("stringValue");}
    private static long number(JSONObject fields,String k)throws Exception{
        String s=fields.getJSONObject(k).getString("integerValue");
        if(!s.matches("[0-9]{1,16}"))throw new IllegalArgumentException("Invalid integer");
        long n=Long.parseLong(s);if(n>9007199254740991L)throw new IllegalArgumentException("Unsafe integer");return n;
    }
    // A fresh, bounded read of the same production policy used by the existing WebView SDK.
    // Never use the FCM message as release metadata or fall back to a legacy release.
    private static int activeBuild(){
        HttpURLConnection conn=null;
        try{
            conn=(HttpURLConnection)new URL(ENDPOINT).openConnection();
            conn.setConnectTimeout(4000);conn.setReadTimeout(4000);conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);conn.setRequestProperty("Cache-Control","no-cache");
            if(conn.getResponseCode()==404)return 0;
            if(conn.getResponseCode()!=200)return -1;
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try(InputStream in=conn.getInputStream()){
                byte[] buf=new byte[4096];int n;long deadline=android.os.SystemClock.elapsedRealtime()+4000;
                while((n=in.read(buf))!=-1){if(bytes.size()+n>65536||android.os.SystemClock.elapsedRealtime()>deadline)return -1;bytes.write(buf,0,n);}
            }
            JSONObject f=new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8)).getJSONObject("fields");
            if(number(f,"schemaVersion")!=2||!"sona3".equals(str(f,"projectId"))||!"android".equals(str(f,"platform"))||
                !"production".equals(str(f,"channel"))||!"published".equals(str(f,"state")))return 0;
            Object stopped=f.getJSONObject("stopped").get("booleanValue");if(!(stopped instanceof Boolean))return 0;
            long version=number(f,"versionCode");if(version>2100000000||version<=BuildConfig.VERSION_CODE)return 0;
            return UpdateNoticeContract.active((int)version,BuildConfig.VERSION_CODE,version,str(f,"mode"),number(f,"minimumVersion"),
                number(f,"availableAt"),number(f,"mandatoryAt"),(Boolean)stopped,System.currentTimeMillis(),str(f,"versionName"),
                str(f,"url"),number(f,"size"),str(f,"sha256"),str(f,"signerSha256"))?(int)version:0;
        }catch(org.json.JSONException|IllegalArgumentException e){return 0;}
        catch(Exception e){return -1;}
        finally{if(conn!=null)conn.disconnect();}
    }
    static synchronized void reconcile(Context c,int active,String language){
        SharedPreferences p=prefs(c);
        if("en".equals(language)||"ar".equals(language))p.edit().putString("language",language).apply();
        int shown=p.getInt("shown",0),pending=p.getInt("pending",0);
        if(!allowed(c)||shown<=BuildConfig.VERSION_CODE||(active>=0&&(shown!=active||MainActivity.updateNoticeForeground()))){
            c.getSystemService(NotificationManager.class).cancel(TAG,ID);p.edit().remove("shown").apply();
        }
        if(!allowed(c)||pending<=BuildConfig.VERSION_CODE)p.edit().remove("pending").remove("tap").apply();
        Set<String> kept=new HashSet<>();
        for(String s:p.getStringSet("seen",java.util.Collections.emptySet())){
            try{if(Integer.parseInt(s)>BuildConfig.VERSION_CODE)kept.add(s);}catch(NumberFormatException ignored){}
        }
        p.edit().putStringSet("seen",kept).apply();
    }
    static void receive(Context c,RemoteMessage message){
        if(!allowed(c)){reconcile(c,-1,null);PilotMessagingService.syncUpdateTopic(c,false);return;}
        if(message.getNotification()!=null)return; // contract is data-only
        int target=UpdateNoticeContract.build(message.getData(),BuildConfig.VERSION_CODE);
        if(target==0)return;
        int active=activeBuild();
        synchronized(UpdateNoticeV2.class){
            reconcile(c,active,null);
            if(active!=target||!allowed(c))return;
            SharedPreferences p=prefs(c);Set<String> seen=new HashSet<>(p.getStringSet("seen",java.util.Collections.emptySet()));
            if(seen.contains(String.valueOf(target)))return;
            if(MainActivity.updateNoticeForeground()){
                seen.add(String.valueOf(target));
                if(p.edit().putStringSet("seen",seen).putInt("pending",target).putBoolean("tap",false).commit())
                    MainActivity.signalUpdateNotice();
                return;
            }
            NotificationManager manager=c.getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL,"إشعارات صُنّاع الحياة",NotificationManager.IMPORTANCE_DEFAULT));
            NotificationChannel channel=manager.getNotificationChannel(CHANNEL);
            if(channel==null||channel.getImportance()==NotificationManager.IMPORTANCE_NONE)return;
            boolean en="en".equals(p.getString("language","ar"));
            Intent intent=new Intent(c,MainActivity.class).setAction(ACTION).putExtra(EXTRA,target)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent open=PendingIntent.getActivity(c,target,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            try{
                seen.add(String.valueOf(target));
                if(!p.edit().putStringSet("seen",seen).putInt("shown",target).commit())return;
                manager.notify(TAG,ID,new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.sona3_notification_brand)
                    .setContentTitle(en?"New Sona3 update":"تحديث جديد لصُنّاع الحياة")
                    .setContentText(en?"Tap to check for updates":"اضغط للتحقق من التحديثات")
                    .setContentIntent(open).setAutoCancel(true).setOnlyAlertOnce(true).build());
            }catch(RuntimeException e){seen.remove(String.valueOf(target));p.edit().putStringSet("seen",seen).remove("shown").apply();}
        }
    }
    static synchronized void tap(Context c,Intent intent){
        if(intent==null||!ACTION.equals(intent.getAction()))return;
        int target=intent.getIntExtra(EXTRA,0);intent.removeExtra(EXTRA);intent.setAction(null);
        SharedPreferences p=prefs(c);
        // Exported Activity: accept only a previously shown local notice, not an arbitrary URL or version.
        if(target<=BuildConfig.VERSION_CODE||target!=p.getInt("shown",0)||!allowed(c))return;
        p.edit().remove("shown").putInt("pending",target).putBoolean("tap",true).commit();
        c.getSystemService(NotificationManager.class).cancel(TAG,ID);
    }
    static synchronized JSONObject take(Context c)throws Exception{
        reconcile(c,-1,null);
        SharedPreferences p=prefs(c);int target=p.getInt("pending",0);
        JSONObject value=new JSONObject().put("versionCode",target).put("tap",p.getBoolean("tap",false));
        p.edit().remove("pending").remove("tap").commit();
        return value;
    }
}

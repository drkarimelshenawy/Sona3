package com.sona3.app;

import android.content.Context;
import android.content.SharedPreferences;

/** Recovery marker only: never reads the exception type, message, stack, or application data. */
final class PilotCrashCounter {
    private static boolean installed;
    private static SharedPreferences prefs(Context context){
        return context.getSharedPreferences("sona3-pilot-crash-counter",Context.MODE_PRIVATE);
    }
    static synchronized void install(Context context) {
        if(installed)return;
        Thread.UncaughtExceptionHandler previous=Thread.getDefaultUncaughtExceptionHandler();
        if(previous==null)return;
        installed=true;
        Thread.setDefaultUncaughtExceptionHandler((thread,error)->{
            try { record(context); } catch(RuntimeException ignored) { }
            finally { previous.uncaughtException(thread,error); }
        });
    }
    private static synchronized void record(Context context){
        SharedPreferences p=prefs(context);
        if(p.getBoolean("enabled",false))p.edit().putInt("count",Math.min(1000,p.getInt("count",0)+1)).commit();
    }
    static synchronized void setEnabled(Context context,boolean enabled){
        SharedPreferences.Editor editor=prefs(context).edit().putBoolean("enabled",enabled);
        if(!enabled)editor.remove("count");
        editor.commit();
    }
    static synchronized int peek(Context context){return prefs(context).getInt("count",0);}
    static synchronized void ack(Context context,int count){
        if(count<0||count>1000)return;
        SharedPreferences p=prefs(context);
        p.edit().putInt("count",Math.max(0,p.getInt("count",0)-count)).commit();
    }
}

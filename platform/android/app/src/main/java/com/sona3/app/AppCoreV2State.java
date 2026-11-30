package com.sona3.app;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;
import java.util.Iterator;
import java.util.ArrayList;

final class AppCoreV2State {
    private static final String PREF="sona3-appcore-operational-v2";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREF,Context.MODE_PRIVATE);}
    static synchronized void consent(Context c,boolean metrics,boolean broadcast){
        SharedPreferences.Editor e=prefs(c).edit().putBoolean("metrics",metrics).putBoolean("broadcast",broadcast);
        if(!metrics)e.remove("received").remove("opened").remove("observed");
        e.commit();
    }
    static boolean broadcast(Context c){return prefs(c).getBoolean("broadcast",false);}
    static boolean valid(String id){return id!=null&&id.matches("[A-Za-z0-9:._%-]{1,220}");}
    private static JSONObject ledger(Context c){
        try{return new JSONObject(prefs(c).getString("ledger","{}"));}catch(Exception e){return new JSONObject();}
    }
    static synchronized boolean reserve(Context c,String id){
        if(!valid(id))return false;
        JSONObject log=ledger(c);long now=System.currentTimeMillis();
        ArrayList<String> expired=new ArrayList<>();
        for(Iterator<String> it=log.keys();it.hasNext();){String key=it.next();if(now-log.optJSONObject(key).optLong("at")>30L*86400000)expired.add(key);}
        for(String key:expired)log.remove(key);
        if(log.has(id)||log.length()>=4096)return false;
        try{log.put(id,new JSONObject().put("at",now).put("received",false).put("opened",false));return prefs(c).edit().putString("ledger",log.toString()).commit();}catch(Exception e){return false;}
    }
    static synchronized void release(Context c,String id){
        JSONObject log=ledger(c);log.remove(id);prefs(c).edit().putString("ledger",log.toString()).commit();
    }
    static synchronized void event(Context c,String id,boolean opened){
        if(!valid(id))return;JSONObject log=ledger(c),item=log.optJSONObject(id);
        String key=opened?"opened":"received";
        if(item==null||item.optBoolean(key)||opened&&!item.optBoolean("received"))return;
        try{
            item.put(key,true);SharedPreferences p=prefs(c);SharedPreferences.Editor edit=p.edit().putString("ledger",log.toString());
            if(p.getBoolean("metrics",false)){
                int old=p.getInt(key,0);
                if(!opened||old<p.getInt("received",0))edit.putInt(key,Math.min(1000000,old+1)).putBoolean("observed",true);
            }
            edit.commit();
        }catch(Exception ignored){}
    }
    static synchronized JSONObject metrics(Context c)throws Exception{
        SharedPreferences p=prefs(c);
        return new JSONObject().put("observed",p.getBoolean("metrics",false)&&p.getBoolean("observed",false))
         .put("counters",new JSONObject().put("updatesSucceeded",0).put("updatesFailed",0).put("notificationsReceived",p.getInt("received",0)).put("notificationsOpened",p.getInt("opened",0)));
    }
}

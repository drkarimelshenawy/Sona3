package com.sona3.app;
import java.util.HashMap;
import java.util.Map;
public final class UpdateNoticeContractTest {
    static int count;
    static void check(boolean pass){count++;if(!pass)throw new AssertionError("Case "+count);}
    static final String SHA="a".repeat(64), URL="https://github.com/drkarimelshenawy/Sona3/releases/download/v7/signed.apk";
    static boolean active(int target,long version,String mode,long minimum,long available,long mandatory,boolean stopped,String url,long size,String sha){
        return UpdateNoticeContract.active(target,62019,version,mode,minimum,available,mandatory,stopped,1000,"7",url,size,sha,SHA);
    }
    public static void main(String[] args){
        Map<String,String> data=new HashMap<>(Map.of("type","appcore_update_v2","projectId","sona3","platform","android","channel","production","versionCode","62020","appcoreNotificationId","01234567-1234-1234-1234-0123456789ab"));
        check(UpdateNoticeContract.build(data,62019)==62020);
        check(UpdateNoticeContract.build(data,62020)==0);
        check(UpdateNoticeContract.build(data,62021)==0);
        for(String key:new String[]{"type","projectId","platform","channel","versionCode","appcoreNotificationId"}){
            String old=data.put(key,"invalid");check(UpdateNoticeContract.build(data,62019)==0);data.put(key,old);
        }
        data.put("versionCode","2147483648");check(UpdateNoticeContract.build(data,62019)==0);
        check(active(62020,62020,"optional",0,0,0,false,URL,100,SHA));
        check(active(62020,62020,"required",62020,0,0,false,URL,100,SHA));
        check(!active(62020,62021,"optional",0,0,0,false,URL,100,SHA));
        check(!active(62020,62020,"optional",0,0,0,true,URL,100,SHA));
        check(!active(62020,62020,"scheduled",0,1001,0,false,URL,100,SHA));
        check(!active(62020,62020,"scheduled",0,0,0,false,URL,100,SHA));
        check(active(62020,62020,"deadline",0,100,200,false,URL,100,SHA));
        check(!active(62020,62020,"deadline",0,100,99,false,URL,100,SHA));
        check(!active(62020,62020,"silent",0,0,0,false,URL,100,SHA));
        check(!active(62020,62020,"optional",62021,0,0,false,URL,100,SHA));
        check(!active(62020,62020,"optional",0,0,0,false,"https://example.com/a.apk",100,SHA));
        check(!active(62020,62020,"optional",0,0,0,false,URL,0,SHA));
        check(!active(62020,62020,"optional",0,0,0,false,URL,100,"bad"));
        String central="https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-sona3-"+SHA+"/signed.apk";
        check(active(62020,62020,"optional",0,0,0,false,central,100,SHA));
        check(!active(62020,62020,"optional",0,0,0,false,central,91L*1024*1024,SHA));
        System.out.println("PASS: "+count+" update-notice contract checks");
    }
}

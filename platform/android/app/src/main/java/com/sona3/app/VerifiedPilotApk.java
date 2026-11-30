package com.sona3.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.ClipData;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import androidx.core.content.FileProvider;
import org.json.JSONObject;
import java.io.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.UUID;

/** OS-owned download survives WebView recreation; only a verified private APK is installable. */
final class VerifiedPilotApk {
    private static final long LIMIT=160L*1024*1024;
    private static final String SOURCE="https://github.com/drkarimelshenawy/Sona3/releases/download/";
    private static final String CENTRAL="https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-sona3-";
    private static long verifying=-1;
    static final class UpdateError extends IOException {
        final String code;
        UpdateError(String code){super(code);this.code=code;}
    }
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("sona3-native-update-v3",Context.MODE_PRIVATE);}
    private static DownloadManager manager(Context c){return (DownloadManager)c.getSystemService(Context.DOWNLOAD_SERVICE);}
    private static File verified(Context c,long id){return new File(new File(c.getFilesDir(),"verified-updates"),"update-"+id+".apk");}
    private static boolean valid(String url,String digest,int code,long size,String signer){
        return digest.matches("[a-f0-9]{64}")&&code>BuildConfig.VERSION_CODE&&size>=0&&size<=LIMIT&&
            (signer.isEmpty()||signer.matches("[a-f0-9]{64}"))&&
            (url.matches(SOURCE.replace(".","\\.")+"[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*\\.apk")||url.equals(CENTRAL+digest+"/signed.apk"));
    }
    static synchronized JSONObject start(Context c,JSONObject request)throws Exception{
        String url=request.getString("url"),digest=request.getString("sha256"),signer=request.optString("signerSha256","");
        int code=request.getInt("code");long size=request.optLong("size",0);
        String name=request.optString("versionName",String.valueOf(code));
        if(!valid(url,digest,code,size,signer)||!name.matches("[A-Za-z0-9._-]{1,40}"))throw new UpdateError("invalid_update");
        SharedPreferences p=prefs(c);
        JSONObject current=status(c);
        if(p.contains("id")&&!"failed".equals(current.optString("stage"))){
            if(code==p.getInt("code",0)&&digest.equals(p.getString("digest","")))return current;
            throw new UpdateError("update_busy");
        }
        cancel(c);
        File downloads=c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if(downloads==null||downloads.getUsableSpace()<(size>0?size:LIMIT)+8L*1024*1024)throw new UpdateError("storage_full");
        String filename="sona3-update-"+UUID.randomUUID()+".apk";
        DownloadManager.Request download=new DownloadManager.Request(Uri.parse(url))
            .setTitle("تحديث صُنّاع الحياة "+name)
            .setDescription("جارٍ تنزيل التحديث")
            .setMimeType("application/vnd.android.package-archive")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
            .setVisibleInDownloadsUi(false)
            .setAllowedOverMetered(true).setAllowedOverRoaming(false)
            .setDestinationInExternalFilesDir(c,Environment.DIRECTORY_DOWNLOADS,filename)
            .addRequestHeader("Accept","application/octet-stream")
            .addRequestHeader("User-Agent","Sona3-Android/"+BuildConfig.VERSION_NAME);
        long id=manager(c).enqueue(download);
        if(!p.edit().putLong("id",id).putString("url",url).putString("digest",digest).putString("signer",signer)
            .putInt("code",code).putLong("size",size).putString("name",name).putString("stage","queued").commit()){
            manager(c).remove(id);throw new UpdateError("storage_error");
        }
        return status(c);
    }
    static synchronized void cancel(Context c){
        SharedPreferences p=prefs(c);long id=p.getLong("id",-1);
        p.edit().clear().commit();
        if(id>=0){manager(c).remove(id);verified(c,id).delete();}
    }
    private static JSONObject state(SharedPreferences p,String stage,long bytes,long total,String reason)throws Exception{
        JSONObject o=new JSONObject().put("stage",stage).put("downloaded",Math.max(0,bytes))
            .put("total",total>0?total:JSONObject.NULL).put("reason",reason);
        if(p.contains("id"))o.put("versionCode",p.getInt("code",0)).put("versionName",p.getString("name",""))
            .put("url",p.getString("url","")).put("sha256",p.getString("digest","")).put("signerSha256",p.getString("signer",""))
            .put("size",p.getLong("size",0));
        return o;
    }
    static synchronized JSONObject status(Context context)throws Exception{
        Context c=context.getApplicationContext();SharedPreferences p=prefs(c);
        long id=p.getLong("id",-1),size=p.getLong("size",0);
        if(id<0)return state(p,"idle",0,0,"");
        if(p.getInt("code",0)<=BuildConfig.VERSION_CODE){cancel(c);return state(p,"idle",0,0,"");}
        String saved=p.getString("stage","");
        if("failed".equals(saved))return state(p,saved,p.getLong("bytes",0),size,p.getString("error","network_error"));
        if("ready".equals(saved)){
            File f=verified(c,id);
            if(f.isFile())return state(p,"ready",f.length(),f.length(),"");
            return fail(c,p,id,"storage_error",0);
        }
        if(verifying==id)return state(p,"hash",p.getLong("bytes",size),size,"");
        try(Cursor q=manager(c).query(new DownloadManager.Query().setFilterById(id))){
            if(q==null||!q.moveToFirst())return fail(c,p,id,"download_missing",0);
            int status=q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            int why=q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
            long bytes=q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total=q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if(total>LIMIT||bytes>LIMIT||(size>0&&total>0&&size!=total))return fail(c,p,id,"size_mismatch",bytes);
            if(status==DownloadManager.STATUS_FAILED){
                String reason=why==DownloadManager.ERROR_INSUFFICIENT_SPACE?"storage_full":
                    why==403?"source_forbidden":why==404||why==410?"source_not_found":
                    why==DownloadManager.ERROR_TOO_MANY_REDIRECTS?"invalid_source":"download_error_"+why;
                return fail(c,p,id,reason,bytes);
            }
            if(status==DownloadManager.STATUS_SUCCESSFUL){
                if(bytes<=0||(size>0&&bytes!=size))return fail(c,p,id,"size_mismatch",bytes);
                p.edit().putLong("bytes",bytes).apply();verifying=id;
                final long expected=size;final String digest=p.getString("digest",""),signer=p.getString("signer","");
                final int code=p.getInt("code",0);
                new Thread(()->verify(c,id,expected,digest,code,signer),"sona3-update-verify").start();
                return state(p,"hash",bytes,total>0?total:bytes,"");
            }
            String stage=status==DownloadManager.STATUS_PAUSED?"paused":status==DownloadManager.STATUS_RUNNING?(bytes>0?"downloading":"connecting"):"queued";
            String reason=status==DownloadManager.STATUS_PAUSED?"paused_"+why:"";
            long now=SystemClock.elapsedRealtime(),last=p.getLong("lastChange",0),previous=p.getLong("lastBytes",-1);
            if(status!=DownloadManager.STATUS_RUNNING||previous!=bytes||last==0||last>now){
                p.edit().putLong("lastChange",now).putLong("lastBytes",bytes).apply();
            }else if(now-last>120000L){return fail(c,p,id,"download_stalled",bytes);}
            return state(p,stage,bytes,total>0?total:size,reason);
        }
    }
    private static JSONObject fail(Context c,SharedPreferences p,long id,String code,long bytes)throws Exception{
        manager(c).remove(id);verified(c,id).delete();
        p.edit().putString("stage","failed").putString("error",code).putLong("bytes",Math.max(0,bytes)).commit();
        return state(p,"failed",bytes,p.getLong("size",0),code);
    }
    private static void verify(Context c,long id,long expected,String digest,int code,String signer){
        File file=verified(c,id);String error=null;
        try{
            if(!file.getParentFile().isDirectory()&&!file.getParentFile().mkdirs())throw new UpdateError("storage_error");
            MessageDigest sha=MessageDigest.getInstance("SHA-256");long bytes=0;
            if(file.getParentFile().getUsableSpace()<(expected>0?expected:LIMIT)+8L*1024*1024)throw new UpdateError("storage_full");
            try(InputStream in=new ParcelFileDescriptor.AutoCloseInputStream(manager(c).openDownloadedFile(id));OutputStream out=new FileOutputStream(file)){
                byte[] buffer=new byte[65536];int n;
                while((n=in.read(buffer))!=-1){
                    if(prefs(c).getLong("id",-1)!=id)throw new UpdateError("cancelled");
                    bytes+=n;if(bytes>LIMIT||(expected>0&&bytes>expected))throw new UpdateError("size_mismatch");
                    sha.update(buffer,0,n);out.write(buffer,0,n);
                }
            }
            if(bytes<=0||(expected>0&&bytes!=expected))throw new UpdateError("size_mismatch");
            StringBuilder hex=new StringBuilder();
            for(byte b:sha.digest())hex.append(Character.forDigit((b>>>4)&15,16)).append(Character.forDigit(b&15,16));
            if(!digest.equals(hex.toString()))throw new UpdateError("hash_mismatch");
            if(!authentic(c,file,code,signer))throw new UpdateError("signature_mismatch");
        }catch(Exception e){error=e instanceof UpdateError?((UpdateError)e).code:"verification_failed";}
        synchronized(VerifiedPilotApk.class){
            SharedPreferences p=prefs(c);
            try{
                if(p.getLong("id",-1)!=id){file.delete();return;}
                if(error!=null){fail(c,p,id,error,0);return;}
                if(!p.edit().putString("stage","ready").commit()){fail(c,p,id,"storage_error",0);return;}
                manager(c).remove(id); // discard untrusted downloaded copy, keep only verified private file
            }catch(Exception e){file.delete();p.edit().putString("stage","failed").putString("error","storage_error").commit();}
            finally{if(verifying==id)verifying=-1;}
        }
    }
    static synchronized String install(Activity activity)throws Exception{
        JSONObject state=status(activity);
        if(!"ready".equals(state.optString("stage")))throw new UpdateError("not_ready");
        if(!activity.getPackageManager().canRequestPackageInstalls()){
            activity.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName())));
            throw new UpdateError("install_permission_required");
        }
        File file=verified(activity,prefs(activity).getLong("id",-1));
        Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".files",file);
        Intent install=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive");
        install.setClipData(ClipData.newRawUri("Sona3 verified APK",uri));
        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(install);
        return "installer_opened";
    }
    private static boolean authentic(Context activity,File file,int expected,String expectedSigner)throws Exception{
        PackageManager pm=activity.getPackageManager();
        int flag=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo next=pm.getPackageArchiveInfo(file.getPath(),flag);
        if(next==null||!activity.getPackageName().equals(next.packageName))return false;
        PackageInfo current=pm.getPackageInfo(activity.getPackageName(),flag);
        if(Build.VERSION.SDK_INT>=28){
            return next.getLongVersionCode()==expected&&expected>current.getLongVersionCode()&&next.signingInfo!=null&&current.signingInfo!=null&&
                sameSigners(next.signingInfo.getApkContentsSigners(),current.signingInfo.getApkContentsSigners())&&
                matchesSigner(next.signingInfo.getApkContentsSigners(),expectedSigner);
        }
        return next.versionCode==expected&&expected>current.versionCode&&sameSigners(next.signatures,current.signatures)&&
            matchesSigner(next.signatures,expectedSigner);
    }
    private static boolean sameSigners(Signature[] a,Signature[] b){
        return a!=null&&a.length>0&&b!=null&&a.length==b.length&&new HashSet<>(Arrays.asList(a)).equals(new HashSet<>(Arrays.asList(b)));
    }
    private static boolean matchesSigner(Signature[] signers,String expected)throws Exception{
        if(expected==null||expected.isEmpty())return true; // V1 has no published signer; installed APK remains the trust anchor.
        if(!expected.matches("[a-f0-9]{64}")||signers==null||signers.length!=1)return false;
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        StringBuilder hex=new StringBuilder();
        for(byte b:digest.digest(signers[0].toByteArray()))hex.append(Character.forDigit((b>>>4)&15,16)).append(Character.forDigit(b&15,16));
        return expected.equals(hex.toString());
    }
}

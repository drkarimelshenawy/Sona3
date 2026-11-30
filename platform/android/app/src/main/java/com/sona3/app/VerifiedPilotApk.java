package com.sona3.app;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import androidx.core.content.FileProvider;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

final class VerifiedPilotApk {
    private static final long LIMIT = 160L * 1024 * 1024;
    private static final AtomicBoolean downloading=new AtomicBoolean();
    private static final AtomicBoolean cancelled=new AtomicBoolean();
    private static final String SOURCE="https://github.com/drkarimelshenawy/Sona3/releases/download/";
    private static final String CENTRAL="https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-sona3-";
    private static final Set<String> REDIRECTS=new HashSet<>(Arrays.asList("release-assets.githubusercontent.com","objects.githubusercontent.com"));

    static void cancel(){cancelled.set(true);}
    static void fetch(Activity activity, String address, String expected, int code, long expectedSize, String expectedSigner, int id, JavaScriptReplyProxy response) {
        if(!(address.matches(SOURCE.replace(".","\\.")+"[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*\\.apk")
            || address.equals(CENTRAL+expected+"/signed.apk"))
            || !expected.matches("[a-f0-9]{64}") || code<=BuildConfig.VERSION_CODE || !downloading.compareAndSet(false,true)){
            reply(id,response,false,"invalid_update");return;
        }
        if(!activity.getPackageManager().canRequestPackageInstalls()){
            downloading.set(false);
            try{activity.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,android.net.Uri.parse("package:"+activity.getPackageName())));reply(id,response,false,"install_permission_required");}
            catch(RuntimeException e){reply(id,response,false,"installer_unavailable");}
            return;
        }
        cancelled.set(false);
        new Thread(()->{
            File file=null;
            try {
                File directory=new File(activity.getCacheDir(),"documents");
                if(!directory.isDirectory()&&!directory.mkdirs())throw new java.io.IOException();
                File[] stale=directory.listFiles((dir,name)->name.startsWith("sona3-update-")&&name.endsWith(".apk"));
                if(stale!=null)for(File old:stale)if(System.currentTimeMillis()-old.lastModified()>86400000L)old.delete();
                file=File.createTempFile("sona3-update-",".apk",directory);
                if(!download(file,address,expectedSize,id,response).equals(expected)||cancelled.get()||
                    !authentic(activity,file,code,expectedSigner))throw new SecurityException();
                File verified=file;
                activity.runOnUiThread(()->{
                    try{
                        if(activity.isFinishing()||activity.isDestroyed()||cancelled.get()){
                            verified.delete();reply(id,response,false,"cancelled");return;
                        }
                        android.net.Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".files",verified);
                        Intent install=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive");
                        install.setClipData(ClipData.newRawUri("Sona3 verified APK",uri));
                        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        activity.startActivity(install);
                        reply(id,response,true,"installer_opened");
                    }catch(RuntimeException failure){verified.delete();reply(id,response,false,"installer_unavailable");}
                    finally{downloading.set(false);}
                });
            }catch(Exception failure){
                if(file!=null)file.delete();
                downloading.set(false);
                boolean wasCancelled=cancelled.get();
                activity.runOnUiThread(()->reply(id,response,false,wasCancelled?"cancelled":"verification_failed"));
            }
        },"sona3-update").start();
    }
    private static String download(File file,String address,long expectedSize,int id,JavaScriptReplyProxy response)throws Exception{
        URI current=URI.create(address);
        long deadline=android.os.SystemClock.elapsedRealtime()+120000;
        for(int hop=0;hop<4;hop++){
            HttpURLConnection connection=(HttpURLConnection)current.toURL().openConnection();
            try{
                connection.setConnectTimeout(10000);connection.setReadTimeout(10000);
                connection.setInstanceFollowRedirects(false);
                int status=connection.getResponseCode();
                if(status>=300&&status<400){
                    current=current.resolve(connection.getHeaderField("Location"));
                    if(!"https".equals(current.getScheme())||!REDIRECTS.contains(current.getHost())||
                       current.getUserInfo()!=null||(current.getPort()!=-1&&current.getPort()!=443))throw new SecurityException();
                    continue;
                }
                long announced=connection.getContentLengthLong();
                if(status!=200||announced>LIMIT||(expectedSize>0&&announced>0&&announced!=expectedSize)||
                    (expectedSize>0&&(expectedSize>LIMIT||expectedSize<1)))throw new java.io.IOException();
                MessageDigest digest=MessageDigest.getInstance("SHA-256");
                long lastProgress=0;
                try(InputStream in=connection.getInputStream();FileOutputStream out=new FileOutputStream(file)){
                    byte[] buffer=new byte[65536];int size;long total=0;
                    while((size=in.read(buffer))!=-1){
                        total+=size;
                        if(cancelled.get()||total>LIMIT||android.os.SystemClock.elapsedRealtime()>deadline)throw new java.io.IOException();
                        digest.update(buffer,0,size);out.write(buffer,0,size);
                        long now=android.os.SystemClock.elapsedRealtime();
                        if(now-lastProgress>350){progress(id,response,total,expectedSize>0?expectedSize:announced);lastProgress=now;}
                    }
                    if(expectedSize>0&&total!=expectedSize)throw new java.io.IOException();
                    progress(id,response,total,expectedSize>0?expectedSize:announced);
                }
                StringBuilder hex=new StringBuilder();
                for(byte b:digest.digest())hex.append(Character.forDigit((b>>>4)&15,16)).append(Character.forDigit(b&15,16));
                return hex.toString();
            }finally{connection.disconnect();}
        }
        throw new java.io.IOException();
    }
    private static boolean authentic(Activity activity,File file,int expected,String expectedSigner)throws Exception{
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
    private static void progress(int id,JavaScriptReplyProxy response,long downloaded,long total){
        try{response.postMessage(new JSONObject().put("id",id).put("progress",true).put("downloaded",downloaded)
            .put("total",total>0?total:JSONObject.NULL).toString());}catch(org.json.JSONException ignored){}
    }
    private static void reply(int id,JavaScriptReplyProxy response,boolean ok,String value){
        try{response.postMessage(new JSONObject().put("id",id).put("ok",ok).put(ok?"value":"code",value).toString());}
        catch(org.json.JSONException ignored){}
    }
}

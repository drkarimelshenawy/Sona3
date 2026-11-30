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
import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import javax.net.ssl.SSLException;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
    private static final AtomicReference<HttpURLConnection> activeConnection=new AtomicReference<>();
    private static final long DOWNLOAD_LIMIT_MS=600000L;
    private static final Pattern CONTENT_RANGE=Pattern.compile("bytes ([0-9]+)-([0-9]+)/([0-9]+)");
    private static final class UpdateError extends IOException {
        final String code;
        UpdateError(String code){super(code);this.code=code;}
    }
    private static final String SOURCE="https://github.com/drkarimelshenawy/Sona3/releases/download/";
    private static final String CENTRAL="https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-sona3-";
    private static final Set<String> REDIRECTS=new HashSet<>(Arrays.asList("release-assets.githubusercontent.com","objects.githubusercontent.com"));

    static void cancel(){
        if(!downloading.get())return;
        cancelled.set(true);
        HttpURLConnection connection=activeConnection.get();
        if(connection!=null)new Thread(connection::disconnect,"sona3-update-cancel").start();
    }
    static void fetch(Activity activity, String address, String expected, int code, long expectedSize, String expectedSigner, int id, JavaScriptReplyProxy response) {
        if(!(address.matches(SOURCE.replace(".","\\.")+"[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*\\.apk")
            || address.equals(CENTRAL+expected+"/signed.apk"))
            || !expected.matches("[a-f0-9]{64}") || code<=BuildConfig.VERSION_CODE || expectedSize<0 || expectedSize>LIMIT
            || !downloading.compareAndSet(false,true)){
            reply(id,response,false,"invalid_update");return;
        }
        if(!activity.getPackageManager().canRequestPackageInstalls()){
            downloading.set(false);
            try{activity.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,android.net.Uri.parse("package:"+activity.getPackageName())));reply(id,response,false,"install_permission_required");}
            catch(RuntimeException e){reply(id,response,false,"installer_unavailable");}
            return;
        }
        cancelled.set(false);
        progress(activity,id,response,"connecting",0,expectedSize);
        new Thread(()->{
            File file=null;
            try {
                File directory=new File(activity.getCacheDir(),"documents");
                if(!directory.isDirectory()&&!directory.mkdirs())throw new java.io.IOException();
                File[] stale=directory.listFiles((dir,name)->name.startsWith("sona3-update-")&&name.endsWith(".apk"));
                if(stale!=null)for(File old:stale)if(System.currentTimeMillis()-old.lastModified()>86400000L)old.delete();
                if(directory.getUsableSpace()<(expectedSize>0?expectedSize:LIMIT)+8L*1024*1024)throw new UpdateError("storage_full");
                file=File.createTempFile("sona3-update-",".apk",directory);
                download(activity,file,address,expectedSize,id,response);
                ensureActive();
                progress(activity,id,response,"hash",file.length(),file.length());
                if(!hash(file).equals(expected))throw new UpdateError("hash_mismatch");
                ensureActive();
                progress(activity,id,response,"signature",file.length(),file.length());
                if(!authentic(activity,file,code,expectedSigner))throw new UpdateError("signature_mismatch");
                ensureActive();
                progress(activity,id,response,"ready",file.length(),file.length());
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
                        progress(activity,id,response,"installing",verified.length(),verified.length());
                        activity.startActivity(install);
                        reply(id,response,true,"installer_opened");
                    }catch(RuntimeException failure){verified.delete();reply(id,response,false,"installer_unavailable");}
                    finally{downloading.set(false);}
                });
            }catch(Exception failure){
                if(file!=null)file.delete();
                String reason=cancelled.get()?"cancelled":failure instanceof UpdateError?((UpdateError)failure).code:
                    failure instanceof SocketTimeoutException?"network_timeout":
                    failure instanceof UnknownHostException?"network_dns":
                    failure instanceof SSLException?"network_tls":
                    failure instanceof IOException?"network_error":"verification_failed";
                downloading.set(false);
                activity.runOnUiThread(()->reply(id,response,false,reason));
            }
        },"sona3-update").start();
    }
    private static void ensureActive()throws UpdateError{
        if(cancelled.get())throw new UpdateError("cancelled");
    }
    private static void deadline(long end)throws UpdateError{
        ensureActive();
        if(android.os.SystemClock.elapsedRealtime()>=end)throw new UpdateError("network_timeout");
    }
    private static String hash(File file)throws Exception{
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new java.io.FileInputStream(file)){
            byte[] buffer=new byte[65536];int size;
            while((size=in.read(buffer))!=-1){ensureActive();digest.update(buffer,0,size);}
        }
        StringBuilder hex=new StringBuilder();
        for(byte value:digest.digest())hex.append(Character.forDigit((value>>>4)&15,16)).append(Character.forDigit(value&15,16));
        return hex.toString();
    }
    // A partial file is kept only inside this bounded operation. Resume requires
    // a valid byte range and expected total; the entire final file is hashed again.
    private static void download(Activity activity,File file,String address,long expectedSize,int id,JavaScriptReplyProxy response)throws Exception{
        long end=android.os.SystemClock.elapsedRealtime()+DOWNLOAD_LIMIT_MS;
        String[] validator={null};
        for(int attempt=0;attempt<3;attempt++){
            deadline(end);
            long offset=expectedSize>0?file.length():0;
            if(offset==expectedSize&&expectedSize>0)return;
            progress(activity,id,response,attempt==0?"connecting":"retrying",offset,expectedSize);
            try{
                downloadAttempt(activity,file,address,expectedSize,validator,id,response,end);
                return;
            }catch(UpdateError fatal){throw fatal;}
            catch(SSLException unsafe){throw unsafe;}
            catch(IOException network){
                ensureActive();
                if(attempt==2)throw network;
                // Never block UI; backoff is short and cancellation-aware.
                for(int n=0;n<5*(attempt+1);n++){deadline(end);Thread.sleep(100);}
            }
        }
    }
    private static void downloadAttempt(Activity activity,File file,String address,long expectedSize,String[] validator,int id,JavaScriptReplyProxy response,long end)throws Exception{
        URI current=URI.create(address);
        long offset=expectedSize>0?file.length():0;
        for(int hop=0;hop<4;hop++){
            deadline(end);
            HttpURLConnection connection=(HttpURLConnection)current.toURL().openConnection();
            activeConnection.set(connection);
            try{
                deadline(end);
                connection.setConnectTimeout(10000);connection.setReadTimeout(12000);
                connection.setRequestProperty("User-Agent","Sona3-Android/"+BuildConfig.VERSION_NAME);
                connection.setRequestProperty("Accept","application/octet-stream");
                connection.setInstanceFollowRedirects(false);
                connection.setRequestProperty("Accept-Encoding","identity");
                if(offset>0){
                    connection.setRequestProperty("Range","bytes="+offset+"-");
                    if(validator[0]!=null)connection.setRequestProperty("If-Range",validator[0]);
                }
                int status=connection.getResponseCode();
                if(status>=300&&status<400){
                    String location=connection.getHeaderField("Location");
                    if(location==null)throw new UpdateError("invalid_source");
                    current=current.resolve(location);
                    if(!"https".equals(current.getScheme())||!REDIRECTS.contains(current.getHost())||
                       current.getUserInfo()!=null||(current.getPort()!=-1&&current.getPort()!=443))throw new UpdateError("invalid_source");
                    continue;
                }
                if(status==408||status==429||status>=500)throw new IOException("Temporary HTTP error");
                if(status==416&&offset>0){
                    try(FileOutputStream reset=new FileOutputStream(file,false)){}
                    validator[0]=null;throw new IOException("Restart range");
                }
                if(status==401||status==403)throw new UpdateError("source_forbidden");
                if(status==404||status==410)throw new UpdateError("source_not_found");
                if(status!=200&&status!=206)throw new UpdateError("source_unavailable");
                long announced=connection.getContentLengthLong();
                long totalExpected=expectedSize>0?expectedSize:announced;
                String tag=connection.getHeaderField("ETag");
                if(status==206){
                    Matcher range=CONTENT_RANGE.matcher(String.valueOf(connection.getHeaderField("Content-Range")));
                    boolean valid=offset>0&&expectedSize>0&&range.matches();
                    if(valid){
                        long start=Long.parseLong(range.group(1)),finish=Long.parseLong(range.group(2)),total=Long.parseLong(range.group(3));
                        valid=start==offset&&total==expectedSize&&finish==total-1&&(announced<0||announced==finish-start+1);
                    }
                    if(!valid||(validator[0]!=null&&tag!=null&&!validator[0].equals(tag))){
                        try(FileOutputStream reset=new FileOutputStream(file,false)){}
                        validator[0]=null;throw new IOException("Invalid resume; restart");
                    }
                }else{
                    offset=0;
                    if(expectedSize>0&&announced>0&&announced!=expectedSize)throw new UpdateError("size_mismatch");
                }
                if(announced>LIMIT||totalExpected>LIMIT)throw new UpdateError("size_mismatch");
                validator[0]=tag!=null&&!tag.startsWith("W/")&&tag.startsWith("\"")&&tag.endsWith("\"")?tag:null;
                long remaining=totalExpected>0?totalExpected-offset:LIMIT;
                if(file.getParentFile().getUsableSpace()<remaining+8L*1024*1024)throw new UpdateError("storage_full");
                long total=offset,lastProgress=0;
                try(FileOutputStream out=new FileOutputStream(file,offset>0);InputStream in=connection.getInputStream()){
                    progress(activity,id,response,"downloading",total,totalExpected);
                    byte[] buffer=new byte[65536];int size;
                    while((size=in.read(buffer))!=-1){
                        deadline(end);
                        if(size==0)continue;
                        total+=size;
                        if(total>LIMIT||(totalExpected>0&&total>totalExpected))throw new UpdateError("size_mismatch");
                        try{out.write(buffer,0,size);}catch(IOException write){throw new UpdateError("storage_error");}
                        long now=android.os.SystemClock.elapsedRealtime();
                        if(now-lastProgress>=250){progress(activity,id,response,"downloading",total,totalExpected);lastProgress=now;}
                    }
                    deadline(end);
                    if(totalExpected>0&&total!=totalExpected)throw new IOException("Incomplete response");
                    if(total<=0)throw new UpdateError("size_mismatch");
                    progress(activity,id,response,"downloading",total,total);
                }
                return;
            }finally{activeConnection.compareAndSet(connection,null);connection.disconnect();}
        }
        throw new UpdateError("invalid_source");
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
    private static void progress(Activity activity,int id,JavaScriptReplyProxy response,String stage,long downloaded,long total){
        // JavaScriptReplyProxy is UI-thread only. Never let a detached WebView abort the download.
        activity.runOnUiThread(()->{
            if(activity.isFinishing()||activity.isDestroyed())return;
            try{response.postMessage(new JSONObject().put("id",id).put("progress",true).put("stage",stage)
                .put("downloaded",downloaded).put("total",total>0?total:JSONObject.NULL).toString());}
            catch(org.json.JSONException|RuntimeException ignored){}
        });
    }
    private static void reply(int id,JavaScriptReplyProxy response,boolean ok,String value){
        try{response.postMessage(new JSONObject().put("id",id).put("ok",ok).put(ok?"value":"code",value).toString());}
        catch(org.json.JSONException|RuntimeException ignored){}
    }
}

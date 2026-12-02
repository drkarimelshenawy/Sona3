package com.sona3.app;

import java.util.Map;

final class UpdateNoticeContract {
    static final String TYPE = "appcore_update_v2";
    static final String TOPIC = "appcore_v2_sona3_android_updates";
    static int build(Map<String,String> data, int installed) {
        if (!TYPE.equals(data.get("type")) || !"sona3".equals(data.get("projectId")) ||
            !"android".equals(data.get("platform")) || !"production".equals(data.get("channel"))) return 0;
        String id=data.get("appcoreNotificationId"), version=data.get("versionCode");
        if (id==null || !id.matches("(?i)[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}") ||
            version==null || !version.matches("[1-9][0-9]{0,9}")) return 0;
        try { int n=Integer.parseInt(version); return n>installed && n<=2100000000?n:0; }
        catch (NumberFormatException e) { return 0; }
    }
    static boolean active(int target,int installed,long version,String mode,long minimum,long available,long mandatory,
                          boolean stopped,long now,String name,String url,long size,String sha,String signer) {
        if (target<=installed || target!=version || version>2100000000 || stopped || minimum<0 || minimum>version ||
            available<0 || mandatory<0 || available>now || name==null || name.isEmpty() ||
            !("optional".equals(mode)||"required".equals(mode)||"deadline".equals(mode)||"scheduled".equals(mode)) ||
            ("scheduled".equals(mode)&&available==0) || ("deadline".equals(mode)&&(mandatory==0||mandatory<=available)) ||
            sha==null || !sha.matches("[a-f0-9]{64}") || signer==null || !signer.matches("[a-f0-9]{64}") ||
            url==null || size<1 || size>100L*1024*1024) return false;
        String central="https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-sona3-"+sha+"/signed.apk";
        if (central.equals(url)) return size<=90L*1024*1024;
        String prefix="https://github.com/drkarimelshenawy/Sona3/releases/download/";
        if (!url.startsWith(prefix)) return false;
        String tail=url.substring(prefix.length());
        return tail.matches("[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\\.apk") && !tail.startsWith("./") && !tail.startsWith("../");
    }
}

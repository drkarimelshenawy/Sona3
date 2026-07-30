/* Sona3 V6.1.8 — authoritative version lock and owned application splash. */
(function(){
  "use strict";
  if(window.__SONA3_V618_RELEASE__) return;
  window.__SONA3_V618_RELEASE__=true;
  var VERSION="v6.2.0",BUILD="v620-20260730-remediation2";
  function safe(fn){try{return fn();}catch(_){return undefined;}}
  function applyVersion(){
    if(window.__SONA3_V620_VERSION_OWNER__&&window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply){return window.SONA3_VERSION_SYNC.apply(window.SONA3_VERSION_SYNC.get(),{persist:true,source:"v618-compat"});}
    window.__SONA3_APP_VERSION__=VERSION;window.__SONA3_RUNTIME_VERSION__=VERSION;window.__SONA3_APP_VERSION_LABEL__="الإصدار "+VERSION;window.__SONA3_BUILD_TAG__=BUILD;
    if(window.SONA3_CONFIG){window.SONA3_CONFIG.appVersion=VERSION;window.SONA3_CONFIG.releaseCode=BUILD;}
    safe(function(){if(window.appSettings)window.appSettings.appVersion=VERSION;});
    safe(function(){if(typeof appSettings!=="undefined")appSettings.appVersion=VERSION;});
    safe(function(){localStorage.setItem("sona3.runtime.version",VERSION);});
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-app-version],[data-sona3-version]").forEach(function(node){node.textContent=(node.id==="loginVersionBadge"||node.id==="sidebarVersionBadge"||node.classList.contains("dt-version-footer"))?"الإصدار "+VERSION:VERSION;});
    var chip=document.getElementById("homeVersionChip");if(chip)chip.textContent=VERSION;
    var input=document.getElementById("designAppVersion");if(input&&document.activeElement!==input){input.value=VERSION;input.placeholder="مثال: "+VERSION;}
    if(typeof window.sona3ApplyVersionLabels==="function")window.sona3ApplyVersionLabels();
    return VERSION;
  }
  function hideSplash(){
    var splash=document.getElementById("sona3AppSplash");if(!splash)return;
    splash.classList.add("is-hidden");
    window.setTimeout(function(){if(splash.classList.contains("is-hidden"))splash.setAttribute("aria-hidden","true");},450);
  }
  function wrapBootOutcome(name){
    var original=window[name];if(typeof original!=="function"||original.__sona3V618Wrapped)return;
    var wrapped=function(){var result=original.apply(this,arguments);hideSplash();return result;};
    wrapped.__sona3V618Wrapped=true;window[name]=wrapped;
  }
  function boot(){
    document.documentElement.classList.add("sona3-css-ready");
    applyVersion();wrapBootOutcome("showApp");wrapBootOutcome("showLogin");
    document.addEventListener("sona3:session-ready",function(){applyVersion();}, {once:false});
    document.addEventListener("sona3:version-changed",function(){applyVersion();});
    window.addEventListener("storage",function(event){if(event.key==="sona3.runtime.version"&&event.newValue)applyVersion();});
    document.addEventListener("click",function(event){
      var link=event.target&&event.target.closest&&event.target.closest("a[data-sona3-r2-key]");
      var key=link&&link.getAttribute("data-sona3-r2-key");
      if(!key||!window.SONA3_SECURE_IMAGES||typeof window.SONA3_SECURE_IMAGES.refreshUrlFor!=="function")return;
      event.preventDefault();
      var popup=window.open("about:blank","_blank");
      window.SONA3_SECURE_IMAGES.refreshUrlFor(key).then(function(url){if(url){if(popup)popup.location.href=url;else window.location.href=url;}else{if(popup)popup.close();if(typeof window.showToast==="function")window.showToast("تعذر الحصول على رابط آمن للمرفق","error",4200);}}).catch(function(){if(popup)popup.close();if(typeof window.showToast==="function")window.showToast("تعذر تجديد رابط المرفق","error",4200);});
    },true);
    // لا نخفي الشاشة هنا: ظهور loginScreen في HTML الأولي ليس حسمًا للجلسة.
    // يتم الإخفاء حصريًا بعد showApp أو showLogin من مسار المصادقة.
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();

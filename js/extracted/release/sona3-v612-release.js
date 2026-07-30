/* Sona3 V6.1.2 — final regression guard for notifications, auth route and user scope. */
(function(){
  "use strict";
  if(window.__SONA3_V612_RELEASE__) return;
  window.__SONA3_V612_RELEASE__=true;
  // احتفظ بإصلاحات V6.1.2 فقط؛ يمنع هذا الملف فرض رقمها على V6.1.7.
  var VERSION="v6.2.0";

  function meaningful(node){
    if(!node) return false;
    var text=String(node.textContent||"").replace(/[×✕✖\u200B-\u200D\uFEFF]/g,"").trim();
    if(text) return true;
    return Array.from(node.querySelectorAll("input,select,textarea,a[href],button")).some(function(control){
      if(control.tagName!=="BUTTON") return true;
      var label=[control.getAttribute("aria-label"),control.getAttribute("title"),control.textContent]
        .filter(Boolean).join(" ").replace(/[×✕✖\u200B-\u200D\uFEFF]/g,"").trim();
      return !!label && !/^(إغلاق|اغلاق|close)(\s+الإشعار)?$/i.test(label);
    });
  }
  function cleanupEmptyArtifacts(root){
    root=root||document;
    var selector=".notification-bar,.v4-sync-alert-bar,[data-update-notice],.pwa-update-banner,.update-notice";
    if(root.nodeType===1 && root.matches && root.matches(selector) && !meaningful(root)) root.remove();
    if(!root.querySelectorAll) return;
    root.querySelectorAll(selector).forEach(function(node){
      if(!meaningful(node)) node.remove();
    });
    var host=document.getElementById("notificationBarHost");
    if(host && !meaningful(host)){ host.replaceChildren(); host.style.display="none"; }
    else if(host){ host.style.display=""; }
  }
  function clearConnectionState(){
    var node=document.getElementById("v608ConnectionState");
    if(node){node.textContent="";node.hidden=true;node.className="v608-connection-state info";}
    if(window.SONA3_V608&&window.SONA3_V608.clearConnectionState) try{window.SONA3_V608.clearConnectionState();}catch(_){}
  }
  function applyVersion(){
    if(window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply) window.SONA3_VERSION_SYNC.apply(VERSION,true);
    else document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-sona3-version]").forEach(function(n){n.textContent="الإصدار "+VERSION;});
  }
  function warnMissingScope(event){
    var user=event&&event.detail&&event.detail.user || (window.SONA3_SESSION_MANAGER&&window.SONA3_SESSION_MANAGER.getUser&&window.SONA3_SESSION_MANAGER.getUser()) || window.currentUser;
    if(!user||user.allowedAllRegions===true) return;
    var role=String(user.roleCode||user.role||"").toLowerCase().replace(/[\s-]+/g,"_");
    if(!["volunteer","data_entry","region_manager"].includes(role)) return;
    if(Array.isArray(user.allowedRegionsList)&&user.allowedRegionsList.length) return;
    if(typeof window.showToast==="function") window.showToast("هذا الحساب لا توجد له منطقة مخصصة؛ راجع مناطق المستخدم من إدارة المستخدمين.","warning",5000);
  }
  function installFallbackAuthRoute(){
    var oldLogout=window.logout;
    if(typeof oldLogout==="function"&&!oldLogout.__v612){
      var wrapped=function(){var result=oldLogout.apply(this,arguments);try{if(window.SONA3_NAVIGATION_MANAGER)window.SONA3_NAVIGATION_MANAGER.setLoginRoute();}catch(_){}return result;};
      wrapped.__v612=true;window.logout=wrapped;
    }
  }
  function boot(){
    applyVersion();cleanupEmptyArtifacts();installFallbackAuthRoute();
    var cleanupTimer=0,pendingRoots=new Set();
    var artifactSelector=".notification-bar,.v4-sync-alert-bar,[data-update-notice],.pwa-update-banner,.update-notice,#notificationBarHost";
    function relevantRoot(node){
      if(!node||node.nodeType!==1)return false;
      return !!((node.matches&&node.matches(artifactSelector))||(node.querySelector&&node.querySelector(artifactSelector)));
    }
    var observer=new MutationObserver(function(mutations){
      mutations.forEach(function(m){Array.from(m.addedNodes||[]).forEach(function(n){if(relevantRoot(n))pendingRoots.add(n);});});
      if(!pendingRoots.size||cleanupTimer)return;
      cleanupTimer=setTimeout(function(){
        cleanupTimer=0;
        var roots=Array.from(pendingRoots);pendingRoots.clear();
        roots.forEach(cleanupEmptyArtifacts);cleanupEmptyArtifacts();
      },80);
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }
  document.addEventListener("sona3:session-ready",function(e){clearConnectionState();cleanupEmptyArtifacts();warnMissingScope(e);});
  document.addEventListener("sona3:data-refresh-success",clearConnectionState);
  window.addEventListener("online",function(){clearConnectionState();cleanupEmptyArtifacts();});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
  window.__SONA3_V612_BUILD__=Object.freeze({version:VERSION,releaseCode:"v620-20260730-remediation2"});
})();

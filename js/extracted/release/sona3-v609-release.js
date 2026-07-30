/* Sona3 V6.0.9 — security and atomic-data stability runtime. */
(function(){
  "use strict";
  if(window.__SONA3_V609_RELEASE_RUNTIME__) return;
  window.__SONA3_V609_RELEASE_RUNTIME__=true;

  var initialUser=(window.SONA3_SESSION_MANAGER&&window.SONA3_SESSION_MANAGER.getUser&&window.SONA3_SESSION_MANAGER.getUser())||window.currentUser||null;
  var authoritativeRegions=initialUser&&Array.isArray(initialUser.allowedRegionsList)?initialUser.allowedRegionsList.slice():[];
  var authoritativeRegionIds=initialUser&&Array.isArray(initialUser.allowedRegionIds)?initialUser.allowedRegionIds.slice():[];
  var hasAuthoritativeContext=!!initialUser;

  function sameList(a,b){
    a=Array.isArray(a)?a.map(String):[];
    b=Array.isArray(b)?b.map(String):[];
    return a.length===b.length && a.every(function(v,i){return v===b[i];});
  }

  function captureContext(event){
    var detail=event&&event.detail||{};
    var context=detail.context||{};
    var user=detail.user || (window.SONA3_SESSION_MANAGER&&window.SONA3_SESSION_MANAGER.getUser&&window.SONA3_SESSION_MANAGER.getUser());
    authoritativeRegions=Array.isArray(context.allowed_regions)?context.allowed_regions.slice():(user&&Array.isArray(user.allowedRegionsList)?user.allowedRegionsList.slice():[]);
    authoritativeRegionIds=Array.isArray(context.allowed_region_ids)?context.allowed_region_ids.slice():(user&&Array.isArray(user.allowedRegionIds)?user.allowedRegionIds.slice():[]);
    hasAuthoritativeContext=true;
    enforceRegionContext();
  }

  function enforceRegionContext(){
    if(!hasAuthoritativeContext) return;
    var manager=window.SONA3_SESSION_MANAGER;
    var user=manager&&manager.getUser?manager.getUser():window.currentUser;
    if(!user) return;
    var changed=!sameList(user.allowedRegionsList,authoritativeRegions)||!sameList(user.allowedRegionIds,authoritativeRegionIds);
    if(!changed) return;
    user.allowedRegionsList=authoritativeRegions.slice();
    user.allowedRegionIds=authoritativeRegionIds.slice();
    user.allowedRegions=user.allowedRegionsList.join("|");
    user.AllowedRegions=user.allowedRegions;
    if(manager&&manager.saveUser) manager.saveUser(user,true);
    else{
      window.currentUser=user;
      try{localStorage.setItem("currentUser",JSON.stringify(user));}catch(_){}
    }
  }

  function applySecurityOverrideUi(){
    var manager=window.SONA3_SESSION_MANAGER;
    var current=manager&&manager.getUser?manager.getUser():window.currentUser;
    var owner=manager&&manager.isSuper?manager.isSuper(current):false;
    ["userFormAllowedAllRegions","permBypassAddPassword","permBypassEditPassword","permBypassDeletePassword"].forEach(function(id){
      var input=document.getElementById(id);if(!input)return;
      input.disabled=!owner;
      input.setAttribute("aria-disabled",owner?"false":"true");
      var row=input.closest("label")||input.parentElement;
      if(row){
        row.classList.toggle("permission-dependent-disabled",!owner);
        row.title=owner?"":"Security Override — متاح للـ Owner فقط";
      }
    });
  }

  function verifyAtomicWriteOwner(){
    var names=["submitForm","saveEdit"];
    function ownerOf(fn){
      var cursor=fn,depth=0;
      while(typeof cursor==="function"&&depth++<8){
        if(cursor.__sona3Owner)return cursor.__sona3Owner;
        cursor=cursor.__sona3Original;
      }
      return "";
    }
    var ok=names.every(function(name){var owner=ownerOf(window[name]);return owner==="supabase-v618"||owner==="supabase-v069";});
    if(!ok) console.error("V6.0.9 atomic case write owner was replaced by another runtime");
    return ok;
  }

  document.addEventListener("sona3:session-ready",captureContext);
  document.addEventListener("sona3:permissions-changed",function(){enforceRegionContext();applySecurityOverrideUi();});
  document.addEventListener("sona3:request-permission-refresh",function(){setTimeout(enforceRegionContext,300);});
  window.addEventListener("focus",enforceRegionContext);
  document.addEventListener("click",function(event){
    if(event.target&&event.target.closest&&event.target.closest("[onclick*='editUserInForm'],[onclick*='showUserForm']")) setTimeout(applySecurityOverrideUi,0);
  },true);

  function boot(){
    applySecurityOverrideUi();
    verifyAtomicWriteOwner();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",boot,{once:true}); else boot();

  window.SONA3_V609=Object.freeze({
    version:"6.0.9",
    releaseCode:"v609-security-stability-20260714",
    enforceRegionContext:enforceRegionContext,
    applySecurityOverrideUi:applySecurityOverrideUi,
    verifyAtomicWriteOwner:verifyAtomicWriteOwner
  });
})();

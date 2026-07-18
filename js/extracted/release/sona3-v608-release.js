/* Sona3 V6.0.8 — final health/profile/session/recent-details stability runtime. */
(function(){
  "use strict";
  if(window.__SONA3_V608_RELEASE_RUNTIME__) return;
  window.__SONA3_V608_RELEASE_RUNTIME__ = true;

  var schemaRefreshStarted = false;
  var reconnectTimer = null;
  var connectionStateHideTimer = null;

  function user(){
    return window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser
      ? window.SONA3_SESSION_MANAGER.getUser()
      : window.currentUser;
  }

  function syncIdentity(){
    var current = user();
    if(!current || !current.username || !current.roleCode) return false;
    try{
      window.currentUser = current;
      if(typeof currentUser !== "undefined") currentUser = current;
      localStorage.setItem("currentUser",JSON.stringify(current));
    }catch(_){}
    try{
      if(window.SONA3_LEGACY_AUTH && typeof window.SONA3_LEGACY_AUTH.updateUserIdentity === "function"){
        window.SONA3_LEGACY_AUTH.updateUserIdentity();
      }
      if(typeof window.applyPermissions === "function") window.applyPermissions();
      if(typeof window.applyPermissionLocks === "function") window.applyPermissionLocks();
      if(window.SONA3_PERMISSION_GUARD && typeof window.SONA3_PERMISSION_GUARD.apply === "function") window.SONA3_PERMISSION_GUARD.apply();
    }catch(_){}
    return true;
  }

  function verifyHealthSection(){
    var roots = [document.getElementById("caseFormEngineAddRoot"),document.getElementById("dynamicEditCaseFormRoot")].filter(Boolean);
    var missing = roots.some(function(root){
      var section = root.querySelector('[data-case-section="health"]');
      return section && section.querySelectorAll("[data-case-field-key]").length < 1;
    });
    if(missing && !schemaRefreshStarted && typeof window.refreshCaseFormSchema === "function"){
      schemaRefreshStarted = true;
      Promise.resolve(window.refreshCaseFormSchema()).catch(function(error){
        console.warn("health schema refresh failed",error && error.message || error);
      }).finally(function(){setTimeout(function(){schemaRefreshStarted=false;},800);});
    }
  }

  function showConnectionState(text,kind){
    if(connectionStateHideTimer){ clearTimeout(connectionStateHideTimer); connectionStateHideTimer=null; }
    var node = document.getElementById("v608ConnectionState");
    if(!node){
      node = document.createElement("div");
      node.id = "v608ConnectionState";
      node.setAttribute("role","status");
      node.setAttribute("aria-live","polite");
      document.body.appendChild(node);
    }
    node.className = "v608-connection-state " + (kind || "info");
    node.textContent = text || "";
    node.hidden = !text;
    if(text && kind === "warning"){
      connectionStateHideTimer=setTimeout(function(){
        if(node && node.classList.contains("warning")){ node.textContent=""; node.hidden=true; }
      },4500);
    }
  }

  function refreshSessionProfile(delay){
    if(reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(async function(){
      reconnectTimer = null;
      if(!window.SONA3_SESSION_MANAGER || typeof window.SONA3_SESSION_MANAGER.refreshContextStrict !== "function") return;
      try{
        showConnectionState("جارٍ تحديث الجلسة...","info");
        var refreshed = await window.SONA3_SESSION_MANAGER.refreshContext(false);
        if(refreshed) window.SONA3_SESSION_MANAGER.saveUser(refreshed, true);
        syncIdentity();
        showConnectionState("","");
      }catch(error){
        var online = navigator.onLine !== false;
        showConnectionState(online ? "تعذر تحديث بيانات المستخدم؛ ستتم إعادة المحاولة تلقائيًا." : "لا يوجد اتصال؛ سيبقى تسجيل الدخول محفوظًا حتى عودة الشبكة.","warning");
        // لا تحوّل فشل الشبكة إلى polling سريع؛ التجديد التالي في الخلفية فقط.
        if(user()) refreshSessionProfile(30000);
      }
    },Math.max(30000,Number(delay) || 30000));
  }

  function onReady(){
    syncIdentity();
    verifyHealthSection();
    setTimeout(verifyHealthSection,250);
  }

  document.addEventListener("sona3:session-ready",function(){ showConnectionState("",""); onReady(); });
  document.addEventListener("sona3:data-refresh-success",function(){ showConnectionState("",""); });
  document.addEventListener("sona3:permissions-changed",syncIdentity);
  window.addEventListener("online",function(){showConnectionState("","");});
  window.addEventListener("pageshow",function(){syncIdentity();verifyHealthSection();});

  var observer = new MutationObserver(function(mutations){
    var relevant = mutations.some(function(m){
      return Array.prototype.some.call(m.addedNodes || [],function(node){
        return node && node.nodeType === 1 && (node.id === "caseFormEngineAddRoot" || node.id === "dynamicEditCaseFormRoot" || node.querySelector && node.querySelector('[data-case-section="health"]'));
      });
    });
    if(relevant) setTimeout(verifyHealthSection,0);
  });

  function boot(){
    if(document.body) observer.observe(document.body,{childList:true,subtree:true});
    onReady();
  }

  window.SONA3_V608 = Object.freeze({
    version:"6.0.8",
    releaseCode:"v608-final-health-profile-session-20260714",
    syncIdentity:syncIdentity,
    verifyHealthSection:verifyHealthSection,
    refreshSessionProfile:refreshSessionProfile,
    clearConnectionState:function(){showConnectionState("","");}
  });

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",boot,{once:true});
  else boot();
})();

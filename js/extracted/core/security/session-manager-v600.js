/* Sona3 V6.0.7 — authoritative session and permission facade. */
(function(){
  "use strict";
  if(window.SONA3_SESSION_MANAGER) return;

  var CONFIG = window.SONA3_CONFIG || {};
  var SESSION_KEY = "sona3_v067_supabase_session";
  var USER_KEY = "currentUser";
  var NETWORK_TIMEOUT_MS = Math.max(5000, Number(CONFIG.networkTimeoutMs) || 20000);
  var FALLBACKS = {
    // الصلاحيات الدقيقة لا ترث canExport العامة. الأسماء القديمة أدناه
    // توافقية فقط لحسابات تم حفظها قبل توحيد المفاتيح.
    canExtractData:["canExportCaseReports"], canExportCSV:"canExport", canExportExcel:"canExport",
    canExportPDF:"canExport", canExportImagesZip:["canExportCardImages","canPrintCardImages"], canPrintCards:["canPrintCardImages","canExportCardImages"],
    canManageTemplates:"canExport",
    canOpenSettings:["canSettings","canManageSystem"],
    canOpenDistribution:["canManageDistribution","canDirectDeliveryOnly"],
    canViewMedical:"canManageMedical", canAddMedical:"canManageMedical", canEditMedical:"canManageMedical",
    canApproveMedical:"canManageMedical", canDeleteMedical:"canManageMedical"
  };

  function safeParse(value){ try{return JSON.parse(value || "null");}catch(_){return null;} }

  function debug(stage, detail, level){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.log === "function") return window.SONA3_LOADING_DEBUG.log("session."+stage,detail||{},level);
    try{ console[level === "error" ? "error" : level === "warn" ? "warn" : "info"]("[SONA3:SESSION]",stage,detail||{}); }catch(_){ }
  }
  function timeoutError(label){
    var error=new Error("انتهت مهلة "+label);
    error.name="TimeoutError";error.code="SONA3_TIMEOUT";error.timeoutMs=NETWORK_TIMEOUT_MS;
    return error;
  }
  function bool(value){ return value === true || String(value || "").toLowerCase() === "true" || String(value) === "1"; }
  function roleOf(user){ return String(user && (user.roleCode || user.role) || "").trim().toLowerCase().replace(/[\s-]+/g,"_"); }
  function isSuper(user){ var role=roleOf(user); return role === "super_admin" || role === "superadmin" || role === "owner" || role === "system_owner"; }
  function getSession(){ return safeParse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session"))); }
  function getUser(){ return window.currentUser || safeParse(localStorage.getItem(USER_KEY)); }
  function saveUser(user, silent){
    var clean = user || null;
    try{ window.currentUser = clean; }catch(_){}
    try{ if(typeof currentUser !== "undefined") currentUser = clean; }catch(_){}
    if(clean) localStorage.setItem(USER_KEY, JSON.stringify(clean)); else localStorage.removeItem(USER_KEY);
    if(!silent) document.dispatchEvent(new CustomEvent("sona3:permissions-changed", {detail:{user:clean}}));
    return clean;
  }
  function clear(){
    if (window.Sona3Platform?.sessionStorage) window.Sona3Platform.sessionStorage.remove(); else localStorage.removeItem("sona3_v067_supabase_session");
    localStorage.removeItem(USER_KEY);
    saveUser(null, true);
    document.dispatchEvent(new CustomEvent("sona3:session-cleared"));
  }
  var SETTINGS_CHILDREN = new Set(["canManageUsers","canManagePasswords","canViewLogs","canManageRegions","canEditDesign","canManageNotifications"]);
  var MEDICAL_CHILDREN = new Set(["canViewMedical","canAddMedical","canEditMedical","canApproveMedical","canDeleteMedical"]);
  function rawPermission(permission, user){
    var effective = user && user.effectivePermissions;
    if(effective && Object.prototype.hasOwnProperty.call(effective, permission)) return bool(effective[permission]);
    if(Object.prototype.hasOwnProperty.call(user, permission)) return bool(user[permission]);
    var fallback = FALLBACKS[permission];
    if(Array.isArray(fallback)) return fallback.some(function(p){ return rawPermission(p, user); });
    return fallback ? rawPermission(fallback, user) : false;
  }
  function hasPermission(permission, user){
    user = user || getUser();
    if(!user || !permission) return false;
    if(isSuper(user)) return true;
    if(SETTINGS_CHILDREN.has(permission) && !(rawPermission("canSettings",user) || rawPermission("canManageSystem",user))) return false;
    if(MEDICAL_CHILDREN.has(permission) && rawPermission("canManageMedical",user)) return true;
    if(MEDICAL_CHILDREN.has(permission) && permission !== "canViewMedical" && !rawPermission("canViewMedical",user)) return false;
    return rawPermission(permission,user);
  }
  function snakeToCamel(key){ return String(key || "").replace(/_([a-z])/g,function(_,c){return c.toUpperCase();}); }
  function contextToUser(context){
    context = context || {};
    var p = context.profile || {};
    var permissions = context.permissions || {};
    var user = {
      id:p.id, userId:p.id, username:p.username,
      displayName:p.display_name || p.username,
      roleCode:p.role_code || "volunteer",
      role:p.role_code === "super_admin" ? "SuperAdmin" : p.role_code === "admin" ? "Admin" : p.role_code,
      roleLabel:context.role_label || p.role_code || "User",
      isActive:p.is_active !== false && !p.deleted_at,
      allowedAllRegions:!!p.allowed_all_regions,
      allowedRegionsList:Array.isArray(context.allowed_regions) ? context.allowed_regions : [],
      allowedRegionIds:Array.isArray(context.allowed_region_ids) ? context.allowed_region_ids : [],
      bypassAddPassword:!!p.bypass_add_password,
      bypassEditPassword:!!p.bypass_edit_password,
      bypassDeletePassword:!!p.bypass_delete_password,
      sessionContext:true,
      contextVersion:String(context.context_version || ""),
      contextStamp:String(context.permission_stamp || ""),
      contextRefreshedAt:Date.now(),
      scopeConfigured:context.scope_configured !== false,
      scopeIssue:String(context.scope_issue || "")
    };
    user.allowedRegions = user.allowedRegionsList.join("|");
    user.AllowedRegions = user.allowedRegions;
    user.effectivePermissions = {};
    Object.keys(permissions).forEach(function(key){
      var camel = snakeToCamel(key);
      user[camel] = !!permissions[key];
      user.effectivePermissions[camel] = !!permissions[key];
    });
    user.canOpenDistribution = !!(user.canManageDistribution || user.canDirectDeliveryOnly);
    user.canOpenSettings = !!(user.canSettings || user.canManageSystem);
    return user;
  }
  async function refreshContextStrict(){
    var startedAt=Date.now();
    debug("context.refresh.start",{});
    var session = getSession();
    if(!session || !session.access_token) throw new Error("جلسة الدخول غير صالحة");
    async function fetchContext(rpcName){
      var controller=typeof AbortController === "function" ? new AbortController() : null;
      var timer=controller ? setTimeout(function(){controller.abort();},NETWORK_TIMEOUT_MS) : null;
      try{
        debug("context.request.start",{rpcName:rpcName,timeoutMs:NETWORK_TIMEOUT_MS});
        var response = await fetch(CONFIG.supabaseUrl + "/rest/v1/rpc/" + rpcName, {
          method:"POST",
          headers:{
            apikey:CONFIG.supabaseAnonKey,
            Authorization:"Bearer " + session.access_token,
            "Content-Type":"application/json"
          },
          body:"{}",
          cache:"no-store",
          signal:controller ? controller.signal : undefined
        });
        var text = await response.text();
        var data = null;
        try{ data = text ? JSON.parse(text) : null; }catch(_){ data = null; }
        if(!response.ok || !data){
          var failure=new Error(data && (data.message || data.error) || "تعذر تحديث جلسة المستخدم");
          failure.status=response.status;
          throw failure;
        }
        debug("context.request.success",{rpcName:rpcName,status:response.status});
        return data;
      }catch(error){
        if(error && error.name === "AbortError") error=timeoutError("تحديث جلسة المستخدم");
        debug("context.request.failure",{rpcName:rpcName,message:error && error.message || String(error)},"warn");
        throw error;
      }finally{
        if(timer) clearTimeout(timer);
      }
    }
    var data;
    try{ data = await fetchContext("current_app_context_v612"); }
    catch(v612Error){
      try{ data = await fetchContext("current_app_context_v610"); }
      catch(v610Error){
        try{ data = await fetchContext("current_app_context_v609"); }
        catch(v609Error){
          try{ data = await fetchContext("current_app_context_v607"); }
          catch(v607Error){ data = await fetchContext("current_app_context"); }
        }
      }
    }
    var previous = getUser();
    var user = contextToUser(data);
    if(!user.id || !user.isActive) throw new Error("الحساب غير مفعل");
    var changed = !previous || String(previous.id || previous.userId || "") !== String(user.id) ||
      String(previous.contextVersion || "") !== String(user.contextVersion || "") ||
      String(previous.contextStamp || "") !== String(user.contextStamp || "") ||
      String(previous.allowedRegions || "") !== String(user.allowedRegions || "");
    saveUser(user, !changed);
    if(changed) document.dispatchEvent(new CustomEvent("sona3:session-ready", {detail:{user:user, context:data}}));
    debug("context.refresh.success",{userId:user.id,roleCode:user.roleCode,changed:changed,durationMs:Date.now()-startedAt});
    return user;
  }

  var lastContextRefreshAt = 0;
  var refreshInFlight = null;
  function refreshContextSafely(force){
    var now = Date.now();
    // Permission context is refreshed conservatively and never because of focus/sidebar activity.
    if(!force && now - lastContextRefreshAt < 5 * 60 * 1000) return Promise.resolve(getUser());
    if(refreshInFlight) return refreshInFlight;
    refreshInFlight = refreshContextStrict().then(function(user){ lastContextRefreshAt=Date.now(); return user; })
      .catch(function(error){ console.warn("permission context refresh skipped", error && error.message || error); return getUser(); })
      .finally(function(){ refreshInFlight=null; });
    return refreshInFlight;
  }
  function schedulePermissionRefresh(force){ if(getSession()) refreshContextSafely(!!force); }
  document.addEventListener("sona3:request-permission-refresh",function(){ schedulePermissionRefresh(true); });
  // Background permission refresh only; focus/pageshow/sidebar activity never reloads section data.
  window.setInterval(function(){
    if(document.visibilityState === "visible" && !window.__SONA3_MEDICAL_FORM_ACTIVE__) schedulePermissionRefresh(false);
  }, 10 * 60 * 1000);

  window.SONA3_SESSION_MANAGER = Object.freeze({
    getSession:getSession, getUser:getUser, saveUser:saveUser, clear:clear,
    hasPermission:hasPermission, isSuper:isSuper,
    refreshContext:refreshContextSafely,
    refreshContextStrict:refreshContextStrict,
    invalidatePermissions:function(){ lastContextRefreshAt=0; return refreshContextSafely(true); },
    sessionKey:SESSION_KEY
  });
})();

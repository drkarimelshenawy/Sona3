/* ============================================================
   Sona3 v068 — Supabase auth bridge for v050
   Scope: replace login/init session with Supabase Auth before
   the v050 bootstrap calls initApp().
   ============================================================ */
(function(){
  "use strict";
  if(window.__SONA3_V068_SUPABASE_AUTH_BRIDGE__) return;
  window.__SONA3_V068_SUPABASE_AUTH_BRIDGE__ = true;

  const CONFIG = window.SONA3_CONFIG || {};
  const SUPABASE_URL = CONFIG.supabaseUrl || "https://rnliavliecgcfpocriya.supabase.co";
  const ANON_KEY = CONFIG.supabaseAnonKey || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJubGlhdmxpZWNnY2Zwb2NyaXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NDQ4NDksImV4cCI6MjA5NzUyMDg0OX0.RLARW5ieM487Tyi2Eh-15hg7S_VYHWk8mtG6i1R7Z7I";
  const EMAIL_DOMAIN = "sona3-test.local";
  const SESSION_KEY = "sona3_v067_supabase_session";
  const workAccountNotice = document.getElementById("workAccountDirectoryNotice");
  if (workAccountNotice && CONFIG.enableWorkAccountDirectory === true) workAccountNotice.hidden = false;

  // The original session token goes only back to this app's existing Supabase
  // project. That broker validates the staff account through Supabase; the browser
  // never forwards account details or its session credentials to AppCore.
  function reportFreshWorkAccount(session){
    if (CONFIG.enableWorkAccountDirectory !== true || !workAccountNotice ||
        workAccountNotice.hidden || !session?.access_token) return;
    const versionCode = Number(/-b([0-9]+)$/.exec(CONFIG.releaseCode || "")?.[1]);
    if (!Number.isSafeInteger(versionCode) || versionCode < 1) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try{
      void fetch(SUPABASE_URL + "/functions/v1/sona3-work-account", {
        method:"POST",redirect:"error",credentials:"omit",cache:"no-store",
        headers:{Authorization:"Bearer " + session.access_token,apikey:ANON_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({versionCode}),signal:controller.signal,
      }).catch(() => {}).finally(() => clearTimeout(timeout));
    }catch(_){ clearTimeout(timeout); }
  }

  let refreshInFlight = null;
  let profileRefreshTimer = null;
  let profileRefreshRetryDelay = 30000;
  let startupDataInFlight = null;
  const NETWORK_TIMEOUT_MS = Math.max(5000, Number(CONFIG.networkTimeoutMs) || 20000);
  const SESSION_STAGE_TIMEOUT_MS = Math.max(10000, Number(CONFIG.sessionStageTimeoutMs) || 30000);
  const CASES_STAGE_TIMEOUT_MS = Math.max(15000, Number(CONFIG.startupStageTimeoutMs) || 35000);

  const PERMISSIONS = [
    "canView","canDetailedSearch","canAdd","canEdit","canDelete","canExport","canSettings",
    "canExtractData","canExportCaseReports","canExportCSV","canExportExcel","canExportPDF","canExportImagesZip","canExportCardImages","canPrintCards","canPrintCardImages",
    "canViewImages","canManageTemplates","canManageUsers","canManagePasswords","canViewLogs",
    "canManageRegions","canEditDesign","canManageNotifications","canOpenOperationsCenter","canManageDistribution",
    "canDirectDeliveryOnly","canManageSystem","canViewMedical","canAddMedical","canEditMedical",
    "canApproveMedical","canDeleteMedical","canManageMedical"
  ];

  function safe(fn, fallback){
    try{ return fn(); }catch(_){ return fallback; }
  }

  function debug(stage, detail, level){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.log === "function"){
      return window.SONA3_LOADING_DEBUG.log("auth." + stage, detail || {}, level);
    }
    try{ console[level === "error" ? "error" : level === "warn" ? "warn" : "info"]("[SONA3:AUTH]", stage, detail || {}); }catch(_){ }
  }

  function timeoutError(label, ms){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.timeoutError === "function") return window.SONA3_LOADING_DEBUG.timeoutError(label, ms);
    const error = new Error("انتهت مهلة " + label);
    error.name = "TimeoutError";
    error.code = "SONA3_TIMEOUT";
    error.timeoutMs = ms;
    return error;
  }

  function withTimeout(promise, ms, label){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.withTimeout === "function"){
      return window.SONA3_LOADING_DEBUG.withTimeout(promise, ms, "auth." + label);
    }
    let timer = null;
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function(_, reject){ timer = setTimeout(function(){ reject(timeoutError(label, ms)); }, ms); })
    ]).finally(function(){ if(timer) clearTimeout(timer); });
  }

  function releaseStartupLoaders(reason){
    try{
      if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.releaseStartupLoaders === "function"){
        window.SONA3_LEGACY_UI.releaseStartupLoaders(reason || "auth.finally");
      }
    }catch(error){ debug("loader-release.failure", error, "warn"); }
  }

  let nonCriticalStartupScheduled = false;
  function scheduleNonCriticalStartup(trigger){
    if(nonCriticalStartupScheduled) return;
    nonCriticalStartupScheduled = true;
    const run = function(){
      const tasks = [];
      if(typeof loadRegions === "function"){
        tasks.push(withTimeout(loadRegions(), NETWORK_TIMEOUT_MS, "idle-regions").catch(function(error){
          debug("noncritical.regions.skipped", error, "warn");
        }));
      }
      if(typeof loadActiveNotifications === "function"){
        tasks.push(Promise.resolve().then(function(){ return loadActiveNotifications(trigger || "startup-idle"); }).catch(function(error){
          debug("noncritical.notifications.skipped", error, "warn");
        }));
      }
      Promise.allSettled(tasks).finally(function(){
        debug("noncritical.complete", {trigger:trigger || "startup-idle",tasks:tasks.length});
      });
    };
    if(typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, {timeout:1800});
    else window.setTimeout(run, 900);
  }

  function startCasesInBackground(trigger, forceRefresh){
    if(startupDataInFlight){
      debug("cases.background.join", {trigger:trigger || "unknown"});
      return startupDataInFlight;
    }
    debug("cases.background.start", {trigger:trigger || "unknown",forceRefresh:!!forceRefresh,timeoutMs:CASES_STAGE_TIMEOUT_MS});
    window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
    window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__ = Number(window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__ || 0) + 1;
    startupDataInFlight = Promise.resolve().then(function(){
      return withTimeout(loadCSV(!!forceRefresh), CASES_STAGE_TIMEOUT_MS, "background-cases");
    }).then(function(rows){
      debug("cases.background.success", {trigger:trigger || "unknown",rows:Array.isArray(rows) ? rows.length : 0});
      return rows;
    }).catch(function(error){
      debug("cases.background.failure", error, "warn");
      console.warn("Background case load delayed", error);
      if(typeof showToast === "function") showToast("تم فتح النظام، وتعذر تحديث الحالات الآن. يمكنك إعادة التحديث من الصفحة الرئيسية.", "warning", 5000);
      return [];
    }).finally(function(){
      window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__ = Math.max(0, Number(window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__ || 1) - 1);
      window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = false;
      startupDataInFlight = null;
      releaseStartupLoaders("auth.cases.background.finally");
    });
    return startupDataInFlight;
  }

  function headers(authenticated){
    const session = savedSession();
    return {
      apikey: ANON_KEY,
      Authorization: "Bearer " + (authenticated && session && session.access_token ? session.access_token : ANON_KEY),
      "Content-Type": "application/json"
    };
  }

  function decodeJwtPayload(token){
    return safe(function(){
      const part = String(token || "").split(".")[1] || "";
      if(!part) return null;
      const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
      const json = decodeURIComponent(atob(base64).split("").map(function(ch){
        return "%" + ("00" + ch.charCodeAt(0).toString(16)).slice(-2);
      }).join(""));
      return JSON.parse(json);
    }, null);
  }

  function tokenExpiresSoon(session){
    const payload = decodeJwtPayload(session && session.access_token);
    const exp = Number(payload && payload.exp) || 0;
    if(!exp) return false;
    return (exp * 1000) - Date.now() < 120000;
  }

  function isAuthenticatedRequest(options){
    const auth = options && options.headers && (options.headers.Authorization || options.headers.authorization);
    return !!auth && String(auth).indexOf("Bearer " + ANON_KEY) === -1;
  }

  function withFreshAuthorization(options){
    const session = savedSession();
    const next = Object.assign({}, options || {});
    next.headers = Object.assign({}, next.headers || {}, {
      Authorization: "Bearer " + (session && session.access_token ? session.access_token : ANON_KEY)
    });
    return next;
  }

  function sleep(ms){
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function isNetworkError(error){
    const msg = String(error && error.message || error || "").toLowerCase();
    return error instanceof TypeError ||
      error && error.name === "AbortError" ||
      error && error.name === "TimeoutError" ||
      error && error.code === "SONA3_TIMEOUT" ||
      msg.includes("failed to fetch") ||
      msg.includes("network") ||
      msg.includes("load failed") ||
      msg.includes("timeout") ||
      msg.includes("تعذر الاتصال");
  }

  function loginMessage(error){
    const msg = String(error && error.message || "");
    const lower = msg.toLowerCase();
    const status = Number(error && error.status || 0);
    if((status >= 400 && status < 500 && status !== 408 && status !== 429) || lower.includes("invalid") || lower.includes("credential") || lower.includes("password") || lower.includes("invalid login") || lower.includes("400") || lower.includes("401")){
      return "اسم المستخدم أو كلمة المرور غير صحيحة";
    }
    if(isNetworkError(error)) return "تعذر الاتصال مؤقتًا. أعد المحاولة بعد لحظات.";
    return "تعذر إتمام تسجيل الدخول حاليًا. أعد المحاولة بعد لحظات.";
  }

  async function request(path, options){
    let lastError = null;
    let refreshedAfterAuthError = false;
    const endpoint = String(path || "").split("?")[0];
    for(let attempt = 0; attempt < 3; attempt++){
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(function(){ controller.abort(); }, NETWORK_TIMEOUT_MS) : null;
      try{
        if(isAuthenticatedRequest(options)){
          await ensureFreshSession();
          options = withFreshAuthorization(options);
        }
        const requestOptions = Object.assign({}, options || {});
        if(controller) requestOptions.signal = controller.signal;
        debug("request.start", {endpoint:endpoint,attempt:attempt + 1,timeoutMs:NETWORK_TIMEOUT_MS});
        const res = await fetch(SUPABASE_URL + path, requestOptions);
        const text = await res.text();
        let data = null;
        if(text){
          try{ data = JSON.parse(text); }catch(_){ data = text; }
        }
        if(!res.ok){
          const msg = data && (data.message || data.error_description || data.error) || "تعذر الاتصال بالنظام";
          const err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        debug("request.success", {endpoint:endpoint,status:res.status,attempt:attempt + 1});
        return data;
      }catch(error){
        if(error && error.name === "AbortError") error = timeoutError(endpoint, NETWORK_TIMEOUT_MS);
        lastError = error;
        debug("request.failure", {endpoint:endpoint,attempt:attempt + 1,message:error && error.message || String(error)}, attempt === 2 ? "error" : "warn");
        if(isAuthenticatedRequest(options) && !refreshedAfterAuthError && isAuthExpiredError(error)){
          refreshedAfterAuthError = true;
          await refreshSession();
          options = withFreshAuthorization(options);
          continue;
        }
        if(!isNetworkError(error) || attempt === 2) throw error;
        await sleep(450 + attempt * 750);
      }finally{
        if(timeoutId) clearTimeout(timeoutId);
      }
    }
    throw lastError || new Error("تعذر الاتصال بالنظام");
  }


  function savedSession(){
    return safe(function(){ return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null"); }, null);
  }

  function saveSession(session){
    const previous = savedSession() || {};
    const merged = Object.assign({}, previous, session || {});
    if(!merged.refresh_token && previous.refresh_token) merged.refresh_token = previous.refresh_token;
    if(!merged.user && previous.user) merged.user = previous.user;
    (window.Sona3Platform?.sessionStorage?.set || (value => localStorage.setItem("sona3_v067_supabase_session", value)))(JSON.stringify(merged || null));
    if(window.SONA3_AUTH_STORAGE) window.SONA3_AUTH_STORAGE.afterSessionSaved();
    return merged;
  }

  function authUserIdFromSession(session){
    const direct = session && session.user && session.user.id;
    if(direct) return String(direct);
    const payload = decodeJwtPayload(session && session.access_token);
    return payload && payload.sub ? String(payload.sub) : "";
  }

  function cachedUserForSession(session){
    const subject = authUserIdFromSession(session);
    const cached = safe(function(){ return JSON.parse(localStorage.getItem("currentUser") || "null"); }, null);
    if(!cached || !subject) return null;
    const cachedId = String(cached.id || cached.userId || "");
    if(cachedId !== subject || !cached.username || !cached.roleCode || cached.isActive === false) return null;
    return cached;
  }

  function clearSession(){
    if (window.Sona3Platform?.sessionStorage) window.Sona3Platform.sessionStorage.remove(); else localStorage.removeItem("sona3_v067_supabase_session");
    if(window.SONA3_AUTH_STORAGE) window.SONA3_AUTH_STORAGE.onSessionCleared();
  }

  function isAuthExpiredError(error){
    const msg = String(error && error.message || error || "").toLowerCase();
    return error && error.status === 401 ||
      msg.includes("jwt expired") ||
      msg.includes("invalid jwt") ||
      msg.includes("refresh token") ||
      msg.includes("token expired") ||
      msg.includes("not authenticated");
  }

  function isTerminalSessionError(error){
    const msg = String(error && error.message || error || "").toLowerCase();
    return error && error.status === 401 || error && error.status === 400 && (msg.includes("refresh") || msg.includes("invalid")) ||
      msg.includes("invalid refresh token") || msg.includes("refresh token not found");
  }

  async function refreshSession(){
    if(refreshInFlight) return refreshInFlight;
    refreshInFlight = (async function(){
      const session = savedSession();
      const refreshToken = session && session.refresh_token;
      if(!refreshToken) throw new Error("جلسة الدخول غير صالحة");
      const nextSession = await request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: headers(false),
        body: JSON.stringify({refresh_token: refreshToken})
      });
      return saveSession(nextSession);
    })();
    try{return await refreshInFlight;}finally{refreshInFlight=null;}
  }

  async function ensureFreshSession(){
    const session = savedSession();
    if(!session || !session.access_token) return null;
    if(!tokenExpiresSoon(session)) return session;
    return await refreshSession();
  }

  function emailFor(username){
    return String(username || "").trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "") + "@" + EMAIL_DOMAIN;
  }

  function roleLabel(role){
    return ({
      super_admin:"SUPER ADMIN",
      admin:"Admin",
      general_supervisor:"مشرف عام",
      volunteer:"متطوع",
      region_manager:"مسئول منطقة"
      ,medical_manager:"مسؤول طبي"
    })[role] || role || "User";
  }

  function legacyRole(role){
    if(role === "super_admin") return "SuperAdmin";
    if(role === "admin") return "Admin";
    if(role === "region_manager") return "region_manager";
    if(role === "volunteer") return "Volunteer";
    return role || "User";
  }

  async function rpc(name, body){
    return await request("/rest/v1/rpc/" + encodeURIComponent(name), {
      method: "POST",
      headers: headers(true),
      body: JSON.stringify(body || {})
    });
  }

  async function loadPermissions(){
    const out = {};
    await Promise.all(PERMISSIONS.map(async permission => {
      try{
        out[permission] = await rpc("has_permission", {permission});
      }catch(_){
        out[permission] = false;
      }
    }));
    return out;
  }

  async function loadAllowedRegionNames(userId){
    if(!userId) return [];
    try{
      const rows = await request("/rest/v1/user_regions?select=regions(name)&user_id=eq." + encodeURIComponent(userId), {
        headers: headers(true)
      });
      return Array.from(new Set((rows || [])
        .map(row => row && row.regions && row.regions.name)
        .map(name => String(name || "").trim())
        .filter(Boolean)));
    }catch(e){
      console.warn("Supabase user_regions load skipped", e && e.message || e);
      return [];
    }
  }

  async function loadSupabaseProfile(){
    const session = await ensureFreshSession() || savedSession();
    const authUserId = authUserIdFromSession(session);
    if(!authUserId) throw new Error("جلسة الدخول غير صالحة");

    if(window.SONA3_SESSION_MANAGER){
      const strictLoader = window.SONA3_SESSION_MANAGER.refreshContextStrict;
      if(typeof strictLoader === "function"){
        try{
          debug("profile.context.start", {timeoutMs:SESSION_STAGE_TIMEOUT_MS});
          const contextUser = await withTimeout(strictLoader(), SESSION_STAGE_TIMEOUT_MS, "profile-context");
          if(contextUser && contextUser.id && contextUser.username && contextUser.roleCode && contextUser.isActive !== false){
            debug("profile.context.success", {userId:contextUser.id,roleCode:contextUser.roleCode});
            return contextUser;
          }
          throw new Error("ملف المستخدم المستعاد غير مكتمل");
        }catch(contextError){
          console.warn("current_app_context unavailable; using compatibility profile loader", contextError && contextError.message || contextError);
        }
      }
    }

    const rows = await request("/rest/v1/profiles?select=id,username,display_name,role_code,is_active,allowed_all_regions,bypass_add_password,bypass_edit_password,bypass_delete_password,deleted_at&id=eq." + encodeURIComponent(authUserId) + "&limit=1", {
      headers: headers(true)
    });
    const p = rows && rows[0];
    if(!p) throw new Error("ملف المستخدم غير موجود");
    if(!p.is_active || p.deleted_at) throw new Error("الحساب غير مفعل");

    if(!p.username || !p.role_code) throw new Error("ملف المستخدم غير مكتمل");
    const permissions = await loadPermissions();
    const allowedRegionNames = await loadAllowedRegionNames(p.id);
    const isSuper = p.role_code === "super_admin";
    const canManageSystem = isSuper || permissions.canManageSystem;
    const canSettings = isSuper || permissions.canSettings || canManageSystem;
    const canExport = isSuper || permissions.canExport || permissions.canView;
    const canExportImagesZip = isSuper || permissions.canExportImagesZip || permissions.canExportCardImages || permissions.canPrintCardImages;

    return {
      userId: p.id,
      id: p.id,
      username: p.username,
      displayName: p.display_name || p.username,
      role: legacyRole(p.role_code),
      roleCode: p.role_code,
      roleLabel: roleLabel(p.role_code),
      isActive: p.is_active,
      allowedAllRegions: p.allowed_all_regions,
      allowedRegionsList: allowedRegionNames,
      allowedRegions: allowedRegionNames.join("|"),
      AllowedRegions: allowedRegionNames.join("|"),
      canView: isSuper || permissions.canView,
      canDetailedSearch: isSuper || permissions.canDetailedSearch,
      canAdd: isSuper || permissions.canAdd,
      canEdit: isSuper || permissions.canEdit,
      canDelete: isSuper || permissions.canDelete,
      canExport,
      canSettings,
      canExtractData: isSuper || permissions.canExtractData || permissions.canExportCaseReports,
      canExportCSV: canExport,
      canExportExcel: canExport,
      canExportPDF: canExport,
      canExportImagesZip,
      canPrintCards: isSuper || permissions.canPrintCards || permissions.canPrintCardImages || permissions.canExportCardImages,
      canManageUsers: canSettings && (isSuper || permissions.canManageUsers),
      canManagePasswords: canSettings && (isSuper || permissions.canManagePasswords || canManageSystem),
      canViewLogs: canSettings && (isSuper || permissions.canViewLogs || canManageSystem),
      canManageRegions: canSettings && (isSuper || permissions.canManageRegions),
      canEditDesign: canSettings && (isSuper || permissions.canEditDesign),
      canManageTemplates: isSuper || permissions.canManageTemplates || canManageSystem,
      canManageNotifications: canSettings && (isSuper || permissions.canManageNotifications),
      canOpenOperationsCenter: isSuper || permissions.canOpenOperationsCenter,
      canManageDistribution: isSuper || permissions.canManageDistribution,
      canDirectDeliveryOnly: !isSuper && permissions.canDirectDeliveryOnly,
      canOpenDistribution: isSuper || permissions.canManageDistribution || permissions.canDirectDeliveryOnly,
      canViewMedical: isSuper || permissions.canViewMedical || permissions.canManageMedical,
      canAddMedical: isSuper || permissions.canAddMedical || permissions.canManageMedical,
      canEditMedical: isSuper || permissions.canEditMedical || permissions.canManageMedical,
      canApproveMedical: isSuper || permissions.canApproveMedical || permissions.canManageMedical,
      canDeleteMedical: isSuper || permissions.canDeleteMedical || permissions.canManageMedical,
      canManageMedical: isSuper || permissions.canManageMedical,
      CanViewImages: canExportImagesZip,
      CanChangeCaseRegion: isSuper || p.role_code === "admin",
      CanViewLocalStats: true,
      CanViewIncompleteData: true,
      bypassAddPassword: !!p.bypass_add_password || isSuper,
      bypassEditPassword: !!p.bypass_edit_password || isSuper,
      bypassDeletePassword: !!p.bypass_delete_password || isSuper
    };
  }

  function resetSessionScopedCaseState(){
    try{ allRows = []; }catch(_){ }
    window.__SONA3_CASES_TOTAL__ = 0;
    window.__SONA3_ACCESSIBLE_CASES_COUNT__ = 0;
    window.__SONA3_CASES_STATS__ = {};
    window.__SONA3_CASES_LAST_PAGE__ = {};
    window.__SONA3_SERVER_PAGE_META__ = {};
    if(typeof window.resetExtractionRowsCache === "function") window.resetExtractionRowsCache();
  }

  function userScopeSignature(user){
    user = user || {};
    return [user.id || user.userId || "",user.contextVersion || "",user.contextStamp || "",user.allowedRegions || (Array.isArray(user.allowedRegionsList) ? user.allowedRegionsList.join("|") : ""),user.roleCode || user.role || "",user.isActive === false ? "0" : "1"].join("::");
  }
  function setCurrentUser(user){
    const previous = currentUser || window.currentUser || null;
    const changed = userScopeSignature(previous) !== userScopeSignature(user);
    if(changed) resetSessionScopedCaseState();
    currentUser = user || null;
    try{ window.currentUser = currentUser; }catch(_){}
    if(window.SONA3_SESSION_MANAGER) window.SONA3_SESSION_MANAGER.saveUser(currentUser, true);
    else if(currentUser) localStorage.setItem("currentUser", JSON.stringify(currentUser));
    else localStorage.removeItem("currentUser");
    if(changed) document.dispatchEvent(new CustomEvent("sona3:session-ready", {detail:{user:currentUser,scopeChanged:true}}));
    try{ if(window.SONA3_LEGACY_AUTH && typeof window.SONA3_LEGACY_AUTH.updateUserIdentity === "function") window.SONA3_LEGACY_AUTH.updateUserIdentity(); }catch(_){}
    return changed;
  }

  function clearCurrentUser(){
    resetSessionScopedCaseState();
    currentUser = null;
    try{ window.currentUser = null; }catch(_){}
    if(window.SONA3_SESSION_MANAGER) window.SONA3_SESSION_MANAGER.clear();
    else localStorage.removeItem("currentUser");
  }

  async function supabaseLogin(){
    const usernameInput = document.getElementById("loginUsername");
    const passwordInputNode = document.getElementById("loginPassword");
    const username = usernameInput ? usernameInput.value.trim() : "";
    const password = passwordInputNode ? passwordInputNode.value.trim() : "";
    const remember = !!(document.getElementById("loginRememberMe") && document.getElementById("loginRememberMe").checked);
    const loginError = document.getElementById("loginError");
    let authLoaderToken = null;

    if(loginError){ loginError.style.display = "none"; loginError.textContent = ""; }
    if(!username || !password){
      if(loginError){ loginError.textContent = "من فضلك أدخل اسم المستخدم وكلمة المرور"; loginError.style.display = "block"; }
      return;
    }

    try{
      debug("login.start", {remember:remember});
      if(window.SONA3_AUTH_STORAGE) window.SONA3_AUTH_STORAGE.setRemember(remember, username);
      if(typeof showLoader === "function") authLoaderToken = showLoader("جاري تسجيل الدخول...");
      const session = await withTimeout(request("/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: headers(false),
        body: JSON.stringify({email: emailFor(username), password})
      }), SESSION_STAGE_TIMEOUT_MS, "login-token");
      saveSession(session);
      debug("login.token-ready", {hasAccessToken:!!(session && session.access_token)});
      const user = await withTimeout(loadSupabaseProfile(), SESSION_STAGE_TIMEOUT_MS, "login-profile");
      setCurrentUser(user);
      if(passwordInputNode) passwordInputNode.value = "";

      // End authentication blocking before exposing the authenticated shell.
      if(authLoaderToken && typeof hideLoader === "function"){
        hideLoader(authLoaderToken, "auth.login.auth-ready");
        authLoaderToken = null;
      }
      window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
      if(typeof showApp === "function") showApp();
      if(window.SONA3_NAVIGATION_MANAGER && window.SONA3_NAVIGATION_MANAGER.resetToHome) window.SONA3_NAVIGATION_MANAGER.resetToHome();
      scheduleNonCriticalStartup("after-login");

      // Case data is a background refresh after the authenticated shell is ready.
      // It must never keep the whole application behind a blocking overlay.
      startCasesInBackground("login", true);
      debug("login.success", {profileReady:!!(user && user.id)});
      reportFreshWorkAccount(session);
    }catch(e){
      debug("login.failure", e, "error");
      clearSession();
      clearCurrentUser();
      if(loginError){ loginError.textContent = loginMessage(e); loginError.style.display = "block"; }
    }finally{
      if(authLoaderToken && typeof hideLoader === "function") hideLoader(authLoaderToken, "auth.login.finally");
      debug("login.finally", {});
    }
  }


  function scheduleProfileRefresh(delay){
    if(profileRefreshTimer) clearTimeout(profileRefreshTimer);
    profileRefreshTimer = setTimeout(async function(){
      profileRefreshTimer = null;
      try{
        await ensureFreshSession();
        const user = await loadSupabaseProfile();
        setCurrentUser(user);
        if(typeof applyPermissions === "function") applyPermissions();
        if(typeof applyPermissionLocks === "function") applyPermissionLocks();
        profileRefreshRetryDelay = 30000;
      }catch(error){
        // فشل الشبكة لا يُخرج المستخدم ولا يحول الاستعادة إلى polling سريع.
        if(!isTerminalSessionError(error)){
          const nextDelay = Math.min(profileRefreshRetryDelay, 5 * 60 * 1000);
          profileRefreshRetryDelay = Math.min(nextDelay * 2, 5 * 60 * 1000);
          scheduleProfileRefresh(nextDelay);
        }
      }
    },Math.max(1000,Number(delay)||3000));
  }

  async function supabaseInitApp(){
    const startedAt = Date.now();
    debug("init.start", {hasStoredSession:!!savedSession()});
    try{
      if(window.SONA3_AUTH_STORAGE) window.SONA3_AUTH_STORAGE.prepareStartup();
      safe(function(){ appSettings = appSettings || {}; });
      if(typeof loadSettings === "function"){
        try{ await withTimeout(loadSettings(), NETWORK_TIMEOUT_MS, "settings"); }
        catch(error){ debug("init.settings.skipped", error, "warn"); }
      }
      safe(function(){ if(typeof applyDesignSettings === "function") applyDesignSettings(); });

      const session = savedSession();
      if(session && session.access_token){
        try{
          debug("init.session-refresh.start", {});
          await withTimeout(ensureFreshSession(), SESSION_STAGE_TIMEOUT_MS, "session-refresh");
          const user = await withTimeout(loadSupabaseProfile(), SESSION_STAGE_TIMEOUT_MS, "session-profile");
          setCurrentUser(user);
          window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
          if(typeof showApp === "function") showApp();
          scheduleNonCriticalStartup("session-restore");

          // Session restoration is complete when identity and permissions are ready.
          // Case/region refresh continues without a full-screen loader.
          startCasesInBackground("session-restore", true);
          debug("init.success", {userId:user && user.id,durationMs:Date.now()-startedAt});
          return;
        }catch(e){
          debug("init.session.failure", e, "warn");
          const currentSession = savedSession();
          const cachedUser = cachedUserForSession(currentSession);
          if(isNetworkError(e) && cachedUser){
            setCurrentUser(cachedUser);
            window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
            if(typeof showApp === "function") showApp();
            startCasesInBackground("cached-user-network", false);
            if(typeof showToast === "function") showToast("الاتصال ضعيف؛ سيتم تحديث الجلسة والبيانات تلقائيًا.","warning",4500);
            scheduleProfileRefresh(30000);
            return;
          }
          if(isAuthExpiredError(e)){
            try{
              await withTimeout(refreshSession(), SESSION_STAGE_TIMEOUT_MS, "refresh-after-expiry");
              return await supabaseInitApp();
            }catch(refreshError){
              debug("init.refresh.failure", refreshError, "warn");
              if(isNetworkError(refreshError) && cachedUser){
                setCurrentUser(cachedUser);
                window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
                if(typeof showApp === "function") showApp();
                startCasesInBackground("cached-user-refresh", false);
                scheduleProfileRefresh(30000);
                return;
              }
              if(isTerminalSessionError(refreshError)){
                clearSession();
                clearCurrentUser();
              }
            }
          }else if(cachedUser){
            setCurrentUser(cachedUser);
            window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ = true;
            if(typeof showApp === "function") showApp();
            startCasesInBackground("cached-user-fallback", false);
            scheduleProfileRefresh(30000);
            return;
          }
        }
      }

      if(typeof showLogin === "function") showLogin();
      if(window.SONA3_NAVIGATION_MANAGER && window.SONA3_NAVIGATION_MANAGER.setLoginRoute) window.SONA3_NAVIGATION_MANAGER.setLoginRoute();
      debug("init.login-shown", {durationMs:Date.now()-startedAt});
    }catch(error){
      debug("init.unexpected-failure", error, "error");
      if(typeof showLogin === "function") showLogin();
      throw error;
    }finally{
      releaseStartupLoaders("auth.init.finally");
      debug("init.finally", {durationMs:Date.now()-startedAt});
    }
  }


  function supabaseLogout(){
    clearSession();
    clearCurrentUser();
    if(typeof closeSidebar === "function") closeSidebar();
    if(typeof showLogin === "function") showLogin();
  }

  async function supabaseLoadSettings(){
    safe(function(){ appSettings = appSettings || {}; });
    safe(function(){ if(typeof applyDesignSettings === "function") applyDesignSettings(); });
  }

  window.SONA3_V068_SUPABASE_AUTH_BRIDGE = {
    login: supabaseLogin,
    initApp: supabaseInitApp,
    logout: supabaseLogout,
    loadSettings: supabaseLoadSettings,
    refreshSession,
    ensureFreshSession,
    clearSession
  };

  // Returning from another app, PDF preview or an open sidebar must not reload section data.
  // Refresh the token silently only when connectivity returns or on a conservative timer.
  window.addEventListener("online", function(){
    ensureFreshSession().then(function(){ scheduleProfileRefresh(30000); }).catch(function(error){
      if(isTerminalSessionError(error)) return;
    });
  });
  window.setInterval(function(){
    if(!document.hidden && savedSession()) ensureFreshSession().catch(function(){});
  }, 10 * 60 * 1000);
})();

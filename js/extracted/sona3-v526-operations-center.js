(function(){
  "use strict";

  if(window.__SONA3_V526_OPERATIONS_CENTER__) return;
  window.__SONA3_V526_OPERATIONS_CENTER__ = true;

  var LOG_KEY = "sona3.operations.syncLog.v526";

  function safe(fn, fallback){
    try{ return fn(); }catch(_){ return fallback; }
  }

  function $(id){ return document.getElementById(id); }

  function norm(value){
    return String(value || "").toLowerCase().replace(/[\s\-]+/g, "_").replace(/[^a-z0-9_]/g, "");
  }

  function readJson(key){
    return safe(function(){ return JSON.parse(localStorage.getItem(key) || "null"); }, null);
  }

  function currentOpsUser(){
    var user = safe(function(){
      return window.currentUser || (typeof currentUser !== "undefined" ? currentUser : null);
    }, null);
    if(!user) user = readJson("currentUser");
    if(!user){
      var session = safe(function(){return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null");}, null);
      var authUser = session && session.user;
      var meta = authUser && (authUser.user_metadata || authUser.app_metadata || {});
      if(authUser){
        user = {
          username: meta.username || meta.name || authUser.email || "",
          email: authUser.email || "",
          role: meta.role || meta.roleCode || "",
          roleCode: meta.roleCode || meta.role || "",
          roleLabel: meta.roleLabel || meta.roleName || "",
          roleName: meta.roleName || meta.roleLabel || "",
          isOwner: meta.isOwner === true,
          canManageSystem: meta.canManageSystem === true,
          canOpenOperationsCenter: meta.canOpenOperationsCenter === true
        };
      }
    }
    return user || {};
  }

  function storedPermission(user, permission){
    if(!user || !permission) return false;
    if(user[permission] === true || String(user[permission]).toLowerCase() === "true") return true;
    var sources = [user.permissions, user.Permissions, user.configurablePermissions, user.defaultPermissions];
    return sources.some(function(source){
      if(Array.isArray(source)){
        return source.some(function(item){
          if(typeof item === "string") return item === permission;
          return item && (item.code === permission || item.name === permission || item.permission === permission) && item.allowed !== false;
        });
      }
      if(typeof source === "string"){
        return source.split(/[|,\s]+/).filter(Boolean).indexOf(permission) !== -1;
      }
      return false;
    });
  }

  function canManageOperationsCenter(){
    if(typeof window.userHasPermission === "function" && safe(function(){ return window.userHasPermission("canOpenOperationsCenter"); }, false)) return true;
    var user = currentOpsUser();
    var values = [
      user.role, user.Role, user.roleCode, user.RoleCode,
      user.roleLabel, user.RoleLabel, user.roleName, user.RoleName,
      user.username, user.Username
    ].map(norm);
    return values.some(function(value){
      return value === "super_admin" || value === "superadmin" || value === "owner" || value === "system_owner";
    }) || user.isOwner === true || user.canOpenOperationsCenter === true || storedPermission(user, "canOpenOperationsCenter");
  }

  function isSuperAdminUser(user){
    user = user || currentOpsUser();
    var values = [
      user.role, user.Role, user.roleCode, user.RoleCode,
      user.roleLabel, user.RoleLabel, user.roleName, user.RoleName,
      user.username, user.Username
    ].map(norm);
    return values.some(function(value){
      return value === "super_admin" || value === "superadmin" || value === "owner" || value === "system_owner";
    }) || user.isOwner === true;
  }

  function denyOperationsCenter(){
    var message = "ليس لديك صلاحية فتح مركز العمليات والمزامنة";
    if(typeof window.showPermissionDenied === "function") window.showPermissionDenied(message);
    else if(typeof window.showToast === "function") window.showToast(message, "warning", 4200);
    else safe(function(){ alert(message); });
  }

  function syncOperationsEntryPoints(){
    var allowed = canManageOperationsCenter();
    ["operationsTopButton", "sideOperationsCenterItem"].forEach(function(id){
      var el = $(id);
      if(el){
        el.style.display = allowed ? "" : "none";
        el.setAttribute("aria-hidden", allowed ? "false" : "true");
        el.setAttribute("aria-disabled", allowed ? "false" : "true");
        el.dataset.permissionLocked = allowed ? "false" : "true";
        el.classList.toggle("locked-option", !allowed);
        if(!allowed) el.setAttribute("tabindex", "-1"); else el.removeAttribute("tabindex");
      }
    });
    var dev = $("sideDeveloperModeItem");
    if(dev){
      var devAllowed = isSuperAdminUser(currentOpsUser());
      dev.style.display = devAllowed ? "" : "none";
      dev.setAttribute("aria-hidden", devAllowed ? "false" : "true");
      dev.setAttribute("aria-disabled", devAllowed ? "false" : "true");
    }
    return allowed;
  }

  function requireOperationsAccess(){
    if(syncOperationsEntryPoints()) return true;
    denyOperationsCenter();
    return false;
  }

  function esc(value){
    return String(value == null ? "" : value).replace(/[&<>"']/g, function(ch){
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch];
    });
  }

  function readLog(){
    var rows = safe(function(){ return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); }, []);
    return Array.isArray(rows) ? rows : [];
  }

  function writeLog(rows){
    localStorage.setItem(LOG_KEY, JSON.stringify((rows || []).slice(0, 80)));
  }

  function addLog(title, status, details){
    var rows = readLog();
    rows.unshift({
      id: "SYNC-" + Date.now(),
      title: title || "عملية مزامنة",
      status: status || "info",
      details: details || "",
      at: new Date().toISOString()
    });
    writeLog(rows);
    renderOperationsCenter();
  }

  function statusLabel(status){
    return {
      ok: "تمت",
      warning: "تنبيه",
      error: "فشلت",
      info: "معلومة",
      running: "جاري"
    }[status] || status || "معلومة";
  }

  function countDistributions(){
    return safe(function(){
      var rows = JSON.parse(localStorage.getItem("case_distribution_delivery_v399") || "[]");
      return Array.isArray(rows) ? rows.length : 0;
    }, 0);
  }

  function currentUserName(){
    var user = safe(function(){ return window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null"); }, null) || {};
    return user.displayName || user.username || "غير مسجل";
  }

  function ensureStyles(){
    if($("sona3OperationsCenterStyle")) return;
    var style = document.createElement("style");
    style.id = "sona3OperationsCenterStyle";
    style.textContent = [
      "#operationsCenter{display:none}.tab-content#operationsCenter.active{display:block}",
      ".ops-page{padding:8px 0 32px;direction:rtl}",
      ".ops-hero{border-radius:24px;padding:18px;margin:0 0 12px;background:linear-gradient(135deg,#0f766e,#1d4ed8);color:#fff;box-shadow:0 18px 44px rgba(15,23,42,.14)}",
      ".ops-hero h2{margin:0 0 6px;font-size:24px}.ops-hero p{margin:0;color:#dbeafe;font-weight:800;line-height:1.7}",
      ".ops-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:12px 0}.ops-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:12px;box-shadow:0 9px 20px rgba(15,23,42,.05)}.ops-card span{display:block;color:#64748b;font-weight:900;font-size:12px}.ops-card strong{display:block;margin-top:4px;color:#0f172a;font-size:18px}",
      ".ops-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.ops-actions button,.ops-top-btn{border:0;border-radius:12px;min-height:40px;padding:0 12px;font-family:inherit;font-weight:1000;cursor:pointer}.ops-primary{background:linear-gradient(135deg,#0f766e,#2563eb);color:#fff}.ops-light{background:#e2e8f0;color:#0f172a}.ops-danger{background:#fee2e2;color:#991b1b}",
      ".ops-list{display:grid;gap:8px}.ops-item{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:12px;display:flex;justify-content:space-between;gap:10px}.ops-item strong{color:#0f172a}.ops-item p{margin:4px 0 0;color:#64748b;font-weight:800}.ops-pill{border-radius:999px;padding:4px 9px;font-size:12px;font-weight:1000;background:#eff6ff;color:#1d4ed8;white-space:nowrap}.ops-pill.ok{background:#dcfce7;color:#166534}.ops-pill.warning{background:#fef3c7;color:#92400e}.ops-pill.error{background:#fee2e2;color:#991b1b}.ops-pill.running{background:#ecfeff;color:#0f766e}",
      ".ops-empty{text-align:center;color:#64748b;background:#fff;border:1px dashed #cbd5e1;border-radius:16px;padding:22px;font-weight:900}.ops-top-btn{position:relative;background:#e0f2fe;color:#075985;min-width:42px}.ops-top-dot{position:absolute;top:4px;left:4px;width:9px;height:9px;border-radius:99px;background:#22c55e}",
      "body.dark-mode .ops-card,body.dark-mode .ops-item,body.dark-mode .ops-empty{background:#0f172a;border-color:#334155;color:#e5e7eb}body.dark-mode .ops-card strong,body.dark-mode .ops-item strong{color:#f8fafc}body.dark-mode .ops-card span,body.dark-mode .ops-item p{color:#cbd5e1}",
      "@media(max-width:720px){.ops-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ops-actions button{width:100%}.ops-item{display:grid}}"
    ].join("");
    document.head.appendChild(style);
  }

  function ensurePage(){
    if($("operationsCenter")) return;
    var main = $("mainApp") || document.querySelector(".container") || document.body;
    var page = document.createElement("div");
    page.className = "tab-content";
    page.id = "operationsCenter";
    page.innerHTML = [
      '<div class="ops-page" id="operationsCenterPage">',
        '<div class="ops-hero"><h2>مركز العمليات والمزامنة</h2><p>متابعة حالة الاتصال والبيانات، وتشغيل تحديث يدوي للحالات والمناطق والتوزيعات.</p></div>',
        '<div class="ops-grid" id="opsStatsGrid"></div>',
        '<div class="ops-actions">',
          '<button type="button" class="ops-primary" id="opsRunSyncBtn">تشغيل المزامنة الآن</button>',
          '<button type="button" class="ops-light" id="opsRefreshBtn">تحديث الحالة</button>',
          '<button type="button" class="ops-danger" id="opsClearLogBtn">مسح السجل</button>',
        '</div>',
        '<div class="ops-list" id="opsLogList"></div>',
      '</div>'
    ].join("");
    main.appendChild(page);
    $("opsRunSyncBtn").addEventListener("click", runManualSync);
    $("opsRefreshBtn").addEventListener("click", function(){ if(requireOperationsAccess()) renderOperationsCenter(); });
    $("opsClearLogBtn").addEventListener("click", function(){ if(!requireOperationsAccess()) return; writeLog([]); renderOperationsCenter(); });
  }

  function ensureTopButton(){
    var top = document.querySelector(".app-shell-top");
    if(!top || $("operationsTopButton")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "operationsTopButton";
    btn.className = "ops-top-btn";
    btn.title = "مركز العمليات والمزامنة";
    btn.setAttribute("aria-label", "مركز العمليات والمزامنة");
    btn.innerHTML = '<span class="ops-top-dot" id="operationsTopDot"></span>🔄';
    btn.addEventListener("click", openOperationsCenter);
    top.appendChild(btn);
  }

  function renderStats(){
    var rows = [
      ["الاتصال", navigator.onLine === false ? "غير متصل" : "متصل"],
      ["المستخدم", currentUserName()],
      ["الحالات", String(safe(function(){ return Array.isArray(window.allRows) ? window.allRows.length : allRows.length; }, 0))],
      ["التوزيعات", String(countDistributions())]
    ];
    var grid = $("opsStatsGrid");
    if(grid){
      grid.innerHTML = rows.map(function(row){
        return '<div class="ops-card"><span>'+esc(row[0])+'</span><strong>'+esc(row[1])+'</strong></div>';
      }).join("");
    }
    var dot = $("operationsTopDot");
    if(dot) dot.style.background = navigator.onLine === false ? "#ef4444" : "#22c55e";
  }

  function renderLog(){
    var list = $("opsLogList");
    if(!list) return;
    var rows = readLog();
    if(!rows.length){
      list.innerHTML = '<div class="ops-empty">لا توجد عمليات مسجلة حتى الآن.</div>';
      return;
    }
    list.innerHTML = rows.map(function(row){
      return '<article class="ops-item"><div><strong>'+esc(row.title)+'</strong><p>'+esc(row.details || "")+'</p><p>'+esc(new Date(row.at).toLocaleString("ar-EG"))+'</p></div><span class="ops-pill '+esc(row.status)+'">'+esc(statusLabel(row.status))+'</span></article>';
    }).join("");
  }

  function renderOperationsCenter(){
    ensureStyles();
    if(!syncOperationsEntryPoints()){
      return false;
    }
    ensurePage();
    ensureTopButton();
    renderStats();
    renderLog();
    return true;
  }

  async function runManualSync(){
    if(!requireOperationsAccess()) return false;
    addLog("تشغيل مزامنة يدوية", "running", "بدأ تحديث البيانات من مركز العمليات.");
    try{
      if(typeof window.loadCSV === "function") await window.loadCSV(true);
      if(typeof window.loadRegions === "function") await window.loadRegions();
      if(typeof window.initDistributionAndDelivery === "function") safe(function(){ window.initDistributionAndDelivery(); });
      addLog("اكتملت المزامنة اليدوية", "ok", "تم تحديث الحالات والمناطق ومراجعة حالة التوزيعات.");
      if(typeof window.showToast === "function") window.showToast("تم تشغيل المزامنة بنجاح", "success", 2200);
    }catch(error){
      addLog("فشلت المزامنة اليدوية", "error", error && error.message ? error.message : "تعذر تنفيذ المزامنة.");
      if(typeof window.showToast === "function") window.showToast("تعذر تشغيل المزامنة", "error", 3500);
    }finally{
      renderOperationsCenter();
    }
  }

  function openOperationsCenter(options){
    options = options || {};
    if(!requireOperationsAccess()) return false;
    if(!options.fromNavigation && window.SONA3_NAVIGATION_MANAGER && typeof window.SONA3_NAVIGATION_MANAGER.navigate === "function"){
      return window.SONA3_NAVIGATION_MANAGER.navigate("operationsCenter");
    }
    ensureStyles();
    ensurePage();
    if(typeof window.closeSidebar === "function") window.closeSidebar();
    document.body.classList.remove("home-view", "settings-mode", "distribution-mode");
    if(typeof window.updateQuickNav === "function") window.updateQuickNav("operationsCenter");
    document.querySelectorAll(".tab-btn").forEach(function(btn){ btn.classList.remove("active"); });
    document.querySelectorAll(".tab-content").forEach(function(tab){ tab.classList.remove("active"); });
    var page = $("operationsCenter");
    if(page) page.classList.add("active");
    renderOperationsCenter();
    safe(function(){ if(window.SONA3_V613_SECTION_PRELOADER) window.SONA3_V613_SECTION_PRELOADER.ensure(); });
    return true;
  }

  function boot(){
    syncOperationsEntryPoints();
    renderOperationsCenter();
  }

  window.openOperationsCenter = openOperationsCenter;
  window.SONA3_V526_OPERATIONS_CENTER = {
    open: openOperationsCenter,
    render: renderOperationsCenter,
    syncEntryPoints: syncOperationsEntryPoints,
    canManage: canManageOperationsCenter,
    runManualSync: runManualSync,
    addLog: addLog
  };

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("online", function(){ addLog("عاد الاتصال", "ok", "الجهاز متصل الآن."); });
  window.addEventListener("offline", function(){ addLog("انقطع الاتصال", "warning", "سيظهر الاتصال غير متصل حتى عودة الشبكة."); });
})();

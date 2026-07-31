(function(){
  "use strict";

  var CONFIG = window.SONA3_CONFIG || {};
  var VERSION = String(CONFIG.appVersion || window.__SONA3_APP_VERSION__ || "v6.2.0");
  var RELEASE_CODE = String(CONFIG.releaseCode || window.__SONA3_BUILD_TAG__ || "v535").toUpperCase();
  var VERSION_LABEL = String(window.__SONA3_APP_VERSION_LABEL__ || ("الإصدار " + VERSION));
  var started = false;

  window.__SONA3_APP_VERSION__ = VERSION;
  window.__SONA3_APP_VERSION_LABEL__ = VERSION_LABEL;
  window.__SONA3_V526_EXPLICIT_RUNTIME_OWNER__ = true;

  function safe(fn, fallback){
    try{ return fn(); }catch(_){ return fallback; }
  }

  function $(id){ return document.getElementById(id); }

  function readUser(){
    return window.currentUser || safe(function(){ return JSON.parse(localStorage.getItem("currentUser") || "null"); }, null);
  }

  function isSuper(user){
    var role = String(user && (user.roleCode || user.role) || "").trim().toLowerCase();
    return role === "super_admin" || role === "superadmin" || role === "super admin" || role === "owner" || role === "system_owner";
  }

  function bool(value){
    return value === true || String(value).toUpperCase() === "TRUE" || String(value).toLowerCase() === "true";
  }

  function currentAppVersion(){
    if(window.SONA3_VERSION_SYNC && typeof window.SONA3_VERSION_SYNC.get === "function") return window.SONA3_VERSION_SYNC.get();
    return String(safe(function(){ return appSettings && (appSettings["identity.versionLabel"] || appSettings.appVersion); }, "") || window.__SONA3_RUNTIME_VERSION__ || window.__SONA3_APP_VERSION__ || CONFIG.appVersion || VERSION || "v6.2.0");
  }

  function currentAppVersionLabel(){
    var version = currentAppVersion();
    return /^الإصدار\s+/i.test(version) ? version : "الإصدار " + version;
  }

  var FALLBACKS = {
    canExtractData: ["canExportCaseReports"],
    canExportCSV: "canExport",
    canExportExcel: "canExport",
    canExportPDF: "canExport",
    canExportImagesZip: ["canExportCardImages","canPrintCardImages"],
    canPrintCards: ["canPrintCardImages","canExportCardImages"],
    canManageTemplates: "canExport",

    canOpenDistribution: "canManageDistribution",
    canViewMedical: "canManageMedical",
    canAddMedical: "canManageMedical",
    canEditMedical: "canManageMedical",
    canApproveMedical: "canManageMedical",
    canDeleteMedical: "canManageMedical"
  };

  var SETTINGS_PERMISSIONS = {
    users: "canManageUsers",
    notifications: "canManageNotifications",
    passwords: "canManagePasswords",
    logs: "canViewLogs",
    regions: "canManageRegions",
    design: "canEditDesign"
  };

  var SETTINGS_CHILDREN = new Set(["canManageUsers","canManagePasswords","canViewLogs","canManageRegions","canEditDesign","canManageNotifications"]);
  function rawPermission(permission,user){
    if(Object.prototype.hasOwnProperty.call(user, permission)) return bool(user[permission]);
    var fallback = FALLBACKS[permission];
    if(Array.isArray(fallback)) return fallback.some(function(p){return rawPermission(p,user);});
    return fallback ? rawPermission(fallback,user) : false;
  }
  function userHasPermission(permission){
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"){
      return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    }
    var user = readUser();
    if(!user) return false;
    if(isSuper(user)) return true;
    if(SETTINGS_CHILDREN.has(permission) && !(rawPermission("canSettings",user) || rawPermission("canManageSystem",user))) return false;
    return rawPermission(permission,user);
  }

  function showToast(message, type, duration){
    var host = $("toastContainer") || document.body;
    var el = document.createElement("div");
    el.className = "toast toast-" + (type || "info");
    el.textContent = message || "";
    host.appendChild(el);
    window.setTimeout(function(){ if(el.parentNode) el.remove(); }, duration || 3000);
  }

  function showLoader(message){
    if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.showLoader === "function"){
      return window.SONA3_LEGACY_UI.showLoader(message || "جاري التحميل...");
    }
    var loader = $("globalLoader");
    var text = $("globalLoaderText");
    if(text) text.textContent = message || "جاري التحميل...";
    if(loader) loader.style.display = "flex";
    return null;
  }

  function hideLoader(){
    if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.hideLoader === "function"){
      return window.SONA3_LEGACY_UI.hideLoader.apply(null, arguments);
    }
    var loader = $("globalLoader");
    if(loader) loader.style.display = "none";
    var soft = $("softLoadingBar");
    if(soft) soft.classList.remove("open");
    return true;
  }

  function showPermissionDenied(message){
    showToast(message || "ليس لديك صلاحية الوصول لهذا الاختيار", "warning", 3500);
  }

  function setLockedState(el, permission, message){
    if(!el) return;
    var allowed = userHasPermission(permission);
    el.classList.toggle("locked-option", !allowed);
    el.dataset.permissionLocked = allowed ? "false" : "true";
    el.setAttribute("aria-disabled", allowed ? "false" : "true");
    el.title = allowed ? "" : (message || "ليس لديك صلاحية الوصول لهذا الاختيار");
    if("disabled" in el) el.disabled = !allowed;
    if(!allowed) el.setAttribute("tabindex","-1"); else if(el.getAttribute("tabindex")==="-1") el.removeAttribute("tabindex");
  }

  function lock(selector, permission, message){
    document.querySelectorAll(selector).forEach(function(el){ setLockedState(el, permission, message); });
  }

  function applyPermissionLocks(){
    lock('.tab-btn[data-tab="search"]', "canView");
    lock('.tab-btn[data-tab="add"],#homeAddTile,#quickAddBtn,#sideAddItem', "canAdd");
    lock('.tab-btn[data-tab="manage"]', "canView");
    lock('.tab-btn[data-tab="extract"],#homeExtractTile', "canExtractData");
    lock('.tab-btn[data-tab="distribution"],#homeDistributionTile,#sideDistributionItem', "canOpenDistribution");
    lock('#sideDetailedResearchItem,#homeDetailedResearchTile,#contextDetailedResearchBtn', "canDetailedSearch");
    lock('.tab-btn[data-tab="medical"],#homeMedicalTile,#sideMedicalItem,#contextMedicalBtn', "canViewMedical");
    lock("#sideOperationsCenterItem,#operationsTopButton", "canOpenOperationsCenter");
    lock('.tab-btn[data-tab="settings"],#sideSettingsItem', "canOpenSettings");
    document.querySelectorAll("#sideDeveloperModeItem").forEach(function(el){
      var allowed = isSuper(readUser());
      el.style.display = allowed ? "" : "none";
      el.setAttribute("aria-hidden", allowed ? "false" : "true");
      setLockedState(el, "canManageSystem", "وضع المطور متاح لحساب super_admin فقط");
    });
    lock("[onclick*=\"openSettingsSection('users')\"],[onclick*=\"switchSettingsSection('users')\"]", "canManageUsers");
    lock("[onclick*=\"openSettingsSection('notifications')\"],[onclick*=\"switchSettingsSection('notifications')\"],#sideNotificationsSettingsItem", "canManageNotifications");
    lock("[onclick*=\"openSettingsSection('passwords')\"],[onclick*=\"switchSettingsSection('passwords')\"]", "canManagePasswords");
    lock("[onclick*=\"openSettingsSection('logs')\"],[onclick*=\"switchSettingsSection('logs')\"]", "canViewLogs");
    lock("[onclick*=\"openSettingsSection('regions')\"],[onclick*=\"switchSettingsSection('regions')\"]", "canManageRegions");
    lock("[onclick*=\"openSettingsSection('design')\"],[onclick*=\"switchSettingsSection('design')\"]", "canEditDesign");
  }

  function openSidebar(){
    var panel = $("sidePanel");
    var overlay = $("sideOverlay");
    if(panel) panel.classList.add("open");
    if(overlay) overlay.classList.add("open");
  }

  function closeSidebar(){
    var panel = $("sidePanel");
    var overlay = $("sideOverlay");
    if(panel) panel.classList.remove("open");
    if(overlay) overlay.classList.remove("open");
  }

  function updateQuickNav(tabName){
    var normalTabs = ["search","add","manage"];
    var contextTabs = ["detailedResearch","medical"];
    var bar = $("quickNavBar");
    var contextBar = $("sectionContextNav");
    var normalVisible = normalTabs.indexOf(tabName) !== -1;
    var contextVisible = contextTabs.indexOf(tabName) !== -1;

    if(bar){
      bar.style.display = normalVisible ? "grid" : "none";
      bar.setAttribute("aria-hidden", normalVisible ? "false" : "true");
    }
    if(contextBar){
      contextBar.style.display = contextVisible ? "grid" : "none";
      contextBar.setAttribute("aria-hidden", contextVisible ? "false" : "true");
    }

    document.querySelectorAll(".quick-nav-btn").forEach(function(btn){
      btn.classList.toggle("active", btn.dataset.quickTab === tabName);
    });
    document.querySelectorAll(".section-context-btn").forEach(function(btn){
      var active = btn.dataset.sectionTab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });

    document.body.classList.toggle("detailed-research-mode", tabName === "detailedResearch");
    document.body.classList.toggle("medical-mode", tabName === "medical");
  }

  function bindSectionContextNavigation(){
    document.querySelectorAll("[data-section-tab]").forEach(function(btn){
      if(btn.dataset.sectionNavBound === "1") return;
      btn.dataset.sectionNavBound = "1";
      btn.addEventListener("click", function(){
        if(btn.disabled || btn.dataset.permissionLocked === "true"){
          showPermissionDenied();
          return;
        }
        var tabName = btn.dataset.sectionTab;
        if(tabName === "detailedResearch" && !userHasPermission("canDetailedSearch")){
          showPermissionDenied("ليس لديك صلاحية البحث التفصيلي");
          return;
        }
        if(tabName === "medical" && !userHasPermission("canViewMedical")){
          showPermissionDenied("ليس لديك صلاحية عرض الخدمات الطبية");
          return;
        }
        if(window.SONA3_NAVIGATION_MANAGER && typeof window.SONA3_NAVIGATION_MANAGER.navigate === "function"){
          window.SONA3_NAVIGATION_MANAGER.navigate(tabName, {});
        }else{
          activateTab(tabName);
        }
      });
    });
  }

  function activateTab(tabName){
    closeSidebar();
    if(tabName === "medical" && typeof window.openMedicalServices === "function"){
      window.openMedicalServices();
      return;
    }
    if(tabName === "detailedResearch" && typeof window.openDetailedResearch === "function"){
      window.openDetailedResearch();
      return;
    }
    document.body.classList.toggle("home-view", tabName === "home");
    document.body.classList.toggle("settings-mode", tabName === "settings");
    document.body.classList.toggle("distribution-mode", tabName === "distribution");
    if(typeof window.updateTotalCasesBadge === "function") window.updateTotalCasesBadge();
    document.querySelectorAll(".tab-btn").forEach(function(btn){ btn.classList.remove("active"); });
    document.querySelectorAll(".tab-content").forEach(function(tab){ tab.classList.remove("active"); });
    updateQuickNav(tabName);
    if(tabName !== "home"){
      var btn = document.querySelector('.tab-btn[data-tab="' + tabName + '"]');
      var tab = $(tabName);
      if(btn) btn.classList.add("active");
      if(tab) tab.classList.add("active");
    }
    if((tabName === "search" || tabName === "manage") && typeof window.loadCSV === "function") window.loadCSV();
    if(tabName === "extract" && typeof window.initExtractPage === "function") window.initExtractPage();
    if(tabName === "search" && typeof window.renderRecentCasesList === "function") window.renderRecentCasesList("searchRecentCases");
    if(tabName === "distribution" && typeof window.initDistributionAndDelivery === "function") window.initDistributionAndDelivery();
    applyPermissionLocks();
  }

  function switchDeliveryTab(tab){
    ["manage","review","print","direct"].forEach(function(name){
      var suffix = name.charAt(0).toUpperCase() + name.slice(1);
      var panel = $("dtPanel" + suffix);
      var btn = $("dtTab" + suffix + "Btn");
      if(panel) panel.classList.toggle("active", name === tab);
      if(btn) btn.classList.toggle("active", name === tab);
    });
    if(typeof window.renderDeliveryTabContent === "function") window.renderDeliveryTabContent(tab);
  }

  function openSettingsSection(section){
    if(!(userHasPermission("canSettings") || userHasPermission("canManageSystem"))){ showPermissionDenied(); return; }
    var requested = section || Object.keys(SETTINGS_PERMISSIONS).find(function(key){ return userHasPermission(SETTINGS_PERMISSIONS[key]); });
    if(!requested){ showPermissionDenied(); return; }
    if(!userHasPermission(SETTINGS_PERMISSIONS[requested] || "canSettings")){ showPermissionDenied(); return; }
    activateTab("settings");
    switchSettingsSection(requested);
    closeSidebar();
  }

  function switchSettingsSection(section, btn){
    if(!(userHasPermission("canSettings") || userHasPermission("canManageSystem"))){ showPermissionDenied(); return; }
    if(!userHasPermission(SETTINGS_PERMISSIONS[section] || "canSettings")){ showPermissionDenied(); return; }
    document.querySelectorAll(".settings-section").forEach(function(el){ el.classList.remove("active"); });
    var target = $("settings-section-" + section);
    if(target) target.classList.add("active");
    document.querySelectorAll(".settings-nav").forEach(function(el){ el.classList.remove("active"); });
    if(btn) btn.classList.add("active");
    else {
      var nav = Array.from(document.querySelectorAll(".settings-nav")).find(function(el){
        return String(el.getAttribute("onclick") || "").indexOf("'" + section + "'") !== -1;
      });
      if(nav) nav.classList.add("active");
    }
    if(section === "users" && typeof window.loadUsersForSettings === "function") window.loadUsersForSettings();
    if(section === "notifications" && typeof window.loadAllNotificationsForCenter === "function") window.loadAllNotificationsForCenter();
    if(section === "passwords" && typeof window.loadPasswordSettingsForm === "function") window.loadPasswordSettingsForm();
    if(section === "logs" && typeof window.loadLogsForSettings === "function") window.loadLogsForSettings();
    if(section === "regions" && typeof window.loadRegionsForSettings === "function") window.loadRegionsForSettings();
    if(section === "design" && typeof window.loadDesignSettingsForm === "function") window.loadDesignSettingsForm();
  }

  var baseLoadCSV = typeof window.loadCSV === "function"
    ? window.loadCSV
    : (window.SONA3_LEGACY_CASES && typeof window.SONA3_LEGACY_CASES.loadCSV === "function" ? window.SONA3_LEGACY_CASES.loadCSV : null);
  function loadCSV(forceRefresh){
    if(window.SONA3_V067_SUPABASE_READ_BRIDGE && typeof window.SONA3_V067_SUPABASE_READ_BRIDGE.forceReloadCases === "function"){
      return forceRefresh ? window.SONA3_V067_SUPABASE_READ_BRIDGE.forceReloadCases() : window.SONA3_V067_SUPABASE_READ_BRIDGE.loadCasesFromSupabase(false);
    }
    return baseLoadCSV ? baseLoadCSV(forceRefresh) : Promise.resolve([]);
  }

  function saveCurrentUser(user){
    window.currentUser = user || null;
    safe(function(){ currentUser = window.currentUser; });
    localStorage.setItem("currentUser", JSON.stringify(window.currentUser));
  }

  function updateUserIdentity(){
    var user = readUser() || {};
    var name = user.displayName || user.username || "مستخدم";
    var role = user.roleLabel || user.role || "User";
    [["currentUserLabel", name],["sideUserName", name],["currentUserRoleLabel", role],["sideUserRole", role]].forEach(function(pair){
      var el = $(pair[0]);
      if(el) el.textContent = pair[1];
    });
  }

  function showApp(){
    var loginScreen = $("loginScreen");
    var mainApp = $("mainApp");
    var topUserBar = $("topUserBar");
    if(loginScreen) loginScreen.style.display = "none";
    if(mainApp) mainApp.style.display = "block";
    if(topUserBar) topUserBar.style.display = "flex";
    if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.markInteractive === "function"){
      window.SONA3_LEGACY_UI.markInteractive("runtime.showApp");
    }
    updateUserIdentity();
    applyPermissionLocks();
    safe(function(){
      if(window.SONA3_V526_OPERATIONS_CENTER && typeof window.SONA3_V526_OPERATIONS_CENTER.render === "function"){
        window.SONA3_V526_OPERATIONS_CENTER.render();
      }
    });
    safe(function(){
      if(typeof window.loadActiveNotifications === "function"){
        window.setTimeout(function(){ window.loadActiveNotifications("afterLogin"); }, 300);
      }
    });
    // Navigation is resolved by the centralized manager. Explicit login resets
    // to home, while a normal session restore keeps the current deep link.
    if(!window.SONA3_NAVIGATION_MANAGER) activateTab("home");
  }

  function login(){
    if(window.SONA3_V068_SUPABASE_AUTH_BRIDGE && typeof window.SONA3_V068_SUPABASE_AUTH_BRIDGE.login === "function"){
      return window.SONA3_V068_SUPABASE_AUTH_BRIDGE.login();
    }
    if(window.SONA3_LEGACY_AUTH && typeof window.SONA3_LEGACY_AUTH.login === "function"){
      return window.SONA3_LEGACY_AUTH.login();
    }
    return Promise.reject(new Error("Login owner is not available"));
  }

  function logout(){
    if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.beginStartupCycle === "function") window.SONA3_LEGACY_UI.beginStartupCycle("runtime.logout");
    if(window.SONA3_V068_SUPABASE_AUTH_BRIDGE && typeof window.SONA3_V068_SUPABASE_AUTH_BRIDGE.clearSession === "function"){
      window.SONA3_V068_SUPABASE_AUTH_BRIDGE.clearSession();
    }
    if(window.SONA3_LEGACY_AUTH && typeof window.SONA3_LEGACY_AUTH.logout === "function" && !window.SONA3_V068_SUPABASE_AUTH_BRIDGE){
      return window.SONA3_LEGACY_AUTH.logout();
    }
    localStorage.removeItem("currentUser");
    window.currentUser = null;
    window.__SONA3_CASES_TOTAL__ = 0;
    window.__SONA3_ACCESSIBLE_CASES_COUNT__ = 0;
    window.__SONA3_CASES_STATS__ = {};
    window.__SONA3_CASES_LAST_PAGE__ = {};
    if(typeof window.resetExtractionRowsCache === "function") window.resetExtractionRowsCache();
    safe(function(){ currentUser = null; });
    closeSidebar();
    var loginScreen = $("loginScreen");
    var mainApp = $("mainApp");
    if(loginScreen) loginScreen.style.display = "flex";
    if(mainApp) mainApp.style.display = "none";
    if(window.SONA3_NAVIGATION_MANAGER && window.SONA3_NAVIGATION_MANAGER.setLoginRoute) window.SONA3_NAVIGATION_MANAGER.setLoginRoute();
    else if(window.history) history.replaceState({sona3:true,auth:"login"},"","/login");
  }

  function openDeveloperCenter(){
    var user = readUser();
    if(!user || !user.username){ showPermissionDenied("سجل الدخول أولًا قبل فتح مركز التشغيل"); return; }
    if(!isSuper(user)){ showPermissionDenied("وضع المطور متاح لحساب super_admin فقط"); return; }
    try{
      var state = Object.assign({}, history.state || {});
      if(!state.tab && window.SONA3_NAVIGATION_MANAGER && window.SONA3_NAVIGATION_MANAGER.parseLocation){
        state = Object.assign(state, window.SONA3_NAVIGATION_MANAGER.parseLocation() || {});
      }
      sessionStorage.setItem("sona3.developer.return", JSON.stringify({
        pending:true,
        state:state,
        path:location.pathname + location.search,
        scrollY:window.scrollY || 0,
        savedAt:Date.now()
      }));
      history.replaceState(Object.assign({},state,{sona3:true,developerReturn:true}),"","/");
    }catch(_){}
    window.location.assign("/developer-center/index.html?fromMain=1");
  }

  function applyVersionLabels(){
    if(window.SONA3_VERSION_SYNC && typeof window.SONA3_VERSION_SYNC.apply === "function"){
      return window.SONA3_VERSION_SYNC.apply(currentAppVersion(), {persist:false,emit:false,source:"runtime-owner"});
    }
    var version = currentAppVersion();
    var label = currentAppVersionLabel();
    window.__SONA3_APP_VERSION__ = version;
    window.__SONA3_APP_VERSION_LABEL__ = label;
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer").forEach(function(el){ el.textContent = label; });
    var chip = $("homeVersionChip");
    if(chip) chip.textContent = version;
    var input = $("designAppVersion");
    if(input && document.activeElement !== input){ input.value=version; input.placeholder = "مثال: " + version; }
    return version;
  }

  function boot(){
    if(started) return;
    started = true;
    applyVersionLabels();
    bindSectionContextNavigation();
    updateQuickNav(document.querySelector(".tab-content.active") && document.querySelector(".tab-content.active").id || "home");
    document.documentElement.classList.remove("sona3-prehide-add-form");
    window.switchTabs && window.switchTabs();
    var initPromise = null;
    try{
      if(window.SONA3_LOADING_DEBUG) window.SONA3_LOADING_DEBUG.log("runtime.boot.start", {readyState:document.readyState});
      if(window.SONA3_V068_SUPABASE_AUTH_BRIDGE && typeof window.SONA3_V068_SUPABASE_AUTH_BRIDGE.initApp === "function"){
        initPromise = window.SONA3_V068_SUPABASE_AUTH_BRIDGE.initApp();
      }else if(window.SONA3_BOOTSTRAP && typeof window.SONA3_BOOTSTRAP.initApp === "function"){
        initPromise = window.SONA3_BOOTSTRAP.initApp();
      }
      Promise.resolve(initPromise).then(function(){
        if(window.SONA3_LOADING_DEBUG) window.SONA3_LOADING_DEBUG.log("runtime.boot.resolved", {});
      }).catch(function(error){
        if(window.SONA3_LOADING_DEBUG) window.SONA3_LOADING_DEBUG.log("runtime.boot.rejected", error, "error");
        console.error("Application initialization failed", error);
        if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.releaseStartupLoaders === "function"){
          window.SONA3_LEGACY_UI.releaseStartupLoaders("runtime.boot.catch");
        }else hideLoader();
        var mainVisible = $("mainApp") && $("mainApp").style.display !== "none";
        if(!mainVisible && typeof window.showLogin === "function") window.showLogin();
        if(typeof window.showToast === "function") window.showToast("تعذر استكمال تهيئة التطبيق. أعد المحاولة.", "error", 6000);
      }).finally(function(){
        if(window.SONA3_LOADING_DEBUG) window.SONA3_LOADING_DEBUG.log("runtime.boot.settled", {});
      });
    }catch(error){
      if(window.SONA3_LOADING_DEBUG) window.SONA3_LOADING_DEBUG.log("runtime.boot.sync-error", error, "error");
      if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.releaseStartupLoaders === "function") window.SONA3_LEGACY_UI.releaseStartupLoaders("runtime.boot.sync-error");
      else hideLoader();
      if(typeof window.showLogin === "function") window.showLogin();
    }
  }

  var ownedDeliverySwitch = window.SONA3_DISTRIBUTION &&
    typeof window.SONA3_DISTRIBUTION.switchTab === "function"
      ? window.SONA3_DISTRIBUTION.switchTab
      : switchDeliveryTab;

  Object.assign(window, {
    userHasPermission: userHasPermission,
    showToast: showToast,
    showLoader: showLoader,
    hideLoader: hideLoader,
    showPermissionDenied: showPermissionDenied,
    setLockedState: setLockedState,
    applyPermissionLocks: applyPermissionLocks,
    openSidebar: openSidebar,
    closeSidebar: closeSidebar,
    updateQuickNav: updateQuickNav,
    activateTab: activateTab,
    switchDeliveryTab: ownedDeliverySwitch,
    openSettingsSection: openSettingsSection,
    switchSettingsSection: switchSettingsSection,
    loadCSV: loadCSV,
    saveCurrentUser: saveCurrentUser,
    updateUserIdentity: updateUserIdentity,
    showApp: showApp,
    login: login,
    logout: logout,
    openDeveloperCenter: openDeveloperCenter,
    sona3GetAppVersion: currentAppVersion,
    sona3ApplyVersionLabels: applyVersionLabels
  });

  safe(function(){ activateTab = window.activateTab; });
  safe(function(){ switchDeliveryTab = window.switchDeliveryTab; });
  safe(function(){ loadCSV = window.loadCSV; });
  safe(function(){ login = window.login; });
  safe(function(){ logout = window.logout; });
  safe(function(){ showApp = window.showApp; });

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

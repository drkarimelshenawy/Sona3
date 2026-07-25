/* === js/auth.js — مستخرج من js/app.js (المرحلة 3A) === */
/* يحتوي على: currentUser، إدارة الجلسة، login، logout، initApp */
/* يعتمد على: Supabase Auth bridge و Supabase admin bridge. Apps Script معطل نهائيًا. */
/* يعتمد على: app.js (toBool, getSetting, applyDesignSettings, showLoader, hideLoader,
              loadCSV, loadRegions, activateTab, applyPermissions, refreshExportButtons) */

let currentUser = null;
let beforeLoginNotificationsScheduled = false;
let beforeLoginNotificationsToken = 0;

function isLoginScreenActive(){
    const loginScreen = document.getElementById("loginScreen");
    const mainApp = document.getElementById("mainApp");
    return !!loginScreen
        && loginScreen.style.display !== "none"
        && (!mainApp || mainApp.style.display === "none");
}

function scheduleBeforeLoginNotifications(){
    if(beforeLoginNotificationsScheduled){ return; }
    beforeLoginNotificationsScheduled = true;
    const token = ++beforeLoginNotificationsToken;

    window.setTimeout(async function(){
        try{
            if(token !== beforeLoginNotificationsToken || !isLoginScreenActive()){ return; }
            if(typeof window.loadActiveNotifications === "function"){
                await window.loadActiveNotifications("beforeLogin");
            }
        }catch(err){
            console.warn("Before-login notifications load skipped", err && err.message || err);
        }finally{
            if(token === beforeLoginNotificationsToken){
                beforeLoginNotificationsScheduled = false;
            }
        }
    }, 300);
}

/* ===== B05) Login / Session / App initialization ===== */
async function loadSettings(){
    try{
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        if(bridge && typeof bridge.listSettings === "function"){
            const result = await bridge.listSettings();
            if(result && result.success){
                appSettings = result.settings || {};
                applyDesignSettings();
                return;
            }
        }
    }catch(err){
        console.warn("Supabase settings load skipped", err && err.message || err);
    }
    appSettings = appSettings || {};
    applyDesignSettings();
}

function legacySaveCurrentUser(user){
    currentUser = user || null;
    try{ window.currentUser = currentUser; }catch(_){ }
    localStorage.setItem("currentUser",JSON.stringify(currentUser));
}

function getSavedUser(){
    try{
        const saved = localStorage.getItem("currentUser");
        return saved ? JSON.parse(saved) : null;
    }catch(err){
        return null;
    }
}

function showLogin(){
    document.getElementById("loginScreen").style.display = "flex";
    document.getElementById("mainApp").style.display = "none";
    if(window.SONA3_NAVIGATION_MANAGER && window.SONA3_NAVIGATION_MANAGER.setLoginRoute){ window.SONA3_NAVIGATION_MANAGER.setLoginRoute(); }
    else if(window.history && window.location.pathname !== "/login"){ history.replaceState({sona3:true,auth:"login"},"","/login"); }
    scheduleBeforeLoginNotifications();
}

function legacyUpdateUserIdentity(){
    const user = currentUser || getSavedUser() || {};
    const displayName = user.username || "مستخدم";
    const displayRole = user.roleLabel || (typeof v492GetRoleLabel === "function" ? v492GetRoleLabel(user.role) : (user.role || "User"));
    const currentLabel = document.getElementById("currentUserLabel");
    const currentRoleLabel = document.getElementById("currentUserRoleLabel");
    const sideName = document.getElementById("sideUserName");
    const sideRole = document.getElementById("sideUserRole");
    if(currentLabel){ currentLabel.textContent = displayName; }
    if(currentRoleLabel){ currentRoleLabel.textContent = displayRole; }
    if(sideName){ sideName.textContent = displayName; }
    if(sideRole){ sideRole.textContent = displayRole; }
}

function legacyShowApp(){
    beforeLoginNotificationsToken++;
    beforeLoginNotificationsScheduled = false;
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("mainApp").style.display = "block";
    const topUserBar = document.getElementById("topUserBar");
    if(topUserBar){ topUserBar.style.display = "flex"; }

    legacyUpdateUserIdentity();
    applyPermissions();
    refreshExportButtons();
    window.activateTab("home");
}

function legacyLogout(){
    closeSidebar();
    localStorage.removeItem("currentUser");
    currentUser = null;
    showLogin();
}

async function legacyLogin(){
    const loginError = document.getElementById("loginError");
    if(loginError){
        loginError.textContent = "اسم المستخدم أو كلمة المرور غير صحيحة.";
        loginError.style.display = "block";
    }
    if(typeof showToast === "function") showToast("اسم المستخدم أو كلمة المرور غير صحيحة.", "warning", 6000);
    return false;
}

async function initApp(){
    const debug = window.SONA3_LOADING_DEBUG;
    const withTimeout = debug && typeof debug.withTimeout === "function"
        ? function(promise,ms,label){ return debug.withTimeout(promise,ms,"legacy-auth."+label); }
        : function(promise){ return Promise.resolve(promise); };
    try{
        if(debug) debug.log("legacy-auth.init.start",{});
        await withTimeout(loadSettings(),20000,"settings");

        const loginEnabled = toBool(getSetting("loginEnabled","TRUE"));

        if(!loginEnabled){
            console.warn("Unsafe guest super-admin mode was blocked in v540.");
            if(typeof showToast === "function"){
                showToast("تم منع فتح النظام بدون تسجيل دخول. فعّل Supabase Auth أو أعد إعداد loginEnabled.", "error", 8000);
            }
            showLogin();
            return;
        }

        const savedUser = getSavedUser();

        if(savedUser && savedUser.username){
            currentUser = savedUser;
            try{ window.currentUser = currentUser; }catch(_){}
            legacyShowApp();
            await withTimeout(loadCSV(true),35000,"cases");
            await withTimeout(loadRegions(),20000,"regions");
        }else{
            showLogin();
        }
    }catch(error){
        if(debug) debug.log("legacy-auth.init.failure",error,"error");
        console.error("Legacy application initialization failed",error);
        if(typeof showToast === "function") showToast("تعذر استكمال تهيئة التطبيق. أعد المحاولة.","error",6000);
        showLogin();
    }finally{
        if(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.releaseStartupLoaders === "function") window.SONA3_LEGACY_UI.releaseStartupLoaders("legacy-auth.init.finally");
        else if(typeof hideLoader === "function") hideLoader();
        if(debug) debug.log("legacy-auth.init.finally",{});
    }
}

window.SONA3_LEGACY_AUTH = Object.assign(window.SONA3_LEGACY_AUTH || {}, {
    saveCurrentUser: legacySaveCurrentUser,
    updateUserIdentity: legacyUpdateUserIdentity,
    showApp: legacyShowApp,
    logout: legacyLogout,
    login: legacyLogin
});

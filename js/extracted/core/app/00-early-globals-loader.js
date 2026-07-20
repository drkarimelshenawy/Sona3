/* === v433-cl-early-toggle-guards === */
/* V4.3.3 CL HOTFIX — early guards for <details ontoggle> fired before main JS loads */
window.handleDeliveryManageToggle = window.handleDeliveryManageToggle || function(){};
window.handleDeliveryAccordionToggle = window.handleDeliveryAccordionToggle || function(){};
window.handleNotificationCenterToggle = window.handleNotificationCenterToggle || function(){};

/* ===== A1-A7: Image management → js/images.js ===== */
/* === block-at-line-2234 === */
/* ============================================================
   JS BLOCK B — MAIN APPLICATION LOGIC
   B01 Config / API / Loader / Toasts
   B02 Permissions / Locked UI
   B03 Sidebar / Navigation / Login
   B04 Data loading / CSV cache / Regions
   B05 Search / Results rendering
   B06 Case Add / Edit / Delete
   B07 Settings / Users / Passwords / Logs / Regions / Design
   B08 Data extraction / Templates / CSV / Excel / PDF
   B09 Images archive / A4 card printing
   B10 Compatibility patches
   ============================================================ */

/* ===== B01) Config / URLs / API timeouts ===== */

let appSettings = {};

/* Shared regions cache for reports/extract modules loaded after app.js. */
window.cachedRegions = window.cachedRegions || [];
window.regions = window.regions || window.cachedRegions;

let allRows = [];
let lastSearchResults = [];
let lastManageResults = [];
let renderedResultsCache = {};
let lastIncompleteResults = [];
let selectedRowForEdit = null;
let passwordCallback = null;

/* Restored settings globals and compatibility aliases */
let settingsUsers = [];
let lastLogs = [];

function setCheck(id,value){
    return setChecked(id,value);
}

function getCheck(id){
    return getChecked(id);
}

// V4.3.3 CL: compatibility helper لتجنب أي ReferenceError لو تم استدعاء debounceFilter من أي كود قديم.
function filterCases(){
    if(typeof renderIncompleteCases === "function" && document.getElementById("manageIncompletePanel")?.style.display === "block"){
        renderIncompleteCases();
    }
}

let _filterTimer = null;
function debounceFilter(){
    clearTimeout(_filterTimer);
    _filterTimer = setTimeout(function(){
        if(typeof filterCases === "function"){
            filterCases();
        }
    }, 280);
}

/* ===== B02) Loader / Toast / الخادم POST helpers ===== */
function shouldUseBlockingLoader(message){
    const msg = String(message || "");
    return /تسجيل الدخول|حفظ|رفع|حذف|أرشيف|ارشف|PDF|تجهيز ملف|كلمات المرور|القالب/.test(msg);
}

function showSoftLoading(message){
    const bar = document.getElementById("softLoadingBar");
    const text = document.getElementById("softLoadingText");
    if(text){
        text.textContent = message || "جاري التحديث...";
    }
    if(bar){
        bar.classList.add("open");
    }
}

function hideSoftLoading(){
    const bar = document.getElementById("softLoadingBar");
    if(bar){
        bar.classList.remove("open");
    }
}

const SONA3_LOADING_DEBUG = window.SONA3_LOADING_DEBUG || (function(){
    const entries = [];
    const MAX_ENTRIES = 400;
    function normalizeDetail(detail){
        if(detail == null) return {};
        if(detail instanceof Error){
            return {name:detail.name || "Error",message:detail.message || String(detail),code:detail.code || "",stack:detail.stack || ""};
        }
        if(typeof detail === "object"){
            try{ return JSON.parse(JSON.stringify(detail)); }catch(_){ return {value:String(detail)}; }
        }
        return {value:String(detail)};
    }
    function log(stage, detail, level){
        const entry = {at:new Date().toISOString(),ms:Date.now(),stage:String(stage || "unknown"),detail:normalizeDetail(detail)};
        entries.push(entry);
        if(entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
        const method = level === "error" ? "error" : level === "warn" ? "warn" : "info";
        try{ console[method]("[SONA3:LOADING]", entry.stage, entry.detail); }catch(_){ }
        try{ document.dispatchEvent(new CustomEvent("sona3:loading-debug", {detail:entry})); }catch(_){ }
        return entry;
    }
    function getEntries(){ return entries.slice(); }
    function clear(){ entries.length = 0; }
    function exportText(){ return entries.map(function(entry){ return entry.at + " | " + entry.stage + " | " + JSON.stringify(entry.detail); }).join("\n"); }
    function timeoutError(label, ms){
        const error = new Error("انتهت مهلة " + (label || "العملية") + " بعد " + Math.round(ms / 1000) + " ثانية");
        error.name = "TimeoutError";
        error.code = "SONA3_TIMEOUT";
        error.stage = label || "operation";
        error.timeoutMs = ms;
        return error;
    }
    function withTimeout(promise, ms, label, onTimeout){
        const timeoutMs = Math.max(1000, Number(ms) || 20000);
        let timer = null;
        return Promise.race([
            Promise.resolve(promise),
            new Promise(function(_, reject){
                timer = window.setTimeout(function(){
                    const error = timeoutError(label, timeoutMs);
                    log("timeout", {label:label || "operation",timeoutMs:timeoutMs}, "warn");
                    try{ if(typeof onTimeout === "function") onTimeout(error); }catch(_){ }
                    reject(error);
                }, timeoutMs);
            })
        ]).finally(function(){ if(timer) window.clearTimeout(timer); });
    }
    return {log:log,getEntries:getEntries,clear:clear,exportText:exportText,withTimeout:withTimeout,timeoutError:timeoutError};
})();
window.SONA3_LOADING_DEBUG = SONA3_LOADING_DEBUG;
window.sona3GetLoadingDebug = function(){ return SONA3_LOADING_DEBUG.getEntries(); };
window.sona3ExportLoadingDebug = function(){ return SONA3_LOADING_DEBUG.exportText(); };

const SONA3_LOADER_MANAGER = window.SONA3_LOADER_MANAGER || {
    seq: 0,
    active: new Map(),
    current: null,
    watchdogs: new Map()
};
if(!(SONA3_LOADER_MANAGER.active instanceof Map)) SONA3_LOADER_MANAGER.active = new Map();
if(!(SONA3_LOADER_MANAGER.watchdogs instanceof Map)) SONA3_LOADER_MANAGER.watchdogs = new Map();
window.SONA3_LOADER_MANAGER = SONA3_LOADER_MANAGER;

const SONA3_STARTUP_STATE = window.SONA3_STARTUP_STATE || {
    interactive: false,
    cycleStartedAt: Date.now(),
    interactiveAt: 0,
    reason: "initial"
};
window.SONA3_STARTUP_STATE = SONA3_STARTUP_STATE;

function mainAppIsVisible(){
    const app = document.getElementById("mainApp");
    if(!app) return false;
    const inlineVisible = app.style.display !== "none";
    if(!inlineVisible) return false;
    try{ return window.getComputedStyle(app).display !== "none"; }catch(_){ return inlineVisible; }
}

function beginStartupCycle(reason){
    SONA3_STARTUP_STATE.interactive = false;
    SONA3_STARTUP_STATE.cycleStartedAt = Date.now();
    SONA3_STARTUP_STATE.interactiveAt = 0;
    SONA3_STARTUP_STATE.reason = reason || "startup";
    SONA3_LOADING_DEBUG.log("startup.begin", {reason:SONA3_STARTUP_STATE.reason});
}

function isStartupLoaderMessage(message){
    return /تسجيل الدخول|استعادة الجلسة|تحميل الحالات|بيانات النظام|أول صفحة|تهيئة التطبيق|تشغيل التطبيق/i.test(String(message || ""));
}

function resetLoaderDom(){
    const loader = document.getElementById("globalLoader");
    const text = document.getElementById("globalLoaderText");
    const subText = document.getElementById("globalLoaderSubText");
    if(loader){
        loader.removeAttribute("data-loader-token");
        loader.hidden = true;
        loader.setAttribute("aria-hidden", "true");
        loader.style.setProperty("display", "none", "important");
        loader.classList.remove("login-auth-loading");
    }
    if(text) text.textContent = "جاري التحميل...";
    if(subText) subText.textContent = "يرجى الانتظار لحظات.";
    hideSoftLoading();
}

function clearLoaderWatchdog(token){
    const timer = SONA3_LOADER_MANAGER.watchdogs.get(token);
    if(timer) window.clearTimeout(timer);
    SONA3_LOADER_MANAGER.watchdogs.delete(token);
}

function renderLoaderState(){
    const entries = Array.from(SONA3_LOADER_MANAGER.active.entries()).filter(function(entry){
        return !entry[1] || entry[1].visible !== false;
    });
    const last = entries.length ? entries[entries.length - 1] : null;
    if(!last){
        SONA3_LOADER_MANAGER.current = null;
        resetLoaderDom();
        return;
    }
    const token = last[0];
    const state = last[1] || {};
    const msg = state.message || "جاري التحميل...";
    const blocking = state.blocking !== false;
    SONA3_LOADER_MANAGER.current = token;
    const loader = document.getElementById("globalLoader");
    const text = document.getElementById("globalLoaderText");
    const subText = document.getElementById("globalLoaderSubText");
    if(blocking){
        hideSoftLoading();
        if(text) text.textContent = /تسجيل الدخول/.test(msg) ? "جاري تسجيل الدخول..." : msg;
        if(subText) subText.textContent = /تسجيل الدخول/.test(msg) ? "جاري مراجعة بيانات وصلاحيات المستخدم." : "يرجى الانتظار لحظات.";
        if(loader){
            loader.hidden = false;
            loader.setAttribute("aria-hidden", "false");
            loader.setAttribute("data-loader-token", token);
            loader.classList.toggle("login-auth-loading", /تسجيل الدخول/.test(msg));
            loader.style.setProperty("display", "flex", "important");
        }
    }else{
        if(loader){
            loader.hidden = true;
            loader.setAttribute("aria-hidden", "true");
            loader.style.setProperty("display", "none", "important");
            loader.classList.remove("login-auth-loading");
        }
        showSoftLoading(msg);
    }
}

function forceHideLoaders(reason, startupOnly){
    const removed = [];
    Array.from(SONA3_LOADER_MANAGER.active.entries()).forEach(function(entry){
        const token = entry[0], state = entry[1] || {};
        if(startupOnly && !isStartupLoaderMessage(state.message)) return;
        removed.push(token);
        clearLoaderWatchdog(token);
        SONA3_LOADER_MANAGER.active.delete(token);
    });
    renderLoaderState();
    SONA3_LOADING_DEBUG.log("loader.force-hide", {reason:reason || "unspecified",startupOnly:!!startupOnly,removed:removed});
    return removed.length;
}

function markAppInteractive(reason){
    SONA3_STARTUP_STATE.interactive = true;
    SONA3_STARTUP_STATE.interactiveAt = Date.now();
    SONA3_STARTUP_STATE.reason = reason || "app-interactive";
    const removed = forceHideLoaders(SONA3_STARTUP_STATE.reason, true);
    if(SONA3_LOADER_MANAGER.active.size === 0) resetLoaderDom();
    SONA3_LOADING_DEBUG.log("startup.interactive", {
        reason:SONA3_STARTUP_STATE.reason,
        removedStartupLoaders:removed,
        elapsedMs:SONA3_STARTUP_STATE.interactiveAt - SONA3_STARTUP_STATE.cycleStartedAt
    });
    try{ document.dispatchEvent(new CustomEvent("sona3:app-interactive", {detail:{reason:SONA3_STARTUP_STATE.reason}})); }catch(_){ }
    return true;
}

function legacyShowLoader(message){
    const msg = message || "⏳ جاري التحميل...";
    const token = "sona3-loader-" + (++SONA3_LOADER_MANAGER.seq);
    const startup = isStartupLoaderMessage(msg);
    const appInteractive = SONA3_STARTUP_STATE.interactive || mainAppIsVisible();
    const requestedBlocking = shouldUseBlockingLoader(msg) || startup;
    // Once the authenticated shell is visible, startup/data refresh work must
    // never cover the whole application. It continues through the local soft bar.
    const suppressVisual = startup && appInteractive;
    const blocking = requestedBlocking && !suppressVisual;
    const state = {
        message:msg,
        at:Date.now(),
        blocking:blocking,
        startup:startup,
        visible:!suppressVisual,
        appInteractiveAtShow:appInteractive
    };
    SONA3_LOADER_MANAGER.active.set(token, state);
    renderLoaderState();
    SONA3_LOADING_DEBUG.log("loader.show", {
        token:token,
        message:msg,
        blocking:blocking,
        visualSuppressed:suppressVisual,
        activeCount:SONA3_LOADER_MANAGER.active.size
    });

    if(state.startup && state.blocking){
        const watchdogMs = Math.max(12000, Number((window.SONA3_CONFIG || {}).startupLoaderWatchdogMs) || 25000);
        const timer = window.setTimeout(function(){
            if(!SONA3_LOADER_MANAGER.active.has(token)) return;
            SONA3_LOADING_DEBUG.log("loader.watchdog-expired", {token:token,message:msg,watchdogMs:watchdogMs}, "warn");
            SONA3_LOADER_MANAGER.active.delete(token);
            clearLoaderWatchdog(token);
            renderLoaderState();
            try{ document.dispatchEvent(new CustomEvent("sona3:startup-loader-timeout", {detail:{token:token,message:msg,watchdogMs:watchdogMs}})); }catch(_){ }
            if(typeof window.showToast === "function") window.showToast("استغرق تحميل البيانات وقتًا أطول من المتوقع. تم فتح النظام ويمكن إعادة المحاولة.", "warning", 6000);
        }, watchdogMs);
        SONA3_LOADER_MANAGER.watchdogs.set(token, timer);
    }
    return token;
}

function legacyHideLoader(token, reason){
    if(token){
        if(!SONA3_LOADER_MANAGER.active.has(token)){
            SONA3_LOADING_DEBUG.log("loader.hide-miss", {token:token,reason:reason || "",activeCount:SONA3_LOADER_MANAGER.active.size}, "warn");
            // Reconcile the DOM even when an old/expired token is released.
            renderLoaderState();
            return false;
        }
        clearLoaderWatchdog(token);
        SONA3_LOADER_MANAGER.active.delete(token);
    }else{
        Array.from(SONA3_LOADER_MANAGER.active.keys()).forEach(clearLoaderWatchdog);
        SONA3_LOADER_MANAGER.active.clear();
    }
    renderLoaderState();
    SONA3_LOADING_DEBUG.log("loader.hide", {token:token || "all",reason:reason || "",activeCount:SONA3_LOADER_MANAGER.active.size});
    return true;
}

function runWithLoader(message, task, delay){
    const token = legacyShowLoader(message || "⏳ جاري تنفيذ العملية...");
    return new Promise(function(resolve){
        window.setTimeout(resolve, typeof delay === "number" ? delay : 80);
    }).then(function(){
        return typeof task === "function" ? task() : undefined;
    }).catch(function(err){
        console.warn("تعذر تنفيذ العملية", err);
        legacyShowToast((err && err.message) ? err.message : "حدث خطأ أثناء تنفيذ العملية", "error", 4500);
        throw err;
    }).finally(function(){
        legacyHideLoader(token, "runWithLoader.finally");
    });
}

function legacyShowToast(message,type="success",duration=3000){
    const container = document.getElementById("toastContainer");
    if(!container){
        alert(message);
        return;
    }

    const toast = document.createElement("div");
    toast.className = "toast " + type;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(()=>{
        toast.style.opacity = "0";
        toast.style.transform = "translateX(-12px)";
        toast.style.transition = ".25s";
        setTimeout(()=>toast.remove(),260);
    },duration);
}

window.SONA3_LEGACY_UI = Object.assign(window.SONA3_LEGACY_UI || {}, {
    showLoader: legacyShowLoader,
    hideLoader: legacyHideLoader,
    forceHide: function(reason){ return forceHideLoaders(reason, false); },
    releaseStartupLoaders: function(reason){ return forceHideLoaders(reason, true); },
    markInteractive: markAppInteractive,
    beginStartupCycle: beginStartupCycle,
    isInteractive: function(){ return !!(SONA3_STARTUP_STATE.interactive || mainAppIsVisible()); },
    showToast: legacyShowToast
});

// Final DOM fail-safe: an orphaned overlay can never survive without a tracked
// blocking token, and startup tokens cannot remain blocking after the app shell
// has become interactive. This does not cancel or alter the underlying task.
window.setInterval(function(){
    try{
        const loader = document.getElementById("globalLoader");
        const visible = !!(loader && !loader.hidden && window.getComputedStyle(loader).display !== "none");
        const states = Array.from(SONA3_LOADER_MANAGER.active.values());
        const hasStartup = states.some(function(state){ return state && state.startup; });
        const hasBlocking = states.some(function(state){ return state && state.visible !== false && state.blocking !== false; });
        if(!visible && !hasStartup) return;
        if(hasStartup && (SONA3_STARTUP_STATE.interactive || mainAppIsVisible())){
            const removed = forceHideLoaders("loader.reconcile.interactive", true);
            if(removed) SONA3_LOADING_DEBUG.log("loader.reconcile.removed-startup", {removed:removed});
        }
        if(visible && !hasBlocking){
            SONA3_LOADING_DEBUG.log("loader.reconcile.orphan-dom", {activeCount:SONA3_LOADER_MANAGER.active.size}, "warn");
            resetLoaderDom();
        }
    }catch(error){ SONA3_LOADING_DEBUG.log("loader.reconcile.failure", error, "warn"); }
}, 2500);


function toBool(value){
    return String(value).toUpperCase() === "TRUE";
}

function getSetting(key, fallback){
    if(appSettings && Object.prototype.hasOwnProperty.call(appSettings,key)){
        return appSettings[key];
    }
    return fallback;
}

function isPasswordEnabled(action){
    const allEnabled = getSetting("allInternalActionPasswordsEnabled","TRUE");
    if(String(allEnabled).toUpperCase() === "FALSE"){
        return false;
    }

    const keyMap = {
        add: "addPasswordEnabled",
        edit: "editPasswordEnabled",
        delete: "deletePasswordEnabled"
    };

    return toBool(getSetting(keyMap[action],"TRUE"));
}

function getActionPassword(action){
    const keyMap = {
        add: "addPassword",
        edit: "editPassword",
        delete: "deletePassword"
    };

    const fallbackMap = {
        add: "0011",
        edit: "0022",
        delete: "0033"
    };

    return String(getSetting(keyMap[action],fallbackMap[action]));
}

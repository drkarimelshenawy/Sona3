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

const SONA3_LOADER_MANAGER = window.SONA3_LOADER_MANAGER || {
    seq: 0,
    active: new Map(),
    current: null
};
window.SONA3_LOADER_MANAGER = SONA3_LOADER_MANAGER;

function legacyShowLoader(message){
    const msg = message || "⏳ جاري التحميل...";
    const token = "sona3-loader-" + (++SONA3_LOADER_MANAGER.seq);
    SONA3_LOADER_MANAGER.active.set(token, { message: msg, at: Date.now() });
    SONA3_LOADER_MANAGER.current = token;
    const loader = document.getElementById("globalLoader");
    const text = document.getElementById("globalLoaderText");
    const subText = document.getElementById("globalLoaderSubText");
    const isLogin = /تسجيل الدخول/.test(msg);

    if(shouldUseBlockingLoader(msg)){
        hideSoftLoading();
        if(text){
            text.textContent = isLogin ? "جاري تسجيل الدخول..." : msg;
        }
        if(subText){
            subText.textContent = isLogin ? "جاري مراجعة بيانات وصلاحيات المستخدم." : "يرجى الانتظار لحظات.";
        }
        if(loader){
            loader.setAttribute("data-loader-token", token);
            loader.classList.toggle("login-auth-loading", isLogin);
            loader.style.display = "flex";
        }
        return token;
    }

    if(loader){
        loader.style.display = "none";
        loader.classList.remove("login-auth-loading");
    }
    showSoftLoading(msg);
    return token;
}

function legacyHideLoader(token){
    if(token && SONA3_LOADER_MANAGER.active.has(token)){
        SONA3_LOADER_MANAGER.active.delete(token);
    }else if(!token){
        SONA3_LOADER_MANAGER.active.clear();
    }else{
        return;
    }

    const last = Array.from(SONA3_LOADER_MANAGER.active.entries()).pop();
    if(last){
        SONA3_LOADER_MANAGER.current = last[0];
        const state = last[1] || {};
        const loader = document.getElementById("globalLoader");
        const text = document.getElementById("globalLoaderText");
        const subText = document.getElementById("globalLoaderSubText");
        if(loader && loader.style.display !== "none"){
            loader.setAttribute("data-loader-token", last[0]);
            if(text) text.textContent = state.message || "جاري التحميل...";
            if(subText) subText.textContent = "يرجى الانتظار لحظات.";
            return;
        }
        if(state.message) showSoftLoading(state.message);
        return;
    }
    SONA3_LOADER_MANAGER.current = null;
    const loader = document.getElementById("globalLoader");
    const text = document.getElementById("globalLoaderText");
    const subText = document.getElementById("globalLoaderSubText");

    if(loader){
        loader.removeAttribute("data-loader-token");
        loader.style.display = "none";
        loader.classList.remove("login-auth-loading");
    }

    if(text){
        text.textContent = "جاري التحميل...";
    }
    if(subText){
        subText.textContent = "يرجى الانتظار لحظات.";
    }

    hideSoftLoading();
}

function runWithLoader(message, task, delay){
    const token = legacyShowLoader(message || "⏳ جاري تنفيذ العملية...");

    setTimeout(function(){
        try{
            if(typeof task === "function"){
                task();
            }
        }catch(err){
            console.warn("تعذر تنفيذ العملية");
            legacyShowToast((err && err.message) ? err.message : "حدث خطأ أثناء تنفيذ العملية", "error", 4500);
        }finally{
            legacyHideLoader(token);
        }
    }, typeof delay === "number" ? delay : 80);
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
    showToast: legacyShowToast
});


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

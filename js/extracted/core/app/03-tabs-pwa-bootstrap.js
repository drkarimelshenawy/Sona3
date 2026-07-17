/* ===== B08) Tabs / Quick navigation ===== */
function legacyActivateTab(tabName){
    closeSidebar();
    document.body.classList.toggle("home-view", tabName === "home");
    document.body.classList.toggle("settings-mode", tabName === "settings");
    document.body.classList.toggle("distribution-mode", tabName === "distribution");
    if(typeof updateTotalCasesBadge === "function"){ updateTotalCasesBadge(); }

    document.querySelectorAll(".tab-btn").forEach(
        b=>b.classList.remove("active")
    );

    document.querySelectorAll(".tab-content").forEach(
        c=>c.classList.remove("active")
    );

    // تحديث شريط التنقل السريع
    updateQuickNav(tabName);

    if(tabName === "home"){
        return;
    }

    const btn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);

    if(btn){
        btn.classList.add("active");
    }

    const tabEl = document.getElementById(tabName);
    if(tabEl){ tabEl.classList.add("active"); }

    // Auto-load cases when switching to search/manage tab
    if((tabName === "search" || tabName === "manage") && typeof loadCSV === "function"){
        loadCSV();
    }

    if(tabName === "extract" && typeof initExtractPage === "function"){
        initExtractPage();
    }

    if(tabName === "search" && typeof renderRecentCasesList === "function"){
        renderRecentCasesList("searchRecentCases");
    }

    if(tabName === "distribution" && typeof initDistributionAndDelivery === "function"){
        initDistributionAndDelivery();
    }

    applyPermissionLocks();
}

function getTabPermission(tabName){
    const map = {
        search: "canView",
        add: "canAdd",
        manage: "canView",
        extract: "canExtractData",
        distribution: "canOpenDistribution",
        detailedResearch: "canDetailedSearch",
        medical: "canViewMedical"
    };
    return map[tabName] || "canView";
}

function switchTabs(){
    document.querySelectorAll(".tab-btn").forEach(btn=>{
        btn.addEventListener("click",()=>{
            const targetTab = btn.dataset.tab;
            quickNavigate(targetTab);
        });
    });
}

// ===== شريط التنقل السريع =====

function updateQuickNav(tabName){
    const bar = document.getElementById("quickNavBar");
    if(!bar){ return; }

    const showQuickNav = ["search","add","manage"].includes(tabName);
    bar.style.display = showQuickNav ? "grid" : "none";

    document.querySelectorAll(".quick-nav-btn").forEach(btn=>{
        btn.classList.remove("active");
        if(btn.dataset.quickTab === tabName){
            btn.classList.add("active");
        }
    });

    const quickAddBtn = document.getElementById("quickAddBtn");
    if(quickAddBtn){
        setLockedState(quickAddBtn, "canAdd");
    }
}

function quickNavigate(tabName){
    if(tabName === "home"){
        window.activateTab("home");
        return;
    }

    if(tabName === "settings"){
        openFirstAllowedSettingsSection();
        return;
    }

    const permission = getTabPermission(tabName);
    if(!userHasPermission(permission)){
        showPermissionDenied();
        applyPermissionLocks();
        return;
    }

    if(tabName === "add"){
        requireActionPassword(
            "add",
            "🔐 باسورد إضافة حالة جديدة",
            "اكتب باسورد إضافة الحالات للمتابعة",
            ()=>window.activateTab("add")
        );
        return;
    }

    window.activateTab(tabName);
}


async function refreshHomeData(){
    try{
        showToast("جاري تحديث البيانات...", "info", 1600);
        if(window.SONA3_V067_SUPABASE_READ_BRIDGE && typeof window.SONA3_V067_SUPABASE_READ_BRIDGE.forceReloadCases === "function"){
            await window.SONA3_V067_SUPABASE_READ_BRIDGE.forceReloadCases();
        }else{
            window.__SONA3_ALLOW_FORCE_CASE_REFRESH__ = true;
            await loadCSV(true);
        }
        await loadRegions();
        updateHomeDashboard();
        renderRecentCasesList("searchRecentCases");
        showToast("تم تحديث البيانات بنجاح ✅", "success", 2200);
    }catch(err){
        console.warn("تعذر تحديث بيانات الصفحة الرئيسية");
        showToast("تعذر تحديث البيانات", "error", 3000);
    }
}


function refreshExportButtons(){
    applyPermissionLocks();
}


/* ===== B09) Home dashboard / stats helpers ===== */
/* ===== B09: updateTotalCasesBadge, updateHomeDashboard, isCaseComplete, renderRecentCasesList, updateVolunteerFilterOptions → js/cases.js ===== */

/* ===== Manage filters / stats / incomplete cases → js/cases.js ===== */
/* ===== B10-B11 header: performSearch, escapeText → js/cases.js | cleanImageUrl, getDriveFileId, ensureDirectDriveLink, getDriveImageCandidates, handleDriveImageError, caseImageThumbHtml → js/images.js ===== */
/* ===== B11-B12: renderResults*, toggleCaseDetails, requestEdit/Delete, openEditModal, closeEditModal, confirmOptionalNumberWarnings, saveEdit, deleteCase, fileToBase64, resetAddFormAfterSave, submitForm, loadRegionCases → js/cases.js ===== */
/* ===== MOVED TO js/reports.js: التقارير والطباعة والتصدير ===== */


/* ===== MOVED TO js/distribution.js: التوزيع والتسليم والمتابعة ===== */

window.SONA3_BOOTSTRAP = {
    switchTabs,
    initApp
};


/* ===== MOVED TO js/regions.js: B16 regions management ===== */

// ============================================
// PWA Installation Handler
// ============================================

let deferredPrompt;
const installBtn = document.getElementById('installAppBtn');

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    console.log('PWA install prompt available');
    
    // Show install button if element exists
    if(installBtn){
        installBtn.style.display = 'block';
    }
});

// Install button click handler
function installApp(){
    if(deferredPrompt){
        deferredPrompt.prompt();
        
        deferredPrompt.userChoice.then((choiceResult) => {
            if(choiceResult.outcome === 'accepted'){
                console.log('PWA installed');
                showToast('تم تثبيت التطبيق بنجاح', 'success');
            } else {
                console.log('PWA installation cancelled');
            }
            deferredPrompt = null;
            
            if(installBtn){
                installBtn.style.display = 'none';
            }
        });
    }
}

// Handle app installed event
window.addEventListener('appinstalled', () => {
    console.log('PWA was installed');
    showToast('تم تثبيت التطبيق على جهازك', 'success');
    if(installBtn){
        installBtn.style.display = 'none';
    }
});

// Service Worker registration is owned by pwa-update-v600.js.

// Check if app is running in standalone mode
if(window.navigator.standalone === true){
    console.log('App is running as a standalone app');
}




/* ===== MOVED TO js/patches.js: V4.3.3 CL forceCurrentVersionLabel + Dark Mode + Delivery Permissions (920-1045) ===== */


/* ===== MOVED TO js/notifications.js: الإشعارات والتنبيهات ومركز الإشعارات ===== */
/* ===== MOVED TO js/patches.js: patchNotificationsPermissionsAndNavigation (1049-1128) ===== */

/* ============================================================
   V4.3.3 CL — FINAL HARD PERMISSIONS PATCH
   Locks Notification Center to SuperAdmin + canManageNotifications only.
   Makes distribution permissions explicit Sheet-backed permissions.
   ============================================================ */
/* ===== MOVED TO js/patches.js: finalProMaxPermissionsPatch (1135-1247) ===== */


/* ============================================================
   V4.3.3 CL — FINAL CORRECTION PATCH
   يضمن وجود مركز الإشعارات وتشغيله للسوبر أدمن حتى قبل إضافة أعمدة الصلاحيات في الشيت.
   الصلاحيات الثلاثة أصبحت مستقلة ولا ترث من الإعدادات العامة:
   - canManageNotifications: SuperAdmin فقط، TRUE أو غير موجودة مؤقتًا قبل تحديث الشيت.
   - canManageDistribution: SuperAdmin دائمًا أو TRUE صريحة للمستخدم.
   - canDirectDeliveryOnly: TRUE صريحة فقط لغير SuperAdmin.
   ============================================================ */
/* ===== MOVED TO js/patches.js: finalCorrectedProMaxPatch (1258-1416) ===== */

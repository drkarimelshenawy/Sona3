/* ===== B03) Permissions / Locked UI helpers ===== */
const PERMISSION_DENIED_MESSAGE = "ليس لديك صلاحية الوصول لهذا الاختيار";

const DETAILED_PERMISSION_FALLBACKS = {
    // الأسماء القديمة تُقرأ كـ aliases ولا تمنح canExport العام صلاحيات استخراج.
    canExtractData: ["canExportCaseReports"],
    canExportCSV: "canExport",
    canExportExcel: "canExport",
    canExportPDF: "canExport",
    canExportCaseReports: null,
    canExportCardImages: null,
    canExportImagesZip: ["canExportCardImages","canPrintCardImages"],
    canPrintCards: ["canPrintCardImages","canExportCardImages"],
    canPrintCardImages: null,
    canManageTemplates: "canExport",
    canManageDistribution: null,
    canOpenDistribution: ["canManageDistribution", "canDirectDeliveryOnly"],
    canDirectDeliveryOnly: null,

    canViewMedical: "canManageMedical",
    canAddMedical: "canManageMedical",
    canEditMedical: "canManageMedical",
    canApproveMedical: "canManageMedical",
    canDeleteMedical: "canManageMedical",
    canManageMedical: null
};

const SETTINGS_SECTION_PERMISSIONS = {
    users: "canManageUsers",
    notifications: "canManageNotifications",
    passwords: "canManagePasswords",
    logs: "canViewLogs",
    regions: "canManageRegions",
    design: "canEditDesign"
};

function normalizeBool(value){
    return value === true || String(value).toUpperCase() === "TRUE";
}

function hasOwnUserPermission(user, permission){
    return !!user && Object.prototype.hasOwnProperty.call(user, permission);
}

const SETTINGS_CHILD_PERMISSION_KEYS = new Set(["canManageUsers","canManagePasswords","canViewLogs","canManageRegions","canEditDesign","canManageNotifications"]);

function rawUserPermission(permission){
    if(hasOwnUserPermission(currentUser, permission)) return normalizeBool(currentUser[permission]);
    const fallback = DETAILED_PERMISSION_FALLBACKS[permission];
    if(Array.isArray(fallback)) return fallback.some(p => rawUserPermission(p));
    return fallback ? rawUserPermission(fallback) : false;
}

function userHasPermission(permission){
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"){
        return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    }
    if(!currentUser) return false;
    const currentRole = String(currentUser.role || currentUser.roleCode || "").trim().toLowerCase();
    if(currentRole === "superadmin" || currentRole === "super_admin" || currentRole === "super admin" || currentRole === "owner" || currentRole === "system_owner") return true;
    if(SETTINGS_CHILD_PERMISSION_KEYS.has(permission) && !(rawUserPermission("canSettings") || rawUserPermission("canManageSystem"))) return false;
    return rawUserPermission(permission);
}

function userHasAnyPermission(permissions){
    return (permissions || []).some(permission => userHasPermission(permission));
}

function getSettingsSectionPermission(section){
    return SETTINGS_SECTION_PERMISSIONS[section] || "canSettings";
}

function getFirstAllowedSettingsSection(){
    if(!(userHasPermission("canSettings") || userHasPermission("canManageSystem"))) return null;
    return Object.keys(SETTINGS_SECTION_PERMISSIONS).find(section => userHasPermission(SETTINGS_SECTION_PERMISSIONS[section])) || null;
}

function userHasAnySettingsPermission(){
    return userHasPermission("canSettings") || userHasPermission("canManageSystem");
}

function legacyShowPermissionDenied(message){
    showToast(message || PERMISSION_DENIED_MESSAGE, "warning", 3500);
}

function lockedClass(permission){
    return userHasPermission(permission) ? "" : " locked-option";
}

function setLockedState(el, permission, message){
    if(!el){ return; }
    const allowed = userHasPermission(permission);
    el.classList.toggle("locked-option", !allowed);
    el.dataset.permissionLocked = allowed ? "false" : "true";
    el.setAttribute("aria-disabled", allowed ? "false" : "true");
    el.title = allowed ? "" : (message || PERMISSION_DENIED_MESSAGE);
    if("disabled" in el) el.disabled = !allowed;
    if(!allowed) el.setAttribute("tabindex","-1"); else if(el.getAttribute("tabindex")==="-1") el.removeAttribute("tabindex");
}

function applyLockToSelector(selector, permission, message){
    document.querySelectorAll(selector).forEach(el=>setLockedState(el, permission, message));
}

function legacyApplyPermissionLocks(){
    applyLockToSelector('.tab-btn[data-tab="search"]', 'canView');
    applyLockToSelector('.tab-btn[data-tab="add"]', 'canAdd');
    applyLockToSelector('.tab-btn[data-tab="manage"]', 'canView');
    applyLockToSelector('.tab-btn[data-tab="extract"]', 'canExtractData');

    applyLockToSelector('#homeAddTile,#quickAddBtn,#sideAddItem', 'canAdd');
    applyLockToSelector("#homeExtractTile,[onclick*=\"openTabFromSidebar('extract')\"]", 'canExtractData');
    applyLockToSelector('#homeDistributionTile,#sideDistributionItem,.tab-btn[data-tab="distribution"]', 'canOpenDistribution');
    applyLockToSelector("[onclick*=\"openTabFromSidebar('search')\"],[onclick*=\"quickNavigate('search')\"]", 'canView');
    applyLockToSelector("[onclick*=\"openTabFromSidebar('manage')\"],[onclick*=\"quickNavigate('manage')\"]", 'canView');

    applyLockToSelector("[onclick*=\"openSettingsSection('users')\"],[onclick*=\"switchSettingsSection('users')\"]", 'canManageUsers');
    applyLockToSelector("[onclick*=\"openSettingsSection('notifications')\"],[onclick*=\"switchSettingsSection('notifications')\"],#sideNotificationsSettingsItem", 'canManageNotifications');
    applyLockToSelector("[onclick*=\"openSettingsSection('passwords')\"],[onclick*=\"switchSettingsSection('passwords')\"]", 'canManagePasswords');
    applyLockToSelector("[onclick*=\"openSettingsSection('logs')\"],[onclick*=\"switchSettingsSection('logs')\"]", 'canViewLogs');
    applyLockToSelector("[onclick*=\"openSettingsSection('regions')\"],[onclick*=\"switchSettingsSection('regions')\"]", 'canManageRegions');
    applyLockToSelector("[onclick*=\"openSettingsSection('design')\"],[onclick*=\"switchSettingsSection('design')\"]", 'canEditDesign');
    applyLockToSelector(".tab-btn[data-tab=\"notifications\"]", 'canManageNotifications');

    applyLockToSelector('#exportSearchBtn,[onclick="exportManageCSV()"],[onclick="exportAllCSV()"],[onclick="exportMissingDataCSV()"],[onclick="exportSelectedCasesCSV()"]', 'canExportCSV');
    applyLockToSelector('[onclick="exportManageExcel()"],[onclick="exportAllExcel()"],[onclick="exportMissingDataExcel()"],[onclick="exportSelectedCasesExcel()"]', 'canExportExcel');
    applyLockToSelector('[onclick="exportSelectedCasesPDF()"]', 'canExportPDF');
    applyLockToSelector('[onclick="exportCardsZip()"]', 'canExportImagesZip');
    applyLockToSelector('[onclick="previewCardsPrint()"],[onclick="printCardsA4()"]', 'canPrintCards');
    applyLockToSelector('[onclick="saveExportTemplate()"],[onclick="deleteExportTemplate()"]', 'canManageTemplates');
}

function userBypassesPassword(action){
    if(!currentUser){
        return false;
    }

    const currentRole = String(currentUser.role || "").trim().toLowerCase();
    if(currentRole === "superadmin" || currentRole === "super_admin" || currentRole === "super admin" || currentRole === "owner" || currentRole === "system_owner"){
        return true;
    }

    const keyMap = {
        add: "bypassAddPassword",
        edit: "bypassEditPassword",
        delete: "bypassDeletePassword"
    };

    return currentUser[keyMap[action]] === true;
}

function requireActionPassword(action,title,note,onSuccess){
    if(!isPasswordEnabled(action) || userBypassesPassword(action)){
        onSuccess();
        return;
    }

    openPasswordModal(
        title,
        note,
        getActionPassword(action),
        onSuccess
    );
}


/* ===== B04) Sidebar / Settings navigation ===== */
function legacyOpenSidebar(){
    const panel = document.getElementById("sidePanel");
    const overlay = document.getElementById("sideOverlay");
    if(panel){ panel.classList.add("open"); }
    if(overlay){ overlay.classList.add("open"); }
}

function legacyCloseSidebar(){
    const panel = document.getElementById("sidePanel");
    const overlay = document.getElementById("sideOverlay");
    if(panel){ panel.classList.remove("open"); }
    if(overlay){ overlay.classList.remove("open"); }
}

function toggleSideSubmenu(id){
    const el = document.getElementById(id);
    if(el){ el.classList.toggle("open"); }
}

function openHomeFromSidebar(){
    window.closeSidebar();
    window.activateTab("home");
}

function openTabFromSidebar(tabName){
    window.closeSidebar();
    quickNavigate(tabName);
}

function openFirstAllowedSettingsSection(){
    const section = getFirstAllowedSettingsSection();
    if(!section){
        legacyShowPermissionDenied();
        return;
    }
    legacyOpenSettingsSection(section);
}

function legacyOpenSettingsSection(section){
    if(!(userHasPermission("canSettings") || userHasPermission("canManageSystem"))){ legacyShowPermissionDenied(); return; }
    const requestedSection = section || getFirstAllowedSettingsSection();
    if(!requestedSection){
        legacyShowPermissionDenied();
        return;
    }

    const permission = getSettingsSectionPermission(requestedSection);
    if(!userHasPermission(permission)){
        legacyShowPermissionDenied();
        return;
    }

    window.closeSidebar();
    window.activateTab("settings");
    legacySwitchSettingsSection(requestedSection);

    if(requestedSection === "users"){
        hideUserForm();
    }
}

function legacySwitchSettingsSection(section, btn){
    if(!(userHasPermission("canSettings") || userHasPermission("canManageSystem"))){ legacyShowPermissionDenied(); return; }
    const permission = getSettingsSectionPermission(section);
    if(!userHasPermission(permission)){
        legacyShowPermissionDenied();
        legacyApplyPermissionLocks();
        return;
    }

    document.querySelectorAll(".settings-section").forEach(s=>s.classList.remove("active"));
    const target = document.getElementById("settings-section-" + section);
    if(target){ target.classList.add("active"); }

    document.querySelectorAll(".settings-nav").forEach(b=>b.classList.remove("active"));
    if(btn){
        btn.classList.add("active");
    }else{
        const navs = Array.from(document.querySelectorAll(".settings-nav"));
        const match = navs.find(n => n.getAttribute("onclick") && n.getAttribute("onclick").includes("'" + section + "'"));
        if(match){ match.classList.add("active"); }
    }

    if(section === "users"){
        loadUsersForSettings();
    }
    if(section === "notifications" && typeof loadAllNotificationsForCenter === "function"){
        loadAllNotificationsForCenter();
    }
    if(section === "passwords"){
        loadPasswordSettingsForm();
    }
    if(section === "logs"){
        loadLogsForSettings();
    }
    if(section === "regions"){
        loadRegionsForSettings();
    }
    if(section === "design"){
        loadDesignSettingsForm();
    }
}

function hideUserForm(){
    const box = document.getElementById("userFormBox");
    if(box){ box.style.display = "none"; box.classList.remove("v496-admin-modal"); }
    document.querySelectorAll(".v602-user-modal-backdrop").forEach(function(el){ el.remove(); });
    document.body.classList.remove("v496-admin-modal-open");
}

function showUserForm(){
    const box = document.getElementById("userFormBox");
    if(!box){ return; }
    document.querySelectorAll(".v602-user-modal-backdrop").forEach(function(el){ el.remove(); });
    const backdrop = document.createElement("div");
    backdrop.className = "v496-admin-modal-backdrop v602-user-modal-backdrop";
    backdrop.addEventListener("click", hideUserForm);
    document.body.appendChild(backdrop);
    document.body.classList.add("v496-admin-modal-open");
    box.classList.add("v496-admin-modal");
    box.style.display = "block";
    box.scrollTop = 0;
    setTimeout(function(){ document.getElementById("userFormUsername")?.focus(); }, 80);
}

document.addEventListener("keydown", function(event){
    if(event.key === "Escape" && document.getElementById("userFormBox")?.classList.contains("v496-admin-modal")){
        event.preventDefault();
        hideUserForm();
    }
});


function applyPermissions(){
    // V4.3.3 CL: لا نخفي العناصر غير المصرح بها. نعرضها Locked بدل الإخفاء.
    legacyApplyPermissionLocks();
}

/* ===== B06) Internal action password modal ===== */
function openPasswordModal(title, note, correctPassword, onSuccess){
    passwordCallback = {
        correctPassword,
        onSuccess
    };

    document.getElementById("passwordTitle").textContent = title || "إدخال الباسورد";
    document.getElementById("passwordNote").textContent = note || "اكتب الباسورد للمتابعة";
    document.getElementById("passwordInput").value = "";
    document.getElementById("passwordModal").style.display = "flex";

    setTimeout(()=>{
        document.getElementById("passwordInput").focus();
    },100);
}

function sona3InternalPasswordHash(value){
    let hash = 2166136261;
    const text = String(value || "");
    for(let i = 0; i < text.length; i++){
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return "hash-v1:" + (hash >>> 0).toString(16).padStart(8, "0");
}

function sona3VerifyInternalPassword(input, stored){
    const value = String(input || "");
    const expected = String(stored || "");
    if(/^hash-v1:/i.test(expected)){
        return sona3InternalPasswordHash(value) === expected;
    }
    return value === expected;
}

window.SONA3_LEGACY_PERMISSIONS_UI = Object.assign(window.SONA3_LEGACY_PERMISSIONS_UI || {}, {
    showPermissionDenied: legacyShowPermissionDenied,
    applyPermissionLocks: legacyApplyPermissionLocks,
    openSidebar: legacyOpenSidebar,
    closeSidebar: legacyCloseSidebar,
    openSettingsSection: legacyOpenSettingsSection,
    switchSettingsSection: legacySwitchSettingsSection
});

function closePasswordModal(){
    document.getElementById("passwordModal").style.display = "none";
    document.getElementById("passwordInput").value = "";
    passwordCallback = null;
}

function confirmPasswordModal(){
    const value = document.getElementById("passwordInput").value.trim();

    if(!passwordCallback){
        closePasswordModal();
        return;
    }

    if(sona3VerifyInternalPassword(value, passwordCallback.correctPassword)){
        const successFunction = passwordCallback.onSuccess;
        closePasswordModal();
        if(typeof successFunction === "function"){
            successFunction();
        }
    }else{
        showToast("الباسورد غير صحيح ❌", "error");
        document.getElementById("passwordInput").value = "";
        document.getElementById("passwordInput").focus();
    }
}

document.addEventListener("keydown",function(e){
    if(e.key === "Enter" && document.getElementById("passwordModal").style.display === "flex"){
        confirmPasswordModal();
    }

    if(e.key === "Escape"){
        closePasswordModal();
        closeEditModal();
    }
});

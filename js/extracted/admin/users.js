/* ===== js/users.js — إدارة المستخدمين والصلاحيات وكلمات المرور ===== */
/* يُحمَّل بعد app.js — يعتمد على Supabase admin bridge, currentUser, escapeText,
   showLoader, hideLoader, showToast, showPermissionDenied,
   userHasPermission, normalizeBool, setCheck, getCheck, toBool */

const DETAILED_PERMISSION_IDS = [
    "permCanDetailedSearch",
    "permCanExtractData",
    "permCanExportCSV",
    "permCanExportExcel",
    "permCanExportPDF",
    "permCanExportImagesZip",
    "permCanPrintCards",
    "permCanManageTemplates",
    "permCanManageUsers",
    "permCanManagePasswords",
    "permCanViewLogs",
    "permCanManageRegions",
    "permCanEditDesign",
    "permCanManageNotifications",
    "permCanOpenOperationsCenter",
    "permCanManageDistribution",
    "permCanDirectDeliveryOnly",
    "permCanViewMedical",
    "permCanAddMedical",
    "permCanEditMedical",
    "permCanApproveMedical",
    "permCanDeleteMedical",
    "permCanManageMedical"
];

const SETTINGS_CHILD_PERMISSION_IDS = ["permCanManageUsers","permCanManagePasswords","permCanViewLogs","permCanManageRegions","permCanEditDesign","permCanManageNotifications"];
const EXPORT_CHILD_PERMISSION_IDS = ["permCanExportCSV","permCanExportExcel","permCanExportPDF","permCanExportImagesZip","permCanPrintCards","permCanManageTemplates"];
const MEDICAL_ACTION_PERMISSION_IDS = ["permCanAddMedical","permCanEditMedical","permCanApproveMedical","permCanDeleteMedical"];
const PROTECTED_PERMISSION_IDS = ["permCanSettings","permCanManageUsers","permCanManagePasswords","permCanViewLogs","permCanManageRegions","permCanEditDesign","permCanManageNotifications"];
let sona3UserSaveInFlight = false;

function sona3NewRequestId(){
    if(window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(ch){ const r=Math.random()*16|0, v=ch === "x" ? r : (r&3|8); return v.toString(16); });
}

function isCurrentActorSuperAdmin(){
    const user = window.currentUser || currentUser || {};
    const role = normalizeUserRoleCode(user.roleCode || user.role || "");
    return role === "super_admin";
}

function setDependentState(id, disabled, reason){
    const input = document.getElementById(id);
    if(!input) return;
    input.disabled = !!disabled;
    const label = input.closest("label");
    if(label){
        label.classList.toggle("permission-dependent-disabled", !!disabled);
        if(disabled && reason) label.title = reason; else if(label.title === reason || !disabled) label.removeAttribute("title");
    }
}

function syncPermissionDependencies(){
    const owner = isCurrentActorSuperAdmin();
    const roleSelect = document.getElementById("userFormRole");
    if(roleSelect){
        Array.from(roleSelect.options || []).forEach(function(option){
            const protectedRole = ["admin","super_admin"].includes(normalizeUserRoleCode(option.value));
            option.disabled = !owner && protectedRole;
        });
    }

    // Child permissions remain visible and selectable. Selecting a child
    // automatically activates its required parent instead of greying the UI.
    if(SETTINGS_CHILD_PERMISSION_IDS.some(function(id){ return getCheck(id); })) setCheck("permCanSettings", true);
    SETTINGS_CHILD_PERMISSION_IDS.forEach(function(id){ setDependentState(id, false, ""); });

    // canExtractData وصلاحيات الصور دقيقة ومستقلة؛ لا نجبرها على canExport العام.
    setDependentState("permCanExtractData", false, "");
    EXPORT_CHILD_PERMISSION_IDS.forEach(function(id){ setDependentState(id, false, ""); });

    const fullMedical = getCheck("permCanManageMedical");
    if(fullMedical){
        setCheck("permCanViewMedical", true);
        MEDICAL_ACTION_PERMISSION_IDS.forEach(function(id){ setCheck(id, true); });
    }else if(MEDICAL_ACTION_PERMISSION_IDS.some(function(id){ return getCheck(id); })){
        setCheck("permCanViewMedical", true);
    }
    setDependentState("permCanViewMedical", false, "");
    MEDICAL_ACTION_PERMISSION_IDS.forEach(function(id){ setDependentState(id, false, ""); });

    if(getCheck("permCanManageDistribution") && getCheck("permCanDirectDeliveryOnly")){
        setCheck("permCanDirectDeliveryOnly", false);
    }

    // Administrative security permissions are editable only by Owner.
    PROTECTED_PERMISSION_IDS.forEach(function(id){
        setDependentState(id, !owner, !owner ? "هذه الصلاحية لا يعدلها إلا Owner" : "");
    });
}

function syncSettingsPermissionDependencies(){ syncPermissionDependencies(); }
function setDetailedPermissionChecks(values){
    const v = values || {};
    setCheck("permCanDetailedSearch", v.canDetailedSearch);
    setCheck("permCanExtractData", v.canExtractData);
    setCheck("permCanExportCSV", v.canExportCSV);
    setCheck("permCanExportExcel", v.canExportExcel);
    setCheck("permCanExportPDF", v.canExportPDF);
    setCheck("permCanExportImagesZip", v.canExportImagesZip);
    setCheck("permCanPrintCards", v.canPrintCards);
    setCheck("permCanManageTemplates", v.canManageTemplates);
    setCheck("permCanManageUsers", v.canManageUsers);
    setCheck("permCanManagePasswords", v.canManagePasswords);
    setCheck("permCanViewLogs", v.canViewLogs);
    setCheck("permCanManageRegions", v.canManageRegions);
    setCheck("permCanEditDesign", v.canEditDesign);
    setCheck("permCanManageNotifications", v.canManageNotifications);
    setCheck("permCanOpenOperationsCenter", v.canOpenOperationsCenter);
    setCheck("permCanManageDistribution", v.canManageDistribution);
    setCheck("permCanDirectDeliveryOnly", v.canDirectDeliveryOnly);
    setCheck("permCanViewMedical", v.canViewMedical);
    setCheck("permCanAddMedical", v.canAddMedical);
    setCheck("permCanEditMedical", v.canEditMedical);
    setCheck("permCanApproveMedical", v.canApproveMedical);
    setCheck("permCanDeleteMedical", v.canDeleteMedical);
    setCheck("permCanManageMedical", v.canManageMedical);
    syncSettingsPermissionDependencies();
}

function permissionFromUserObject(user, permission, fallbackPermission){
    if(user && Object.prototype.hasOwnProperty.call(user, permission)){
        return normalizeBool(user[permission]);
    }
    if(fallbackPermission && user && Object.prototype.hasOwnProperty.call(user, fallbackPermission)){
        return normalizeBool(user[fallbackPermission]);
    }
    return false;
}

function detailedPermissionsFromUser(user){
    return {
        canDetailedSearch: permissionFromUserObject(user,"canDetailedSearch",null),
        canExtractData: permissionFromUserObject(user,"canExtractData","canExportCaseReports"),
        canExportCSV: permissionFromUserObject(user,"canExportCSV","canExport"),
        canExportExcel: permissionFromUserObject(user,"canExportExcel","canExport"),
        canExportPDF: permissionFromUserObject(user,"canExportPDF","canExport"),
        canExportImagesZip: permissionFromUserObject(user,"canExportImagesZip","canExportCardImages"),
        canPrintCards: permissionFromUserObject(user,"canPrintCards","canPrintCardImages"),
        canManageTemplates: permissionFromUserObject(user,"canManageTemplates","canExport"),
        canManageUsers: permissionFromUserObject(user,"canManageUsers",null),
        canManagePasswords: permissionFromUserObject(user,"canManagePasswords",null),
        canViewLogs: permissionFromUserObject(user,"canViewLogs",null),
        canManageRegions: permissionFromUserObject(user,"canManageRegions",null),
        canEditDesign: permissionFromUserObject(user,"canEditDesign",null),
        canManageNotifications: permissionFromUserObject(user,"canManageNotifications",null),
        canOpenOperationsCenter: permissionFromUserObject(user,"canOpenOperationsCenter",null),
        canManageDistribution: permissionFromUserObject(user,"canManageDistribution",null),
        canDirectDeliveryOnly: permissionFromUserObject(user,"canDirectDeliveryOnly",null),
        canViewMedical: permissionFromUserObject(user,"canViewMedical","canManageMedical"),
        canAddMedical: permissionFromUserObject(user,"canAddMedical","canManageMedical"),
        canEditMedical: permissionFromUserObject(user,"canEditMedical","canManageMedical"),
        canApproveMedical: permissionFromUserObject(user,"canApproveMedical","canManageMedical"),
        canDeleteMedical: permissionFromUserObject(user,"canDeleteMedical","canManageMedical"),
        canManageMedical: permissionFromUserObject(user,"canManageMedical",null)
    };
}

function getDetailedPermissionsPayload(){
    syncPermissionDependencies();
    const canExtract = getCheck("permCanExtractData");
    const canSettings = getCheck("permCanSettings");
    const fullMedical = getCheck("permCanManageMedical");
    const canViewMedical = fullMedical || getCheck("permCanViewMedical");
    const payload = {
        canDetailedSearch: getCheck("permCanDetailedSearch"),
        canExtractData: canExtract,
        canExportCSV: canExtract && getCheck("permCanExportCSV"),
        canExportExcel: canExtract && getCheck("permCanExportExcel"),
        canExportPDF: canExtract && getCheck("permCanExportPDF"),
        canExportImagesZip: canExtract && getCheck("permCanExportImagesZip"),
        canPrintCards: canExtract && getCheck("permCanPrintCards"),
        canManageTemplates: canExtract && getCheck("permCanManageTemplates"),
        canOpenOperationsCenter: getCheck("permCanOpenOperationsCenter"),
        canManageDistribution: getCheck("permCanManageDistribution"),
        canDirectDeliveryOnly: !getCheck("permCanManageDistribution") && getCheck("permCanDirectDeliveryOnly"),
        canViewMedical,
        canAddMedical: fullMedical || (canViewMedical && getCheck("permCanAddMedical")),
        canEditMedical: fullMedical || (canViewMedical && getCheck("permCanEditMedical")),
        canApproveMedical: fullMedical || (canViewMedical && getCheck("permCanApproveMedical")),
        canDeleteMedical: fullMedical || (canViewMedical && getCheck("permCanDeleteMedical")),
        canManageMedical: fullMedical
    };
    if(isCurrentActorSuperAdmin()){
        Object.assign(payload, {
            canManageUsers: canSettings && getCheck("permCanManageUsers"),
            canManagePasswords: canSettings && getCheck("permCanManagePasswords"),
            canViewLogs: canSettings && getCheck("permCanViewLogs"),
            canManageRegions: canSettings && getCheck("permCanManageRegions"),
            canEditDesign: canSettings && getCheck("permCanEditDesign"),
            canManageNotifications: canSettings && getCheck("permCanManageNotifications")
        });
    }
    return payload;
}

function normalizeUserRoleCode(role){
    const value = String(role || "").trim().toLowerCase().replace(/[\s\-]+/g, "_");
    if(value === "owner" || value === "superadmin" || value === "super_admin") return "super_admin";
    if(value === "admin") return "admin";
    if(value === "general_supervisor" || value === "supervisor") return "general_supervisor";
    if(value === "region_manager" || value === "manager_region") return "region_manager";
    if(value === "medical_manager") return "medical_manager";
    if(value === "volunteer" || value === "data_entry") return "volunteer";
    return value;
}

function currentUserFormRoleCode(){
    return normalizeUserRoleCode(document.getElementById("userFormRole")?.value || "");
}

function escapeUserAttr(value){
    return String(value || "")
        .replace(/&/g,"&amp;")
        .replace(/"/g,"&quot;")
        .replace(/'/g,"&#39;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;");
}

function splitRegionValues(value){
    if(Array.isArray(value)){ return value; }
    return String(value || "").split(/[|,،;؛\n]+/);
}

function normalizeRegionList(values){
    const out = [];
    splitRegionValues(values).forEach(value => {
        const name = String(value || "").trim();
        if(name && out.indexOf(name) === -1){ out.push(name); }
    });
    return out;
}

function getAvailableUserRegions(){
    const values = [];
    [
        window.regions,
        window.cachedRegions,
        window.__azkarTrustedRegions,
        window.__SONA3_DISTRIBUTION_CANDIDATE_REGIONS__
    ].forEach(list => {
        if(Array.isArray(list)){ list.forEach(v => values.push(v)); }
    });
    ["region","editRegion","manageRegion","dtCandidateRegion","dataExportRegion","imageExportRegion"].forEach(id => {
        const select = document.getElementById(id);
        if(!select){ return; }
        Array.from(select.options || []).forEach(option => {
            const value = String(option.value || option.textContent || "").trim();
            if(value && !/^(كل المناطق|اختر المنطقة)$/.test(value)){ values.push(value); }
        });
    });
    return normalizeRegionList(values).sort((a,b)=>a.localeCompare(b,"ar"));
}

function getCheckedUserRegionsFromPicker(){
    return normalizeRegionList(Array.from(document.querySelectorAll(".user-region-check:checked")).map(ch => ch.value));
}

function setUserAllowedRegionsSelection(values){
    const list = normalizeRegionList(values);
    const hidden = document.getElementById("userFormAllowedRegions");
    if(hidden){ hidden.value = list.join("|"); }
    renderUserAllowedRegionsPicker(list);
}

function renderUserAllowedRegionsPicker(preferredValues){
    const picker = document.getElementById("userFormAllowedRegionsPicker");
    if(!picker){ return; }
    const previous = preferredValues
        ? normalizeRegionList(preferredValues)
        : normalizeRegionList(getCheckedUserRegionsFromPicker().concat(splitRegionValues(document.getElementById("userFormAllowedRegions")?.value || "")));
    const selected = new Set(previous);
    const query = String(document.getElementById("userAllowedRegionsSearch")?.value || "").trim().toLowerCase();
    const regions = getAvailableUserRegions();
    const visible = query ? regions.filter(name => name.toLowerCase().includes(query)) : regions;
    if(!regions.length){
        picker.innerHTML = `<div class="region-picker-empty">لم يتم تحميل المناطق بعد. افتح النظام بعد تسجيل الدخول أو اضغط تحديث المناطق ثم ارجع للفورم.</div>`;
        return;
    }
    if(!visible.length){
        picker.innerHTML = `<div class="region-picker-empty">لا توجد مناطق مطابقة للبحث.</div>`;
        return;
    }
    picker.innerHTML = visible.map(name => `
        <label class="region-picker-item">
            <input type="checkbox" class="user-region-check" value="${escapeUserAttr(name)}" ${selected.has(name) ? "checked" : ""} onchange="syncUserAllowedRegionsHidden()">
            <span>${escapeText(name)}</span>
        </label>
    `).join("");
}

function syncUserAllowedRegionsHidden(){
    const hidden = document.getElementById("userFormAllowedRegions");
    if(!hidden){ return; }
    const selected = new Set(normalizeRegionList(hidden.value || ""));
    document.querySelectorAll(".user-region-check").forEach(ch => {
        const value = String(ch.value || "").trim();
        if(!value){ return; }
        selected.delete(value);
        if(ch.checked){ selected.add(value); }
    });
    hidden.value = Array.from(selected).join("|");
}

function selectVisibleUserRegions(){
    document.querySelectorAll(".user-region-check").forEach(ch => { ch.checked = true; });
    syncUserAllowedRegionsHidden();
}

function clearUserAllowedRegions(){
    document.querySelectorAll(".user-region-check").forEach(ch => { ch.checked = false; });
    const hidden = document.getElementById("userFormAllowedRegions");
    if(hidden){ hidden.value = ""; }
}

function updateUserAllowedRegionsVisibility(){
    const box = document.getElementById("userAllowedRegionsField");
    if(!box){ return; }
    const scopedRole = ["region_manager","volunteer"].includes(currentUserFormRoleCode());
    const allRegions = getCheck("userFormAllowedAllRegions");
    box.style.display = scopedRole ? "" : "none";
    const toolbar = document.getElementById("userAllowedRegionsPickerToolbar");
    const picker = document.getElementById("userFormAllowedRegionsPicker");
    const search = document.getElementById("userAllowedRegionsSearch");
    if(toolbar) toolbar.style.display = allRegions ? "none" : "";
    if(picker) picker.style.display = allRegions ? "none" : "";
    if(search) search.disabled = allRegions;
    const help = document.getElementById("userFormAllowedRegionsHelp");
    if(help) help.textContent = currentUserFormRoleCode() === "volunteer" ? "اختيار منطقة واحدة على الأقل إلزامي للمتطوع الذي يعرض الحالات." : "اختيار منطقة واحدة على الأقل إلزامي لمسؤول المنطقة.";
    if(scopedRole){
        renderUserAllowedRegionsPicker();
        if(typeof loadRegions === "function" && !getAvailableUserRegions().length){
            try{ loadRegions().then(() => renderUserAllowedRegionsPicker()); }catch(_){}
        }
    }
}

function parseAllowedRegionsInput(){
    const el = document.getElementById("userFormAllowedRegions");
    return normalizeRegionList(splitRegionValues(el && el.value || "").concat(getCheckedUserRegionsFromPicker()));
}

function sona3UserRoleLabel(user){
    const role = user && user.role || "";
    if(window.v492GetRoleLabel){
        return window.v492GetRoleLabel(role);
    }
    const key = String(role || "").toLowerCase().replace(/[\s\-]+/g, "_");
    const labels = {
        super_admin:"SUPER ADMIN",
        superadmin:"SUPER ADMIN",
        admin:"Admin",
        general_supervisor:"مشرف عام",
        region_manager:"مسئول منطقة",
        volunteer:"Volunteer",
        medical_manager:"مسؤول طبي"
    };
    return labels[key] || role || "-";
}

function sona3UserAllowedRegions(user){
    if(window.v492AllowedRegions){
        return window.v492AllowedRegions(user) || [];
    }
    const raw = user && (user.allowedRegionsList || user.allowedRegions || user.AllowedRegions) || [];
    const list = Array.isArray(raw) ? raw : String(raw).split(/[|،,]/);
    return list.map(v => String(v || "").trim()).filter(Boolean);
}

function sona3UserIsRegionManager(user){
    if(window.v492IsRegionManager){
        return !!window.v492IsRegionManager(user);
    }
    return String(user && user.role || "").toLowerCase().replace(/[\s\-]+/g, "_") === "region_manager";
}

function applyRolePreset(){
    const role = currentUserFormRoleCode();

    const presets = {
        super_admin:{view:true,add:true,edit:true,del:true,export:true,settings:true,bAdd:true,bEdit:true,bDelete:true,detail:{canDetailedSearch:true,canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:true,canPrintCards:true,canManageTemplates:true,canManageUsers:true,canManagePasswords:true,canViewLogs:true,canManageRegions:true,canEditDesign:true,canManageNotifications:true,canOpenOperationsCenter:true,canManageDistribution:true,canDirectDeliveryOnly:false,canViewMedical:true,canAddMedical:true,canEditMedical:true,canApproveMedical:true,canDeleteMedical:true,canManageMedical:true}},
        admin:{view:true,add:true,edit:true,del:true,export:true,settings:true,bAdd:false,bEdit:false,bDelete:false,detail:{canDetailedSearch:true,canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:true,canPrintCards:true,canManageTemplates:true,canManageUsers:true,canManagePasswords:true,canViewLogs:true,canManageRegions:true,canEditDesign:true,canManageNotifications:false,canOpenOperationsCenter:false,canManageDistribution:false,canDirectDeliveryOnly:false,canViewMedical:true,canAddMedical:true,canEditMedical:true,canApproveMedical:true,canDeleteMedical:false,canManageMedical:true}},
        general_supervisor:{view:true,add:true,edit:true,del:false,export:true,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:{canDetailedSearch:true,canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:true,canPrintCards:true,canManageTemplates:false,canManageUsers:false,canManagePasswords:false,canViewLogs:false,canManageRegions:false,canEditDesign:false,canManageNotifications:false,canOpenOperationsCenter:false,canManageDistribution:true,canDirectDeliveryOnly:false,canViewMedical:true,canAddMedical:true,canEditMedical:true,canApproveMedical:false,canDeleteMedical:false,canManageMedical:false}},
        region_manager:{view:true,add:true,edit:true,del:false,export:true,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:{canDetailedSearch:true,canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:false,canPrintCards:true,canManageTemplates:false,canManageUsers:false,canManagePasswords:false,canViewLogs:false,canManageRegions:false,canEditDesign:false,canManageNotifications:false,canOpenOperationsCenter:false,canManageDistribution:true,canDirectDeliveryOnly:true,canViewMedical:false,canAddMedical:false,canEditMedical:false,canApproveMedical:false,canDeleteMedical:false,canManageMedical:false}},
        medical_manager:{view:true,add:false,edit:false,del:false,export:false,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:{canDetailedSearch:false,canExtractData:false,canExportCSV:false,canExportExcel:false,canExportPDF:false,canExportImagesZip:false,canPrintCards:false,canManageTemplates:false,canManageUsers:false,canManagePasswords:false,canViewLogs:false,canManageRegions:false,canEditDesign:false,canManageNotifications:false,canOpenOperationsCenter:false,canManageDistribution:false,canDirectDeliveryOnly:false,canViewMedical:true,canAddMedical:true,canEditMedical:true,canApproveMedical:true,canDeleteMedical:false,canManageMedical:true}},
        volunteer:{view:true,add:true,edit:false,del:false,export:false,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:{canDetailedSearch:false,canExtractData:false,canExportCSV:false,canExportExcel:false,canExportPDF:false,canExportImagesZip:false,canPrintCards:false,canManageTemplates:false,canManageUsers:false,canManagePasswords:false,canViewLogs:false,canManageRegions:false,canEditDesign:false,canManageNotifications:false,canOpenOperationsCenter:false,canManageDistribution:false,canDirectDeliveryOnly:false,canViewMedical:false,canAddMedical:false,canEditMedical:false,canApproveMedical:false,canDeleteMedical:false,canManageMedical:false}}
    };

    const p = presets[role] || presets.volunteer;
    setCheck("permCanView",p.view);
    setCheck("permCanAdd",p.add);
    setCheck("permCanEdit",p.edit);
    setCheck("permCanDelete",p.del);
    setCheck("permCanExport",p.export);
    setCheck("permCanSettings",p.settings);
    setDetailedPermissionChecks(p.detail);
    setCheck("permBypassAddPassword",p.bAdd);
    setCheck("permBypassEditPassword",p.bEdit);
    setCheck("permBypassDeletePassword",p.bDelete);
    updateUserAllowedRegionsVisibility();
    syncPermissionDependencies();
}


/* ===== B13) Settings: users management ===== */
function resetUserForm(){
    showUserForm();
    document.getElementById("userFormTitle").textContent = "إضافة مستخدم جديد";
    document.getElementById("userFormUserId").value = "";
    document.getElementById("userFormUsername").value = "";
    document.getElementById("userFormPassword").value = "";
    document.getElementById("userFormRole").value = "volunteer";
    document.getElementById("userFormActive").value = "TRUE";
    setCheck("userFormAllowedAllRegions", false);
    setUserAllowedRegionsSelection([]);
    applyRolePreset();
}

let sona3UsersSettingsLoadPromise = null;
async function loadUsersForSettings(){
    if(!isCurrentActorSuperAdmin() && !userHasPermission("canManageUsers")){
        showPermissionDenied();
        return;
    }
    if(sona3UsersSettingsLoadPromise){ return sona3UsersSettingsLoadPromise; }
    sona3UsersSettingsLoadPromise = (async function(){
        showLoader("جاري تحميل المستخدمين من Supabase...");
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        if(!bridge || typeof bridge.listUsers !== "function"){
            hideLoader();
            showToast("إدارة المستخدمين تحتاج جدول profiles في Supabase. لن يتم استخدام Google Sheet.", "error", 6500);
            return;
        }
        const result = await bridge.listUsers();
        hideLoader();
        if(!result.success){
            showToast(result.message || "تعذر تحميل المستخدمين من Supabase", "error");
            return;
        }
        settingsUsers = result.users || [];
        renderSettingsUsers();
    })();
    try{ return await sona3UsersSettingsLoadPromise; }
    catch(err){ hideLoader(); showToast(err.message || "حدث خطأ أثناء تحميل المستخدمين من Supabase", "error", 6500); }
    finally{ sona3UsersSettingsLoadPromise = null; }
}

function renderSettingsUsers(){
    const box = document.getElementById("usersResults");

    if(!settingsUsers.length){
        box.innerHTML = `<div class="result-card">لا يوجد مستخدمون للعرض</div>`;
        return;
    }

    box.innerHTML = settingsUsers.map(user=>{
        const safeId = escapeText(user.userId || "");
        const roleLabel = sona3UserRoleLabel(user);
        const allowedRegions = sona3UserAllowedRegions(user);
        const regionPill = sona3UserIsRegionManager(user)
            ? `<span class="badge status-on v493-scope-pill">🗺️ ${escapeText(allowedRegions.join("، ") || "بدون مناطق")}</span>`
            : "";
        return `
        <div class="user-card-compact v504-user-row">
            <div class="v504-user-row-head">
                <div class="v504-user-identity user-meta">
                    <h3>${escapeText(user.username || "-")}</h3>
                    <span class="badge">${escapeText(roleLabel)}</span>
                    ${regionPill}
                    <span class="badge ${user.active ? "status-on" : "status-off"}">${user.active ? "مفعل" : "موقوف"}</span>
                </div>
                <div class="v504-user-actions">
                    <button class="mini-btn mini-edit" onclick="editUserInForm('${safeId}')">تعديل البيانات</button>
                    <button class="mini-btn mini-edit" onclick="toggleUserPermissions('${safeId}')">عرض الصلاحيات</button>
                    <button class="mini-btn mini-delete" onclick="deleteUserFromSettings('${safeId}')">حذف المستخدم</button>
                </div>
            </div>
            <div class="permissions-details v504-user-permissions" id="perms-${safeId}">
                <div class="perm-pills">
                    <div class="v493-perm-header">ملخص الصلاحيات</div>
                    <span class="perm-pill ${user.canView ? "on" : "off"}">عرض ${user.canView ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.canAdd ? "on" : "off"}">إضافة ${user.canAdd ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.canEdit ? "on" : "off"}">تعديل ${user.canEdit ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.canDelete ? "on" : "off"}">حذف ${user.canDelete ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.canExport ? "on" : "off"}">تصدير ${user.canExport ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.canSettings ? "on" : "off"}">إعدادات ${user.canSettings ? "مسموح" : "مغلق"}</span>
                    ${(()=>{ const dp = detailedPermissionsFromUser(user); return `
                    <span class="perm-pill soft-new ${dp.canExtractData ? "on" : "off"}">استخراج البيانات ${dp.canExtractData ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canExportCSV ? "on" : "off"}">CSV ${dp.canExportCSV ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canExportExcel ? "on" : "off"}">Excel ${dp.canExportExcel ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canExportPDF ? "on" : "off"}">PDF ${dp.canExportPDF ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canExportImagesZip ? "on" : "off"}">أرشيف الصور ${dp.canExportImagesZip ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canPrintCards ? "on" : "off"}">طباعة بطاقات ${dp.canPrintCards ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageTemplates ? "on" : "off"}">قوالب ${dp.canManageTemplates ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageUsers ? "on" : "off"}">إدارة مستخدمين ${dp.canManageUsers ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManagePasswords ? "on" : "off"}">كلمات مرور ${dp.canManagePasswords ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canViewLogs ? "on" : "off"}">سجل ${dp.canViewLogs ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageRegions ? "on" : "off"}">مناطق ${dp.canManageRegions ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canEditDesign ? "on" : "off"}">تصميم ${dp.canEditDesign ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageNotifications ? "on" : "off"}">مركز الإشعارات ${dp.canManageNotifications ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canOpenOperationsCenter ? "on" : "off"}">مركز العمليات ${dp.canOpenOperationsCenter ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageDistribution ? "on" : "off"}">إدارة التوزيع ${dp.canManageDistribution ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canDirectDeliveryOnly ? "on" : "off"}">تسليم مباشر فقط ${dp.canDirectDeliveryOnly ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canViewMedical ? "on" : "off"}">عرض طبي ${dp.canViewMedical ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canAddMedical ? "on" : "off"}">إضافة طبي ${dp.canAddMedical ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canEditMedical ? "on" : "off"}">تعديل طبي ${dp.canEditMedical ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canApproveMedical ? "on" : "off"}">اعتماد طبي ${dp.canApproveMedical ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill soft-new ${dp.canManageMedical ? "on" : "off"}">إدارة طبية ${dp.canManageMedical ? "مسموح" : "مغلق"}</span>`; })()}
                    <span class="perm-pill ${user.bypassAddPassword ? "on" : "off"}">تجاوز إضافة ${user.bypassAddPassword ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.bypassEditPassword ? "on" : "off"}">تجاوز تعديل ${user.bypassEditPassword ? "مسموح" : "مغلق"}</span>
                    <span class="perm-pill ${user.bypassDeletePassword ? "on" : "off"}">تجاوز حذف ${user.bypassDeletePassword ? "مسموح" : "مغلق"}</span>
                </div>
            </div>
        </div>`;
    }).join("");
}

function toggleUserPermissions(userId){
    const el = document.getElementById("perms-" + userId);
    if(el){ el.classList.toggle("open"); }
}

function editUserInForm(userId){
    showUserForm();
    const user = settingsUsers.find(u=>String(u.userId) === String(userId));
    if(!user){
        showToast("لم يتم العثور على المستخدم", "error");
        return;
    }

    document.getElementById("userFormTitle").textContent = "تعديل مستخدم: " + user.username;
    document.getElementById("userFormUserId").value = user.userId || "";
    document.getElementById("userFormUsername").value = user.username || "";
    document.getElementById("userFormPassword").value = "";
    document.getElementById("userFormRole").value = normalizeUserRoleCode(user.role || "volunteer");
    document.getElementById("userFormActive").value = user.active ? "TRUE" : "FALSE";
    setCheck("userFormAllowedAllRegions", !!user.allowedAllRegions);
    setUserAllowedRegionsSelection(sona3UserAllowedRegions(user));

    setCheck("permCanView",user.canView);
    setCheck("permCanAdd",user.canAdd);
    setCheck("permCanEdit",user.canEdit);
    setCheck("permCanDelete",user.canDelete);
    setCheck("permCanExport",user.canExport);
    setCheck("permCanSettings",user.canSettings);
    setDetailedPermissionChecks(detailedPermissionsFromUser(user));
    setCheck("permBypassAddPassword",user.bypassAddPassword);
    setCheck("permBypassEditPassword",user.bypassEditPassword);
    setCheck("permBypassDeletePassword",user.bypassDeletePassword);
    updateUserAllowedRegionsVisibility();
    syncPermissionDependencies();

    const userFormBox = document.getElementById("userFormBox");
    if(userFormBox && !userFormBox.classList.contains("v496-admin-modal")){
        userFormBox.scrollIntoView({behavior:"smooth",block:"start"});
    }
}

async function saveUserFromSettings(){
    if(sona3UserSaveInFlight) return;
    if(!isCurrentActorSuperAdmin() && !userHasPermission("canManageUsers")){
        showPermissionDenied();
        return;
    }
    const userId = document.getElementById("userFormUserId").value.trim();
    const username = document.getElementById("userFormUsername").value.trim();
    const password = document.getElementById("userFormPassword").value.trim();
    if(!username){ showToast("اسم المستخدم مطلوب", "warning"); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.updateUserProfile !== "function"){
        showToast("إدارة المستخدمين تحتاج Supabase profiles. لن يتم تعديل Google Sheet.", "error", 6500);
        return;
    }
    if(!userId && !password){
        showToast("كلمة المرور مطلوبة عند إنشاء مستخدم جديد", "warning", 6500);
        return;
    }
    const allowedRegionsList = parseAllowedRegionsInput();
    if(["region_manager","volunteer"].includes(currentUserFormRoleCode()) && getCheck("permCanView") && !getCheck("userFormAllowedAllRegions") && !allowedRegionsList.length){
        showToast("لازم تختار منطقة واحدة على الأقل لهذا المستخدم حتى يتمكن من عرض الحالات", "warning", 6500);
        updateUserAllowedRegionsVisibility();
        return;
    }
    const payload = {
        requestId: sona3NewRequestId(),
        userId,
        username,
        password,
        role: document.getElementById("userFormRole").value,
        active: document.getElementById("userFormActive").value === "TRUE",
        allowedRegionsList,
        allowedRegions: allowedRegionsList.join("|"),
        canView: getCheck("permCanView"),
        canAdd: getCheck("permCanAdd"),
        canEdit: getCheck("permCanEdit"),
        canDelete: getCheck("permCanDelete"),
        canExport: getCheck("permCanExport"),
        canSettings: getCheck("permCanSettings"),
        ...getDetailedPermissionsPayload()
    };
    // V6.0.9: these security overrides are never sent by a non-Owner.
    if(isCurrentActorSuperAdmin()){
        payload.allowedAllRegions = getCheck("userFormAllowedAllRegions");
        payload.bypassAddPassword = getCheck("permBypassAddPassword");
        payload.bypassEditPassword = getCheck("permBypassEditPassword");
        payload.bypassDeletePassword = getCheck("permBypassDeletePassword");
    }
    const saveButton = document.getElementById("saveUserButton");
    sona3UserSaveInFlight = true;
    if(saveButton){ saveButton.disabled = true; saveButton.setAttribute("aria-busy","true"); }
    try{
        showLoader(!userId ? "جاري إنشاء المستخدم عبر Edge Function..." : (password ? "جاري تحديث المستخدم وتغيير كلمة المرور عبر Edge Functions..." : "جاري تحديث المستخدم في Supabase..."));
        const result = await bridge.updateUserProfile(payload);
        showToast(result.message || "تم تنفيذ العملية", result.success ? "success" : "error", result.success ? 3500 : 7500);
        if(result.success){ hideUserForm(); await loadUsersForSettings(true, {silent:true}); }
    }catch(err){
        showToast(err.message || "تعذر تحديث المستخدم في Supabase. لن يتم تعديل Google Sheet.", "error", 7500);
    }finally{
        hideLoader();
        sona3UserSaveInFlight = false;
        if(saveButton){ saveButton.disabled = false; saveButton.removeAttribute("aria-busy"); }
    }
}

try{
    window.renderUserAllowedRegionsPicker = renderUserAllowedRegionsPicker;
    window.syncUserAllowedRegionsHidden = syncUserAllowedRegionsHidden;
    window.selectVisibleUserRegions = selectVisibleUserRegions;
    window.clearUserAllowedRegions = clearUserAllowedRegions;
    window.updateUserAllowedRegionsVisibility = updateUserAllowedRegionsVisibility;
}catch(_){}

async function deleteUserFromSettings(userId){
    if(!isCurrentActorSuperAdmin() && !userHasPermission("canManageUsers")){
        showPermissionDenied();
        return;
    }
    const user = settingsUsers.find(u=>String(u.userId) === String(userId));
    const username = user ? user.username : userId;
    if(!confirm("سيتم تعطيل المستخدم: " + username + "\nهل تريد المتابعة؟")) return;
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.disableUser !== "function"){
        showToast("تعطيل المستخدم يحتاج Supabase profiles. لن يتم تعديل Google Sheet.", "error", 6500);
        return;
    }
    try{
        showLoader("جاري تعطيل المستخدم في Supabase...");
        const result = await bridge.disableUser(userId);
        hideLoader();
        showToast(result.message || "تم تعطيل المستخدم", result.success ? "success" : "error");
        if(result.success){ await loadUsersForSettings(true, {silent:true}); }
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر تعطيل المستخدم في Supabase", "error", 6500);
    }
}

function setChecked(id,value){
    const el = document.getElementById(id);
    if(el){ el.checked = toBool(value); }
}

function getChecked(id){
    const el = document.getElementById(id);
    return el ? el.checked : false;
}


(function bindPermissionDependenciesV602(){
    function bind(){
        ["permCanSettings","permCanExport","permCanExtractData","permCanViewMedical","permCanManageMedical","permCanManageDistribution","permCanDirectDeliveryOnly"].forEach(function(id){
            const input=document.getElementById(id);
            if(input && !input.dataset.v602Bound){
                input.dataset.v602Bound="1";
                input.addEventListener("change", function(){
                    if(id === "permCanDirectDeliveryOnly" && input.checked) setCheck("permCanManageDistribution",false);
                    if(id === "permCanManageDistribution" && input.checked) setCheck("permCanDirectDeliveryOnly",false);
                    syncPermissionDependencies();
                });
            }
        });
        syncPermissionDependencies();
    }
    if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",bind,{once:true}); else bind();
})();

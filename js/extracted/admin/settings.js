/* ===== js/settings.js — إعدادات النظام والتصميم وكلمات المرور والسجل ===== */
/* يُحمَّل بعد app.js — يعتمد على Supabase admin bridge, currentUser, appSettings, getSetting,
   loadSettings, showLoader, hideLoader, showToast, showPermissionDenied,
   userHasPermission, escapeText, setCheck, getCheck */

function translateAction(action){
    const map = {
        LOGIN:"تسجيل دخول",
        FAILED_LOGIN:"دخول فاشل",
        ADD_CASE:"إضافة حالة",
        UPDATE_CASE:"تعديل حالة",
        DELETE_CASE:"حذف حالة",
        ADD_USER:"إضافة مستخدم",
        UPDATE_USER:"تعديل مستخدم",
        DELETE_USER:"حذف مستخدم",
        UPDATE_PASSWORD_SETTINGS:"تعديل كلمات المرور",
        SAVE_EXPORT_TEMPLATE:"حفظ قالب تصدير",
        DELETE_EXPORT_TEMPLATE:"حذف قالب تصدير",
        EXPORT_IMAGES_ZIP:"تصدير صور الأرشيف"
    };
    return map[action] || action || "عملية";
}


/* ===== DOM helpers: setChecked / getChecked / setValue / getValue ===== */
function setChecked(id,value){
    const el = document.getElementById(id);
    if(el){ el.checked = toBool(value); }
}

function getChecked(id){
    const el = document.getElementById(id);
    return el ? el.checked : false;
}

function setValue(id,value){
    const el = document.getElementById(id);
    if(el){ el.value = value || ""; }
}

function getValue(id){
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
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

function hideStoredInternalPassword(){
    return "";
}


/* ===== B14) Settings: passwords | B15) Settings: logs | B17) Settings: design ===== */
async function loadPasswordSettingsForm(){
    if(!userHasPermission("canManagePasswords")){
        showPermissionDenied();
        return;
    }

    await loadSettings();

    setChecked("setAllPasswordsEnabled", getSetting("allInternalActionPasswordsEnabled","TRUE"));
    setChecked("setAddPasswordEnabled", getSetting("addPasswordEnabled","TRUE"));
    setChecked("setEditPasswordEnabled", getSetting("editPasswordEnabled","TRUE"));
    setChecked("setDeletePasswordEnabled", getSetting("deletePasswordEnabled","TRUE"));

    setValue("setAddPassword", "");
    setValue("setEditPassword", "");
    setValue("setDeletePassword", "");
}

async function savePasswordSettings(){
    if(!userHasPermission("canManagePasswords")){
        showPermissionDenied();
        return;
    }
    const addPassword = getValue("setAddPassword");
    const editPassword = getValue("setEditPassword");
    const deletePassword = getValue("setDeletePassword");
    if((addPassword && addPassword.length < 8) || (editPassword && editPassword.length < 8) || (deletePassword && deletePassword.length < 8)){
        showToast("كلمة مرور العملية الجديدة يجب ألا تقل عن 8 أحرف أو أرقام", "warning");
        return;
    }
    if(!confirm("هل تريد حفظ إعدادات كلمات المرور الجديدة؟")) return;
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.updateSettings !== "function" || typeof bridge.updateActionPasswords !== "function"){
        showToast("خدمة كلمات مرور العمليات الآمنة غير متاحة في هذه النسخة.", "error", 6500);
        return;
    }
    try{
        showLoader("جاري حفظ إعدادات كلمات المرور بأمان...");
        if(addPassword || editPassword || deletePassword){
            await bridge.updateActionPasswords({add:addPassword, edit:editPassword, delete:deletePassword});
        }
        const result = await bridge.updateSettings({
            allInternalActionPasswordsEnabled: getChecked("setAllPasswordsEnabled") ? "TRUE" : "FALSE",
            addPasswordEnabled: getChecked("setAddPasswordEnabled") ? "TRUE" : "FALSE",
            editPasswordEnabled: getChecked("setEditPasswordEnabled") ? "TRUE" : "FALSE",
            deletePasswordEnabled: getChecked("setDeletePasswordEnabled") ? "TRUE" : "FALSE"
        }, "passwords");
        hideLoader();
        showToast(result.message || "تم حفظ إعدادات كلمات المرور بأمان", result.success ? "success" : "error");
        if(result.success){ await loadSettings(); await loadPasswordSettingsForm(); }
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حفظ إعدادات كلمات المرور.", "error", 7000);
    }
}

function formatLogDate(value){
    if(!value){ return "-"; }
    try{
        const d = new Date(value);
        if(!isNaN(d.getTime())){
            return d.toLocaleString("ar-EG");
        }
    }catch(err){}
    return String(value);
}

/* ===== B15) Settings: logs ===== */
async function loadLogsForSettings(){
    if(!userHasPermission("canViewLogs")){
        showPermissionDenied();
        return;
    }
    const status = document.getElementById("logsStatus");
    const list = document.getElementById("logsList");
    if(status){ status.textContent = "جاري تحميل سجل النشاطات من Supabase..."; }
    if(list){ list.innerHTML = ""; }
    try{
        showLoader("جاري تحميل سجل النشاطات...");
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        const result = bridge && typeof bridge.listAuditLogs === "function" ? await bridge.listAuditLogs(250) : {success:false, logs:[]};
        hideLoader();
        if(!result.success){
            lastLogs = [];
            if(status){ status.textContent = result.message || "سجل النشاطات غير متاح من Supabase."; }
            if(list){ list.innerHTML = '<div class="empty-settings-card"><h3>السجل غير متاح</h3><p>جهّز جدول audit_logs و RLS لعرض السجل.</p></div>'; }
            return;
        }
        lastLogs = result.logs || [];
        if(status){ status.textContent = "عدد العمليات: " + lastLogs.length; }
        renderLogsList();
    }catch(err){
        hideLoader();
        if(status){ status.textContent = "تعذر تحميل سجل Supabase"; }
    }
}

function renderLogsList(){
    const list = document.getElementById("logsList");
    const status = document.getElementById("logsStatus");
    if(!list){ return; }

    const q = (document.getElementById("logSearchInput")?.value || "").trim().toLowerCase();
    const actionFilter = document.getElementById("logActionFilter")?.value || "";

    let logs = lastLogs.filter(log=>{
        const actionOk = !actionFilter || String(log.action || "") === actionFilter;
        const text = [log.username, log.action, log.relatedCaseId, log.details]
            .join(" ")
            .toLowerCase();
        const searchOk = !q || text.includes(q);
        return actionOk && searchOk;
    });

    if(status){ status.textContent = "عدد العمليات المعروضة: " + logs.length; }

    if(logs.length === 0){
        list.innerHTML = `<div class="empty-settings-card"><h3>لا توجد عمليات</h3><p>لا توجد نتائج مطابقة للفلتر الحالي.</p></div>`;
        return;
    }

    list.innerHTML = logs.map(log=>`
        <div class="log-card">
            <div class="log-card-head">
                <span class="log-action-badge">${escapeText(translateAction(log.action))}</span>
                <div class="log-meta">${escapeText(formatLogDate(log.dateTime))}</div>
            </div>
            <div class="log-meta">
                <strong>المستخدم:</strong> ${escapeText(log.username || "-")}
                ${log.relatedCaseId ? `<br><strong>CaseID:</strong> ${escapeText(log.relatedCaseId)}` : ""}
            </div>
            <div class="log-details">${escapeText(log.details || "-")}</div>
        </div>
    `).join("");
}

function clearLogFilters(){
    const search = document.getElementById("logSearchInput");
    const action = document.getElementById("logActionFilter");
    if(search){ search.value = ""; }
    if(action){ action.value = ""; }
    renderLogsList();
}


function formatSystemNameForLogin(appName){
    const name = String(appName || "منظومة حالات صناع الحياة أبو المطامير").trim();

    if(name.includes("أبو المطامير")){
        const firstLine = name.replace("أبو المطامير","").trim();
        return `
            <span class="brand-line-1">${escapeText(firstLine || "منظومة حالات صناع الحياة")}</span>
            <span class="brand-line-2">أبو المطامير</span>
        `;
    }

    return `<span class="brand-line-1">${escapeText(name)}</span>`;
}

function updateVersionBadges(){
    return typeof window.sona3ApplyVersionLabels === "function" ? window.sona3ApplyVersionLabels() : undefined;
}

function toggleLoginPassword(){
    const input = document.getElementById("loginPassword");
    if(!input){ return; }

    input.type = input.type === "password" ? "text" : "password";
}

function applyDesignSettings(){
    const appName = getSetting("appName","منظومة حالات صناع الحياة أبو المطامير");
    const appSubtitle = getSetting("appSubtitle","نظام متكامل لإدارة وتتبع الحالات الاجتماعية");
    const primaryColor = getSetting("primaryColor","#0f766e");
    const secondaryColor = getSetting("secondaryColor","#2563eb");

    document.documentElement.style.setProperty("--primary", primaryColor || "#0f766e");
    document.documentElement.style.setProperty("--secondary", secondaryColor || "#2563eb");

    const title = document.getElementById("appTitleText");
    const subtitle = document.getElementById("appSubtitleText");
    const loginBrand = document.getElementById("loginBrandTitle");
    const loginHeaderTitle = document.getElementById("loginHeaderTitle");
    const loginHeaderSubtitle = document.getElementById("loginHeaderSubtitle");
    const loginAppNameText = document.getElementById("loginAppNameText");

    if(title){ title.textContent = appName; }
    if(subtitle){ subtitle.textContent = appSubtitle; }
    if(loginBrand){ loginBrand.innerHTML = formatSystemNameForLogin(appName); }
    if(loginHeaderTitle){ loginHeaderTitle.textContent = appName; }
    if(loginHeaderSubtitle){ loginHeaderSubtitle.textContent = appSubtitle; }
    if(loginAppNameText){ loginAppNameText.textContent = appName; }

    updateVersionBadges();

    document.title = appName;
}

/* ===== B17) Settings: design / theme / version ===== */
function getDesignVersionFallback(){
    if(typeof window.sona3GetAppVersion === "function"){ return window.sona3GetAppVersion(); }
    return String(window.__SONA3_APP_VERSION__ || (window.SONA3_CONFIG && window.SONA3_CONFIG.appVersion) || "v6.2.0");
}

function loadDesignSettingsForm(){
    const appName = getSetting("appName","منظومة حالات صناع الحياة أبو المطامير");
    const appSubtitle = getSetting("appSubtitle","نظام متكامل لإدارة وتتبع الحالات الاجتماعية");
    const primaryColor = getSetting("primaryColor","#0f766e");
    const secondaryColor = getSetting("secondaryColor","#2563eb");
    const caseCardView = getSetting("caseCardView","compact");
    const appVersion = getSetting("identity.versionLabel", getSetting("appVersion", getDesignVersionFallback()));
    const compactHeaderEnabled = getSetting("compactHeaderEnabled","TRUE");
    const compactHeaderTitle = getSetting("compactHeaderTitle","صناع الحياة");

    setValue("designAppName", appName);
    setValue("designAppSubtitle", appSubtitle);
    setValue("designPrimaryColor", primaryColor);
    setValue("designSecondaryColor", secondaryColor);
    setValue("designCaseCardView", caseCardView);
    setValue("designAppVersion", appVersion);
    setChecked("designCompactHeaderEnabled", toBool(compactHeaderEnabled));
    setValue("designCompactHeaderTitle", compactHeaderTitle);

    previewDesignSettings();
}

function previewDesignSettings(){
    const appName = getValue("designAppName") || "منظومة حالات صناع الحياة أبو المطامير";
    const appSubtitle = getValue("designAppSubtitle") || "نظام متكامل لإدارة وتتبع الحالات الاجتماعية";
    const primaryColor = getValue("designPrimaryColor") || "#0f766e";
    const secondaryColor = getValue("designSecondaryColor") || "#2563eb";

    const primaryPreview = document.getElementById("primaryColorPreview");
    const secondaryPreview = document.getElementById("secondaryColorPreview");
    const previewTitle = document.getElementById("designPreviewTitle");
    const previewSubtitle = document.getElementById("designPreviewSubtitle");

    if(primaryPreview){ primaryPreview.style.background = primaryColor; }
    if(secondaryPreview){ secondaryPreview.style.background = secondaryColor; }
    if(previewTitle){ previewTitle.textContent = appName; }
    if(previewSubtitle){ previewSubtitle.textContent = appSubtitle; }
}

function resetDesignSettingsForm(){
    setValue("designAppName","منظومة حالات صناع الحياة أبو المطامير");
    setValue("designAppSubtitle","نظام متكامل لإدارة وتتبع الحالات الاجتماعية");
    setValue("designPrimaryColor","#0f766e");
    setValue("designSecondaryColor","#2563eb");
    setValue("designCaseCardView","compact");
    setValue("designAppVersion", getDesignVersionFallback());
    setChecked("designCompactHeaderEnabled", true);
    setValue("designCompactHeaderTitle", "صناع الحياة");
    previewDesignSettings();
    if(window.v481ApplyCompactHeaderSettings){ window.v481ApplyCompactHeaderSettings(); }
}

async function saveDesignSettings(){
    if(!userHasPermission("canEditDesign")){
        showPermissionDenied();
        return;
    }
    const appName = getValue("designAppName").trim();
    const appSubtitle = getValue("designAppSubtitle").trim();
    const primaryColor = getValue("designPrimaryColor") || "#0f766e";
    const secondaryColor = getValue("designSecondaryColor") || "#2563eb";
    const caseCardView = getValue("designCaseCardView") || "full";
    const rawAppVersion = getValue("designAppVersion") || getDesignVersionFallback();
    const versionCheck = window.SONA3_VERSION_SYNC && typeof window.SONA3_VERSION_SYNC.validate === "function"
        ? window.SONA3_VERSION_SYNC.validate(rawAppVersion)
        : {valid:/^v\d+\.\d+\.\d+$/.test(rawAppVersion), version:rawAppVersion, error:"اكتب رقم الإصدار بالصيغة v6.2.0"};
    if(!versionCheck.valid){ showToast(versionCheck.error || "رقم الإصدار غير صحيح", "warning", 5000); return; }
    const appVersion = versionCheck.version;
    const compactHeaderEnabled = getChecked("designCompactHeaderEnabled") ? "TRUE" : "FALSE";
    const compactHeaderTitle = (getValue("designCompactHeaderTitle") || "صناع الحياة").trim() || "صناع الحياة";
    if(!appName){ showToast("اسم المنظومة مطلوب", "warning"); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.updateSettings !== "function"){
        showToast("حفظ إعدادات التصميم يحتاج جدول settings في Supabase. لن يتم تعديل Google Sheet.", "error", 6500);
        return;
    }
    try{
        showLoader("جاري حفظ إعدادات التصميم في Supabase...");
        const result = await bridge.updateSettings({
            appName, appSubtitle, primaryColor, secondaryColor, caseCardView, appVersion, "identity.versionLabel":appVersion, compactHeaderEnabled, compactHeaderTitle
        }, "design");
        hideLoader();
        if(result.success){
            if(window.SONA3_VERSION_SYNC && typeof window.SONA3_VERSION_SYNC.apply === "function") window.SONA3_VERSION_SYNC.apply(appVersion);
            showToast("تم حفظ إعدادات التصميم في Supabase", "success");
            await loadSettings();
            loadDesignSettingsForm();
            if(window.v481ApplyCompactHeaderSettings){ window.v481ApplyCompactHeaderSettings(); }
        }else{
            showToast(result.message || "تعذر حفظ إعدادات التصميم", "error");
        }
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حفظ إعدادات التصميم في Supabase. لن يتم تعديل Google Sheet.", "error", 7000);
    }
}




function setupNumberValidityHints(){
    document.querySelectorAll(".number-validity-field").forEach(input=>{
        if(input.dataset.validityReady === "1"){ return; }
        input.dataset.validityReady = "1";
        const maxLen = parseInt(input.dataset.validLength || "0", 10);
        const note = document.createElement("div");
        note.className = "number-validity-note";
        input.insertAdjacentElement("afterend", note);

        const update = () => {
            const value = String(input.value || "").replace(/\D/g, "");
            if(input.value !== value){ input.value = value; }
            input.classList.remove("is-valid","is-invalid");
            note.className = "number-validity-note";

            const currentLength = value.length;
            if(!value){
                note.textContent = `0 / ${maxLen}`;
                return;
            }

            if(currentLength === maxLen){
                input.classList.add("is-valid");
                note.classList.add("valid");
                note.textContent = `✓ ${currentLength} / ${maxLen}`;
            }else{
                input.classList.add("is-invalid");
                note.classList.add("invalid");
                note.textContent = `${currentLength} / ${maxLen}`;
            }
        };

        input.addEventListener("input", update);
        update();
    });
}

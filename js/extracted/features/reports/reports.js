/* ============================================================
   js/reports.js — التقارير والطباعة والتصدير
   Extracted from app.js (Phase 3D)
   ============================================================ */

/* Shared service accessors — loaded before feature modules from index.html. */
function buildSona3FileName(parts, extension, options){
    return window.SONA3_FILE_NAMES.build(parts, extension, options);
}
function sona3ExportManager(){
    if(!window.SONA3_EXPORT_MANAGER){ throw new Error("وحدة التصدير المشتركة غير متاحة"); }
    return window.SONA3_EXPORT_MANAGER;
}

function getExportHeaders(){
    return ["الرقم","الاسم","الرقم القومي","الموبايل","مصدر الدخل","الحالة الاجتماعية","عدد الأسرة","ملاحظات","المنطقة","المتطوع","CaseID"];
}

function isPartialCaseDataset(rows,containerId){
    const serverMeta = containerId && window.__SONA3_SERVER_PAGE_META__ && window.__SONA3_SERVER_PAGE_META__[containerId];
    if(serverMeta && Number(serverMeta.total) > (rows || []).length) return true;
    const total = Number(window.__SONA3_CASES_TOTAL__) || 0;
    return total > 0 && total > (rows || []).length;
}

function warnPartialCaseDataset(rows,containerId){
    if(!isPartialCaseDataset(rows,containerId)) return true;
    const message = "المعروض حاليًا جزء من الحالات فقط. استخدم بحث/فلتر محدد أو نفذ تصدير كامل من الخادم عند توفره.";
    if(typeof showToast === "function") showToast(message, "warning", 6500);
    return confirm(message + "\n\nهل تريد تصدير المعروض الحالي فقط؟");
}

function confirmLocalExportFallback(rows,containerId,error){
    const detail = error && error.message ? "\n\nسبب فشل التصدير من الخادم: " + error.message : "";
    const message = "تعذر التصدير الكامل من Supabase. التصدير المحلي قد يحتوي المعروض حاليًا فقط وليس كل قاعدة البيانات.";
    if(typeof showToast === "function") showToast(message, "warning", 6500);
    if(isPartialCaseDataset(rows,containerId)){
        return confirm(message + detail + "\n\nهل تريد تصدير المعروض الحالي فقط؟");
    }
    return confirm("تعذر التصدير من Supabase." + detail + "\n\nهل تريد استخدام التصدير المحلي بدلًا من ذلك؟");
}

function confirmLegacyLocalExport(scopeLabel, rows, containerId){
    const count = Array.isArray(rows) ? rows.length : 0;
    const message = "هذا التصدير يعتمد على الحالات المحملة/المحددة حاليًا فقط وقد لا يشمل كل قاعدة البيانات.";
    const detail = scopeLabel ? "\n\nالنطاق: " + scopeLabel : "";
    const partial = isPartialCaseDataset(rows || [], containerId);
    if(typeof showToast === "function") showToast(message, "warning", 6500);
    return confirm(message + detail + "\nعدد الصفوف المحلي الحالي: " + count + (partial ? "\nتنبيه: قاعدة البيانات أكبر من البيانات المحملة." : "") + "\n\nهل تريد المتابعة؟");
}

function getServerExportOptions(scope){
    if(scope === "search"){
        return {
            search: typeof getCurrentSearchQuery === "function" ? getCurrentSearchQuery() : "",
            filters: {}
        };
    }
    if(scope === "manage"){
        return {
            filters: typeof getManageServerFilters === "function" ? getManageServerFilters() : {}
        };
    }
    if(scope === "missingData"){
        return {
            filters: {dataStatus:"incomplete"}
        };
    }
    if(scope === "incomplete"){
        const current = typeof getIncompleteServerFilters === "function" ? getIncompleteServerFilters() : {};
        const type = String(current.incompleteType || "core");
        const imageAwareTypes = ["core", "frontImage", "backImage", "anyImage", "allImages"];
        if(imageAwareTypes.includes(type)){
            return {
                search: current.search || "",
                filters: {region: current.region || ""},
                postFilter: function(row){
                    return typeof isIncompleteByType === "function" ? isIncompleteByType(row, type) : true;
                }
            };
        }
        return {
            search: current.search || "",
            filters: current
        };
    }
    return {filters:{}};
}

async function exportServerCaseRows(scope,format,filename,localRows,containerId){
    const permission = format === "excel" ? "canExportExcel" : "canExportCSV";
    if(!userHasPermission(permission)){
        showPermissionDenied();
        return;
    }

    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.exportCases !== "function"){
        if(confirmLocalExportFallback(localRows,containerId,new Error("Supabase export bridge غير متاح"))){
            format === "excel" ? exportExcel(localRows,filename) : exportCSV(localRows,filename);
        }
        return;
    }

    let exportedRows = [];
    try{
        showLoader("جاري تجهيز التصدير الكامل من Supabase...");
        const options = getServerExportOptions(scope);
        const result = await bridge.exportCases(Object.assign({}, options, {
            pageSize: 500,
            onProgress:function(progress){
                if(typeof showLoader === "function"){
                    const total = progress.total ? " من " + progress.total : "";
                    showLoader("جاري تجهيز التصدير من Supabase... " + progress.loaded + total);
                }
            }
        }));
        exportedRows = result.rows || [];
        if(typeof options.postFilter === "function"){
            exportedRows = exportedRows.filter(options.postFilter);
        }
        hideLoader();

        if(result.truncated){
            showToast("تم الوصول للحد الآمن للتصدير. الملف قد لا يحتوي كل النتائج.", "warning", 6500);
        }

        format === "excel" ? exportExcel(exportedRows,filename) : exportCSV(exportedRows,filename);
        showToast("تم تصدير " + exportedRows.length + " صف من Supabase", "success", 4500);
    }catch(err){
        hideLoader();
        console.error("Supabase server export failed", err);
        if(confirmLocalExportFallback(localRows,containerId,err)){
            format === "excel" ? exportExcel(localRows,filename) : exportCSV(localRows,filename);
        }
    }
}

function exportCSV(rows,filename){
    runWithLoader("جاري تجهيز الكشف...", function(){
        if(!userHasPermission("canExportCSV")){
            showPermissionDenied();
            return;
        }
        sona3ExportManager().exportCSV({
            headers:getExportHeaders(),
            rows:(rows || []).map(function(row){ return (row || []).slice(0,11); }),
            fileName:filename
        });
        showToast("تم تجهيز ملف CSV","success");
    });
}

function exportExcel(rows,filename){
    runWithLoader("جاري تجهيز الكشف...", function(){
        if(!userHasPermission("canExportExcel")){
            showPermissionDenied();
            return;
        }
        sona3ExportManager().exportExcel({
            headers:getExportHeaders(),
            rows:(rows || []).map(function(row){ return (row || []).slice(0,11); }),
            fileName:filename,
            sheetName:"الحالات",
            rtl:true,
            freezeHeader:true,
            autoFilter:true
        });
        showToast("تم تجهيز ملف Excel","success");
    });
}

function exportSearchCSV(){
    exportServerCaseRows("search","csv",buildSona3FileName(["إدارة الحالات","نتائج البحث"],"csv"),lastSearchResults,"searchResults");
}

function exportSearchExcel(){
    exportServerCaseRows("search","excel",buildSona3FileName(["إدارة الحالات","نتائج البحث"],"xls"),lastSearchResults,"searchResults");
}

function exportManageCSV(){
    exportServerCaseRows("manage","csv",buildSona3FileName(["إدارة الحالات","بيانات الإدارة"],"csv"),lastManageResults,"manageResults");
}

function exportManageExcel(){
    exportServerCaseRows("manage","excel",buildSona3FileName(["إدارة الحالات","بيانات الإدارة"],"xls"),lastManageResults,"manageResults");
}

function previewManagePDF(){
    if(window.SONA3_PROFESSIONAL_PDF){ window.SONA3_PROFESSIONAL_PDF.installOverrides(); return window.previewManagePDF(); }
    showToast("وحدة PDF الاحترافية غير متاحة", "error");
}

function exportAllCSV(){
    exportServerCaseRows("all","csv",buildSona3FileName(["إدارة الحالات","كل الحالات"],"csv"),allRows,null);
}

function exportAllExcel(){
    exportServerCaseRows("all","excel",buildSona3FileName(["إدارة الحالات","كل الحالات"],"xls"),allRows,null);
}

function exportMissingDataCSV(){
    const rows = allRows.filter(isCaseIncomplete);
    exportServerCaseRows("missingData","csv",buildSona3FileName(["إدارة الحالات","الحالات ناقصة البيانات"],"csv"),rows,"missingDataResults");
}

function exportMissingDataExcel(){
    const rows = allRows.filter(isCaseIncomplete);
    exportServerCaseRows("missingData","excel",buildSona3FileName(["إدارة الحالات","الحالات ناقصة البيانات"],"xls"),rows,"missingDataResults");
}




/* Restored settings functions from stable v3.7 */
/* ===== MOVED TO js/users.js: DETAILED_PERMISSION_IDS, permission helpers, applyRolePreset ===== */
/* ===== MOVED TO js/settings.js: translateAction ===== */
/* ===== B13) Settings: users management ===== */
/* ===== MOVED TO js/users.js: B13 users management + setChecked/getChecked/setValue/getValue ===== */

function setValue(id,value){
    const el = document.getElementById(id);
    if(el){ el.value = value || ""; }
}

function getValue(id){
    const el = document.getElementById(id);
    return el ? el.value.trim() : "";
}

/* ===== B14) Settings: passwords ===== */
/* ===== MOVED TO js/settings.js: B14 passwords, B15 logs, B17 design, helpers, setupNumberValidityHints ===== */



/* ============================================================
   V4.3.3 CL — Data Extraction Center Logic
   ============================================================ */
const EXPORT_TEMPLATE_STORAGE_KEY = "caseExportTemplates_v3879";
let dataExportSelectedIds = new Set();
let imageExportSelectedIds = new Set();
let currentImageExportMode = "zip";
let lastDataVisibleRows = [];
let lastImageVisibleRows = [];

function switchExtractMainTab(kind){
    // مفاتيح V6.1.7 هي المرجع؛ مدير الصلاحيات يتكفل فقط بترجمة الأسماء القديمة.
    const allowed = kind === "images"
        ? (userHasPermission("canExportImagesZip") || userHasPermission("canPrintCards"))
        : userHasPermission("canExtractData");
    if(!allowed){
        showPermissionDenied();
        applyPermissionLocks();
        return;
    }
    const dataPanel = document.getElementById("extractDataSection");
    const imagePanel = document.getElementById("extractImagesSection");
    const dataBtn = document.getElementById("extractTabDataBtn");
    const imageBtn = document.getElementById("extractTabImagesBtn");
    const showData = kind !== "images";

    if(dataPanel){ dataPanel.classList.toggle("active", showData); }
    if(imagePanel){ imagePanel.classList.toggle("active", !showData); }
    if(dataPanel){ dataPanel.hidden = !showData; }
    if(imagePanel){ imagePanel.hidden = showData; }
    if(dataBtn){
        dataBtn.classList.toggle("active", showData);
        dataBtn.setAttribute("aria-selected", showData ? "true" : "false");
        dataBtn.tabIndex = showData ? 0 : -1;
    }
    if(imageBtn){
        imageBtn.classList.toggle("active", !showData);
        imageBtn.setAttribute("aria-selected", showData ? "false" : "true");
        imageBtn.tabIndex = showData ? -1 : 0;
    }

    if(showData){
        renderDataExportList();
    }else{
        renderImageExportList();
    }
}

function toggleExtractBox(bodyId, btn){
    const body = document.getElementById(bodyId);
    if(!body){ return; }
    body.classList.toggle("open");
    const icon = btn ? btn.querySelector(".extract-collapse-icon") : null;
    if(icon){ icon.textContent = body.classList.contains("open") ? "إغلاق" : "فتح"; }
}


/* ===== B18) Data extraction: fields / templates ===== */
const EXPORT_FIELDS = [
    {key:"number", label:"رقم الحالة", get:r=>r[0] || ""},
    {key:"name", label:"اسم الحالة", get:r=>r[1] || ""},
    {key:"nationalId", label:"الرقم القومي", get:r=>r[2] || ""},
    {key:"phone", label:"الهاتف", get:r=>r[3] || ""},
    {key:"job", label:"مصدر الدخل / العمل", get:r=>r[4] || ""},
    {key:"status", label:"الحالة الاجتماعية", get:r=>r[5] || ""},
    {key:"familyCount", label:"عدد الأفراد", get:r=>r[6] || ""},
    {key:"notes", label:"الملاحظات", get:r=>r[7] || ""},
    {key:"region", label:"المنطقة", get:r=>r[8] || ""},
    {key:"volunteer", label:"اسم الباحث / المتطوع", get:r=>r[9] || ""},
    {key:"caseId", label:"CaseID", get:r=>r[10] || ""},
    {key:"createdAt", label:"تاريخ الإضافة", get:r=>formatCaseDateFromId(r[10])},
    {key:"imageFront", label:"رابط صورة الوش", get:r=>cleanImageUrl(r[11] || "")},
    {key:"imageBack", label:"رابط صورة الضهر", get:r=>cleanImageUrl(r[12] || "")},
    {key:"signature", label:"التوقيع", get:r=>""}
];
let activeExportFields = EXPORT_FIELDS.slice();
let exportFieldsLoadedFromServer = false;

let extractionRowsCache = null;
let extractionRowsCacheTime = 0;
let extractionRowsLoadingPromise = null;
let extractionRegionRequestSeq = 0;
const EXTRACTION_ROWS_CACHE_TTL = 3 * 60 * 1000;
window.resetExtractionRowsCache = function(){
    extractionRowsCache = null;
    extractionRowsCacheTime = 0;
    extractionRowsLoadingPromise = null;
    try{ dataExportSelectedIds.clear(); imageExportSelectedIds.clear(); }catch(_){ }
};

function getExtractionRows(){
    return Array.isArray(extractionRowsCache) ? extractionRowsCache : (Array.isArray(allRows) ? allRows : []);
}

async function ensureExtractionRowsLoaded(forceRefresh, options){
    options = options || {};
    const silent = !!options.silent;
    if(!forceRefresh && Array.isArray(extractionRowsCache) && Date.now() - extractionRowsCacheTime < EXTRACTION_ROWS_CACHE_TTL){
        return extractionRowsCache;
    }
    if(extractionRowsLoadingPromise){ return extractionRowsLoadingPromise; }
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.exportCases !== "function"){
        extractionRowsCache = Array.isArray(allRows) ? allRows.slice() : [];
        return extractionRowsCache;
    }
    extractionRowsLoadingPromise = (async function(){
        try{
            if(!silent && typeof showToast === "function") showToast("جاري تحديث جميع الحالات المتاحة في الخلفية...", "info", 1800);
            const result = await bridge.exportCases({
                pageSize: Number(window.SONA3_CONFIG && window.SONA3_CONFIG.caseExportPageSize) || 500,
                maxRows: Number(window.SONA3_CONFIG && window.SONA3_CONFIG.caseExportMaxRows) || 100000,
                onProgress: function(progress){
                    const button = document.getElementById("v603LoadExtractionData");
                    if(button){ button.setAttribute("aria-label", `جاري تحميل ${progress.loaded || 0}${progress.total ? " من " + progress.total : ""}`); }
                }
            });
            extractionRowsCache = Array.isArray(result && result.rows) ? result.rows : [];
            extractionRowsCacheTime = Date.now();
            fillExtractRegionSelect("dataExportRegion");
            fillExtractRegionSelect("imageExportRegion");
            renderDataExportList();
            renderImageExportList();
            return extractionRowsCache;
        }catch(error){
            console.warn("تعذر تحميل كامل بيانات الاستخراج؛ سيتم استخدام البيانات المحملة حاليًا", error);
            extractionRowsCache = Array.isArray(allRows) ? allRows.slice() : [];
            extractionRowsCacheTime = Date.now();
            if(!silent && typeof showToast === "function") showToast("تعذر تحميل كل الحالات للاستخراج؛ تم استخدام البيانات المتاحة حاليًا", "warning", 4500);
            return extractionRowsCache;
        }finally{
            extractionRowsLoadingPromise = null;
        }
    })();
    return extractionRowsLoadingPromise;
}

const DEFAULT_EXPORT_TEMPLATES = [
    {templateId:"short", templateName:"كشف مختصر", fields:["name","nationalId","phone","region"], isDefault:true},
    {templateId:"detailed", templateName:"كشف تفصيلي", fields:["number","name","nationalId","phone","job","status","familyCount","notes","region","volunteer","caseId","createdAt","imageFront","imageBack"], isDefault:true},
    {templateId:"aid", templateName:"كشف تسليم مساعدات", fields:["name","nationalId","phone","region","signature"], isDefault:true}
];

function formatCaseDateFromId(caseId){
    const ts = getCaseTimestamp([,,,,,,,,,,caseId]);
    if(!ts){ return ""; }
    try{ return new Date(ts).toLocaleDateString("ar-EG"); }catch(e){ return ""; }
}

function getCaseKey(row){
    return String(row && row[10] ? row[10] : [row?.[1],row?.[2],row?.[8]].join("_")).trim();
}

function getExtractRegions(){
    // The region filter is a UI reflection of the signed session context, not
    // a list inferred from whichever cases happened to be loaded first.
    const user = (window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser()) || window.currentUser || {};
    const values = user && user.sessionContext === true && Array.isArray(user.allowedRegionsList)
        ? user.allowedRegionsList.slice()
        : (Array.isArray(window.cachedRegions) ? window.cachedRegions.slice() : []);
    return Array.from(new Set(values.map(function(value){ return String(value || "").trim(); }).filter(Boolean)))
        .sort(function(a,b){ return a.localeCompare(b,"ar",{numeric:true,sensitivity:"base"}); });
}

function fillExtractRegionSelect(selectId){
    const select = document.getElementById(selectId);
    if(!select){ return; }
    const current = select.value;
    select.innerHTML = `<option value="">كل المناطق</option>`;
    getExtractRegions().forEach(region=>{
        const op = document.createElement("option");
        op.value = region;
        op.textContent = region;
        select.appendChild(op);
    });
    if(current){ select.value = current; }
}

function ensureExtractionLazyControls(){
    const extract = document.getElementById("extract");
    if(!extract || document.getElementById("v603LoadExtractionData")) return;
    const host = extract.querySelector(".extract-hero") || extract;
    const title = host.querySelector("h2,h3") || host;
    host.classList.add("v616-title-smart-host");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "v616-smart-refresh";
    button.id = "v603LoadExtractionData";
    button.textContent = "تحديث جميع الحالات المتاحة";
    button.addEventListener("click", function(){ window.loadExtractionDataOnDemandV603(true); });
    if(title === host){ host.appendChild(button); } else { title.insertAdjacentElement("afterend", button); }
}

window.loadExtractionDataOnDemandV603 = async function(forceRefresh){
    const button = document.getElementById("v603LoadExtractionData");
    if(button){ button.disabled = true; button.textContent = "جاري التحديث..."; }
    if(typeof showToast === "function") showToast("جاري تحديث حالات الاستخراج في الخلفية...", "info", 1800);
    try{
        const rows = await ensureExtractionRowsLoaded(forceRefresh !== false, {silent:true});
        if(typeof showToast === "function") showToast(`تم تحديث ${Array.isArray(rows) ? rows.length : 0} حالة متاحة`, "success", 2200);
        return rows;
    }catch(error){
        if(typeof showToast === "function") showToast(error && error.message || "تعذر تحديث جميع الحالات", "error", 4200);
        throw error;
    }finally{
        if(button){ button.disabled = false; button.textContent = "تحديث جميع الحالات المتاحة"; button.removeAttribute("aria-label"); }
    }
};

window.onExtractionRegionChangedV610 = async function(kind){
    const regionId = kind === "image" ? "imageExportRegion" : "dataExportRegion";
    const listId = kind === "image" ? "imageExportCaseList" : "dataExportCaseList";
    const countId = kind === "image" ? "imageVisibleCount" : "dataVisibleCount";
    const region = document.getElementById(regionId)?.value || "";
    const status = document.getElementById("v603ExtractionLoadStatus");
    const list = document.getElementById(listId);
    const count = document.getElementById(countId);
    const seq = ++extractionRegionRequestSeq;
    if(list) list.innerHTML = `<div class="home-empty-note">جاري تحميل حالات ${region ? "منطقة " + escapeText(region) : "المناطق المتاحة"}...</div>`;
    if(count) count.textContent = "جاري التحميل...";
    if(status) status.textContent = region ? `جاري تحميل حالات منطقة ${region}...` : "جاري تحميل الحالات المتاحة...";
    try{
        const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
        let rows = [];
        if(bridge && typeof bridge.exportCases === "function"){
            const result = await bridge.exportCases({
                pageSize: Number(window.SONA3_CONFIG && window.SONA3_CONFIG.caseExportPageSize) || 500,
                maxRows: Number(window.SONA3_CONFIG && window.SONA3_CONFIG.caseExportMaxRows) || 100000,
                filters: region ? {region:region} : {},
                onProgress: function(progress){
                    if(seq !== extractionRegionRequestSeq) return;
                    if(status) status.textContent = `جاري تحميل الحالات: ${progress.loaded || 0}${progress.total ? " من " + progress.total : ""}`;
                }
            });
            rows = Array.isArray(result && result.rows) ? result.rows : [];
        }else{
            rows = await ensureExtractionRowsLoaded(false,{silent:true});
            if(region) rows = (rows || []).filter(function(row){ return String(row && row[8] || "") === region; });
        }
        if(seq !== extractionRegionRequestSeq) return;
        extractionRowsCache = Array.isArray(rows) ? rows : [];
        extractionRowsCacheTime = Date.now();
        if(kind === "image") renderImageExportList(); else renderDataExportList();
        if(status) status.textContent = extractionRowsCache.length ? `تم تحميل ${extractionRowsCache.length} حالة مطابقة.` : "اكتمل التحميل ولا توجد حالات مطابقة.";
    }catch(error){
        if(seq !== extractionRegionRequestSeq) return;
        if(list) list.innerHTML = `<div class="home-empty-note">تعذر تحميل حالات المنطقة حاليًا</div>`;
        if(count) count.textContent = "0 حالة ظاهرة";
        if(status) status.textContent = error && error.message || "تعذر تحديث حالات المنطقة.";
    }
};

function initExtractPage(){
    ensureExtractionLazyControls();
    fillExtractRegionSelect("dataExportRegion");
    fillExtractRegionSelect("imageExportRegion");
    if(typeof loadRegions === "function"){
        Promise.resolve(loadRegions()).then(function(){
            fillExtractRegionSelect("dataExportRegion");
            fillExtractRegionSelect("imageExportRegion");
        }).catch(function(){});
    }
    // V6.0.3: no full-system read on tab open. Current-page data is rendered first;
    // the user explicitly requests the complete extraction set when needed.
    renderExportFields();
    renderExportTemplates();
    renderDataExportList();
    renderImageExportList();
    applyPermissionLocks();
    loadExportFieldsFromServer().then(function(changed){
        if(changed){
            renderExportFields();
            renderExportTemplates();
        }
    }).catch(function(){});
}

function filterRowsForExtraction(searchId, regionId){
    const q = (document.getElementById(searchId)?.value || "").trim().toLowerCase();
    const region = document.getElementById(regionId)?.value || "";
    return sortCasesNewestFirst(getExtractionRows()).filter(row=>{
        if(region && String(row[8] || "") !== region){ return false; }
        if(!q){ return true; }
        return [row[1],row[2],row[3],row[8],row[9],row[5]].join(" ").toLowerCase().includes(q);
    });
}

function renderExtractCaseList(containerId, rows, selectedSet, type){
    const box = document.getElementById(containerId);
    if(!box){ return; }
    if(!rows.length){
        box.innerHTML = `<div class="home-empty-note">لا توجد حالات مطابقة</div>`;
        return;
    }
    box.innerHTML = rows.map(row=>{
        const id = getCaseKey(row);
        const checked = selectedSet.has(id) ? "checked" : "";
        const name = escapeText(row[1] || "-");
        const meta = escapeText(`📍 ${row[8] || "بدون منطقة"} — 📱 ${row[3] || "بدون موبايل"} — 👤 ${row[9] || "بدون متطوع"}`);
        return `
            <label class="extract-case-row">
                <input type="checkbox" ${checked} onchange="toggleExtractCase('${type}','${escapeText(id)}',this.checked)">
                <div class="extract-case-main">
                    <div class="extract-case-name">${name}</div>
                    <div class="extract-case-meta">${meta}</div>
                </div>
            </label>`;
    }).join("");
}

function toggleExtractCase(type,id,checked){
    const set = type === "data" ? dataExportSelectedIds : imageExportSelectedIds;
    if(checked){ set.add(id); }else{ set.delete(id); }
    updateExtractSelectedCounts();
}

function updateExtractSelectedCounts(){
    const dataSummary = document.getElementById("dataSelectedSummary");
    const imageSummary = document.getElementById("imageSelectedSummary");
    if(dataSummary){ dataSummary.textContent = `${dataExportSelectedIds.size} حالة محددة`; }
    if(imageSummary){ imageSummary.textContent = `${imageExportSelectedIds.size} حالة محددة`; }
}

function renderDataExportList(){
    lastDataVisibleRows = filterRowsForExtraction("dataExportSearch","dataExportRegion");
    const count = document.getElementById("dataVisibleCount");
    if(count){ count.textContent = `${lastDataVisibleRows.length} حالة ظاهرة`; }
    renderExtractCaseList("dataExportCaseList", lastDataVisibleRows, dataExportSelectedIds, "data");
    updateExtractSelectedCounts();
}

function renderImageExportList(){
    lastImageVisibleRows = filterRowsForExtraction("imageExportSearch","imageExportRegion");
    const count = document.getElementById("imageVisibleCount");
    if(count){ count.textContent = `${lastImageVisibleRows.length} حالة ظاهرة`; }
    renderExtractCaseList("imageExportCaseList", lastImageVisibleRows, imageExportSelectedIds, "image");
    updateExtractSelectedCounts();
}

function selectVisibleDataExport(flag){
    lastDataVisibleRows.forEach(row=>{
        const id = getCaseKey(row);
        if(flag){ dataExportSelectedIds.add(id); }else{ dataExportSelectedIds.delete(id); }
    });
    renderDataExportList();
}

function selectVisibleImageExport(flag){
    lastImageVisibleRows.forEach(row=>{
        const id = getCaseKey(row);
        if(flag){ imageExportSelectedIds.add(id); }else{ imageExportSelectedIds.delete(id); }
    });
    renderImageExportList();
}

function getRowsBySelectedIds(selectedSet){
    return sortCasesNewestFirst(getExtractionRows()).filter(row=>selectedSet.has(getCaseKey(row)));
}

let customExportTemplatesCache = [];
let exportTemplatesLoadedFromServer = false;

function getCustomExportTemplates(){
    if(exportTemplatesLoadedFromServer){
        return customExportTemplatesCache || [];
    }

    // Fallback احتياطي فقط لو الخادم غير متاح.
    try{
        return JSON.parse(localStorage.getItem(EXPORT_TEMPLATE_STORAGE_KEY) || "[]");
    }catch(e){
        return [];
    }
}

function setCustomExportTemplates(list){
    customExportTemplatesCache = Array.isArray(list) ? list : [];
    exportTemplatesLoadedFromServer = true;

    // نسخة احتياطية محلية لاستخدامها فقط لو السيرفر لم يرد.
    try{
        localStorage.setItem(EXPORT_TEMPLATE_STORAGE_KEY, JSON.stringify(customExportTemplatesCache));
    }catch(e){}
}

function getAllExportTemplates(){
    return DEFAULT_EXPORT_TEMPLATES.concat(getCustomExportTemplates());
}

function getActiveExportFields(){
    return activeExportFields && activeExportFields.length ? activeExportFields : EXPORT_FIELDS;
}

function getSupabaseSessionTokenForReports(){
    try{
        const session = JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null") || {};
        return session.access_token || "";
    }catch(_){
        return "";
    }
}

function dynamicExportValue(row, key){
    const values = row && Array.isArray(row.__dynamicValues) ? row.__dynamicValues : [];
    const found = values.find(item => String(item && item.key || "") === String(key));
    return found ? (found.value || "") : "";
}

function normalizeCaseFieldForExport(field){
    if(!field || field.is_active === false){ return null; }
    const key = String(field.field_key || field.key || field.id || "").trim();
    if(!key){ return null; }
    return {
        key,
        label: String(field.label_ar || field.label || key),
        get: row => dynamicExportValue(row, key)
    };
}

async function loadExportFieldsFromServer(){
    if(exportFieldsLoadedFromServer){ return false; }
    exportFieldsLoadedFromServer = true;
    try{
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        if(!bridge || typeof bridge.request !== "function"){ return false; }
        const anon = (window.SONA3_CONFIG && window.SONA3_CONFIG.supabaseAnonKey) || "";
        const token = getSupabaseSessionTokenForReports() || anon;
        const authHeaders = {apikey:anon, Authorization:"Bearer " + token, "Content-Type":"application/json"};
        const rows = await bridge.request("/rest/v1/case_fields?select=*&is_active=eq.true&order=sort_order.asc", {headers:authHeaders}).catch(function(){
            return bridge.request("/rest/v1/case_fields?select=*&order=sort_order.asc", {headers:authHeaders});
        });
        const seen = new Set(EXPORT_FIELDS.map(field => field.key));
        const dynamicFields = (rows || [])
            .map(normalizeCaseFieldForExport)
            .filter(Boolean)
            .filter(function(field){
                if(seen.has(field.key)){ return false; }
                seen.add(field.key);
                return true;
            });
        activeExportFields = EXPORT_FIELDS.concat(dynamicFields);
        return dynamicFields.length > 0;
    }catch(err){
        console.warn("case_fields export load skipped", err && err.message || err);
        activeExportFields = EXPORT_FIELDS.slice();
        return false;
    }
}

function canManageExportTemplates(){
    return userHasPermission("canManageTemplates") || userHasPermission("canExport");
}

async function loadExportTemplatesFromServer(showErrors=false){
    try{
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        if(!bridge || typeof bridge.listExportTemplates !== "function"){
            throw new Error("قوالب الإخراج غير جاهزة");
        }
        const result = await bridge.listExportTemplates();
        if(result && result.success){
            setCustomExportTemplates(result.templates || []);
            return true;
        }
        if(showErrors){ showToast(result && result.message ? result.message : "تعذر تحميل قوالب الكشوفات من Supabase", "warning", 3500); }
    }catch(err){
        console.warn("تعذر تحميل قوالب Supabase، سيتم استخدام القوالب المحلية فقط.");
        if(showErrors){ showToast("قوالب التصدير المخصصة تحتاج جداول قوالب الإخراج في التخزين الرئيسي.", "warning", 5000); }
    }
    customExportTemplatesCache = getCustomExportTemplates();
    return false;
}

function renderExportTemplates(preferredId){
    renderExportTemplatesAsync(preferredId);
}

async function renderExportTemplatesAsync(preferredId){
    const select = document.getElementById("exportTemplateSelect");
    if(!select){ return; }
    if(!document.querySelector(".export-field-check")){
        renderExportFields();
    }

    const current = preferredId || select.value;

    if(!exportTemplatesLoadedFromServer){
        await loadExportTemplatesFromServer(false);
    }

    const templates = getAllExportTemplates();
    select.innerHTML = templates.map(t=>`<option value="${escapeText(t.templateId)}">${escapeText(t.templateName)}${t.isDefault ? " — افتراضي" : ""}</option>`).join("");

    if(current && templates.some(t=>t.templateId === current)){
        select.value = current;
    }

    if(!select.value && templates[0]){
        select.value = templates[0].templateId;
    }

    applyExportTemplateFromSelect(false);
    applyPermissionLocks();
}

function renderExportFields(){
    const box = document.getElementById("exportFieldsGrid");
    if(!box){ return; }
    box.innerHTML = getActiveExportFields().map(f=>`
        <label class="extract-field-item">
            <input type="checkbox" class="export-field-check" value="${escapeText(f.key)}">
            <span>${escapeText(f.label)}</span>
        </label>
    `).join("");
}

function setExportFieldSelection(fields){
    const wanted = new Set(fields || []);
    document.querySelectorAll(".export-field-check").forEach(ch=>{ ch.checked = wanted.has(ch.value); });
}

function getSelectedExportFields(){
    return Array.from(document.querySelectorAll(".export-field-check:checked")).map(ch=>ch.value);
}

function applyExportTemplateFromSelect(showMsg=true){
    if(!document.querySelector(".export-field-check")){
        renderExportFields();
    }
    const id = document.getElementById("exportTemplateSelect")?.value;
    const template = getAllExportTemplates().find(t=>t.templateId === id);
    if(!template){ return; }
    setExportFieldSelection(template.fields || []);
    const name = document.getElementById("exportTemplateName");
    if(name){ name.value = template.isDefault ? "" : template.templateName; }
    if(showMsg){ showToast("تم تطبيق القالب", "success", 1600); }
}

async function saveExportTemplate(){
    const name = (document.getElementById("exportTemplateName")?.value || "").trim();
    const fields = getSelectedExportFields();
    if(!canManageExportTemplates()){ showToast("ليس لديك صلاحية إدارة قوالب التصدير", "error"); return; }
    if(!name){ showToast("اكتب اسم القالب أولاً", "warning"); return; }
    if(!fields.length){ showToast("اختر حقول القالب أولاً", "warning"); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.saveExportTemplate !== "function"){
        showToast("حفظ القوالب يحتاج جداول قوالب الإخراج في التخزين الرئيسي.", "error", 6500);
        return;
    }
    const selectId = document.getElementById("exportTemplateSelect")?.value || "";
    const selectedDefault = DEFAULT_EXPORT_TEMPLATES.some(t=>t.templateId === selectId);
    const templateId = selectedDefault ? "" : selectId;
    showLoader("جاري حفظ القالب في Supabase...");
    try{
        const result = await bridge.saveExportTemplate({templateId, templateName:name, fields});
        hideLoader();
        if(!result || !result.success){ showToast(result && result.message ? result.message : "تعذر حفظ القالب", "error", 4000); return; }
        exportTemplatesLoadedFromServer = false;
        customExportTemplatesCache = [];
        await renderExportTemplatesAsync(result.templateId || templateId);
        showToast(result.message || "تم حفظ القالب في Supabase", "success");
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حفظ القالب في Supabase. لن يتم تعديل Google Sheet.", "error", 6500);
    }
}

async function deleteExportTemplate(){
    const id = document.getElementById("exportTemplateSelect")?.value;
    if(DEFAULT_EXPORT_TEMPLATES.some(t=>t.templateId === id)){ showToast("لا يمكن حذف القوالب الافتراضية", "warning"); return; }
    if(!id){ showToast("اختر قالبًا للحذف", "warning"); return; }
    if(!canManageExportTemplates()){ showToast("ليس لديك صلاحية حذف قوالب التصدير", "error"); return; }
    if(!confirm("هل تريد حذف هذا القالب؟")) return;
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.deleteExportTemplate !== "function"){
        showToast("حذف القوالب يحتاج جداول قوالب الإخراج في التخزين الرئيسي.", "error", 6500);
        return;
    }
    showLoader("جاري حذف القالب من Supabase...");
    try{
        const result = await bridge.deleteExportTemplate(id);
        hideLoader();
        if(!result || !result.success){ showToast(result && result.message ? result.message : "تعذر حذف القالب", "error", 4000); return; }
        exportTemplatesLoadedFromServer = false;
        customExportTemplatesCache = [];
        await renderExportTemplatesAsync("short");
        showToast(result.message || "تم حذف القالب من Supabase", "success");
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حذف القالب من Supabase. لن يتم تعديل Google Sheet.", "error", 6500);
    }
}

function buildExportTable(){
    const rows = getRowsBySelectedIds(dataExportSelectedIds);
    const selectedFields = getSelectedExportFields();
    if(!rows.length){ showToast("لم يتم اختيار حالات", "warning"); return null; }
    if(!selectedFields.length){ showToast("لم يتم اختيار حقول للتصدير", "warning"); return null; }
    const fields = selectedFields.map(k=>getActiveExportFields().find(f=>f.key===k)).filter(Boolean);
    const headers = fields.map(f=>f.label);
    const body = rows.map(row=>fields.map(f=>f.get(row)));
    return {headers, body};
}

function getExportFileBaseName(){
    const selectedTemplate = getAllExportTemplates().find(t=>t.templateId === (document.getElementById("exportTemplateSelect")?.value || ""));
    const base = selectedTemplate ? selectedTemplate.templateName : "كشف الحالات";
    return buildSona3FileName(["استخراج البيانات", base], "");
}

function exportSelectedCasesCSV(){
    runWithLoader("جاري تجهيز ملف CSV...", function(){
        if(!userHasPermission("canExportCSV")){ showPermissionDenied(); return; }
        const selectedRows = getRowsBySelectedIds(dataExportSelectedIds);
        if(!confirmLegacyLocalExport("الحالات المختارة من النتائج المحملة حاليًا", selectedRows, null)){ return; }
        const table = buildExportTable(); if(!table){ return; }
        sona3ExportManager().exportCSV({headers:table.headers, rows:table.body, fileName:getExportFileBaseName() + ".csv"});
        showToast("تم تجهيز ملف CSV", "success");
    });
}

function exportSelectedCasesExcel(){
    runWithLoader("جاري تجهيز ملف Excel...", function(){
        if(!userHasPermission("canExportExcel")){ showPermissionDenied(); return; }
        const selectedRows = getRowsBySelectedIds(dataExportSelectedIds);
        if(!confirmLegacyLocalExport("الحالات المختارة من النتائج المحملة حاليًا", selectedRows, null)){ return; }
        const table = buildExportTable(); if(!table){ return; }
        sona3ExportManager().exportExcel({
            headers:table.headers,
            rows:table.body,
            fileName:getExportFileBaseName() + ".xls",
            sheetName:"استخراج البيانات",
            rtl:true,
            freezeHeader:true,
            autoFilter:true
        });
        showToast("تم تجهيز ملف Excel", "success");
    });
}


function exportSelectedCasesPDF(){
    if(window.SONA3_PROFESSIONAL_PDF){ window.SONA3_PROFESSIONAL_PDF.installOverrides(); return window.exportSelectedCasesPDF(); }
    showToast("وحدة PDF الاحترافية غير متاحة", "error");
}

function downloadBlob(blob, filename){
    return sona3ExportManager().downloadBlob(blob, filename);
}

function sanitizeFileName(name){
    return String(name || "")
        .replace(/[\\/:*?"<>|]/g," ")
        .replace(/\s+/g," ")
        .trim() || "بدون_اسم";
}

function getIdPrefix(row){
    const nid = String(row[2] || "").replace(/\D/g,"");
    return nid ? nid.slice(0,7) : "NOID";
}

function uniqueFileName(base, used){
    let name = base, n = 2;
    const extIndex = base.lastIndexOf(".");
    const stem = extIndex >= 0 ? base.slice(0,extIndex) : base;
    const ext = extIndex >= 0 ? base.slice(extIndex) : "";
    while(used.has(name)){
        name = `${stem} (${n})${ext}`;
        n++;
    }
    used.add(name);
    return name;
}

function makeCardImageFileName(row, side, used){
    const prefix = getIdPrefix(row);
    const name = sanitizeFileName(row[1] || "بدون اسم");
    const base = `${prefix} - ${name} - ${side}.jpg`;
    return uniqueFileName(base, used);
}

function setImageExportMode(mode){
    const permission = mode === "zip" ? "canExportImagesZip" : "canPrintCards";
    if(!userHasPermission(permission)){ showPermissionDenied(); applyPermissionLocks(); return; }
    currentImageExportMode = mode;
    document.getElementById("zipModeBtn")?.classList.toggle("active", mode === "zip");
    document.getElementById("printModeBtn")?.classList.toggle("active", mode === "print");
    const zipPanel = document.getElementById("zipModePanel");
    const printPanel = document.getElementById("printModePanel");
    if(zipPanel){ zipPanel.style.display = mode === "zip" ? "block" : "none"; }
    if(printPanel){ printPanel.style.display = mode === "print" ? "block" : "none"; }
    if(mode === "print" && typeof updateCardsPerPageHint === "function"){
        updateCardsPerPageHint();
    }
}

function buildImageExportPayload(){
    const rows = getRowsBySelectedIds(imageExportSelectedIds);
    if(!rows.length){ showToast("لم يتم اختيار حالات", "warning"); return null; }
    if(!confirmLegacyLocalExport("صور البطاقات للحالات المختارة من النتائج المحملة حاليًا", rows, null)){ return null; }
    const used = new Set();
    const images = [];
    rows.forEach(row=>{
        if(row[11]) images.push({url: cleanImageUrl(row[11]), filename: makeCardImageFileName(row,"front",used), side:"front", caseId:row[10], name:row[1]});
        if(row[12]) images.push({url: cleanImageUrl(row[12]), filename: makeCardImageFileName(row,"back",used), side:"back", caseId:row[10], name:row[1]});
    });
    if(!images.length){ showToast("الحالات المختارة لا تحتوي على صور بطاقة", "warning"); return null; }
    return {rows, images};
}

/* ===== B19) Image archive / A4 print helpers ===== */
async function exportCardsZip(){
    if(!userHasPermission("canExportImagesZip")){ showPermissionDenied(); return; }
    const payload = buildImageExportPayload(); if(!payload){ return; }
    showLoader("جاري تحميل الصور وتجهيز ملف أرشيف...");
    try{
        // v5.3.4: Apps Script backend ZIP is disabled by default to prevent Google Sheet writes.
        // Client-side ZIP remains available when JSZip can load the selected images.

        if(typeof JSZip === "undefined"){
            throw new Error("خدمة تجهيز الأرشيف غير متاحة حاليًا. تأكد من اتصال الإنترنت أو حاول لاحقًا.");
        }
        const zip = new JSZip();
        let failed = 0;
        for(const img of payload.images){
            try{
                const url = ensureDirectDriveLink(img.url);
                const res = await fetch(url);
                if(!res.ok) throw new Error("تعذر تحميل صورة");
                const blob = await res.blob();
                zip.file(img.filename, blob);
            }catch(err){
                console.warn("تعذر تجهيز إحدى الصور داخل الأرشيف.");
                failed++;
            }
        }
        if(Object.keys(zip.files).length === 0){ throw new Error("تعذر تحميل الصور لتجهيز ملف أرشيف"); }
        const content = await zip.generateAsync({type:"blob"});
        downloadBlob(content, buildSona3FileName(["استخراج البيانات","صور البطاقات"],"zip"));
        hideLoader();
        showToast(failed ? `تم تجهيز ملف أرشيف مع تخطي ${failed} صورة` : "تم تجهيز ملف أرشيف بنجاح", failed ? "warning" : "success");
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر تجهيز ملف أرشيف", "error", 4500);
    }
}

function getCardsA4PrintMode(){
    const input = document.getElementById("cardsA4PrintMode");
    return input && input.value === "duplex" ? "duplex" : "single";
}

function getDuplexFlipMode(){
    const input = document.getElementById("cardsDuplexFlipMode");
    return input && input.value === "short-edge" ? "short-edge" : "long-edge";
}

function reorderDuplexBackRows(pageRows, flipMode){
    const source = (pageRows || []).slice();
    const rowsCount = source.length / 2;
    const output = new Array(source.length).fill(null);
    for(let row=0; row<rowsCount; row++){
        for(let col=0; col<2; col++){
            const sourceIndex = row * 2 + col;
            const targetRow = flipMode === "short-edge" ? (rowsCount - 1 - row) : row;
            const targetCol = flipMode === "long-edge" ? (1 - col) : col;
            output[targetRow * 2 + targetCol] = source[sourceIndex] || null;
        }
    }
    return output;
}

function getAllowedCardsPerPageForMode(mode){
    return mode === "duplex" ? [6,8,10,12,14] : [3,4,5,6,7];
}

function getDefaultCardsPerPageForMode(mode){
    return mode === "duplex" ? 10 : 5;
}

function rebuildCardsPerA4Options(mode, keepCurrent){
    const select = document.getElementById("cardsPerA4Page");
    if(!select){ return; }

    const allowed = getAllowedCardsPerPageForMode(mode);
    const current = parseInt(select.value || "", 10);
    const nextValue = keepCurrent && allowed.includes(current) ? current : getDefaultCardsPerPageForMode(mode);

    select.innerHTML = allowed.map(function(value){
        let label;
        if(mode === "duplex"){
            label = value + " بطاقات — 2 عمود × " + (value / 2) + " صفوف";
        }else{
            label = value + " حالات";
        }
        return '<option value="' + value + '"' + (value === nextValue ? ' selected' : '') + '>' + label + '</option>';
    }).join('');
}

function setCardsA4PrintMode(mode){
    const normalizedMode = mode === "duplex" ? "duplex" : "single";
    const input = document.getElementById("cardsA4PrintMode");
    if(input){ input.value = normalizedMode; }

    document.getElementById("singleSideModeBtn")?.classList.toggle("active", normalizedMode === "single");
    document.getElementById("duplexModeBtn")?.classList.toggle("active", normalizedMode === "duplex");
    const duplexOptions = document.getElementById("cardsDuplexOptions");
    if(duplexOptions){ duplexOptions.style.display = normalizedMode === "duplex" ? "" : "none"; }

    rebuildCardsPerA4Options(normalizedMode, false);
    updateCardsPerPageHint();
}

function getCardsPerA4Page(){
    const mode = getCardsA4PrintMode();
    const select = document.getElementById("cardsPerA4Page");
    const value = parseInt(select ? select.value : String(getDefaultCardsPerPageForMode(mode)), 10);
    const allowed = getAllowedCardsPerPageForMode(mode);
    return allowed.includes(value) ? value : getDefaultCardsPerPageForMode(mode);
}

function getCardsPrintLayout(cardsPerPage, mode){
    const normalizedMode = mode === "duplex" ? "duplex" : "single";
    const allowed = getAllowedCardsPerPageForMode(normalizedMode);
    const safeCardsPerPage = allowed.includes(cardsPerPage) ? cardsPerPage : getDefaultCardsPerPageForMode(normalizedMode);
    const rows = normalizedMode === "duplex" ? safeCardsPerPage / 2 : safeCardsPerPage;

    // V489: Chrome Print safe layout + Duplex layout.
    // نستخدم مساحة طباعة أقصر من A4 الحقيقي حتى لا يقوم Chrome Android بترحيل آخر صف لصفحة جديدة.
    // الصفوف ثابتة ومتساوية، لكن صندوق الصورة له حد أقصى حتى لا تكبر البطاقة بصورة مبالغ فيها عند اختيار عدد قليل.
    const safePageHeightMm = 270;
    const pageWidthMm = 198;
    const gapMap = {3: 4.5, 4: 3.2, 5: 2.4, 6: 1.8, 7: 1.35};
    const colGapMap = {3: 5.0, 4: 4.0, 5: 3.2, 6: 2.6, 7: 2.2};
    const gapMm = gapMap[rows] || 2.4;
    const rowSlotMm = (safePageHeightMm - (gapMm * (rows - 1))) / rows;
    const maxBoxHeightMm = normalizedMode === "duplex" ? 58 : 55;
    const boxHeightMm = Math.min(rowSlotMm, maxBoxHeightMm);

    return {
        mode: normalizedMode,
        rows,
        cardsPerPage: safeCardsPerPage,
        rowSlotMm,
        boxHeightMm,
        gapMm,
        pageWidthMm,
        pageHeightMm: safePageHeightMm,
        colGapMm: colGapMap[rows] || 3.2,
        columns: normalizedMode === "duplex" ? 2 : 1
    };
}

function updateCardsPerPageHint(){
    const hint = document.getElementById("cardsPerA4Hint");
    if(!hint){ return; }
    const mode = getCardsA4PrintMode();
    const count = getCardsPerA4Page();
    if(mode === "duplex"){
        const flipLabel = getDuplexFlipMode() === "short-edge" ? "قلب على الحافة القصيرة" : "قلب على الحافة الطويلة";
        hint.textContent = `طباعة مزدوجة: ${count} بطاقات — 2 عمود × ${count / 2} صفوف — الظهر يُعاد ترتيبه تلقائيًا حسب ${flipLabel}.`;
    }else{
        hint.textContent = `طباعة على جهة واحدة: ${count} حالات في كل صفحة A4 — كل حالة صف واحد يحتوي وش البطاقة وضهر البطاقة جنب بعض.`;
    }
}

function getCardImageHtml(row, side){
    if(!row){ return ''; }
    const imageIndex = side === "back" ? 12 : 11;
    const label = side === "back" ? "back" : "front";
    return row[imageIndex] ? '<img src="' + escapeText(ensureDirectDriveLink(row[imageIndex])) + '" alt="' + label + '" loading="eager" decoding="sync">' : '';
}

function buildSingleSidedCardPage(pageRows, layout){
    const rowsHtml = pageRows.map(function(row){
        if(!row){
            return '<div class="print-card-row empty-row"><div class="single-card-pair"><div class="print-img-box"></div><div class="print-img-box"></div></div></div>';
        }
        return '<div class="print-card-row">' +
            '<div class="single-card-pair">' +
                '<div class="print-img-box front-box">' + getCardImageHtml(row, "front") + '</div>' +
                '<div class="print-img-box back-box">' + getCardImageHtml(row, "back") + '</div>' +
            '</div>' +
        '</div>';
    }).join('');

    return '<section class="a4-print-page single-print-page cards-per-page-' + layout.cardsPerPage + ' rows-' + layout.rows + '">' + rowsHtml + '</section>';
}

function buildDuplexSidePage(pageRows, layout, side, pageNumber){
    const cellsHtml = pageRows.map(function(row, index){
        if(!row){
            return '<div class="duplex-card-cell empty-cell" data-card-index="' + index + '"><div class="duplex-img-box"></div></div>';
        }
        return '<div class="duplex-card-cell" data-card-index="' + index + '"><div class="duplex-img-box ' + side + '-box">' + getCardImageHtml(row, side) + '</div></div>';
    }).join('');

    const sideLabel = side === "back" ? "backs" : "fronts";
    const style = '--duplex-rows:' + layout.rows + ';--duplex-row-height:' + layout.rowSlotMm + 'mm;--duplex-row-gap:' + layout.gapMm + 'mm;--duplex-col-gap:' + layout.colGapMm + 'mm;';
    const previewLabel = side === "back" ? "ظهر" : "وجه";
    return '<section class="a4-print-page duplex-print-page duplex-' + sideLabel + ' cards-per-page-' + layout.cardsPerPage + ' rows-' + layout.rows + '" style="' + style + '" data-page="' + pageNumber + '" data-side="' + side + '"><span class="duplex-side-label" aria-label="معاينة ' + previewLabel + '">معاينة: ' + previewLabel + ' — الورقة ' + pageNumber + '</span>' + cellsHtml + '</section>';
}

function buildCardsPrintHtml(autoPrint){
    const rows = getRowsBySelectedIds(imageExportSelectedIds);
    if(!rows.length){ showToast("لم يتم اختيار حالات", "warning"); return ""; }
    if(!confirmLegacyLocalExport("طباعة صور بطاقات لحالات مختارة من النتائج المحملة حاليًا", rows, null)){ return ""; }

    const mode = getCardsA4PrintMode();
    const cardsPerPage = getCardsPerA4Page();
    const layout = getCardsPrintLayout(cardsPerPage, mode);
    const pages = [];

    for(let i=0;i<rows.length;i+=cardsPerPage){
        const pageRows = rows.slice(i,i+cardsPerPage);
        while(pageRows.length < cardsPerPage){
            pageRows.push(null);
        }

        if(mode === "duplex"){
            const sheetNumber = Math.floor(pages.length / 2) + 1;
            const backRows = reorderDuplexBackRows(pageRows, getDuplexFlipMode());
            pages.push(buildDuplexSidePage(pageRows, layout, "front", sheetNumber));
            pages.push(buildDuplexSidePage(backRows, layout, "back", sheetNumber));
        }else{
            pages.push(buildSingleSidedCardPage(pageRows, layout));
        }
    }

    const rowsHtml = pages.join('');
    const title = mode === "duplex" ? "طباعة مزدوجة لصور البطاقات" : "طباعة صور البطاقات";
    const documentTitleParts = rows.length === 1
        ? ["استخراج البيانات", title, rows[0][1] || rows[0][10] || "بدون اسم"]
        : ["استخراج البيانات", title];
    const documentTitle = buildSona3FileName(documentTitleParts, "");
    const note = mode === "duplex"
        ? `${cardsPerPage} بطاقات — 2 عمود × ${cardsPerPage / 2} صفوف — ${getDuplexFlipMode() === "short-edge" ? "حافة قصيرة" : "حافة طويلة"}`
        : `${cardsPerPage} حالات في الصفحة — كل حالة: وش + ضهر`;

    const autoPrintScript = autoPrint ? `
        (function(){
            function waitForImages(){
                var imgs = Array.prototype.slice.call(document.images || []);
                if(!imgs.length){ return Promise.resolve(); }
                return Promise.all(imgs.map(function(img){
                    if(img.complete && img.naturalWidth !== 0){ return Promise.resolve(); }
                    return new Promise(function(resolve){
                        var done = function(){ resolve(); };
                        img.addEventListener('load', done, {once:true});
                        img.addEventListener('error', done, {once:true});
                    });
                }));
            }
            window.addEventListener('load', function(){
                waitForImages().then(function(){
                    setTimeout(function(){ window.print(); }, 450);
                });
            });
        })();` : '';

    const duplexCss = mode === "duplex" ? `<style>
      .duplex-print-page{direction:ltr!important;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;grid-template-rows:repeat(var(--duplex-rows),var(--duplex-row-height))!important;column-gap:var(--duplex-col-gap)!important;row-gap:var(--duplex-row-gap)!important;align-content:start!important;justify-content:stretch!important;}
      .duplex-card-cell{direction:rtl!important;min-width:0!important;min-height:0!important;box-sizing:border-box!important;}
      .duplex-img-box{width:100%!important;height:100%!important;box-sizing:border-box!important;}
      .duplex-img-box img{width:100%!important;height:100%!important;object-fit:contain!important;}
      .duplex-side-label{position:absolute;z-index:2;top:2mm;right:2mm;padding:1mm 2mm;border-radius:3px;background:#0f172a;color:#fff;font:700 10px Arial,sans-serif;direction:rtl;pointer-events:none;}
      @media screen and (max-width:700px){html,body{max-width:100%;overflow-x:hidden}.a4-print-page{width:calc(100vw - 16px)!important;max-width:198mm!important;margin:0 auto 12px!important}.duplex-print-page{min-width:0!important;}}
      @media print{.duplex-print-page{direction:ltr!important;}.duplex-side-label{display:none!important;}}
    </style>` : "";
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(documentTitle)}</title><link rel="stylesheet" href="css/extracted/inline-style-005.css">${duplexCss}</head><body><div class="no-print"><button onclick="window.print()">طباعة / حفظ PDF</button><button onclick="window.close()">إغلاق</button><span class="print-note">${note}</span></div>${rowsHtml}<script>${autoPrintScript}<\/script></body></html>`;
}

function openPrintWindow(autoPrint){
    const html = buildCardsPrintHtml(autoPrint);
    if(!html){ return; }
    const w = window.open("", "_blank");
    if(!w){ showToast("المتصفح منع فتح نافذة الطباعة", "error"); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
}

function previewCardsPrint(){
    runWithLoader("جاري تجهيز معاينة الطباعة...", function(){ openPrintWindow(false); });
}
function printCardsA4(){
    const mode = getCardsA4PrintMode();
    if(mode === "duplex"){
        // V6.0.2: restore V542 duplex: fronts page, then matching backs page.
        return runWithLoader("جاري تجهيز الطباعة المزدوجة...", function(){ openPrintWindow(true); });
    }
    // Validated single-sided direct PDF path is intentionally untouched.
    return downloadCardsPdfDirect();
}

/* V600 — Direct real PDF download for ID card images. */
function bytesToBinaryString(bytes){
    let out = "";
    const chunkSize = 0x8000;
    for(let i=0;i<bytes.length;i+=chunkSize){
        out += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return out;
}

function binaryStringToBytes(binary){
    const out = new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++){
        out[i] = binary.charCodeAt(i) & 255;
    }
    return out;
}

function base64ToBytes(base64){
    const clean = String(base64 || "").split(",").pop() || "";
    return binaryStringToBytes(atob(clean));
}

function detectImageMime(bytes, fallback){
    if(bytes && bytes.length >= 4){
        if(bytes[0] === 0xFF && bytes[1] === 0xD8){ return "image/jpeg"; }
        if(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47){ return "image/png"; }
        if(bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46){ return "image/webp"; }
    }
    return fallback || "application/octet-stream";
}

function getJpegInfo(bytes){
    if(!bytes || bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8){
        throw new Error("الصورة ليست JPEG");
    }
    let offset = 2;
    while(offset < bytes.length){
        while(offset < bytes.length && bytes[offset] === 0xFF){ offset++; }
        const marker = bytes[offset++];
        if(marker === 0xD9 || marker === 0xDA){ break; }
        if(offset + 1 >= bytes.length){ break; }
        const length = (bytes[offset] << 8) + bytes[offset + 1];
        if(length < 2){ break; }
        const sofMarkers = [0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF];
        if(sofMarkers.includes(marker)){
            if(offset + 7 >= bytes.length){ break; }
            const height = (bytes[offset + 3] << 8) + bytes[offset + 4];
            const width = (bytes[offset + 5] << 8) + bytes[offset + 6];
            const components = bytes[offset + 7] || 3;
            return {width, height, components};
        }
        offset += length;
    }
    throw new Error("تعذر قراءة أبعاد صورة JPEG");
}

function getPngInfo(bytes){
    if(!bytes || bytes.length < 24){ throw new Error("الصورة ليست PNG"); }
    const width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
    const height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
    return {width: width >>> 0, height: height >>> 0, components: 3};
}

function blobToJpegBytes(blob){
    return new Promise(function(resolve, reject){
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = function(){
            try{
                const canvas = document.createElement("canvas");
                canvas.width = img.naturalWidth || img.width;
                canvas.height = img.naturalHeight || img.height;
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0);
                const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
                const bytes = base64ToBytes(dataUrl);
                URL.revokeObjectURL(url);
                resolve({bytes, mime:"image/jpeg", info:getJpegInfo(bytes)});
            }catch(err){
                URL.revokeObjectURL(url);
                reject(err);
            }
        };
        img.onerror = function(){
            URL.revokeObjectURL(url);
            reject(new Error("تعذر تحويل الصورة إلى JPEG"));
        };
        img.src = url;
    });
}

async function fetchImageForDirectPdf(rawUrl){
    const url = ensureDirectDriveLink(cleanImageUrl(rawUrl));
    const response = await fetch(url, {cache:"no-store", mode:"cors"});
    if(!response.ok){
        throw new Error("تعذر تحميل صورة من Drive");
    }
    const blob = await response.blob();
    let bytes = new Uint8Array(await blob.arrayBuffer());
    let mime = detectImageMime(bytes, blob.type);

    if(mime === "image/jpeg" || mime === "image/jpg"){
        return {bytes, mime:"image/jpeg", info:getJpegInfo(bytes)};
    }

    // في حالة PNG/WebP أو أي صيغة أخرى، نحولها محليًا إلى JPEG حتى يمكن تضمينها داخل PDF بسيط وثابت.
    return await blobToJpegBytes(blob);
}

function makePdfName(rows){
    const selectedRows = Array.isArray(rows) ? rows : [];
    const parts = selectedRows.length === 1
        ? ["استخراج البيانات", "بطاقات الحالة", selectedRows[0][1] || selectedRows[0][10] || "بدون اسم"]
        : ["استخراج البيانات", "بطاقات الحالات"];
    return buildSona3FileName(parts, "pdf");
}

function fitRect(imgW, imgH, boxX, boxY, boxW, boxH, pad){
    const safePad = Number.isFinite(pad) ? pad : 2;
    const maxW = Math.max(1, boxW - safePad * 2);
    const maxH = Math.max(1, boxH - safePad * 2);
    const scale = Math.min(maxW / imgW, maxH / imgH);
    const w = imgW * scale;
    const h = imgH * scale;
    return {
        x: boxX + (boxW - w) / 2,
        y: boxY + (boxH - h) / 2,
        w,
        h
    };
}

function escapePdfName(name){
    return String(name || "Im").replace(/[^A-Za-z0-9_]/g, "");
}

function createDirectCardsPdfBlob(cardRows, cardsPerPage){
    const enc = new TextEncoder();
    const objects = [null];
    function toBytes(part){
        if(part instanceof Uint8Array){ return part; }
        return enc.encode(String(part));
    }
    function addObject(chunks){
        objects.push(Array.isArray(chunks) ? chunks : [chunks]);
        return objects.length - 1;
    }
    function setObject(num, chunks){
        objects[num] = Array.isArray(chunks) ? chunks : [chunks];
    }

    const pagesObjNum = addObject("");
    const catalogObjNum = addObject("");

    const pageW = 595.28; // A4 width in points
    const pageH = 841.89; // A4 height in points
    const margin = 14;    // هامش صغير، لكن التثبيت الحقيقي هنا من رسم PDF نفسه وليس من شاشة الطباعة.
    const colGap = 10;
    const rowGapMap = {4: 8, 5: 7, 6: 5, 7: 4};
    const rowGap = rowGapMap[cardsPerPage] || 7;
    const rowsCount = cardsPerPage;
    const usableW = pageW - (margin * 2);
    const usableH = pageH - (margin * 2);
    const rowH = (usableH - (rowGap * (rowsCount - 1))) / rowsCount;
    const boxW = (usableW - colGap) / 2;
    const boxH = rowH;
    const boxStroke = "0.86 0.89 0.94 RG 0.5 w";

    const pageNums = [];
    const totalPages = Math.ceil(cardRows.length / cardsPerPage);

    for(let p=0;p<totalPages;p++){
        const pageItems = cardRows.slice(p * cardsPerPage, p * cardsPerPage + cardsPerPage);
        const xObjects = [];
        const commands = ["q 1 1 1 rg 0 0 " + pageW.toFixed(2) + " " + pageH.toFixed(2) + " re f Q\n"];

        for(let r=0;r<cardsPerPage;r++){
            const item = pageItems[r] || null;
            const topY = pageH - margin - ((r + 1) * rowH) - (r * rowGap);
            const backBoxX = margin;
            const frontBoxX = margin + boxW + colGap;
            const rowY = topY;

            // حدود خفيفة حول مكان الوش والضهر لتقريب شكل المعاينة، ولا تؤثر على عدد الحالات.
            commands.push("q " + boxStroke + " " + backBoxX.toFixed(2) + " " + rowY.toFixed(2) + " " + boxW.toFixed(2) + " " + boxH.toFixed(2) + " re S Q\n");
            commands.push("q " + boxStroke + " " + frontBoxX.toFixed(2) + " " + rowY.toFixed(2) + " " + boxW.toFixed(2) + " " + boxH.toFixed(2) + " re S Q\n");

            const drawSide = function(side, boxX){
                if(!side || !side.bytes || !side.info){ return; }
                const imgNum = addObject([
                    "<< /Type /XObject /Subtype /Image /Width " + side.info.width + " /Height " + side.info.height +
                    " /ColorSpace " + (side.info.components === 1 ? "/DeviceGray" : side.info.components === 4 ? "/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]" : "/DeviceRGB") +
                    " /BitsPerComponent 8 /Filter /DCTDecode /Length " + side.bytes.length + " >>\nstream\n",
                    side.bytes,
                    "\nendstream"
                ]);
                const name = "Im" + imgNum;
                xObjects.push("/" + escapePdfName(name) + " " + imgNum + " 0 R");
                const fit = fitRect(side.info.width, side.info.height, boxX, rowY, boxW, boxH, 2);
                commands.push("q " + fit.w.toFixed(2) + " 0 0 " + fit.h.toFixed(2) + " " + fit.x.toFixed(2) + " " + fit.y.toFixed(2) + " cm /" + escapePdfName(name) + " Do Q\n");
            };

            // RTL المطلوب: الوش يمين، الضهر شمال.
            if(item){
                drawSide(item.back, backBoxX);
                drawSide(item.front, frontBoxX);
            }
        }

        const content = commands.join("");
        const contentBytes = enc.encode(content);
        const contentObj = addObject(["<< /Length " + contentBytes.length + " >>\nstream\n", contentBytes, "\nendstream"]);
        const resources = xObjects.length ? "<< /XObject << " + xObjects.join(" ") + " >> >>" : "<< >>";
        const pageObj = addObject("<< /Type /Page /Parent " + pagesObjNum + " 0 R /MediaBox [0 0 " + pageW.toFixed(2) + " " + pageH.toFixed(2) + "] /Resources " + resources + " /Contents " + contentObj + " 0 R >>");
        pageNums.push(pageObj);
    }

    setObject(pagesObjNum, "<< /Type /Pages /Kids [" + pageNums.map(n => n + " 0 R").join(" ") + "] /Count " + pageNums.length + " >>");
    setObject(catalogObjNum, "<< /Type /Catalog /Pages " + pagesObjNum + " 0 R >>");

    const parts = [];
    const offsets = [0];
    let length = 0;
    function push(part){
        const bytes = toBytes(part);
        parts.push(bytes);
        length += bytes.length;
    }

    push("%PDF-1.4\n%Azkar Direct PDF\n");
    for(let i=1;i<objects.length;i++){
        offsets[i] = length;
        push(i + " 0 obj\n");
        for(const part of objects[i]){ push(part); }
        push("\nendobj\n");
    }
    const xrefOffset = length;
    push("xref\n0 " + objects.length + "\n");
    push("0000000000 65535 f \n");
    for(let i=1;i<objects.length;i++){
        push(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    push("trailer\n<< /Size " + objects.length + " /Root " + catalogObjNum + " 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF");

    const out = new Uint8Array(length);
    let pos = 0;
    for(const part of parts){
        out.set(part, pos);
        pos += part.length;
    }
    return new Blob([out], {type:"application/pdf"});
}

async function downloadCardsPdfDirect(){
    if(!userHasPermission("canPrintCards")){ showPermissionDenied(); return; }
    const rows = getRowsBySelectedIds(imageExportSelectedIds);
    if(!rows.length){ showToast("لم يتم اختيار حالات", "warning"); return; }

    const cardsPerPage = getCardsPerA4Page();
    showLoader("جاري تجهيز ملف PDF مباشر...");

    try{
        const cardRows = [];
        let loadedImages = 0;
        let failedImages = 0;

        for(let i=0;i<rows.length;i++){
            const row = rows[i];
            const item = {caseId: row[10] || "", name: row[1] || "", front: null, back: null};

            if(row[11]){
                try{ item.front = await fetchImageForDirectPdf(row[11]); loadedImages++; }
                catch(err){ console.warn("تعذر تجهيز صورة وش البطاقة للـ PDF المباشر", err); failedImages++; }
            }
            if(row[12]){
                try{ item.back = await fetchImageForDirectPdf(row[12]); loadedImages++; }
                catch(err){ console.warn("تعذر تجهيز صورة ضهر البطاقة للـ PDF المباشر", err); failedImages++; }
            }
            cardRows.push(item);
        }

        if(!loadedImages){
            throw new Error("تعذر تحميل الصور داخل PDF المباشر. استخدم المعاينة/الطباعة الاحتياطية أو جرّب اتصال شبكة مختلف.");
        }

        const pdfBlob = createDirectCardsPdfBlob(cardRows, cardsPerPage);
        downloadBlob(pdfBlob, makePdfName(rows));
        hideLoader();
        showToast(failedImages ? `تم تحميل PDF مباشر مع تخطي ${failedImages} صورة` : "تم تحميل PDF مباشر بنجاح", failedImages ? "warning" : "success", 4500);
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر تجهيز PDF مباشر", "error", 6500);
    }
}

/* ===== B20) Extract page initialization ===== */
(function installExtractRuntimeHooks(){
    function install(){
        if(window.__azExtractRuntimeHooksInstalled){ return; }
        window.__azExtractRuntimeHooksInstalled = true;
        if(document.getElementById("extract")?.classList.contains("active")){
            initExtractPage();
        }
    }
    if(document.readyState === "loading"){
        document.addEventListener("DOMContentLoaded", install, {once:true});
    }else{
        install();
    }
})();

if(typeof setupNumberValidityHints === "function"){ setupNumberValidityHints(); }

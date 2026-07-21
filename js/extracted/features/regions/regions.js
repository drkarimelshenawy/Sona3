/* ===== js/regions.js — إدارة المناطق (Settings: regions) ===== */
/* يُحمَّل بعد app.js — يعتمد على Supabase admin bridge, currentUser, loadRegions,
   showLoader, hideLoader, showToast, showPermissionDenied,
   userHasPermission, escapeText */

let settingsRegions = [];

function hideRegionForm(){
    const box = document.getElementById("regionFormBox");
    if(box){ box.style.display = "none"; }
}

function showRegionForm(){
    const box = document.getElementById("regionFormBox");
    if(box){ box.style.display = "block"; }
}

/* ===== B16) Settings: regions ===== */
function resetRegionForm(){
    showRegionForm();
    document.getElementById("regionFormTitle").textContent = "إضافة منطقة جديدة";
    document.getElementById("regionOriginalName").value = "";
    document.getElementById("regionFormName").value = "";
    document.getElementById("regionFormName").focus();
}

async function loadRegionsForSettings(){
    if(!userHasPermission("canManageRegions")){
        showPermissionDenied();
        return;
    }
    const status = document.getElementById("regionsStatus");
    const box = document.getElementById("regionsResults");
    if(status){ status.textContent = "جاري تحميل المناطق من Supabase..."; }
    if(box){ box.innerHTML = ""; }
    try{
        showLoader("جاري تحميل المناطق...");
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        const result = bridge && typeof bridge.listRegionRecords === "function" ? await bridge.listRegionRecords() : {success:false, regions:[]};
        hideLoader();
        if(!result.success){ if(status){ status.textContent = result.message || "تعذر تحميل المناطق من Supabase"; } return; }
        settingsRegions = result.regions || [];
        if(status){ status.textContent = "عدد المناطق: " + settingsRegions.length; }
        renderSettingsRegions();
    }catch(err){
        hideLoader();
        if(status){ status.textContent = err.message || "حدث خطأ أثناء تحميل المناطق من Supabase"; }
    }
}

function renderSettingsRegions(){
    const box = document.getElementById("regionsResults");
    if(!box){ return; }

    if(!settingsRegions.length){
        box.innerHTML = `<div class="result-card">لا توجد مناطق للعرض</div>`;
        return;
    }

    box.innerHTML = settingsRegions.map(region=>{
        const safeName = escapeText(region || "");
        return `
            <div class="region-card">
                <h3>📍 ${safeName}</h3>
                <div class="region-actions">
                    <button class="mini-btn mini-edit" onclick="editRegionFromSettings('${safeName}')">✍️ تعديل</button>
                    <button class="mini-btn mini-delete" onclick="deleteRegionFromSettings('${safeName}')">🗑️ حذف</button>
                </div>
            </div>
        `;
    }).join("");
}

function editRegionFromSettings(regionName){
    showRegionForm();
    document.getElementById("regionFormTitle").textContent = "تعديل منطقة";
    document.getElementById("regionOriginalName").value = regionName || "";
    document.getElementById("regionFormName").value = regionName || "";
    document.getElementById("regionFormBox").scrollIntoView({behavior:"smooth",block:"start"});
}


/* Compatibility wrappers for region buttons */
function updateRegion(regionName){
    editRegionFromSettings(regionName);
}

function deleteRegion(regionName){
    deleteRegionFromSettings(regionName);
}

async function saveRegionFromSettings(){
    if(!userHasPermission("canManageRegions")){
        showPermissionDenied();
        return;
    }
    const originalName = document.getElementById("regionOriginalName").value.trim();
    const regionName = document.getElementById("regionFormName").value.trim();
    if(!regionName){ showToast("اسم المنطقة مطلوب", "warning"); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge){ showToast("إدارة المناطق غير متاحة حاليًا.", "error", 6500); return; }
    try{
        showLoader("جاري حفظ المنطقة في Supabase...");
        const result = originalName ? await bridge.updateRegion(originalName, regionName) : await bridge.addRegion(regionName);
        hideLoader();
        showToast(result.message || "تم حفظ المنطقة في Supabase", result.success ? "success" : "error");
        if(result.success){ hideRegionForm(); await loadRegionsForSettings(); await loadRegions(); }
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حفظ المنطقة في Supabase. تأكد من RLS. لن يتم تعديل Google Sheet.", "error", 7500);
    }
}

async function deleteRegionFromSettings(regionName){
    if(!userHasPermission("canManageRegions")){
        alert("ليس لديك صلاحية حذف المناطق");
        return;
    }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.previewRegionDelete !== "function" || typeof bridge.deleteRegion !== "function"){ showToast("وظيفة التعطيل الآمن غير متاحة في هذا الإصدار.", "error", 6500); return; }
    try{
        showLoader("جاري معاينة أثر تعطيل المنطقة...");
        const preview = await bridge.previewRegionDelete(regionName);
        hideLoader();
        if(!preview || preview.success === false){ throw new Error(preview && preview.message || "تعذر معاينة أثر المنطقة"); }
        const summary = [
            "المنطقة: " + (preview.region_name || regionName),
            "الحالات المرتبطة: " + Number(preview.cases_count || 0),
            "الطلبات الطبية: " + Number(preview.medical_requests_count || 0),
            "عناصر التوزيعات: " + Number(preview.distribution_items_count || 0),
            "التوزيعات المرتبطة: " + Number(preview.distributions_count || 0),
            "تعيينات المستخدمين: " + Number(preview.user_assignments_count || 0)
        ].join("\n");
        if(!confirm("سيتم تعطيل المنطقة مع الاحتفاظ بالبيانات المرتبطة.\n\n" + summary + "\n\nهل تريد المتابعة؟")) return;
        const reason = prompt("اكتب سبب تعطيل المنطقة (بحد أقصى 500 حرف):", "تعطيل المنطقة من لوحة الإدارة");
        if(reason === null) return;
        if(!String(reason).trim() || String(reason).trim().length > 500){ showToast("السبب مطلوب وبحد أقصى 500 حرف", "warning", 5000); return; }
        showLoader("جاري تعطيل المنطقة بأمان...");
        const result = await bridge.deleteRegion(regionName, String(reason).trim());
        hideLoader();
        showToast(result && result.message || "تم تعطيل المنطقة", result && result.success ? "success" : "error");
        if(result && result.success){ await loadRegionsForSettings(); await loadRegions(); }
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر تعطيل المنطقة بأمان.", "error", 7500);
    }
}



/* Final global aliases to prevent missing function errors from any cached/older buttons */
window.updateRegion = function(regionName){
    return editRegionFromSettings(regionName);
};

window.deleteRegion = function(regionName){
    return deleteRegionFromSettings(regionName);
};

window.editRegion = function(regionName){
    return editRegionFromSettings(regionName);
};

window.removeRegion = function(regionName){
    return deleteRegionFromSettings(regionName);
};

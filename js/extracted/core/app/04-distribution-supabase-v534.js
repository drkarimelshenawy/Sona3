/* ============================================================
   Sona3 v5.3.4 — Distribution Supabase storage bridge
   Uses public.distributions and public.distribution_items.
   Apps Script / Google Sheet distribution writes remain disabled.
   ============================================================ */
const DT_SHARED_STORAGE_PATCH_VERSION = "v5.3.4 distribution-supabase-storage";
let dtServerSyncInProgress = false;
let dtLastServerLoadAt = 0;
let dtCandidateRegionsFromSupabase = [];
let dtDeleteDistributionInFlight = false;

function deliveryBridge(){
    return window.SONA3_V070_SUPABASE_ADMIN_BRIDGE || null;
}

function deliveryCurrentRole(){
    const user = currentUser || window.currentUser || {};
    return String(user.roleCode || user.role || "").trim().toLowerCase().replace(/[\s\-]+/g, "_");
}

function deliveryIsPrivilegedUser(){
    const role = deliveryCurrentRole();
    return role === "super_admin" || role === "superadmin" || role === "owner" || role === "system_owner";
}

function userCanManageDistribution(){
    return deliveryIsPrivilegedUser() || (typeof userHasPermission === "function" && userHasPermission("canManageDistribution"));
}

function userCanOpenDistribution(){
    return userCanManageDistribution() || (typeof userHasPermission === "function" && (
        userHasPermission("canOpenDistribution") ||
        userHasPermission("canDirectDeliveryOnly")
    ));
}

function applyDeliveryPermissionLocks(){
    try{
        document.querySelectorAll(".dt-save-wide,[onclick^=\"deleteDeliveryCampaign\"],#dtCreateDistributionBox button").forEach(function(el){
            el.disabled = false;
            el.classList.remove("locked-option");
            el.classList.remove("sona3-legacy-write-disabled");
            el.setAttribute("aria-disabled", "false");
            el.removeAttribute("title");
            delete el.dataset.sona3FullCutoverDisabled;
        });
    }catch(_){}
}

function deliveryCurrentUsername(){
    return currentUser && currentUser.username ? currentUser.username : "غير معروف";
}

function deliverySourceItemMap(){
    const map = {};
    try{
        (allRows || []).forEach(function(row, index){
            const item = makeDeliveryItem(row, index);
            if(item && item.key){ map[item.key] = item; }
        });
    }catch(_){}
    return map;
}

async function ensureDeliveryCasesLoaded(loadAll){
    try{
        const bridge = await waitForDeliveryReadBridge();
        if(loadAll && bridge && typeof bridge.exportCases === "function"){
            const result = await bridge.exportCases({pageSize:500, maxRows:100000});
            allRows = result && Array.isArray(result.rows) ? result.rows.slice() : [];
            window.__SONA3_CASES_TOTAL__ = result && result.total || allRows.length;
            window.__SONA3_DISTRIBUTION_FULL_CASES__ = true;
            return !!allRows.length;
        }
        // V6.0.3: opening the module loads only the first operational page.
        if(bridge && typeof bridge.listCasesPage === "function"){
            const page = await bridge.listCasesPage({page:1, pageSize:200});
            allRows = page && Array.isArray(page.rows) ? page.rows.slice() : [];
            window.__SONA3_CASES_TOTAL__ = page && page.total || allRows.length;
            window.__SONA3_DISTRIBUTION_FULL_CASES__ = allRows.length >= Number(window.__SONA3_CASES_TOTAL__ || 0);
        }else if((!allRows || !allRows.length) && typeof loadCSV === "function"){
            await loadCSV(true);
        }
    }catch(err){
        showToast(err.message || "تعذر تحميل الحالات للتوزيع", "error", 6500);
    }
    return !!(allRows && allRows.length);
}

function ensureDistributionLazyControl(){
    const root = document.getElementById("distribution");
    if(!root || document.getElementById("v603LoadAllDistributionCases")) return;
    const host = root.querySelector(".dt-hero-line") || root.querySelector(".dt-hero") || root;
    const title = host.querySelector("h2,h3") || host;
    host.classList.add("v616-title-smart-host");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "v616-smart-refresh";
    button.id = "v603LoadAllDistributionCases";
    button.textContent = "تحديث جميع الحالات المتاحة";
    button.addEventListener("click", function(){ window.loadAllDistributionCasesV603(); });
    if(title === host){ host.appendChild(button); } else { title.insertAdjacentElement("afterend", button); }
}

window.loadAllDistributionCasesV603 = async function(){
    const button=document.getElementById("v603LoadAllDistributionCases");
    try{
        if(button){button.disabled=true;button.textContent="جاري التحديث...";}
        if(typeof showToast === "function") showToast("جاري تحديث حالات التوزيع في الخلفية...", "info", 1800);
        await ensureDeliveryCasesLoaded(true);
        await loadDeliveryCandidateRegionsFromSupabase();
        populateDeliveryRegions();
        renderDeliveryAll();
        if(typeof showToast === "function") showToast(`تم تحديث ${allRows.length} حالة متاحة`, "success", 2200);
    }catch(error){
        if(typeof showToast === "function") showToast(error && error.message || "تعذر التحديث الكامل", "error", 6500);
    }finally{ if(button){button.disabled=false;button.textContent="تحديث جميع الحالات المتاحة";} }
};

function waitForDeliveryReadBridge(){
    if(window.SONA3_V067_SUPABASE_READ_BRIDGE){ return Promise.resolve(window.SONA3_V067_SUPABASE_READ_BRIDGE); }
    return new Promise(function(resolve){
        let tries = 0;
        const timer = setInterval(function(){
            tries++;
            if(window.SONA3_V067_SUPABASE_READ_BRIDGE || tries >= 30){
                clearInterval(timer);
                resolve(window.SONA3_V067_SUPABASE_READ_BRIDGE || null);
            }
        }, 100);
    });
}

function mergeDeliveryItemsFromServer(items){
    const source = deliverySourceItemMap();
    return (items || []).map(function(item){
        const base = source[item.key] || {};
        return Object.assign({}, base, item, {
            key:item.key || base.key || "",
            caseId:base.caseId || item.caseId || "",
            supabaseCaseId:base.supabaseCaseId || item.supabaseCaseId || "",
            regionId:base.regionId || item.regionId || "",
            region:item.region || base.region || "بدون منطقة",
            name:item.name || base.name || "حالة محفوظة",
            deliveryStatus:item.deliveryStatus || base.deliveryStatus || "غير محدد",
            deliveryNotes:item.deliveryNotes || base.deliveryNotes || ""
        });
    });
}

function normalizeDeliveryRegionNames(values){
    return Array.from(new Set((values || [])
        .map(function(value){ return String(value || "").trim(); })
        .filter(Boolean)))
        .sort(function(a, b){ return a.localeCompare(b, "ar"); });
}

async function loadDeliveryCandidateRegionsFromSupabase(){
    const bridge = await waitForDeliveryReadBridge();
    let regions = [];
    if(bridge && typeof bridge.listDistributionRegionNames === "function"){
        regions = await bridge.listDistributionRegionNames();
    }
    regions = normalizeDeliveryRegionNames(regions);
    if(!regions.length){
        regions = normalizeDeliveryRegionNames(getDeliveryRegionsFromRows());
    }
    dtCandidateRegionsFromSupabase = regions;
    window.__SONA3_DISTRIBUTION_CANDIDATE_REGIONS__ = regions.slice();
    setDeliverySelectOptions("dtCandidateRegion", regions, "كل المناطق");
    return regions;
}

populateDeliveryRegions = function(){
    const allRegions = dtCandidateRegionsFromSupabase.length
        ? dtCandidateRegionsFromSupabase.slice()
        : getDeliveryRegionsFromRows();
    setDeliverySelectOptions("dtCandidateRegion", allRegions, "كل المناطق");
    populateCurrentCampaignRegionFilters();
};

function normalizeDeliveryCampaignFromServer(campaign){
    campaign = campaign || createEmptyDeliveryCampaign();
    return {
        id: campaign.id || "",
        name: campaign.name || "",
        type: campaign.type || "",
        date: campaign.date || "",
        mode: campaign.mode || "general",
        notes: campaign.notes || "",
        createdAt: campaign.createdAt || "",
        updatedAt: campaign.updatedAt || "",
        items: mergeDeliveryItemsFromServer(campaign.items || [])
    };
}

function replaceCampaignInCache(campaign){
    if(!campaign || !campaign.id){ return campaign; }
    const copy = JSON.parse(JSON.stringify(campaign));
    const idx = dtCampaigns.findIndex(function(c){ return c.id === copy.id; });
    if(idx >= 0){ dtCampaigns[idx] = copy; }
    else{ dtCampaigns.unshift(copy); }
    return copy;
}

function cacheDeliveryCampaignsLocally(){ return; }
function loadDeliveryCampaignsLocalFallback(){ dtCampaigns = []; }

async function loadDeliveryCampaignsFromServer(showMessage){
    const bridge = deliveryBridge();
    if(!bridge || typeof bridge.listDistributions !== "function"){
        dtCampaigns = [];
        if(showMessage){ showToast("التوزيعات تحتاج Supabase bridge. لن يتم تعديل Google Sheet.", "error", 6500); }
        return false;
    }
    try{
        const result = await bridge.listDistributions();
        if(!result || !result.success){ throw new Error(result && result.message || "تعذر تحميل التوزيعات"); }
        dtCampaigns = (result.campaigns || []).map(normalizeDeliveryCampaignFromServer);
        dtLastServerLoadAt = Date.now();
        return true;
    }catch(err){
        dtCampaigns = [];
        if(showMessage){ showToast(err.message || "تعذر تحميل التوزيعات من Supabase", "error", 7000); }
        return false;
    }
}

loadDeliveryCampaigns = async function(){
    await loadDeliveryCampaignsFromServer(false);
};

initDistributionAndDelivery = async function(){
    if(!userCanOpenDistribution()){
        showPermissionDenied("ليس لديك صلاحية فتح التوزيع والتسليم");
        return;
    }
    if(!dtInitialized){
        dtInitialized = true;
        renderDeliveryPrintFields();
    }
    ensureDistributionLazyControl();
    showLoader("جاري تحميل الصفحة الأولى من الحالات للتوزيع...");
    await ensureDeliveryCasesLoaded(false);
    hideLoader();
    await loadDeliveryCampaignsFromServer(false);
    await loadDeliveryCandidateRegionsFromSupabase();
    populateDeliveryRegions();
    renderDeliveryAll();
    if(!allRows || !allRows.length){ showToast("لم يتم تحميل الحالات بعد، لذلك فلتر المناطق سيظل فارغًا.", "warning", 6500); }
    else if(!dtCandidateRegionsFromSupabase.length){ showToast("تم تحميل الحالات، لكن لم يتم العثور على مناطق مرتبطة بالحالات.", "warning", 6500); }
    applyDeliveryPermissionLocks();
};

saveDeliveryCampaign = async function(){
    if(window.Sona3AppCore&&!(await window.Sona3AppCore.allowOnlineService()))return;
    const savedEpoch=window.Sona3AppCore?.workEpoch('dtCreateDistributionBox');
    if(!userCanManageDistribution()){
        showPermissionDenied();
        return;
    }
    readDeliveryFormIntoCurrent();
    try{
        const checkedKeys = new Set(Array.from(document.querySelectorAll(".dt-candidate-check:checked")).map(function(ch){ return ch.dataset.key; }));
        if(checkedKeys.size && Array.isArray(dtLastCandidateRows)){
            const pendingItems = dtLastCandidateRows.filter(function(obj){ return checkedKeys.has(obj.item.key); }).map(function(obj){ return obj.item; });
            if(pendingItems.length && typeof addItemsToCurrentDelivery === "function"){
                addItemsToCurrentDelivery(pendingItems);
                readDeliveryFormIntoCurrent();
            }
        }else if((!dtCurrentCampaign.items || !dtCurrentCampaign.items.length) && Array.isArray(dtLastCandidateRows) && dtLastCandidateRows.length === 1 && typeof addItemsToCurrentDelivery === "function"){
            addItemsToCurrentDelivery([dtLastCandidateRows[0].item]);
            readDeliveryFormIntoCurrent();
        }
    }catch(_){}
    if(!dtCurrentCampaign.name){ showToast("اكتب اسم التوزيع أولًا", "warning"); return; }
    if(!dtCurrentCampaign.items || !dtCurrentCampaign.items.length){
        showToast("أضف حالة واحدة على الأقل للتوزيع قبل الحفظ", "warning", 6500);
        openDeliveryCreateSection();
        try{
            const list = document.getElementById("dtCandidateList");
            if(list){ list.scrollIntoView({behavior:"smooth", block:"center"}); }
        }catch(_){}
        return;
    }
    const bridge = deliveryBridge();
    if(!bridge || typeof bridge.saveDistribution !== "function"){
        showToast("حفظ التوزيعات يحتاج Supabase bridge. لن يتم تعديل Google Sheet.", "error", 6500);
        return;
    }
    try{
        showLoader("جاري حفظ التوزيع في Supabase...");
        dtServerSyncInProgress = true;
        const result = await bridge.saveDistribution(dtCurrentCampaign);
        if(!result || !result.success){ throw new Error(result && result.message || "تعذر حفظ التوزيع"); }
        dtCurrentCampaign = normalizeDeliveryCampaignFromServer(result.campaign);
        replaceCampaignInCache(dtCurrentCampaign);
        hideLoader();
        renderDeliveryAll();
        showToast(result.message || "تم حفظ التوزيع في Supabase", "success");
        window.Sona3AppCore?.savedWork("dtCreateDistributionBox",savedEpoch);
    }catch(err){
        hideLoader();
        showToast(err.message || "تعذر حفظ التوزيع في Supabase. لن يتم تعديل Google Sheet.", "error", 7500);
    }finally{
        dtServerSyncInProgress = false;
    }
};

openDeliveryCampaign = async function(id){
    if(!id){ return; }
    let campaign = dtCampaigns.find(function(c){ return c.id === id; });
    if(!campaign){
        await loadDeliveryCampaignsFromServer(true);
        campaign = dtCampaigns.find(function(c){ return c.id === id; });
    }
    if(!campaign){ showToast("لم يتم العثور على التوزيع في Supabase", "error"); return; }
    dtCurrentCampaign = JSON.parse(JSON.stringify(campaign));
    renderDeliveryAll();
    openDeliveryCreateSection();
    showToast("تم فتح التوزيع", "success", 1600);
};

openDeliveryFromSelect = function(selectId){
    const id = document.getElementById(selectId)?.value || "";
    if(id){ openDeliveryCampaign(id); }
};

deleteDeliveryCampaign = async function(id){
    if(dtDeleteDistributionInFlight){
        showToast("عملية حذف التوزيع قيد التنفيذ بالفعل", "warning", 3500);
        return;
    }
    if(!userCanManageDistribution()){
        showPermissionDenied();
        return;
    }
    const campaign = dtCampaigns.find(function(c){ return c.id === id; });
    if(!campaign){ return; }
    const bridge = deliveryBridge();
    if(!bridge || typeof bridge.previewDistributionDelete !== "function" || typeof bridge.deleteDistribution !== "function"){
        showToast("وظيفة الحذف الآمن غير متاحة في هذا الإصدار.", "error", 6500);
        return;
    }
    const deleteButtons = Array.from(document.querySelectorAll('[onclick^="deleteDeliveryCampaign"]'));
    dtDeleteDistributionInFlight = true;
    deleteButtons.forEach(function(button){ button.disabled = true; });
    try{
        showLoader("جاري معاينة أثر حذف التوزيع...");
        const preview = await bridge.previewDistributionDelete(id);
        hideLoader();
        if(!preview || preview.success === false){ throw new Error(preview && preview.message || "تعذر معاينة أثر التوزيع"); }
        const summary = [
            "التوزيع: " + (preview.distribution_name || campaign.name || "بدون اسم"),
            "إجمالي العناصر: " + Number(preview.total_items || 0),
            "استلم: " + Number(preview.received_count || 0),
            "مؤجل: " + Number(preview.postponed_count || 0),
            "لم يستلم: " + Number(preview.not_received_count || 0),
            "بلا حالة: " + Number(preview.unset_count || 0),
            "عدد المناطق: " + Number(preview.regions_count || 0)
        ].join("\n");
        if(!confirm("سيتم تعطيل التوزيع مع الاحتفاظ بعناصره للمراجعة.\n\n" + summary + "\n\nهل تريد المتابعة؟")) return;
        const reason = prompt("اكتب سبب حذف التوزيع (بحد أقصى 500 حرف):", "حذف التوزيع من لوحة الإدارة");
        if(reason === null) return;
        if(!String(reason).trim() || String(reason).trim().length > 500){ showToast("السبب مطلوب وبحد أقصى 500 حرف", "warning", 5000); return; }
        showLoader("جاري حذف التوزيع بأمان...");
        const result = await bridge.deleteDistribution(id, String(reason).trim());
        hideLoader();
        if(!result || !result.success){ throw new Error(result && result.message || "تعذر حذف التوزيع"); }
        dtCampaigns = dtCampaigns.filter(function(c){ return c.id !== id; });
        if(dtCurrentCampaign.id === id){ dtCurrentCampaign = createEmptyDeliveryCampaign(); }
        renderDeliveryAll();
        showToast(result.message || "تم حذف التوزيع بأمان", "success");
    }catch(err){
        showToast(err.message || "تعذر حذف التوزيع بأمان", "error", 7000);
    }finally{
        hideLoader();
        dtDeleteDistributionInFlight = false;
        deleteButtons.forEach(function(button){ button.disabled = false; });
    }
};

async function syncDeliveryItemToServer(item){
    await saveCurrentDeliverySilently();
}

setDeliveryStatus = function(key, status){
    const item = (dtCurrentCampaign.items || []).find(function(i){ return i.key === key; });
    if(!item){ return; }
    item.deliveryStatus = status;
    if(status === "استلم" && !item.deliveredAt){ item.deliveredAt = new Date().toISOString(); }
    saveCurrentDeliverySilently();
    renderDeliverySelectedList();
    renderDeliveryReviewList();
    renderDeliveryDirectList();
    renderDeliverySavedList();
};

setDeliveryNote = function(key, note){
    const item = (dtCurrentCampaign.items || []).find(function(i){ return i.key === key; });
    if(!item){ return; }
    item.deliveryNotes = String(note || "").trim();
    saveCurrentDeliverySilently();
};

function updateCurrentCampaignCacheOnly(){
    if(!dtCurrentCampaign.id){ return; }
    dtCurrentCampaign.updatedAt = new Date().toISOString();
    replaceCampaignInCache(dtCurrentCampaign);
    populateDeliverySelects();
}

saveCurrentDeliverySilently = async function(){
    if(!dtCurrentCampaign.id || dtServerSyncInProgress){ return; }
    const bridge = deliveryBridge();
    if(!bridge || typeof bridge.saveDistribution !== "function"){ return; }
    try{
        dtServerSyncInProgress = true;
        updateCurrentCampaignCacheOnly();
        const result = await bridge.saveDistribution(dtCurrentCampaign);
        if(result && result.success && result.campaign){
            const selectedTab = getCurrentDeliveryTab();
            dtCurrentCampaign = normalizeDeliveryCampaignFromServer(result.campaign);
            replaceCampaignInCache(dtCurrentCampaign);
            populateDeliverySelects();
            if(selectedTab === "manage"){ renderDeliverySavedList(); }
        }
    }catch(err){
        showToast(err.message || "تعذر حفظ تحديث التسليم في Supabase", "error", 6500);
    }finally{
        dtServerSyncInProgress = false;
    }
};

const previousSwitchDeliveryTabShared = typeof window.switchDeliveryTab === "function"
    ? window.switchDeliveryTab
    : function(tab){
        try{
            if(window.SONA3_LEGACY_DISTRIBUTION && typeof window.SONA3_LEGACY_DISTRIBUTION.switchDeliveryTab === "function"){
                return window.SONA3_LEGACY_DISTRIBUTION.switchDeliveryTab(tab);
            }
        }catch(_){ }
    };
window.switchDeliveryTab = async function(tab){
    previousSwitchDeliveryTabShared(tab);
    if((tab === "manage" || tab === "review" || tab === "direct") && Date.now() - dtLastServerLoadAt > 30000){
        await loadDeliveryCampaignsFromServer(false);
        renderDeliveryTabContent(tab);
    }
};
window.SONA3_DISTRIBUTION = Object.freeze({
    switchTab: window.switchDeliveryTab,
    refresh: loadDeliveryCampaignsFromServer
});

try{
    window.initDistributionAndDelivery = initDistributionAndDelivery;
    window.loadDeliveryCampaigns = loadDeliveryCampaigns;
    window.saveDeliveryCampaign = saveDeliveryCampaign;
    window.openDeliveryCampaign = openDeliveryCampaign;
    window.openDeliveryFromSelect = openDeliveryFromSelect;
    window.deleteDeliveryCampaign = deleteDeliveryCampaign;
    window.setDeliveryStatus = setDeliveryStatus;
    window.setDeliveryNote = setDeliveryNote;
    window.saveCurrentDeliverySilently = saveCurrentDeliverySilently;
    window.switchDeliveryTab = window.SONA3_DISTRIBUTION.switchTab;
}catch(_){}

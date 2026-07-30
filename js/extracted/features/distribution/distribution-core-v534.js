/* ============================================================
   js/distribution.js — التوزيع والتسليم والمتابعة
   Extracted from app.js (Phase 3D)
   ============================================================ */
/* ============================================================
   V4.3.3 CL — Distribution & Delivery Local UI Logic
   Clean local workflow
   ============================================================ */
const DT_STORAGE_KEY = "case_distribution_delivery_v399";
const DT_STATUSES = ["استلم","مؤجل","لم يستلم","غير محدد"];
const DT_PRINT_FIELDS = [
    {key:"name", label:"اسم الحالة"},
    {key:"nationalId", label:"الرقم القومي"},
    {key:"phone", label:"الموبايل"},
    {key:"region", label:"المنطقة"},
    {key:"socialStatus", label:"الحالة الاجتماعية"},
    {key:"family", label:"عدد الأسرة"},
    {key:"volunteer", label:"المتطوع"},
    {key:"deliveryStatus", label:"حالة التسليم"},
    {key:"deliveryNotes", label:"ملاحظات التسليم"},
    {key:"signature", label:"توقيع المستلم"}
];
let dtCampaigns = [];
let dtCurrentCampaign = createEmptyDeliveryCampaign();
let dtInitialized = false;
let dtLastCandidateRows = [];
let dtLastReviewItems = [];
let dtLastDirectItems = [];

function waitForDistributionReadBridge(){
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

async function ensureDistributionRowsLoaded(){
    if(allRows && allRows.length){ return true; }
    const bridge = await waitForDistributionReadBridge();
    try{
        if(bridge && typeof bridge.forceReloadCases === "function"){
            await bridge.forceReloadCases();
        }
        if((!allRows || !allRows.length) && bridge && typeof bridge.listCasesPage === "function"){
            const page = await bridge.listCasesPage({page:1, pageSize:200});
            allRows = page && Array.isArray(page.rows) ? page.rows.slice() : [];
            window.__SONA3_CASES_TOTAL__ = page && page.total || allRows.length;
        }
        if((!allRows || !allRows.length) && typeof loadCSV === "function"){
            await loadCSV(true);
        }
    }catch(err){
        if(typeof showToast === "function"){
            showToast(err.message || "تعذر تحميل الحالات للتوزيع", "error", 6500);
        }
    }
    return !!(allRows && allRows.length);
}

function createEmptyDeliveryCampaign(){
    return {
        id: "",
        name: "",
        type: "",
        date: "",
        mode: "general",
        notes: "",
        createdAt: "",
        updatedAt: "",
        items: []
    };
}

async function initDistributionAndDelivery(){
    if(!dtInitialized){
        dtInitialized = true;
        loadDeliveryCampaigns();
        renderDeliveryPrintFields();
    }
    if(!allRows || allRows.length === 0){
        await ensureDistributionRowsLoaded();
        populateDeliveryRegions();
        renderDeliveryAll();
    }else{
        populateDeliveryRegions();
        renderDeliveryAll();
    }
}
function legacySwitchDeliveryTab(tab){
    const tabs = ["manage","review","print","direct"];
    tabs.forEach(t=>{
        const panel = document.getElementById("dtPanel" + capDelivery(t));
        const btn = document.getElementById("dtTab" + capDelivery(t) + "Btn");
        if(panel){ panel.classList.toggle("active", t === tab); }
        if(btn){ btn.classList.toggle("active", t === tab); }
    });
    renderDeliveryTabContent(tab);
}

window.SONA3_LEGACY_DISTRIBUTION = Object.assign(window.SONA3_LEGACY_DISTRIBUTION || {}, {
    switchDeliveryTab: legacySwitchDeliveryTab
});


function capDelivery(s){ return s.charAt(0).toUpperCase() + s.slice(1); }

function handleDeliveryManageToggle(current){
    if(!current || !current.open){ return; }
    const container = current.closest(".dt-manage-stack");
    if(!container){ return; }
    container.querySelectorAll("details.dt-main-collapse").forEach(item=>{
        if(item !== current){ item.open = false; }
    });
}

function openDeliveryCreateSection(){
    const previousBox = document.getElementById("dtPreviousDistributionsBox");
    const createBox = document.getElementById("dtCreateDistributionBox");
    if(previousBox){ previousBox.open = false; }
    if(createBox){ createBox.open = true; }
}

function handleDeliveryAccordionToggle(current){
    if(!current || !current.open){ return; }
    const container = current.closest("[data-dt-accordion]");
    if(!container){ return; }
    container.querySelectorAll("details.dt-collapse").forEach(item=>{
        if(item !== current){ item.open = false; }
    });
}

document.addEventListener("toggle", function(event){
    var target = event.target;
    if(target && target.matches && target.matches(".dt-collapse")){
        handleDeliveryAccordionToggle(target);
    }
}, true);
function openDeliveryFieldsModal(){
    const modal = document.getElementById("dtPrintFieldsModal");
    if(modal){ modal.style.display = "flex"; }
}
function closeDeliveryFieldsModal(){
    const modal = document.getElementById("dtPrintFieldsModal");
    if(modal){ modal.style.display = "none"; }
}


function loadDeliveryCampaigns(){
    try{
        const raw = localStorage.getItem(DT_STORAGE_KEY);
        dtCampaigns = raw ? JSON.parse(raw) : [];
        if(!Array.isArray(dtCampaigns)){ dtCampaigns = []; }
    }catch(e){
        dtCampaigns = [];
    }
}
function persistDeliveryCampaigns(){
    localStorage.setItem(DT_STORAGE_KEY, JSON.stringify(dtCampaigns));
}
function getDeliveryCaseKey(row, index){
    const caseId = String(row[10] || "").trim();
    const nid = String(row[2] || "").trim();
    const phone = String(row[3] || "").trim();
    const name = String(row[1] || "").trim();
    const region = String(row[8] || "").trim();
    return caseId || nid || (name + "|" + phone + "|" + region + "|" + index);
}
function makeDeliveryItem(row, index){
    return {
        key: getDeliveryCaseKey(row, index),
        caseId: String(row[10] || ""),
        supabaseCaseId: String(row.__supabaseId || ""),
        regionId: String(row.__regionId || ""),
        name: String(row[1] || "بدون اسم"),
        nationalId: String(row[2] || ""),
        phone: String(row[3] || ""),
        job: String(row[4] || ""),
        socialStatus: String(row[5] || ""),
        family: String(row[6] || ""),
        notes: String(row[7] || ""),
        region: String(row[8] || "بدون منطقة"),
        volunteer: String(row[9] || ""),
        deliveryStatus: "غير محدد",
        deliveryNotes: ""
    };
}
function deliveryStatusClass(status){
    if(status === "استلم"){ return "received"; }
    if(status === "لم يستلم"){ return "not-received"; }
    if(status === "لم يحضر"){ return "absent"; }
    if(status === "مؤجل"){ return "postponed"; }
    return "";
}
let __v420RegionsCacheKey = "";
let __v420RegionsCache = [];
function getDeliveryRegionsFromRows(){
    const rows = allRows || [];
    const cacheKey = rows.length + "|" + (rows[0] ? String(rows[0][10] || rows[0][1] || "") : "") + "|" + (rows[rows.length-1] ? String(rows[rows.length-1][10] || rows[rows.length-1][1] || "") : "");
    if(cacheKey === __v420RegionsCacheKey){ return __v420RegionsCache.slice(); }
    __v420RegionsCacheKey = cacheKey;
    __v420RegionsCache = [...new Set(rows.map(r=>String(r[8] || "").trim()).filter(Boolean))].sort();
    return __v420RegionsCache.slice();
}


function getDeliveryRegionsFromCurrent(){
    return [...new Set((dtCurrentCampaign.items || []).map(i=>String(i.region || "").trim()).filter(Boolean))].sort();
}
function setDeliverySelectOptions(selectId, values, allLabel){
    const sel = document.getElementById(selectId);
    if(!sel){ return; }
    const oldValue = sel.value;
    sel.innerHTML = "";
    if(allLabel !== null){
        const op = document.createElement("option");
        op.value = "";
        op.textContent = allLabel || "كل المناطق";
        sel.appendChild(op);
    }
    (values || []).forEach(v=>{
        const op = document.createElement("option");
        op.value = v;
        op.textContent = v;
        sel.appendChild(op);
    });
    if([...sel.options].some(o=>o.value === oldValue)){
        sel.value = oldValue;
    }
}
function populateDeliveryRegions(){
    const allRegions = getDeliveryRegionsFromRows();
    setDeliverySelectOptions("dtCandidateRegion", allRegions, "كل المناطق");
    populateCurrentCampaignRegionFilters();
}
function populateCurrentCampaignRegionFilters(){
    const currentRegions = getDeliveryRegionsFromCurrent();
    setDeliverySelectOptions("dtReviewRegion", currentRegions, "كل المناطق");
    setDeliverySelectOptions("dtPrintRegion", currentRegions, "كل المناطق");
    setDeliverySelectOptions("dtDirectRegion", currentRegions, "كل المناطق");
}
function populateDeliverySelects(){
    const ids = ["dtSavedSelect","dtReviewCampaign","dtPrintCampaign","dtDirectCampaign"];
    ids.forEach(id=>{
        const sel = document.getElementById(id);
        if(!sel){ return; }
        const oldValue = sel.value || dtCurrentCampaign.id;
        sel.innerHTML = "";
        const empty = document.createElement("option");
        empty.value = "";
        empty.textContent = dtCampaigns.length ? "اختر توزيع" : "لا توجد توزيعات محفوظة";
        sel.appendChild(empty);
        dtCampaigns.forEach(c=>{
            const op = document.createElement("option");
            op.value = c.id;
            op.textContent = `${c.name || "توزيع بدون اسم"} — ${(c.items || []).length} حالة`;
            sel.appendChild(op);
        });
        if([...sel.options].some(o=>o.value === oldValue)){
            sel.value = oldValue;
        }
    });
}
function getCurrentDeliveryTab(){
    const active = document.querySelector('.dt-panel.active');
    if(!active){ return 'manage'; }
    if(active.id === 'dtPanelReview'){ return 'review'; }
    if(active.id === 'dtPanelPrint'){ return 'print'; }
    if(active.id === 'dtPanelDirect'){ return 'direct'; }
    return 'manage';
}
function renderDeliveryTabContent(tab){
    populateDeliveryRegions();
    populateDeliverySelects();
    syncDeliveryFormFromCurrent();
    tab = tab || getCurrentDeliveryTab();
    if(tab === 'manage'){
        renderDeliveryCandidates();
        renderDeliverySelectedList();
        renderDeliverySavedList();
        return;
    }
    if(tab === 'review'){
        renderDeliveryReviewList();
        return;
    }
    if(tab === 'print'){
        renderDeliveryPrintPreview();
        return;
    }
    if(tab === 'direct'){
        renderDeliveryDirectList();
        return;
    }
}
function renderDeliveryAll(){
    renderDeliveryTabContent(getCurrentDeliveryTab());
}


function syncDeliveryFormFromCurrent(){
    setValueIfExists("dtName", dtCurrentCampaign.name || "");
    setValueIfExists("dtType", dtCurrentCampaign.type || "");
    setValueIfExists("dtDate", dtCurrentCampaign.date || "");
    setValueIfExists("dtNotes", dtCurrentCampaign.notes || "");
    setTextIfExists("dtSelectedCountBadge", `${(dtCurrentCampaign.items || []).length} حالة محددة`);
}
function setValueIfExists(id, value){
    const el = document.getElementById(id);
    if(el){ el.value = value; }
}
function readDeliveryFormIntoCurrent(){
    dtCurrentCampaign.name = document.getElementById("dtName")?.value.trim() || "";
    dtCurrentCampaign.type = document.getElementById("dtType")?.value.trim() || "";
    dtCurrentCampaign.date = document.getElementById("dtDate")?.value || "";
    dtCurrentCampaign.mode = "general";
    dtCurrentCampaign.notes = document.getElementById("dtNotes")?.value.trim() || "";
}
let __v420CandidateLimit = 50;
function renderDeliveryCandidates(){
    const list = document.getElementById("dtCandidateList");
    if(!list){ return; }
    if(!allRows || !allRows.length){
        setTextIfExists("dtCandidatesVisibleCount", "0 حالة ظاهرة");
        list.innerHTML = `<div class="dt-empty">لم يتم تحميل الحالات بعد. اضغط تحديث/افتح صفحة البحث ثم ارجع للتوزيع.</div>`;
        return;
    }
    const q = (document.getElementById("dtCandidateSearch")?.value || "").trim().toLowerCase();
    const region = document.getElementById("dtCandidateRegion")?.value || "";
    const status = document.getElementById("dtCandidateStatus")?.value || "";
    const existing = new Set((dtCurrentCampaign.items || []).map(i=>i.key));
    dtLastCandidateRows = (allRows || []).map((row,index)=>({row,index,item:makeDeliveryItem(row,index)})).filter(obj=>{
        const item = obj.item;
        if(existing.has(item.key)){ return false; }
        if(region && item.region !== region){ return false; }
        if(status && item.socialStatus !== status){ return false; }
        if(q){
            const hay = [item.name,item.nationalId,item.phone,item.region,item.volunteer,item.caseId].join(" ").toLowerCase();
            if(!hay.includes(q)){ return false; }
        }
        return true;
    });
    setTextIfExists("dtCandidatesVisibleCount", `${dtLastCandidateRows.length} حالة مطابقة · المعروض ${Math.min(__v420CandidateLimit, dtLastCandidateRows.length)}`);
    if(!dtLastCandidateRows.length){
        list.innerHTML = `<div class="dt-empty">لا توجد حالات مطابقة أو كل الحالات الظاهرة مضافة بالفعل.</div>`;
        return;
    }
    const rowsToShow = dtLastCandidateRows.slice(0,__v420CandidateLimit);
    const moreBtn = dtLastCandidateRows.length > __v420CandidateLimit ? `<button type="button" class="dt-mini-btn" style="width:100%;margin-top:8px" onclick="__v420CandidateLimit += 50; renderDeliveryCandidates();">عرض المزيد (${dtLastCandidateRows.length - __v420CandidateLimit} متبقية)</button>` : "";
    list.innerHTML = rowsToShow.map(obj=>{
        const item = obj.item;
        return `<label class="dt-case-row">
            <input type="checkbox" class="dt-candidate-check" data-key="${escapeText(item.key)}">
            <div class="dt-case-main">
                <div class="dt-case-name">${escapeText(item.name)}</div>
                <div class="dt-case-meta">${escapeText(item.region)} · ${escapeText(item.nationalId || "بدون رقم قومي")} · ${escapeText(item.phone || "بدون موبايل")}</div>
            </div>
            <button type="button" class="dt-mini-btn" onclick="addSingleDeliveryCase('${escapeAttr(item.key)}')">إضافة</button>
        </label>`;
    }).join("") + moreBtn;
}


function setDeliveryCandidateChecks(checked){
    document.querySelectorAll(".dt-candidate-check").forEach(ch=>{ ch.checked = !!checked; });
}
function addSingleDeliveryCase(key){
    const found = dtLastCandidateRows.find(obj=>obj.item.key === key);
    if(!found){ return; }
    addItemsToCurrentDelivery([found.item]);
}
function addCheckedDeliveryCases(){
    const keys = new Set(Array.from(document.querySelectorAll(".dt-candidate-check:checked")).map(ch=>ch.dataset.key));
    if(!keys.size && dtLastCandidateRows.length === 1){
        addItemsToCurrentDelivery([dtLastCandidateRows[0].item]);
        return;
    }
    if(!keys.size){ showToast("اختر حالة واحدة على الأقل أو اضغط إضافة بجوار الحالة", "warning", 4500); return; }
    const items = dtLastCandidateRows.filter(obj=>keys.has(obj.item.key)).map(obj=>obj.item);
    addItemsToCurrentDelivery(items);
}
function addDeliveryQuota(){
    const region = document.getElementById("dtQuotaRegion")?.value || "";
    const count = parseInt(document.getElementById("dtQuotaCount")?.value || "0",10) || 0;
    if(!region || count <= 0){ showToast("اختر المنطقة واكتب عددًا صحيحًا", "warning"); return; }
    const existing = new Set((dtCurrentCampaign.items || []).map(i=>i.key));
    const items = (allRows || []).map((row,index)=>makeDeliveryItem(row,index)).filter(item=>item.region === region && !existing.has(item.key)).slice(0,count);
    if(!items.length){ showToast("لا توجد حالات متاحة من هذه المنطقة", "warning"); return; }
    addItemsToCurrentDelivery(items);
    showToast(`تمت إضافة ${items.length} حالة من ${region}`, "success");
}
function addItemsToCurrentDelivery(items){
    readDeliveryFormIntoCurrent();
    const existing = new Set((dtCurrentCampaign.items || []).map(i=>i.key));
    let added = 0;
    items.forEach(item=>{
        if(!existing.has(item.key)){
            dtCurrentCampaign.items.push(item);
            existing.add(item.key);
            added++;
        }
    });
    if(added){
        populateCurrentCampaignRegionFilters();
        renderDeliverySelectedList();
        renderDeliveryCandidates();
        syncDeliveryFormFromCurrent();
        showToast(`تمت إضافة ${added} حالة للتوزيع`, "success");
    }else{
        showToast("الحالات المحددة موجودة بالفعل داخل التوزيع", "warning");
    }
}


function renderDeliverySelectedList(){
    const list = document.getElementById("dtSelectedList");
    if(!list){ return; }
    const items = dtCurrentCampaign.items || [];
    setTextIfExists("dtSelectedCountBadge", `${items.length} حالة محددة`);
    if(!items.length){
        list.innerHTML = `<div class="dt-empty">لم تتم إضافة حالات لهذا التوزيع بعد.</div>`;
        return;
    }
    list.innerHTML = items.map(item=>`<div class="dt-case-row">
        <div class="dt-case-main">
            <div class="dt-case-name">${escapeText(item.name)}</div>
            <div class="dt-case-meta">${escapeText(item.region)} · ${escapeText(item.nationalId || "بدون رقم قومي")} · ${escapeText(item.phone || "بدون موبايل")}</div>
        </div>
        <span class="dt-status-pill ${deliveryStatusClass(item.deliveryStatus)}">${escapeText(item.deliveryStatus || "غير محدد")}</span>
        <button type="button" class="dt-mini-btn danger" onclick="removeDeliveryItem('${escapeAttr(item.key)}')">حذف</button>
    </div>`).join("");
}
function removeDeliveryItem(key){
    readDeliveryFormIntoCurrent();
    dtCurrentCampaign.items = (dtCurrentCampaign.items || []).filter(i=>i.key !== key);
    populateCurrentCampaignRegionFilters();
    renderDeliverySelectedList();
    renderDeliveryCandidates();
    syncDeliveryFormFromCurrent();
}
function clearDeliverySelection(){
    if(!confirm("هل تريد مسح كل الحالات المختارة داخل التوزيع الحالي؟")){ return; }
    readDeliveryFormIntoCurrent();
    dtCurrentCampaign.items = [];
    populateCurrentCampaignRegionFilters();
    renderDeliverySelectedList();
    renderDeliveryCandidates();
    syncDeliveryFormFromCurrent();
}
function resetDeliveryBuilder(){
    dtCurrentCampaign = createEmptyDeliveryCampaign();
    syncDeliveryFormFromCurrent();
    populateCurrentCampaignRegionFilters();
    renderDeliverySelectedList();
    renderDeliveryCandidates();
    openDeliveryCreateSection();
}


function saveDeliveryCampaign(){
    readDeliveryFormIntoCurrent();
    const checkedKeys = new Set(Array.from(document.querySelectorAll(".dt-candidate-check:checked")).map(ch=>ch.dataset.key));
    if(checkedKeys.size){
        const pendingItems = dtLastCandidateRows.filter(obj=>checkedKeys.has(obj.item.key)).map(obj=>obj.item);
        if(pendingItems.length){ addItemsToCurrentDelivery(pendingItems); }
        readDeliveryFormIntoCurrent();
    }
    if(!dtCurrentCampaign.name){ showToast("اكتب اسم التوزيع أولًا", "warning"); return; }
    if(!dtCurrentCampaign.items || !dtCurrentCampaign.items.length){
        showToast("أضف حالة واحدة على الأقل للتوزيع قبل الحفظ", "warning", 6500);
        openDeliveryCreateSection();
        return;
    }
    const now = new Date().toISOString();
    if(!dtCurrentCampaign.id){
        dtCurrentCampaign.id = "DIST-" + Date.now();
        dtCurrentCampaign.createdAt = now;
    }
    dtCurrentCampaign.updatedAt = now;
    const idx = dtCampaigns.findIndex(c=>c.id === dtCurrentCampaign.id);
    const copy = JSON.parse(JSON.stringify(dtCurrentCampaign));
    if(idx >= 0){ dtCampaigns[idx] = copy; } else { dtCampaigns.unshift(copy); }
    persistDeliveryCampaigns();
    renderDeliveryAll();
    showToast("تم حفظ التوزيع بنجاح", "success");
}
function openDeliveryFromSelect(selectId){
    const id = document.getElementById(selectId)?.value || "";
    if(!id){ return; }
    openDeliveryCampaign(id);
}
function openDeliveryCampaign(id){
    const campaign = dtCampaigns.find(c=>c.id === id);
    if(!campaign){ showToast("لم يتم العثور على التوزيع", "error"); return; }
    dtCurrentCampaign = JSON.parse(JSON.stringify(campaign));
    renderDeliveryAll();
    openDeliveryCreateSection();
    showToast("تم فتح التوزيع", "success", 1600);
}
function deleteDeliveryCampaign(id){
    const campaign = dtCampaigns.find(c=>c.id === id);
    if(!campaign){ return; }
    if(!confirm("حذف التوزيع: " + (campaign.name || "بدون اسم") + "؟")){ return; }
    dtCampaigns = dtCampaigns.filter(c=>c.id !== id);
    if(dtCurrentCampaign.id === id){ dtCurrentCampaign = createEmptyDeliveryCampaign(); }
    persistDeliveryCampaigns();
    renderDeliveryAll();
    showToast("تم حذف التوزيع", "success");
}
function getDeliveryStats(campaign){
    const items = campaign?.items || [];
    return {
        total: items.length,
        received: items.filter(i=>i.deliveryStatus === "استلم").length,
        notReceived: items.filter(i=>i.deliveryStatus === "لم يستلم" || i.deliveryStatus === "لم يحضر").length,
        postponed: items.filter(i=>i.deliveryStatus === "مؤجل").length,
        unset: items.filter(i=>!i.deliveryStatus || i.deliveryStatus === "غير محدد").length
    };
}
function renderDeliverySavedList(){
    const list = document.getElementById("dtSavedList");
    const summary = document.getElementById("dtSavedSummary");
    if(summary){ summary.innerHTML = renderDeliveryStatsCards(dtCurrentCampaign); }
    if(!list){ return; }
    if(!dtCampaigns.length){
        list.innerHTML = `<div class="dt-empty">لا توجد توزيعات محفوظة حتى الآن.</div>`;
        return;
    }
    list.innerHTML = dtCampaigns.map(c=>{
        const st = getDeliveryStats(c);
        return `<div class="dt-saved-card">
            <div class="dt-saved-card-head">
                <div>
                    <h4>${escapeText(c.name || "توزيع بدون اسم")}</h4>
                    <p>${escapeText(c.type || "بدون نوع")} · ${escapeText(c.date || "بدون تاريخ")} · إجمالي ${st.total} حالة · استلم ${st.received}</p>
                </div>
            </div>
            <div class="dt-saved-actions">
                <button class="dt-mini-btn" onclick="openDeliveryCampaign('${escapeAttr(c.id)}')">فتح / تعديل</button>
                <button class="dt-mini-btn" onclick="openDeliveryCampaign('${escapeAttr(c.id)}'); switchDeliveryTab('review')">مراجعة التسليم</button>
                <button class="dt-mini-btn" onclick="openDeliveryCampaign('${escapeAttr(c.id)}'); switchDeliveryTab('print')">تسليم بالكشف</button>
                <button class="dt-mini-btn" onclick="openDeliveryCampaign('${escapeAttr(c.id)}'); switchDeliveryTab('direct')">تسليم مباشر</button>
                <button class="dt-mini-btn danger" onclick="deleteDeliveryCampaign('${escapeAttr(c.id)}')">حذف</button>
            </div>
        </div>`;
    }).join("");
}
renderDeliverySavedList.__sona3v510Final = true;
if(typeof window !== "undefined"){ window.renderDeliverySavedList = renderDeliverySavedList; }
function renderDeliveryStatsCards(campaign){
    const st = getDeliveryStats(campaign);
    return `
        <div class="dt-report-card"><span>إجمالي التوزيع</span><strong>${st.total}</strong></div>
        <div class="dt-report-card"><span>استلم</span><strong>${st.received}</strong></div>
        <div class="dt-report-card"><span>مؤجل</span><strong>${st.postponed}</strong></div>
        <div class="dt-report-card"><span>لم يستلم</span><strong>${st.notReceived}</strong></div>
        <div class="dt-report-card"><span>غير محدد</span><strong>${st.unset}</strong></div>`;
}
function getFilteredDeliveryItems(searchId, regionId){
    const q = (document.getElementById(searchId)?.value || "").trim().toLowerCase();
    const region = document.getElementById(regionId)?.value || "";
    return (dtCurrentCampaign.items || []).filter(item=>{
        if(region && item.region !== region){ return false; }
        if(q){
            const hay = [item.name,item.nationalId,item.phone,item.region,item.caseId,item.volunteer].join(" ").toLowerCase();
            if(!hay.includes(q)){ return false; }
        }
        return true;
    });
}
function renderDeliveryReviewList(){
    const list = document.getElementById("dtReviewList");
    if(!list){ return; }
    populateCurrentCampaignRegionFilters();
    dtLastReviewItems = getFilteredDeliveryItems("dtReviewSearch", "dtReviewRegion");
    setTextIfExists("dtReviewVisibleCount", `${dtLastReviewItems.length} حالة`);
    if(!dtCurrentCampaign.id && !(dtCurrentCampaign.items || []).length){
        list.innerHTML = `<div class="dt-empty">اختر توزيعًا محفوظًا أو أضف حالات أولًا.</div>`;
        return;
    }
    if(!dtLastReviewItems.length){
        list.innerHTML = `<div class="dt-empty">لا توجد حالات مطابقة داخل التوزيع.</div>`;
        return;
    }
    list.innerHTML = dtLastReviewItems.map(item=>renderDeliveryStatusRow(item)).join("");
}
function renderDeliveryStatusRow(item, visualNumber){
    const statusClass = deliveryStatusClass(item.deliveryStatus);
    const numberHtml = visualNumber ? `<span class="dt-list-number">${visualNumber}</span>` : "";
    const topClass = visualNumber ? "dt-list-top with-number" : "dt-list-top";
    return `<div class="dt-list-item status-${escapeAttr(statusClass || 'unset')}">
        <div class="${topClass}">
            ${numberHtml}
            <div class="dt-list-title">
                <strong>${escapeText(item.name)}</strong>
                <span>${escapeText(item.nationalId || "بدون رقم قومي")} · ${escapeText(item.region || "بدون منطقة")} · ${escapeText(item.phone || "بدون موبايل")}</span>
            </div>
            <span class="dt-status-pill ${statusClass}">${escapeText(item.deliveryStatus || "غير محدد")}</span>
        </div>
        <details class="dt-details"><summary>تفاصيل مختصرة</summary>
            <div>CaseID: ${escapeText(item.caseId || "بدون")}</div>
            <div>الحالة الاجتماعية: ${escapeText(item.socialStatus || "بدون")}</div>
            <div>عدد الأسرة: ${escapeText(item.family || "بدون")}</div>
            <div>المتطوع: ${escapeText(item.volunteer || "بدون")}</div>
            <div>ملاحظات الحالة: ${escapeText(item.notes || "لا توجد")}</div>
        </details>
        <div class="dt-quick-note">
            <label>ملحوظة سريعة</label>
            <input type="text" value="${escapeAttr(item.deliveryNotes || '')}" placeholder="اكتب ملحوظة قصيرة" onblur="setDeliveryNote('${escapeAttr(item.key)}', this.value)">
        </div>
        <div class="dt-status-actions">
            <button class="dt-status-received" onclick="setDeliveryStatus('${escapeAttr(item.key)}','استلم')">استلم ✅</button>
            <button class="dt-status-postponed" onclick="setDeliveryStatus('${escapeAttr(item.key)}','مؤجل')">مؤجل ⏳</button>
            <button class="dt-status-not-received" onclick="setDeliveryStatus('${escapeAttr(item.key)}','لم يستلم')">لم يستلم ❌</button>
        </div>
    </div>`;
}
function setDeliveryNote(key, note){
    if(window.sona3LegacyWriteBlocked && window.sona3LegacyWriteBlocked("تحديث ملاحظات التسليم")){ return; }
    const item = (dtCurrentCampaign.items || []).find(i=>i.key === key);
    if(!item){ return; }
    item.deliveryNotes = String(note || "").trim();
    saveCurrentDeliverySilently();
}
function setDeliveryStatus(key, status){
    if(window.sona3LegacyWriteBlocked && window.sona3LegacyWriteBlocked("تحديث حالة التسليم")){ return; }
    const item = (dtCurrentCampaign.items || []).find(i=>i.key === key);
    if(!item){ return; }
    item.deliveryStatus = status;
    saveCurrentDeliverySilently();
    renderDeliverySelectedList();
    renderDeliveryReviewList();
    renderDeliveryDirectList();
    renderDeliverySavedList();
}
function saveCurrentDeliverySilently(){
    if(!dtCurrentCampaign.id){ return; }
    if(window.sona3LegacyWriteBlocked && window.sona3LegacyWriteBlocked("الحفظ الجماعي للتسليم")){ return; }
    dtCurrentCampaign.updatedAt = new Date().toISOString();
    const idx = dtCampaigns.findIndex(c=>c.id === dtCurrentCampaign.id);
    if(idx >= 0){
        dtCampaigns[idx] = JSON.parse(JSON.stringify(dtCurrentCampaign));
        persistDeliveryCampaigns();
        populateDeliverySelects();
    }
}
function getExceptionTokens(){
    return (document.getElementById("dtExceptions")?.value || "").split(/\n|،|,/).map(s=>s.trim()).filter(Boolean);
}
function itemMatchesException(item, tokens){
    const hay = [item.key,item.caseId,item.name,item.nationalId,item.phone].join(" ").toLowerCase();
    return tokens.some(t=>hay.includes(t.toLowerCase()));
}
function applyStatusByPredicate(defaultStatus, exceptionStatus, onlyExceptions){
    if(window.sona3LegacyWriteBlocked && window.sona3LegacyWriteBlocked("تحديث حالات التسليم جماعيًا")){ return; }
    const tokens = getExceptionTokens();
    if((exceptionStatus || onlyExceptions) && !tokens.length){ showToast("اكتب الاستثناءات أولًا", "warning"); return; }
    (dtCurrentCampaign.items || []).forEach(item=>{
        const match = itemMatchesException(item, tokens);
        if(onlyExceptions){
            item.deliveryStatus = match ? exceptionStatus : defaultStatus;
        }else{
            item.deliveryStatus = match ? exceptionStatus : defaultStatus;
        }
    });
    saveCurrentDeliverySilently();
    renderDeliveryAll();
    showToast("تم تحديث حالات التسليم", "success");
}
function markDeliveryAllReceived(){ applyStatusByPredicate("استلم", null, false); }
function markDeliveryAllPostponed(){ applyStatusByPredicate("مؤجل", null, false); }
function markDeliveryAllReceivedExcept(){ applyStatusByPredicate("استلم", "لم يستلم", true); }
function markDeliveryAllNotReceived(){ applyStatusByPredicate("لم يستلم", null, false); }
function markDeliveryAllNotReceivedExcept(){ applyStatusByPredicate("لم يستلم", "استلم", true); }
function applyDeliveryBulkToVisible(){
    if(window.sona3LegacyWriteBlocked && window.sona3LegacyWriteBlocked("تطبيق حالة التسليم على الظاهر")){ return; }
    const status = document.getElementById("dtBulkStatus")?.value || "غير محدد";
    dtLastReviewItems.forEach(item=>{ item.deliveryStatus = status; });
    saveCurrentDeliverySilently();
    renderDeliveryAll();
}
function renderDeliveryPrintFields(){
    const box = document.getElementById("dtPrintFields");
    if(!box){ return; }
    box.innerHTML = DT_PRINT_FIELDS.map(f=>`<label class="dt-field-item"><input type="checkbox" class="dt-print-field" value="${escapeAttr(f.key)}" ${["name","nationalId","phone","region","deliveryStatus","signature"].includes(f.key) ? "checked" : ""}> ${escapeText(f.label)}</label>`).join("");
}
function getDeliveryPrintFieldKeys(){
    const checked = Array.from(document.querySelectorAll(".dt-print-field:checked")).map(ch=>ch.value);
    return checked.length ? checked : ["name","region","deliveryStatus"];
}
function getDeliveryPrintRows(){
    const type = document.getElementById("dtPrintReportType")?.value || "all";
    const region = document.getElementById("dtPrintRegion")?.value || "";
    let rows = [];
    if(type === "notIncluded"){
        const included = new Set((dtCurrentCampaign.items || []).map(i=>i.key));
        rows = (allRows || []).map((row,index)=>makeDeliveryItem(row,index)).filter(item=>!included.has(item.key));
    }else{
        rows = (dtCurrentCampaign.items || []).slice();
        if(type === "received") rows = rows.filter(i=>i.deliveryStatus === "استلم");
        if(type === "notReceived") rows = rows.filter(i=>i.deliveryStatus !== "استلم");
    }
    if(region){ rows = rows.filter(i=>i.region === region); }
    return rows;
}
function fieldValueForDelivery(item, key){
    if(key === "signature") return "";
    return item[key] || "";
}
function getDeliveryReportTypeLabel(){
    const type = document.getElementById("dtPrintReportType")?.value || "all";
    const map = {all:"كشف التوزيع",received:"كشف المستلمين",notReceived:"كشف غير المستلمين",notIncluded:"كشف غير المدرجين"};
    return map[type] || "كشف التوزيع";
}
function getDeliveryReportTitle(){
    return `${getDeliveryReportTypeLabel()} - ${dtCurrentCampaign.name || "بدون اسم"}`;
}
function getDeliveryReportFileParts(){
    return ["التوزيع والتسليم", getDeliveryReportTypeLabel(), dtCurrentCampaign.name || dtCurrentCampaign.id || "بدون اسم"];
}
function getDeliveryReportDocumentTitle(){
    return window.SONA3_FILE_NAMES.build(getDeliveryReportFileParts(), "");
}
function renderDeliveryPrintPreview(){
    const box = document.getElementById("dtPrintPreview");
    if(!box){ return; }
    populateCurrentCampaignRegionFilters();
    const rows = getDeliveryPrintRows();
    const keys = getDeliveryPrintFieldKeys();
    const fields = DT_PRINT_FIELDS.filter(f=>keys.includes(f.key));
    if(!dtCurrentCampaign.id && !(dtCurrentCampaign.items || []).length){
        box.innerHTML = `<div class="dt-empty">اختر توزيعًا أو أضف حالات لعرض المعاينة.</div>`;
        return;
    }
    if(!rows.length){
        box.innerHTML = `<div class="dt-empty">لا توجد حالات مطابقة لإعدادات الكشف الحالية.</div>`;
        return;
    }
    box.innerHTML = buildDeliveryReportHTML(rows, fields, false);
}
function buildDeliveryReportHTML(rows, fields, fullDocument){
    const grouped = groupDeliveryByRegion(rows);
    const summaryRows = Object.keys(grouped).sort().map(region=>`<tr><td>${escapeText(region)}</td><td>${grouped[region].length}</td></tr>`).join("");
    const total = rows.length;
    const title = getDeliveryReportTitle();
    const pages = Object.keys(grouped).sort().map(region=>{
        const body = grouped[region].map((item,index)=>`<tr><td class="num-col">${index+1}</td>${fields.map(f=>`<td>${escapeText(fieldValueForDelivery(item,f.key))}</td>`).join("")}</tr>`).join("");
        return `<section class="report-page region-page"><h2>${escapeText(region)}</h2><table><thead><tr><th class="num-col">م</th>${fields.map(f=>`<th>${escapeText(f.label)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></section>`;
    }).join("");
    const inner = `<section class="report-page summary-page"><h1>${escapeText(title)}</h1><p class="meta">إجمالي حالات الكشف: ${total} — تاريخ الطباعة: ${new Date().toLocaleDateString("ar-EG")}</p><table><thead><tr><th>المنطقة</th><th>عدد الحالات</th></tr></thead><tbody>${summaryRows}</tbody><tfoot><tr><th>الإجمالي</th><th>${total}</th></tr></tfoot></table></section>${pages}`;
    if(!fullDocument){ return inner; }
    const printCss = `
        *{box-sizing:border-box}
        body{margin:0;background:#f8fafc;color:#111827;font-family:Arial,Tahoma,sans-serif;direction:rtl}
        .print-toolbar{position:sticky;top:0;z-index:999;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:12px;background:#ffffff;border-bottom:1px solid #e5e7eb;box-shadow:0 4px 18px rgba(15,23,42,.08)}
        .print-toolbar button{border:0;border-radius:10px;padding:10px 14px;background:#0f766e;color:white;font-weight:700;cursor:pointer}
        .print-toolbar .secondary{background:#334155}
        .print-toolbar small{width:100%;text-align:center;color:#475569}
        .report-page{width:210mm;min-height:297mm;margin:10mm auto;padding:13mm;background:#fff;box-shadow:0 2px 16px rgba(15,23,42,.08);page-break-after:always}
        .report-page:last-child{page-break-after:auto}
        h1,h2{text-align:center;margin:0 0 10px}
        .meta{text-align:center;color:#475569;font-size:12px;margin:0 0 12px}
        table{width:100%;border-collapse:collapse;font-size:11px}
        th,td{border:1px solid #d1d5db;padding:5px;text-align:right;vertical-align:top}
        th{background:#f1f5f9}
        .num-col{width:34px;text-align:center}
        @media print{
            body{background:#fff}
            .print-toolbar{display:none!important}
            .report-page{width:auto;min-height:auto;margin:0;padding:8mm;box-shadow:none}
            @page{size:A4;margin:8mm}
        }
    `;
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(getDeliveryReportDocumentTitle())}</title><style>${printCss}</style></head><body><div class="print-toolbar"><button onclick="window.print()">طباعة / حفظ PDF</button><button class="secondary" onclick="window.close()">إغلاق</button><small>من شاشة الطباعة اختر Save as PDF أو حفظ بصيغة PDF لو عايز تنزيل ملف.</small></div>${inner}<script>window.onload=function(){setTimeout(function(){try{window.focus();window.print();}catch(e){}},700)}<\/script></body></html>`;
}
function groupDeliveryByRegion(rows){
    return rows.reduce((acc,item)=>{
        const region = item.region || "بدون منطقة";
        if(!acc[region]) acc[region] = [];
        acc[region].push(item);
        return acc;
    },{});
}
async function printDeliveryReport(){
    const rows = getDeliveryPrintRows();
    if(!rows.length){ showToast("لا توجد حالات للطباعة", "warning"); return; }
    const keys = getDeliveryPrintFieldKeys();
    const fields = DT_PRINT_FIELDS.filter(f=>keys.includes(f.key));
    if(!window.SONA3_PROFESSIONAL_PDF){ showToast("وحدة PDF الاحترافية غير متاحة", "error"); return; }
    try{
        if(typeof showLoader === "function") showLoader("جاري تجهيز تقرير التسليم PDF...");
        await window.SONA3_PROFESSIONAL_PDF.createAndDeliver({
            title:getDeliveryReportTitle(), fileNameParts:getDeliveryReportFileParts(),
            headers:["م"].concat(fields.map(f=>f.label)),
            rows:rows.map((item,index)=>[index+1].concat(fields.map(f=>fieldValueForDelivery(item,f.key)))),
            fontSize:12, orientation:fields.length>5?"landscape":"portrait"
        });
        if(typeof hideLoader === "function") hideLoader();
        showToast("تم تجهيز تقرير التسليم PDF", "success");
    }catch(error){
        if(typeof hideLoader === "function") hideLoader();
        showToast(error && error.message || "تعذر تجهيز تقرير PDF", "error", 6500);
    }
}

function exportDeliveryCSV(){
    const rows = getDeliveryPrintRows();
    if(!rows.length){ showToast("لا توجد حالات للتصدير", "warning"); return; }
    const fields = DT_PRINT_FIELDS.filter(f=>getDeliveryPrintFieldKeys().includes(f.key));
    window.SONA3_EXPORT_MANAGER.exportCSV({
        headers:["م"].concat(fields.map(f=>f.label)),
        rows:rows.map((item,index)=>[index+1].concat(fields.map(f=>fieldValueForDelivery(item,f.key)))),
        fileName:window.SONA3_FILE_NAMES.build(getDeliveryReportFileParts(), "csv")
    });
}
function exportDeliveryExcel(){
    const rows = getDeliveryPrintRows();
    if(!rows.length){ showToast("لا توجد حالات للتصدير", "warning"); return; }
    const fields = DT_PRINT_FIELDS.filter(f=>getDeliveryPrintFieldKeys().includes(f.key));
    window.SONA3_EXPORT_MANAGER.exportExcel({
        headers:["م"].concat(fields.map(f=>f.label)),
        rows:rows.map((item,index)=>[index+1].concat(fields.map(f=>fieldValueForDelivery(item,f.key)))),
        fileName:window.SONA3_FILE_NAMES.build(getDeliveryReportFileParts(), "xls"),
        sheetName:getDeliveryReportTypeLabel(),
        rtl:true,
        freezeHeader:true,
        autoFilter:true
    });
}
function renderDeliveryDirectList(){
    const list = document.getElementById("dtDirectList");
    if(!list){ return; }
    populateCurrentCampaignRegionFilters();
    dtLastDirectItems = getFilteredDeliveryItems("dtDirectSearch", "dtDirectRegion");
    setTextIfExists("dtDirectVisibleCount", `${dtLastDirectItems.length} حالة`);
    if(!dtCurrentCampaign.id && !(dtCurrentCampaign.items || []).length){
        list.innerHTML = `<div class="dt-empty">اختر توزيعًا محفوظًا أو أضف حالات أولًا.</div>`;
        return;
    }
    if(!dtLastDirectItems.length){
        list.innerHTML = `<div class="dt-empty">لا توجد حالات مطابقة للبحث أو المنطقة.</div>`;
        return;
    }
    list.innerHTML = dtLastDirectItems.map((item,index)=>renderDeliveryStatusRow(item, index + 1)).join("");
}
function escapeAttr(value){
    return String(value || "").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/'/g,"&#39;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

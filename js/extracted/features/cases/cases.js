/* === cases.js — Cases Management (extracted from app.js phase 3B) === */
/* Covers: CRUD · search · filters · rendering · loading/saving · stats · incomplete */

/* ===== State globals (shared with app.js via window scope) ===== */
// Note: allRows, lastSearchResults, lastManageResults, renderedResultsCache,
//       lastIncompleteResults, selectedRowForEdit are declared in app.js

const CASE_DETAILS_LAYER_KEY = "case-details";
let activeCaseDetailsContext = null;
window.__SONA3_MAIN_SEARCH_ACTIVE_TAB__ = window.__SONA3_MAIN_SEARCH_ACTIVE_TAB__ || "normal";

/* ===== B07) Data parsing / sorting / cache loading ===== */
function parseCSVText(text){
    const lines = String(text || "").trim().split("\n");

    if(lines.length <= 1){
        return [];
    }

    return lines.slice(1).map(line => {
        const row = [];
        let current = '';
        let insideQuotes = false;

        for(let i = 0; i < line.length; i++){
            const char = line[i];

            if(char === '"'){
                insideQuotes = !insideQuotes;
            }else if(char === ',' && !insideQuotes){
                row.push(current.trim());
                current = '';
            }else{
                current += char;
            }
        }

        row.push(current.trim());

        return row.map(cell =>
            String(cell || "").replace(/^"|"$/g,'')
        );
    });
}

function getCaseTimestamp(row){
    const raw = String((row && row[10]) || "").trim();
    const match = raw.match(/CASE-(\d+)/);
    if(match && match[1]){
        const n = Number(match[1]);
        return isNaN(n) ? 0 : n;
    }
    return 0;
}

function sortCasesNewestFirst(rows){
    return (rows || []).slice().sort((a,b)=>{
        const diff = getCaseTimestamp(b) - getCaseTimestamp(a);
        return diff;
    });
}

function applyCasesSorting(){
    allRows = sortCasesNewestFirst(allRows);
}

let _casesCacheTime = 0;
const CASES_CACHE_TTL = 3 * 60 * 1000;

async function legacyLoadCSV(forceRefresh){
    throw new Error("تم تعطيل تحميل الحالات من Apps Script نهائيًا. Supabase هو مصدر الحالات الوحيد.");
}

window.SONA3_LEGACY_CASES = Object.assign(window.SONA3_LEGACY_CASES || {}, {
    loadCSV: legacyLoadCSV,
    owner: "supabase-only-v534"
});

/* ===== B09) Home dashboard / stats helpers ===== */
function getReliableCasesTotal(){
    const loaded = Array.isArray(allRows) ? allRows.length : 0;
    const pageMetaRoot = window.__SONA3_SERVER_PAGE_META__ || {};
    const lastPage = window.__SONA3_CASES_LAST_PAGE__ || {};
    const pageTotals = Object.keys(pageMetaRoot).map(function(key){ return Number(pageMetaRoot[key] && pageMetaRoot[key].total) || 0; });
    const stats = window.__SONA3_CASES_STATS__ || {};
    return Math.max(
        Number(window.__SONA3_CASES_TOTAL__) || 0,
        Number(window.__SONA3_ACCESSIBLE_CASES_COUNT__) || 0,
        Number(lastPage.total) || 0,
        Number(stats.total) || 0,
        loaded,
        ...pageTotals
    );
}

async function refreshAccessibleCaseCount(){
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.getCaseCounts !== "function") return getReliableCasesTotal();
    try{
        const stats = await bridge.getCaseCounts();
        window.__SONA3_CASES_STATS__ = Object.assign({}, window.__SONA3_CASES_STATS__ || {}, stats || {});
        const total = Math.max(Number(stats && stats.total) || 0, Array.isArray(allRows) ? allRows.length : 0);
        window.__SONA3_ACCESSIBLE_CASES_COUNT__ = Math.max(Number(window.__SONA3_ACCESSIBLE_CASES_COUNT__) || 0, total);
        window.__SONA3_CASES_TOTAL__ = Math.max(Number(window.__SONA3_CASES_TOTAL__) || 0, total);
        updateTotalCasesBadge();
        return total;
    }catch(error){
        window.__SONA3_CASES_LOAD_ERROR__ = true;
        updateTotalCasesBadge();
        console.warn("تعذر تحديث إجمالي الحالات المتاحة", error);
        return getReliableCasesTotal();
    }
}
window.refreshAccessibleCaseCount = refreshAccessibleCaseCount;
let sona3CaseCountRefreshPending = false;
function updateTotalCasesBadge(){
    const count = getReliableCasesTotal();
    if(count === 0 && window.__SONA3_CASES_LOADING__ !== true && window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ !== true && !sona3CaseCountRefreshPending && (window.currentUser || (typeof currentUser !== "undefined" && currentUser))){
        sona3CaseCountRefreshPending = true;
        setTimeout(function(){
            Promise.resolve(refreshAccessibleCaseCount()).finally(function(){ sona3CaseCountRefreshPending = false; });
        }, 250);
    }
    const spanEl = document.getElementById("totalCasesBadgeText");
    const badgeEl = document.getElementById("totalCasesBadge");
    const target = spanEl || badgeEl;
    if(target){
        const nextText = window.__SONA3_CASES_LOAD_ERROR__ && count === 0
            ? "تعذر تحميل الحالات — تحقق من الاتصال ثم حدّث"
            : `إجمالي الحالات = ${count} حالة`;
        if(target.textContent !== nextText) target.textContent = nextText;
    }
    updateHomeDashboard();
}

let sona3HomeDashboardRendering = false;
let sona3HomeDashboardRerun = false;

function setTextIfExists(id,value){
    const el = document.getElementById(id);
    if(!el){ return false; }
    const next = String(value == null ? "" : value);
    if(el.textContent === next){ return false; }
    el.textContent = next;
    return true;
}

function setHtmlIfChanged(el,html){
    if(!el){ return false; }
    const next = String(html == null ? "" : html);
    if(el.innerHTML === next){ return false; }
    el.innerHTML = next;
    return true;
}

function updateHomeDashboard(){
    if(sona3HomeDashboardRendering){
        sona3HomeDashboardRerun = true;
        return;
    }
    sona3HomeDashboardRendering = true;
    try{
        const stats = window.__SONA3_CASES_STATS__ || {};
        const total = Math.max(Number(stats.total) || 0, getReliableCasesTotal());
        const missingNational = Number(stats.missingNational) || allRows.filter(r=>!r[2]).length;
        const missingPhone = Number(stats.missingPhone) || allRows.filter(r=>!r[3]).length;
        const regions = [...new Set(allRows.map(r=>r[8]).filter(Boolean))];
        const reliableRegions = Math.max(Number(stats.regions) || 0, regions.length);
        const primaryCasesLoadInFlight = window.__SONA3_CASES_LOADING__ === true || window.__SONA3_STARTUP_CASE_LOAD_SCHEDULED__ === true;

        if(!primaryCasesLoadInFlight && reliableRegions === 0 && !window.__SONA3_HOME_REGIONS_LOADING__ && !window.__SONA3_HOME_REGIONS_CHECKED__){
            const statsBridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
            if(statsBridge && typeof statsBridge.getCaseCounts === "function"){
                window.__SONA3_HOME_REGIONS_LOADING__ = true;
                Promise.resolve(statsBridge.getCaseCounts()).then(function(fresh){
                    window.__SONA3_HOME_REGIONS_CHECKED__ = true;
                    window.__SONA3_CASES_STATS__ = Object.assign({}, window.__SONA3_CASES_STATS__ || {}, fresh || {});
                    updateHomeDashboard();
                }).catch(function(error){ console.warn("تعذر تحديث عدد المناطق للوحة الرئيسية", error); })
                  .finally(function(){ window.__SONA3_HOME_REGIONS_LOADING__ = false; });
            }
        }

        setTextIfExists("homeTotalCases", total);
        setTextIfExists("homeMissingNational", missingNational);
        setTextIfExists("homeMissingPhone", missingPhone);
        setTextIfExists("homeRegionsCount", reliableRegions);

        const list = document.getElementById("homeRecentCases");
        if(!list){ return; }

        const cachedRecent = Array.isArray(window.__SONA3_HOME_RECENT_ROWS__) ? window.__SONA3_HOME_RECENT_ROWS__ : [];
        const recent = sortCasesNewestFirst((Array.isArray(allRows) && allRows.length ? allRows : cachedRecent)).slice(0,3);
        if(recent.length === 0){
            const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
            const loading = window.__SONA3_HOME_RECENT_LOADING__ === true;
            if(loading){
                setHtmlIfChanged(list, `<div class="home-empty-note v616-recent-loading-text">جاري تحميل آخر الحالات المسجلة…</div>`);
                return;
            }
            // The authenticated startup pipeline is the only owner of the first
            // case page. Starting a second pageSize=3 request here caused races,
            // duplicate enrichment work and mobile main-thread stalls.
            if(!window.__SONA3_HOME_RECENT_CHECKED__ && (primaryCasesLoadInFlight || window.currentUser)){
                setHtmlIfChanged(list, `<div class="home-empty-note v616-recent-loading-text">جاري تحميل آخر الحالات المسجلة…</div>`);
                return;
            }
            if(window.__SONA3_HOME_RECENT_ERROR__){
                setHtmlIfChanged(list, `<div class="home-empty-note">تعذر تحميل أحدث الحالات حاليًا</div>`);
            }else{
                setHtmlIfChanged(list, `<div class="home-empty-note">لا توجد حالات للعرض الآن</div>`);
            }
            return;
        }

        setHtmlIfChanged(list, recent.map(row=>`
            <div class="home-activity-row">
                <div class="home-activity-badge">＋</div>
                <div class="home-activity-main">
                    <strong>${escapeText(row[1] || "حالة بدون اسم")}</strong>
                    <span>${escapeText(row[8] || "بدون منطقة")} — ${escapeText(row[9] || "بدون متطوع")}</span>
                </div>
            </div>
        `).join(""));
    }finally{
        sona3HomeDashboardRendering = false;
        if(sona3HomeDashboardRerun){
            sona3HomeDashboardRerun = false;
            const schedule = window.requestAnimationFrame || function(callback){ return window.setTimeout(callback, 16); };
            schedule(function(){ updateHomeDashboard(); });
        }
    }
}

function isCaseComplete(row){
    return !!(row[2] && row[3]);
}

function isCaseIncomplete(row){
    return !isCaseComplete(row);
}

function renderRecentCasesList(containerId){
    const list = document.getElementById(containerId);
    if(!list){ return; }

    const cachedRecent = Array.isArray(window.__SONA3_HOME_RECENT_ROWS__) ? window.__SONA3_HOME_RECENT_ROWS__ : [];
    const recent = sortCasesNewestFirst((Array.isArray(allRows) && allRows.length ? allRows : cachedRecent)).slice(0,3);

    if(recent.length === 0){
        if(window.__SONA3_HOME_RECENT_LOADING__ === true){
            setHtmlIfChanged(list, `<div class="home-empty-note v616-recent-loading-text">جاري تحميل آخر الحالات المسجلة…</div>`);
        }else if(window.__SONA3_HOME_RECENT_ERROR__){
            setHtmlIfChanged(list, `<div class="home-empty-note">تعذر تحميل أحدث الحالات حاليًا</div>`);
        }else if(window.__SONA3_HOME_RECENT_CHECKED__){
            setHtmlIfChanged(list, `<div class="home-empty-note">لا توجد حالات للعرض الآن</div>`);
        }else{
            setHtmlIfChanged(list, `<div class="home-empty-note v616-recent-loading-text">جاري تحميل آخر الحالات المسجلة…</div>`);
            if(typeof updateHomeDashboard === "function") updateHomeDashboard();
        }
        return;
    }

    setHtmlIfChanged(list, recent.map(row=>`
        <div class="home-activity-row">
            <div class="home-activity-badge">＋</div>
            <div class="home-activity-main">
                <strong>${escapeText(row[1] || "بدون اسم")}</strong>
                <span>${escapeText(row[8] || "بدون منطقة")} · ${escapeText(row[9] || "بدون متطوع")}</span>
            </div>
        </div>
    `).join(""));
}

function updateVolunteerFilterOptions(){
    const select = document.getElementById("manageVolunteerFilter");
    if(!select){ return; }

    const current = select.value;
    const volunteers = [...new Set(allRows.map(r=>r[9]).filter(Boolean))].sort();
    const signature = volunteers.join("\u001f");
    if(select.dataset.sona3VolunteerSignature === signature){ return; }
    select.dataset.sona3VolunteerSignature = signature;

    select.innerHTML = `<option value="">كل المتطوعين</option>`;

    volunteers.forEach(v=>{
        const op = document.createElement("option");
        op.value = v;
        op.textContent = v;
        select.appendChild(op);
    });

    if(volunteers.includes(current)){
        select.value = current;
    }
}

/* ===== B10) Search ===== */
function resetResultsPagination(containerId){
    window.__SONA3_RESULTS_PAGINATION__ = window.__SONA3_RESULTS_PAGINATION__ || {};
    window.__SONA3_RESULTS_PAGINATION__[containerId] = Object.assign(
        {},
        window.__SONA3_RESULTS_PAGINATION__[containerId] || {},
        { page: 1 }
    );
}

function clearServerPagedResults(containerId){
    if(window.__SONA3_SERVER_PAGE_META__){ delete window.__SONA3_SERVER_PAGE_META__[containerId]; }
    if(window.__SONA3_SERVER_PAGE_HANDLERS__){ delete window.__SONA3_SERVER_PAGE_HANDLERS__[containerId]; }
}

function setServerPagedResults(containerId,meta,handler){
    window.__SONA3_SERVER_PAGE_META__ = window.__SONA3_SERVER_PAGE_META__ || {};
    window.__SONA3_SERVER_PAGE_HANDLERS__ = window.__SONA3_SERVER_PAGE_HANDLERS__ || {};
    window.__SONA3_SERVER_PAGE_META__[containerId] = Object.assign({}, meta || {});
    window.__SONA3_SERVER_PAGE_HANDLERS__[containerId] = handler;
    const state = getResultsPaginationState(containerId);
    state.page = Number(meta && meta.page) || 1;
    state.pageSize = Number(meta && meta.pageSize) || getDefaultResultsPageSize();
}

function getCurrentSearchQuery(){
    const el = document.getElementById("globalSearch");
    return el ? el.value.trim().toLowerCase() : "";
}

function normalizeCaseSearchText(value){
    return String(value == null ? "" : value).trim().toLowerCase()
        .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
        .replace(/[\u064B-\u065F\u0670]/g,"")
        .replace(/\s+/g," ");
}

function caseDynamicSearchValue(row, key){
    const map = row && row.__dynamicMap || {};
    if(map[key] !== undefined && map[key] !== null) return map[key];
    const item = Array.isArray(row && row.__dynamicValues) ? row.__dynamicValues.find(entry => entry && entry.key === key) : null;
    return item && item.value || "";
}

function caseSearchMatchReason(row, query){
    if(row && row.__matchReason) return row.__matchReason;
    const q = normalizeCaseSearchText(query);
    if(!q) return "";
    const fields = [
        ["الاسم", row && row[1]],
        ["اسم الزوج/الزوجة", caseDynamicSearchValue(row,"spouse_name")],
        ["الرقم القومي", row && row[2]],
        ["رقم الموبايل", row && row[3]],
        ["كود الحالة", row && row[10]],
        ["المنطقة", row && row[8]],
        ["العنوان", caseDynamicSearchValue(row,"address")],
        ["الحالة الاجتماعية", caseDynamicSearchValue(row,"social_status") || row && row[5]]
    ];
    for(const pair of fields){
        if(normalizeCaseSearchText(pair[1]).includes(q)) return "مطابقة بـ " + pair[0];
    }
    return "";
}

function caseMatchesSearch(row, query){
    return !!caseSearchMatchReason(row, query);
}

function caseMatchBadgeHtml(row, containerId){
    if(containerId !== "searchResults" && containerId !== "searchCasesResults") return "";
    const reason = caseSearchMatchReason(row, getCurrentSearchQuery());
    return reason ? `<span class="sona3-search-match-reason">${escapeText(reason)}</span>` : "";
}

function normalizedNationalIdForSearch(value){
    return String(value || "").replace(/\D+/g, "");
}

function formatDetailedMainSearchDate(value){
    if(!value) return "-";
    try{ return new Date(value).toLocaleDateString("ar-EG"); }
    catch(_){ return String(value); }
}

async function searchDetailedResearchFromMain(query){
    if(typeof userHasPermission === "function" && !userHasPermission("canDetailedSearch")){
        return {rows:[], total:0, hidden:true, reason:"permission"};
    }
    if(query.length < 3){
        return {rows:[], total:0, minQuery:true};
    }
    const api = window.SONA3_DETAILED_RESEARCH;
    if(!api || typeof api.searchFromMain !== "function"){
        return {rows:[], total:0, error:"وحدة البحث التفصيلي غير متاحة"};
    }
    try{
        return await api.searchFromMain(query, {limit:50});
    }catch(error){
        console.warn("تعذر البحث في حالات البحث التفصيلي", error);
        return {rows:[], total:0, error:error && error.message || "تعذر البحث في حالات البحث التفصيلي"};
    }
}

function detailedMainSearchResultsHtml(rows, normalRows, state){
    rows = Array.isArray(rows) ? rows : [];
    normalRows = Array.isArray(normalRows) ? normalRows : [];
    state = state || {};

    if(state.error){
        return `<div class="sona3-unified-search-note error">${escapeText(state.error)}</div>`;
    }
    if(state.minQuery){
        return `<div class="sona3-unified-search-note">اكتب 3 أحرف أو أرقام على الأقل للبحث داخل حالات البحث التفصيلي.</div>`;
    }
    if(!rows.length){
        return `<div class="sona3-unified-search-note">لا توجد حالات بحث تفصيلي مطابقة.</div>`;
    }

    const normalNationalIds = new Set(normalRows.map(row => normalizedNationalIdForSearch(row && row[2])).filter(Boolean));
    const cards = rows.map(row => {
        const nationalId = normalizedNationalIdForSearch(row && row.national_id);
        const hasNormalCase = !!(nationalId && normalNationalIds.has(nationalId));
        return `
            <article class="sona3-detailed-search-card">
                <div class="sona3-detailed-search-card-head">
                    <div>
                        <span class="sona3-record-type-badge detailed">بحث حالة تفصيلي</span>
                        <h3>${escapeText(row && row.beneficiary_name || "بدون اسم")}</h3>
                    </div>
                    <div class="sona3-detailed-search-badges">
                        ${row && row.__matchReason ? `<span class="sona3-search-match-reason">${escapeText(row.__matchReason)}</span>` : ``}
                        ${hasNormalCase ? `<span class="sona3-record-link-badge">مطابق لحالة عادية معروضة</span>` : ``}
                    </div>
                </div>
                <div class="sona3-detailed-search-meta">
                    <span><strong>الكود:</strong> ${escapeText(row && row.research_code || "-")}</span>
                    <span><strong>الرقم القومي:</strong> ${escapeText(row && row.national_id || "-")}</span>
                    <span><strong>الهاتف:</strong> ${escapeText(row && row.phone || "-")}</span>
                    <span><strong>المنطقة:</strong> ${escapeText(row && row.region_name || "-")}</span>
                    <span class="wide"><strong>القرية / العنوان:</strong> ${escapeText(row && row.village_address || "-")}</span>
                    <span><strong>تاريخ الإنشاء:</strong> ${escapeText(formatDetailedMainSearchDate(row && row.created_at))}</span>
                </div>
                <div class="sona3-detailed-search-actions">
                    <button type="button" class="btn btn-primary" onclick="openDetailedResearchMainResult('${escapeText(row && row.id || "")}')">فتح البحث التفصيلي</button>
                </div>
            </article>`;
    }).join("");

    return cards + (state.limited ? `<div class="sona3-unified-search-note">تم عرض أول ${Number(state.limit) || rows.length} نتيجة من البحث التفصيلي. استخدم عبارة بحث أدق لعرض السجل المطلوب.</div>` : ``);
}

function openDetailedResearchMainResult(id){
    const api = window.SONA3_DETAILED_RESEARCH;
    if(!api || typeof api.openFromMainSearch !== "function"){
        if(typeof showToast === "function") showToast("تعذر فتح البحث التفصيلي", "error", 4500);
        return;
    }
    return api.openFromMainSearch(id);
}
window.openDetailedResearchMainResult = openDetailedResearchMainResult;

function setUnifiedMainSearchTab(tab, options){
    options = options || {};
    const host = document.querySelector(".sona3-unified-search");
    if(!host) return false;
    const detailedButton = host.querySelector('[data-search-tab="detailed"]');
    const requested = tab === "detailed" && detailedButton ? "detailed" : "normal";
    window.__SONA3_MAIN_SEARCH_ACTIVE_TAB__ = requested;
    host.querySelectorAll("[data-search-tab]").forEach(button => {
        const active = button.getAttribute("data-search-tab") === requested;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", active ? "true" : "false");
        button.tabIndex = active ? 0 : -1;
    });
    host.querySelectorAll("[data-search-panel]").forEach(panel => {
        const active = panel.getAttribute("data-search-panel") === requested;
        panel.hidden = !active;
        panel.classList.toggle("is-active", active);
    });
    if(options.focus){
        const button = host.querySelector('[data-search-tab="'+requested+'"]');
        if(button) button.focus();
    }
    return true;
}
window.setUnifiedMainSearchTab = setUnifiedMainSearchTab;

function renderUnifiedMainSearch(caseRows, detailedState){
    const host = document.getElementById("searchResults");
    if(!host) return;

    caseRows = Array.isArray(caseRows) ? caseRows : [];
    detailedState = detailedState || {rows:[]};
    const detailedRows = Array.isArray(detailedState.rows) ? detailedState.rows : [];
    window.__SONA3_DETAILED_MAIN_SEARCH_RESULTS__ = detailedRows;

    const caseMeta = window.__SONA3_SERVER_PAGE_META__ && window.__SONA3_SERVER_PAGE_META__.searchCasesResults;
    const caseTotal = caseMeta ? Number(caseMeta.total) || caseRows.length : caseRows.length;
    const canSeeDetailed = typeof userHasPermission !== "function" || userHasPermission("canDetailedSearch");
    const detailedTotal = canSeeDetailed ? (Number(detailedState.total) || detailedRows.length) : 0;
    const overallTotal = caseTotal + detailedTotal;
    const activeTab = window.__SONA3_MAIN_SEARCH_ACTIVE_TAB__ === "detailed" && canSeeDetailed ? "detailed" : "normal";

    host.innerHTML = `
        <div class="sona3-unified-search" data-active-search-tab="${activeTab}">
            <div class="sona3-unified-search-overview">
                <strong>نتائج البحث</strong>
                <span class="sona3-unified-total">${overallTotal.toLocaleString("ar-EG")}</span>
            </div>
            <div class="sona3-search-tabs" role="tablist" aria-label="أنواع نتائج البحث">
                <button type="button" role="tab" data-search-tab="normal" onclick="setUnifiedMainSearchTab('normal',{focus:true})">
                    <span>حالات البحث السريع</span><b>${caseTotal.toLocaleString("ar-EG")}</b>
                </button>
                ${canSeeDetailed ? `<button type="button" role="tab" data-search-tab="detailed" onclick="setUnifiedMainSearchTab('detailed',{focus:true})"><span>حالات البحث التفصيلي</span><b>${detailedTotal.toLocaleString("ar-EG")}</b></button>` : ``}
            </div>
            <section class="sona3-search-panel" data-search-panel="normal" role="tabpanel">
                <div id="searchCasesResults"></div>
            </section>
            ${canSeeDetailed ? `<section class="sona3-search-panel" data-search-panel="detailed" role="tabpanel"><div id="searchDetailedResults">${detailedMainSearchResultsHtml(detailedRows, caseRows, detailedState)}</div></section>` : ``}
        </div>`;

    renderResults(caseRows, "searchCasesResults");
    setUnifiedMainSearchTab(activeTab);
}


let mainSearchInFlight = false;
function setMainSearchButtonLoading(loading){
    const button = document.getElementById("mainSearchBtn");
    if(!button) return;
    if(loading){
        button.dataset.idleLabel = button.dataset.idleLabel || button.textContent.trim() || "بحث";
        button.disabled = true;
        button.classList.add("az-v480-btn-loading");
        button.setAttribute("aria-busy", "true");
        button.textContent = "بحث...";
    }else{
        button.disabled = false;
        button.classList.remove("az-v480-btn-loading");
        button.removeAttribute("aria-busy");
        button.textContent = button.dataset.idleLabel || "بحث";
    }
}

async function performSearch(){
    if(!userHasPermission("canView")){ showPermissionDenied(); return; }
    if(mainSearchInFlight) return;
    mainSearchInFlight = true;
    setMainSearchButtonLoading(true);

    try{
        showLoader("جاري البحث في الحالات والبحث التفصيلي...");
        const query = getCurrentSearchQuery();
        resetResultsPagination("searchCasesResults");

        const detailedPromise = searchDetailedResearchFromMain(query);
        let casesWarning = "";
        const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
        const canSearchRemote = query.length >= 3 &&
            bridge &&
            typeof bridge.searchCasesFromSupabase === "function";

        if(canSearchRemote){
            const state = getResultsPaginationState("searchCasesResults");
            try{
                const page = await bridge.searchCasesFromSupabase(query, {
                    page: state.page,
                    pageSize: state.pageSize,
                    returnPage: true
                });
                lastSearchResults = page.rows || [];
                setServerPagedResults("searchCasesResults", page, function(next){
                    return performSearchPage(next.page, next.pageSize);
                });
            }catch(err){
                console.warn("Supabase server-side search failed; falling back to local search", err);
                clearServerPagedResults("searchCasesResults");
                lastSearchResults = allRows.filter(row => caseMatchesSearch(row, query));
                casesWarning = "تعذر البحث في الحالات على الخادم، فتم استخدام البيانات المحملة.";
            }
        }else{
            clearServerPagedResults("searchCasesResults");
            lastSearchResults = allRows.filter(row => caseMatchesSearch(row, query));
        }

        const detailedState = await detailedPromise;
        renderUnifiedMainSearch(lastSearchResults, detailedState);

        if(casesWarning){
            showToast(casesWarning, "warning", 4200);
        }else if(detailedState && detailedState.error){
            showToast("تم عرض نتائج الحالات العادية، وتعذر بحث الحالات التفصيلية.", "warning", 4200);
        }
    }finally{
        mainSearchInFlight = false;
        setMainSearchButtonLoading(false);
        hideLoader();
    }
}

async function performSearchPage(page,pageSize){
    if(!userHasPermission("canView")){ showPermissionDenied(); return; }
    const query = getCurrentSearchQuery();
    if(query.length < 3){ return performSearch(); }
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.searchCasesFromSupabase !== "function"){ return performSearch(); }
    try{
        showLoader("جاري تحميل صفحة نتائج الحالات...");
        const [result, detailedState] = await Promise.all([
            bridge.searchCasesFromSupabase(query, {page, pageSize, returnPage:true}),
            searchDetailedResearchFromMain(query)
        ]);
        lastSearchResults = result.rows || [];
        setServerPagedResults("searchCasesResults", result, function(next){
            return performSearchPage(next.page, next.pageSize);
        });
        renderUnifiedMainSearch(lastSearchResults, detailedState);
    }catch(err){
        showToast(err.message || "تعذر تحميل صفحة البحث", "error", 4500);
    }finally{
        hideLoader();
    }
}

function escapeText(value){
    return String(value || "")
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;")
        .replace(/'/g,"&#039;");
}

/* ===== B11) Case result rendering modes ===== */
const CASE_RESULTS_PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

function getResultsPaginationState(containerId){
    window.__SONA3_RESULTS_PAGINATION__ = window.__SONA3_RESULTS_PAGINATION__ || {};
    if(!window.__SONA3_RESULTS_PAGINATION__[containerId]){
        window.__SONA3_RESULTS_PAGINATION__[containerId] = { page: 1, pageSize: getDefaultResultsPageSize() };
    }
    return window.__SONA3_RESULTS_PAGINATION__[containerId];
}

function getDefaultResultsPageSize(){
    const configured = Number(
        (window.SONA3_CONFIG && window.SONA3_CONFIG.caseResultsPageSize) ||
        (typeof getSetting === "function" ? getSetting("caseResultsPageSize", 50) : 50)
    );
    return CASE_RESULTS_PAGE_SIZE_OPTIONS.includes(configured) ? configured : 50;
}

function getResultFullCache(containerId){
    window.__SONA3_RESULT_FULL_CACHE__ = window.__SONA3_RESULT_FULL_CACHE__ || {};
    return window.__SONA3_RESULT_FULL_CACHE__[containerId] || [];
}

function setResultsPage(containerId,page){
    const state = getResultsPaginationState(containerId);
    state.page = Math.max(1, Number(page) || 1);
    const handler = window.__SONA3_SERVER_PAGE_HANDLERS__ && window.__SONA3_SERVER_PAGE_HANDLERS__[containerId];
    if(handler){ return handler({page:state.page, pageSize:state.pageSize}); }
    renderResults(getResultFullCache(containerId), containerId);
}

function changeResultsPageSize(containerId,value){
    const requested = Number(value);
    const state = getResultsPaginationState(containerId);
    state.pageSize = CASE_RESULTS_PAGE_SIZE_OPTIONS.includes(requested) ? requested : getDefaultResultsPageSize();
    state.page = 1;
    const handler = window.__SONA3_SERVER_PAGE_HANDLERS__ && window.__SONA3_SERVER_PAGE_HANDLERS__[containerId];
    if(handler){ return handler({page:state.page, pageSize:state.pageSize}); }
    renderResults(getResultFullCache(containerId), containerId);
}

function resultSummaryHtml(containerId){
    const meta = window.__SONA3_RESULT_RENDER_META__ && window.__SONA3_RESULT_RENDER_META__[containerId];
    if(!meta) return "";
    const options = CASE_RESULTS_PAGE_SIZE_OPTIONS.map(size =>
        `<option value="${size}" ${size === meta.pageSize ? "selected" : ""}>${size}</option>`
    ).join("");
    const searchCompact = containerId === "searchCasesResults";
    return `
        <div class="${searchCompact ? "sona3-results-controls" : "result-card sona3-results-summary"}">
            ${searchCompact ? `` : `<div><strong>عدد النتائج:</strong> ${meta.total}</div>`}
            <div class="sona3-results-page-info">المعروض ${meta.startLabel}-${meta.endLabel} من ${meta.total}</div>
            <label class="sona3-page-size-label">لكل صفحة
                <select onchange="changeResultsPageSize('${containerId}', this.value)">${options}</select>
            </label>
        </div>
    `;
}

function resultPagerHtml(containerId){
    const meta = window.__SONA3_RESULT_RENDER_META__ && window.__SONA3_RESULT_RENDER_META__[containerId];
    if(!meta || meta.totalPages <= 1) return "";
    const prevDisabled = meta.page <= 1 ? "disabled" : "";
    const nextDisabled = meta.page >= meta.totalPages ? "disabled" : "";
    return `
        <div class="sona3-results-pager">
            <button type="button" ${prevDisabled} onclick="setResultsPage('${containerId}', ${meta.page - 1})">السابق</button>
            <span>صفحة ${meta.page} من ${meta.totalPages}</span>
            <button type="button" ${nextDisabled} onclick="setResultsPage('${containerId}', ${meta.page + 1})">التالي</button>
        </div>
    `;
}

function currentUserRoleCode(){
    const user = currentUser || window.currentUser || {};
    return String(user.roleCode || user.role || "").trim().toLowerCase();
}

function isCurrentUserSuperAdmin(){
    const role = currentUserRoleCode();
    return role === "super_admin" || role === "superadmin" || role === "super admin" || role === "owner" || role === "system_owner";
}

function canAttemptCaseDelete(){
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"){
        return window.SONA3_SESSION_MANAGER.hasPermission("canDelete");
    }
    return typeof userHasPermission === "function" ? userHasPermission("canDelete") : false;
}

function deleteLockedClass(){
    return canAttemptCaseDelete() ? "" : " locked-option";
}

function renderResults(results,containerId){
    const safeResults = Array.isArray(results) ? results : [];
    window.__SONA3_RESULT_FULL_CACHE__ = window.__SONA3_RESULT_FULL_CACHE__ || {};
    window.__SONA3_RESULT_RENDER_META__ = window.__SONA3_RESULT_RENDER_META__ || {};
    window.__SONA3_RESULT_FULL_CACHE__[containerId] = safeResults;

    const state = getResultsPaginationState(containerId);
    const serverMeta = window.__SONA3_SERVER_PAGE_META__ && window.__SONA3_SERVER_PAGE_META__[containerId];
    const pageSize = serverMeta ? Number(serverMeta.pageSize) || getDefaultResultsPageSize() : (CASE_RESULTS_PAGE_SIZE_OPTIONS.includes(Number(state.pageSize)) ? Number(state.pageSize) : getDefaultResultsPageSize());
    const total = serverMeta ? Number(serverMeta.total) || safeResults.length : safeResults.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = serverMeta ? Math.min(Math.max(1, Number(serverMeta.page) || 1), totalPages) : Math.min(Math.max(1, Number(state.page) || 1), totalPages);
    const start = (page - 1) * pageSize;
    const pageRows = serverMeta ? safeResults : safeResults.slice(start, start + pageSize);
    state.page = page;
    state.pageSize = pageSize;
    renderedResultsCache[containerId] = pageRows;
    window.__SONA3_RESULT_RENDER_META__[containerId] = {
        total,
        page,
        pageSize,
        totalPages,
        startLabel: total ? start + 1 : 0,
        endLabel: Math.min(start + pageSize, total)
    };

    const viewMode = String(getSetting("caseCardView","compact")).toLowerCase();

    if(viewMode === "list"){
        renderResultsList(pageRows,containerId);
    }else if(viewMode === "compact"){
        renderResultsCompact(pageRows,containerId);
    }else{
        renderResultsFull(pageRows,containerId);
    }
}

function isTechnicalCaseDetail(value){
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "").trim());
}

function humanCaseDetailLabel(key, label){
    const labels = {
        case_id:"رقم الحالة",name:"الاسم",national_id:"الرقم القومي",birth_date:"تاريخ الميلاد",age:"السن",phone:"رقم الهاتف",
        region:"المنطقة",address:"العنوان التفصيلي",social_status:"الحالة الاجتماعية",spouse_name:"اسم الزوج أو الزوجة",family_count:"عدد أفراد الأسرة",
        house_type:"نوع المنزل",roof_type:"نوع السقف",income_source:"مصدر الدخل",income_value:"قيمة الدخل",
        assets:"أملاك؟",has_debt:"هل يوجد ديون؟",debt_value:"قيمة الديون",
        has_sick_member:"أحد أفراد الأسرة مريض؟",disease_details:"تفاصيل المرض",volunteer:"المتطوع المسؤول",notes:"الملاحظات"
    };
    const raw = String(label || "").trim();
    if(raw && !isTechnicalCaseDetail(raw)) return raw;
    return labels[key] || "";
}

function localizedCaseDisplayValue(value){
    const raw = String(value == null ? "" : value).trim();
    const key = raw.toLowerCase();
    const map = {yes:"نعم", true:"نعم", no:"لا", false:"لا", normal:"عادي", high:"مرتفع", low:"منخفض", urgent:"عاجل"};
    return Object.prototype.hasOwnProperty.call(map,key) ? map[key] : raw;
}

function normalizedCaseDetailValues(row, modeOrOptions){
    const detailOptions = typeof modeOrOptions === "object" && modeOrOptions ? modeOrOptions : {mode:modeOrOptions};
    const mode = detailOptions.mode === "print" ? "print" : "view";
    const includeEmpty = detailOptions.includeEmpty === true;
    const canonicalizer = window.SONA3_CASE_FIELD_CANONICALIZER;
    const rawValues = Array.isArray(row && row.__dynamicValues) ? row.__dynamicValues : [];
    const seen = new Set();
    const values = rawValues
        .filter(item => {
            if(!item) return false;
            const options = item.options || {};
            const visible = mode === "print"
                ? item.showPrint !== false && options.showInPrint !== false
                : item.showView !== false && options.showInView !== false;
            return visible && (includeEmpty || String(item.value == null ? "" : item.value).trim() !== "" || item.schemaPlaceholder === true);
        })
        .map(item => {
            const rawKey = item.key || item.fieldId || item.label || "";
            const key = canonicalizer && typeof canonicalizer.canonicalKey === "function"
                ? canonicalizer.canonicalKey(rawKey,item.label,item.sectionKey,item.sectionTitle)
                : String(rawKey).trim().toLowerCase();
            const label = humanCaseDetailLabel(key,item.label);
            return Object.assign({},item,{__canonicalKey:key,__displayLabel:label,value:localizedCaseDisplayValue(item.value)});
        })
        .filter(item => item.__canonicalKey && item.__displayLabel && !seen.has(item.__canonicalKey) && (seen.add(item.__canonicalKey) || true))
        .sort((a,b) => (Number(a.sectionSortOrder)||999)-(Number(b.sectionSortOrder)||999) || (Number(a.sortOrder)||0)-(Number(b.sortOrder)||0));

    const nationalItem = values.find(item => item.__canonicalKey === "national_id");
    const birthDateItem = values.find(item => item.__canonicalKey === "birth_date");
    const ageItem = values.find(item => item.__canonicalKey === "age");
    if((nationalItem || birthDateItem) && canonicalizer){
        const age = (birthDateItem && typeof canonicalizer.calculateAgeFromBirthDate === "function" && canonicalizer.calculateAgeFromBirthDate(birthDateItem.value)) || (nationalItem && typeof canonicalizer.calculateAgeFromNationalId === "function" && canonicalizer.calculateAgeFromNationalId(nationalItem.value));
        if(age && ageItem){ ageItem.value = age; ageItem.schemaPlaceholder = false; }
        else if(age){
            const origin = birthDateItem || nationalItem;
            values.push({
                key:"age",__canonicalKey:"age",label:"السن",__displayLabel:"السن",value:age,
                sectionKey:origin.sectionKey,sectionTitle:origin.sectionTitle,
                sectionSortOrder:origin.sectionSortOrder,sortOrder:(Number(origin.sortOrder)||0)+0.1
            });
        }
        values.sort((a,b) => (Number(a.sectionSortOrder)||999)-(Number(b.sectionSortOrder)||999) || (Number(a.sortOrder)||0)-(Number(b.sortOrder)||0));
    }
    return values;
}

function caseDynamicDetailsHtml(row, options){
    options = options || {};
    const values = normalizedCaseDetailValues(row, options);

    const grouped = new Map();
    values.forEach(item => {
        const key = String(item.sectionKey || item.sectionTitle || "other");
        if(!grouped.has(key)) grouped.set(key, {
            title:String(item.sectionTitle || "بيانات الحالة"),
            order:Number(item.sectionSortOrder) || 999,
            items:[]
        });
        grouped.get(key).items.push(item);
    });

    const sectionsHtml = Array.from(grouped.values())
        .sort((a,b)=>a.order-b.order)
        .map(section => `
            <section class="case-v610-detail-section">
                <h4>${escapeText(section.title)}</h4>
                <div class="case-v610-detail-grid">
                    ${section.items.map(item => `
                        <div class="case-v610-detail-item" data-case-detail-key="${escapeText(item.key || "")}">
                            <span>${escapeText(item.__displayLabel || humanCaseDetailLabel(item.__canonicalKey,item.label) || "حقل")}</span>
                            <strong>${escapeText(localizedCaseDisplayValue(item.value) || "-")}</strong>
                        </div>
                    `).join("")}
                </div>
            </section>
        `).join("");

    const imageEntries = [
        {url:row && row[11], description:"بطاقة وجه"},
        {url:row && row[12], description:"بطاقة ظهر"}
    ].filter(item => item.url);
    const caseName = row && row[1] || "الحالة";
    const imagesHtml = imageEntries.length ? `
        <section class="case-v610-detail-section case-dynamic-images-section">
            <h4>صور البطاقة</h4>
            <div class="case-images-wrap">
                ${imageEntries.map(item => caseImageThumbHtml(item.url,{fileName:caseName+" - "+item.description,description:item.description})).join("")}
            </div>
        </section>
    ` : "";

    return sectionsHtml || imagesHtml ? `<div class="case-dynamic-details v604-dynamic-only-details">${sectionsHtml}${imagesHtml}</div>` : "";
}
window.sona3CaseDynamicDetailsHtml = caseDynamicDetailsHtml;
window.sona3CasePrintDetailsHtml = function(row){ return caseDynamicDetailsHtml(row,{mode:"print"}); };

function recentCaseDetailsHtml(row){
    const values = normalizedCaseDetailValues(row, "view");
    const grouped = new Map();
    values.forEach(item => {
        const key = String(item.sectionKey || item.sectionTitle || "other");
        if(!grouped.has(key)) grouped.set(key, {
            title:String(item.sectionTitle || "بيانات الحالة"),
            order:Number(item.sectionSortOrder) || 999,
            items:[]
        });
        grouped.get(key).items.push(item);
    });
    const sections = Array.from(grouped.values()).sort((a,b)=>a.order-b.order).map(section => `
        <section class="v608-recent-section">
            <h3>${escapeText(section.title)}</h3>
            <dl class="v608-recent-fields">
                ${section.items.map(item => `
                    <div class="v608-recent-field">
                        <dt>${escapeText(item.__displayLabel || humanCaseDetailLabel(item.__canonicalKey,item.label) || "حقل")}</dt>
                        <dd>${escapeText(localizedCaseDisplayValue(item.value) || "-")}</dd>
                    </div>
                `).join("")}
            </dl>
        </section>
    `).join("");
    const imageEntries = [{url:row && row[11],description:"بطاقة وجه"},{url:row && row[12],description:"بطاقة ظهر"}].filter(item=>item.url);
    const caseName = row && row[1] || "الحالة";
    const imagesHtml = imageEntries.length ? `<section class="v608-recent-section"><h3>صور البطاقة</h3><div class="case-images-wrap">${imageEntries.map(item=>caseImageThumbHtml(item.url,{fileName:caseName+" - "+item.description,description:item.description})).join("")}</div></section>` : "";
    return sections || imagesHtml ? `<div class="v608-recent-details">${sections}${imagesHtml}</div>` : "";
}
window.sona3RecentCaseDetailsHtml = recentCaseDetailsHtml;

function renderResultsList(results,containerId){
    const container = document.getElementById(containerId);
    if(results.length === 0){ container.innerHTML = `<div class="result-card">لا توجد نتائج</div>`; return; }
    let html = resultSummaryHtml(containerId) + `<div class="case-list-view">`;
    html += results.map((row,index)=>`
        <article class="case-list-item">
            <div class="case-list-row">
                <div class="case-list-main">
                    <strong>${escapeText(row[1] || "-")}</strong>
                    <span>📍 ${escapeText(row[8] || "بدون منطقة")} · 👤 ${escapeText(row[9] || "بدون متطوع")}</span>
                    ${caseMatchBadgeHtml(row,containerId)}
                </div>
                <div class="case-list-actions single-action">
                    <button class="case-list-open" onclick="openCaseDetailsModal('${containerId}', ${index})">تفاصيل</button>
                </div>
            </div>
        </article>`).join("");
    container.innerHTML = html + `</div>` + resultPagerHtml(containerId);
}

function renderResultsCompact(results,containerId){
    const container = document.getElementById(containerId);
    if(results.length === 0){ container.innerHTML = `<div class="result-card">لا توجد نتائج</div>`; return; }
    const cardsHtml = results.map((row,index)=>{
        const missingData = !row[2] || !row[3];
        return `
            <article class="result-card case-card-compact-pro">
                <div class="case-pro-head">
                    <div class="case-pro-title">
                        <h3>${escapeText(row[1] || "-")}</h3>
                        <div class="case-pro-meta">
                            <span class="case-pro-pill primary">📍 ${escapeText(row[8] || "بدون منطقة")}</span>
                            <span class="case-pro-pill">👤 ${escapeText(row[9] || "بدون متطوع")}</span>
                            ${missingData ? `<span class="case-pro-pill warning">⚠️ بيانات ناقصة</span>` : ``}
                            ${caseMatchBadgeHtml(row,containerId)}
                        </div>
                    </div>
                    <div class="case-pro-actions single-action">
                        <button class="case-details-toggle" onclick="openCaseDetailsModal('${containerId}', ${index})">تفاصيل</button>
                    </div>
                </div>
            </article>`;
    }).join("");
    container.innerHTML = resultSummaryHtml(containerId) + cardsHtml + resultPagerHtml(containerId);
}

function ensureCaseDetailsModal(){
    let modal = document.getElementById("caseDetailsModal");
    if(modal) return modal;
    modal = document.createElement("div");
    modal.id = "caseDetailsModal";
    modal.className = "case-details-modal";
    modal.setAttribute("aria-hidden","true");
    modal.innerHTML = `<div class="case-details-backdrop" data-case-details-close></div><div class="case-details-dialog" role="dialog" aria-modal="true" aria-labelledby="caseDetailsTitle"><header><div><small>تفاصيل الحالة</small><h2 id="caseDetailsTitle">جاري التحميل...</h2><p id="caseDetailsMeta"></p></div><button type="button" data-case-details-close aria-label="إغلاق">×</button></header><main id="caseDetailsBody"><div class="result-card">جاري تحميل كل تفاصيل الحالة...</div></main><footer><button type="button" class="edit" data-case-details-edit>تعديل</button><button type="button" class="delete" data-case-details-delete>حذف</button><button type="button" data-case-details-close>إغلاق</button></footer></div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", event => {
        if(event.target.closest("[data-case-details-close]")){ window.SONA3_LAYER_HISTORY.close(CASE_DETAILS_LAYER_KEY,{reason:"close-button"}); return; }
        const context = activeCaseDetailsContext;
        if(!context) return;
        if(event.target.closest("[data-case-details-edit]")){
            window.SONA3_LAYER_HISTORY.close(CASE_DETAILS_LAYER_KEY,{reason:"edit",afterClose:()=>requestEdit(context.containerId,context.index)});
            return;
        }
        if(event.target.closest("[data-case-details-delete]")){
            window.SONA3_LAYER_HISTORY.close(CASE_DETAILS_LAYER_KEY,{reason:"delete",afterClose:()=>requestDelete(context.containerId,context.index)});
        }
    });
    return modal;
}

function hideCaseDetailsModal(){
    const context = activeCaseDetailsContext;
    const modal = document.getElementById("caseDetailsModal");
    if(modal){ modal.classList.remove("is-open"); modal.setAttribute("aria-hidden","true"); }
    document.body.classList.remove("case-details-open");
    activeCaseDetailsContext = null;
    if(context){
        if(context.searchTab) setUnifiedMainSearchTab(context.searchTab);
        setTimeout(()=>window.scrollTo({top:Number(context.scrollY)||0,left:0,behavior:"auto"}),0);
    }
}

async function fetchFullCaseDetails(row, containerId, index){
    let fullRow = row;
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(row && row.__supabaseId && bridge && typeof bridge.getCaseById === "function"){
        const fresh = await bridge.getCaseById(row.__supabaseId);
        if(fresh){
            fullRow = fresh;
            if(renderedResultsCache && renderedResultsCache[containerId]) renderedResultsCache[containerId][index] = fresh;
            const fullCache = window.__SONA3_RESULT_FULL_CACHE__ && window.__SONA3_RESULT_FULL_CACHE__[containerId];
            if(Array.isArray(fullCache)){
                const original = fullCache.findIndex(item=>String(item && (item.__supabaseId || item[10]))===String(row.__supabaseId || row[10]));
                if(original >= 0) fullCache[original] = fresh;
            }
        }
    }
    return fullRow;
}

async function openCaseDetailsModal(containerId,index,options){
    options = options || {};
    let row = getRowByRenderedIndex(containerId,Number(index));
    if(!row){ if(typeof showToast === "function") showToast("لم يتم العثور على الحالة","error"); return; }
    const snapshot = {
        containerId:String(containerId), index:Number(index),
        scrollY:options.scrollY == null ? window.scrollY : Number(options.scrollY),
        searchTab:options.searchTab || window.__SONA3_MAIN_SEARCH_ACTIVE_TAB__ || "normal"
    };
    activeCaseDetailsContext = Object.assign(snapshot,{row});
    const modal = ensureCaseDetailsModal();
    document.getElementById("caseDetailsTitle").textContent = row[1] || "تفاصيل الحالة";
    document.getElementById("caseDetailsMeta").textContent = [row[10],row[8]].filter(Boolean).join(" • ");
    document.getElementById("caseDetailsBody").innerHTML = '<div class="result-card">جاري تحميل كل تفاصيل الحالة...</div>';
    modal.classList.add("is-open"); modal.setAttribute("aria-hidden","false"); document.body.classList.add("case-details-open");
    if(!options.fromHistory){
        window.SONA3_LAYER_HISTORY.open({
            key:CASE_DETAILS_LAYER_KEY,
            id:String(row.__supabaseId || row[10] || index),
            onClose:hideCaseDetailsModal,
            onRestore:()=>openCaseDetailsModal(containerId,index,{fromHistory:true,scrollY:snapshot.scrollY,searchTab:snapshot.searchTab}),
            closeOnEscape:true,
            state:{sona3:true,tab:(history.state && history.state.tab)||"search",caseContainer:containerId,caseIndex:Number(index),scrollY:snapshot.scrollY,searchTab:snapshot.searchTab},
            snapshot:snapshot
        });
    }
    try{
        row = await fetchFullCaseDetails(row,containerId,Number(index));
        if(!activeCaseDetailsContext || activeCaseDetailsContext.containerId!==String(containerId) || activeCaseDetailsContext.index!==Number(index)) return;
        activeCaseDetailsContext.row = row;
        document.getElementById("caseDetailsTitle").textContent = row[1] || "تفاصيل الحالة";
        document.getElementById("caseDetailsMeta").textContent = [row[10],row[8]].filter(Boolean).join(" • ");
        document.getElementById("caseDetailsBody").innerHTML = caseDynamicDetailsHtml(row,{mode:"view",includeEmpty:true}) || '<div class="result-card">لا توجد تفاصيل مسجلة لهذه الحالة</div>';
        const edit = modal.querySelector("[data-case-details-edit]");
        const del = modal.querySelector("[data-case-details-delete]");
        if(edit) edit.disabled = typeof userHasPermission === "function" && !userHasPermission("canEdit");
        if(del) del.disabled = !canAttemptCaseDelete();
    }catch(error){
        console.warn("تعذر تحميل تفاصيل الحالة كاملة",error);
        document.getElementById("caseDetailsBody").innerHTML = '<div class="result-card">تعذر تحميل تفاصيل الحالة</div>';
        if(typeof showToast === "function") showToast(error && error.message || "تعذر تحميل تفاصيل الحالة","error",4500);
    }
}
window.openCaseDetailsModal = openCaseDetailsModal;
window.toggleCaseDetails = function(detailsId,btn){
    const box=document.getElementById(detailsId); if(!box) return;
    return openCaseDetailsModal(box.dataset.caseContainer,Number(box.dataset.caseIndex));
};

function renderResultsFull(results,containerId){
    const container = document.getElementById(containerId);
    if(results.length === 0){ container.innerHTML = `<div class="result-card">لا توجد نتائج</div>`; return; }
    const cardsHtml = results.map((row,index)=>`
        <article class="result-card case-full-summary-card">
            <div class="case-full-summary-main"><h3>${escapeText(row[1] || "-")}</h3>${caseMatchBadgeHtml(row,containerId)}<p>📍 ${escapeText(row[8] || "بدون منطقة")} · 👤 ${escapeText(row[9] || "بدون متطوع")}</p></div>
            <button type="button" class="case-details-toggle" onclick="openCaseDetailsModal('${containerId}', ${index})">عرض كل التفاصيل</button>
        </article>`).join("");
    container.innerHTML = resultSummaryHtml(containerId) + cardsHtml + resultPagerHtml(containerId);
}

function getRowByRenderedIndex(containerId,index){
    if(renderedResultsCache && renderedResultsCache[containerId]){
        return renderedResultsCache[containerId][index] || null;
    }

    if(containerId === "searchResults" || containerId === "searchCasesResults"){
        return lastSearchResults[index] || null;
    }

    if(containerId === "manageResults"){
        return lastManageResults[index] || null;
    }

    if(containerId === "missingDataResults"){
        return lastIncompleteResults[index] || null;
    }

    return null;
}

/* ===== B12) Case edit / add / delete operations ===== */
function requestEdit(containerId,index){
    const row = getRowByRenderedIndex(containerId,index);

    if(!row){
        showToast("لم يتم العثور على الحالة", "error");
        return;
    }

    if(!userHasPermission("canEdit")){
        showPermissionDenied();
        return;
    }

    if(!row[10]){
        showToast("لا يمكن تعديل هذه الحالة قبل إضافة الرقم التعريفي للحالة", "warning", 4500);
        return;
    }

    requireActionPassword(
        "edit",
        "🔐 باسورد التعديل",
        "اكتب باسورد التعديل لفتح بيانات الحالة",
        ()=>openEditModal(row)
    );
}

function requestDelete(containerId,index){
    const row = getRowByRenderedIndex(containerId,index);

    if(!row){
        showToast("لم يتم العثور على الحالة", "error");
        return;
    }

    if(!canAttemptCaseDelete()){
        showPermissionDenied(window.__SONA3_CASE_DELETE_POLICY_LABEL__ || "ليست لديك صلاحية حذف الحالات حسب السياسة الحالية");
        return;
    }

    if(!row[10]){
        showToast("لا يمكن حذف هذه الحالة قبل إضافة الرقم التعريفي للحالة", "warning", 4500);
        return;
    }

    requireActionPassword(
        "delete",
        "🔐 باسورد الحذف",
        "اكتب باسورد الحذف للمتابعة",
        ()=>window.deleteCase(row)
    );
}

function ensureLegacyCaseWriteAllowed(actionName){
    console.warn("Blocked legacy Apps Script case write", actionName);
    showToast("تم منع مسار الحالات القديم عبر Apps Script نهائيًا. الحفظ والتعديل والحذف للحالات يتم عبر Supabase فقط.", "warning", 5500);
    return false;
}

const legacyOpenEditModal = function(){ return ensureLegacyCaseWriteAllowed("openEditModal"); };
const legacySaveEdit = async function(){ return ensureLegacyCaseWriteAllowed("saveEdit"); };
const legacyDeleteCase = async function(){ return ensureLegacyCaseWriteAllowed("deleteCase"); };
const legacySubmitForm = async function(){ return ensureLegacyCaseWriteAllowed("submitForm"); };

window.SONA3_LEGACY_CASE_WRITE = Object.freeze({
    owner: "apps-script-legacy-permanently-disabled-by-v534",
    openEditModal: legacyOpenEditModal,
    saveEdit: legacySaveEdit,
    deleteCase: legacyDeleteCase,
    submitForm: legacySubmitForm
});

/* ===== Manage tab: filters / browse / stats / incomplete ===== */
function getFilteredManageRows(){
    const region = document.getElementById("manageRegion") ? document.getElementById("manageRegion").value : "";
    const status = document.getElementById("manageStatusFilter") ? document.getElementById("manageStatusFilter").value : "";
    const volunteer = document.getElementById("manageVolunteerFilter") ? document.getElementById("manageVolunteerFilter").value : "";
    const dataStatus = document.getElementById("manageDataStatusFilter") ? document.getElementById("manageDataStatusFilter").value : "";

    return allRows.filter(row=>{
        if(region && (row[8] || "") !== region){ return false; }
        if(status && (row[5] || "") !== status){ return false; }
        if(volunteer && (row[9] || "") !== volunteer){ return false; }

        if(dataStatus === "complete" && !isCaseComplete(row)){ return false; }
        if(dataStatus === "incomplete" && !isCaseIncomplete(row)){ return false; }
        if(dataStatus === "missingNationalId" && row[2]){ return false; }
        if(dataStatus === "missingPhone" && row[3]){ return false; }
        if(dataStatus === "missingBoth" && (row[2] || row[3])){ return false; }

        return true;
    });
}

function getManageServerFilters(){
    return {
        region: document.getElementById("manageRegion") ? document.getElementById("manageRegion").value : "",
        status: document.getElementById("manageStatusFilter") ? document.getElementById("manageStatusFilter").value : "",
        volunteer: document.getElementById("manageVolunteerFilter") ? document.getElementById("manageVolunteerFilter").value : "",
        dataStatus: document.getElementById("manageDataStatusFilter") ? document.getElementById("manageDataStatusFilter").value : ""
    };
}

function clearManageFilters(){
    const status = document.getElementById("manageStatusFilter");
    const volunteer = document.getElementById("manageVolunteerFilter");
    const dataStatus = document.getElementById("manageDataStatusFilter");

    if(status){ status.value = ""; }
    if(volunteer){ volunteer.value = ""; }
    if(dataStatus){ dataStatus.value = ""; }

    loadRegionCases();
}

function switchManageMode(mode){
    const browse = document.getElementById("manageBrowsePanel");
    const stats = document.getElementById("manageStatsPanel");
    const incomplete = document.getElementById("manageIncompletePanel");
    const browseBtn = document.getElementById("manageModeBrowseBtn");
    const statsBtn = document.getElementById("manageModeStatsBtn");
    const incompleteBtn = document.getElementById("manageModeIncompleteBtn");

    [browse, stats, incomplete].forEach(panel => { if(panel){ panel.style.display = "none"; } });
    [browseBtn, statsBtn, incompleteBtn].forEach(btn => { if(btn){ btn.classList.remove("active"); } });

    if(mode === "stats"){
        if(stats){ stats.style.display = "block"; }
        if(statsBtn){ statsBtn.classList.add("active"); }
        renderStatsPanel();
        return;
    }

    if(mode === "incomplete"){
        if(incomplete){ incomplete.style.display = "block"; }
        if(incompleteBtn){ incompleteBtn.classList.add("active"); }
        renderIncompleteCases();
        return;
    }

    if(browse){ browse.style.display = "block"; }
    if(browseBtn){ browseBtn.classList.add("active"); }
}

function renderStatsPanel(){
    const statsCards = document.getElementById("statsCards");
    const regionStatsList = document.getElementById("regionStatsList");
    if(!statsCards || !regionStatsList){ return; }

    const rows = Array.isArray(allRows) ? allRows : [];
    const counts = {};
    const regionSet = new Set();
    let missingNationalCount = 0;
    let missingPhoneCount = 0;
    let missingBothCount = 0;
    let incompleteCount = 0;

    for(const row of rows){
        const region = row && row[8] ? String(row[8]).trim() : "بدون منطقة";
        if(region) regionSet.add(region);
        counts[region] = (counts[region] || 0) + 1;

        const missingNational = !row || !String(row[2] || "").trim();
        const missingPhone = !row || !String(row[3] || "").trim();
        if(missingNational) missingNationalCount++;
        if(missingPhone) missingPhoneCount++;
        if(missingNational && missingPhone) missingBothCount++;
        if(typeof isCaseIncomplete === "function" ? isCaseIncomplete(row) : (missingNational || missingPhone)) incompleteCount++;
    }

    setHtmlIfChanged(statsCards, `
        <div class="stat-card"><h4>إجمالي الحالات المتاحة</h4><strong>${getReliableCasesTotal()}</strong></div>
        <div class="stat-card"><h4>عدد المناطق</h4><strong>${regionSet.size}</strong></div>
        <div class="stat-card"><h4>ناقص رقم قومي</h4><strong>${missingNationalCount}</strong></div>
        <div class="stat-card"><h4>ناقص موبايل</h4><strong>${missingPhoneCount}</strong></div>
        <div class="stat-card"><h4>ناقص الاثنين</h4><strong>${missingBothCount}</strong></div>
        <div class="stat-card"><h4>إجمالي ناقص البيانات</h4><strong>${incompleteCount}</strong></div>
    `);

    setHtmlIfChanged(regionStatsList, Object.keys(counts)
        .sort()
        .map(region=>`
            <div class="region-stat-row">
                <span>${escapeText(region)}</span>
                <span>${counts[region]} حالة</span>
            </div>
        `).join(""));
}

function isMissingValue(value){
    return String(value || "").trim() === "";
}

function isIncompleteByType(row, type){
    const missingNational = isMissingValue(row[2]);
    const missingPhone = isMissingValue(row[3]);
    const missingStatus = isMissingValue(row[5]);
    const missingFamily = isMissingValue(row[6]);
    const missingRegion = isMissingValue(row[8]);
    const missingVolunteer = isMissingValue(row[9]);
    const missingCaseId = isMissingValue(row[10]);
    const missingFront = isMissingValue(row[11]);
    const missingBack = isMissingValue(row[12]);

    switch(type){
        case "nationalId": return missingNational;
        case "phone": return missingPhone;
        case "nationalOrPhone": return missingNational || missingPhone;
        case "frontImage": return missingFront;
        case "backImage": return missingBack;
        case "anyImage": return missingFront || missingBack;
        case "allImages": return missingFront && missingBack;
        case "region": return missingRegion;
        case "volunteer": return missingVolunteer;
        case "status": return missingStatus;
        case "family": return missingFamily;
        case "caseId": return missingCaseId;
        case "core":
        default:
            return missingNational || missingPhone || missingRegion || missingFront || missingBack || missingCaseId;
    }
}

function getIncompleteFilterLabel(type){
    const labels = {
        core:"البيانات المهمة الأساسية",
        nationalId:"ناقص رقم قومي",
        phone:"ناقص موبايل",
        nationalOrPhone:"ناقص رقم قومي أو موبايل",
        frontImage:"ناقص صورة الوش",
        backImage:"ناقص صورة الضهر",
        anyImage:"ناقص أي صورة بطاقة",
        allImages:"ناقص الصورتين",
        region:"ناقص منطقة",
        volunteer:"ناقص متطوع",
        status:"ناقص حالة اجتماعية",
        family:"ناقص عدد الأسرة",
        caseId:"ناقص رقم تعريفي"
    };
    return labels[type] || labels.core;
}

function getFilteredIncompleteRows(){
    const typeEl = document.getElementById("incompleteTypeFilter");
    const regionEl = document.getElementById("incompleteRegionFilter");
    const searchEl = document.getElementById("incompleteSearch");

    const type = typeEl ? typeEl.value : "core";
    const region = regionEl ? regionEl.value : "";
    const query = searchEl ? searchEl.value.trim().toLowerCase() : "";

    return allRows.filter(row=>{
        if(region && (row[8] || "") !== region){ return false; }
        if(!isIncompleteByType(row, type)){ return false; }
        if(query){
            const haystack = [row[1], row[2], row[3], row[8], row[9], row[10]]
                .map(v => String(v || "").toLowerCase())
                .join(" ");
            if(!haystack.includes(query)){ return false; }
        }
        return true;
    });
}

function getIncompleteServerFilters(){
    const typeEl = document.getElementById("incompleteTypeFilter");
    const regionEl = document.getElementById("incompleteRegionFilter");
    const searchEl = document.getElementById("incompleteSearch");
    return {
        incompleteType: typeEl ? typeEl.value : "core",
        region: regionEl ? regionEl.value : "",
        search: searchEl ? searchEl.value.trim().toLowerCase() : ""
    };
}

async function renderIncompleteCases(){
    if(!userHasPermission("canView")){
        showPermissionDenied();
        return;
    }

    resetResultsPagination("missingDataResults");
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    const filters = getIncompleteServerFilters();
    const imageMissingTypes = ["frontImage", "backImage", "anyImage", "allImages"];
    const canUseServer = bridge && typeof bridge.listCasesPage === "function" && !imageMissingTypes.includes(filters.incompleteType);
    if(imageMissingTypes.includes(filters.incompleteType)){
        showToast("فلتر نقص الصور يعتمد مؤقتًا على الحالات المحملة حاليًا فقط. الحساب الكامل يحتاج View/RPC في Supabase.", "warning", 6500);
    }

    if(canUseServer){
        try{
            showLoader("جاري تحميل البيانات الناقصة...");
            const state = getResultsPaginationState("missingDataResults");
            const page = await bridge.listCasesPage({
                page: state.page,
                pageSize: state.pageSize,
                search: filters.search,
                filters: filters
            });
            lastIncompleteResults = page.rows || [];
            setServerPagedResults("missingDataResults", page, function(next){
                return renderIncompleteCasesPage(next.page, next.pageSize);
            });
            const typeEl = document.getElementById("incompleteTypeFilter");
            const summary = document.getElementById("incompleteSummaryBadge");
            if(summary){
                summary.textContent = `${page.total} حالة — ${getIncompleteFilterLabel(typeEl ? typeEl.value : "core")}`;
            }
            renderResults(lastIncompleteResults,"missingDataResults");
            hideLoader();
            return;
        }catch(err){
            hideLoader();
            console.warn("server incomplete paging failed; falling back to local rows", err);
            showToast("تعذر تحميل البيانات الناقصة من السيرفر، تم استخدام البيانات المحملة", "warning", 4200);
        }
    }

    clearServerPagedResults("missingDataResults");
    const rows = getFilteredIncompleteRows();
    lastIncompleteResults = rows;
    const typeEl = document.getElementById("incompleteTypeFilter");
    const summary = document.getElementById("incompleteSummaryBadge");
    if(summary){
        summary.textContent = `${rows.length} حالة — ${getIncompleteFilterLabel(typeEl ? typeEl.value : "core")}`;
    }
    renderResults(rows,"missingDataResults");
}

async function renderIncompleteCasesPage(page,pageSize){
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.listCasesPage !== "function"){ return renderIncompleteCases(); }
    const filters = getIncompleteServerFilters();
    try{
        showLoader("جاري تحميل صفحة البيانات الناقصة...");
        const result = await bridge.listCasesPage({page, pageSize, search:filters.search, filters});
        lastIncompleteResults = result.rows || [];
        setServerPagedResults("missingDataResults", result, function(next){
            return renderIncompleteCasesPage(next.page, next.pageSize);
        });
        const summary = document.getElementById("incompleteSummaryBadge");
        if(summary){
            summary.textContent = `${result.total} حالة — ${getIncompleteFilterLabel(filters.incompleteType || "core")}`;
        }
        renderResults(lastIncompleteResults,"missingDataResults");
    }catch(err){
        showToast(err.message || "تعذر تحميل صفحة البيانات الناقصة", "error", 4500);
    }finally{
        hideLoader();
    }
}

function showMissingDataCases(){
    switchManageMode("incomplete");
}

function getCurrentIncompleteRowsForExport(){
    if(Array.isArray(lastIncompleteResults) && lastIncompleteResults.length){
        return lastIncompleteResults;
    }
    return getFilteredIncompleteRows();
}

function exportIncompleteCSV(){
    const rows = getCurrentIncompleteRowsForExport();
    if(typeof exportServerCaseRows === "function"){
        exportServerCaseRows("incomplete","csv","البيانات_غير_المكتملة.csv",rows,"missingDataResults");
        return;
    }
    if(typeof warnPartialCaseDataset === "function" && !warnPartialCaseDataset(rows,"missingDataResults")) return;
    exportCSV(rows,"البيانات_غير_المكتملة.csv");
}

function exportIncompleteExcel(){
    const rows = getCurrentIncompleteRowsForExport();
    if(typeof exportServerCaseRows === "function"){
        exportServerCaseRows("incomplete","excel","البيانات_غير_المكتملة.xls",rows,"missingDataResults");
        return;
    }
    if(typeof warnPartialCaseDataset === "function" && !warnPartialCaseDataset(rows,"missingDataResults")) return;
    exportExcel(rows,"البيانات_غير_المكتملة.xls");
}

async function loadRegionCases(){
    if(!userHasPermission("canView")){ showPermissionDenied(); return; }
    showLoader("جاري عرض البيانات...");

    resetResultsPagination("manageResults");
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(bridge && typeof bridge.listCasesPage === "function"){
        try{
            const state = getResultsPaginationState("manageResults");
            const page = await bridge.listCasesPage({
                page: state.page,
                pageSize: state.pageSize,
                filters: getManageServerFilters()
            });
            lastManageResults = page.rows || [];
            setServerPagedResults("manageResults", page, function(next){
                return loadRegionCasesPage(next.page, next.pageSize);
            });
            renderResults(lastManageResults,"manageResults");
            showToast(`تم عرض ${page.rows.length} من ${page.total} حالة`,"success",2200);
            hideLoader();
            return;
        }catch(err){
            console.warn("server manage paging failed; falling back to local rows", err);
            showToast("تعذر تحميل صفحة الإدارة من السيرفر، تم استخدام البيانات المحملة", "warning", 4200);
        }
    }

    clearServerPagedResults("manageResults");
    const results = getFilteredManageRows();

    lastManageResults = results;

    renderResults(results,"manageResults");
    showToast(`تم عرض ${results.length} حالة`,"success",2200);

    hideLoader();
}

async function loadRegionCasesPage(page,pageSize){
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(!bridge || typeof bridge.listCasesPage !== "function"){ return loadRegionCases(); }
    try{
        showLoader("جاري تحميل صفحة الحالات...");
        const result = await bridge.listCasesPage({page, pageSize, filters:getManageServerFilters()});
        lastManageResults = result.rows || [];
        setServerPagedResults("manageResults", result, function(next){
            return loadRegionCasesPage(next.page, next.pageSize);
        });
        renderResults(lastManageResults,"manageResults");
    }catch(err){
        showToast(err.message || "تعذر تحميل صفحة الحالات", "error", 4500);
    }finally{
        hideLoader();
    }
}

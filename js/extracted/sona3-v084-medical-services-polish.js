/* Sona3 v084 - Medical Services polish layer
   Scope: local UX validation before Supabase storage. Overrides v083 medical UI only. */
(function(){
  "use strict";
  if(window.__SONA3_V084_MEDICAL__) return;
  window.__SONA3_V084_MEDICAL__ = true;

  const VERSION = "v084 medical polish local";
  const STORE_KEY = "sona3.medicalServices.v083";
  const SERVICE_TYPES = ["عملية","علاج","كشف","تحاليل","أشعة","جهاز طبي","علاج طبيعي","أخرى"];
  const STATUS = ["جديد","تحت المراجعة","مستندات ناقصة","بانتظار عرض سعر","معتمد","مرفوض","تم الدفع جزئيًا","تم الدفع بالكامل","تم التنفيذ","متابعة شهرية","مغلق"];
  const REQUEST_NATURE = ["تنفيذ مرة واحدة","متابعة شهرية / علاج شهري","متابعة مؤقتة"];
  const PRIORITY = ["عادي","مهم","عاجل","طارئ"];
  const ATTACHMENT_TYPES = ["تقرير طبي","روشتة","أشعة","تحاليل","عرض سعر","إيصال دفع","بطاقة / إثبات","أخرى"];
  const EXPORT_FIELDS = [
    ["medicalId","رقم الطلب الطبي"],
    ["linkedCaseKey","CaseID المرتبط"],
    ["caseName","اسم الحالة الاجتماعية"],
    ["beneficiaryName","متلقي الخدمة"],
    ["relation","الصلة"],
    ["age","السن"],
    ["gender","النوع"],
    ["phone","الهاتف"],
    ["region","المنطقة"],
    ["address","العنوان التفصيلي"],
    ["serviceTypesText","نوع الخدمة"],
    ["diagnosis","التشخيص"],
    ["specialty","التخصص"],
    ["priority","الأولوية"],
    ["status","حالة الطلب"],
    ["requestNature","طبيعة الطلب"],
    ["expectedCost","التكلفة المتوقعة"],
    ["requestedAmount","المبلغ المطلوب"],
    ["approvedAmount","المبلغ المعتمد"],
    ["paidAmount","المدفوع"],
    ["remainingAmount","المتبقي"],
    ["providerName","الجهة الطبية"],
    ["notes","ملاحظات"]
  ];

  function safe(fn, fallback){ try{return fn();}catch(_){return fallback;} }
  function $(id){ return document.getElementById(id); }
  function esc(v){
    return String(v == null ? "" : v).replace(/[&<>"']/g, function(ch){
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch];
    });
  }
  function nowIso(){ return new Date().toISOString(); }
  function fmtDate(iso){ return iso ? new Date(iso).toLocaleString("ar-EG") : "-"; }
  function num(v){ const n = Number(String(v || "").replace(/[^\d.-]/g,"")); return Number.isFinite(n) ? n : 0; }
  function money(v){ return num(v).toLocaleString("ar-EG"); }
  function current(){
    return safe(function(){ return window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null") || {}; }, {});
  }
  function role(){
    const u = current();
    return String(u.roleCode || u.role_code || u.role || "").toLowerCase();
  }
  function medicalPermission(permission){
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"){
      return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    }
    return safe(function(){ return !!(window.userHasPermission && window.userHasPermission(permission)); }, false);
  }
  function hasMedicalAccess(){ return medicalPermission("canViewMedical"); }
  function denyMedical(message){
    if(typeof window.showPermissionDenied === "function") window.showPermissionDenied(message || "ليس لديك الصلاحية الطبية المطلوبة");
    else toast(message || "ليس لديك الصلاحية الطبية المطلوبة","error");
    return false;
  }
  function toast(msg, type){
    if(typeof window.showToast === "function") window.showToast(msg, type || "info", 3500);
    else alert(msg);
  }

  function readStore(){
    const rows = safe(function(){ return JSON.parse(localStorage.getItem(STORE_KEY) || "[]"); }, []);
    return Array.isArray(rows) ? rows : [];
  }
  function writeStore(rows){ localStorage.setItem(STORE_KEY, JSON.stringify(rows || [])); }
  function genMedicalId(){ return "MED-" + Date.now().toString(36).toUpperCase(); }
  function upsert(item){
    const rows = readStore();
    const id = item.id || genMedicalId();
    const idx = rows.findIndex(x => x.id === id);
    const previous = idx >= 0 ? rows[idx] : {};
    const next = Object.assign({}, previous, item, {
      id,
      medicalId: item.medicalId || previous.medicalId || id,
      updatedAt: nowIso(),
      createdAt: previous.createdAt || nowIso()
    });
    if(idx >= 0) rows[idx] = next; else rows.unshift(next);
    writeStore(rows);
    return next;
  }
  function removeItem(id){ writeStore(readStore().filter(x => x.id !== id)); }

  function caseRows(){
    const fromWindow = Array.isArray(window.allRows) ? window.allRows : null;
    const fromLexical = safe(function(){ return Array.isArray(allRows) ? allRows : null; }, null);
    return (fromWindow || fromLexical || []).filter(Boolean);
  }
  function caseKey(row){
    if(row && row.__detailedResearch) return String(row.__medicalKey || "");
    return String((row && (row[10] || row.__supabaseId || row.id)) || "");
  }
  function caseName(row){
    if(row && row.__detailedResearch) return String(row.name || "");
    return String((row && (row[1] || row.name || row.case_name)) || "");
  }
  function caseRegion(row){
    if(row && row.__detailedResearch) return String(row.region || "");
    return String((row && (row[8] || row.region || row.region_name)) || "");
  }
  function casePhone(row){
    if(row && row.__detailedResearch) return String(row.phone || "");
    return String((row && (row[3] || row.phone)) || "");
  }
  function caseAddress(row){
    if(row && row.__detailedResearch) return String(row.address || "");
    return String((row && (row[4] || row.address)) || "");
  }
  function caseNationalId(row){
    if(row && row.__detailedResearch) return String(row.nationalId || "");
    return String((row && (row[2] || row.nationalId || row.national_id)) || "");
  }
  function caseAge(row){
    if(row && row.__detailedResearch) return String(row.age || "");
    return "";
  }
  function caseLabel(row){
    const prefix = row && row.__detailedResearch ? "بحث تفصيلي" : "";
    return [prefix, caseName(row) || "بدون اسم", row && row.__detailedResearch ? row.researchCode : caseKey(row), caseRegion(row)].filter(Boolean).join(" - ");
  }
  function findCaseByKey(key){
    key = String(key || "");
    if(window.SONA3_DETAILED_RESEARCH && window.SONA3_DETAILED_RESEARCH.isDetailedKey && window.SONA3_DETAILED_RESEARCH.isDetailedKey(key)){
      return window.SONA3_DETAILED_RESEARCH.getByMedicalKey(key) || null;
    }
    return caseRows().find(r => caseKey(r) === key) || null;
  }
  function knownRegions(){
    const values = new Set();
    caseRows().forEach(r => { const v = caseRegion(r).trim(); if(v) values.add(v); });
    safe(function(){ (window.regions || []).forEach(v => { v = String(v || "").trim(); if(v) values.add(v); }); });
    safe(function(){ (window.cachedRegions || []).forEach(v => { v = String(v || "").trim(); if(v) values.add(v); }); });
    document.querySelectorAll("select#region option, select#manageRegion option, select#editRegion option").forEach(op => {
      const v = String(op.value || op.textContent || "").trim();
      if(v && !/اختر|كل/.test(v)) values.add(v);
    });
    return Array.from(values).sort((a,b)=>a.localeCompare(b,"ar"));
  }
  function caseOptions(selected, query){
    const q = String(query || "").trim().toLowerCase();
    const rows = caseRows()
      .filter(r => !q || caseLabel(r).toLowerCase().includes(q))
      .slice(0, 900);
    const base = ['<option value="">طلب مستقل - غير مرتبط بحالة</option>'];
    const normal = rows.map(r => {
      const key = caseKey(r);
      return '<option '+(String(key)===String(selected)?'selected':'')+' value="'+esc(key)+'">'+esc(caseLabel(r))+'</option>';
    });
    const detailed = window.SONA3_DETAILED_RESEARCH && typeof window.SONA3_DETAILED_RESEARCH.medicalOptions === "function"
      ? window.SONA3_DETAILED_RESEARCH.medicalOptions(query, selected)
      : "";
    return base.concat(normal).join("") + detailed;
  }
  function regionOptions(selected){
    return ['<option value="">اختر المنطقة</option>'].concat(knownRegions().map(v => {
      return '<option '+(v===selected?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>';
    })).join("");
  }
  function checks(name, values, selected){
    selected = Array.isArray(selected) ? selected : [];
    return values.map(v => '<label class="med-check"><input type="checkbox" name="'+esc(name)+'" value="'+esc(v)+'" '+(selected.includes(v)?'checked':'')+'> <span>'+esc(v)+'</span></label>').join("");
  }

  function ensureSection(){
    if($("medical")) return;
    const sec = document.createElement("section");
    sec.className = "tab-content";
    sec.id = "medical";
    sec.innerHTML = '<div class="med-page" id="medicalPage"></div>';
    const anchor = $("settings");
    if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor);
    else (document.querySelector(".container") || document.body).appendChild(sec);
  }
  function ensureStyles(){
    if($("medV084Styles")) return;
    const s = document.createElement("style");
    s.id = "medV084Styles";
    s.textContent = `
      #medical{display:none}.tab-content#medical.active{display:block}
      .med-page{direction:rtl;padding:6px 0 28px}.med-hero{border-radius:18px;padding:11px 15px;margin:0 0 8px;background:linear-gradient(135deg,#064e3b,#075985);color:#fff;box-shadow:0 12px 28px rgba(15,23,42,.12)}
      .med-hero h2{margin:0;font-size:22px;line-height:1.4}.med-hero p{display:none!important}
      .med-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0}.med-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:7px 8px;min-height:66px;display:flex;flex-direction:column;justify-content:center;box-shadow:0 6px 16px rgba(15,23,42,.045)}.med-kpi span{display:block;color:#64748b;font-weight:900;font-size:10.5px;line-height:1.35}.med-kpi b{font-size:19px;line-height:1.25;color:#0f172a}
      .med-controls{display:grid;gap:7px;margin:9px 0 11px}.med-search-row,.med-filter-row,.med-export-row,.med-add-row{display:grid;gap:7px}.med-search-row{grid-template-columns:1fr}.med-filter-row{grid-template-columns:repeat(3,minmax(0,1fr))}.med-export-row{grid-template-columns:repeat(2,minmax(0,1fr))}.med-add-row{grid-template-columns:1fr}.med-controls input,.med-controls select{width:100%;min-width:0;min-height:40px;border:1px solid #cbd5e1;border-radius:12px;padding:0 9px;background:#fff;font-family:inherit;font-weight:800}.med-toolbar{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}.med-btn{border:0;border-radius:12px;min-height:40px;padding:0 12px;font-family:inherit;font-weight:1000;cursor:pointer;background:#e2e8f0;color:#0f172a}.med-btn.primary{background:linear-gradient(135deg,#0f766e,#2563eb);color:#fff}.med-btn.danger{background:#fee2e2!important;color:#991b1b!important;border:1px solid #fecaca!important}.med-btn.light{background:#fff;border:1px solid #e2e8f0}.med-btn.small{min-height:36px;padding:0 9px;font-size:12px;border-radius:10px}
      .med-grid{display:grid;gap:9px}.med-card{background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:12px;box-shadow:0 9px 20px rgba(15,23,42,.05)}.med-card-top{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.med-card h3{margin:0;color:#0f172a;font-size:17px}.med-card p{margin:5px 0;color:#64748b;font-weight:800;line-height:1.6}.med-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.med-tag{border-radius:999px;background:#ecfeff;color:#0f766e;border:1px solid #a7f3d0;font-size:12px;font-weight:1000;padding:4px 8px}.med-status{background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe}.med-money{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:9px}.med-money div{background:#f8fafc;border-radius:12px;padding:8px}.med-money span{display:block;color:#64748b;font-size:11px;font-weight:900}.med-money b{color:#0f172a}.med-card-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:10px}.med-card-actions .med-btn{width:100%}.med-updated{display:flex;justify-content:flex-start;margin-top:8px}.med-view-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.med-view-field{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:9px;min-width:0}.med-view-field.wide{grid-column:1/-1}.med-view-field span{display:block;color:#64748b;font-size:11px;font-weight:900;margin-bottom:4px}.med-view-field strong{display:block;color:#0f172a;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
      .med-modal{position:fixed;inset:0;z-index:2147482500;background:rgba(2,6,23,.62);display:none;align-items:flex-end;justify-content:center;padding:0;backdrop-filter:blur(8px)}.med-modal.open{display:flex}.med-box{width:min(980px,100%);max-height:92vh;background:#fff;border-radius:24px 24px 0 0;overflow:hidden;display:grid;grid-template-rows:auto minmax(0,1fr) auto}.med-head,.med-foot{padding:12px 14px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:8px}.med-foot{border-top:1px solid #e2e8f0;border-bottom:0;justify-content:flex-start}.med-head h3{margin:0}.med-body{overflow:auto;padding:14px}.med-section{border:1px solid #e2e8f0;border-radius:16px;padding:12px;margin-bottom:12px;background:#f8fafc}.med-section h4{margin:0 0 10px;color:#0f766e}.med-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.med-form label{display:grid;gap:6px;font-weight:900;color:#0f172a}.med-form input,.med-form select,.med-form textarea{width:100%;border:1px solid #cbd5e1;border-radius:12px;padding:10px;background:#fff;font-family:inherit;font-weight:800}.med-form textarea{min-height:82px;resize:vertical}.med-full{grid-column:1/-1}.med-help{font-size:12px;color:#64748b;font-weight:800;line-height:1.55}.med-checks{display:flex;gap:7px;flex-wrap:wrap}.med-check{display:flex!important;grid-template-columns:none!important;align-items:center;gap:6px;background:#fff;border:1px solid #e2e8f0;border-radius:999px;padding:7px 10px}.med-check input{width:auto}.med-empty{text-align:center;color:#64748b;background:#fff;border:1px dashed #cbd5e1;border-radius:16px;padding:22px;font-weight:900}
      .med-export-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;max-height:320px;overflow:auto}.med-export-fields label{display:flex;align-items:center;gap:7px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px;font-weight:900}
      @media print{body>*:not(.med-print-root){display:none!important}.med-print-root{display:block!important;direction:rtl;font-family:Arial,sans-serif;padding:24px}.med-print-card{border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin-bottom:10px}.med-print-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.med-print-card h1,.med-print-card h2{margin:0 0 10px;color:#0f172a}}
      @media(max-width:720px){.med-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.med-kpi{min-height:58px;padding:6px 8px}.med-kpi b{font-size:18px}.med-filter-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.med-filter-row select{font-size:11px;padding:0 4px}.med-money{grid-template-columns:repeat(2,minmax(0,1fr))}.med-form,.med-export-fields,.med-view-grid{grid-template-columns:1fr}.med-view-field.wide{grid-column:auto}.med-toolbar input,.med-toolbar select,.med-toolbar .med-btn{width:100%;min-width:0}.med-card-top{display:grid}}
    `;
    document.head.appendChild(s);
  }
  function patchNavigation(){
    const home = $("homeMedicalTile");
    const side = $("sideMedicalItem");
    if(home) home.classList.add("med-home-tile");
    if(side) side.dataset.medV084 = "1";
  }

  function stats(rows){
    return {
      total: rows.length,
      active: rows.filter(x => !["مغلق","مرفوض"].includes(x.status)).length,
      monthly: rows.filter(x => x.requestNature === "متابعة شهرية / علاج شهري" || x.status === "متابعة شهرية").length,
      remaining: rows.reduce((s,x)=>s + Math.max(0, num(x.approvedAmount || x.requestedAmount || x.expectedCost) - num(x.paidAmount)), 0)
    };
  }
  function normalizeRow(x){
    const services = Array.isArray(x.serviceTypes) ? x.serviceTypes : [];
    return Object.assign({}, x, {
      serviceTypesText: services.concat(x.otherService ? [x.otherService] : []).filter(Boolean).join("، "),
      remainingAmount: Math.max(0, num(x.approvedAmount || x.requestedAmount || x.expectedCost) - num(x.paidAmount))
    });
  }
  function filteredRows(){
    const q = String($("medSearch")?.value || "").trim().toLowerCase();
    const st = $("medStatusFilter")?.value || "";
    const tp = $("medTypeFilter")?.value || "";
    const nature = $("medNatureFilter")?.value || "";
    return readStore().filter(x => {
      const n = normalizeRow(x);
      const hay = [n.medicalId,n.beneficiaryName,n.caseName,n.linkedCaseKey,n.region,n.address,n.diagnosis,n.providerName,n.notes,n.serviceTypesText].join(" ").toLowerCase();
      if(q && !hay.includes(q)) return false;
      if(st && n.status !== st) return false;
      if(tp && !(n.serviceTypes || []).includes(tp)) return false;
      if(nature && n.requestNature !== nature) return false;
      return true;
    });
  }

  function render(){
    ensureStyles(); ensureSection();
    const page = $("medicalPage");
    const s = stats(readStore());
    page.innerHTML = `
      <div class="med-hero"><h2>الخدمات الطبية</h2></div>
      <div class="med-kpis">
        <div class="med-kpi"><span>إجمالي الطلبات</span><b>${s.total}</b></div>
        <div class="med-kpi"><span>طلبات نشطة</span><b>${s.active}</b></div>
        <div class="med-kpi"><span>متابعة شهرية</span><b>${s.monthly}</b></div>
        <div class="med-kpi"><span>المتبقي</span><b>${money(s.remaining)}</b></div>
      </div>
      <div class="med-controls">
        <div class="med-search-row"><input id="medSearch" placeholder="بحث بالاسم / CaseID / التشخيص / المنطقة"></div>
        <div class="med-filter-row">
          <select id="medStatusFilter"><option value="">كل الحالات</option>${STATUS.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")}</select>
          <select id="medNatureFilter"><option value="">كل الأنواع</option>${REQUEST_NATURE.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")}</select>
          <select id="medTypeFilter"><option value="">كل الخدمات</option>${SERVICE_TYPES.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join("")}</select>
        </div>
        <div class="med-export-row">
          <button class="med-btn light" id="medExportCsvBtn">CSV</button>
          <button class="med-btn light" id="medExportPdfBtn">كشف PDF</button>
        </div>
        <div class="med-add-row"><button class="med-btn primary" id="medAddBtn" data-med-permission="canAddMedical">+ إضافة طلب خدمة طبية</button></div>
      </div>
      <div class="med-grid" id="medList"></div>
      <div class="med-modal" id="medModal" aria-hidden="true"><div class="med-box"><div class="med-head"><h3 id="medModalTitle">طلب طبي</h3><button class="med-btn light" id="medCloseBtn">إغلاق</button></div><div class="med-body" id="medModalBody"></div><div class="med-foot"><button class="med-btn primary" id="medSaveBtn">حفظ</button><button class="med-btn light" id="medCancelBtn">إلغاء</button></div></div></div>
    `;
    ["medSearch","medStatusFilter","medNatureFilter","medTypeFilter"].forEach(id => $(id)?.addEventListener("input", refreshList));
    $("medAddBtn").addEventListener("click", () => openForm());
    $("medCloseBtn").addEventListener("click", closeForm);
    $("medCancelBtn").addEventListener("click", closeForm);
    $("medSaveBtn").addEventListener("click", saveForm);
    $("medExportCsvBtn").addEventListener("click", openExportDialog);
    $("medExportPdfBtn").addEventListener("click", () => printMedicalList(filteredRows()));
    if(hasMedicalAccess()) refreshList();
    else $("medList").innerHTML = '<div class="med-empty">الخدمات الطبية غير متاحة وفق صلاحيات هذا المستخدم.</div>';
  }
  function refreshList(){
    const list = $("medList"); if(!list) return;
    if(!hasMedicalAccess()){
      list.innerHTML = '<div class="med-empty">الخدمات الطبية غير متاحة وفق صلاحيات هذا المستخدم.</div>';
      return;
    }
    const rows = filteredRows();
    if(!rows.length){ list.innerHTML = '<div class="med-empty">لا توجد طلبات طبية مطابقة</div>'; return; }
    list.innerHTML = rows.map(raw => {
      const x = normalizeRow(raw);
      return `<article class="med-card">
        <div class="med-card-top"><div><h3>${esc(x.beneficiaryName || "بدون اسم")}</h3><p>${esc(x.relation || "-")} · ${esc(x.region || "-")} · ${esc(x.caseName || "طلب مستقل")}</p></div><span class="med-tag med-status">${esc(x.status || "جديد")}</span></div>
        <p>${esc(x.diagnosis || "لا يوجد تشخيص مسجل")}</p>
        <div class="med-tags">
          <span class="med-tag">${esc(x.medicalId || x.id)}</span>
          <span class="med-tag">${esc(x.requestNature || "تنفيذ مرة واحدة")}</span>
          ${(x.serviceTypes || []).map(t=>'<span class="med-tag">'+esc(t)+'</span>').join("")}
          ${x.priority?'<span class="med-tag med-status">'+esc(x.priority)+'</span>':""}
        </div>
        <div class="med-money"><div><span>التكلفة المتوقعة</span><b>${money(x.expectedCost)}</b></div><div><span>المطلوب</span><b>${money(x.requestedAmount)}</b></div><div><span>المعتمد</span><b>${money(x.approvedAmount)}</b></div><div><span>المتبقي</span><b>${money(x.remainingAmount)}</b></div></div>
        <div class="med-card-actions"><button class="med-btn small light" data-view="${esc(x.id)}">عرض</button><button class="med-btn small light" data-edit="${esc(x.id)}" data-med-permission="canEditMedical">تعديل</button><button class="med-btn small light" data-print="${esc(x.id)}">PDF</button><button class="med-btn small danger" data-del="${esc(x.id)}" data-med-permission="canDeleteMedical">حذف</button></div>
        <div class="med-updated"><span class="med-tag">آخر تحديث: ${esc(fmtDate(x.updatedAt))}</span></div>
      </article>`;
    }).join("");
    list.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => openView(b.getAttribute("data-view"))));
    list.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openForm(b.getAttribute("data-edit"))));
    list.querySelectorAll("[data-print]").forEach(b => b.addEventListener("click", () => {
      const row = readStore().find(x => x.id === b.getAttribute("data-print"));
      if(row) printMedicalCase(row);
    }));
    list.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
      if(!medicalPermission("canDeleteMedical")) return denyMedical("ليس لديك صلاحية حذف الطلب الطبي");
      if(confirm("هل أنت متأكد من حذف طلب الخدمة الطبية؟ لا يمكن التراجع عن الحذف.")){ removeItem(b.getAttribute("data-del")); render(); toast("تم حذف الطلب محليًا","success"); }
    }));
  }


  function viewField(label, value, wide){
    return '<div class="med-view-field '+(wide?'wide':'')+'"><span>'+esc(label)+'</span><strong>'+esc(value == null || value === '' ? '-' : value)+'</strong></div>';
  }
  function openView(id){
    const raw = readStore().find(r => String(r.id) === String(id));
    if(!raw){ toast("تعذر العثور على طلب الخدمة الطبية","error"); return; }
    const x = normalizeRow(raw);
    const attachments = Array.isArray(x.attachments) ? x.attachments.filter(Boolean).join(" — ") : "";
    $("medModalTitle").textContent = "عرض طلب خدمة طبية";
    $("medModalBody").innerHTML = `
      <section class="med-section"><h4>بيانات الطلب</h4><div class="med-view-grid">
        ${viewField("رقم الطلب",x.medicalId || x.id)}${viewField("حالة الطلب",x.status)}
        ${viewField("طبيعة الطلب",x.requestNature)}${viewField("الأولوية",x.priority)}
      </div></section>
      <section class="med-section"><h4>بيانات المستفيد</h4><div class="med-view-grid">
        ${viewField("اسم متلقي الخدمة",x.beneficiaryName,true)}${viewField("الحالة المرتبطة",x.caseName || "طلب مستقل")}
        ${viewField("الصلة",x.relation)}${viewField("السن",x.age)}${viewField("النوع",x.gender)}
        ${viewField("الهاتف",x.phone)}${viewField("الرقم القومي",x.nationalId)}${viewField("المنطقة",x.region)}
        ${viewField("العنوان",x.address,true)}
      </div></section>
      <section class="med-section"><h4>الخدمة الطبية</h4><div class="med-view-grid">
        ${viewField("نوع الخدمة",x.serviceTypesText,true)}${viewField("التخصص",x.specialty)}${viewField("الجهة الطبية",x.providerName)}
        ${viewField("التشخيص",x.diagnosis,true)}
      </div></section>
      <section class="med-section"><h4>البيانات المالية</h4><div class="med-view-grid">
        ${viewField("التكلفة المتوقعة",money(x.expectedCost))}${viewField("المبلغ المطلوب",money(x.requestedAmount))}
        ${viewField("المبلغ المعتمد",money(x.approvedAmount))}${viewField("المدفوع",money(x.paidAmount))}${viewField("المتبقي",money(x.remainingAmount))}
      </div></section>
      <section class="med-section"><h4>المرفقات والملاحظات</h4><div class="med-view-grid">
        ${viewField("المرفقات",attachments || "لا توجد مرفقات مسجلة",true)}${viewField("الملاحظات",x.notes || "لا توجد ملاحظات",true)}
      </div></section>`;
    $("medSaveBtn").style.display = "none";
    $("medCancelBtn").textContent = "إغلاق";
    $("medModal").classList.add("open");
  }

  function openForm(id){
    $("medSaveBtn").style.display = "";
    $("medCancelBtn").textContent = "إلغاء";
    const canFullEdit = medicalPermission("canEditMedical");
    const canApprove = medicalPermission("canApproveMedical");
    if(id){ if(!canFullEdit && !canApprove) return denyMedical("ليس لديك صلاحية تعديل أو اعتماد الطلب الطبي"); }
    else if(!medicalPermission("canAddMedical")) return denyMedical("ليس لديك صلاحية إضافة طلب طبي");
    const x = id ? (readStore().find(r => r.id === id) || {}) : {};
    $("medModalTitle").textContent = id ? "تعديل طلب طبي" : "إضافة طلب طبي";
    $("medSaveBtn").textContent = "حفظ";
    $("medSaveBtn").onclick = null;
    $("medModalBody").innerHTML = formHtml(x);
    $("medForm").dataset.id = id || "";
    $("medCaseSearch").addEventListener("input", function(){
      $("medLinkedCase").innerHTML = caseOptions($("medLinkedCase").value, this.value);
    });
    $("medLinkedCase").addEventListener("change", applyLinkedCase);
    $("medRequestMode").addEventListener("change", syncRequestMode);
    document.querySelectorAll('input[name="serviceTypes"]').forEach(ch => ch.addEventListener("change", toggleOtherService));
    $("medExpectedCost").addEventListener("input", function(){
      if(!$("medRequestedAmount").value.trim()) $("medRequestedAmount").value = this.value;
    });
    toggleOtherService();
    syncRequestMode();
    const approvalOnly = !!id && !canFullEdit && canApprove;
    if(approvalOnly){
      const allowedIds = new Set(["medStatus","medApprovedAmount","medPaidAmount","medNotes"]);
      $("medForm").querySelectorAll("input,select,textarea").forEach(function(control){
        if(!allowedIds.has(control.id)) control.disabled = true;
      });
      $("medForm").dataset.approvalOnly = "1";
      const hint = document.createElement("div");
      hint.className = "med-permission-hint";
      hint.textContent = "وضع الاعتماد: متاح تعديل حالة الطلب والمبالغ المعتمدة والمدفوعة والملاحظات فقط.";
      $("medForm").prepend(hint);
    }
    $("medModal").classList.add("open");
  }
  function closeForm(){ $("medModal")?.classList.remove("open"); }
  function formHtml(x){
    const linked = x.linkedCaseKey ? "linked" : "independent";
    return `<form id="medForm">
      <section class="med-section"><h4>مصدر الطلب</h4><div class="med-form">
        <label>نوع الطلب<select id="medRequestMode"><option value="independent" ${linked==="independent"?"selected":""}>طلب مستقل - غير مرتبط بحالة</option><option value="linked" ${linked==="linked"?"selected":""}>مرتبط بحالة اجتماعية موجودة</option></select></label>
        <label id="medCaseSearchWrap">بحث في الحالات الاجتماعية<input id="medCaseSearch" value="" placeholder="اكتب اسم الحالة أو CaseID"></label>
        <label class="med-full" id="medLinkedWrap">اختر الحالة المرتبطة<select id="medLinkedCase">${caseOptions(x.linkedCaseKey || "")}</select><span class="med-help">لو القائمة فاضية افتح/حدّث الحالات مرة ثم ارجع للخدمات الطبية.</span></label>
        <label>اسم الحالة المرتبطة<input id="medCaseName" value="${esc(x.caseName || "")}" readonly placeholder="يملأ تلقائيًا عند اختيار حالة"></label>
        <label>رقم الطلب الطبي<input id="medMedicalIdView" value="${esc(x.medicalId || x.id || "يتولد تلقائيًا عند الحفظ")}" readonly></label>
        <label>منطقة المستفيد<select id="medRegion">${regionOptions(x.region || "")}</select></label>
        <label class="med-full">العنوان التفصيلي<textarea id="medAddress" placeholder="اكتب العنوان التفصيلي للمستفيد">${esc(x.address || "")}</textarea></label>
        <label>مصدر الطلب<input id="medSource" value="${esc(x.source || "")}" placeholder="لجنة / متطوع / اتصال / أخرى"></label>
      </div></section>
      <section class="med-section"><h4>متلقي الخدمة</h4><div class="med-form">
        <label>اسم متلقي الخدمة<input id="medBeneficiaryName" value="${esc(x.beneficiaryName || "")}" required></label>
        <label>صلته بالحالة<select id="medRelation">${["","نفس الشخص","زوجة","زوج","ابن","ابنة","أب","أم","أخ","أخت","أخرى"].map(v=>'<option '+(v===(x.relation||"")?'selected':'')+' value="'+esc(v)+'">'+esc(v||"اختر")+'</option>').join("")}</select></label>
        <label>السن<input id="medAge" type="number" value="${esc(x.age || "")}"></label>
        <label>النوع<select id="medGender">${["","ذكر","أنثى"].map(v=>'<option '+(v===(x.gender||"")?'selected':'')+' value="'+esc(v)+'">'+esc(v||"اختر")+'</option>').join("")}</select></label>
        <label>هاتف للتواصل<input id="medPhone" value="${esc(x.phone || "")}"></label>
        <label>رقم قومي / إثبات<input id="medNationalId" value="${esc(x.nationalId || "")}"></label>
      </div></section>
      <section class="med-section"><h4>بيانات الخدمة الطبية</h4><div class="med-form">
        <label class="med-full">نوع الخدمة<div class="med-checks">${checks("serviceTypes", SERVICE_TYPES, x.serviceTypes || [])}</div></label>
        <label class="med-full" id="medOtherWrap" style="display:none">نوع خدمة أخرى<input id="medOtherService" value="${esc(x.otherService || "")}"></label>
        <label>طبيعة الطلب<select id="medRequestNature">${REQUEST_NATURE.map(v=>'<option '+(v===(x.requestNature||"تنفيذ مرة واحدة")?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join("")}</select><span class="med-help">استخدم متابعة شهرية لو الحالة علاج/دواء متكرر.</span></label>
        <label>حالة الطلب<select id="medStatus">${STATUS.map(v=>'<option '+(v===(x.status||"جديد")?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join("")}</select></label>
        <label class="med-full">التشخيص / وصف الحالة<textarea id="medDiagnosis">${esc(x.diagnosis || "")}</textarea></label>
        <label>التخصص الطبي<input id="medSpecialty" value="${esc(x.specialty || "")}" placeholder="قلب / عظام / عيون / ..."></label>
        <label>الأولوية<select id="medPriority">${PRIORITY.map(v=>'<option '+(v===(x.priority||"عادي")?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join("")}</select></label>
        <label>الجهة الطبية<input id="medProviderName" value="${esc(x.providerName || "")}" placeholder="مستشفى / طبيب / معمل / مركز"></label>
      </div></section>
      <section class="med-section"><h4>الاعتماد المالي</h4><div class="med-form">
        <label>التكلفة المتوقعة / عرض السعر<input id="medExpectedCost" inputmode="decimal" value="${esc(x.expectedCost || "")}"><span class="med-help">إجمالي تكلفة الخدمة حسب تقدير أو عرض سعر.</span></label>
        <label>المبلغ المطلوب من الجمعية<input id="medRequestedAmount" inputmode="decimal" value="${esc(x.requestedAmount || "")}"><span class="med-help">غالبًا يساوي التكلفة، إلا لو في مساهمة من الأسرة/متبرع.</span></label>
        <label>المبلغ المعتمد للصرف<input id="medApprovedAmount" inputmode="decimal" value="${esc(x.approvedAmount || "")}"><span class="med-help">ما وافقت الإدارة على دفعه فعليًا.</span></label>
        <label>المبلغ المدفوع فعليًا<input id="medPaidAmount" inputmode="decimal" value="${esc(x.paidAmount || "")}"><span class="med-help">ما تم دفعه حتى الآن، والمتبقي يحسب تلقائيًا.</span></label>
      </div></section>
      <section class="med-section"><h4>المرفقات والملاحظات</h4><div class="med-form">
        <label>نوع المرفق<select id="medAttachmentType">${ATTACHMENT_TYPES.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("")}</select></label>
        <label>ملف مرفق<input id="medAttachmentFile" type="file" multiple></label>
        <label class="med-full">مرفقات مسجلة<textarea id="medAttachments" placeholder="في النسخة المحلية يتم تسجيل أسماء الملفات فقط">${esc((x.attachments || []).join("\\n"))}</textarea></label>
        <label class="med-full">ملاحظات<textarea id="medNotes">${esc(x.notes || "")}</textarea></label>
      </div></section>
    </form>`;
  }
  function syncRequestMode(){
    const linked = $("medRequestMode")?.value === "linked";
    ["medCaseSearchWrap","medLinkedWrap"].forEach(id => { const el = $(id); if(el) el.style.display = linked ? "grid" : "none"; });
    if(!linked){
      ["medLinkedCase","medCaseName"].forEach(id => { if($(id)) $(id).value = ""; });
    }
  }
  function applyLinkedCase(){
    const row = findCaseByKey($("medLinkedCase").value);
    if(!row) return;
    $("medCaseName").value = caseName(row);
    $("medRegion").value = caseRegion(row);
    $("medAddress").value = caseAddress(row);
    if(!$("medBeneficiaryName").value) $("medBeneficiaryName").value = caseName(row);
    if(!$("medPhone").value) $("medPhone").value = casePhone(row);
    if(!$("medNationalId").value) $("medNationalId").value = caseNationalId(row);
    if(!$("medAge").value) $("medAge").value = caseAge(row);
    if(row.__detailedResearch && !$("medSource").value) $("medSource").value = row.researchCode || "بحث حالة تفصيلي";
    if(!$("medRelation").value) $("medRelation").value = "نفس الشخص";
  }
  function toggleOtherService(){
    const checked = Array.from(document.querySelectorAll('input[name="serviceTypes"]:checked')).map(x=>x.value);
    const wrap = $("medOtherWrap");
    if(wrap) wrap.style.display = checked.includes("أخرى") ? "grid" : "none";
  }
  function val(id){ return String($(id)?.value || "").trim(); }
  function checkedValues(name){ return Array.from(document.querySelectorAll('input[name="'+name+'"]:checked')).map(x=>x.value); }
  function saveForm(){
    const form = $("medForm"); if(!form) return;
    const editing = !!form.dataset.id;
    const approvalOnly = form.dataset.approvalOnly === "1";
    if(editing && !approvalOnly && !medicalPermission("canEditMedical")) return denyMedical("ليس لديك صلاحية تعديل الطلب الطبي");
    if(editing && approvalOnly && !medicalPermission("canApproveMedical")) return denyMedical("ليس لديك صلاحية اعتماد الطلب الطبي");
    if(!editing && !medicalPermission("canAddMedical")) return denyMedical("ليس لديك صلاحية إضافة طلب طبي");
    const serviceTypes = checkedValues("serviceTypes");
    if(!val("medBeneficiaryName")){ toast("اكتب اسم متلقي الخدمة","error"); return; }
    if(!serviceTypes.length){ toast("اختر نوع خدمة واحد على الأقل","error"); return; }
    const linkedMode = val("medRequestMode") === "linked";
    if(linkedMode && !val("medLinkedCase")){ toast("اختر الحالة الاجتماعية المرتبطة أو غيّر نوع الطلب إلى مستقل","error"); return; }
    const row = linkedMode ? findCaseByKey(val("medLinkedCase")) : null;
    const files = $("medAttachmentFile")?.files ? Array.from($("medAttachmentFile").files).map(f => `${val("medAttachmentType")}: ${f.name} (${Math.round(f.size/1024)}KB)`) : [];
    const existingAttachments = val("medAttachments").split(/\n+/).map(x=>x.trim()).filter(Boolean);
    const previous = form.dataset.id ? (readStore().find(x => x.id === form.dataset.id) || {}) : {};
    const saved = upsert({
      id: form.dataset.id || "",
      medicalId: previous.medicalId || previous.id || "",
      requestMode: linkedMode ? "linked" : "independent",
      linkedCaseKey: linkedMode ? val("medLinkedCase") : "",
      caseName: linkedMode ? (val("medCaseName") || caseName(row)) : "",
      caseId: linkedMode ? caseKey(row) : "",
      region: val("medRegion"),
      address: val("medAddress"),
      source: val("medSource"),
      beneficiaryName: val("medBeneficiaryName"),
      relation: val("medRelation"),
      age: val("medAge"),
      gender: val("medGender"),
      phone: val("medPhone"),
      nationalId: val("medNationalId"),
      serviceTypes,
      otherService: val("medOtherService"),
      requestNature: val("medRequestNature"),
      diagnosis: val("medDiagnosis"),
      specialty: val("medSpecialty"),
      priority: val("medPriority"),
      providerName: val("medProviderName"),
      status: val("medStatus"),
      expectedCost: val("medExpectedCost"),
      requestedAmount: val("medRequestedAmount") || val("medExpectedCost"),
      approvedAmount: val("medApprovedAmount"),
      paidAmount: val("medPaidAmount"),
      attachments: existingAttachments.concat(files),
      notes: val("medNotes"),
      createdBy: current().username || current().displayName || ""
    });
    closeForm();
    render();
    toast("تم حفظ الطلب الطبي: " + saved.medicalId, "success");
  }

  function csvCell(v){ return '"' + String(v == null ? "" : v).replace(/"/g,'""') + '"'; }
  function exportCsv(rows, fields){
    const header = fields.map(f => csvCell(f[1])).join(",");
    const lines = rows.map(raw => {
      const x = normalizeRow(raw);
      return fields.map(f => csvCell(x[f[0]])).join(",");
    });
    const blob = new Blob(["\ufeff" + [header].concat(lines).join("\n")], {type:"text/csv;charset=utf-8"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sona3-medical-requests-" + new Date().toISOString().slice(0,10) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function openExportDialog(){
    $("medSaveBtn").style.display = "";
    $("medCancelBtn").textContent = "إلغاء";
    $("medModalTitle").textContent = "تصدير كشف الخدمات الطبية";
    $("medModalBody").innerHTML = `<div class="med-section"><h4>اختر بيانات الكشف</h4><div class="med-export-fields">${EXPORT_FIELDS.map((f,i)=>`<label><input type="checkbox" name="medExportField" value="${i}" checked> ${esc(f[1])}</label>`).join("")}</div><p class="med-help">سيتم تصدير النتائج الظاهرة حاليًا بعد الفلاتر.</p></div>`;
    $("medSaveBtn").textContent = "تصدير CSV";
    $("medSaveBtn").onclick = function(){
      const fields = Array.from(document.querySelectorAll('input[name="medExportField"]:checked')).map(ch => EXPORT_FIELDS[Number(ch.value)]).filter(Boolean);
      exportCsv(filteredRows(), fields.length ? fields : EXPORT_FIELDS);
      $("medSaveBtn").onclick = null; $("medSaveBtn").textContent = "حفظ"; closeForm();
    };
    $("medModal").classList.add("open");
  }
  function printHtml(title, body, options){
    options = options || {};
    const old = document.querySelector(".med-print-root");
    if(old) old.remove();
    const root = document.createElement("div");
    root.className = "med-print-root med-print-v603";
    root.style.display = "none";
    root.innerHTML = `<div class="med-print-document ${esc(options.documentClass || "")}">
      <header class="med-print-header">
        <div class="med-print-brand"><span class="med-print-mark">ص</span><div><h1>${esc(title)}</h1><p>منظومة صناع الحياة لإدارة الحالات والخدمات الطبية</p></div></div>
        <div class="med-print-meta"><strong>تاريخ الطباعة</strong><span>${esc(new Date().toLocaleString("ar-EG"))}</span></div>
      </header>${body}
      <footer class="med-print-footer"><span>تم إنشاء هذه الاستمارة إلكترونيًا من منظومة صناع الحياة</span><span class="med-page-number"></span></footer>
    </div>`;
    document.body.appendChild(root);
    setTimeout(() => window.print(), 150);
  }
  function printField(label, value, wide){
    return `<div class="med-form-field ${wide ? "wide" : ""}"><span class="med-form-label">${esc(label)}</span><strong>${esc(value || "-")}</strong></div>`;
  }
  function printSection(title, icon, body){
    return `<section class="med-form-section"><h2><span>${esc(icon || "")}</span>${esc(title)}</h2><div class="med-form-fields">${body}</div></section>`;
  }
  function printMedicalCase(raw){
    const x = normalizeRow(raw);
    const attachments = Array.isArray(x.attachments) ? x.attachments.filter(Boolean) : [];
    const requestId = x.medicalId || x.id || "-";
    const body = `
      <div class="med-form-summary">
        <div><span>رقم الطلب</span><strong>${esc(requestId)}</strong></div>
        <div><span>حالة الطلب</span><strong>${esc(x.status || "-")}</strong></div>
        <div><span>الأولوية</span><strong>${esc(x.priority || "-")}</strong></div>
        <div><span>طبيعة الطلب</span><strong>${esc(x.requestNature || "-")}</strong></div>
      </div>
      ${printSection("بيانات المستفيد", "01", [
        printField("اسم متلقي الخدمة", x.beneficiaryName, true),
        printField("الحالة الاجتماعية المرتبطة", x.caseName || "طلب مستقل"),
        printField("صلة المستفيد", x.relation),
        printField("السن", x.age),
        printField("النوع", x.gender),
        printField("الهاتف", x.phone),
        printField("الرقم القومي", x.nationalId),
        printField("المنطقة", x.region),
        printField("العنوان", x.address, true)
      ].join("") )}
      ${printSection("بيانات الخدمة والحالة الطبية", "02", [
        printField("نوع الخدمة المطلوبة", x.serviceTypesText, true),
        printField("التخصص", x.specialty),
        printField("الجهة الطبية / مقدم الخدمة", x.providerName),
        printField("التشخيص والحالة الطبية", x.diagnosis, true)
      ].join("") )}
      ${printSection("البيانات المالية", "03", [
        printField("التكلفة المتوقعة", money(x.expectedCost) + " ج.م"),
        printField("المبلغ المطلوب", money(x.requestedAmount) + " ج.م"),
        printField("المبلغ المعتمد", money(x.approvedAmount) + " ج.م"),
        printField("المدفوع", money(x.paidAmount) + " ج.م"),
        printField("المتبقي", money(x.remainingAmount) + " ج.م")
      ].join("") )}
      ${printSection("المرفقات والملاحظات", "04", [
        printField("المرفقات", attachments.length ? attachments.join(" — ") : "لا توجد مرفقات مسجلة", true),
        printField("ملاحظات", x.notes || "لا توجد ملاحظات", true)
      ].join("") )}
      <section class="med-form-signatures"><div><span>إعداد الطلب</span><strong>الاسم / التوقيع</strong></div><div><span>المراجعة الطبية</span><strong>الاسم / التوقيع</strong></div><div><span>الاعتماد</span><strong>الاسم / التوقيع</strong></div></section>`;
    printHtml("استمارة طلب خدمة طبية", body, {documentClass:"medical-request-form"});
  }
  function printMedicalList(rows){
    if(!rows.length){ toast("لا توجد بيانات للتصدير","warning"); return; }
    printHtml("كشف الخدمات الطبية", rows.map(raw => {
      const x = normalizeRow(raw);
      return `<div class="med-print-card"><h2>${esc(x.beneficiaryName || "-")}</h2><p>${esc(x.medicalId || x.id)} - ${esc(x.region || "-")} - ${esc(x.serviceTypesText || "-")} - ${esc(x.status || "-")}</p><p>${esc(x.diagnosis || "")}</p></div>`;
    }).join(""));
  }
  function openMedical(){
    if(!hasMedicalAccess()){
      if(typeof window.showPermissionDenied === "function") window.showPermissionDenied("ليس لديك صلاحية فتح الخدمات الطبية");
      else toast("ليس لديك صلاحية فتح الخدمات الطبية","error");
      return;
    }
    ensureStyles(); ensureSection();
    document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
    $("medical").classList.add("active");
    document.body.classList.remove("home-view", "settings-mode", "distribution-mode");
    refreshList();
    render();
    if(window.SONA3_DETAILED_RESEARCH && typeof window.SONA3_DETAILED_RESEARCH.preloadForMedical === "function"){
      window.SONA3_DETAILED_RESEARCH.preloadForMedical().then(function(){ if(!$("medForm")) render(); }).catch(function(error){
        console.warn("medical detailed research preload failed", error);
      });
    }
    safe(function(){ window.scrollTo({top:0, behavior:"smooth"}); });
  }
  function boot(){
    ensureStyles(); ensureSection(); patchNavigation();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.openMedicalServices = openMedical;
  window.SONA3_MEDICAL_PERMISSION_V607 = Object.freeze({has:medicalPermission, refresh:render});
})();

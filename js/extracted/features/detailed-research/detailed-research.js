/* Sona3 v537 - Detailed case research.
   Supabase-only fixed form. No Developer Center schema, no localStorage fallback. */
(function(){
  "use strict";
  if(window.__SONA3_DETAILED_RESEARCH_V537__) return;
  window.__SONA3_DETAILED_RESEARCH_V537__ = true;

  var CONFIG = window.SONA3_CONFIG || {};
  var SUPABASE_URL = CONFIG.supabaseUrl || "";
  var ANON_KEY = CONFIG.supabaseAnonKey || "";
  var SESSION_KEY = "sona3_v067_supabase_session";
  var TABLE = "detailed_case_researches";
  var IMAGE_TABLE = "detailed_research_images";
  var R2_WORKER_URL = String(CONFIG.r2WorkerUrl || "").replace(/\/+$/, "");
  var MEDICAL_KEY_PREFIX = "DRSEARCH:";
  var rowsCache = [];
  var regionRecords = [];
  var currentMode = "list";
  var editingId = "";
  var currentResearchImages = {front:null, back:null};
  var removedResearchImageSides = new Set();
  var DETAILS_LAYER_KEY = "detailed-research-details";
  var activeDetailsId = "";
  var activeDetailsSnapshot = null;
  var familyMembersDraft = [];
  var chronicPatientsDraft = [];
  var collectionEditorState = {type:"", index:-1};
  var medicalDrafts = [];
  var existingLinkedMedicalRows = [];
  var medicalEditorState = {mode:"draft", index:-1, research:null, files:[]};
  var activeDetailsResearchRow = null;

  var EDUCATION = ["أمي","يقرأ ويكتب","ابتدائي","إعدادي","دبلوم","جامعي","أخرى"];
  var MARITAL = ["أعزب","متزوج","مطلق","أرمل","منفصل"];
  var ASSETS = ["أرض","محل","مواشي","أخرى"];
  var UTILITIES = ["كهرباء","مياه","صرف صحي"];
  var MEDICAL_SERVICE_TYPES = ["عملية","علاج","كشف","تحاليل","أشعة","جهاز طبي","علاج طبيعي","أخرى"];
  var MEDICAL_REQUEST_NATURES = ["تنفيذ مرة واحدة","متابعة شهرية / علاج شهري","متابعة مؤقتة"];
  var MEDICAL_PRIORITIES = ["عادي","مهم","عاجل","طارئ"];
  var MEDICAL_ATTACHMENT_TYPES = ["مرفق طبي","تقرير طبي","روشتة","أشعة","تحاليل","عرض سعر","إيصال دفع","بطاقة / إثبات","أخرى"];

  function safe(fn, fallback){ try{return fn();}catch(_){return fallback;} }
  function $(id){ return document.getElementById(id); }
  function esc(value){
    return String(value == null ? "" : value).replace(/[&<>"']/g, function(ch){
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch];
    });
  }
  function val(id){ return String($(id) && $(id).value || "").trim(); }
  function setVal(id, value){ if($(id)) $(id).value = value == null ? "" : String(value); }
  function checked(name){
    return Array.from(document.querySelectorAll('input[name="'+name+'"]:checked')).map(function(input){ return input.value; });
  }
  function setChecked(name, values){
    values = Array.isArray(values) ? values : [];
    document.querySelectorAll('input[name="'+name+'"]').forEach(function(input){
      input.checked = values.indexOf(input.value) !== -1;
    });
  }
  function session(){ return safe(function(){return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null");}, null); }
  function token(){ var s = session(); return s && s.access_token || ""; }
  function userId(){
    var s = session();
    return s && s.user && s.user.id || safe(function(){ return window.currentUser && (currentUser.id || currentUser.userId); }, null);
  }
  function can(permission){
    if(typeof window.userHasPermission === "function") return window.userHasPermission(permission);
    return true;
  }
  function toast(message, type, ms){
    if(typeof window.showToast === "function") window.showToast(message, type || "info", ms || 3500);
    else alert(message);
  }
  function headers(prefer){
    var out = {
      apikey: ANON_KEY,
      Authorization: "Bearer " + (token() || ANON_KEY),
      "Content-Type": "application/json"
    };
    if(prefer) out.Prefer = prefer;
    return out;
  }
  async function request(path, options){
    if(!SUPABASE_URL || !ANON_KEY) throw new Error("إعدادات Supabase غير مكتملة.");
    var response = await fetch(SUPABASE_URL + path, options || {headers:headers()});
    var text = await response.text();
    var data = null;
    if(text){ try{ data = JSON.parse(text); }catch(_){ data = text; } }
    if(!response.ok){
      var message = data && (data.message || data.error_description || data.error) || "تعذر الاتصال بقاعدة البيانات.";
      var error = new Error(message);
      error.status = response.status;
      error.code = data && data.code || "";
      throw error;
    }
    return data;
  }
  function describeError(error){
    if(error && (error.code === "42P01" || error.code === "PGRST205" || /schema cache|does not exist/i.test(error.message || ""))){
      return "جدول بحث الحالة التفصيلي غير موجود. شغّل Migration المرفقة في Supabase ثم أعد المحاولة.";
    }
    if(error && (error.status === 401 || error.status === 403 || error.code === "42501")){
      return "الصلاحيات لا تسمح بتنفيذ العملية. راجع RLS وصلاحيات المستخدم.";
    }
    return error && error.message || "حدث خطأ غير معروف.";
  }

  function normalizePhone(value){ return String(value || "").replace(/[^\d+]/g, ""); }
  function normalizeEducation(value){ return String(value || "") === "ثانوي" ? "دبلوم" : String(value || ""); }
  function calculateAgeFromNationalId(value){
    var n = String(value || "").replace(/\D+/g, "");
    if(!n) return {age:null, valid:true, message:""};
    if(n.length !== 14) return {age:null, valid:false, message:"الرقم القومي يجب أن يكون 14 رقمًا."};
    var first = n.charAt(0);
    var century = first === "2" ? 1900 : first === "3" ? 2000 : null;
    if(!century) return {age:null, valid:false, message:"قرن الميلاد في الرقم القومي غير صالح."};
    var yy = Number(n.slice(1,3));
    var mm = Number(n.slice(3,5));
    var dd = Number(n.slice(5,7));
    var birth = new Date(century + yy, mm - 1, dd);
    if(mm < 1 || mm > 12 || dd < 1 || dd > 31 || birth.getMonth() !== mm - 1 || birth.getDate() !== dd){
      return {age:null, valid:false, message:"تاريخ الميلاد داخل الرقم القومي غير صالح."};
    }
    var now = new Date();
    if(birth > now) return {age:null, valid:false, message:"تاريخ الميلاد في المستقبل."};
    var age = now.getFullYear() - birth.getFullYear();
    var beforeBirthday = now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
    if(beforeBirthday) age -= 1;
    if(age < 0 || age > 130) return {age:null, valid:false, message:"العمر المحسوب غير منطقي."};
    return {age:age, valid:true, message:""};
  }
  function fmtDate(value){ return value ? new Date(value).toLocaleString("ar-EG") : "-"; }
  function detailedResearchFileName(type, subject, extension){
    return window.SONA3_FILE_NAMES.build(["البحث التفصيلي",type,subject],extension);
  }
  function normalizeDetailedSearchText(value){
    return String(value == null ? "" : value).trim().toLowerCase()
      .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
      .replace(/[\u064B-\u065F\u0670]/g,"")
      .replace(/\s+/g," ");
  }
  function numberOrNull(value){
    var text = String(value == null ? "" : value).replace(/[^\d.-]/g, "");
    if(!text) return null;
    var n = Number(text);
    return Number.isFinite(n) ? n : null;
  }
  function arabicValue(value, emptyValue){
    var empty = emptyValue === undefined ? "-" : emptyValue;
    if(value === null || value === undefined || value === "") return empty;
    if(value === true) return "نعم";
    if(value === false) return "لا";
    if(Array.isArray(value)){
      var items = value.map(function(item){ return arabicValue(item, ""); }).filter(Boolean);
      return items.length ? items.join("، ") : empty;
    }
    var text = String(value).trim();
    if(!text) return empty;
    var normalized = text.toLowerCase();
    if(["yes","true"].indexOf(normalized) !== -1) return "نعم";
    if(["no","false"].indexOf(normalized) !== -1) return "لا";
    if(["unknown","undefined","null","n/a","na"].indexOf(normalized) !== -1) return "غير محدد";
    return text;
  }
  function yesNo(value){ return arabicValue(value, "-"); }
  function hasDisplayValue(value){
    if(value === null || value === undefined || value === "") return false;
    if(Array.isArray(value)) return value.some(hasDisplayValue);
    if(typeof value === "object") return Object.keys(value).some(function(key){ return hasDisplayValue(value[key]); });
    return String(value).trim() !== "";
  }
  function normalizeRegionName(value){ return String(value || "").trim(); }
  function regionNameOf(row){
    return normalizeRegionName(row && (row.region_name || row.region || row.village_region || ""));
  }
  function regionIdForName(name){
    var clean = normalizeRegionName(name).toLowerCase();
    if(!clean) return null;
    var found = regionRecords.find(function(region){ return normalizeRegionName(region.name).toLowerCase() === clean; });
    return found && found.id || null;
  }
  function regionOptions(selected){
    selected = normalizeRegionName(selected);
    var options = ['<option value="">اختر المنطقة</option>'];
    regionRecords.forEach(function(region){
      var name = normalizeRegionName(region.name);
      if(!name) return;
      options.push('<option value="'+esc(name)+'" '+(name === selected ? "selected" : "")+'>'+esc(name)+'</option>');
    });
    return options.join("");
  }
  async function ensureRegionRecords(){
    if(regionRecords.length) return regionRecords;
    try{
      var rows = await request("/rest/v1/regions?select=id,name&deleted_at=is.null&is_active=eq.true&order=name.asc", {headers:headers()});
      regionRecords = (rows || []).filter(function(row){ return row && row.id && row.name; });
      window.__SONA3_REGION_RECORDS__ = regionRecords.slice();
    }catch(error){
      console.warn("detailed research region records skipped", error && error.message || error);
      var names = Array.isArray(window.cachedRegions) ? window.cachedRegions : (Array.isArray(window.regions) ? window.regions : []);
      regionRecords = names.map(function(name){ return {id:null, name:name}; }).filter(function(row){ return normalizeRegionName(row.name); });
    }
    return regionRecords;
  }

  function optionList(values, selected){
    return values.map(function(value){
      return '<option value="'+esc(value)+'" '+(String(value) === String(selected || "") ? "selected" : "")+'>'+esc(value)+'</option>';
    }).join("");
  }
  function checks(name, values, selected){
    selected = Array.isArray(selected) ? selected : [];
    return values.map(function(value){
      return '<label class="dr-check"><input type="checkbox" name="'+esc(name)+'" value="'+esc(value)+'" '+(selected.indexOf(value) !== -1 ? "checked" : "")+'> <span>'+esc(value)+'</span></label>';
    }).join("");
  }

  function ensureStyles(){
    if($("detailedResearchStyles")) return;
    var s = document.createElement("style");
    s.id = "detailedResearchStyles";
    s.textContent = [
      "#detailedResearch{display:none}.tab-content#detailedResearch.active{display:block}",
      ".dr-page{direction:rtl;padding:8px 0 32px}.dr-hero{border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:14px;margin-bottom:12px}.dr-hero h2{margin:0;color:#111827}.dr-hero p{margin:5px 0 0;color:#64748b;font-weight:800}",
      ".dr-toolbar,.dr-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}.dr-toolbar input{flex:1;min-width:230px;border:1px solid #cbd5e1;border-radius:8px;padding:11px;font-family:inherit;font-weight:800}",
      ".dr-btn{border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#111827;min-height:39px;padding:0 12px;font-family:inherit;font-weight:900;cursor:pointer}.dr-btn.primary{background:#0f766e;color:#fff;border-color:#0f766e}.dr-btn.danger{background:#fee2e2;color:#991b1b;border-color:#fecaca}.dr-btn.dark{background:#111827;color:#fff;border-color:#111827}.dr-btn:disabled{opacity:.55;cursor:not-allowed}",
      ".dr-table-wrap{background:#fff;border:1px solid #cbd5e1;border-radius:10px;overflow:auto}.dr-table{width:100%;border-collapse:collapse;min-width:900px}.dr-table th,.dr-table td{border-bottom:1px solid #e5e7eb;padding:9px;text-align:right;vertical-align:top}.dr-table th{background:#f1f5f9;color:#111827}.dr-empty{border:1px dashed #cbd5e1;background:#fff;border-radius:10px;padding:22px;text-align:center;color:#64748b;font-weight:900}",
      ".dr-form{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px}.dr-form-section{border:1px solid #d1d5db;border-radius:8px;margin:0 0 12px;overflow:hidden}.dr-section-title{background:#111827;color:#fff;padding:8px 10px;font-weight:900}.dr-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px}.dr-field{display:grid;gap:6px;font-weight:900;color:#111827}.dr-field input,.dr-field select,.dr-field textarea{border:1px solid #cbd5e1;border-radius:7px;padding:9px;font-family:inherit;font-weight:800}.dr-field textarea{min-height:100px;resize:vertical}.dr-full{grid-column:1/-1}.dr-checks{display:flex;gap:7px;flex-wrap:wrap}.dr-check{display:flex;align-items:center;gap:5px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:999px;padding:7px 10px}",
      ".dr-subtable{width:100%;border-collapse:collapse}.dr-subtable th,.dr-subtable td{border:1px solid #d1d5db;padding:6px}.dr-subtable th{background:#f3f4f6}.dr-subtable input{width:100%;box-sizing:border-box}.dr-warning{color:#b45309;font-weight:900}.dr-status{font-weight:900;color:#64748b;margin-top:8px}",
      ".dr-view{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px}.dr-view-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.dr-view-item{border:1px solid #e5e7eb;border-radius:8px;padding:8px}.dr-view-item strong{display:block;color:#475569;font-size:12px}.dr-story{white-space:pre-wrap;line-height:1.8}",
      ".dr-image-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:12px}.dr-image-field{min-width:0}.dr-image-note{padding:0 12px 12px;color:#64748b;font-weight:800;font-size:13px}.dr-image-status{padding:0 12px 12px;font-weight:900;color:#0f766e}.dr-image-status.error{color:#b91c1c}.dr-view-images{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}.dr-view-image{border:1px solid #dbe3ea;border-radius:10px;background:#f8fafc;padding:10px;min-width:0}.dr-view-image strong{display:block;margin-bottom:8px;color:#334155}.dr-view-image img{display:block;width:100%;max-height:340px;object-fit:contain;border-radius:8px;background:#fff;cursor:zoom-in}.dr-view-image-empty{min-height:140px;display:grid;place-items:center;border:1px dashed #cbd5e1;border-radius:8px;color:#64748b;font-weight:900;background:#fff}",
      ".dr-medical-manager{padding:12px;display:grid;gap:10px}.dr-medical-manager-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.dr-medical-manager-head b{color:#0f766e}.dr-medical-list{display:grid;gap:8px}.dr-medical-item{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid #dbe5ea;border-radius:10px;background:#fbfdff}.dr-medical-item-main{min-width:0;display:grid;gap:4px}.dr-medical-item-main strong{color:#172033}.dr-medical-item-main small{color:#64748b;overflow-wrap:anywhere}.dr-medical-item-actions{display:flex;gap:6px;flex-wrap:wrap}.dr-medical-empty{padding:12px;border:1px dashed #cbd5e1;border-radius:10px;color:#64748b;text-align:center;font-weight:800}.dr-medical-existing-label{font-size:12px;color:#475569;font-weight:900}.dr-medical-add{width:100%;min-height:42px;border:1px dashed #0f766e;border-radius:10px;background:#ecfdf5;color:#0f766e;font-family:inherit;font-weight:900;cursor:pointer}.dr-medical-add:disabled{opacity:.55;cursor:not-allowed}body.dr-medical-editor-open{overflow:hidden}.dr-medical-editor{position:fixed;inset:0;z-index:100080;display:none;direction:rtl}.dr-medical-editor.is-open{display:block}.dr-medical-editor-backdrop{position:absolute;inset:0;background:rgba(15,23,42,.58)}.dr-medical-editor-dialog{position:relative;width:min(760px,calc(100% - 24px));max-height:calc(100dvh - 36px);margin:18px auto;background:#fff;border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(15,23,42,.3)}.dr-medical-editor-dialog>header,.dr-medical-editor-dialog>footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-color:#e2e8f0}.dr-medical-editor-dialog>header{border-bottom:1px solid #e2e8f0}.dr-medical-editor-dialog>footer{border-top:1px solid #e2e8f0;justify-content:flex-end}.dr-medical-editor-dialog header h3{margin:2px 0 0}.dr-medical-editor-dialog header small{color:#64748b;font-weight:800}.dr-medical-editor-close{border:0;background:#f1f5f9;border-radius:50%;width:38px;height:38px;font-size:25px;cursor:pointer}.dr-medical-editor-body{padding:14px;overflow:auto}.dr-medical-editor-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.dr-medical-editor-wide{grid-column:1/-1}.dr-medical-services{display:flex;gap:7px;flex-wrap:wrap}.dr-medical-file-note{padding:8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;color:#64748b;font-size:12px}.dr-medical-files{display:flex;gap:6px;flex-wrap:wrap}.dr-medical-files span{padding:5px 8px;border-radius:999px;background:#eef2ff;color:#3730a3;font-size:11px;font-weight:800}.dr-details-medical-list{display:grid;gap:8px}.dr-details-medical-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px;border:1px solid #dbe5ea;border-radius:10px;background:#fbfdff}.dr-details-medical-item button{border:0;background:transparent;padding:0;text-align:start;cursor:pointer;min-width:0}.dr-details-medical-item button b{display:block;color:#0f5f73}.dr-details-medical-item button small{display:block;color:#64748b;margin-top:3px}.dr-details-medical-item>span{flex:0 0 auto;padding:4px 8px;border-radius:999px;background:#eaf8f5;color:#0f766e;font-size:10px;font-weight:900}.dr-details-medical-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:9px}.dr-details-medical-head h3{margin:0}.dr-details-medical-loading{padding:12px;color:#64748b;text-align:center}.dark-mode .dr-medical-item,.dark-mode .dr-medical-editor-dialog,.dark-mode .dr-details-medical-item{background:#111827;border-color:#334155;color:#e5e7eb}.dark-mode .dr-medical-editor-dialog header,.dark-mode .dr-medical-editor-dialog footer{border-color:#334155}.dark-mode .dr-medical-item-main strong,.dark-mode .dr-details-medical-item button b{color:#e2e8f0}.dark-mode .dr-medical-item-main small,.dark-mode .dr-details-medical-item button small{color:#94a3b8}",
      "@media(max-width:760px){.dr-grid,.dr-view-grid,.dr-image-grid,.dr-view-images,.dr-medical-editor-grid{grid-template-columns:1fr}.dr-toolbar input,.dr-btn{width:100%}.dr-medical-item,.dr-details-medical-item,.dr-medical-manager-head,.dr-details-medical-head{align-items:stretch;flex-direction:column}.dr-medical-item-actions{width:100%}.dr-medical-item-actions .dr-btn{width:auto;flex:1}.dr-medical-editor-dialog{width:calc(100% - 12px);max-height:calc(100dvh - 12px);margin:6px auto;border-radius:12px}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  function ensureSection(){
    if($("detailedResearch")) return;
    var section = document.createElement("section");
    section.className = "tab-content";
    section.id = "detailedResearch";
    section.innerHTML = '<div class="dr-page" id="detailedResearchPage"></div>';
    var medical = $("medical");
    var settings = $("settings");
    var container = $("mainApp") || document.querySelector(".container") || document.body;
    if(medical && medical.parentNode) medical.parentNode.insertBefore(section, medical);
    else if(settings && settings.parentNode) settings.parentNode.insertBefore(section, settings);
    else container.appendChild(section);
  }

  function status(message, type){
    var el = $("drStatus");
    if(el){
      el.textContent = message || "";
      el.className = "dr-status " + (type || "");
    }
  }

  function detailedSearchFields(includeRegion){
    var fields = ["research_code","beneficiary_name","spouse_name","national_id","phone","village_address","marital_status"];
    if(includeRegion !== false) fields.push("region_name");
    return fields;
  }
  function detailedMatchReason(row, query){
    var q = normalizeDetailedSearchText(query);
    if(!q) return "";
    var fields = [
      ["كود البحث",row.research_code],
      ["الاسم",row.beneficiary_name],
      ["اسم الزوج/الزوجة",row.spouse_name],
      ["الرقم القومي",row.national_id],
      ["رقم الموبايل",row.phone],
      ["المنطقة",regionNameOf(row)],
      ["العنوان",row.village_address],
      ["الحالة الاجتماعية",row.marital_status]
    ];
    for(var i=0;i<fields.length;i++){
      if(normalizeDetailedSearchText(fields[i][1]).includes(q)) return "مطابقة بـ " + fields[i][0];
    }
    return "";
  }
  function detailedSearchPath(query, select, limit, offset, includeRegion){
    var q = String(query || "").trim();
    var base = "/rest/v1/" + TABLE + "?select=" + encodeURIComponent(select || "*") + "&deleted_at=is.null";
    if(q){
      var like = encodeURIComponent("*" + q + "*");
      var fields = detailedSearchFields(includeRegion);
      base += "&or=(" + fields.map(function(field){return field+".ilike."+like;}).join(",") + ")";
    }
    base += "&order=created_at.desc&limit=" + Math.max(1,Number(limit)||200);
    if(offset) base += "&offset=" + Math.max(0,Number(offset)||0);
    return base;
  }
  async function fetchDetailedRows(query, select, limit, offset){
    try{
      return await request(detailedSearchPath(query,select,limit,offset,true),{headers:headers()});
    }catch(error){
      if(!/region_name|column/i.test(String(error&&error.message||""))) throw error;
      return await request(detailedSearchPath(query,select,limit,offset,false),{headers:headers()});
    }
  }
  async function listRows(query){
    await ensureRegionRecords();
    var q = String(query || "").trim();
    rowsCache = await fetchDetailedRows(q,"*",200,0);
    rowsCache.forEach(function(row){ row.__matchReason = detailedMatchReason(row,q); });
    return rowsCache;
  }
  async function searchRowsForMain(query, options){
    if(!can("canDetailedSearch")){
      return {rows:[], total:0, hidden:true, reason:"permission"};
    }

    var q = String(query || "").trim();
    if(q.length < 3){
      return {rows:[], total:0, minQuery:true};
    }

    options = options || {};
    var limit = Math.max(1, Math.min(Number(options.limit) || 50, 100));
    var select = "id,research_code,beneficiary_name,spouse_name,national_id,phone,region_name,village_address,marital_status,created_at";
    var rows = await fetchDetailedRows(q,select,limit,0);
    rows = Array.isArray(rows) ? rows : [];
    rows.forEach(function(row){ row.__matchReason = detailedMatchReason(row,q); });
    return {
      rows:rows,
      total:rows.length,
      limited:rows.length >= limit,
      limit:limit
    };
  }
  async function loadOne(id){
    var rows = await request("/rest/v1/" + TABLE + "?select=*&id=eq." + encodeURIComponent(id) + "&limit=1", {headers:headers()});
    return rows && rows[0] || null;
  }
  async function generateCode(){
    try{
      var result = await request("/rest/v1/rpc/generate_detailed_research_code", {method:"POST", headers:headers(), body:"{}"});
      if(typeof result === "string") return result;
      if(result && result.research_code) return result.research_code;
    }catch(error){
      console.warn("research code rpc fallback", error);
    }
    var d = new Date();
    var day = d.toISOString().slice(0,10).replace(/-/g,"");
    return "DR-" + day + "-" + String(Date.now()).slice(-6);
  }

  function renderListSkeleton(){
    currentMode = "list";
    ensureStyles(); ensureSection();
    $("detailedResearchPage").innerHTML = [
      '<section class="dr-search-card">',
      '<div class="dr-hero"><h2>بحث حالة تفصيلي</h2><p>استمارة رسمية متكاملة للبحث الاجتماعي</p></div>',
      '<div class="dr-toolbar">',
      '<input id="drSearch" autocomplete="off" placeholder="بحث بالكود أو الاسم أو اسم الزوج/الزوجة أو الرقم القومي أو الموبايل أو المنطقة أو العنوان أو الحالة الاجتماعية">',
      '<button class="dr-btn primary" id="drSearchBtn">بحث</button>',
      '<button class="dr-btn" id="drRefreshBtn">تحديث</button>',
      '<div class="dr-export-control"><select id="drExportFormat" aria-label="صيغة التنزيل"><option value="xls">Excel</option><option value="csv">CSV</option></select><button class="dr-btn" id="drExportBtn">تنزيل</button></div>',
      '<button class="dr-btn dark" id="drAddBtn">إضافة بحث جديد</button>',
      '</div>',
      '</section>',
      '<div id="drStatus" class="dr-status"></div>',
      '<div id="drResults"></div>'
    ].join("");
    $("drSearchBtn").addEventListener("click", refreshList);
    $("drRefreshBtn").addEventListener("click", function(){ setVal("drSearch", ""); refreshList(); });
    $("drSearch").addEventListener("keydown", function(e){ if(e.key === "Enter") refreshList(); });
    $("drExportBtn").addEventListener("click", exportDetailedResearchReference);
    $("drAddBtn").addEventListener("click", function(){ if(can("canAdd")) openForm(); else toast("ليس لديك صلاحية إضافة بحث", "warning"); });
  }
  async function refreshList(){
    var results = $("drResults");
    if(results) results.innerHTML = '<div class="dr-empty">جاري تحميل الأبحاث...</div>';
    status("");
    try{
      var rows = await listRows(val("drSearch"));
      renderResults(rows);
      status("عدد النتائج: " + rows.length, "success");
    }catch(error){
      var message = describeError(error);
      if(results) results.innerHTML = '<div class="dr-empty">'+esc(message)+'</div>';
      status("");
    }
  }
  function renderResults(rows){
    var host = $("drResults");
    if(!host) return;
    if(!rows.length){
      host.innerHTML = '<div class="dr-empty">لا توجد أبحاث مطابقة.</div>';
      return;
    }
    host.innerHTML = '<div class="dr-table-wrap"><table class="dr-table"><thead><tr><th>كود البحث</th><th>الاسم</th><th>الرقم القومي</th><th>الموبايل</th><th>المنطقة</th><th>القرية / العنوان</th><th>تاريخ الإنشاء</th><th>إجراءات</th></tr></thead><tbody>' +
      rows.map(function(row){
        return '<tr><td><strong>'+esc(row.research_code)+'</strong></td><td>'+esc(row.beneficiary_name)+(row.__matchReason ? '<span class="dr-match-reason">'+esc(row.__matchReason)+'</span>' : '')+'</td><td>'+esc(row.national_id || "-")+'</td><td>'+esc(row.phone || "-")+'</td><td>'+esc(regionNameOf(row) || "-")+'</td><td>'+esc(row.village_address || "-")+'</td><td>'+esc(fmtDate(row.created_at))+'</td><td><div class="dr-actions">'+
          '<button class="dr-btn" data-dr-view="'+esc(row.id)+'">عرض</button>'+
          '<button class="dr-btn" data-dr-edit="'+esc(row.id)+'">تعديل</button>'+
          '<button class="dr-btn" data-dr-print="'+esc(row.id)+'">طباعة PDF</button>'+
          '<button class="dr-btn primary" data-dr-medical="'+esc(row.id)+'">إضافة خدمة طبية</button>'+
          '<button class="dr-btn danger" data-dr-delete="'+esc(row.id)+'">حذف</button>'+
          '</div></td></tr>';
      }).join("") + '</tbody></table></div>';
    bindResultActions(host);
  }
  function findCached(id){ return rowsCache.find(function(row){ return String(row.id) === String(id); }) || null; }
  function bindResultActions(host){
    host.querySelectorAll("[data-dr-view]").forEach(function(btn){ btn.addEventListener("click", function(){ openView(btn.getAttribute("data-dr-view")); }); });
    host.querySelectorAll("[data-dr-edit]").forEach(function(btn){ btn.addEventListener("click", function(){ openForm(btn.getAttribute("data-dr-edit")); }); });
    host.querySelectorAll("[data-dr-print]").forEach(function(btn){
      btn.addEventListener("click", function(){
        if(!can("canExportPDF")){ toast("ليس لديك صلاحية تصدير PDF", "warning"); return; }
        var printWindow = openPrintShell();
        if(printWindow) printById(btn.getAttribute("data-dr-print"), printWindow);
      });
    });
    host.querySelectorAll("[data-dr-medical]").forEach(function(btn){ btn.addEventListener("click", function(){ addMedicalById(btn.getAttribute("data-dr-medical")); }); });
    host.querySelectorAll("[data-dr-delete]").forEach(function(btn){ btn.addEventListener("click", function(){ deleteById(btn.getAttribute("data-dr-delete")); }); });
  }

  function section(title, html){
    return '<section class="dr-form-section"><div class="dr-section-title">'+esc(title)+'</div>'+html+'</section>';
  }
  function collectionConfig(name){
    if(name === "family"){
      return {
        title:"فرد من العائلة",
        addLabel:"+ إضافة فرد من العائلة",
        emptyLabel:"لم تتم إضافة أفراد للعائلة بعد.",
        requiredKey:"name",
        fields:[
          {key:"name", label:"الاسم", required:true},
          {key:"relation", label:"الصلة"},
          {key:"age", label:"السن", inputmode:"numeric"},
          {key:"education", label:"التعليم", type:"select", options:EDUCATION},
          {key:"health_note", label:"الحالة الصحية / ملاحظة", type:"textarea"}
        ]
      };
    }
    return {
      title:"حالة مرضية",
      addLabel:"+ إضافة حالة مرضية",
      emptyLabel:"لم تتم إضافة حالات مرضية بعد.",
      requiredKey:"patient_name",
      fields:[
        {key:"patient_name", label:"اسم المريض", required:true},
        {key:"disease_details", label:"تفاصيل المرض", type:"textarea"},
        {key:"treatment_cost", label:"تكلفة العلاج", inputmode:"decimal"}
      ]
    };
  }
  function collectionRows(name){ return name === "family" ? familyMembersDraft : chronicPatientsDraft; }
  function setCollectionRows(name, rows){
    rows = Array.isArray(rows) ? rows : [];
    var config = collectionConfig(name);
    var clean = rows.map(function(row){
      var item = {};
      config.fields.forEach(function(field){
        var value = row && row[field.key] != null ? String(row[field.key]).trim() : "";
        if(name === "family" && field.key === "education") value = normalizeEducation(value);
        item[field.key] = value;
      });
      return item;
    }).filter(function(row){
      return config.fields.some(function(field){ return String(row[field.key] || "").trim(); });
    });
    if(name === "family") familyMembersDraft = clean;
    else chronicPatientsDraft = clean;
  }
  function collectionMeta(parts){
    parts = parts.filter(function(value){ return String(value || "").trim(); });
    return parts.length ? '<div class="dr-entry-meta">'+parts.map(function(value){ return '<span>'+esc(value)+'</span>'; }).join("")+'</div>' : "";
  }
  function collectionItemsHtml(name){
    var rows = collectionRows(name);
    var config = collectionConfig(name);
    if(!rows.length) return '<div class="dr-entry-empty">'+esc(config.emptyLabel)+'</div>';
    return rows.map(function(row, index){
      var title = name === "family" ? (row.name || "فرد بدون اسم") : (row.patient_name || "حالة مرضية");
      var meta = name === "family"
        ? collectionMeta([row.relation, row.age ? "السن: "+row.age : "", row.education, row.health_note])
        : collectionMeta([row.disease_details, row.treatment_cost ? "تكلفة العلاج: "+row.treatment_cost : ""]);
      return '<article class="dr-entry-item"><div class="dr-entry-main"><strong>'+esc(title)+'</strong>'+meta+'</div><div class="dr-entry-actions"><button type="button" class="dr-btn" data-dr-edit-entry="'+esc(name)+'" data-dr-entry-index="'+index+'">تعديل</button><button type="button" class="dr-btn danger" data-dr-delete-entry="'+esc(name)+'" data-dr-entry-index="'+index+'">حذف</button></div></article>';
    }).join("");
  }
  function collectionListHtml(name){
    var config = collectionConfig(name);
    return '<div class="dr-entry-manager" data-dr-entry-manager="'+esc(name)+'"><div class="dr-entry-list" id="drEntryList-'+esc(name)+'">'+collectionItemsHtml(name)+'</div><button type="button" class="dr-entry-add" data-dr-add-entry="'+esc(name)+'">'+esc(config.addLabel)+'</button></div>';
  }
  function renderCollectionList(name){
    var host = $("drEntryList-" + name);
    if(host) host.innerHTML = collectionItemsHtml(name);
  }
  function collectionFieldHtml(field, value){
    value = value == null ? "" : String(value);
    var required = field.required ? ' <b aria-hidden="true">*</b>' : "";
    if(field.type === "select"){
      return '<label class="dr-field dr-entry-editor-field"><span>'+esc(field.label)+required+'</span><select data-dr-entry-field="'+esc(field.key)+'"><option value="">اختر</option>'+optionList(field.options || [], normalizeEducation(value))+'</select></label>';
    }
    if(field.type === "textarea"){
      return '<label class="dr-field dr-entry-editor-field dr-entry-editor-wide"><span>'+esc(field.label)+required+'</span><textarea data-dr-entry-field="'+esc(field.key)+'">'+esc(value)+'</textarea></label>';
    }
    return '<label class="dr-field dr-entry-editor-field"><span>'+esc(field.label)+required+'</span><input data-dr-entry-field="'+esc(field.key)+'" '+(field.inputmode ? 'inputmode="'+esc(field.inputmode)+'" ' : '')+'value="'+esc(value)+'"></label>';
  }
  function ensureCollectionEditor(){
    var modal = $("drCollectionEditor");
    if(modal) return modal;
    modal = document.createElement("div");
    modal.id = "drCollectionEditor";
    modal.className = "dr-entry-editor";
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = '<div class="dr-entry-editor-backdrop" data-dr-close-entry-editor></div><div class="dr-entry-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="drCollectionEditorTitle"><header><div><small>بحث الحالة التفصيلي</small><h3 id="drCollectionEditorTitle">إضافة بيانات</h3></div><button type="button" class="dr-entry-editor-close" data-dr-close-entry-editor aria-label="إغلاق">×</button></header><div id="drCollectionEditorBody" class="dr-entry-editor-body"></div><footer><button type="button" class="dr-btn" data-dr-close-entry-editor>إلغاء</button><button type="button" class="dr-btn primary" id="drCollectionEditorSave">حفظ</button></footer></div>';
    document.body.appendChild(modal);
    modal.querySelectorAll("[data-dr-close-entry-editor]").forEach(function(button){ button.addEventListener("click", closeCollectionEditor); });
    $("drCollectionEditorSave").addEventListener("click", saveCollectionEditor);
    document.addEventListener("keydown", function(event){ if(event.key === "Escape" && modal.classList.contains("is-open")) closeCollectionEditor(); });
    return modal;
  }
  function openCollectionEditor(name, index){
    var config = collectionConfig(name);
    var rows = collectionRows(name);
    var row = Number.isInteger(index) && index >= 0 ? (rows[index] || {}) : {};
    collectionEditorState = {type:name, index:Number.isInteger(index) ? index : -1};
    var modal = ensureCollectionEditor();
    $("drCollectionEditorTitle").textContent = (collectionEditorState.index >= 0 ? "تعديل " : "إضافة ") + config.title;
    $("drCollectionEditorBody").innerHTML = '<div class="dr-entry-editor-grid">'+config.fields.map(function(field){ return collectionFieldHtml(field, row[field.key]); }).join("")+'</div>';
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("dr-entry-editor-open");
    var first = modal.querySelector("[data-dr-entry-field]");
    if(first) setTimeout(function(){ first.focus(); }, 0);
  }
  function closeCollectionEditor(){
    var modal = $("drCollectionEditor");
    if(modal){ modal.classList.remove("is-open"); modal.setAttribute("aria-hidden", "true"); }
    document.body.classList.remove("dr-entry-editor-open");
    collectionEditorState = {type:"", index:-1};
  }
  function saveCollectionEditor(){
    var name = collectionEditorState.type;
    if(!name) return;
    var config = collectionConfig(name);
    var modal = $("drCollectionEditor");
    var item = {};
    config.fields.forEach(function(field){
      var input = modal && modal.querySelector('[data-dr-entry-field="'+field.key+'"]');
      var value = String(input && input.value || "").trim();
      if(name === "family" && field.key === "education") value = normalizeEducation(value);
      item[field.key] = value;
    });
    if(!item[config.requiredKey]){
      toast(config.requiredKey === "name" ? "اسم فرد العائلة مطلوب" : "اسم المريض مطلوب", "warning");
      var requiredInput = modal && modal.querySelector('[data-dr-entry-field="'+config.requiredKey+'"]');
      if(requiredInput) requiredInput.focus();
      return;
    }
    var rows = collectionRows(name).slice();
    if(collectionEditorState.index >= 0) rows[collectionEditorState.index] = item;
    else rows.push(item);
    setCollectionRows(name, rows);
    renderCollectionList(name);
    closeCollectionEditor();
  }
  function collectionActionHandler(event){
    var add = event.target && event.target.closest && event.target.closest("[data-dr-add-entry]");
    if(add){ openCollectionEditor(add.getAttribute("data-dr-add-entry"), -1); return; }
    var edit = event.target && event.target.closest && event.target.closest("[data-dr-edit-entry]");
    if(edit){ openCollectionEditor(edit.getAttribute("data-dr-edit-entry"), Number(edit.getAttribute("data-dr-entry-index"))); return; }
    var remove = event.target && event.target.closest && event.target.closest("[data-dr-delete-entry]");
    if(remove){
      var name = remove.getAttribute("data-dr-delete-entry");
      var index = Number(remove.getAttribute("data-dr-entry-index"));
      if(!Number.isInteger(index) || index < 0) return;
      if(!confirm(name === "family" ? "حذف فرد العائلة المحدد؟" : "حذف الحالة المرضية المحددة؟")) return;
      var rows = collectionRows(name).slice();
      rows.splice(index, 1);
      setCollectionRows(name, rows);
      renderCollectionList(name);
    }
  }

  function medicalBridge(){ return window.SONA3_V085_MEDICAL || null; }
  function medicalUi(){ return window.SONA3_V616_MEDICAL || window.SONA3_V615_MEDICAL || window.SONA3_V614_MEDICAL || null; }
  function medicalServiceLabel(row){
    var values = (Array.isArray(row && row.serviceTypes) ? row.serviceTypes : []).slice();
    if(row && row.otherService && values.indexOf(row.otherService) === -1) values.push(row.otherService);
    return values.filter(Boolean).join("، ") || "خدمة طبية غير محددة";
  }
  function medicalResearchSnapshot(){
    return {
      id:editingId || "",
      research_code:val("drResearchCode") === "يتولد تلقائيًا عند الحفظ" ? "" : val("drResearchCode"),
      beneficiary_name:val("drName"),
      national_id:val("drNationalId"),
      calculated_age:val("drAge"),
      phone:val("drPhone"),
      region_name:val("drRegion"),
      village_address:val("drAddress"),
      spouse_name:val("drSpouseName"),
      family_members:familyMembersDraft.slice()
    };
  }
  function medicalBeneficiaryOptions(research){
    research = research || medicalResearchSnapshot();
    var options = [];
    var selfName = String(research.beneficiary_name || research.name || "").trim();
    options.push({key:"self",name:selfName,relation:"نفس الشخص",age:research.calculated_age == null ? "" : research.calculated_age,phone:research.phone || "",nationalId:research.national_id || ""});
    var spouse = String(research.spouse_name || "").trim();
    if(spouse) options.push({key:"spouse",name:spouse,relation:"زوج/زوجة",age:"",phone:"",nationalId:""});
    var family = Array.isArray(research.family_members) ? research.family_members : familyMembersDraft;
    family.forEach(function(member,index){
      if(!member || !String(member.name || "").trim()) return;
      options.push({key:"family:"+index,name:String(member.name||"").trim(),relation:String(member.relation||"فرد من العائلة").trim(),age:member.age||"",phone:"",nationalId:""});
    });
    options.push({key:"other",name:"",relation:"",age:"",phone:"",nationalId:""});
    return options;
  }
  function medicalBeneficiaryOptionsHtml(options, selected){
    return options.map(function(item){
      var label = item.key === "self" ? "صاحب البحث — "+(item.name||"اكتب الاسم في البيانات الأساسية") : item.key === "other" ? "مستفيد آخر مرتبط بالحالة" : (item.name||"بدون اسم")+(item.relation?" — "+item.relation:"");
      return '<option value="'+esc(item.key)+'" '+(String(item.key)===String(selected||"")?"selected":"")+'>'+esc(label)+'</option>';
    }).join("");
  }
  function medicalDraftItemsHtml(){
    if(!medicalDrafts.length) return '<div class="dr-medical-empty">لا توجد خدمات جديدة مضافة داخل هذا البحث.</div>';
    return medicalDrafts.map(function(row,index){
      var meta=[row.relation,medicalServiceLabel(row),row.priority,row.attachments&&row.attachments.length?row.attachments.length.toLocaleString("ar-EG")+" مرفق":""].filter(Boolean).join(" • ");
      return '<article class="dr-medical-item"><div class="dr-medical-item-main"><strong>'+esc(row.beneficiaryName||"بدون اسم")+'</strong><small>'+esc(meta)+'</small></div><div class="dr-medical-item-actions"><button type="button" class="dr-btn" data-dr-edit-medical-draft="'+index+'">تعديل</button><button type="button" class="dr-btn danger" data-dr-delete-medical-draft="'+index+'">حذف</button></div></article>';
    }).join("");
  }
  function existingMedicalItemsHtml(){
    if(!editingId) return "";
    if(!existingLinkedMedicalRows.length) return '<div class="dr-medical-existing-label">لا توجد خدمات طبية محفوظة مسبقًا لهذا البحث.</div>';
    return '<div class="dr-medical-existing-label">الخدمات المحفوظة مسبقًا — '+existingLinkedMedicalRows.length.toLocaleString("ar-EG")+'</div>'+existingLinkedMedicalRows.map(function(row){
      return '<article class="dr-medical-item existing"><div class="dr-medical-item-main"><strong>'+esc(row.beneficiaryName||"بدون اسم")+'</strong><small>'+esc([row.relation,medicalServiceLabel(row),row.status].filter(Boolean).join(" • "))+'</small></div><span>مسجلة بالفعل</span></article>';
    }).join("");
  }
  function medicalManagerHtml(){
    var allowed = can("canAddMedical");
    return '<div class="dr-medical-manager"><div class="dr-medical-manager-head"><div><b>الخدمات الجديدة — <span id="drMedicalDraftCount">'+medicalDrafts.length.toLocaleString("ar-EG")+'</span></b><div class="dr-image-note">اختياري: أضف خدمة أو أكثر وسيتم ربطها تلقائيًا بهذا البحث بعد حفظه.</div></div></div><div class="dr-medical-list" id="drExistingMedicalList">'+existingMedicalItemsHtml()+'</div><div class="dr-medical-list" id="drMedicalDraftList">'+medicalDraftItemsHtml()+'</div>'+(allowed?'<button type="button" class="dr-medical-add" data-dr-add-medical-draft>+ إضافة خدمة طبية</button>':'<div class="dr-medical-empty">ليس لديك صلاحية إضافة خدمات طبية.</div>')+'</div>';
  }
  function renderMedicalManager(){
    var drafts = $("drMedicalDraftList"), existing = $("drExistingMedicalList"), count = $("drMedicalDraftCount");
    if(drafts) drafts.innerHTML = medicalDraftItemsHtml();
    if(existing) existing.innerHTML = existingMedicalItemsHtml();
    if(count) count.textContent = medicalDrafts.length.toLocaleString("ar-EG");
  }
  async function loadExistingMedicalForForm(researchId){
    if(!researchId) return;
    var api = medicalBridge();
    if(!api || typeof api.getByResearchId !== "function") return;
    try{ existingLinkedMedicalRows = await api.getByResearchId(researchId); }
    catch(error){ console.warn("detailed research linked medical load failed", error); existingLinkedMedicalRows = []; }
    renderMedicalManager();
  }
  function medicalEditorField(label, id, value, extra, wide){
    return '<label class="dr-field '+(wide?'dr-medical-editor-wide':'')+'"><span>'+esc(label)+'</span><input id="'+esc(id)+'" '+(extra||"")+' value="'+esc(value==null?"":value)+'"></label>';
  }
  function medicalEditorFilesHtml(){
    var files = Array.isArray(medicalEditorState.files) ? medicalEditorState.files : [];
    return files.length ? '<div class="dr-medical-files">'+files.map(function(file){return '<span>'+esc(file&&file.name||"صورة")+'</span>';}).join("")+'</div>' : '<div class="dr-medical-file-note">لم يتم اختيار مرفقات.</div>';
  }
  function ensureMedicalEditor(){
    var modal = $("drMedicalEditor");
    if(modal) return modal;
    modal = document.createElement("div");
    modal.id = "drMedicalEditor";
    modal.className = "dr-medical-editor";
    modal.setAttribute("aria-hidden","true");
    modal.innerHTML = '<div class="dr-medical-editor-backdrop" data-dr-close-medical-editor></div><div class="dr-medical-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="drMedicalEditorTitle"><header><div><small>خدمة مرتبطة ببحث حالة تفصيلي</small><h3 id="drMedicalEditorTitle">إضافة خدمة طبية</h3></div><button type="button" class="dr-medical-editor-close" data-dr-close-medical-editor aria-label="إغلاق">×</button></header><div class="dr-medical-editor-body" id="drMedicalEditorBody"></div><footer><button type="button" class="dr-btn" data-dr-close-medical-editor>إلغاء</button><button type="button" class="dr-btn primary" id="drMedicalEditorSave">اعتماد الخدمة</button></footer></div>';
    document.body.appendChild(modal);
    modal.querySelectorAll("[data-dr-close-medical-editor]").forEach(function(button){button.addEventListener("click",closeMedicalEditor);});
    $("drMedicalEditorSave").addEventListener("click",saveMedicalEditor);
    document.addEventListener("keydown",function(event){if(event.key==="Escape"&&modal.classList.contains("is-open"))closeMedicalEditor();});
    return modal;
  }
  function renderMedicalEditorFiles(){ var host=$("drMedicalEditorFiles");if(host)host.innerHTML=medicalEditorFilesHtml(); }
  function applyMedicalBeneficiaryChoice(){
    var key=val("drMedBeneficiaryChoice"),item=(medicalEditorState.beneficiaries||[]).find(function(row){return row.key===key;});
    if(!item)return;
    setVal("drMedBeneficiaryName",item.name);setVal("drMedRelation",item.relation);setVal("drMedAge",item.age);setVal("drMedPhone",item.phone);setVal("drMedNationalId",item.nationalId);
  }
  function openMedicalEditor(mode,index,research){
    mode=mode||"draft";index=Number.isInteger(index)?index:-1;
    var draft=index>=0&&medicalDrafts[index]?medicalDrafts[index]:{};
    var context=research||medicalResearchSnapshot(),beneficiaries=medicalBeneficiaryOptions(context);
    var selected=draft.beneficiaryKey||"self";
    medicalEditorState={mode:mode,index:index,research:context,files:(draft.attachments||[]).map(function(item){return item&&item.file||item;}).filter(Boolean),beneficiaries:beneficiaries};
    var modal=ensureMedicalEditor(),body=$("drMedicalEditorBody");
    $("drMedicalEditorTitle").textContent=(mode==="direct"?"إضافة خدمة طبية":""+(index>=0?"تعديل":"إضافة")+" خدمة طبية");
    body.innerHTML='<div class="dr-medical-editor-grid">'+
      '<label class="dr-field dr-medical-editor-wide"><span>اختيار المستفيد</span><select id="drMedBeneficiaryChoice">'+medicalBeneficiaryOptionsHtml(beneficiaries,selected)+'</select></label>'+medicalEditorField("اسم المستفيد *","drMedBeneficiaryName",draft.beneficiaryName||"")+medicalEditorField("صلة المستفيد","drMedRelation",draft.relation||"")+medicalEditorField("السن","drMedAge",draft.age||"",'inputmode="numeric"')+medicalEditorField("رقم الموبايل","drMedPhone",draft.phone||"",'inputmode="tel"')+medicalEditorField("الرقم القومي","drMedNationalId",draft.nationalId||"",'inputmode="numeric"',true)+
      '<div class="dr-field dr-medical-editor-wide"><span>نوع الخدمة *</span><div class="dr-medical-services">'+MEDICAL_SERVICE_TYPES.map(function(type){return '<label class="dr-check"><input type="checkbox" name="drMedicalServiceType" value="'+esc(type)+'" '+((draft.serviceTypes||[]).indexOf(type)!==-1?'checked':'')+'> <span>'+esc(type)+'</span></label>';}).join("")+'</div></div>'+medicalEditorField("نوع خدمة آخر","drMedOtherService",draft.otherService||"")+ '<label class="dr-field"><span>نوع الطلب</span><select id="drMedRequestNature">'+optionList(MEDICAL_REQUEST_NATURES,draft.requestNature||"تنفيذ مرة واحدة")+'</select></label>'+medicalEditorField("التخصص","drMedSpecialty",draft.specialty||"")+ '<label class="dr-field"><span>الأولوية</span><select id="drMedPriority">'+optionList(MEDICAL_PRIORITIES,draft.priority||"عادي")+'</select></label>'+medicalEditorField("الجهة الطبية","drMedProviderName",draft.providerName||"")+ '<label class="dr-field dr-medical-editor-wide"><span>التشخيص / تفاصيل الحالة</span><textarea id="drMedDiagnosis">'+esc(draft.diagnosis||"")+'</textarea></label>'+medicalEditorField("التكلفة المتوقعة","drMedExpectedCost",draft.expectedCost||"",'inputmode="decimal"')+medicalEditorField("المبلغ المطلوب","drMedRequestedAmount",draft.requestedAmount||"",'inputmode="decimal"')+medicalEditorField("المبلغ المعتمد","drMedApprovedAmount",draft.approvedAmount||"",'inputmode="decimal"')+medicalEditorField("المبلغ المدفوع","drMedPaidAmount",draft.paidAmount||"",'inputmode="decimal"')+
      '<label class="dr-field"><span>نوع المرفق</span><select id="drMedAttachmentType">'+optionList(MEDICAL_ATTACHMENT_TYPES,draft.attachmentType||"مرفق طبي")+'</select></label><label class="dr-field"><span>المرفقات الطبية</span><input id="drMedAttachments" type="file" accept="image/*" multiple></label><div class="dr-medical-editor-wide" id="drMedicalEditorFiles">'+medicalEditorFilesHtml()+'</div><button type="button" class="dr-btn dr-medical-editor-wide" id="drMedClearFiles">مسح المرفقات المختارة</button><label class="dr-field dr-medical-editor-wide"><span>الملاحظات</span><textarea id="drMedNotes">'+esc(draft.notes||"")+'</textarea></label></div>';
    $("drMedBeneficiaryChoice").addEventListener("change",applyMedicalBeneficiaryChoice);
    $("drMedAttachments").addEventListener("change",function(){medicalEditorState.files=Array.from(this.files||[]);renderMedicalEditorFiles();});
    $("drMedClearFiles").addEventListener("click",function(){medicalEditorState.files=[];$("drMedAttachments").value="";renderMedicalEditorFiles();});
    $("drMedExpectedCost").addEventListener("input",function(){if(!val("drMedRequestedAmount"))setVal("drMedRequestedAmount",this.value);});
    if(index<0)applyMedicalBeneficiaryChoice();
    modal.classList.add("is-open");modal.setAttribute("aria-hidden","false");document.body.classList.add("dr-medical-editor-open");
  }
  function closeMedicalEditor(){
    var modal=$("drMedicalEditor");if(modal){modal.classList.remove("is-open");modal.setAttribute("aria-hidden","true");}
    document.body.classList.remove("dr-medical-editor-open");medicalEditorState={mode:"draft",index:-1,research:null,files:[]};
  }
  function collectMedicalEditorDraft(){
    var serviceTypes=Array.from(document.querySelectorAll('input[name="drMedicalServiceType"]:checked')).map(function(input){return input.value;});
    var other=val("drMedOtherService");if(other&&serviceTypes.indexOf("أخرى")===-1)serviceTypes.push("أخرى");
    var attachmentType=val("drMedAttachmentType")||"مرفق طبي";
    return {beneficiaryKey:val("drMedBeneficiaryChoice"),beneficiaryName:val("drMedBeneficiaryName"),relation:val("drMedRelation"),age:val("drMedAge"),phone:val("drMedPhone"),nationalId:val("drMedNationalId"),serviceTypes:serviceTypes,otherService:other,requestNature:val("drMedRequestNature")||"تنفيذ مرة واحدة",diagnosis:val("drMedDiagnosis"),specialty:val("drMedSpecialty"),priority:val("drMedPriority")||"عادي",providerName:val("drMedProviderName"),status:"جديد",expectedCost:val("drMedExpectedCost"),requestedAmount:val("drMedRequestedAmount"),approvedAmount:val("drMedApprovedAmount"),paidAmount:val("drMedPaidAmount"),notes:val("drMedNotes"),attachmentType:attachmentType,attachments:(medicalEditorState.files||[]).map(function(file){return {file:file,type:attachmentType};})};
  }
  async function saveMedicalEditor(){
    var draft=collectMedicalEditorDraft();
    if(!draft.beneficiaryName){toast("اسم متلقي الخدمة مطلوب","warning");return;}
    if(!draft.serviceTypes.length&&!draft.otherService){toast("اختر نوع خدمة واحدًا على الأقل","warning");return;}
    if(medicalEditorState.mode==="direct"){
      var api=medicalBridge(),button=$("drMedicalEditorSave");
      if(!api||typeof api.createLinkedResearchRequest!=="function"){toast("ربط الخدمات الطبية غير متاح في هذه النسخة","error");return;}
      button.disabled=true;button.textContent="جاري الحفظ...";
      try{
        var result=await api.createLinkedResearchRequest(medicalEditorState.research,draft,{silent:true,refresh:false});
        var research=medicalEditorState.research;closeMedicalEditor();
        toast(result.warning?"تم حفظ الخدمة، مع ملاحظة في المرفقات: "+result.warning:"تم حفظ الخدمة الطبية وربطها بالبحث",result.warning?"warning":"success",result.warning?7000:3500);
        if(api.refreshInBackground)api.refreshInBackground();
        await renderDetailsLinkedMedical(research);
      }catch(error){toast(error&&error.message||"تعذر حفظ الخدمة الطبية","error",7000);}
      finally{button.disabled=false;button.textContent="اعتماد الخدمة";}
      return;
    }
    if(medicalEditorState.index>=0)medicalDrafts[medicalEditorState.index]=draft;else medicalDrafts.push(draft);
    renderMedicalManager();closeMedicalEditor();
  }
  function medicalManagerActionHandler(event){
    var add=event.target&&event.target.closest&&event.target.closest("[data-dr-add-medical-draft]");if(add){openMedicalEditor("draft",-1);return;}
    var edit=event.target&&event.target.closest&&event.target.closest("[data-dr-edit-medical-draft]");if(edit){openMedicalEditor("draft",Number(edit.getAttribute("data-dr-edit-medical-draft")));return;}
    var remove=event.target&&event.target.closest&&event.target.closest("[data-dr-delete-medical-draft]");if(remove){var index=Number(remove.getAttribute("data-dr-delete-medical-draft"));if(Number.isInteger(index)&&index>=0&&confirm("حذف الخدمة الطبية المضافة من البحث؟")){medicalDrafts.splice(index,1);renderMedicalManager();}}
  }
  async function saveMedicalDraftsForResearch(research){
    var pending=medicalDrafts.slice(),api=medicalBridge(),success=0,warnings=[],failures=[];
    if(!pending.length)return {success:0,warnings:warnings,failures:failures};
    if(!api||typeof api.createLinkedResearchRequest!=="function")return {success:0,warnings:warnings,failures:pending.map(function(draft){return {draft:draft,error:new Error("ربط الخدمات الطبية غير متاح")};})};
    for(const draft of pending){
      try{var result=await api.createLinkedResearchRequest(research,draft,{silent:true,refresh:false});success+=1;if(result.warning)warnings.push(result.warning);}
      catch(error){failures.push({draft:draft,error:error});}
    }
    medicalDrafts=failures.map(function(item){return item.draft;});
    try{existingLinkedMedicalRows=await api.getByResearchId(research.id);}catch(_){ }
    renderMedicalManager();
    if(success&&api.refreshInBackground)api.refreshInBackground();
    return {success:success,warnings:warnings,failures:failures};
  }

  function linkedMedicalDetailsRowsHtml(rows){
    if(!rows.length)return '<div class="dr-medical-empty">لا توجد خدمات طبية مرتبطة بهذا البحث.</div>';
    return '<div class="dr-details-medical-list">'+rows.map(function(row){return '<article class="dr-details-medical-item"><button type="button" data-dr-open-linked-medical="'+esc(row.id||row.medicalId||"")+'"><b>'+esc(row.beneficiaryName||"بدون اسم")+'</b><small>'+esc([row.relation,medicalServiceLabel(row),row.medicalId].filter(Boolean).join(" • "))+'</small></button><span>'+esc(row.status||"جديد")+'</span></article>';}).join("")+'</div>';
  }
  function linkedMedicalDetailsSectionHtml(){
    return '<section class="dr-details-section" id="drLinkedMedicalDetails"><div class="dr-details-medical-head"><h3>الخدمات الطبية المرتبطة</h3>'+(can("canAddMedical")?'<button type="button" class="dr-btn primary" data-dr-add-linked-medical>+ إضافة خدمة طبية</button>':'')+'</div><div class="dr-details-medical-loading">جاري تحميل الخدمات المرتبطة...</div></section>';
  }
  async function renderDetailsLinkedMedical(research){
    var host=$("drLinkedMedicalDetails");if(!host||!research)return;
    var api=medicalBridge(),rows=[];
    try{if(api&&typeof api.getByResearchId==="function")rows=await api.getByResearchId(research.id);}
    catch(error){host.innerHTML='<div class="dr-medical-empty">تعذر تحميل الخدمات الطبية المرتبطة: '+esc(error&&error.message||"خطأ غير معروف")+'</div>';return;}
    host.innerHTML='<div class="dr-details-medical-head"><h3>الخدمات الطبية المرتبطة — '+rows.length.toLocaleString("ar-EG")+'</h3>'+(can("canAddMedical")?'<button type="button" class="dr-btn primary" data-dr-add-linked-medical>+ إضافة خدمة طبية</button>':'')+'</div>'+linkedMedicalDetailsRowsHtml(rows);
  }

  function researchImageIds(side){
    var suffix = side === "back" ? "Back" : "Front";
    return {
      baseId:"drIdCard" + suffix,
      zoneId:"drIdCard" + suffix + "Zone",
      previewId:"drIdCard" + suffix + "Preview",
      placeholderId:"drIdCard" + suffix + "Placeholder",
      wrapId:"drIdCard" + suffix + "Wrap"
    };
  }
  function researchImageUploaderHtml(side, label){
    var ids = researchImageIds(side);
    return '<div class="dr-image-field">'+
      '<label style="margin-bottom:8px;font-weight:900;display:block;">'+esc(label)+'</label>'+
      '<input type="file" id="'+ids.baseId+'" accept="image/*" style="display:none!important;">'+
      '<input type="file" id="'+ids.baseId+'Camera" accept="image/*" capture="environment" style="display:none!important;">'+
      '<div class="img-upload-zone" id="'+ids.zoneId+'" onclick="openGalleryUpload(\''+ids.baseId+'\', event)" ondragover="handleZoneDragOver(event,\''+ids.zoneId+'\')" ondragleave="handleZoneDragLeave(\''+ids.zoneId+'\')" ondrop="handleZoneDrop(event,\''+ids.baseId+'\',\''+ids.zoneId+'\',\''+ids.previewId+'\')">'+
        '<div class="img-upload-placeholder" id="'+ids.placeholderId+'">'+
          '<div class="img-upload-icon">🪪</div><div class="img-upload-text">'+esc(label)+'</div>'+
          '<div class="upload-source-actions"><button type="button" class="upload-source-btn camera" onclick="openCameraUpload(\''+ids.baseId+'\', event)">📷 تصوير بالكاميرا</button><button type="button" class="upload-source-btn" onclick="openGalleryUpload(\''+ids.baseId+'\', event)">🖼 اختيار من المعرض</button></div>'+
          '<div class="img-upload-hint">JPG, PNG أو WebP — تعديل وضغط تلقائي</div>'+
        '</div>'+
        '<div class="img-preview-wrap" id="'+ids.wrapId+'" style="display:none;"><img id="'+ids.previewId+'" src="" alt="'+esc(label)+'"><button class="img-preview-edit" type="button" onclick="editDetailedResearchImage(event,\''+side+'\')" title="تعديل الصورة الحالية">✎</button><button class="img-preview-clear" type="button" onclick="removeDetailedResearchImage(event,\''+side+'\')" title="إزالة الصورة">✕</button></div>'+
      '</div></div>';
  }
  function selectedResearchImageFile(side){
    var ids = researchImageIds(side);
    return window.SONA3_IMAGE_EDITOR && typeof window.SONA3_IMAGE_EDITOR.getSelectedFile === "function"
      ? window.SONA3_IMAGE_EDITOR.getSelectedFile(ids.baseId)
      : (typeof getSelectedUploadFile === "function" ? getSelectedUploadFile(ids.baseId) : null);
  }
  function normalizeResearchImageMap(rows){
    var map = {front:null, back:null};
    (Array.isArray(rows) ? rows : []).forEach(function(row){
      if(row && (row.side === "front" || row.side === "back")) map[row.side] = row;
    });
    return map;
  }
  async function loadResearchImages(researchId){
    if(!researchId) return {front:null, back:null};
    var rows;
    try{
      rows = await request("/rest/v1/" + IMAGE_TABLE + "?select=*&research_id=eq." + encodeURIComponent(researchId) + "&deleted_at=is.null&order=created_at.asc", {headers:headers()});
    }catch(error){
      if(error && (error.code === "42P01" || error.code === "PGRST205" || /detailed_research_images|schema cache|does not exist/i.test(error.message || ""))){
        console.warn("detailed research images table is not ready", error && error.message || error);
        return {front:null, back:null};
      }
      throw error;
    }
    rows = Array.isArray(rows) ? rows : [];
    var keys = rows.map(function(row){ return row && row.r2_key; }).filter(Boolean);
    var signed = {};
    if(keys.length && window.SONA3_SECURE_IMAGES && typeof window.SONA3_SECURE_IMAGES.signBatch === "function"){
      signed = await window.SONA3_SECURE_IMAGES.signBatch(keys).catch(function(){ return {}; });
    }
    rows.forEach(function(row){ row.__signedUrl = row.r2_key && signed[row.r2_key] || ""; });
    return normalizeResearchImageMap(rows);
  }
  function showResearchImageInUploader(side, record){
    if(!record) return;
    var ids = researchImageIds(side);
    var src = record.__signedUrl || record.legacy_drive_url || "";
    if(src && typeof showExistingImageInUploadZone === "function"){
      showExistingImageInUploadZone(src, ids.zoneId, ids.previewId, ids.placeholderId, ids.wrapId);
    }
  }
  function registerResearchImageUploaders(){
    ["front","back"].forEach(function(side){
      var ids = researchImageIds(side);
      if(typeof window.registerSona3ImageUploader === "function"){
        window.registerSona3ImageUploader({
          baseId:ids.baseId,
          zoneId:ids.zoneId,
          previewId:ids.previewId,
          placeholderId:ids.placeholderId,
          wrapId:ids.wrapId,
          snapshotRootId:"detailedResearchPage",
          editorTitle:side === "front" ? "تعديل صورة وجه البطاقة" : "تعديل صورة ظهر البطاقة",
          editorAriaLabel:side === "front" ? "محرر صورة وجه البطاقة" : "محرر صورة ظهر البطاقة",
          successMessage:side === "front" ? "تم اعتماد صورة وجه البطاقة" : "تم اعتماد صورة ظهر البطاقة",
          onComplete:function(){ removedResearchImageSides.delete(side); }
        });
      }
      showResearchImageInUploader(side, currentResearchImages[side]);
    });
  }
  function clearResearchImageUploader(side){
    var ids = researchImageIds(side);
    if(typeof clearUploadZone === "function"){
      clearUploadZone({stopPropagation:function(){}}, ids.baseId, ids.zoneId, ids.previewId, ids.placeholderId, ids.wrapId);
    }
  }
  function removeDetailedResearchImage(event, side){
    if(event){ event.stopPropagation(); event.preventDefault(); }
    var selected = selectedResearchImageFile(side);
    if(selected){
      clearResearchImageUploader(side);
      if(currentResearchImages[side]) showResearchImageInUploader(side, currentResearchImages[side]);
      return;
    }
    if(currentResearchImages[side]){
      removedResearchImageSides.add(side);
      clearResearchImageUploader(side);
      var statusEl = $("drResearchImageStatus");
      if(statusEl){ statusEl.textContent = "تم تحديد صورة " + (side === "front" ? "وجه البطاقة" : "ظهر البطاقة") + " الحالية للحذف. يمكنك اختيار صورة بديلة أو متابعة الحفظ بعد التنبيه."; }
    }else{
      clearResearchImageUploader(side);
    }
  }
  window.removeDetailedResearchImage = removeDetailedResearchImage;
  function editDetailedResearchImage(event, side){
    if(event){ event.stopPropagation(); event.preventDefault(); }
    var ids = researchImageIds(side);
    if(window.SONA3_IMAGE_EDITOR && typeof window.SONA3_IMAGE_EDITOR.editExisting === "function"){
      window.SONA3_IMAGE_EDITOR.editExisting(event,ids.baseId);
    }else if(typeof window.editExistingUploadImage === "function"){
      window.editExistingUploadImage(event,ids.baseId);
    }else{
      toast("محرر الصورة غير متاح حاليًا", "error");
    }
  }
  window.editDetailedResearchImage = editDetailedResearchImage;

  async function uploadDetailedResearchImage(file, saved, side){
    if(!file) return null;
    if(!R2_WORKER_URL) throw new Error("رابط خدمة رفع الصور غير مضبوط في إعدادات النظام.");
    var accessToken = token();
    if(!accessToken) throw new Error("جلسة الدخول غير صالحة لرفع الصور.");
    var form = new FormData();
    form.append("file", file);
    form.append("caseId", saved.research_code || saved.id);
    form.append("kind", "detailed-research-" + side);
    form.append("resourceId", saved.id);
    var response = await fetch(R2_WORKER_URL + "/upload", {method:"POST", headers:{Authorization:"Bearer " + accessToken}, body:form});
    var text = await response.text();
    var data = null;
    if(text){ try{ data = JSON.parse(text); }catch(_){ data = {error:text}; } }
    if(!response.ok || !data || data.ok === false || !data.key){
      throw new Error(data && (data.error || data.message) || "تعذر رفع صورة البطاقة.");
    }
    return data;
  }
  async function upsertDetailedResearchImage(saved, side, upload, file){
    var payload = {
      r2_key:upload.key,
      mime_type:file && file.type || null,
      size_bytes:file && file.size || null,
      uploaded_by:userId(),
      updated_at:new Date().toISOString(),
      deleted_at:null,
      metadata:{source:"detailed-research-v619", research_code:saved.research_code || "", worker_url:R2_WORKER_URL, public_url:null}
    };
    var filter = "research_id=eq." + encodeURIComponent(saved.id) + "&side=eq." + encodeURIComponent(side) + "&deleted_at=is.null";
    var patched = await request("/rest/v1/" + IMAGE_TABLE + "?" + filter, {method:"PATCH", headers:headers("return=representation"), body:JSON.stringify(payload)});
    if(Array.isArray(patched) && patched.length) return patched[0];
    var inserted = await request("/rest/v1/" + IMAGE_TABLE, {method:"POST", headers:headers("return=representation"), body:JSON.stringify(Object.assign({}, payload, {research_id:saved.id, side:side}))});
    return inserted && inserted[0] || null;
  }
  async function archiveDetailedResearchImage(saved, side){
    if(!saved || !saved.id) return;
    await request("/rest/v1/rpc/archive_detailed_research_image_v619", {
      method:"POST",
      headers:headers("return=representation"),
      body:JSON.stringify({p_research_id:saved.id, p_side:side})
    });
  }
  async function saveDetailedResearchImages(saved){
    var changed = [];
    for(const side of ["front","back"]){
      var file = selectedResearchImageFile(side);
      if(file){
        var upload = await uploadDetailedResearchImage(file, saved, side);
        await upsertDetailedResearchImage(saved, side, upload, file);
        changed.push(side);
      }else if(removedResearchImageSides.has(side)){
        await archiveDetailedResearchImage(saved, side);
        changed.push(side);
      }
    }
    return changed;
  }
  function validateResearchImagesBeforeSave(){
    var missing = [];
    ["front","back"].forEach(function(side){
      var selected = !!selectedResearchImageFile(side);
      var existing = !!currentResearchImages[side] && !removedResearchImageSides.has(side);
      if(!selected && !existing) missing.push(side === "front" ? "صورة وجه البطاقة" : "صورة ظهر البطاقة");
    });
    if(!missing.length) return true;
    return confirm(
      "صور البطاقة غير مكتملة.\n" +
      "الصور الناقصة: " + missing.join("، ") + ".\n\n" +
      "اضغط موافق لمتابعة الحفظ بدون الصور الناقصة، أو إلغاء للرجوع وإضافتها."
    );
  }
  function researchImagesViewHtml(images, row){
    images = images || {front:null,back:null};
    row = row || {};
    return '<div class="dr-view-images">'+["front","back"].map(function(side){
      var record = images[side];
      var label = side === "front" ? "بطاقة وجه" : "بطاقة ظهر";
      var src = record && (record.__signedUrl || record.legacy_drive_url) || "";
      var fileName = (row.beneficiary_name || row.research_code || "الحالة") + " - " + label;
      var mime = record && record.mime_type || "";
      return '<div class="dr-view-image"><strong>'+esc(label)+'</strong>'+(src ? '<img src="'+esc(src)+'" data-download-url="'+esc(src)+'" data-download-name="'+esc(fileName)+'" data-download-mime="'+esc(mime)+'" alt="'+esc(label)+'" onclick="SONA3_IMAGE_VIEWER.open(this)">' : '<div class="dr-view-image-empty">لا توجد صورة محفوظة</div>')+'</div>';
    }).join("")+'</div>';
  }
  function formHtml(row){
    row = row || {};
    var assets = Array.isArray(row.assets) ? row.assets : [];
    var utilities = Array.isArray(row.utilities) ? row.utilities : [];
    return '<div class="dr-form">'+
      '<div class="dr-actions"><button class="dr-btn" id="drBackBtn">رجوع</button><button class="dr-btn primary" id="drSaveBtn">حفظ البحث</button></div>'+
      section("البيانات الأساسية", '<div class="dr-grid">'+
        '<label class="dr-field"><span>كود البحث</span><input id="drResearchCode" readonly value="'+esc(row.research_code || "يتولد تلقائيًا عند الحفظ")+'"></label>'+
        '<label class="dr-field"><span>الاسم *</span><input id="drName" required value="'+esc(row.beneficiary_name || "")+'"></label>'+
        '<label class="dr-field"><span>الرقم القومي</span><input id="drNationalId" inputmode="numeric" value="'+esc(row.national_id || "")+'"></label>'+
        '<label class="dr-field"><span>السن</span><input id="drAge" readonly value="'+esc(row.calculated_age == null ? "" : row.calculated_age)+'"></label>'+
        '<label class="dr-field"><span>الموبايل</span><input id="drPhone" inputmode="tel" value="'+esc(row.phone || "")+'"></label>'+
        '<label class="dr-field"><span>المنطقة *</span><select id="drRegion">'+regionOptions(regionNameOf(row))+'</select></label>'+
        '<label class="dr-field"><span>القرية / العنوان</span><input id="drAddress" value="'+esc(row.village_address || "")+'"></label>'+
        '<label class="dr-field"><span>التعليم</span><select id="drEducation"><option value="">اختر</option>'+optionList(EDUCATION, normalizeEducation(row.education))+'</select></label>'+
        '<div class="dr-full dr-warning" id="drNationalWarning"></div>'+
      '</div>')+
      section("صور البطاقة الشخصية", '<div class="dr-image-grid">'+researchImageUploaderHtml("front","وجه البطاقة")+researchImageUploaderHtml("back","ظهر البطاقة")+'</div><div class="dr-image-note">تأكد من قص حدود الصور بشكل ملائم للطباعة.</div><div id="drResearchImageStatus" class="dr-image-status"></div>')+
      section("الحالة الاجتماعية", '<div class="dr-grid">'+
        '<label class="dr-field"><span>الحالة</span><select id="drMaritalStatus"><option value="">اختر</option>'+optionList(MARITAL, row.marital_status)+'</select></label>'+
        '<label class="dr-field"><span>اسم الزوج / الزوجة</span><input id="drSpouseName" value="'+esc(row.spouse_name || "")+'"></label>'+
        '<label class="dr-field"><span>عدد الأبناء</span><input id="drChildrenCount" inputmode="numeric" value="'+esc(row.children_count == null ? "" : row.children_count)+'"></label>'+
        '<div class="dr-full">'+collectionListHtml("family")+'</div></div>')+
      section("الحالة الاقتصادية", '<div class="dr-grid">'+
        '<label class="dr-field"><span>العمل</span><input id="drWork" value="'+esc(row.work || "")+'"></label>'+
        '<label class="dr-field"><span>الدخل من هذا العمل</span><input id="drWorkIncome" inputmode="decimal" value="'+esc(row.work_income == null ? "" : row.work_income)+'"></label>'+
        '<label class="dr-field"><span>مصدر دخل آخر</span><input id="drOtherIncomeSource" value="'+esc(row.other_income_source || "")+'"></label>'+
        '<label class="dr-field"><span>هل يوجد معاش أو مرتب أو نفقة؟</span><select id="drHasPension"><option value="">اختر</option><option value="yes">نعم</option><option value="no">لا</option></select></label>'+
        '<label class="dr-field"><span>القيمة</span><input id="drPensionValue" inputmode="decimal" value="'+esc(row.pension_value == null ? "" : row.pension_value)+'"></label>'+
        '<div class="dr-field dr-full"><span>أملاك / أصول</span><div class="dr-checks">'+checks("drAssets", ASSETS, assets)+'</div></div>'+
        '<label class="dr-field dr-full"><span>تفاصيل الأملاك / الأصول</span><textarea id="drAssetsDetails">'+esc(row.assets_details || "")+'</textarea></label>'+
        '<label class="dr-field"><span>هل توجد ديون؟</span><select id="drHasDebts"><option value="">اختر</option><option value="yes">نعم</option><option value="no">لا</option></select></label>'+
        '<div class="dr-grid dr-full" id="drDebtsBox">'+
          '<label class="dr-field"><span>هل الديون مجدولة شهريًا؟</span><select id="drDebtsScheduled"><option value="">اختر</option><option value="yes">نعم</option><option value="no">لا</option></select></label>'+
          '<label class="dr-field"><span>إجمالي الديون</span><input id="drDebtsTotal" inputmode="decimal" value="'+esc(row.debts_total == null ? "" : row.debts_total)+'"></label>'+
          '<label class="dr-field"><span>سبب الديون</span><input id="drDebtsReason" value="'+esc(row.debts_reason || "")+'"></label>'+
          '<label class="dr-field"><span>الصلة بالدائن أو صاحب الدين</span><input id="drCreditorRelation" value="'+esc(row.creditor_relation || "")+'"></label>'+
        '</div></div>')+
      section("الحالة السكنية", '<div class="dr-grid">'+
        '<label class="dr-field"><span>نوع السكن</span><select id="drHousingType"><option value="">اختر</option><option value="ملك">ملك</option><option value="إيجار">إيجار</option></select></label>'+
        '<label class="dr-field" id="drRentWrap"><span>قيمة الإيجار</span><input id="drRentValue" inputmode="decimal" value="'+esc(row.rent_value == null ? "" : row.rent_value)+'"></label>'+
        '<label class="dr-field"><span>عدد الغرف</span><input id="drRoomsCount" inputmode="numeric" value="'+esc(row.rooms_count == null ? "" : row.rooms_count)+'"></label>'+
        '<label class="dr-field"><span>حالة السكن</span><select id="drHousingCondition"><option value="">اختر</option>'+optionList(["جيد","متوسط","سيئ"], row.housing_condition)+'</select></label>'+
        '<label class="dr-field"><span>نوع السقف</span><select id="drRoofType"><option value="">اختر</option>'+optionList(["خرسانة","لوح ومسمار","بوص"], row.roof_type)+'</select></label>'+
        '<div class="dr-field dr-full"><span>المرافق</span><div class="dr-checks">'+checks("drUtilities", UTILITIES, utilities)+'</div></div>'+
        '<label class="dr-field dr-full"><span>ملحوظة</span><textarea id="drHousingNotes">'+esc(row.housing_notes || "")+'</textarea></label>'+
      '</div>')+
      section("الحالة الصحية", '<div class="dr-grid">'+
        '<label class="dr-field"><span>هل يوجد تأمين صحي؟</span><select id="drHasHealthInsurance"><option value="">اختر</option><option value="yes">نعم</option><option value="no">لا</option></select></label>'+
        '<label class="dr-field"><span>هل يوجد مرض مزمن؟</span><select id="drHasChronicDisease"><option value="">اختر</option><option value="yes">نعم</option><option value="no">لا</option><option value="unknown">غير محدد</option></select></label>'+
        '<div class="dr-full" id="drPatientsBox">'+collectionListHtml("patients")+'</div></div>')+
      section("الخدمات الطبية المرتبطة", medicalManagerHtml())+
      section("قصة الأسرة", '<div class="dr-grid"><label class="dr-field dr-full"><span>قصة الأسرة</span><textarea id="drFamilyStory">'+esc(row.family_story || "")+'</textarea></label></div>')+
      '<div class="dr-actions"><button class="dr-btn" id="drBackBtn2">رجوع</button><button class="dr-btn primary" id="drSaveBtn2">حفظ البحث</button></div>'+
      '</div>';
  }
  function applyFormValues(row){
    setVal("drHasPension", row.has_pension === true ? "yes" : row.has_pension === false ? "no" : "");
    setVal("drHasDebts", row.has_debts === true ? "yes" : row.has_debts === false ? "no" : "");
    setVal("drDebtsScheduled", row.debts_scheduled === true ? "yes" : row.debts_scheduled === false ? "no" : "");
    setVal("drHousingType", row.housing_type || "");
    setVal("drHasHealthInsurance", row.has_health_insurance === true ? "yes" : row.has_health_insurance === false ? "no" : "");
    setVal("drHasChronicDisease", row.has_chronic_disease || "");
    refreshConditional();
    refreshAge();
  }
  function openForm(id){
    if(id && !can("canEdit")){ toast("ليس لديك صلاحية تعديل البحث", "warning"); return; }
    currentMode = "form";
    editingId = id || "";
    medicalDrafts = [];
    existingLinkedMedicalRows = [];
    ensureStyles(); ensureSection();
    var page = $("detailedResearchPage");
    page.innerHTML = '<div class="dr-empty">جاري تجهيز الاستمارة...</div>';
    removedResearchImageSides.clear();
    currentResearchImages = {front:null, back:null};
    Promise.all([id ? loadOne(id) : Promise.resolve({}), ensureRegionRecords(), id ? loadResearchImages(id) : Promise.resolve({front:null,back:null})])
      .then(function(result){
        var row = result[0];
        row = row || {};
        currentResearchImages = result[2] || {front:null,back:null};
        setCollectionRows("family", row.family_members);
        setCollectionRows("patients", row.chronic_patients);
        page.innerHTML = '<div class="dr-hero"><h2>'+(id ? "تعديل بحث حالة تفصيلي" : "إضافة بحث حالة تفصيلي")+'</h2><p>استمارة رسمية ثابتة الحقول للبحث الاجتماعي والتوثيق.</p></div>' + formHtml(row);
        applyFormValues(row);
        bindForm();
        registerResearchImageUploaders();
        if(id) loadExistingMedicalForForm(id);
      })
      .catch(function(error){ page.innerHTML = '<div class="dr-empty">'+esc(describeError(error))+'</div>'; });
  }
  function bindForm(){
    ["drBackBtn","drBackBtn2"].forEach(function(id){ $(id).addEventListener("click", openDetailedResearch); });
    ["drSaveBtn","drSaveBtn2"].forEach(function(id){ $(id).addEventListener("click", saveForm); });
    $("drNationalId").addEventListener("input", refreshAge);
    ["drHasDebts","drHousingType","drHasChronicDisease"].forEach(function(id){ $(id).addEventListener("change", refreshConditional); });
    var form = document.querySelector("#detailedResearch .dr-form");
    if(form) form.addEventListener("click", function(event){collectionActionHandler(event);medicalManagerActionHandler(event);});
  }
  function refreshAge(){
    var result = calculateAgeFromNationalId(val("drNationalId"));
    setVal("drAge", result.age == null ? "" : result.age);
    var warning = $("drNationalWarning");
    if(warning) warning.textContent = result.valid ? "" : result.message;
  }
  function refreshConditional(){
    var debts = val("drHasDebts") === "yes";
    var rent = val("drHousingType") === "إيجار";
    var chronic = val("drHasChronicDisease") === "yes";
    if($("drDebtsBox")) $("drDebtsBox").style.display = debts ? "grid" : "none";
    if($("drRentWrap")) $("drRentWrap").style.display = rent ? "grid" : "none";
    if($("drPatientsBox")) $("drPatientsBox").style.display = chronic ? "" : "none";
  }
  function readTable(name){
    return collectionRows(name).map(function(row){ return Object.assign({}, row); }).filter(function(row){
      return Object.keys(row).some(function(key){ return String(row[key] || "").trim(); });
    });
  }
  function boolFromSelect(id){
    var v = val(id);
    if(v === "yes") return true;
    if(v === "no") return false;
    return null;
  }
  function collectPayload(){
    var ageInfo = calculateAgeFromNationalId(val("drNationalId"));
    return {
      beneficiary_name: val("drName"),
      national_id: val("drNationalId") || null,
      calculated_age: ageInfo.valid ? ageInfo.age : null,
      phone: normalizePhone(val("drPhone")) || null,
      region_id: regionIdForName(val("drRegion")),
      region_name: val("drRegion") || null,
      village_address: val("drAddress") || null,
      education: val("drEducation") || null,
      marital_status: val("drMaritalStatus") || null,
      spouse_name: val("drSpouseName") || null,
      children_count: numberOrNull(val("drChildrenCount")),
      work: val("drWork") || null,
      work_income: numberOrNull(val("drWorkIncome")),
      other_income_source: val("drOtherIncomeSource") || null,
      has_pension: boolFromSelect("drHasPension"),
      pension_value: numberOrNull(val("drPensionValue")),
      assets: checked("drAssets"),
      assets_details: val("drAssetsDetails") || null,
      has_debts: boolFromSelect("drHasDebts"),
      debts_scheduled: boolFromSelect("drDebtsScheduled"),
      debts_total: numberOrNull(val("drDebtsTotal")),
      debts_reason: val("drDebtsReason") || null,
      creditor_relation: val("drCreditorRelation") || null,
      housing_type: val("drHousingType") || null,
      rent_value: numberOrNull(val("drRentValue")),
      rooms_count: numberOrNull(val("drRoomsCount")),
      housing_condition: val("drHousingCondition") || null,
      roof_type: val("drRoofType") || null,
      utilities: checked("drUtilities"),
      housing_notes: val("drHousingNotes") || null,
      has_health_insurance: boolFromSelect("drHasHealthInsurance"),
      has_chronic_disease: val("drHasChronicDisease") || null,
      family_members: readTable("family"),
      chronic_patients: readTable("patients"),
      family_story: val("drFamilyStory") || null,
      updated_by: userId()
    };
  }
  async function saveForm(){
    var name = val("drName");
    if(!name){ toast("الاسم مطلوب قبل حفظ البحث", "error"); return; }
    if(!val("drRegion")){ toast("المنطقة مطلوبة لحماية صلاحيات مسؤول المنطقة", "error", 6500); return; }
    if(!regionIdForName(val("drRegion"))){ toast("المنطقة غير مربوطة بجدول regions. حدّث المناطق من Supabase ثم أعد المحاولة.", "error", 7500); return; }
    var ageInfo = calculateAgeFromNationalId(val("drNationalId"));
    if(!ageInfo.valid && !confirm(ageInfo.message + "\nهل تريد الحفظ بدون اعتماد السن؟")) return;
    if(!validateResearchImagesBeforeSave()) return;
    if(medicalDrafts.length && !can("canAddMedical")){ toast("ليس لديك صلاحية حفظ الخدمات الطبية المضافة داخل البحث", "error", 6500); return; }
    if(medicalDrafts.length && (!medicalBridge() || typeof medicalBridge().createLinkedResearchRequest !== "function")){ toast("تعذر تجهيز ربط الخدمات الطبية في هذه النسخة", "error", 6500); return; }
    var btns = [$("drSaveBtn"), $("drSaveBtn2")].filter(Boolean);
    btns.forEach(function(btn){ btn.disabled = true; btn.textContent = "جاري الحفظ..."; });
    try{
      var payload = collectPayload();
      var saved;
      if(editingId){
        var rows = await request("/rest/v1/" + TABLE + "?id=eq." + encodeURIComponent(editingId), {
          method:"PATCH",
          headers:headers("return=representation"),
          body:JSON.stringify(payload)
        });
        saved = rows && rows[0];
      }else{
        payload.research_code = await generateCode();
        payload.created_by = userId();
        var inserted = await request("/rest/v1/" + TABLE, {
          method:"POST",
          headers:headers("return=representation"),
          body:JSON.stringify(payload)
        });
        saved = inserted && inserted[0];
      }
      if(!saved || !saved.id) throw new Error("تم تنفيذ الحفظ لكن لم يرجع الصف من Supabase. أعد تحميل القائمة للتأكد.");
      var changedImages = [];
      try{
        changedImages = await saveDetailedResearchImages(saved);
      }catch(imageError){
        editingId = saved.id;
        toast("تم حفظ بيانات البحث، لكن تعذر حفظ إحدى صور البطاقة: " + (imageError && imageError.message || "خطأ غير معروف") + ". الاستمارة ما زالت مفتوحة لإعادة المحاولة دون إنشاء بحث مكرر.", "error", 9000);
        return;
      }
      var medicalResult = await saveMedicalDraftsForResearch(saved);
      if(medicalResult.failures.length){
        editingId = saved.id;
        setVal("drResearchCode", saved.research_code || "");
        var firstMedicalError = medicalResult.failures[0] && medicalResult.failures[0].error;
        toast("تم حفظ البحث"+(medicalResult.success?" و"+medicalResult.success.toLocaleString("ar-EG")+" خدمة طبية":"")+"، وتعذر حفظ "+medicalResult.failures.length.toLocaleString("ar-EG")+" خدمة. الخدمات غير المحفوظة ما زالت موجودة لإعادة المحاولة. "+(firstMedicalError&&firstMedicalError.message||""), "error", 10000);
        return;
      }
      if(medicalResult.success){
        toast("تم حفظ البحث و"+medicalResult.success.toLocaleString("ar-EG")+" خدمة طبية مرتبطة به"+(medicalResult.warnings.length?"، مع ملاحظة في بعض المرفقات":""), medicalResult.warnings.length?"warning":"success", medicalResult.warnings.length?8000:4000);
      }else{
        toast(changedImages.length ? "تم حفظ البحث وصور البطاقة" : "تم حفظ بحث الحالة التفصيلي", "success");
      }
      editingId = saved && saved.id || editingId;
      var savedId = editingId;
      renderListSkeleton();
      activateDetailedResearchTab();
      await refreshList();
      await openView(savedId);
    }catch(error){
      toast(describeError(error), "error", 7000);
    }finally{
      btns.forEach(function(btn){ btn.disabled = false; btn.textContent = "حفظ البحث"; });
    }
  }

  function currentProfileName(){
    var user = safe(function(){ return window.currentUser || (window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser()); }, null) || {};
    return user.displayName || user.display_name || user.username || "";
  }
  async function resolveProfileNames(ids){
    return window.SONA3_PROFILE_RESOLVER.resolve(ids,{
      request:request,
      headers:headers,
      currentUserId:userId(),
      currentUserName:currentProfileName(),
      context:"detailed research profile"
    });
  }
  function profileLabel(id){
    return window.SONA3_PROFILE_RESOLVER.label(id,"اسم المستخدم غير متاح");
  }

  function viewItem(label, value, force){
    if(!force && !hasDisplayValue(value)) return "";
    return '<div class="dr-view-item"><strong>'+esc(label)+'</strong><span>'+esc(arabicValue(value, "-"))+'</span></div>';
  }
  function viewChoiceItem(label, values){
    values = Array.isArray(values) ? values.filter(hasDisplayValue) : (hasDisplayValue(values) ? [values] : []);
    if(!values.length) return "";
    return '<div class="dr-view-item dr-view-choice"><strong>'+esc(label)+'</strong><span>'+values.map(function(value){ return '<b>■</b> '+esc(arabicValue(value, "")); }).join(' <span class="dr-choice-separator">•</span> ')+'</span></div>';
  }
  function viewSection(title, body){
    if(!body || !String(body).trim()) return "";
    return '<section class="dr-details-section"><h3>'+esc(title)+'</h3><div class="dr-view-grid">'+body+'</div></section>';
  }
  function viewTable(title, columns, rows){
    rows = (Array.isArray(rows) ? rows : []).filter(function(row){ return hasDisplayValue(row); });
    if(!rows.length) return "";
    return '<section class="dr-details-section"><h3>'+esc(title)+'</h3><div class="dr-details-table-wrap"><table class="dr-details-table"><thead><tr>'+columns.map(function(column){ return '<th>'+esc(column.label)+'</th>'; }).join("")+'</tr></thead><tbody>'+rows.map(function(row){
      return '<tr>'+columns.map(function(column){ return '<td>'+esc(arabicValue(row && row[column.key], "-"))+'</td>'; }).join("")+'</tr>';
    }).join("")+'</tbody></table></div></section>';
  }
  function detailsLayerCanCloseOnEscape(){
    var lightbox = $("imgLightbox");
    var medicalEditor = $("drMedicalEditor");
    if(medicalEditor && medicalEditor.classList.contains("is-open")) return false;
    return !(lightbox && lightbox.classList.contains("open"));
  }
  function ensureDetailsModal(){
    var modal = $("drDetailsModal");
    if(modal) return modal;
    modal = document.createElement("div");
    modal.id = "drDetailsModal";
    modal.className = "dr-details-modal";
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = '<div class="dr-details-backdrop" data-dr-close-details></div><div class="dr-details-dialog" role="dialog" aria-modal="true" aria-labelledby="drDetailsTitle"><header class="dr-details-header"><div><span class="dr-details-kicker">بحث حالة تفصيلي</span><h2 id="drDetailsTitle">تفاصيل البحث</h2></div><button type="button" class="dr-details-close" data-dr-close-details aria-label="إغلاق">×</button></header><div id="drDetailsBody" class="dr-details-body"><div class="dr-empty">جاري تحميل التفاصيل...</div></div><footer class="dr-details-footer"><button class="dr-btn" id="drViewEdit">تعديل</button><button class="dr-btn" id="drViewPrint">طباعة PDF</button><button class="dr-btn primary" id="drViewMedical">إضافة خدمة طبية</button></footer></div>';
    document.body.appendChild(modal);
    modal.querySelectorAll("[data-dr-close-details]").forEach(function(element){ element.addEventListener("click", closeDetailedResearchDetails); });
    modal.addEventListener("click",function(event){
      var add=event.target&&event.target.closest&&event.target.closest("[data-dr-add-linked-medical]");
      if(add&&activeDetailsResearchRow){openMedicalEditor("direct",-1,activeDetailsResearchRow);return;}
      var open=event.target&&event.target.closest&&event.target.closest("[data-dr-open-linked-medical]");
      if(open){
        var id=open.getAttribute("data-dr-open-linked-medical"),api=medicalUi();
        if(!api||typeof api.openDetails!=="function"){toast("تعذر فتح تفاصيل الخدمة الطبية","error");return;}
        leaveDetailedResearchDetails(function(){api.openDetails(id);});
      }
    });
    return modal;
  }
  function hideDetailedResearchDetails(){
    var snapshot = activeDetailsSnapshot;
    var modal = $("drDetailsModal");
    if(modal){
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
    }
    document.body.classList.remove("dr-details-open");
    activeDetailsId = "";
    activeDetailsSnapshot = null;
    activeDetailsResearchRow = null;
    if(snapshot) setTimeout(function(){ window.scrollTo({top:Number(snapshot.scrollY)||0,left:0,behavior:"auto"}); },0);
  }
  function closeDetailedResearchDetails(){
    var modal = $("drDetailsModal");
    if(!modal || !modal.classList.contains("is-open")) return;
    window.SONA3_LAYER_HISTORY.close(DETAILS_LAYER_KEY,{reason:"close-button"});
  }
  function leaveDetailedResearchDetails(callback){
    window.SONA3_LAYER_HISTORY.close(DETAILS_LAYER_KEY,{reason:"navigate",afterClose:callback});
  }
  window.closeDetailedResearchDetails = closeDetailedResearchDetails;
  function openDetailsModalLoading(id, options){
    options = options || {};
    var modal = ensureDetailsModal();
    var body = $("drDetailsBody");
    if(body) body.innerHTML = '<div class="dr-empty">جاري تحميل كل تفاصيل البحث...</div>';
    activeDetailsId = String(id || "");
    activeDetailsSnapshot = {
      scrollY: options.scrollY == null ? window.scrollY : Number(options.scrollY),
      id: activeDetailsId
    };
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("dr-details-open");
    if(!options.fromHistory){
      var snapshot = Object.assign({},activeDetailsSnapshot);
      window.SONA3_LAYER_HISTORY.open({
        key:DETAILS_LAYER_KEY,
        id:activeDetailsId,
        onClose:hideDetailedResearchDetails,
        onRestore:function(){ openView(activeDetailsId || snapshot.id,{fromHistory:true,scrollY:snapshot.scrollY}); },
        closeOnEscape:true,
        canCloseOnEscape:detailsLayerCanCloseOnEscape,
        state:{sona3:true,tab:"detailedResearch",scrollY:snapshot.scrollY},
        snapshot:snapshot
      });
    }
    return modal;
  }
  function buildFullDetailsHtml(row, viewImages){
    var basic =
      viewItem("كود البحث", row.research_code, true)+
      viewItem("الاسم", row.beneficiary_name, true)+
      viewItem("الرقم القومي", row.national_id)+
      viewItem("السن", row.calculated_age)+
      viewItem("الموبايل", row.phone)+
      viewItem("المنطقة", regionNameOf(row))+
      viewItem("القرية / العنوان", row.village_address)+
      viewItem("التعليم", normalizeEducation(row.education));
    var social =
      viewItem("الحالة الاجتماعية", row.marital_status)+
      viewItem("اسم الزوج / الزوجة", row.spouse_name)+
      viewItem("عدد الأبناء", row.children_count);
    var economic =
      viewItem("العمل", row.work)+
      viewItem("الدخل من هذا العمل", row.work_income)+
      viewItem("مصدر دخل آخر", row.other_income_source)+
      viewItem("يوجد معاش / مرتب / نفقة", row.has_pension)+
      viewItem("قيمة المعاش / المرتب / النفقة", row.pension_value)+
      viewChoiceItem("الأملاك / الأصول", row.assets)+
      viewItem("تفاصيل الأملاك / الأصول", row.assets_details)+
      viewItem("توجد ديون", row.has_debts)+
      viewItem("الديون مجدولة", row.debts_scheduled)+
      viewItem("إجمالي الديون", row.debts_total)+
      viewItem("سبب الديون", row.debts_reason)+
      viewItem("الصلة بالدائن أو صاحب الدين", row.creditor_relation);
    var housing =
      viewItem("نوع السكن", row.housing_type)+
      viewItem("قيمة الإيجار", row.rent_value)+
      viewItem("عدد الغرف", row.rooms_count)+
      viewItem("حالة السكن", row.housing_condition)+
      viewItem("نوع السقف", row.roof_type)+
      viewChoiceItem("المرافق", row.utilities)+
      viewItem("ملاحظات السكن", row.housing_notes);
    var health =
      viewItem("يوجد تأمين صحي", row.has_health_insurance)+
      viewItem("يوجد مرض مزمن", row.has_chronic_disease);
    var story = hasDisplayValue(row.family_story)
      ? '<section class="dr-details-section"><h3>قصة الأسرة</h3><div class="dr-view-item dr-story">'+esc(arabicValue(row.family_story, "-"))+'</div></section>'
      : "";
    var meta =
      viewItem("مرتبط بحالة عادية", !!row.linked_case_id, true)+
      viewItem("أنشأ السجل", profileLabel(row.created_by), !!row.created_by)+
      viewItem("تاريخ الإنشاء", fmtDate(row.created_at), true)+
      viewItem("آخر من عدّل", profileLabel(row.updated_by), !!row.updated_by)+
      viewItem("تاريخ آخر تعديل", fmtDate(row.updated_at), !!row.updated_at);
    return viewSection("البيانات الأساسية", basic)+
      viewSection("الحالة الاجتماعية", social)+
      viewTable("أفراد الأسرة", [
        {key:"name",label:"الاسم"},{key:"relation",label:"الصلة"},{key:"age",label:"السن"},{key:"education",label:"التعليم"},{key:"health_note",label:"الحالة الصحية / ملاحظة"}
      ], row.family_members)+
      viewSection("الحالة الاقتصادية", economic)+
      viewSection("الحالة السكنية", housing)+
      viewSection("الحالة الصحية", health)+
      viewTable("المرضى المزمنون", [
        {key:"patient_name",label:"اسم المريض"},{key:"disease_details",label:"تفاصيل المرض"},{key:"treatment_cost",label:"تكلفة العلاج"}
      ], row.chronic_patients)+
      story+
      linkedMedicalDetailsSectionHtml()+
      '<section class="dr-details-section"><h3>صور البطاقة الشخصية</h3>'+researchImagesViewHtml(viewImages,row)+'</section>'+
      viewSection("معلومات السجل", meta);
  }
  async function openView(id, options){
    options = options || {};
    currentMode = "view";
    ensureStyles(); ensureSection();
    openDetailsModalLoading(id, options);
    var result = await Promise.all([loadOne(id), loadResearchImages(id)]).catch(function(error){
      var body = $("drDetailsBody");
      if(body) body.innerHTML = '<div class="dr-empty">'+esc(describeError(error))+'</div>';
      return null;
    });
    if(!result) return;
    var row = result[0];
    var viewImages = result[1] || {front:null,back:null};
    if(!row) return;
    activeDetailsResearchRow = row;
    await resolveProfileNames([row.created_by,row.updated_by]);
    var title = $("drDetailsTitle");
    if(title) title.textContent = (row.beneficiary_name || "تفاصيل البحث") + " — " + (row.research_code || "");
    var body = $("drDetailsBody");
    if(body) body.innerHTML = buildFullDetailsHtml(row, viewImages);
    renderDetailsLinkedMedical(row);
    var editButton = $("drViewEdit"), printButton = $("drViewPrint"), medicalButton = $("drViewMedical");
    if(editButton) editButton.onclick = function(){ leaveDetailedResearchDetails(function(){ openForm(row.id); }); };
    if(printButton) printButton.onclick = function(){
      if(!can("canExportPDF")){ toast("ليس لديك صلاحية تصدير PDF", "warning"); return; }
      var printWindow = openPrintShell();
      if(printWindow) printResearch(row, printWindow, viewImages);
    };
    if(medicalButton) medicalButton.onclick = function(){ openMedicalEditor("direct",-1,row); };
  }
  async function printById(id, printWindow){
    try{
      var cached = findCached(id);
      var result = await Promise.all([cached ? Promise.resolve(cached) : loadOne(id), loadResearchImages(id)]);
      var row = result[0];
      var images = result[1] || {front:null,back:null};
      if(row) printResearch(row, printWindow, images);
      else{
        writePrintDocument(printWindow, '<div class="dr-print-page"><div class="dr-print-title">تعذر العثور على البحث</div></div>', false);
        toast("تعذر العثور على بحث الحالة التفصيلي.", "warning");
      }
    }catch(error){
      writePrintDocument(printWindow, '<div class="dr-print-page"><div class="dr-print-title">تعذر تجهيز الطباعة</div><p>'+esc(describeError(error))+'</p></div>', false);
      toast(describeError(error), "error", 7000);
    }
  }
  async function addMedicalById(id){
    var row = findCached(id) || await loadOne(id);
    if(row) openMedicalFromResearch(row);
  }
  async function deleteById(id){
    if(!can("canDelete")){ toast("ليس لديك صلاحية حذف البحث", "warning"); return; }
    if(!confirm("تأكيد حذف/أرشفة بحث الحالة التفصيلي؟")) return;
    try{
      await request("/rest/v1/rpc/archive_detailed_research_v610", {
        method:"POST",
        headers:headers("return=representation"),
        body:JSON.stringify({target_research_id:id})
      });
      toast("تمت أرشفة البحث", "success");
      refreshList();
    }catch(error){ toast(describeError(error), "error", 7000); }
  }

  var EXPORT_COLUMNS = ["الاسم","الرقم القومي","رقم الموبايل","اسم الزوج/الزوجة","عدد الأولاد","الدخل","المرض","المنطقة"];
  function detailedIncomeValue(row){
    var values = [row && row.work_income,row && row.pension_value].filter(function(value){ return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)); });
    if(!values.length) return "";
    return values.reduce(function(total,value){ return total + Number(value); },0);
  }
  function exportReferenceRows(rows){
    return (rows || []).map(function(row){
      var diseases = (Array.isArray(row.chronic_patients) ? row.chronic_patients : []).map(function(item){
        return item && (item.disease_details || item.patient_name);
      }).filter(Boolean).join("؛ ");
      return [
        row.beneficiary_name || "",
        row.national_id || "",
        row.phone || "",
        row.spouse_name || "",
        row.children_count == null ? "" : row.children_count,
        detailedIncomeValue(row),
        diseases,
        regionNameOf(row) || ""
      ];
    });
  }
  async function allDetailedRowsForExport(query){
    var out=[],offset=0,batchSize=1000,maxRows=10000;
    while(out.length<maxRows){
      var batch=await fetchDetailedRows(query,"*",batchSize,offset);
      batch=Array.isArray(batch)?batch:[];
      out=out.concat(batch);
      if(batch.length<batchSize) break;
      offset+=batch.length;
    }
    return out.slice(0,maxRows);
  }
  async function exportDetailedResearchReference(){
    if(!can("canExtractData") && !can("canExportExcel") && !can("canDetailedSearch")){
      toast("ليس لديك صلاحية تنزيل الكشف", "warning"); return;
    }
    var btn=$("drExportBtn"),format=val("drExportFormat")||"xls",query=val("drSearch");
    if(btn) btn.disabled=true;
    try{
      if(typeof window.showLoader==="function") window.showLoader("جاري تجهيز كشف البحث التفصيلي...");
      var rows=exportReferenceRows(await allDetailedRowsForExport(query));
      if(!rows.length){ toast("لا توجد بيانات متاحة للتنزيل", "warning"); return; }
      var subject=query?"نتائج البحث":"كل الحالات";
      if(format==="csv"){
        window.SONA3_EXPORT_MANAGER.exportCSV({
          headers:EXPORT_COLUMNS,
          rows:rows,
          fileName:detailedResearchFileName("الكشف المرجعي",subject,"csv")
        });
      }else{
        window.SONA3_EXPORT_MANAGER.exportExcel({
          headers:EXPORT_COLUMNS,
          rows:rows,
          fileName:detailedResearchFileName("الكشف المرجعي",subject,"xls"),
          sheetName:"البحث التفصيلي",
          widths:[180,130,115,180,90,100,240,150],
          rtl:true,
          freezeHeader:true,
          autoFilter:true
        });
      }
      toast("تم تجهيز الكشف بنجاح", "success");
    }catch(error){ toast(describeError(error),"error",7000); }
    finally{
      if(btn) btn.disabled=false;
      if(typeof window.hideLoader==="function") window.hideLoader();
    }
  }

  function printChecks(values, selected){
    selected = Array.isArray(selected) ? selected.filter(hasDisplayValue) : [];
    var ordered = (Array.isArray(values) ? values : []).filter(function(value){ return selected.indexOf(value) !== -1; });
    selected.forEach(function(value){ if(ordered.indexOf(value) === -1) ordered.push(value); });
    if(!ordered.length) return '<span class="dr-print-empty">—</span>';
    return ordered.map(function(value){
      return '<span class="dr-print-choice"><i class="dr-box on"></i>'+esc(arabicValue(value, ""))+'</span>';
    }).join(" ");
  }
  function printField(label, value){
    return '<div class="dr-print-field"><span class="dr-print-label">'+esc(label)+': </span><span class="dr-dot">'+esc(arabicValue(value, ""))+'</span></div>';
  }
  function printTable(columns, rows){
    rows = Array.isArray(rows) ? rows : [];
    if(!rows.length) rows = [{}];
    return '<table class="dr-print-table"><thead><tr>'+columns.map(function(c){ return '<th>'+esc(c.label)+'</th>'; }).join("")+'</tr></thead><tbody>'+ rows.map(function(row){
      return '<tr>'+columns.map(function(c){ return '<td>'+esc(arabicValue(row && row[c.key], ""))+'</td>'; }).join("")+'</tr>';
    }).join("")+'</tbody></table>';
  }
  function printSection(title, body){ return '<section class="dr-print-section"><h3>'+esc(title)+'</h3>'+body+'</section>'; }
  function printImagesSection(images){
    images = images || {front:null,back:null};
    var cards = ["front","back"].map(function(side){
      var record = images[side];
      var label = side === "front" ? "صورة الوجه" : "صورة الظهر";
      var src = record && (record.__signedUrl || record.legacy_drive_url) || "";
      return '<div class="dr-print-image-card"><strong>'+esc(label)+'</strong>'+(src ? '<img src="'+esc(src)+'" alt="'+esc(label)+'">' : '<div class="dr-print-image-empty">لا توجد صورة محفوظة</div>')+'</div>';
    }).join("");
    return '<section class="dr-print-section dr-print-images-section"><h3>صور البطاقة الشخصية</h3><div class="dr-print-images">'+cards+'</div></section>';
  }
  function openPrintShell(){
    var printWindow = null;
    try{ printWindow = window.open("", "_blank"); }catch(_){ printWindow = null; }
    if(!printWindow){
      toast("المتصفح منع نافذة الطباعة. اسمح بالنوافذ المنبثقة ثم أعد المحاولة.", "warning", 7000);
      return null;
    }
    writePrintDocument(printWindow, '<div class="dr-print-page"><div class="dr-print-title">جاري تجهيز الطباعة...</div></div>', false);
    return printWindow;
  }
  function printCss(){
    return [
      "@page{size:A4 portrait;margin:0}",
      "html,body{margin:0;padding:0;background:#fff;color:#000}",
      "body{direction:rtl;font-family:Arial,Tahoma,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}",
      ".no-print{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;justify-content:center;padding:8px;background:#f8fafc;border-bottom:1px solid #cbd5e1;font-family:Arial,Tahoma,sans-serif}",
      ".no-print button{border:1px solid #111827;border-radius:6px;background:#111827;color:#fff;padding:8px 14px;font-weight:900;cursor:pointer}",
      ".dr-print-page{width:210mm;min-height:297mm;margin:0 auto;padding:10mm;box-sizing:border-box;background:#fff}",
      ".dr-print-title{text-align:center;border:2px solid #000;padding:7px;margin-bottom:8px;font-size:22px;font-weight:900}",
      ".dr-print-meta{display:grid;grid-template-columns:1fr 1fr;border:1px solid #000;margin-bottom:7px}",
      ".dr-print-meta div{padding:5px;border-left:1px solid #000}",
      ".dr-print-section{border:1.5px solid #000;margin-bottom:7px;break-inside:avoid;page-break-inside:avoid}",
      ".dr-print-section h3{margin:0;background:#d9d9d9;border-bottom:1px solid #000;padding:5px;font-size:15px}",
      ".dr-print-grid{display:grid;grid-template-columns:repeat(3,1fr)}",
      ".dr-print-field{border-left:1px solid #000;border-bottom:1px solid #000;padding:5px;min-height:25px}",
      ".dr-print-label{font-weight:900}",
      ".dr-dot{border-bottom:1px dotted #000;min-height:18px;display:inline-block;min-width:95px}",
      ".dr-print-table{width:100%;border-collapse:collapse}",
      ".dr-print-table th,.dr-print-table td{border:1px solid #000;padding:5px;text-align:right;vertical-align:top}",
      ".dr-print-table th{background:#eee}",
      ".dr-print-choice{display:inline-block;white-space:nowrap;margin-inline-end:8px}",
      ".dr-box{display:inline-block;width:11px;height:11px;border:1px solid #000;margin:0 4px -1px 5px}",
      ".dr-box.on{background:#111}",
      ".dr-print-empty{color:#444}",
      ".dr-print-story{min-height:95px;white-space:pre-wrap;line-height:1.8;padding:7px}",
      ".dr-print-images-section{break-inside:avoid;page-break-inside:avoid}",
      ".dr-print-images{display:grid;grid-template-columns:1fr 1fr;gap:7mm;padding:7mm}",
      ".dr-print-image-card{border:1px solid #000;padding:4mm;text-align:center;break-inside:avoid;page-break-inside:avoid}",
      ".dr-print-image-card strong{display:block;margin-bottom:3mm}",
      ".dr-print-image-card img{display:block;width:100%;height:65mm;object-fit:contain;background:#fff}",
      ".dr-print-image-empty{height:65mm;display:grid;place-items:center;border:1px dashed #777;color:#555}",
      "@media print{.no-print{display:none!important}.dr-print-page{margin:0;width:210mm;min-height:297mm;box-shadow:none}}"
    ].join("\n");
  }
  function writePrintDocument(printWindow, bodyHtml, autoPrint, documentTitle){
    if(!printWindow || !printWindow.document) return;
    var script = autoPrint ? '<script>(function(){var done=false;function printNow(){if(done)return;done=true;setTimeout(function(){window.focus();window.print();},250)}function waitImages(){var imgs=Array.prototype.slice.call(document.images||[]);if(!imgs.length){printNow();return}var pending=imgs.length;var finish=function(){pending-=1;if(pending<=0)printNow()};imgs.forEach(function(img){if(img.complete){finish();return}img.addEventListener("load",finish,{once:true});img.addEventListener("error",finish,{once:true})});setTimeout(printNow,4500)}function ready(){if(document.fonts&&document.fonts.ready){document.fonts.ready.then(waitImages).catch(waitImages)}else{waitImages()}}if(document.readyState==="complete")ready();else window.addEventListener("load",ready,{once:true})})();<\/script>' : "";
    printWindow.document.open();
    printWindow.document.write('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(documentTitle || "بحث حالة تفصيلي")+'</title><style>'+printCss()+'</style></head><body><div class="no-print"><button type="button" onclick="window.print()">طباعة / حفظ PDF</button><span>اترك هذه الصفحة مفتوحة حتى انتهاء تحميل الصور والحفظ.</span></div>'+bodyHtml+script+'</body></html>');
    printWindow.document.close();
  }
  function printResearch(row, printWindow, images){
    if(!can("canExportPDF")){ toast("ليس لديك صلاحية تصدير PDF", "warning"); if(printWindow&&!printWindow.closed)printWindow.close(); return; }
    if(!printWindow){
      printWindow = openPrintShell();
      if(!printWindow) return;
    }
    var body = '<div class="dr-print-page">'+
      '<div class="dr-print-title">بحث حالة تفصيلي</div>'+
      '<div class="dr-print-meta"><div><strong>كود البحث:</strong> '+esc(arabicValue(row.research_code, ""))+'</div><div><strong>تاريخ الطباعة:</strong> '+esc(new Date().toLocaleString("ar-EG"))+'</div></div>'+
      printSection("1. البيانات الأساسية", '<div class="dr-print-grid">'+
        printField("الاسم", row.beneficiary_name)+printField("الرقم القومي", row.national_id)+printField("السن", row.calculated_age)+
        printField("الموبايل", row.phone)+printField("المنطقة", regionNameOf(row))+printField("القرية / العنوان", row.village_address)+
        '<div class="dr-print-field"><span class="dr-print-label">التعليم: </span>'+printChecks(EDUCATION, row.education ? [normalizeEducation(row.education)] : [])+'</div></div>')+
      printSection("2. الحالة الاجتماعية", '<div class="dr-print-grid">'+
        '<div class="dr-print-field"><span class="dr-print-label">الحالة: </span>'+printChecks(MARITAL, row.marital_status ? [row.marital_status] : [])+'</div>'+
        printField("اسم الزوج / الزوجة", row.spouse_name)+printField("عدد الأبناء", row.children_count)+'</div>'+
        printTable([{key:"name",label:"الاسم"},{key:"relation",label:"الصلة"},{key:"age",label:"السن"},{key:"education",label:"التعليم"},{key:"health_note",label:"الحالة الصحية / ملاحظة"}], row.family_members))+
      printSection("3. الحالة الاقتصادية", '<div class="dr-print-grid">'+
        printField("العمل", row.work)+printField("الدخل من هذا العمل", row.work_income)+printField("مصدر دخل آخر", row.other_income_source)+
        printField("معاش / مرتب / نفقة", row.has_pension)+printField("القيمة", row.pension_value)+
        '<div class="dr-print-field"><span class="dr-print-label">أملاك / أصول: </span>'+printChecks(ASSETS, row.assets)+'</div>'+
        printField("تفاصيل الأملاك", row.assets_details)+printField("توجد ديون", row.has_debts)+printField("مجدولة", row.debts_scheduled)+
        printField("إجمالي الديون", row.debts_total)+printField("سبب الديون", row.debts_reason)+printField("الصلة بالدائن", row.creditor_relation)+'</div>')+
      printSection("4. الحالة السكنية", '<div class="dr-print-grid">'+
        printField("نوع السكن", row.housing_type)+printField("قيمة الإيجار", row.rent_value)+printField("عدد الغرف", row.rooms_count)+
        printField("حالة السكن", row.housing_condition)+printField("نوع السقف", row.roof_type)+
        '<div class="dr-print-field"><span class="dr-print-label">المرافق: </span>'+printChecks(UTILITIES, row.utilities)+'</div>'+
        printField("ملحوظة", row.housing_notes)+'</div>')+
      printSection("5. الحالة الصحية", '<div class="dr-print-grid">'+printField("تأمين صحي", row.has_health_insurance)+printField("مرض مزمن", row.has_chronic_disease)+'</div>'+
        printTable([{key:"patient_name",label:"اسم المريض"},{key:"disease_details",label:"تفاصيل المرض"},{key:"treatment_cost",label:"تكلفة العلاج"}], row.chronic_patients))+
      printSection("6. قصة الأسرة", '<div class="dr-print-story">'+esc(arabicValue(row.family_story, ""))+'</div>')+
      printImagesSection(images)+
      '</div>';
    writePrintDocument(printWindow, body, true, detailedResearchFileName("استمارة",row.beneficiary_name || row.research_code || "الحالة","pdf").replace(/\.pdf$/i,""));
  }

  function detailedToMedicalRow(row){
    return {
      __detailedResearch:true,
      __medicalKey:MEDICAL_KEY_PREFIX + row.id,
      id:row.id,
      researchCode:row.research_code,
      name:row.beneficiary_name || "",
      nationalId:row.national_id || "",
      phone:row.phone || "",
      region:regionNameOf(row) || row.village_address || "",
      address:row.village_address || "",
      age:row.calculated_age == null ? "" : row.calculated_age
    };
  }
  function detailedRowsForMedical(){
    return rowsCache.map(detailedToMedicalRow);
  }
  function getDetailedByMedicalKey(key){
    key = String(key || "");
    if(key.indexOf(MEDICAL_KEY_PREFIX) !== 0) return null;
    var id = key.slice(MEDICAL_KEY_PREFIX.length);
    var row = rowsCache.find(function(item){ return String(item.id) === id; });
    return row ? detailedToMedicalRow(row) : null;
  }
  function medicalOptions(query, selected){
    var q = String(query || "").trim().toLowerCase();
    return detailedRowsForMedical().filter(function(row){
      var hay = [row.researchCode,row.name,row.nationalId,row.phone,row.address].join(" ").toLowerCase();
      return !q || hay.indexOf(q) !== -1;
    }).map(function(row){
      return '<option '+(String(row.__medicalKey) === String(selected || "") ? "selected" : "")+' value="'+esc(row.__medicalKey)+'">بحث تفصيلي - '+esc(row.name || "بدون اسم")+' - '+esc(row.researchCode || "")+'</option>';
    }).join("");
  }
  function openMedicalFromResearch(row){
    if(!confirm("فتح استمارة إضافة خدمة طبية وملء بيانات البحث التفصيلي؟ لن يتم إنشاء الطلب إلا بعد تأكيد الحفظ.")) return;
    window.SONA3_DETAILED_RESEARCH_MEDICAL_DRAFT = detailedToMedicalRow(row);
    if(window.SONA3_NAVIGATION_MANAGER && typeof window.SONA3_NAVIGATION_MANAGER.navigate === "function"){
      window.SONA3_NAVIGATION_MANAGER.navigate("medicalForm", {mode:"add"});
    }else if(typeof window.openMedicalFormRoute === "function"){
      window.openMedicalFormRoute("add");
    }else{
      fillMedicalDraftWhenReady(0);
    }
  }
  function fillMedicalDraftWhenReady(tries){
    var add = $("medAddBtn");
    if(add && !$("medForm")) add.click();
    var form = $("medForm");
    var draft = window.SONA3_DETAILED_RESEARCH_MEDICAL_DRAFT;
    if(form && draft){
      setVal("medRequestMode", "linked");
      if($("medRequestMode")) $("medRequestMode").dispatchEvent(new Event("change", {bubbles:true}));
      var select = $("medLinkedCase");
      if(select && !Array.from(select.options).some(function(o){ return o.value === draft.__medicalKey; })){
        select.insertAdjacentHTML("beforeend", '<option value="'+esc(draft.__medicalKey)+'">بحث تفصيلي - '+esc(draft.name)+' - '+esc(draft.researchCode)+'</option>');
      }
      setVal("medLinkedCase", draft.__medicalKey);
      setVal("medCaseName", draft.name + (draft.researchCode ? " - " + draft.researchCode : ""));
      setVal("medRegion", draft.region);
      setVal("medAddress", draft.address);
      setVal("medBeneficiaryName", draft.name);
      setVal("medPhone", draft.phone);
      setVal("medNationalId", draft.nationalId);
      setVal("medAge", draft.age);
      setVal("medSource", draft.researchCode || "بحث حالة تفصيلي");
      setVal("medRelation", "نفس الشخص");
      toast("تم ملء بيانات البحث التفصيلي داخل نموذج الخدمة الطبية. راجع البيانات ثم اضغط حفظ.", "success", 5000);
      return;
    }
    if(tries < 40) setTimeout(function(){ fillMedicalDraftWhenReady(tries + 1); }, 250);
  }

  async function preloadForMedical(){
    try{ return await listRows(""); }catch(error){ console.warn("detailed researches preload skipped", error); return rowsCache; }
  }
  function activateDetailedResearchTab(){
    ensureStyles(); ensureSection();
    if(typeof window.closeSidebar === "function") window.closeSidebar();
    document.body.classList.remove("home-view", "settings-mode", "distribution-mode");
    document.querySelectorAll(".tab-btn").forEach(function(btn){ btn.classList.remove("active"); });
    document.querySelectorAll(".tab-content").forEach(function(tab){ tab.classList.remove("active"); });
    $("detailedResearch").classList.add("active");
    if(typeof window.updateQuickNav === "function") window.updateQuickNav("detailedResearch");
  }

  function openDetailedResearch(){
    if(!can("canDetailedSearch")){ toast("ليس لديك صلاحية البحث التفصيلي", "warning"); return; }
    renderListSkeleton();
    activateDetailedResearchTab();
    refreshList();
    safe(function(){ window.scrollTo({top:0, behavior:"smooth"}); });
  }

  async function openFromMainSearch(id){
    if(!can("canDetailedSearch")){ toast("ليس لديك صلاحية البحث التفصيلي", "warning"); return; }
    if(!id){ toast("تعذر تحديد سجل البحث التفصيلي", "error"); return; }
    renderListSkeleton();
    activateDetailedResearchTab();
    await refreshList();
    await openView(id);
    safe(function(){ window.scrollTo({top:0, behavior:"smooth"}); });
  }
  function patchNavigation(){
    ensureStyles(); ensureSection();
    var side = $("sideDetailedResearchItem");
    if(side) side.dataset.v537 = "1";
  }
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", function(){ patchNavigation(); preloadForMedical(); }, {once:true});
  }else{
    patchNavigation();
    preloadForMedical();
  }
  window.openDetailedResearch = openDetailedResearch;
  window.SONA3_DETAILED_RESEARCH = {
    open:openDetailedResearch,
    openFromMainSearch:openFromMainSearch,
    reload:refreshList,
    listRows:listRows,
    searchFromMain:searchRowsForMain,
    preloadForMedical:preloadForMedical,
    medicalOptions:medicalOptions,
    getByMedicalKey:getDetailedByMedicalKey,
    isDetailedKey:function(key){ return String(key || "").indexOf(MEDICAL_KEY_PREFIX) === 0; }
  };
})();

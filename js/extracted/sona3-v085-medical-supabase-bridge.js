/* Sona3 v085/v6.1.6 - Supabase persistence bridge with RLS-safe attachment archive and upload stability.
   Keeps the tested interface and replaces local CRUD when the medical tables exist. */
(function(){
  "use strict";
  if(window.__SONA3_V085_MEDICAL_SUPABASE__) return;
  window.__SONA3_V085_MEDICAL_SUPABASE__ = true;

  const VERSION = "v085 medical Supabase";
  const CONFIG = window.SONA3_CONFIG || {};
  const SUPABASE_URL = CONFIG.supabaseUrl || "https://rnliavliecgcfpocriya.supabase.co";
  const ANON_KEY = CONFIG.supabaseAnonKey || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJubGlhdmxpZWNnY2Zwb2NyaXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NDQ4NDksImV4cCI6MjA5NzUyMDg0OX0.RLARW5ieM487Tyi2Eh-15hg7S_VYHWk8mtG6i1R7Z7I";
  const R2_WORKER_URL = CONFIG.r2WorkerUrl || "https://sona3-images-worker-test.dr-karimelshenawy.workers.dev";
  const SESSION_KEY = "sona3_v067_supabase_session";
  const STORE_KEY = "sona3.medicalServices.v083";
  const MIGRATION_KEY = "sona3.medicalServices.v085.migrated";
  const STRICT_SUPABASE_ONLY = CONFIG.strictSupabaseOnly !== false && CONFIG.enableMedicalLocalFallback !== true;
  const MEDICAL_UNAVAILABLE_MESSAGE = "الخدمات الطبية غير مفعلة حاليًا. يجب تجهيز جداول الخدمات الطبية في التخزين الرئيسي قبل الحفظ أو التعديل.";
  const REQUEST_TIMEOUT_MS = 20000;
  const R2_UPLOAD_TIMEOUT_MS = 30000;
  const BACKGROUND_REFRESH_TIMEOUT_MS = 12000;
  const OPTIONAL_FINANCIAL_COLUMNS = ["expected_cost", "requested_amount", "approved_amount", "paid_amount"];

  let remoteReady = null;
  let remoteItems = [];
  let regionsByName = null;
  let opening = false;
  let loadedOnce = false;
  const oldOpenMedical = window.openMedicalServices;

  function safe(fn, fallback){ try{return fn();}catch(_){return fallback;} }
  function $(id){ return document.getElementById(id); }
  function nowIso(){ return new Date().toISOString(); }
  function session(){ return safe(function(){return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null");}, null); }
  function token(){ const s = session(); return s && s.access_token || ""; }
  function userId(){
    const s = session();
    return s && s.user && s.user.id ||
      safe(function(){return currentUser && (currentUser.id || currentUser.userId);}, null);
  }
  function currentProfileName(){
    const user = safe(function(){return window.currentUser || window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser();}, null) || {};
    return user.displayName || user.display_name || user.username || "";
  }
  async function loadProfileNames(ids){
    return window.SONA3_PROFILE_RESOLVER.resolve(ids,{
      request:request,
      headers:headers,
      currentUserId:userId(),
      currentUserName:currentProfileName(),
      context:"medical profile"
    });
  }
  function toast(message, type, ms){
    if(typeof window.showToast === "function") window.showToast(message, type || "info", ms || 3500);
    else if(type === "error") alert(message);
  }
  function headers(prefer){
    const out = {
      apikey: ANON_KEY,
      Authorization: "Bearer " + (token() || ANON_KEY),
      "Content-Type": "application/json"
    };
    if(prefer) out.Prefer = prefer;
    return out;
  }
  function timeoutError(message){
    const error = new Error(message || "انتهت مهلة الاتصال بالنظام. تحقق من الشبكة ثم أعد المحاولة.");
    error.code = "SONA3_TIMEOUT";
    return error;
  }
  function withDeadline(promise, timeoutMs, message){
    let timer = null;
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function(_, reject){
        timer = setTimeout(function(){reject(timeoutError(message));}, Math.max(1000, Number(timeoutMs) || REQUEST_TIMEOUT_MS));
      })
    ]).finally(function(){if(timer) clearTimeout(timer);});
  }
  async function fetchWithTimeout(url, options, timeoutMs, message){
    const requestOptions = Object.assign({}, options || {});
    const externalSignal = requestOptions.signal;
    if(typeof AbortController !== "function"){
      return withDeadline(fetch(url, requestOptions), timeoutMs, message);
    }
    const controller = new AbortController();
    let externalAbort = null;
    if(externalSignal){
      if(externalSignal.aborted) controller.abort();
      else{
        externalAbort = function(){controller.abort();};
        externalSignal.addEventListener("abort", externalAbort, {once:true});
      }
    }
    requestOptions.signal = controller.signal;
    const timer = setTimeout(function(){controller.abort();}, Math.max(1000, Number(timeoutMs) || REQUEST_TIMEOUT_MS));
    try{
      return await fetch(url, requestOptions);
    }catch(error){
      if(controller.signal.aborted && !(externalSignal && externalSignal.aborted)){
        throw timeoutError(message);
      }
      throw error;
    }finally{
      clearTimeout(timer);
      if(externalSignal && externalAbort) externalSignal.removeEventListener("abort", externalAbort);
    }
  }
  function normalizeRequestError(data, response){
    const rawMessage = data && (data.message || data.error_description || data.error) || "تعذر الاتصال بالنظام";
    const columnMatch = String(rawMessage).match(/column\s+["']?([a-z_]+)["']?/i);
    const column = columnMatch && columnMatch[1] || "";
    const isOptionalFinanceConstraint = data && data.code === "23502" && OPTIONAL_FINANCIAL_COLUMNS.indexOf(column) >= 0;
    const message = isOptionalFinanceConstraint
      ? "قاعدة البيانات ما زالت تفرض إدخال قيمة في أحد الحقول المالية الاختيارية (" + column + "). يجب إلغاء NOT NULL عن الحقول المالية في جدول medical_requests."
      : rawMessage;
    const error = new Error(message);
    error.status = response && response.status || 0;
    error.code = data && data.code || "";
    error.column = column;
    return error;
  }
  async function request(path, options){
    const requestOptions = Object.assign({}, options || {});
    const timeoutMs = Number(requestOptions.timeoutMs) || REQUEST_TIMEOUT_MS;
    delete requestOptions.timeoutMs;
    const response = await fetchWithTimeout(
      SUPABASE_URL + path,
      requestOptions,
      timeoutMs,
      "انتهت مهلة الاتصال بقاعدة البيانات. لم يتم تأكيد اكتمال العملية."
    );
    const text = await response.text();
    let data = null;
    if(text){ try{data = JSON.parse(text);}catch(_){data = text;} }
    if(!response.ok) throw normalizeRequestError(data, response);
    return data;
  }
  function isMissingTable(error){
    return !!error && (
      error.status === 404 ||
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      /medical_requests|schema cache|does not exist/i.test(error.message || "")
    );
  }
  function readLocal(){
    const rows = safe(function(){return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");}, []);
    return Array.isArray(rows) ? rows : [];
  }
  function writeLocal(rows){
    if(STRICT_SUPABASE_ONLY) return;
    localStorage.setItem(STORE_KEY, JSON.stringify(rows || []));
  }
  function syncRemoteToLegacyStore(rows){
    // الروابط الموقعة قصيرة العمر ولا يجوز حفظها في localStorage.
    const safeRows=(Array.isArray(rows)?rows:[]).map(function(row){
      const copy=Object.assign({},row);
      copy.attachmentRecords=(row.attachmentRecords||[]).map(function(attachment){
        const safeAttachment=Object.assign({},attachment);delete safeAttachment.url;delete safeAttachment.r2Key;return safeAttachment;
      });
      return copy;
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(safeRows));
  }
  function numberValue(value){
    const n = Number(String(value == null ? "" : value).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  function nullableNumberValue(value){
    if(value === null || value === undefined || String(value).trim() === "") return null;
    const n = Number(String(value).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  function localId(){
    return "MED-" + Date.now().toString(36).toUpperCase() + "-" +
      Math.random().toString(36).slice(2,6).toUpperCase();
  }
  function caseRows(){
    const fromWindow = Array.isArray(window.allRows) ? window.allRows : null;
    const fromLexical = safe(function(){return Array.isArray(allRows) ? allRows : null;}, null);
    return (fromWindow || fromLexical || []).filter(Boolean);
  }
  function caseKey(row){ return String(row && (row[10] || row.__supabaseId || row.id) || ""); }
  function selectedCase(key){
    const medicalApi = window.SONA3_V616_MEDICAL || window.SONA3_V615_MEDICAL || window.SONA3_V614_MEDICAL;
    if(medicalApi && typeof medicalApi.resolveCase === "function"){
      const resolved = medicalApi.resolveCase(key);
      if(resolved) return resolved;
    }
    if(isDetailedResearchKey(key)) return selectedDetailedResearch(key);
    return caseRows().find(function(row){return caseKey(row) === String(key || "");}) || null;
  }
  function isDetailedResearchKey(key){
    return !!(window.SONA3_DETAILED_RESEARCH && window.SONA3_DETAILED_RESEARCH.isDetailedKey && window.SONA3_DETAILED_RESEARCH.isDetailedKey(key));
  }
  function selectedDetailedResearch(key){
    const medicalApi = window.SONA3_V616_MEDICAL || window.SONA3_V615_MEDICAL || window.SONA3_V614_MEDICAL;
    if(medicalApi && typeof medicalApi.resolveCase === "function"){
      const resolved = medicalApi.resolveCase(key);
      if(resolved && resolved.__detailedResearch) return resolved;
    }
    return window.SONA3_DETAILED_RESEARCH && window.SONA3_DETAILED_RESEARCH.getByMedicalKey
      ? window.SONA3_DETAILED_RESEARCH.getByMedicalKey(key)
      : null;
  }
  function medicalPermission(permission){
    if(window.SONA3_MEDICAL_PERMISSION_V607 && typeof window.SONA3_MEDICAL_PERMISSION_V607.has === "function") return window.SONA3_MEDICAL_PERMISSION_V607.has(permission);
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function") return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    return safe(function(){ return !!(window.userHasPermission && window.userHasPermission(permission)); }, false);
  }
  function canDeleteMedical(){ return medicalPermission("canDeleteMedical"); }

  async function loadRegionMap(){
    if(regionsByName) return regionsByName;
    const rows = await request("/rest/v1/regions?select=id,name&deleted_at=is.null&is_active=eq.true", {
      headers: headers()
    });
    regionsByName = {};
    (rows || []).forEach(function(region){
      regionsByName[String(region.name || "").trim().toLowerCase()] = region.id;
    });
    return regionsByName;
  }
  async function regionId(name){
    if(!name) return null;
    const map = await loadRegionMap();
    return map[String(name).trim().toLowerCase()] || null;
  }

  function attachmentUrl(row){
    if(row && row.__signedUrl) return row.__signedUrl;
    return "";
  }
  function remoteToLocal(row, attachmentMap, profileMap){
    profileMap = profileMap || {};
    const attachments = attachmentMap[row.id] || [];
    return {
      id: row.id,
      medicalId: row.legacy_medical_id,
      requestMode: row.linked_case_id || row.linked_legacy_case_id || row.linked_research_id ? "linked" : "independent",
      linkedCaseKey: row.linked_source_type === "detailed_research" && row.linked_research_id ? "DRSEARCH:" + row.linked_research_id : (row.linked_legacy_case_id || row.linked_case_id || ""),
      linkedCaseId: row.linked_case_id || "",
      linkedLegacyCaseId: row.linked_legacy_case_id || "",
      linkedSourceType: row.linked_source_type || "case",
      linkedResearchId: row.linked_research_id || "",
      linkedResearchCode: row.linked_research_code || "",
      caseName: row.case_name || "",
      caseId: row.linked_legacy_case_id || "",
      region: row.beneficiary_region_name || "",
      regionId: row.beneficiary_region_id || "",
      address: row.beneficiary_address || "",
      source: row.source || "",
      beneficiaryName: row.beneficiary_name || "",
      relation: row.beneficiary_relation || "",
      age: row.beneficiary_age == null ? "" : row.beneficiary_age,
      gender: row.beneficiary_gender || "",
      phone: row.beneficiary_phone || "",
      nationalId: row.beneficiary_national_id || "",
      serviceTypes: row.service_types || [],
      otherService: row.other_service_type || "",
      requestNature: row.request_nature || "تنفيذ مرة واحدة",
      diagnosis: row.diagnosis || "",
      specialty: row.specialty || "",
      priority: row.priority || "عادي",
      providerName: row.provider_name || "",
      status: row.request_status || "جديد",
      expectedCost: row.expected_cost == null ? null : row.expected_cost,
      requestedAmount: row.requested_amount == null ? null : row.requested_amount,
      approvedAmount: row.approved_amount == null ? null : row.approved_amount,
      paidAmount: row.paid_amount == null ? null : row.paid_amount,
      attachments: attachments.map(function(a){
        return [a.attachment_type || "مرفق طبي", a.file_name || "ملف"].join(": ");
      }),
      attachmentRecords: attachments.map(function(a){
        return {
          id:a.id, type:a.attachment_type || "مرفق طبي", name:a.file_name,
          url:attachmentUrl(a), originalUrl:attachmentUrl(a), mimeType:a.mime_type || a.content_type || "", r2Key:a.r2_key, signedUnavailable:!!(a.r2_key && !a.__signedUrl)
        };
      }),
      notes: row.notes || "",
      createdBy: row.created_by || "",
      createdByName: profileMap[String(row.created_by || "")] || "",
      updatedBy: row.updated_by || "",
      updatedByName: profileMap[String(row.updated_by || "")] || "",
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  async function loadRemote(){
    const warnings = [];
    const rows = await request(
      "/rest/v1/medical_requests?select=*&deleted_at=is.null&order=created_at.desc",
      {headers:headers()}
    );
    let attachmentRows = [];
    try{
      attachmentRows = await request(
        "/rest/v1/medical_request_attachments?select=*&deleted_at=is.null&order=created_at.asc",
        {headers:headers()}
      ) || [];
    }catch(error){
      warnings.push("تعذر تحميل المرفقات");
      console.warn("v085 medical attachments partial load", error);
    }
    const r2Attachments = (attachmentRows || []).filter(function(item){return item && item.r2_key;});
    if(r2Attachments.length && window.SONA3_SECURE_IMAGES){
      try{
        const signed = await withDeadline(
          window.SONA3_SECURE_IMAGES.signBatch(r2Attachments.map(function(item){return item.r2_key;})),
          8000,
          "انتهت مهلة تجهيز روابط صور الخدمات الطبية."
        );
        r2Attachments.forEach(function(item){item.__signedUrl = signed[item.r2_key] || "";});
      }catch(error){
        warnings.push("تعذر تجهيز روابط بعض الصور");
        console.warn("v085 medical signed URLs partial load", error);
      }
    }
    const map = {};
    (attachmentRows || []).forEach(function(item){
      (map[item.medical_request_id] = map[item.medical_request_id] || []).push(item);
    });
    let profileMap = {};
    try{
      profileMap = await withDeadline(
        loadProfileNames((rows || []).reduce(function(ids,row){if(row.created_by)ids.push(row.created_by);if(row.updated_by)ids.push(row.updated_by);return ids;}, [])),
        8000,
        "انتهت مهلة تحميل أسماء المستخدمين."
      ) || {};
    }catch(error){
      warnings.push("تعذر تحميل أسماء منشئي الطلبات");
      console.warn("v085 medical profiles partial load", error);
    }
    remoteItems = (rows || []).map(function(row){return remoteToLocal(row, map, profileMap);});
    if(window.SONA3_REGION_SCOPE_V619 && typeof window.SONA3_REGION_SCOPE_V619.filterByRegion === "function"){
      remoteItems = window.SONA3_REGION_SCOPE_V619.filterByRegion(remoteItems);
    }
    syncRemoteToLegacyStore(remoteItems);
    loadedOnce = true;
    document.dispatchEvent(new CustomEvent("sona3:medical-data-updated", {detail:{items:remoteItems.slice(), source:"supabase", partial:warnings.length>0, warnings:warnings}}));
    return remoteItems;
  }
  async function detectRemote(){
    if(remoteReady !== null) return remoteReady;
    if(!token()){
      remoteReady = false;
      if(STRICT_SUPABASE_ONLY) throw new Error("سجل الدخول أولًا قبل فتح الخدمات الطبية.");
      return false;
    }
    try{
      await request("/rest/v1/medical_requests?select=id&limit=1", {headers:headers()});
      remoteReady = true;
    }catch(error){
      if(isMissingTable(error)){
        remoteReady = false;
        if(STRICT_SUPABASE_ONLY) throw new Error(MEDICAL_UNAVAILABLE_MESSAGE);
      }else{
        throw error;
      }
    }
    return remoteReady;
  }

  async function localToPayload(item){
    const explicitResearchId = String(item.linkedResearchId || "").trim();
    const explicitResearchCode = String(item.linkedResearchCode || "").trim();
    const linked = item.requestMode === "linked" || !!item.linkedCaseKey || !!explicitResearchId;
    const linkedDetailed = linked && (isDetailedResearchKey(item.linkedCaseKey) || !!explicitResearchId);
    const detailedRow = linkedDetailed ? selectedDetailedResearch(item.linkedCaseKey) : null;
    const linkedRow = linked ? selectedCase(item.linkedCaseKey) : null;
    return {
      legacy_medical_id: item.medicalId || item.id || localId(),
      linked_source_type: linkedDetailed ? "detailed_research" : "case",
      linked_case_id: linkedDetailed ? null : (linkedRow && linkedRow.__supabaseId || item.linkedCaseId || null),
      linked_legacy_case_id: linked && !linkedDetailed ? (linkedRow && linkedRow[10] || item.linkedLegacyCaseId || item.caseId || (!item.linkedCaseId ? item.linkedCaseKey : null) || null) : null,
      linked_research_id: linkedDetailed ? (explicitResearchId || detailedRow && detailedRow.id || null) : null,
      linked_research_code: linkedDetailed ? (explicitResearchCode || detailedRow && detailedRow.researchCode || null) : null,
      case_name: linked ? (item.caseName || linkedRow && linkedRow[1] || null) : null,
      beneficiary_region_id: await regionId(item.region),
      beneficiary_region_name: item.region || null,
      beneficiary_address: item.address || null,
      source: item.source || null,
      beneficiary_name: item.beneficiaryName,
      beneficiary_relation: item.relation || null,
      beneficiary_age: item.age === "" || item.age == null ? null : Number(item.age),
      beneficiary_gender: item.gender || null,
      beneficiary_phone: item.phone || null,
      beneficiary_national_id: item.nationalId || null,
      service_types: item.serviceTypes || [],
      other_service_type: item.otherService || null,
      request_nature: item.requestNature || "تنفيذ مرة واحدة",
      diagnosis: item.diagnosis || null,
      specialty: item.specialty || null,
      priority: item.priority || "عادي",
      provider_name: item.providerName || null,
      request_status: item.status || "جديد",
      expected_cost: nullableNumberValue(item.expectedCost),
      requested_amount: nullableNumberValue(item.requestedAmount),
      approved_amount: nullableNumberValue(item.approvedAmount),
      paid_amount: nullableNumberValue(item.paidAmount),
      notes: item.notes || null,
      updated_by: userId()
    };
  }
  async function migrateLocalOnce(){
    if(localStorage.getItem(MIGRATION_KEY) === "done") return;
    const localRows = readLocal().filter(function(row){return row && row.beneficiaryName;});
    if(!localRows.length){
      localStorage.setItem(MIGRATION_KEY, "done");
      return;
    }
    const existing = await request(
      "/rest/v1/medical_requests?select=legacy_medical_id&deleted_at=is.null",
      {headers:headers()}
    );
    const ids = new Set((existing || []).map(function(row){return row.legacy_medical_id;}));
    let migrated = 0;
    for(const item of localRows){
      const medicalId = item.medicalId || item.id || localId();
      if(ids.has(medicalId)) continue;
      item.medicalId = medicalId;
      const payload = await localToPayload(item);
      payload.created_by = userId();
      await request("/rest/v1/medical_requests", {
        method:"POST",
        headers:headers("return=minimal"),
        body:JSON.stringify(payload)
      });
      migrated += 1;
    }
    localStorage.setItem(MIGRATION_KEY, "done");
    if(migrated) toast("تم نقل " + migrated + " طلب طبي من الهاتف إلى التخزين الرئيسي", "success", 4500);
  }

  function formValue(id){ return String($(id) && $(id).value || "").trim(); }
  function checkedValues(name){
    return Array.from(document.querySelectorAll('input[name="'+name+'"]:checked')).map(function(input){return input.value;});
  }
  function collectForm(){
    const linked = formValue("medRequestMode") === "linked";
    const linkedRow = linked ? selectedCase(formValue("medLinkedCase")) : null;
    return {
      medicalId: formValue("medMedicalIdView").startsWith("MED-") ? formValue("medMedicalIdView") : "",
      requestMode: linked ? "linked" : "independent",
      linkedCaseKey: linked ? formValue("medLinkedCase") : "",
      caseName: linked ? (formValue("medCaseName") || linkedRow && linkedRow[1] || "") : "",
      caseId: linked ? (linkedRow && linkedRow[10] || formValue("medLinkedCase")) : "",
      region: formValue("medRegion"),
      address: formValue("medAddress"),
      source: formValue("medSource"),
      beneficiaryName: formValue("medBeneficiaryName"),
      relation: formValue("medRelation"),
      age: formValue("medAge"),
      gender: formValue("medGender"),
      phone: formValue("medPhone"),
      nationalId: formValue("medNationalId"),
      serviceTypes: checkedValues("serviceTypes"),
      otherService: formValue("medOtherService"),
      requestNature: formValue("medRequestNature"),
      diagnosis: formValue("medDiagnosis"),
      specialty: formValue("medSpecialty"),
      priority: formValue("medPriority"),
      providerName: formValue("medProviderName"),
      status: formValue("medStatus"),
      expectedCost: formValue("medExpectedCost"),
      requestedAmount: formValue("medRequestedAmount"),
      approvedAmount: formValue("medApprovedAmount"),
      paidAmount: formValue("medPaidAmount"),
      notes: formValue("medNotes")
    };
  }
  async function uploadAttachment(file, medicalId, attachmentType, resourceId){
    if(!String(file.type || "").startsWith("image/")){
      throw new Error("المرفقات الحالية تقبل صور التقارير والروشتات والأشعة فقط");
    }
    const form = new FormData();
    form.append("file", file);
    form.append("caseId", medicalId);
    form.append("kind", "medical-attachment");
    form.append("resourceId", resourceId || "");
    const response = await fetchWithTimeout(R2_WORKER_URL + "/upload", {
      method:"POST",
      headers:{Authorization:"Bearer " + token()},
      body:form
    }, R2_UPLOAD_TIMEOUT_MS, "انتهت مهلة رفع المرفق. تم إيقاف المحاولة بدل استمرار التحميل دون نهاية.");
    const text = await response.text();
    let data = null;
    if(text){try{data=JSON.parse(text);}catch(_){data={error:text};}}
    if(!response.ok || !data || data.ok === false){
      throw new Error(data && (data.error || data.message) || "تعذر رفع المرفق");
    }
    return data;
  }
  function uploadProgress(detail){
    document.dispatchEvent(new CustomEvent("sona3:medical-upload-progress", {detail:detail || {}}));
  }
  async function saveOneAttachment(requestRow, file, type){
    const upload = await uploadAttachment(file, requestRow.legacy_medical_id, type, requestRow.id);
    await request("/rest/v1/medical_request_attachments", {
      method:"POST",
      headers:headers("return=minimal"),
      body:JSON.stringify({
        medical_request_id:requestRow.id,
        attachment_type:type || "مرفق طبي",
        file_name:file.name || "image",
        mime_type:file.type || null,
        size_bytes:file.size || null,
        r2_key:upload.key,
        public_url:null,
        uploaded_by:userId()
      })
    });
  }
  async function saveAttachments(requestRow, attachments, fallbackType){
    const normalized=(attachments||[]).map(function(item){return item&&item.file?{file:item.file,type:String(item.type||"مرفق طبي")||"مرفق طبي"}:{file:item,type:String(fallbackType||"مرفق طبي")||"مرفق طبي"};}).filter(function(item){return item.file;});
    const failed = [];
    let loaded = 0;
    uploadProgress({loaded:0,total:normalized.length,retry:false,done:false});
    for(const attachment of normalized){
      const file=attachment.file,type=attachment.type||"مرفق طبي";
      let saved = false;
      let lastError = null;
      for(let attempt=1; attempt<=3 && !saved; attempt++){
        try{
          if(attempt>1) uploadProgress({loaded:loaded,total:normalized.length,retry:true,file:file.name,attempt:attempt,done:false});
          await saveOneAttachment(requestRow, file, type);
          saved = true;
          loaded += 1;
          const fileState = window.SONA3_V616_MEDICAL_FILES || window.SONA3_V615_MEDICAL_FILES || window.SONA3_V614_MEDICAL_FILES;
          if(fileState && typeof fileState.markUploaded === "function") fileState.markUploaded(file);
          uploadProgress({loaded:loaded,total:normalized.length,retry:false,file:file.name,done:false});
        }catch(error){
          lastError = error;
          if(attempt<3) await new Promise(function(resolve){setTimeout(resolve, 450 * attempt);});
        }
      }
      if(!saved) failed.push({file:file,type:type,error:lastError});
    }
    uploadProgress({loaded:loaded,total:normalized.length,retry:false,done:true,failed:failed.length});
    if(failed.length){
      throw new Error("تعذر رفع " + failed.length + " صورة بعد إعادة المحاولة. تم الاحتفاظ بها لإعادة المحاولة فقط دون إعادة رفع الصور الناجحة.");
    }
  }
  function newRequestId(){
    if(window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(ch){var r=Math.random()*16|0,v=ch==="x"?r:(r&3|8);return v.toString(16);});
  }
  async function deleteAttachmentRecords(entries){
    const byId=new Map();
    (entries||[]).forEach(function(entry){var id=String(entry&&entry.id||entry||"").trim(),reason=String(entry&&entry.reason||"").trim();if(id)byId.set(id,{id:id,reason:reason});});
    for(const item of byId.values()){
      if(!item.reason || item.reason.length>500) throw new Error("سبب حذف أو أرشفة كل مرفق مطلوب وبحد أقصى 500 حرف");
      try{
        const result=await request("/rest/v1/rpc/archive_medical_attachment_v617", {
          method:"POST",
          headers:headers("return=representation"),
          body:JSON.stringify({target_attachment_id:item.id,reason:item.reason,operation:"archive",request_id:newRequestId()})
        });
        if(result && result.success === false) throw new Error(result.message || "رفض النظام أرشفة المرفق");
      }catch(error){
        if(error && (error.status === 404 || error.code === "PGRST202" || /archive_medical_attachment_v617|schema cache/i.test(error.message || ""))){
          throw new Error("يلزم تشغيل تحديث SQL الخاص بالإصدار v6.1.7 قبل أرشفة التقارير المرفقة.");
        }
        throw error;
      }
    }
  }
  function upsertSavedRemoteItem(saved, previous){
    const profileMap = {};
    const currentName = currentProfileName();
    if(saved.created_by && currentName) profileMap[String(saved.created_by)] = currentName;
    if(saved.updated_by && currentName) profileMap[String(saved.updated_by)] = currentName;
    const local = remoteToLocal(saved, {[saved.id]:[]}, profileMap);
    if(previous && Array.isArray(previous.attachmentRecords)){
      local.attachmentRecords = previous.attachmentRecords.slice();
      local.attachments = Array.isArray(previous.attachments) ? previous.attachments.slice() : [];
    }
    const index = remoteItems.findIndex(function(row){return String(row.id) === String(saved.id);});
    if(index >= 0) remoteItems.splice(index, 1, local);
    else remoteItems.unshift(local);
    if(window.SONA3_REGION_SCOPE_V619 && typeof window.SONA3_REGION_SCOPE_V619.filterByRegion === "function"){
      remoteItems = window.SONA3_REGION_SCOPE_V619.filterByRegion(remoteItems);
    }
    syncRemoteToLegacyStore(remoteItems);
    loadedOnce = true;
    return local;
  }
  function refreshRemoteAfterSave(){
    withDeadline(loadRemote(), BACKGROUND_REFRESH_TIMEOUT_MS, "انتهت مهلة تحديث قائمة الخدمات الطبية بعد الحفظ.")
      .catch(function(error){
        console.warn("v085 medical background refresh failed", error);
        toast("تم الحفظ بنجاح، لكن تعذر تحديث القائمة تلقائيًا. استخدم زر التحديث عند الحاجة.", "warning", 6000);
      });
  }

  function researchValue(research, camelKey, snakeKey){
    if(!research) return "";
    const value = research[camelKey] != null ? research[camelKey] : research[snakeKey];
    return value == null ? "" : value;
  }
  function normalizeLinkedResearchDraft(research, draft){
    research = research || {};
    draft = draft || {};
    const researchId = String(researchValue(research, "id", "id") || "").trim();
    const researchCode = String(researchValue(research, "researchCode", "research_code") || "").trim();
    const researchName = String(researchValue(research, "name", "beneficiary_name") || "").trim();
    if(!researchId) throw new Error("تعذر تحديد البحث التفصيلي المطلوب ربط الخدمة الطبية به");
    return {
      medicalId: draft.medicalId || localId(),
      requestMode:"linked",
      linkedCaseKey:"DRSEARCH:" + researchId,
      linkedResearchId:researchId,
      linkedResearchCode:researchCode,
      caseName:researchName,
      region:String(draft.region || researchValue(research, "region", "region_name") || "").trim(),
      address:String(draft.address || researchValue(research, "address", "village_address") || "").trim(),
      source:String(draft.source || researchCode || "بحث حالة تفصيلي").trim(),
      beneficiaryName:String(draft.beneficiaryName || researchName || "").trim(),
      relation:String(draft.relation || "نفس الشخص").trim(),
      age:draft.age == null ? "" : draft.age,
      gender:String(draft.gender || "").trim(),
      phone:String(draft.phone || "").trim(),
      nationalId:String(draft.nationalId || "").trim(),
      serviceTypes:Array.isArray(draft.serviceTypes) ? draft.serviceTypes.filter(Boolean) : [],
      otherService:String(draft.otherService || "").trim(),
      requestNature:String(draft.requestNature || "تنفيذ مرة واحدة").trim(),
      diagnosis:String(draft.diagnosis || "").trim(),
      specialty:String(draft.specialty || "").trim(),
      priority:String(draft.priority || "عادي").trim(),
      providerName:String(draft.providerName || "").trim(),
      status:String(draft.status || "جديد").trim(),
      expectedCost:draft.expectedCost == null ? "" : draft.expectedCost,
      requestedAmount:draft.requestedAmount == null ? "" : draft.requestedAmount,
      approvedAmount:draft.approvedAmount == null ? "" : draft.approvedAmount,
      paidAmount:draft.paidAmount == null ? "" : draft.paidAmount,
      notes:String(draft.notes || "").trim()
    };
  }
  async function createLinkedResearchRequest(research, draft, options){
    options = options || {};
    if(!medicalPermission("canAddMedical")) throw new Error("ليس لديك صلاحية إضافة طلب طبي");
    const ready = remoteReady === true ? true : await detectRemote();
    if(!ready) throw new Error(MEDICAL_UNAVAILABLE_MESSAGE);
    if(!loadedOnce) await loadRemote();
    const item = normalizeLinkedResearchDraft(research, draft);
    if(!item.beneficiaryName) throw new Error("اكتب اسم متلقي الخدمة");
    if(!item.serviceTypes.length && !item.otherService) throw new Error("اختر نوع خدمة واحدًا على الأقل");
    if(item.otherService && item.serviceTypes.indexOf("أخرى") === -1) item.serviceTypes.push("أخرى");
    const payload = await localToPayload(item);
    payload.created_by = userId();
    const rows = await request("/rest/v1/medical_requests", {
      method:"POST",
      headers:headers("return=representation"),
      body:JSON.stringify(payload)
    });
    const saved = rows && rows[0];
    if(!saved) throw new Error("لم يرجع الطلب الطبي بعد الحفظ");
    const local = upsertSavedRemoteItem(saved, null);
    let warning = "";
    const attachments = Array.isArray(draft && draft.attachments) ? draft.attachments : [];
    try{
      if(attachments.length) await saveAttachments(saved, attachments, draft.attachmentType || "مرفق طبي");
    }catch(error){
      warning = error && error.message || "تعذر استكمال رفع المرفقات";
      console.warn("v085 linked research medical attachment warning", error);
    }
    document.dispatchEvent(new CustomEvent("sona3:medical-saved", {detail:{id:saved.id, medicalId:saved.legacy_medical_id, linkedResearchId:item.linkedResearchId, partial:!!warning}}));
    if(!options.silent){
      if(warning) toast("تم حفظ الخدمة الطبية، لكن توجد ملاحظة في المرفقات: " + warning, "warning", 8000);
      else toast("تم حفظ الخدمة الطبية: " + saved.legacy_medical_id, "success");
    }
    if(options.refresh !== false) refreshRemoteAfterSave();
    return {row:local, saved:saved, warning:warning};
  }
  async function getRequestsByResearchId(researchId, options){
    researchId = String(researchId || "").trim();
    if(!researchId) return [];
    options = options || {};
    if(options.force || !loadedOnce) await ensureLoaded(!!options.force);
    return remoteItems.filter(function(row){ return String(row.linkedResearchId || "") === researchId; });
  }

  async function saveRemoteForm(){
    const form = $("medForm");
    if(!form) return;
    const existingId = String(form.dataset.id || "");
    const approvalOnly = form.dataset.approvalOnly === "1";
    if(existingId && approvalOnly && !medicalPermission("canApproveMedical")) throw new Error("ليس لديك صلاحية اعتماد الطلب الطبي");
    if(existingId && !approvalOnly && !medicalPermission("canEditMedical")) throw new Error("ليس لديك صلاحية تعديل الطلب الطبي");
    if(!existingId && !medicalPermission("canAddMedical")) throw new Error("ليس لديك صلاحية إضافة طلب طبي");
    const previous = remoteItems.find(function(row){return row.id === existingId;}) || {};
    const item = collectForm();
    if(existingId){
      if(item.requestMode === "linked" || (!$("medRequestMode") && previous.requestMode === "linked")){
        item.requestMode = "linked";
        item.linkedCaseKey = item.linkedCaseKey || previous.linkedCaseKey || "";
        item.linkedCaseId = previous.linkedCaseId || "";
        item.linkedLegacyCaseId = previous.linkedLegacyCaseId || previous.caseId || "";
        item.caseId = item.caseId || previous.caseId || previous.linkedLegacyCaseId || previous.linkedCaseKey || "";
        item.caseName = item.caseName || previous.caseName || "";
      }
      item.beneficiaryName = item.beneficiaryName || previous.beneficiaryName || "";
      if(!item.serviceTypes.length && Array.isArray(previous.serviceTypes)) item.serviceTypes = previous.serviceTypes.slice();
      if(!item.region) item.region = previous.region || "";
      if(!item.address) item.address = previous.address || "";
      if(!item.source) item.source = previous.source || "";
      if(!item.relation) item.relation = previous.relation || "";
      if(!item.nationalId) item.nationalId = previous.nationalId || "";
      if(!item.phone) item.phone = previous.phone || "";
      if(item.age === "" || item.age == null) item.age = previous.age == null ? "" : previous.age;
    }
    if(!item.beneficiaryName) throw new Error("اكتب اسم متلقي الخدمة");
    if(!item.serviceTypes.length) throw new Error("اختر نوع خدمة واحدًا على الأقل");
    if(item.requestMode === "linked" && !item.linkedCaseKey) throw new Error("اختر الحالة الاجتماعية المرتبطة");

    item.medicalId = previous.medicalId || item.medicalId || localId();
    const payload = await localToPayload(item);
    let saved;
    if(existingId){
      const rows = await request("/rest/v1/medical_requests?id=eq." + encodeURIComponent(existingId), {
        method:"PATCH",
        headers:headers("return=representation"),
        body:JSON.stringify(payload)
      });
      saved = rows && rows[0];
    }else{
      payload.created_by = userId();
      const rows = await request("/rest/v1/medical_requests", {
        method:"POST",
        headers:headers("return=representation"),
        body:JSON.stringify(payload)
      });
      saved = rows && rows[0];
    }
    if(!saved) throw new Error("لم يرجع الطلب الطبي بعد الحفظ");
    form.dataset.id = saved.id;
    upsertSavedRemoteItem(saved, previous);

    let postSaveWarning = "";
    const input = $("medAttachmentFile");
    const fileState = window.SONA3_V616_MEDICAL_FILES || window.SONA3_V615_MEDICAL_FILES || window.SONA3_V614_MEDICAL_FILES;
    const stableAttachments = fileState && typeof fileState.getAttachments === "function" ? fileState.getAttachments() : [];
    const stableFiles = !stableAttachments.length && fileState && typeof fileState.getFiles === "function" ? fileState.getFiles() : [];
    const fallbackFiles = !stableAttachments.length && !stableFiles.length && input && input.files ? Array.from(input.files) : [];
    const attachments = stableAttachments.length ? stableAttachments : (stableFiles.length ? stableFiles : fallbackFiles);
    try{
      if(attachments.length) await saveAttachments(saved, attachments, formValue("medAttachmentType") || "مرفق طبي");
      const removedAttachments = fileState && typeof fileState.getRemovedAttachments === "function" ? fileState.getRemovedAttachments() : [];
      if(removedAttachments.length) await deleteAttachmentRecords(removedAttachments);
    }catch(error){
      postSaveWarning = error && error.message || "تعذر استكمال معالجة المرفقات";
      console.warn("v085 medical saved with attachment warning", error);
    }

    $("medModal") && $("medModal").classList.remove("open");
    addStorageBadge();
    document.dispatchEvent(new CustomEvent("sona3:medical-saved", {detail:{id:saved.id, medicalId:saved.legacy_medical_id, partial:!!postSaveWarning}}));
    if(postSaveWarning){
      toast("تم حفظ الطلب الطبي، لكن توجد ملاحظة في المرفقات: " + postSaveWarning, "warning", 8000);
    }else{
      toast("تم حفظ الطلب الطبي: " + saved.legacy_medical_id, "success");
    }
    refreshRemoteAfterSave();
    return saved;
  }
  async function deleteRemote(id){
    if(!canDeleteMedical()) throw new Error("ليس لديك صلاحية حذف الطلب الطبي");
    await request("/rest/v1/rpc/archive_medical_request_v610", {
      method:"POST",
      headers:headers("return=representation"),
      body:JSON.stringify({target_request_id:id})
    });
    await loadRemote();
    addStorageBadge();
    document.dispatchEvent(new CustomEvent("sona3:medical-deleted", {detail:{id:id}}));
    toast("تم حذف الطلب الطبي", "success");
    return true;
  }

  async function ensureLoaded(force){
    const ready = await detectRemote();
    if(ready){
      if(medicalPermission("canAddMedical")) await migrateLocalOnce();
      if(force || !loadedOnce) await loadRemote();
      return remoteItems.slice();
    }
    if(STRICT_SUPABASE_ONLY) throw new Error(MEDICAL_UNAVAILABLE_MESSAGE);
    return readLocal();
  }

  function addStorageBadge(){
    const badge = $("medV085StorageBadge");
    if(badge) badge.remove();
  }
  function replaceNavigationButton(id){
    const old = $(id);
    if(!old) return;
    old.dataset.v085 = "1";
  }
  function patchNavigation(){
    replaceNavigationButton("homeMedicalTile");
    replaceNavigationButton("sideMedicalItem");
  }
  async function openMedical(){
    if(opening) return remoteItems.slice();
    if(!medicalPermission("canViewMedical")){
      if(typeof window.showPermissionDenied === "function") window.showPermissionDenied("ليس لديك صلاحية عرض الخدمات الطبية");
      return [];
    }
    opening = true;
    const firstLoad = !loadedOnce;
    try{
      if(firstLoad && typeof showLoader === "function") showLoader("جاري تحميل الخدمات الطبية...");
      const rows = await ensureLoaded(false);
      addStorageBadge();
      patchNavigation();
      return rows;
    }catch(error){
      console.error("v085 medical open failed", error);
      if(isMissingTable(error)){
        remoteReady = false;
        if(STRICT_SUPABASE_ONLY) toast(MEDICAL_UNAVAILABLE_MESSAGE, "error", 7000);
        else return readLocal();
      }else toast(error.message || "تعذر تحميل الخدمات الطبية", "error", 5000);
      return [];
    }finally{
      if(firstLoad && typeof hideLoader === "function") hideLoader();
      opening = false;
    }
  }

  document.addEventListener("click", function(event){
    const save = event.target && event.target.closest && event.target.closest("#medSaveBtn");
    if(save && $("medForm") && STRICT_SUPABASE_ONLY && remoteReady !== true){
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      toast(MEDICAL_UNAVAILABLE_MESSAGE, "error", 7000);
      return;
    }
    if(save && $("medForm") && remoteReady === true){
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      save.disabled = true;
      save.textContent = "جاري الحفظ...";
      saveRemoteForm().catch(function(error){
        console.error("v085 medical save failed", error);
        toast(error.message || "تعذر حفظ الطلب الطبي", "error", 5000);
      }).finally(function(){
        save.disabled = false;
        save.textContent = "حفظ";
      });
      return;
    }
    const deleteButton = event.target && event.target.closest && event.target.closest("[data-del]");
    if(deleteButton && deleteButton.closest("#medicalPage") && STRICT_SUPABASE_ONLY && remoteReady !== true){
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      toast(MEDICAL_UNAVAILABLE_MESSAGE, "error", 7000);
      return;
    }
    if(deleteButton && deleteButton.closest("#medicalPage") && remoteReady === true){
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const id = deleteButton.getAttribute("data-del");
      if(!confirm("هل أنت متأكد من حذف طلب الخدمة الطبية؟ لا يمكن التراجع عن الحذف.")) return;
      deleteButton.disabled = true;
      deleteRemote(id).catch(function(error){
        console.error("v085 medical delete failed", error);
        toast(error.message || "تعذر حذف الطلب الطبي", "error", 5000);
      }).finally(function(){deleteButton.disabled = false;});
    }
  }, true);

  window.openMedicalServices = openMedical;
  window.SONA3_V085_MEDICAL = {
    version:VERSION,
    open:openMedical,
    ensureLoaded:ensureLoaded,
    getItems:function(){return remoteItems.slice();},
    isLoaded:function(){return loadedOnce;},
    saveCurrentForm:saveRemoteForm,
    createLinkedResearchRequest:createLinkedResearchRequest,
    getByResearchId:getRequestsByResearchId,
    refreshInBackground:refreshRemoteAfterSave,
    deleteRequest:deleteRemote,
    deleteAttachments:deleteAttachmentRecords,
    reload:async function(){
      remoteReady = null;
      loadedOnce = false;
      return ensureLoaded(true);
    },
    storageMode:function(){return remoteReady ? "supabase" : "local";}
  };
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", patchNavigation, {once:true});
  }else{
    patchNavigation();
  }
})();

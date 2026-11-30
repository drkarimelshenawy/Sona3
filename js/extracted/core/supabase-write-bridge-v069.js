/* ============================================================
   Sona3 V6.1.8 — canonical Supabase write bridge + local data state updates
   Scope: add/edit/delete cases through Supabase, keep v050 UI.
   No SQL required. Case images go through Cloudflare Worker + R2.
   ============================================================ */
(function(){
  "use strict";
  if(window.__SONA3_V069_SUPABASE_WRITE_BRIDGE__) return;
  window.__SONA3_V069_SUPABASE_WRITE_BRIDGE__ = true;
  const CASE_WRITE_OWNER = "supabase-v618";
  const CASE_DELETE_POLICY = "permission-scoped-safe-delete-v607";
  const CASE_DELETE_POLICY_LABEL = "حذف الحالة متاح وفق صلاحية حذف الحالة ونطاق المناطق، ويتم كحذف آمن";

  const CONFIG = window.SONA3_CONFIG || {};
  const SUPABASE_URL = CONFIG.supabaseUrl || "https://rnliavliecgcfpocriya.supabase.co";
  const ANON_KEY = CONFIG.supabaseAnonKey || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJubGlhdmxpZWNnY2Zwb2NyaXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NDQ4NDksImV4cCI6MjA5NzUyMDg0OX0.RLARW5ieM487Tyi2Eh-15hg7S_VYHWk8mtG6i1R7Z7I";
  const R2_WORKER_URL = CONFIG.r2WorkerUrl || "https://sona3-images-worker-test.dr-karimelshenawy.workers.dev";
  const SESSION_KEY = "sona3_v067_supabase_session";

  let regionNameToId = null;

  function safe(fn, fallback){
    try{ return fn(); }catch(_){ return fallback; }
  }

  function session(){
    return safe(function(){ return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null"); }, null);
  }

  function token(){
    const s = session();
    return s && s.access_token;
  }

  function userId(){
    const s = session();
    return s && s.user && s.user.id || currentUser && (currentUser.id || currentUser.userId) || null;
  }

  function headers(){
    return {
      apikey: ANON_KEY,
      Authorization: "Bearer " + (token() || ANON_KEY),
      "Content-Type": "application/json"
    };
  }

  async function request(path, options){
    const res = await fetch(SUPABASE_URL + path, options || {});
    const text = await res.text();
    let data = null;
    if(text){
      try{ data = JSON.parse(text); }catch(_){ data = text; }
    }
    if(!res.ok){
      const msg = data && (data.message || data.error_description || data.error || data.details || data.hint) || "تعذر الاتصال بالنظام";
      const error = new Error(msg);
      error.status = res.status;
      error.code = data && data.code || null;
      error.details = data && data.details || null;
      throw error;
    }
    return data;
  }

  function enc(value){
    return encodeURIComponent(String(value == null ? "" : value));
  }

  function normalizeNationalId(value){
    return String(value || "").trim().replace(/\D+/g, "");
  }

  async function findDuplicateNationalId(nationalId, excludeCaseId){
    const clean = normalizeNationalId(nationalId);
    if(!clean) return null;
    const query = [
      "select=id,national_id,legacy_case_id,name",
      "deleted_at=is.null",
      "national_id=eq." + enc(clean),
      "limit=1"
    ].join("&");
    const found = await request("/rest/v1/cases?" + query, {headers:headers()});
    const duplicate = Array.isArray(found) && found[0] || null;
    if(!duplicate) return null;
    if(excludeCaseId && String(duplicate.id) === String(excludeCaseId)) return null;
    return duplicate;
  }

  async function assertNoDuplicateNationalId(nationalId, excludeCaseId){
    const clean = normalizeNationalId(nationalId);
    if(!clean) return;
    const duplicate = await findDuplicateNationalId(clean, excludeCaseId);
    if(duplicate){
      const label = duplicate.name || duplicate.legacy_case_id || duplicate.id || "حالة أخرى";
      throw new Error("الرقم القومي " + clean + " مسجل بالفعل للحالة: " + label);
    }
  }

  function selectedImageFile(baseId){
    return typeof getSelectedUploadFile === "function" ? getSelectedUploadFile(baseId) : null;
  }

  async function uploadImageToR2(file, caseId, side, resourceId){
    if(!file) return null;
    const accessToken = token();
    if(!accessToken) throw new Error("جلسة الدخول غير صالحة لرفع الصور");
    const form = new FormData();
    form.append("file", file);
    form.append("caseId", caseId);
    form.append("kind", side);
    form.append("resourceId", resourceId || "");

    const res = await fetch(R2_WORKER_URL + "/upload", {
      method: "POST",
      headers: {Authorization: "Bearer " + accessToken},
      body: form
    });
    const text = await res.text();
    let data = null;
    if(text){
      try{ data = JSON.parse(text); }catch(_){ data = {error:text}; }
    }
    if(!res.ok || !data || data.ok === false){
      throw new Error(data && (data.error || data.message) || "تعذر رفع الصورة");
    }
    if(!data.key) throw new Error("تم الرفع لكن لم يرجع مفتاح الصورة من Worker");
    return data;
  }

  async function upsertImageRecord(caseId, legacyCaseId, side, upload, file){
    const payload = {
      r2_key: upload.key,
      mime_type: file && file.type || null,
      size_bytes: file && file.size || null,
      uploaded_by: userId(),
      updated_at: new Date().toISOString(),
      metadata: {
        worker_url: R2_WORKER_URL,
        public_url: null,
        legacy_case_id: legacyCaseId || "",
        source: "sona3-v076"
      }
    };

    const filter = "case_id=eq." + encodeURIComponent(caseId) + "&side=eq." + encodeURIComponent(side) + "&deleted_at=is.null";
    const patched = await request("/rest/v1/case_images?" + filter, {
      method: "PATCH",
      headers: Object.assign({}, headers(), {Prefer:"return=representation"}),
      body: JSON.stringify(payload)
    });
    if(Array.isArray(patched) && patched.length) return patched[0];

    return request("/rest/v1/case_images", {
      method: "POST",
      headers: Object.assign({}, headers(), {Prefer:"return=representation"}),
      body: JSON.stringify(Object.assign({}, payload, {case_id:caseId, side:side}))
    });
  }

  async function saveCaseImages(caseId, legacyCaseId, mode){
    const frontFile = selectedImageFile(mode === "edit" ? "editImage1" : "image1");
    const backFile = selectedImageFile(mode === "edit" ? "editImage2" : "image2");
    const uploads = [];

    if(frontFile){
      const front = await uploadImageToR2(frontFile, legacyCaseId || caseId, "front", caseId);
      await upsertImageRecord(caseId, legacyCaseId, "front", front, frontFile);
      uploads.push("front");
    }
    if(backFile){
      const back = await uploadImageToR2(backFile, legacyCaseId || caseId, "back", caseId);
      await upsertImageRecord(caseId, legacyCaseId, "back", back, backFile);
      uploads.push("back");
    }
    return uploads;
  }

  function toast(msg, type, ms){
    if(typeof showToast === "function") showToast(msg, type || "info", ms || 3000);
  }

  function normalizeRegionName(value){
    return String(value || "").trim().toLowerCase();
  }

  async function loadRegionMap(){
    if(regionNameToId) return regionNameToId;
    const regions = await request("/rest/v1/regions?select=id,name&deleted_at=is.null&is_active=eq.true", {headers:headers()});
    regionNameToId = {};
    (regions || []).forEach(r => {
      regionNameToId[normalizeRegionName(r.name)] = r.id;
    });
    return regionNameToId;
  }

  async function regionIdFromName(name){
    if(!name) return null;
    const raw = String(name || "").trim();
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) return raw;
    const map = await loadRegionMap();
    return map[normalizeRegionName(raw)] || null;
  }

  function currentUsername(){
    return currentUser && (currentUser.displayName || currentUser.username) || "غير معروف";
  }

  function isSuperAdmin(){
    const role = String(currentUser && (currentUser.roleCode || currentUser.role) || "").toLowerCase().trim().replace(/[\s-]+/g,"_");
    return role === "super_admin" || role === "superadmin" || role === "owner" || role === "system_owner";
  }

  function addValue(id){
    return document.getElementById(id)?.value.trim() || "";
  }

  function editValue(id){
    return document.getElementById(id)?.value.trim() || "";
  }

  function rowSupabaseId(row){
    return row && row.__supabaseId || "";
  }

  function rowLegacyCaseId(row){
    return row && row[10] || "";
  }

  async function findCaseId(row){
    if(rowSupabaseId(row)) return rowSupabaseId(row);
    const legacyCaseId = rowLegacyCaseId(row);
    if(!legacyCaseId) return "";
    const found = await request("/rest/v1/cases?select=id&legacy_case_id=eq." + encodeURIComponent(legacyCaseId) + "&limit=1", {headers:headers()});
    return found && found[0] && found[0].id || "";
  }

  function normalizePhone(phone){
    return String(phone || "").replace(/[^0-9]+/g, "");
  }

  async function buildCasePayload(data, options){
    const regionId = await regionIdFromName(data.region);
    const normalizedPhone = normalizePhone(data.phone);
    const familyCount = String(data.familyCount == null ? "" : data.familyCount).trim();
    const incomeSource = String(data.job == null ? "" : data.job).trim();
    const payload = {
      name: data.name || null,
      national_id: normalizeNationalId(data.nationalId) || null,
      phone: normalizedPhone || null,
      phone_normalized: normalizedPhone || null,
      address: data.address || null,
      family_count: familyCount || null,
      family_members: familyCount || null,
      social_status: data.status || null,
      income_source: incomeSource || null,
      aid_type: incomeSource || null,
      notes: data.notes || null,
      region_id: regionId,
      volunteer_name: data.volunteer || currentUsername(),
      updated_by: userId()
    };

    if(Object.prototype.hasOwnProperty.call(data || {}, "priority") && data.priority !== undefined){
      payload.priority = data.priority || null;
    }

    if(options && options.create){
      const caseId = "CASE-" + Date.now();
      payload.legacy_case_id = caseId;
      payload.created_by = userId();
      payload.source = "manual";
      payload.status = "new";
      payload.legacy_row = {
        "CaseID": caseId,
        "الاسم": data.name || "",
        "الرقم القومي": normalizeNationalId(data.nationalId) || "",
        "رقم الموبايل": normalizedPhone || "",
        "العنوان": data.address || "",
        "مصدر الدخل/العمل": incomeSource || "",
        "الحالة الاجتماعية": data.status || "",
        "عدد الأسرة": familyCount || "",
        "ملاحظات": data.notes || "",
        "المنطقة": data.region || "",
        "المتطوع المسؤول": data.volunteer || currentUsername()
      };
    }

    return payload;
  }

  function dynamicValuesFor(mode){
    if(typeof window.getCurrentCaseDynamicValues !== "function") return [];
    const rows = window.getCurrentCaseDynamicValues(mode);
    return Array.isArray(rows) ? rows : [];
  }

  async function saveCaseBundleAtomic(operation, caseId, expectedUpdatedAt, payload, mode){
    const body = {
      request_data:{
        operation:operation,
        case_id:caseId || null,
        expected_updated_at:expectedUpdatedAt || null,
        case:payload || {},
        values:dynamicValuesFor(mode)
      }
    };
    const result = await request("/rest/v1/rpc/save_case_bundle_v618", {
      method:"POST",
      headers:Object.assign({}, headers(), {Prefer:"return=representation"}),
      body:JSON.stringify(body)
    });
    if(!result || result.success !== true || !result.case_id){
      throw new Error(result && result.message || "تعذر حفظ الحالة والحقول الديناميكية داخل المعاملة");
    }
    return result;
  }

  function collectAddData(){
    if(typeof window.getCaseFormEngineData === "function"){
      const engineData = window.getCaseFormEngineData("add");
      if(engineData) return engineData;
    }
    return {
      name: addValue("name"),
      nationalId: addValue("nationalId"),
      phone: addValue("phone"),
      address: addValue("address"),
      job: addValue("job"),
      status: addValue("status"),
      familyCount: addValue("family"),
      notes: addValue("notes"),
      region: addValue("region"),
      volunteer: addValue("volunteer")
    };
  }

  function collectEditData(){
    if(typeof window.getCaseFormEngineData === "function"){
      const engineData = window.getCaseFormEngineData("edit");
      if(engineData) return engineData;
    }
    return {
      name: editValue("editName"),
      nationalId: editValue("editNationalId"),
      phone: editValue("editPhone"),
      address: editValue("editAddress"),
      job: editValue("editJob"),
      status: editValue("editStatus"),
      familyCount: editValue("editFamily"),
      notes: editValue("editNotes"),
      region: editValue("editRegion"),
      volunteer: editValue("editVolunteer")
    };
  }

  function requireCaseName(data, mode){
    if(String(data && data.name || "").trim()) return true;
    toast("اسم الحالة إجباري", "error", 3500);
    const id = mode === "edit" ? "editName" : "name";
    safe(function(){ document.getElementById(id).focus(); });
    return false;
  }

  function validateCanonicalNumbers(data, mode, existingRow){
    const national = normalizeNationalId(data && data.nationalId);
    const phone = normalizePhone(data && data.phone);
    const oldNational = mode === "edit" ? normalizeNationalId(existingRow && existingRow[2]) : "";
    const oldPhone = mode === "edit" ? normalizePhone(existingRow && existingRow[3]) : "";
    if(national && national.length !== 14 && national !== oldNational){
      toast("الرقم القومي يجب أن يتكون من 14 رقمًا", "error", 4200);
      return false;
    }
    if(phone && phone.length !== 11 && phone !== oldPhone){
      toast("رقم الهاتف يجب أن يتكون من 11 رقمًا", "error", 4200);
      return false;
    }
    data.nationalId = national;
    data.phone = phone;
    return true;
  }

  function refreshLocalUi(){
    safe(function(){ if(typeof applyCasesSorting === "function") applyCasesSorting(); });
    safe(function(){ if(typeof updateTotalCasesBadge === "function") updateTotalCasesBadge(); });
    safe(function(){ if(typeof updateVolunteerFilterOptions === "function") updateVolunteerFilterOptions(); });
    safe(function(){ if(typeof renderStatsPanel === "function") renderStatsPanel(); });
    safe(function(){ if(typeof updateHomeDashboard === "function") updateHomeDashboard(); });
    safe(function(){ if(document.getElementById("globalSearch").value.trim()) performSearch(); });
    safe(function(){
      if(document.getElementById("manage").classList.contains("active")){
        const incompletePanel = document.getElementById("manageIncompletePanel");
        if(incompletePanel && incompletePanel.style.display === "block") renderIncompleteCases();
        else loadRegionCases();
      }
    });
  }

  function legacyRowFromData(data, legacyCaseId, supabaseId, existingRow){
    const row = existingRow ? existingRow.slice() : [];
    row[0] = row[0] || String((Array.isArray(allRows) ? allRows.length : 0) + 1);
    row[1] = data.name || "";
    row[2] = data.nationalId || "";
    row[3] = data.phone || "";
    row[4] = data.job || "";
    row[5] = data.status || "";
    row[6] = data.familyCount || "";
    row[7] = data.notes || "";
    row[8] = data.region || "";
    row[9] = data.volunteer || currentUsername();
    row[10] = legacyCaseId || row[10] || "";
    row[11] = row[11] || "";
    row[12] = row[12] || "";
    row.__supabaseId = supabaseId || row.__supabaseId || (existingRow && existingRow.__supabaseId) || "";
    row.__updatedAt = row.__updatedAt || (existingRow && existingRow.__updatedAt) || "";
    return row;
  }

  function upsertLocalRow(row, atTop){
    if(!row) return;
    allRows = Array.isArray(allRows) ? allRows : [];
    const id = row.__supabaseId || "";
    const legacy = row[10] || "";
    const idx = allRows.findIndex(r => (id && r.__supabaseId === id) || (legacy && r[10] === legacy));
    if(idx >= 0) allRows.splice(idx, 1);
    if(atTop) allRows.unshift(row);
    else allRows.push(row);
    refreshLocalUi();
  }

  async function reloadCaseRow(caseId, fallbackRow, atTop){
    const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
    if(bridge && typeof bridge.getCaseById === "function" && caseId){
      try{
        const fresh = await bridge.getCaseById(caseId);
        if(fresh){ upsertLocalRow(fresh, !!atTop); return fresh; }
      }catch(error){ console.warn("تعذر إعادة تحميل الحالة بعد الحفظ", error); }
    }
    if(fallbackRow) upsertLocalRow(fallbackRow, !!atTop);
    return fallbackRow || null;
  }

  function clearSearchPagingState(){
    safe(function(){
      if(window.SONA3_V079_DATA_STATE && typeof window.SONA3_V079_DATA_STATE.resetSearchPaging === "function"){
        window.SONA3_V079_DATA_STATE.resetSearchPaging();
      }
    });
  }

  function removeLocalRow(row){
    if(!row || !Array.isArray(allRows)) return;
    const id = row.__supabaseId || "";
    const legacy = row[10] || "";
    allRows = allRows.filter(r => !((id && r.__supabaseId === id) || (legacy && r[10] === legacy)));
    refreshLocalUi();
  }

  function refreshAfterWrite(){
    clearSearchPagingState();
    refreshLocalUi();
    return Promise.resolve(allRows || []);
  }

	  window.openEditModal = async function(row){
    if(!row) return;
    try{
      if(typeof showLoader === "function") showLoader("جاري تحميل بيانات الحالة كاملة...");
      const initialId = rowSupabaseId(row);
      const fresh = initialId ? await reloadCaseRow(initialId, null, false) : null;
      selectedRowForEdit = fresh || row;
      const currentRow = selectedRowForEdit;
      const compatibility = Object.assign({}, currentRow && currentRow.__dynamicMap || {});
      const put = function(key,value){
        if(value !== undefined && value !== null && String(value).trim() !== "" && !String(compatibility[key] || "").trim()) compatibility[key]=String(value);
      };
      put("case_id",rowLegacyCaseId(currentRow));
      put("name",currentRow && currentRow[1]);
      put("national_id",currentRow && currentRow[2]);
      put("phone",currentRow && currentRow[3]);
      put("address",currentRow && currentRow.__dynamicMap && currentRow.__dynamicMap.address);
      put("income_source",currentRow && currentRow[4]);
      put("social_status",currentRow && currentRow[5]);
      put("family_count",currentRow && currentRow[6]);
      put("notes",currentRow && currentRow[7]);
      put("region",currentRow && currentRow[8]);
      put("volunteer",currentRow && currentRow[9]);

      safe(function(){ clearUploadZone({stopPropagation:function(){}}, "editImage1", "editUploadZone1", "editPreview1", "editPlaceholder1", "editPreviewWrap1"); });
      safe(function(){ clearUploadZone({stopPropagation:function(){}}, "editImage2", "editUploadZone2", "editPreview2", "editPlaceholder2", "editPreviewWrap2"); });
      safe(function(){ showExistingImageInUploadZone(currentRow && currentRow[11] || "", "editUploadZone1", "editPreview1", "editPlaceholder1", "editPreviewWrap1"); });
      safe(function(){ showExistingImageInUploadZone(currentRow && currentRow[12] || "", "editUploadZone2", "editPreview2", "editPlaceholder2", "editPreviewWrap2"); });

      if(typeof window.setCurrentDynamicEditCaseId !== "function") throw new Error("محرك الحقول الديناميكية غير متاح");
      await window.setCurrentDynamicEditCaseId(
        rowSupabaseId(currentRow),
        rowLegacyCaseId(currentRow),
        {
          caseId:rowLegacyCaseId(currentRow),
          region:currentRow && currentRow[8] || "",
          regionId:currentRow && currentRow.__regionId || "",
          valuesByKey:compatibility
        }
      );
      const modal = document.getElementById("editModal");
      if(modal){ modal.style.display = "flex"; modal.setAttribute("aria-hidden","false"); }
    }catch(error){
      toast(error && error.message || "تعذر تحميل بيانات الحالة للتعديل", "error", 5000);
    }finally{
      if(typeof hideLoader === "function") hideLoader();
    }
	  };
	  window.openEditModal.__sona3Owner = CASE_WRITE_OWNER;

	  window.closeEditModal = function(){
    const modal = document.getElementById("editModal");
    if(modal){
      modal.style.display = "none";
      modal.classList.remove("active", "open", "show");
      modal.setAttribute("aria-hidden", "true");
    }
    try{ selectedRowForEdit = null; }catch(_){}
	  };
	  window.closeEditModal.__sona3Owner = CASE_WRITE_OWNER;

	  window.submitForm = async function(){
    if(typeof userHasPermission === "function" && !userHasPermission("canAdd")){ toast("ليس لديك صلاحية إضافة حالات", "error"); return; }
    if(window.Sona3AppCore&&!(await window.Sona3AppCore.allowOnlineService()))return;
    const savedEpoch=window.Sona3AppCore?.workEpoch('add');
    const data = collectAddData();
    if(!requireCaseName(data, "add")) return;
    if(!validateCanonicalNumbers(data, "add", null)) return;
    const cleanNationalId = normalizeNationalId(data.nationalId);
    try{
      if(typeof showLoader === "function") showLoader("جاري التحقق وحفظ الحالة كاملة...");
      await assertNoDuplicateNationalId(cleanNationalId);
      const payload = await buildCasePayload(Object.assign({}, data, {nationalId:cleanNationalId}), {create:true});
      const result = await saveCaseBundleAtomic("create", null, null, payload, "add");
      const createdCase = {id:result.case_id,legacy_case_id:result.legacy_case_id,updated_at:result.updated_at};
      const optimisticRow = legacyRowFromData(data, result.legacy_case_id || payload.legacy_case_id, result.case_id, null);
      optimisticRow.__updatedAt = result.updated_at || "";
      let imageWarning = "";
      try{
        if(typeof showLoader === "function") showLoader("تم حفظ الحالة والبيانات، جاري رفع الصور...");
        await saveCaseImages(result.case_id, result.legacy_case_id || payload.legacy_case_id, "add");
      }catch(imageError){
        console.warn("R2 image save failed after atomic case create", imageError);
        imageWarning = " — الحالة والبيانات محفوظة لكن الصورة لم ترفع: " + (imageError.message || imageError);
      }
      await reloadCaseRow(result.case_id, optimisticRow, true);
      window.__SONA3_CASES_TOTAL__ = Math.max(Number(window.__SONA3_CASES_TOTAL__) || 0, Number(window.__SONA3_ACCESSIBLE_CASES_COUNT__) || 0, (allRows || []).length);
      if(typeof hideLoader === "function") hideLoader();
      const msg = document.getElementById("msg");
      if(msg) msg.innerHTML = '<div class="result-card">تم حفظ الحالة وكل حقولها' + imageWarning + '</div>';
      toast(imageWarning ? "تم حفظ الحالة والبيانات؛ راجع تنبيه الصورة" : "تم حفظ الحالة وكل بياناتها", imageWarning ? "warning" : "success", imageWarning ? 5500 : 3000);
      safe(function(){ if(typeof resetAddFormAfterSave === "function") resetAddFormAfterSave(); });
      if(!imageWarning)window.Sona3AppCore?.savedWork('add',savedEpoch);
      refreshAfterWrite();
    }catch(e){
      if(typeof hideLoader === "function") hideLoader();
      toast(e.message || "تعذر حفظ الحالة؛ لم يتم تطبيق أي تغيير جزئي", "error", 6000);
    }
	  };
	  window.submitForm.__sona3Owner = CASE_WRITE_OWNER;

	  window.saveEdit = async function(){
    if(typeof userHasPermission === "function" && !userHasPermission("canEdit")){ if(typeof showPermissionDenied === "function") showPermissionDenied(); return; }
    if(!selectedRowForEdit){ toast("لا توجد حالة محددة للتعديل", "warning"); return; }
    if(window.Sona3AppCore&&!(await window.Sona3AppCore.allowOnlineService()))return;
    const savedEpoch=window.Sona3AppCore?.workEpoch('editModal');
    const data = collectEditData();
    if(!requireCaseName(data, "edit")) return;
    if(!validateCanonicalNumbers(data, "edit", selectedRowForEdit)) return;
    try{
      if(typeof showLoader === "function") showLoader("جاري التحقق وحفظ التعديل كاملًا...");
      const id = await findCaseId(selectedRowForEdit);
      if(!id) throw new Error("لم يتم العثور على معرف الحالة");
      const cleanNationalId = normalizeNationalId(data.nationalId);
      if(cleanNationalId && cleanNationalId !== normalizeNationalId(selectedRowForEdit && selectedRowForEdit[2])){
        await assertNoDuplicateNationalId(cleanNationalId, id);
      }
      const payload = await buildCasePayload(Object.assign({}, data, {nationalId:cleanNationalId}), {create:false});
      const result = await saveCaseBundleAtomic("update", id, selectedRowForEdit && selectedRowForEdit.__updatedAt || null, payload, "edit");
      selectedRowForEdit.__updatedAt = result.updated_at || selectedRowForEdit.__updatedAt;
      let imageWarning = "";
      try{
        if(typeof showLoader === "function") showLoader("تم حفظ التعديل والحقول، جاري رفع الصور...");
        await saveCaseImages(id, rowLegacyCaseId(selectedRowForEdit), "edit");
      }catch(imageError){
        console.warn("R2 image save failed after atomic case update", imageError);
        imageWarning = "التعديل والبيانات محفوظة لكن الصورة لم ترفع: " + (imageError.message || imageError);
      }
      if(typeof hideLoader === "function") hideLoader();
      const fallbackRow = legacyRowFromData(data, rowLegacyCaseId(selectedRowForEdit), id, selectedRowForEdit);
      fallbackRow.__updatedAt = result.updated_at || fallbackRow.__updatedAt || "";
      await reloadCaseRow(id, fallbackRow, false);
      toast(imageWarning || "تم تعديل الحالة وحفظ كل بياناتها في معاملة واحدة", imageWarning ? "warning" : "success", imageWarning ? 5500 : 3000);
      if(typeof closeEditModal === "function") closeEditModal();
      if(!imageWarning)window.Sona3AppCore?.savedWork('editModal',savedEpoch);
      refreshAfterWrite();
    }catch(e){
      if(typeof hideLoader === "function") hideLoader();
      toast(e.message || "تعذر تعديل الحالة؛ لم يتم تطبيق أي تغيير جزئي", "error", 6000);
    }
	  };
	  window.saveEdit.__sona3Owner = CASE_WRITE_OWNER;

	  window.deleteCase = async function(row){
    const allowed = window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"
      ? window.SONA3_SESSION_MANAGER.hasPermission("canDelete")
      : (typeof window.userHasPermission === "function" && window.userHasPermission("canDelete"));
    if(!allowed){ toast(CASE_DELETE_POLICY_LABEL, "error", 5000); return; }
    if(window.Sona3AppCore&&!(await window.Sona3AppCore.allowOnlineService()))return;
    const label = row && (row[1] || row[10]) || "الحالة";
    if(!confirm("تأكيد الحذف الآمن للحالة: " + label + "\n\nستُخفى الحالة من القوائم مع الاحتفاظ بسجلها وبياناتها للرجوع والمراجعة.")) return;
    try{
      if(typeof showLoader === "function") showLoader("جاري تنفيذ الحذف الآمن...");
      const id = await findCaseId(row);
      if(!id) throw new Error("لم يتم العثور على معرف الحالة");
      await request("/rest/v1/rpc/soft_delete_case_v607", {
        method:"POST",
        headers:Object.assign({}, headers(), {Prefer:"return=representation"}),
        body:JSON.stringify({target_case_id:id})
      });
      if(typeof hideLoader === "function") hideLoader();
      toast("تم حذف الحالة بأمان", "success");
      removeLocalRow(row);
      refreshAfterWrite();
    }catch(e){
      if(typeof hideLoader === "function") hideLoader();
      toast(e.message || "تعذر حذف الحالة", "error", 5000);
    }
	  };
	  window.deleteCase.__sona3Owner = CASE_WRITE_OWNER;

  try{ openEditModal = window.openEditModal; }catch(_){}
  try{ submitForm = window.submitForm; }catch(_){}
  try{ saveEdit = window.saveEdit; }catch(_){}
  try{ deleteCase = window.deleteCase; }catch(_){}

	  function auditCaseWriteOwner(){
	    const names = ["submitForm", "saveEdit", "deleteCase", "openEditModal"];
	    const bad = names.filter(name => !(window[name] && window[name].__sona3Owner === CASE_WRITE_OWNER));
	    window.__SONA3_CASE_WRITE_OWNER__ = bad.length ? "mismatch" : CASE_WRITE_OWNER;
	    if(bad.length){
	      console.error("Case write owner mismatch:", bad.join(", "));
	      if(typeof showToast === "function") showToast("تنبيه: مسار حفظ الحالات ليس Supabase بالكامل", "warning", 5000);
	    }
	  }

	  window.SONA3_V069_SUPABASE_WRITE_BRIDGE = true;
	  window.__SONA3_CASE_WRITE_OWNER__ = CASE_WRITE_OWNER;
	  window.__SONA3_CASE_DELETE_POLICY__ = CASE_DELETE_POLICY;
	  window.__SONA3_CASE_DELETE_POLICY_LABEL__ = CASE_DELETE_POLICY_LABEL;
	  window.__SONA3_CASE_DUPLICATE_CHECK__ = "supabase-server-side-national-id";
	  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", function(){ setTimeout(auditCaseWriteOwner, 0); }, {once:true});
	  else setTimeout(auditCaseWriteOwner, 0);
	})();

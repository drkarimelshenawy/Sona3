/* ============================================================
   Sona3 V6.1.8 — canonical fixed/dynamic/computed scoped Supabase case reader
   Scope: replace case loading only. Existing v050 UI, search,
   manage, reports and filters keep reading the legacy allRows shape.
   ============================================================ */
(function(){
  "use strict";
  if(window.__SONA3_V067_SUPABASE_READ_BRIDGE__) return;
  window.__SONA3_V067_SUPABASE_READ_BRIDGE__ = true;

  const VERSION = String(window.__SONA3_APP_VERSION__ || "5.1.0");
  const CONFIG = window.SONA3_CONFIG || {};
  const SUPABASE_URL = CONFIG.supabaseUrl || "https://rnliavliecgcfpocriya.supabase.co";
  const ANON_KEY = CONFIG.supabaseAnonKey || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJubGlhdmxpZWNnY2Zwb2NyaXlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5NDQ4NDksImV4cCI6MjA5NzUyMDg0OX0.RLARW5ieM487Tyi2Eh-15hg7S_VYHWk8mtG6i1R7Z7I";
  const R2_WORKER_URL = CONFIG.r2WorkerUrl || "https://sona3-images-worker-test.dr-karimelshenawy.workers.dev";
  const EMAIL_DOMAIN = "sona3-test.local";
  const SESSION_KEY = "sona3_v067_supabase_session";
  const CACHE_TTL = 3 * 60 * 1000;

  let cacheTime = 0;
  let loadingPromise = null;
  let loadingStartedAt = 0;
  let loadingSequence = 0;
  let activeLoadingId = 0;
  let sessionScopeEpoch = 0;
  let regionsById = {};
  let regionsMapPromise = null;
  let regionsMapLoadedAt = 0;
  let caseCountsPromise = null;
  let caseCountsCache = null;
  let caseCountsCacheAt = 0;
  const NETWORK_TIMEOUT_MS = Math.max(5000, Number(CONFIG.networkTimeoutMs) || 20000);
  const STARTUP_STAGE_TIMEOUT_MS = Math.max(10000, Number(CONFIG.startupStageTimeoutMs) || 35000);
  const IMAGE_SIGN_TIMEOUT_MS = Math.max(3000, Number(CONFIG.imageSignTimeoutMs) || 8000);
  let caseFieldsById = null;
  let caseFieldsByKey = null;
  let caseSectionsById = null;

  function safe(fn, fallback){
    try{ return fn(); }catch(_){ return fallback; }
  }

  function debug(stage, detail, level){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.log === "function"){
      return window.SONA3_LOADING_DEBUG.log("cases." + stage, detail || {}, level);
    }
    try{ console[level === "error" ? "error" : level === "warn" ? "warn" : "info"]("[SONA3:CASES]", stage, detail || {}); }catch(_){ }
  }

  function timeoutError(label, ms){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.timeoutError === "function") return window.SONA3_LOADING_DEBUG.timeoutError(label, ms);
    const error = new Error("انتهت مهلة " + label);
    error.name = "TimeoutError";
    error.code = "SONA3_TIMEOUT";
    error.timeoutMs = ms;
    return error;
  }

  function withTimeout(promise, ms, label){
    if(window.SONA3_LOADING_DEBUG && typeof window.SONA3_LOADING_DEBUG.withTimeout === "function"){
      return window.SONA3_LOADING_DEBUG.withTimeout(promise, ms, "cases." + label);
    }
    let timer = null;
    return Promise.race([
      Promise.resolve(promise),
      new Promise(function(_, reject){ timer = setTimeout(function(){ reject(timeoutError(label, ms)); }, ms); })
    ]).finally(function(){ if(timer) clearTimeout(timer); });
  }

  function toast(message, type, ms){
    if(typeof showToast === "function") showToast(message, type || "info", ms || 3000);
  }

  function setVersionLabels(){
    return typeof window.sona3ApplyVersionLabels === "function" ? window.sona3ApplyVersionLabels() : undefined;
  }

  function savedSession(){
    return safe(function(){ return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null"); }, null);
  }

  function saveSession(session){
    (window.Sona3Platform?.sessionStorage?.set || (value => localStorage.setItem("sona3_v067_supabase_session", value)))(JSON.stringify(session || null));
  }

  function clearSession(){
    if (window.Sona3Platform?.sessionStorage) window.Sona3Platform.sessionStorage.remove(); else localStorage.removeItem("sona3_v067_supabase_session");
  }

  function accessToken(){
    return savedSession() && savedSession().access_token;
  }

  function headers(authenticated){
    return {
      apikey: ANON_KEY,
      Authorization: "Bearer " + (authenticated && accessToken() ? accessToken() : ANON_KEY),
      "Content-Type": "application/json"
    };
  }

  function sleep(ms){
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function isNetworkError(error){
    const msg = String(error && error.message || error || "").toLowerCase();
    return error instanceof TypeError ||
      error && error.name === "AbortError" ||
      error && error.name === "TimeoutError" ||
      error && error.code === "SONA3_TIMEOUT" ||
      msg.includes("failed to fetch") ||
      msg.includes("network") ||
      msg.includes("load failed") ||
      msg.includes("timeout") ||
      msg.includes("تعذر الاتصال");
  }

	  async function request(path, options){
	    let lastError = null;
        const endpoint = String(path || "").split("?")[0];
	    for(let attempt = 0; attempt < 3; attempt++){
          const controller = typeof AbortController === "function" ? new AbortController() : null;
          const timeoutId = controller ? setTimeout(function(){ controller.abort(); }, NETWORK_TIMEOUT_MS) : null;
	      try{
            const requestOptions = Object.assign({}, options || {});
            if(controller) requestOptions.signal = controller.signal;
            debug("request.start", {endpoint:endpoint,attempt:attempt + 1,timeoutMs:NETWORK_TIMEOUT_MS});
	        const res = await fetch(SUPABASE_URL + path, requestOptions);
	        const text = await res.text();
	        let data = null;
	        if(text){
	          try{ data = JSON.parse(text); }catch(_){ data = text; }
	        }
	        if(!res.ok){
	          const msg = data && (data.message || data.error_description || data.error) || "تعذر الاتصال بالنظام";
              const failure = new Error(msg);
              failure.status = res.status;
	          throw failure;
	        }
            debug("request.success", {endpoint:endpoint,status:res.status,attempt:attempt + 1});
	        return data;
	      }catch(error){
            if(error && error.name === "AbortError") error = timeoutError(endpoint, NETWORK_TIMEOUT_MS);
	        lastError = error;
            debug("request.failure", {endpoint:endpoint,attempt:attempt + 1,message:error && error.message || String(error)}, attempt === 2 ? "error" : "warn");
	        if(!isNetworkError(error) || attempt === 2) throw error;
	        await sleep(450 + attempt * 750);
          }finally{
            if(timeoutId) clearTimeout(timeoutId);
	      }
	    }
	    throw lastError || new Error("تعذر الاتصال بالنظام");
	  }

	  async function requestWithCount(path, options){
	    let lastError = null;
        const endpoint = String(path || "").split("?")[0];
	    for(let attempt = 0; attempt < 3; attempt++){
          const controller = typeof AbortController === "function" ? new AbortController() : null;
          const timeoutId = controller ? setTimeout(function(){ controller.abort(); }, NETWORK_TIMEOUT_MS) : null;
	      try{
            const requestOptions = Object.assign({}, options || {});
            if(controller) requestOptions.signal = controller.signal;
            debug("request-count.start", {endpoint:endpoint,attempt:attempt + 1,timeoutMs:NETWORK_TIMEOUT_MS});
	        const res = await fetch(SUPABASE_URL + path, requestOptions);
	        const text = await res.text();
	        let data = null;
	        if(text){
	          try{ data = JSON.parse(text); }catch(_){ data = text; }
	        }
	        if(!res.ok && res.status !== 206){
	          const msg = data && (data.message || data.error_description || data.error) || "تعذر الاتصال بالنظام";
              const failure = new Error(msg);
              failure.status = res.status;
	          throw failure;
	        }
	        const range = res.headers && res.headers.get("content-range") || "";
	        const totalMatch = range.match(/\/\s*(\d+|\*)\s*$/);
            debug("request-count.success", {endpoint:endpoint,status:res.status,attempt:attempt + 1});
	        return {
	          data: Array.isArray(data) ? data : [],
	          count: totalMatch && totalMatch[1] !== "*" ? Number(totalMatch[1]) : (Array.isArray(data) ? data.length : 0)
	        };
	      }catch(error){
            if(error && error.name === "AbortError") error = timeoutError(endpoint, NETWORK_TIMEOUT_MS);
	        lastError = error;
            debug("request-count.failure", {endpoint:endpoint,attempt:attempt + 1,message:error && error.message || String(error)}, attempt === 2 ? "error" : "warn");
	        if(!isNetworkError(error) || attempt === 2) throw error;
	        await sleep(450 + attempt * 750);
          }finally{
            if(timeoutId) clearTimeout(timeoutId);
	      }
	    }
	    throw lastError || new Error("تعذر الاتصال بالنظام");
	  }


  function username(){
    const user = safe(function(){ return currentUser || window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null"); }, null) || {};
    return String(user.username || "").trim();
  }

  function currentUserObject(){
    return safe(function(){ return currentUser || window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null"); }, null) || null;
  }

  function normalizeRoleCode(user){
    return String(user && (user.roleCode || user.role || "") || "").trim().toLowerCase();
  }

  function setAllowedRegionsForCurrentUser(_regions){
    // V6.0.9: allowed regions are authoritative only from current_app_context_v609.
    // Never infer or overwrite a user's security scope from the currently loaded case page.
    return currentUserObject();
  }

  function emailFor(name){
    return String(name || "").trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "") + "@" + EMAIL_DOMAIN;
  }

  async function signInSupabase(password){
    const name = username();
    if(!name) throw new Error("لا يوجد مستخدم حالي");
    const session = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: headers(false),
      body: JSON.stringify({email: emailFor(name), password: password})
    });
    saveSession(session);
    return session;
  }

  async function ensureSupabaseSession(){
    if(accessToken()) return savedSession();
    throw new Error("انتهت جلسة الدخول. سجل الدخول مرة أخرى.");
  }

  function legacyValue(item, keys){
    const row = item && item.legacy_row || {};
    for(const key of keys){
      const value = row[key];
      if(value !== undefined && value !== null && String(value).trim() !== "") return value;
    }
    return "";
  }

  function imageUrl(record){
    if(!record) return "";
    if(record.__signedUrl) return record.__signedUrl;
    // سجل R2 بلا رابط موقّع يعرض placeholder؛ لا يوجد مسار مباشر بديل.
    if(record.r2_key) return "/assets/branding/image-unavailable.svg";
    return CONFIG.allowGoogleDriveImageFallback === true ? (record.legacy_drive_url || "") : "";
  }

  function chunkArray(values, size){
    const chunks = [];
    for(let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size));
    return chunks;
  }

  async function loadImagesForCases(cases){
    const ids = (cases || []).map(item => item && item.id).filter(Boolean);
    if(!ids.length) return {};

    const byCase = {};
    for(const group of chunkArray(ids, 80)){
      const query = [
        "select=case_id,side,r2_key,legacy_drive_url",
        "deleted_at=is.null",
        "case_id=in.(" + group.map(encodeURIComponent).join(",") + ")"
      ].join("&");
      try{
        const images = await request("/rest/v1/case_images?" + query, {headers: headers(true)});
        (images || []).forEach(img => {
          if(!img || !img.case_id || !img.side) return;
          byCase[img.case_id] = byCase[img.case_id] || {};
          byCase[img.case_id][img.side] = img;
        });
      }catch(e){
        console.warn("case_images load skipped", e && e.message || e);
        return byCase;
      }
    }
    const r2Records = [];
    Object.keys(byCase).forEach(function(caseId){
      Object.keys(byCase[caseId] || {}).forEach(function(side){
        const record = byCase[caseId][side];
        if(record && record.r2_key) r2Records.push(record);
      });
    });
    if(r2Records.length && window.SONA3_SECURE_IMAGES){
      try{
        debug("images.sign.start", {count:r2Records.length,timeoutMs:IMAGE_SIGN_TIMEOUT_MS});
        const signed = await withTimeout(
          window.SONA3_SECURE_IMAGES.signBatch(r2Records.map(function(r){return r.r2_key;})),
          IMAGE_SIGN_TIMEOUT_MS,
          "images.sign-batch"
        );
        r2Records.forEach(function(record){
          record.__signedUrl = signed[record.r2_key] || "";
          if(record.__signedUrl){
            window.__SONA3_SIGNED_IMAGE_KEYS__=window.__SONA3_SIGNED_IMAGE_KEYS__||new Map();
            window.__SONA3_SIGNED_IMAGE_KEYS__.set(record.__signedUrl,record.r2_key);
          }
        });
        debug("images.sign.success", {count:r2Records.length,signedCount:Object.keys(signed || {}).length});
      }catch(error){
        debug("images.sign.skipped", {count:r2Records.length,message:error && error.message || String(error)}, "warn");
      }
    }
    return byCase;
  }

  function isUuidText(value){
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "").trim());
  }

  function humanDynamicLabel(key, fallback){
    const labels = {
      case_id:"رقم الحالة",name:"الاسم",national_id:"الرقم القومي",age:"السن",phone:"رقم الهاتف",
      region:"المنطقة",address:"العنوان التفصيلي",social_status:"الحالة الاجتماعية",spouse_name:"اسم الزوج أو الزوجة",family_count:"عدد أفراد الأسرة",
      house_type:"نوع المنزل",roof_type:"نوع السقف",income_source:"مصدر الدخل",income_value:"قيمة الدخل",
      assets:"أملاك؟",has_debt:"هل يوجد ديون؟",debt_value:"قيمة الديون",
      has_sick_member:"أحد أفراد الأسرة مريض؟",disease_details:"تفاصيل المرض",volunteer:"المتطوع المسؤول",notes:"الملاحظات"
    };
    const raw = String(fallback || "").trim();
    if(raw && !isUuidText(raw)) return raw;
    return labels[key] || "";
  }

  async function loadCaseFieldsById(force){
    if(caseFieldsById && !force) return caseFieldsById;
    caseFieldsById = {};
    caseFieldsByKey = {};
    caseSectionsById = {};
    try{
      const results = await Promise.all([
        request("/rest/v1/case_fields?select=id,section_id,field_key,canonical_key,label_ar,field_type,sort_order,options,is_active,required,storage_mode,storage_column&order=sort_order.asc", {headers: headers(true)}),
        request("/rest/v1/case_form_sections?select=id,section_key,title_ar,sort_order,is_active&order=sort_order.asc", {headers: headers(true)}).catch(function(){ return []; })
      ]);
      const fields = results[0] || [];
      (results[1] || []).forEach(function(section){
        if(section && section.id) caseSectionsById[section.id] = {
          id:section.id,
          key:section.section_key || section.id,
          title:section.title_ar || section.section_key || "بيانات الحالة",
          sortOrder:Number(section.sort_order) || 0,
          active:section.is_active !== false
        };
      });

      const rawById = {};
      fields.forEach(function(field){
        if(!field || !field.id) return;
        const section = caseSectionsById[field.section_id] || {key:"other",title:"بيانات إضافية",sortOrder:999,active:true};
        const options = field.options || {};
        const key = normalizeDynamicKey(field.canonical_key || field.field_key || field.id,field.label_ar || field.field_key || "",section.key,section.title);
        rawById[field.id] = {
          id:field.id,
          key:key,
          label:humanDynamicLabel(key,field.label_ar || field.field_key),
          type:field.field_type || "text",
          sortOrder:Number(field.sort_order) || 0,
          sectionKey:section.key,
          sectionTitle:section.title,
          sectionSortOrder:section.sortOrder,
          active:field.is_active !== false,
          sectionActive:section.active !== false,
          required:field.required === true,
          storageMode:String(field.storage_mode || options.storageMode || (options.computed ? "computed" : "dynamic")).toLowerCase(),
          storageColumn:String(field.storage_column || options.storageColumn || ""),
          options:options,
          mergedIntoFieldId:String(options.mergedIntoFieldId || options.merged_into_field_id || "")
        };
      });

      const activeByKey = {};
      Object.keys(rawById).forEach(function(id){
        const meta = rawById[id];
        if(meta.active && meta.sectionActive && meta.key && !activeByKey[meta.key]) activeByKey[meta.key] = meta;
      });

      Object.keys(rawById).forEach(function(id){
        const source = rawById[id];
        let resolved = source;
        if(!source.active || !source.sectionActive || source.options.compatibilityField === true || source.options.hiddenFromForms === true){
          const target = rawById[source.mergedIntoFieldId] || activeByKey[source.key];
          if(target) resolved = target;
        }
        const label = humanDynamicLabel(resolved.key,resolved.label);
        const visibleBase = !!label && resolved.active !== false && resolved.sectionActive !== false && resolved.storageMode !== "legacy" && resolved.options.compatibilityField !== true && resolved.options.hiddenFromForms !== true;
        const showView = visibleBase && resolved.options.showInView !== false;
        const showPrint = visibleBase && resolved.options.showInPrint !== false;
        caseFieldsById[id] = Object.assign({},resolved,{sourceFieldId:id,label:label,showView:showView,showPrint:showPrint});
        if((showView || showPrint) && resolved.key && !caseFieldsByKey[resolved.key]) caseFieldsByKey[resolved.key] = caseFieldsById[id];
      });
    }catch(error){
      console.warn("case_fields schema load skipped", error && error.message || error);
    }
    return caseFieldsById;
  }

  function displayDynamicValue(row){
    if(!row) return "";
    if(row.value_text !== null && row.value_text !== undefined) return String(row.value_text);
    if(row.value_json === null || row.value_json === undefined) return "";
    if(typeof row.value_json === "string") return row.value_json;
    return JSON.stringify(row.value_json);
  }

  async function loadDynamicValuesForCases(cases){
    const ids = (cases || []).map(item => item && item.id).filter(Boolean);
    if(!ids.length) return {};
    let fields = await loadCaseFieldsById();
    const byCase = {};
    for(const group of chunkArray(ids, 80)){
      const query = [
        "select=case_id,field_id,value_text,value_json",
        "case_id=in.(" + group.map(encodeURIComponent).join(",") + ")"
      ].join("&");
      try{
        const values = await request("/rest/v1/case_dynamic_values?" + query, {headers: headers(true)});
        (values || []).forEach(valueRow => {
          if(!valueRow || !valueRow.case_id || !valueRow.field_id) return;
          const field = fields[valueRow.field_id];
          // Orphaned/technical field ids must never be exposed to end users.
          if(!field || (field.showView === false && field.showPrint === false) || !field.label || isUuidText(field.label)) return;
          // Fixed/computed values have one canonical source in public.cases. Ignore
          // their historical case_dynamic_values copies to prevent stale values
          // from leaking back into Add/Edit/View after the V6.1.8 migration.
          if(String(field.storageMode || "dynamic").toLowerCase() !== "dynamic") return;
          const value = displayDynamicValue(valueRow);
          if(String(value || "").trim() === "") return;
          byCase[valueRow.case_id] = byCase[valueRow.case_id] || [];
          const canonicalKey = normalizeDynamicKey(field.key,field.label,field.sectionKey,field.sectionTitle);
          const existing = byCase[valueRow.case_id].find(item => item.key === canonicalKey);
          const entry = {
            fieldId:valueRow.field_id,
            key:canonicalKey,
            label:field.label,
            type:field.type,
            value:value,
            sortOrder:field.sortOrder,
            sectionKey:field.sectionKey || "other",
            sectionTitle:field.sectionTitle || "بيانات إضافية",
            sectionSortOrder:Number(field.sectionSortOrder) || 999,
            storageMode:field.storageMode || "dynamic",
            storageColumn:field.storageColumn || "",
            options:field.options || {},
            showView:field.showView !== false,
            showPrint:field.showPrint !== false
          };
          if(!existing){ byCase[valueRow.case_id].push(entry); }
          else if(String(existing.value || "").trim() === "" && String(value || "").trim() !== "") Object.assign(existing,entry);
        });
      }catch(error){
        console.warn("case_dynamic_values load skipped", error && error.message || error);
        return byCase;
      }
    }
    Object.keys(byCase).forEach(caseId => byCase[caseId].sort(function(a, b){ return (a.sortOrder || 0) - (b.sortOrder || 0); }));
    return byCase;
  }

  function normalizeArabicText(value){
    return String(value||"").trim().toLowerCase()
      .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
      .replace(/[\u064B-\u065F\u0670]/g,"")
      .replace(/[\s\-/]+/g,"_").replace(/^_+|_+$/g,"");
  }
  function normalizeDynamicKey(value,label,sectionKey,sectionTitle){
    if(window.SONA3_CASE_FIELD_CANONICALIZER && typeof window.SONA3_CASE_FIELD_CANONICALIZER.canonicalKey === "function"){
      return window.SONA3_CASE_FIELD_CANONICALIZER.canonicalKey(value,label,sectionKey,sectionTitle);
    }
    const raw=normalizeArabicText(value);
    const labelText=normalizeArabicText(label);
    const sectionText=normalizeArabicText(String(sectionKey||"")+" "+String(sectionTitle||""));
    const aliases={
      caseid:"case_id",case_number:"case_id",case_no:"case_id",legacy_case_id:"case_id",case_code:"case_id",
      full_name:"name",beneficiary_name:"name",person_name:"name",
      nationalid:"national_id",national_number:"national_id",national_no:"national_id",nid:"national_id",
      mobile:"phone",mobile_number:"phone",phone_number:"phone",telephone:"phone",
      area:"region",region_name:"region",area_name:"region",
      marital_status:"social_status",social_state:"social_status",social_case:"social_status",
      spouse:"spouse_name",spouse_full_name:"spouse_name",husband_name:"spouse_name",wife_name:"spouse_name",
      family_members:"family_count",family_size:"family_count",household_size:"family_count",family_number:"family_count",
      job:"income_source",work:"income_source",employment:"income_source",source_of_income:"income_source",work_source:"income_source",
      income:"income_value",monthly_income:"income_value",income_amount:"income_value",
      has_sick_member:"has_sick_member",sick_family_member:"has_sick_member",family_sick:"has_sick_member",
      disease_details:"disease_details",illness_details:"disease_details",
      detailed_address:"address",full_address:"address",remarks:"notes",volunteer_name:"volunteer",responsible_volunteer:"volunteer"
    };
    if(aliases[raw]) return aliases[raw];
    if(/^(case_?id|رقم_?الحاله|كود_?الحاله)$/.test(raw)||/^(رقم_?الحاله|كود_?الحاله|case_?id)$/.test(labelText)) return "case_id";
    if(/^(الاسم|اسم_?الحاله|اسم_?المستفيد)$/.test(labelText)) return "name";
    if(/رقم_?قومي|الرقم_?القومي/.test(labelText)) return "national_id";
    if(/(موبايل|هاتف|تليفون)/.test(labelText)) return "phone";
    if(/(^|_)السن($|_)|العمر/.test(labelText)) return "age";
    if(/المنطقه/.test(labelText)&&!/عنوان/.test(labelText)) return "region";
    if(/المتطوع/.test(labelText)) return "volunteer";
    if(/ملاحظ/.test(labelText)) return "notes";
    if(/عنوان/.test(labelText)) return "address";
    if(/مصدر_?الدخل|الدخل_?والعمل|العمل_?والدخل/.test(labelText)) return "income_source";
    if(/قيمه_?الدخل|مبلغ_?الدخل|الدخل_?الشهري/.test(labelText)) return "income_value";
    if(/احد_?افراد_?الاسره_?مريض|فرد_?مريض|هل_?يوجد_?مريض/.test(labelText)) return "has_sick_member";
    if(/تفاصيل_?المرض|بيانات_?المرض|نوع_?المرض/.test(labelText)) return "disease_details";
    if(/عدد_?(افراد_?)?الاسره|^افراد_?الاسره$/.test(labelText)) return "family_count";
    if(/اسم_?(الزوج|الزوجه)|الزوج_?او_?الزوجه/.test(labelText)) return "spouse_name";
    if(/الحاله_?الاجتماعيه/.test(labelText)) return "social_status";
    if((raw==="status"||raw==="case")&&/اجتماع/.test(sectionText)) return "social_status";
    return raw;
  }
  function fixedCompatibilityMap(item){
    return {
      case_id:item.legacy_case_id || item.id || "",
      name:item.name || "",
      // Invalid legacy-only identifiers remain preserved in legacy_row for manual
      // review, but are not promoted back into the canonical national_id field.
      national_id:item.national_id || "",
      phone:item.phone || "",
      address:item.address || "",
      family_count:item.family_count == null ? (item.family_members || "") : item.family_count,
      family_members:item.family_count == null ? (item.family_members || "") : item.family_count,
      social_status:item.social_status || "",
      income_source:item.income_source || item.aid_type || "",
      aid_type:item.aid_type || item.income_source || "",
      priority:item.priority || "",
      legacy_record_status:item.status || "",
      legacy_source:item.source || "",
      notes:item.notes || "",
      region:regionsById[item.region_id] || "",
      volunteer:item.volunteer_name || "",
      volunteer_name:item.volunteer_name || ""
    };
  }
  function detailValueMatchesCondition(field, valueMap){
    const conditional = field && field.options && field.options.conditional;
    if(!conditional || !conditional.fieldKey) return true;
    const sourceKey = normalizeDynamicKey(conditional.fieldKey);
    const current = String(valueMap[sourceKey] == null ? "" : valueMap[sourceKey]).trim();
    const expected = String(conditional.value == null ? "" : conditional.value).trim();
    if(String(conditional.match || "") === "semantic" && expected === "married"){
      const normalized = normalizeArabicText(current).replace(/_/g,"");
      return normalized === "married" || (normalized.includes("متزوج") && !normalized.includes("غيرمتزوج"));
    }
    const normalizeYesNo = function(v){ const x=String(v||"").trim().toLowerCase(); if(["yes","true","1","نعم"].includes(x)) return "yes"; if(["no","false","0","لا"].includes(x)) return "no"; return x; };
    return normalizeYesNo(current) === normalizeYesNo(expected);
  }
  function mergeDynamicWithLegacy(item, dynamicValues){
    const compat = fixedCompatibilityMap(item);
    const raw = Array.isArray(dynamicValues) ? dynamicValues.slice() : [];
    const byKey = new Map();
    raw.forEach(function(entry){
      const key=normalizeDynamicKey(entry&&entry.key,entry&&entry.label,entry&&entry.sectionKey,entry&&entry.sectionTitle);
      if(key && !byKey.has(key)) byKey.set(key,Object.assign({},entry,{key:key}));
    });
    const valueMap = Object.assign({},compat);
    byKey.forEach(function(entry,key){
      const field=caseFieldsByKey&&caseFieldsByKey[key];
      const fixedOrComputed=field && ["fixed","computed","computed_fixed"].includes(String(field.storageMode||"").toLowerCase());
      if(!fixedOrComputed && String(entry.value == null ? "" : entry.value).trim() !== "") valueMap[key]=entry.value;
    });

    Object.keys(caseFieldsByKey || {}).forEach(function(key){
      const field=caseFieldsByKey[key];
      if(!field || (field.showView===false && field.showPrint===false)) return;
      if(!detailValueMatchesCondition(field,valueMap)){ byKey.delete(key); return; }
      let value="";
      const mode=String(field.storageMode||"dynamic").toLowerCase();
      if(mode === "fixed" || mode === "computed_fixed" || (mode === "computed" && key === "case_id")) value=compat[key] == null ? "" : compat[key];
      else if(mode === "computed" && key === "age"){
        const c=window.SONA3_CASE_FIELD_CANONICALIZER;
        value=c&&typeof c.calculateAgeFromNationalId==="function" ? c.calculateAgeFromNationalId(compat.national_id||"") : "";
      }else if(byKey.has(key)) value=byKey.get(key).value;
      const existing=byKey.get(key);
      byKey.set(key,Object.assign({},existing||{}, {
        fieldId:field.id,key:field.key,label:field.label,type:field.type,value:String(value == null ? "" : value),
        sortOrder:field.sortOrder,sectionKey:field.sectionKey||"other",sectionTitle:field.sectionTitle||"بيانات إضافية",
        sectionSortOrder:Number(field.sectionSortOrder)||999,storageMode:field.storageMode||"dynamic",
        options:field.options||{},showView:field.showView!==false,showPrint:field.showPrint!==false,
        schemaPlaceholder:String(value == null ? "" : value).trim()===""
      }));
      valueMap[key]=value;
    });
    return Array.from(byKey.values()).filter(function(entry){
      const field=caseFieldsByKey&&caseFieldsByKey[entry.key];
      return field && (field.showView!==false || field.showPrint!==false) && detailValueMatchesCondition(field,valueMap);
    }).sort(function(a,b){return (a.sectionSortOrder||0)-(b.sectionSortOrder||0)||(a.sortOrder||0)-(b.sortOrder||0);});
  }
  function toLegacyRow(item, index, imageMap, dynamicValues){
    const images = imageMap || {};
    const mergedDynamic = mergeDynamicWithLegacy(item, dynamicValues);
    const dynamicMap = {};
    mergedDynamic.forEach(function(entry){
      const key=normalizeDynamicKey(entry && entry.key,entry && entry.label,entry && entry.sectionKey,entry && entry.sectionTitle);
      if(key && !Object.prototype.hasOwnProperty.call(dynamicMap,key)) dynamicMap[key]=String(entry.value == null ? "" : entry.value);
    });
    const compat = fixedCompatibilityMap(item);
    const value = function(keys){
      for(const key of keys){
        const normalized=normalizeDynamicKey(key);
        if(Object.prototype.hasOwnProperty.call(dynamicMap,normalized) && String(dynamicMap[normalized]).trim()!=="") return dynamicMap[normalized];
        if(Object.prototype.hasOwnProperty.call(compat,normalized) && String(compat[normalized]||"").trim()!=="") return compat[normalized];
      }
      return "";
    };
    const row = [
      legacyValue(item,[""]) || String(index + 1),
      value(["name"]),
      value(["national_id"]),
      value(["phone"]),
      value(["income_source","aid_type"]),
      value(["social_status","status"]),
      value(["family_count","family_members"]),
      value(["notes"]),
      value(["region"]),
      value(["volunteer","volunteer_name"]),
      value(["case_id"]) || item.id,
      imageUrl(images.front),
      imageUrl(images.back)
    ];
    row.__supabaseId = item.id;
    row.__updatedAt = item.updated_at || "";
    row.__regionId = item.region_id || "";
    row.__dynamicValues = mergedDynamic;
    row.__dynamicMap = dynamicMap;
    return row;
  }

	  function cleanSearchTerm(value){
	    return String(value || "").trim().replace(/[,*()]/g, " ").replace(/\s+/g, " ");
	  }

	  function enc(value){
	    return encodeURIComponent(String(value == null ? "" : value));
	  }

	  function selectedColumns(){
	    return "id,legacy_case_id,name,national_id,phone,address,family_count,family_members,social_status,income_source,aid_type,priority,source,status,notes,region_id,volunteer_name,created_at,updated_at,legacy_row";
	  }

	  function pageBounds(page, pageSize){
	    const safePageSize = Math.min(Math.max(Number(pageSize) || Number(CONFIG.caseResultsPageSize) || 50, 10), 200);
	    const safePage = Math.max(Number(page) || 1, 1);
	    const from = (safePage - 1) * safePageSize;
	    return {page:safePage, pageSize:safePageSize, from, to:from + safePageSize - 1};
	  }

	  function regionIdForName(name){
	    const clean = String(name || "").trim().toLowerCase();
	    if(!clean) return "";
	    for(const id of Object.keys(regionsById || {})){
	      if(String(regionsById[id] || "").trim().toLowerCase() === clean) return id;
	    }
	    return "";
	  }

	  function addFieldSearch(params, clean){
	    if(!clean) return;
	    const pattern = "*" + clean + "*";
	    const fields = ["name", "national_id", "phone", "legacy_case_id", "address", "social_status", "volunteer_name", "notes"];
	    params.push("or=(" + fields.map(field => field + ".ilike." + enc(pattern)).join(",") + ")");
	  }

	  function addNotEmpty(params, field){
	    params.push(field + "=not.is.null");
	    params.push(field + "=neq.");
	  }

	  function addMissing(params, field){
	    params.push("or=(" + field + ".is.null," + field + ".eq.)");
	  }

	  function addCaseFilters(params, filters){
	    filters = filters || {};
	    if(filters.region){
	      const id = regionIdForName(filters.region);
	      if(id) params.push("region_id=eq." + enc(id));
	      else params.push("legacy_row->>المنطقة=eq." + enc(filters.region));
	    }
	    if(filters.status) params.push("social_status=eq." + enc(filters.status));
	    if(filters.volunteer) params.push("volunteer_name=eq." + enc(filters.volunteer));

	    const dataStatus = String(filters.dataStatus || "");
	    if(dataStatus === "complete"){
	      addNotEmpty(params, "national_id");
	      addNotEmpty(params, "phone");
	    }else if(dataStatus === "incomplete"){
	      params.push("or=(national_id.is.null,national_id.eq.,phone.is.null,phone.eq.)");
	    }else if(dataStatus === "missingNationalId"){
	      addMissing(params, "national_id");
	    }else if(dataStatus === "missingPhone"){
	      addMissing(params, "phone");
	    }else if(dataStatus === "missingBoth"){
	      params.push("and=(or(national_id.is.null,national_id.eq.),or(phone.is.null,phone.eq.))");
	    }

	    const incompleteType = String(filters.incompleteType || "");
	    if(incompleteType === "nationalId") addMissing(params, "national_id");
	    if(incompleteType === "phone") addMissing(params, "phone");
	    if(incompleteType === "nationalOrPhone") params.push("or=(national_id.is.null,national_id.eq.,phone.is.null,phone.eq.)");
	    if(incompleteType === "region") params.push("region_id=is.null");
	    if(incompleteType === "volunteer") addMissing(params, "volunteer_name");
	    if(incompleteType === "status") addMissing(params, "social_status");
	    if(incompleteType === "family") params.push("family_members=is.null");
	    if(incompleteType === "caseId") addMissing(params, "legacy_case_id");
	    if(incompleteType === "core") params.push("or=(national_id.is.null,national_id.eq.,phone.is.null,phone.eq.,region_id.is.null,legacy_case_id.is.null,legacy_case_id.eq.)");
	  }

	  function buildCaseQueryParams(options){
	    options = options || {};
	    const params = [
	      "select=" + selectedColumns(),
	      "deleted_at=is.null",
	      "order=created_at.desc"
	    ];
	    addCaseFilters(params, options.filters || {});
	    addFieldSearch(params, cleanSearchTerm(options.search || ""));
	    return params;
	  }

		  async function listCasesPage(options){
        const startedAt = Date.now();
        debug("page.start", {page:options && options.page || 1,pageSize:options && options.pageSize || Number(CONFIG.caseResultsPageSize) || 50});
	    await ensureSupabaseSession();
	    await withTimeout(loadRegionsMap(), NETWORK_TIMEOUT_MS, "regions-map");
	    options = options || {};
	    const bounds = pageBounds(options.page, options.pageSize);
	    const params = buildCaseQueryParams(options);

	    const result = await requestWithCount("/rest/v1/cases?" + params.join("&"), {
	      headers: Object.assign({}, headers(true), {
	        Prefer: "count=exact",
	        Range: bounds.from + "-" + bounds.to,
	        "Range-Unit": "items"
	      })
	    });
        debug("page.cases-ready", {rows:(result.data || []).length,total:result.count});
	    const images = await withTimeout(loadImagesForCases(result.data), IMAGE_SIGN_TIMEOUT_MS + NETWORK_TIMEOUT_MS, "page-images").catch(function(error){
          debug("page.images-fallback", {message:error && error.message || String(error)}, "warn");
          return {};
        });
	    const dynamicValues = await withTimeout(loadDynamicValuesForCases(result.data), NETWORK_TIMEOUT_MS * 2, "page-dynamic-values");
	    const rows = (result.data || []).map((item, i) => toLegacyRow(item, bounds.from + i, images[item.id], dynamicValues[item.id]));
	    const safeTotal = Math.max(Number(result.count) || 0, rows.length);
        debug("page.success", {rows:rows.length,total:safeTotal,durationMs:Date.now()-startedAt});
	    return {
	      rows,
	      total: safeTotal,
	      page: bounds.page,
	      pageSize: bounds.pageSize,
	      hasMore: bounds.to + 1 < safeTotal
	    };
	  }

	  async function exportCases(options){
	    await ensureSupabaseSession();
	    await loadRegionsMap();
	    options = options || {};
	    const exportPageSize = Math.min(Math.max(Number(options.pageSize) || Number(CONFIG.caseExportPageSize) || 500, 50), 1000);
	    const maxRows = Math.max(Number(options.maxRows) || Number(CONFIG.caseExportMaxRows) || 100000, exportPageSize);
	    const params = buildCaseQueryParams(options);
	    const rows = [];
	    let total = 0;
	    let offset = 0;
	    let page = 1;

	    while(offset < maxRows){
	      const to = offset + exportPageSize - 1;
	      const result = await requestWithCount("/rest/v1/cases?" + params.join("&"), {
	        headers: Object.assign({}, headers(true), {
	          Prefer: "count=exact",
	          Range: offset + "-" + to,
	          "Range-Unit": "items"
	        })
	      });
	      if(page === 1) total = Number(result.count) || 0;
	      const batch = result.data || [];
	      if(!batch.length) break;

	      const images = await loadImagesForCases(batch);
	      const dynamicValues = await loadDynamicValuesForCases(batch);
	      batch.forEach((item, i) => rows.push(toLegacyRow(item, offset + i, images[item.id], dynamicValues[item.id])));
	      offset += batch.length;

	      if(typeof options.onProgress === "function"){
	        safe(function(){ options.onProgress({loaded: rows.length, total, page, pageSize: exportPageSize}); });
	      }
	      if(rows.length >= total || batch.length < exportPageSize) break;
	      page += 1;
	    }

	    return {
	      rows,
	      total: Math.max(Number(total) || 0, rows.length),
	      exported: rows.length,
	      pageSize: exportPageSize,
	      truncated: rows.length < total
	    };
	  }

	  async function getAccessibleRegionCount(){
	    await ensureSupabaseSession();
	    const user = currentUserObject() || {};
	    const allowed = uniqueSortedRegionNames(user.allowedRegionsList || []);
	    const role = normalizeRoleCode(user).replace(/[\s-]+/g,"_");
	    const globalScope = user.allowedAllRegions === true || ["owner","super_admin","superadmin","admin","general_supervisor","medical_manager"].includes(role);
	    if(!globalScope) return allowed.length;
	    try{
	      const result = await requestWithCount("/rest/v1/regions?select=id&deleted_at=is.null&is_active=eq.true", {
	        headers:Object.assign({},headers(true),{Prefer:"count=exact",Range:"0-0","Range-Unit":"items"})
	      });
	      return Math.max(Number(result.count)||0,allowed.length);
	    }catch(error){
	      console.warn("تعذر حساب عدد المناطق المتاحة", error && error.message || error);
	      return allowed.length;
	    }
	  }

	  async function computeCaseCounts(){
	    await ensureSupabaseSession();
	    try{
	      const rows = await request("/rest/v1/rpc/get_accessible_case_stats_v603", {
	        method:"POST", headers:headers(true), body:"{}"
	      });
	      const row = Array.isArray(rows) ? rows[0] : rows;
	      if(row){
	        const rawTotal = row.total_count ?? row.total;
            if (rawTotal == null || rawTotal === "" || !Number.isSafeInteger(Number(rawTotal)) || Number(rawTotal) < 0) {
              throw new Error("Invalid accessible case total");
            }
            const total = Number(rawTotal);
	        const missingNational = Number(row.missing_national_count ?? row.missingNational ?? 0) || 0;
	        const missingPhone = Number(row.missing_phone_count ?? row.missingPhone ?? 0) || 0;
	        const missingBoth = Number(row.missing_both_count ?? row.missingBoth ?? 0) || 0;
	        const regions = Math.max(Number(row.regions_count||0), await getAccessibleRegionCount());
	        return {total,missingNational,missingPhone,missingBoth,incomplete:Math.max(missingNational,missingPhone),regions};
	      }
	    }catch(error){
	      console.warn("تعذر RPC إحصائيات الحالات، سيتم استخدام count المباشر", error && error.message || error);
	    }
	    const base = "select=id&deleted_at=is.null";
	    async function count(extra){
	      const result = await requestWithCount("/rest/v1/cases?" + [base, extra].filter(Boolean).join("&"), {
	        headers: Object.assign({}, headers(true), {Prefer:"count=exact", Range:"0-0", "Range-Unit":"items"})
	      });
	      return Number(result.count) || 0;
	    }
	    const [total,missingNational,missingPhone,missingBoth] = await Promise.all([
	      count(""), count("or=(national_id.is.null,national_id.eq.)"), count("or=(phone.is.null,phone.eq.)"),
	      count("and=(or(national_id.is.null,national_id.eq.),or(phone.is.null,phone.eq.))")
	    ]);
	    const regions = await getAccessibleRegionCount();
	    return {total,missingNational,missingPhone,missingBoth,incomplete:Math.max(missingNational,missingPhone),regions};
	  }


      async function getCaseCounts(forceRefresh){
        const freshForMs = 20000;
        if(!forceRefresh && caseCountsCache && Date.now() - caseCountsCacheAt < freshForMs){
          return Object.assign({}, caseCountsCache);
        }
        if(caseCountsPromise) return caseCountsPromise;
        caseCountsPromise = computeCaseCounts().then(function(result){
          caseCountsCache = Object.assign({}, result || {});
          caseCountsCacheAt = Date.now();
          return Object.assign({}, caseCountsCache);
        }).finally(function(){
          caseCountsPromise = null;
        });
        return caseCountsPromise;
      }

	  async function getCaseById(caseId){
	    await ensureSupabaseSession();
	    await loadRegionsMap();
	    const rows = await request("/rest/v1/cases?" + [
	      "select=" + selectedColumns(),
	      "id=eq." + enc(caseId),
	      "deleted_at=is.null",
	      "limit=1"
	    ].join("&"), {headers:headers(true)});
	    const item = Array.isArray(rows) ? rows[0] : null;
	    if(!item) return null;
	    const images = await loadImagesForCases([item]);
	    const dynamicValues = await loadDynamicValuesForCases([item]);
	    return toLegacyRow(item,0,images[item.id],dynamicValues[item.id]);
	  }

      function normalizedSearchComparable(value){
        return String(value == null ? "" : value).trim().toLowerCase()
          .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
          .replace(/[\u064B-\u065F\u0670]/g,"")
          .replace(/\s+/g," ");
      }

      function searchReasonForLegacyRow(row, clean){
        const q = normalizedSearchComparable(clean);
        if(!q) return "";
        const map = row && row.__dynamicMap || {};
        const fields = [
          ["الاسم",row && row[1]],
          ["اسم الزوج/الزوجة",map.spouse_name],
          ["الرقم القومي",row && row[2]],
          ["رقم الموبايل",row && row[3]],
          ["كود الحالة",row && row[10]],
          ["المنطقة",row && row[8]],
          ["العنوان",map.address],
          ["الحالة الاجتماعية",map.social_status || row && row[5]]
        ];
        for(const pair of fields){
          if(normalizedSearchComparable(pair[1]).includes(q)) return "مطابقة بـ " + pair[0];
        }
        return "";
      }

      async function supplementalSearchCaseIds(clean, limit){
        const ids = new Set();
        const safeLimit = Math.max(20, Math.min(Number(limit) || 100, 200));
        try{
          const fields = await loadCaseFieldsById();
          const spouseFieldIds = Object.keys(fields || {}).filter(function(id){
            const field = fields[id];
            return field && field.key === "spouse_name";
          });
          if(spouseFieldIds.length){
            const path = "/rest/v1/case_dynamic_values?select=case_id&field_id=in.(" + spouseFieldIds.map(enc).join(",") + ")&value_text=ilike." + enc("*"+clean+"*") + "&limit=" + safeLimit;
            const values = await request(path,{headers:headers(true)});
            (values || []).forEach(function(row){ if(row && row.case_id) ids.add(row.case_id); });
          }
        }catch(error){ console.warn("spouse-name supplemental search skipped", error && error.message || error); }

        const q = normalizedSearchComparable(clean);
        const regionIds = Object.keys(regionsById || {}).filter(function(id){
          return normalizedSearchComparable(regionsById[id]).includes(q);
        });
        if(regionIds.length){
          try{
            const rows = await request("/rest/v1/cases?select=id&deleted_at=is.null&region_id=in.(" + regionIds.map(enc).join(",") + ")&limit=" + safeLimit,{headers:headers(true)});
            (rows || []).forEach(function(row){ if(row && row.id) ids.add(row.id); });
          }catch(error){ console.warn("region-name supplemental search skipped", error && error.message || error); }
        }
        return Array.from(ids).slice(0,safeLimit);
      }

      async function loadSupplementalCases(ids, clean){
        ids = Array.from(new Set((ids || []).filter(Boolean)));
        if(!ids.length) return [];
        const items = await request("/rest/v1/cases?select=" + selectedColumns() + "&deleted_at=is.null&id=in.(" + ids.map(enc).join(",") + ")&order=created_at.desc",{headers:headers(true)});
        const safeItems = Array.isArray(items) ? items : [];
        const images = await loadImagesForCases(safeItems).catch(function(){ return {}; });
        const dynamicValues = await loadDynamicValuesForCases(safeItems);
        return safeItems.map(function(item,index){
          const row = toLegacyRow(item,index,images[item.id],dynamicValues[item.id]);
          row.__matchReason = searchReasonForLegacyRow(row,clean) || "مطابقة ببيانات إضافية";
          return row;
        });
      }

	  async function searchCasesFromSupabase(queryText, options){
    await ensureSupabaseSession();
    await loadRegionsMap();

    const clean = cleanSearchTerm(queryText);
    if(!clean) return [];

        const requestedPage = options && options.page || 1;
        const requestedSize = options && options.pageSize || options && options.limit || Number(CONFIG.caseResultsPageSize) || 50;
	    const page = await listCasesPage({
	      search: clean,
	      page: requestedPage,
	      pageSize: requestedSize,
	      filters: options && options.filters || {}
	    });
        page.rows.forEach(function(row){ row.__matchReason = searchReasonForLegacyRow(row,clean); });

        if(Number(requestedPage) === 1){
          const supplementalIds = await supplementalSearchCaseIds(clean,requestedSize);
          const existing = new Set(page.rows.map(function(row){ return row && row.__supabaseId; }).filter(Boolean));
          const missingIds = supplementalIds.filter(function(id){ return !existing.has(id); });
          if(missingIds.length){
            const extraRows = await loadSupplementalCases(missingIds,clean);
            const merged = extraRows.concat(page.rows).filter(function(row,index,all){
              const id = row && row.__supabaseId;
              return id && all.findIndex(function(item){ return item && item.__supabaseId === id; }) === index;
            });
            page.rows = merged.slice(0,Math.max(Number(requestedSize)||50,10));
            page.total = Math.max(Number(page.total)||0,page.rows.length);
            page.supplementalMatches = extraRows.length;
          }
        }
	    return options && options.returnPage ? page : page.rows;
	  }

  async function loadRegionsMap(forceRefresh){
    if(!forceRefresh && Object.keys(regionsById).length && Date.now() - regionsMapLoadedAt < 5 * 60 * 1000){
      return regionsById;
    }
    if(regionsMapPromise) return regionsMapPromise;
    regionsMapPromise = request("/rest/v1/regions?select=id,name&deleted_at=is.null&is_active=eq.true", {headers: headers(true)})
      .then(function(regions){
        regionsById = Object.fromEntries((regions || []).map(function(r){ return [r.id, r.name]; }));
        regionsMapLoadedAt = Date.now();
        return regionsById;
      })
      .finally(function(){ regionsMapPromise = null; });
    return regionsMapPromise;
  }

  async function authoritativeContextRegionNames(forceRefresh){
    await ensureSupabaseSession();
    let user = currentUserObject() || {};
    let names = Array.isArray(user.allowedRegionsList) ? user.allowedRegionsList.slice() : [];
    if((forceRefresh || !names.length) && window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.refreshContext === "function"){
      try{
        user = await window.SONA3_SESSION_MANAGER.refreshContext(!!forceRefresh) || user;
        names = Array.isArray(user && user.allowedRegionsList) ? user.allowedRegionsList.slice() : names;
      }catch(error){ console.warn("authoritative region context refresh skipped", error && error.message || error); }
    }
    return uniqueSortedRegionNames(names);
  }

  async function listRegions(){
    // V6.0.9: region dropdowns are populated only from the signed session context.
    // Never derive the user's allowed scope from cases or an unrestricted regions query.
    return authoritativeContextRegionNames(false);
  }

  function uniqueSortedRegionNames(values){
    return Array.from(new Set((values || [])
      .map(value => String(value || "").trim())
      .filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "ar"));
  }

  async function listCasesCleanRegions(){
    try{
      const rows = await request("/rest/v1/cases_clean?select=region&region=not.is.null&order=region.asc", {
        headers: headers(!!accessToken())
      });
      return uniqueSortedRegionNames((rows || []).map(row => row && row.region));
    }catch(error){
      console.warn("cases_clean region fallback skipped", error && error.message || error);
      return [];
    }
  }

  async function listDistributionRegionNames(){
    // Distribution uses the same authoritative region scope as every other module.
    return authoritativeContextRegionNames(false);
  }

  function updateLoadingBadge(loadedCount){
    const badge = document.getElementById("totalCasesBadgeText");
    if(badge){
      const currentCount = (allRows && allRows.length) || 0;
      badge.textContent = "جاري تحديث الحالات في الخلفية... المعروض الآن " + currentCount + " حالة، تم جلب " + loadedCount + " حالة";
    }
  }

  let casesUiRefreshFrame = 0;
  function flushCasesUiRefresh(){
    casesUiRefreshFrame = 0;
    const startedAt = Date.now();
    safe(function(){ if(typeof applyCasesSorting === "function") applyCasesSorting(); });
    safe(function(){ if(typeof updateTotalCasesBadge === "function") updateTotalCasesBadge(); });
    safe(function(){ if(typeof updateVolunteerFilterOptions === "function") updateVolunteerFilterOptions(); });
    safe(function(){ if(typeof renderStatsPanel === "function") renderStatsPanel(); });
    // updateTotalCasesBadge owns the home dashboard refresh. Rendering it again
    // here previously caused repeated DOM writes and observer feedback.
    safe(function(){ if(typeof renderRecentCasesList === "function") renderRecentCasesList("searchRecentCases"); });
    debug("ui.refresh.flush", {durationMs:Date.now()-startedAt,rows:Array.isArray(allRows)?allRows.length:0});
  }
  function refreshCasesUi(partial){
    if(partial) return;
    if(casesUiRefreshFrame) return;
    const schedule = window.requestAnimationFrame || function(callback){ return window.setTimeout(callback, 16); };
    casesUiRefreshFrame = schedule(flushCasesUiRefresh);
    debug("ui.refresh.scheduled", {rows:Array.isArray(allRows)?allRows.length:0});
  }

  async function loadCasesFromSupabase(forceRefresh){
		    const manualForce = !!window.__SONA3_ALLOW_FORCE_CASE_REFRESH__;
      const backgroundLoad = Number(window.__SONA3_BACKGROUND_CASE_LOAD_DEPTH__ || 0) > 0;
      if(!forceRefresh && window.__SONA3_FULL_CASES_PRELOADED__ && allRows && allRows.length > 0){
        refreshCasesUi(false);
        return allRows;
      }
		    if(forceRefresh && allRows && allRows.length > 0 && !manualForce){
		      refreshCasesUi(false);
		      return allRows;
	    }
	    if(!forceRefresh && allRows && allRows.length > 0 && Date.now() - cacheTime < CACHE_TTL){
	      refreshCasesUi(false);
	      return allRows;
	    }
	    if(loadingPromise){
          debug("load.join-existing", {hasRows:!!(allRows && allRows.length),activeLoadingId:activeLoadingId});
	      if(allRows && allRows.length > 0) return allRows;
	      return loadingPromise;
	    }

        const loadId = ++loadingSequence;
        const scopeEpoch = sessionScopeEpoch;
        activeLoadingId = loadId;
        let loaderToken = null;
        let shouldBlockUi = false;
        let task = null;
        task = (async function(){
	      try{
            debug("load.start", {loadId:loadId,forceRefresh:!!forceRefresh,manualForce:manualForce,scopeEpoch:scopeEpoch});
	        await withTimeout(ensureSupabaseSession(), 5000, "session-present");
	        loadingStartedAt = Date.now();
	        window.__SONA3_CASES_LOADING__ = true;
            const hasLoadedRows = !!(allRows && allRows.length);
            const appInteractive = !!(window.SONA3_LEGACY_UI && typeof window.SONA3_LEGACY_UI.isInteractive === "function" && window.SONA3_LEGACY_UI.isInteractive());
	        shouldBlockUi = !hasLoadedRows && !appInteractive;
	        window.__SONA3_CASES_BLOCKING_LOAD__ = shouldBlockUi;
            // The same tracked token becomes a local soft indicator once the app
            // shell is interactive; the full-screen overlay is never reopened.
                if(!hasLoadedRows && !appInteractive && !backgroundLoad && typeof showLoader === "function"){
                  loaderToken = showLoader("جاري تحميل الحالات المطلوبة...");
                }else if(manualForce && !backgroundLoad && appInteractive && typeof showLoader === "function"){
                  loaderToken = showLoader("جاري تحديث الحالات...");
                }else{
                  updateLoadingBadge(0);
                }
            debug("load.loader-mode", {loadId:loadId,shouldBlockUi:shouldBlockUi,appInteractive:appInteractive,hasLoadedRows:hasLoadedRows,backgroundLoad:backgroundLoad,loaderToken:loaderToken || ""});
		        const firstPage = await withTimeout(
              listCasesPage({page:1, pageSize:Number(CONFIG.caseResultsPageSize) || 50}),
              STARTUP_STAGE_TIMEOUT_MS,
              "first-page"
            );
            if(scopeEpoch !== sessionScopeEpoch){
              const staleError = new Error("تم تحديث جلسة المستخدم أثناء تحميل البيانات");
              staleError.code = "SONA3_STALE_SESSION_LOAD";
              throw staleError;
            }
		        allRows = firstPage.rows.slice();
            window.__SONA3_HOME_RECENT_ROWS__ = allRows.slice(0,3);
            window.__SONA3_HOME_RECENT_CHECKED__ = true;
            window.__SONA3_HOME_RECENT_ERROR__ = "";
            window.__SONA3_CASES_LOAD_ERROR__ = false;
		        window.__SONA3_CASES_TOTAL__ = Math.max(Number(firstPage.total) || 0, allRows.length);
		        window.__SONA3_ACCESSIBLE_CASES_COUNT__ = Math.max(Number(firstPage.total) || 0, allRows.length);
		        window.__SONA3_CASES_LAST_PAGE__ = firstPage;
		        try{
		          const caseStats = await withTimeout(getCaseCounts(), Math.min(STARTUP_STAGE_TIMEOUT_MS, 20000), "case-stats");
		          window.__SONA3_CASES_STATS__ = caseStats;
		          window.__SONA3_ACCESSIBLE_CASES_COUNT__ = Math.max(Number(caseStats.total) || 0, allRows.length);
		          window.__SONA3_CASES_TOTAL__ = Math.max(Number(caseStats.total) || 0, allRows.length);
		        }catch(statsError){ debug("stats.skipped", {loadId:loadId,message:statsError && statsError.message || String(statsError)}, "warn"); }
		        cacheTime = Date.now();
		        refreshCasesUi(false);
	        document.dispatchEvent(new CustomEvent("sona3:data-refresh-success",{detail:{count:window.__SONA3_ACCESSIBLE_CASES_COUNT__||allRows.length}}));
	        if(manualForce && !backgroundLoad && Date.now() - loadingStartedAt > 900) toast("تم تحديث الحالات بنجاح", "success", 1600);
            debug("load.success", {loadId:loadId,rows:allRows.length,total:window.__SONA3_CASES_TOTAL__,durationMs:Date.now()-loadingStartedAt});
		        return allRows;
	      }catch(e){
            if(!Array.isArray(allRows) || !allRows.length){
              window.__SONA3_HOME_RECENT_ERROR__ = e && e.message || "تعذر تحميل أحدث الحالات حاليًا";
              window.__SONA3_HOME_RECENT_CHECKED__ = true;
            }
            window.__SONA3_CASES_LOAD_ERROR__ = true;
            safe(function(){ if(typeof updateTotalCasesBadge === "function") updateTotalCasesBadge(); });
            debug("load.failure", {loadId:loadId,code:e && e.code || "",message:e && e.message || String(e)}, "error");
	        console.error("v067 Supabase load failed", e);
	        if(!backgroundLoad) toast(e.message || "تعذر تحميل الحالات", "error", 5000);
	        throw e;
	      }finally{
            try{
              if(loaderToken && typeof hideLoader === "function") hideLoader(loaderToken, "cases.load.finally");
              else if(shouldBlockUi && typeof hideLoader === "function") hideLoader();
            }catch(loaderError){ debug("loader.finally-error", loaderError, "error"); }
            if(activeLoadingId === loadId) activeLoadingId = 0;
	        window.__SONA3_CASES_BLOCKING_LOAD__ = false;
	        window.__SONA3_CASES_LOADING__ = false;
	        window.__SONA3_ALLOW_FORCE_CASE_REFRESH__ = false;
            if(loadingPromise === task) loadingPromise = null;
            debug("load.finally", {loadId:loadId,loaderToken:loaderToken || "",activeLoadingId:activeLoadingId});
	      }
	    })();

        loadingPromise = task;
	    return task;
	  }

  window.SONA3_V067_SUPABASE_READ_BRIDGE = {
	    version: VERSION,
	    loadCasesFromSupabase,
	    searchCasesFromSupabase,
	    listCasesPage,
	    exportCases,
	    listRegions,
	    listDistributionRegionNames,
	    getCaseCounts,
	    getAccessibleRegionCount,
	    getCaseById,
    acceptPrefetchedCases:function(rows,total){
      rows = Array.isArray(rows) ? rows.slice() : [];
      allRows = rows;
      cacheTime = Date.now();
      window.__SONA3_FULL_CASES_PRELOADED__ = rows.length > 0;
      window.__SONA3_CASES_TOTAL__ = Math.max(Number(total) || 0, rows.length);
      window.__SONA3_ACCESSIBLE_CASES_COUNT__ = window.__SONA3_CASES_TOTAL__;
      refreshCasesUi(false);
      document.dispatchEvent(new CustomEvent("sona3:data-refresh-success",{detail:{count:window.__SONA3_CASES_TOTAL__,prefetched:true}}));
      return allRows;
    },
    refreshCaseFieldMetadata:function(){ return loadCaseFieldsById(true); },
    forceReloadCases:function(){
      window.__SONA3_ALLOW_FORCE_CASE_REFRESH__ = true;
      return loadCasesFromSupabase(true);
    },
    clearSession
  };

  var lastSessionScopeSignature = "";
  document.addEventListener("sona3:session-ready", function(event){
    var user = event && event.detail && event.detail.user || {};
    var signature = [user.id || user.userId || "",user.contextVersion || "",user.contextStamp || "",user.allowedRegions || (Array.isArray(user.allowedRegionsList) ? user.allowedRegionsList.join("|") : "")].join("::");
    if(signature && signature === lastSessionScopeSignature && !(event && event.detail && event.detail.scopeChanged)) return;
    lastSessionScopeSignature = signature;
    sessionScopeEpoch += 1;
    cacheTime = 0;
    if(loadingPromise) debug("session-scope.changed-during-load", {activeLoadingId:activeLoadingId,scopeEpoch:sessionScopeEpoch}, "warn");
    caseFieldsById = null;
    caseFieldsByKey = null;
    caseSectionsById = null;
    caseCountsPromise = null;
    caseCountsCache = null;
    caseCountsCacheAt = 0;
    regionsMapPromise = null;
    regionsMapLoadedAt = 0;
    regionsById = {};
    try{ allRows = []; }catch(_){}
    window.__SONA3_CASES_TOTAL__ = 0;
    window.__SONA3_ACCESSIBLE_CASES_COUNT__ = 0;
    window.__SONA3_CASES_STATS__ = {};
    window.__SONA3_CASES_LAST_PAGE__ = {};
    window.__SONA3_FULL_CASES_PRELOADED__ = false;
    window.__SONA3_HOME_RECENT_CHECKED__ = false;
    window.__SONA3_HOME_RECENT_ROWS__ = [];
  });
  document.addEventListener("DOMContentLoaded", setVersionLabels, {once:true});
})();

/* Sona3 V6.1.8: canonical fixed/dynamic/computed schema for Add/Edit/View with safe legacy fallback. */
(function(){
  "use strict";
  if(window.__SONA3_DYNAMIC_CASE_FIELDS_V535_PLUS__) return;
  window.__SONA3_DYNAMIC_CASE_FIELDS_V535_PLUS__ = true;

  const CONFIG = window.SONA3_CONFIG || {};
  const SESSION_KEY = "sona3_v067_supabase_session";
  const NO_DYNAMIC_ATTACHMENT_TYPES = new Set(["image", "file", "attachment", "attachments"]);
  const SYSTEM_VALUE_IDS = {
    add: {
      case_id:"caseAutoId", name:"name", national_id:"nationalId", age:"caseAge", phone:"phone",
      region:"region", social_status:"status", family_count:"family", income_source:"job",
      volunteer:"volunteer", notes:"notes"
    },
    edit: {
      case_id:"editCaseAutoId", name:"editName", national_id:"editNationalId", age:"editCaseAge", phone:"editPhone",
      region:"editRegion", social_status:"editStatus", family_count:"editFamily", income_source:"editJob",
      volunteer:"editVolunteer", notes:"editNotes"
    }
  };
  const LEGACY_DATA_KEYS = {
    name:"name",
    national_id:"nationalId",
    phone:"phone",
    income_source:"job",
    social_status:"status",
    family_count:"familyCount",
    region:"region",
    volunteer:"volunteer",
    notes:"notes"
  };
  const FALLBACK_SECTIONS = [
    {id:"fallback-identification", key:"identification", name:"بيانات التعريف", active:true, sortOrder:10, system:true},
    {id:"fallback-personal", key:"personal_data", name:"البيانات الشخصية", active:true, sortOrder:20, system:true},
    {id:"fallback-contact-address", key:"contact_address", name:"التواصل والعنوان", active:true, sortOrder:30, system:true},
    {id:"fallback-social", key:"social", name:"الجانب الاجتماعي", active:true, sortOrder:40, system:true},
    {id:"fallback-housing", key:"housing", name:"الجانب السكني", active:true, sortOrder:50, system:true},
    {id:"fallback-economic", key:"economic", name:"الجانب الاقتصادي", active:true, sortOrder:60, system:true},
    {id:"fallback-health", key:"health", name:"الحالة الصحية", active:true, sortOrder:70, system:true}
  ];
  const FALLBACK_FIELDS = [
    {id:"fallback-case-id", key:"case_id", canonicalKey:"case_id", label:"رقم الحالة", type:"computed", sectionKey:"identification", required:false, active:true, protected:true, sortOrder:10, storageMode:"computed", storageColumn:"legacy_case_id", options:{computed:true, locked:true, readonly:true, showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-name", key:"name", canonicalKey:"name", label:"الاسم", type:"text", sectionKey:"personal_data", required:true, active:true, protected:true, sortOrder:20, storageMode:"fixed", storageColumn:"name", options:{locked:true, showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-national", key:"national_id", canonicalKey:"national_id", label:"الرقم القومي", type:"nationalId", sectionKey:"personal_data", required:false, active:true, protected:true, sortOrder:30, storageMode:"fixed", storageColumn:"national_id", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-age", key:"age", canonicalKey:"age", label:"السن", type:"computed", sectionKey:"personal_data", required:false, active:true, protected:true, sortOrder:40, storageMode:"computed", storageColumn:"", options:{computed:true, compute:"age_from_national_id", readonly:true, showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-phone", key:"phone", canonicalKey:"phone", label:"رقم الهاتف", type:"phone", sectionKey:"contact_address", required:false, active:true, protected:true, sortOrder:50, storageMode:"fixed", storageColumn:"phone", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-region", key:"region", canonicalKey:"region", label:"المنطقة", type:"region", sectionKey:"contact_address", required:false, active:true, protected:true, sortOrder:60, storageMode:"fixed", storageColumn:"region_id", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-address", key:"address", canonicalKey:"address", label:"العنوان التفصيلي", type:"textarea", sectionKey:"contact_address", required:false, active:true, protected:true, sortOrder:70, storageMode:"fixed", storageColumn:"address", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-status", key:"social_status", canonicalKey:"social_status", label:"الحالة الاجتماعية", type:"select", sectionKey:"social", required:false, active:true, protected:true, sortOrder:80, storageMode:"fixed", storageColumn:"social_status", lookupListKey:"social_status", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-spouse", key:"spouse_name", canonicalKey:"spouse_name", label:"اسم الزوج أو الزوجة", type:"text", sectionKey:"social", required:false, active:true, protected:false, sortOrder:90, storageMode:"dynamic", storageColumn:"", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true, conditional:{fieldKey:"social_status", value:"married", match:"semantic"}}},
    {id:"fallback-family", key:"family_count", canonicalKey:"family_count", label:"عدد أفراد الأسرة", type:"number", sectionKey:"social", required:false, active:true, protected:true, sortOrder:100, storageMode:"fixed", storageColumn:"family_count", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-house-type", key:"house_type", canonicalKey:"house_type", label:"نوع المنزل", type:"select", sectionKey:"housing", required:false, active:true, protected:false, sortOrder:110, storageMode:"dynamic", storageColumn:"", lookupListKey:"house_type", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-roof-type", key:"roof_type", canonicalKey:"roof_type", label:"نوع السقف", type:"select", sectionKey:"housing", required:false, active:true, protected:false, sortOrder:120, storageMode:"dynamic", storageColumn:"", lookupListKey:"roof_type", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-income-source", key:"income_source", canonicalKey:"income_source", label:"مصدر الدخل", type:"text", sectionKey:"economic", required:false, active:true, protected:true, sortOrder:130, storageMode:"fixed", storageColumn:"income_source", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-income-value", key:"income_value", canonicalKey:"income_value", label:"قيمة الدخل", type:"number", sectionKey:"economic", required:false, active:true, protected:false, sortOrder:140, storageMode:"dynamic", storageColumn:"", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-assets", key:"assets", canonicalKey:"assets", label:"أملاك", type:"text", sectionKey:"economic", required:false, active:true, protected:false, sortOrder:150, storageMode:"dynamic", storageColumn:"", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-has-debt", key:"has_debt", canonicalKey:"has_debt", label:"هل توجد ديون؟", type:"yes_no", sectionKey:"economic", required:false, active:true, protected:false, sortOrder:160, storageMode:"dynamic", storageColumn:"", lookupListKey:"yes_no", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-debt-value", key:"debt_value", canonicalKey:"debt_value", label:"قيمة الديون", type:"number", sectionKey:"economic", required:false, active:true, protected:false, sortOrder:170, storageMode:"dynamic", storageColumn:"", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true, conditional:{fieldKey:"has_debt", value:"yes"}}},
    {id:"fallback-has-sick", key:"has_sick_member", canonicalKey:"has_sick_member", label:"هل يوجد فرد مريض؟", type:"yes_no", sectionKey:"health", required:false, active:true, protected:false, sortOrder:180, storageMode:"dynamic", storageColumn:"", lookupListKey:"yes_no", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}},
    {id:"fallback-disease", key:"disease_details", canonicalKey:"disease_details", label:"تفاصيل المرض", type:"textarea", sectionKey:"health", required:false, active:true, protected:false, sortOrder:190, storageMode:"dynamic", storageColumn:"", options:{showInAdd:true, showInEdit:true, showInView:true, showInPrint:true, conditional:{fieldKey:"has_sick_member", value:"yes"}}}
  ];
  const FALLBACK_LOOKUPS = {
    social_status:[
      {value:"أرمل/ـة وتعول", label:"أرمل/ـة وتعول"},
      {value:"متزوج/ـة وتعول", label:"متزوج/ـة وتعول"},
      {value:"منفصل/ـة", label:"منفصل/ـة"},
      {value:"أعزب/عزباء", label:"أعزب/عزباء"}
    ],
    house_type:[
      {value:"ملك", label:"ملك"},
      {value:"إيجار", label:"إيجار"}
    ],
    roof_type:[
      {value:"خرسانة", label:"خرسانة"},
      {value:"لوح ومسمار", label:"لوح ومسمار"},
      {value:"بوص", label:"بوص"}
    ],
    yes_no:[
      {value:"yes", label:"نعم"},
      {value:"no", label:"لا"}
    ]
  };

  let schemaCache = null;
  let lookupCache = null;
  let currentEditCaseId = "";
  let currentEditLegacyCaseId = "";
  let currentEditCompatibilityValues = {};
  let fieldIdByKeyCache = null;

  function session(){ try{ return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null"); }catch(_){ return null; } }
  function token(){ const s = session(); return s && s.access_token || ""; }
  function headers(extra){
    return Object.assign({
      apikey: CONFIG.supabaseAnonKey || "",
      Authorization: "Bearer " + (token() || CONFIG.supabaseAnonKey || ""),
      "Content-Type": "application/json"
    }, extra || {});
  }
  async function request(path, options){
    if(!CONFIG.supabaseUrl) throw new Error("Supabase URL غير مضبوط");
    const res = await fetch(CONFIG.supabaseUrl + path, options || {headers:headers()});
    const text = await res.text();
    let data = null;
    if(text){ try{ data = JSON.parse(text); }catch(_){ data = text; } }
    if(!res.ok) throw new Error(data && (data.message || data.error || data.error_description) || "تعذر تحميل الاستمارة الديناميكية");
    return data;
  }
  function esc(value){
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function bool(value){ return value === true || String(value).toUpperCase() === "TRUE"; }
  function isVisibleMode(field, mode){
    const options = field.options || {};
    if(field.active === false || field.storageMode === "legacy" || options.legacyField === true) return false;
    if(options.compatibilityField === true || options.hiddenFromForms === true) return false;
    if(mode === "edit") return options.showInEdit !== false;
    if(mode === "view") return options.showInView !== false;
    if(mode === "print") return options.showInPrint !== false;
    return options.showInAdd !== false;
  }
  function isSystemMapped(field){ return !!(SYSTEM_VALUE_IDS.add[field.key] || SYSTEM_VALUE_IDS.edit[field.key]); }
  function el(id){ return document.getElementById(id); }
  function valueOf(id){ const node = el(id); return node ? String(node.value || "") : ""; }
  function setValue(id, value){ const node = el(id); if(node) node.value = value == null ? "" : String(value); }
  function normalizeArabicText(value){
    return String(value || "").trim().toLowerCase()
      .replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي")
      .replace(/[\u064B-\u065F\u0670]/g,"")
      .replace(/[\s\-/]+/g,"_").replace(/^_+|_+$/g,"");
  }
  function normalizeFieldKey(value, label, sectionKey, sectionTitle){
    const raw = normalizeArabicText(value);
    const labelText = normalizeArabicText(label);
    const sectionText = normalizeArabicText(String(sectionKey || "") + " " + String(sectionTitle || ""));
    const aliases = {
      caseid:"case_id", case_number:"case_id", case_no:"case_id", legacy_case_id:"case_id", case_code:"case_id",
      full_name:"name", beneficiary_name:"name", person_name:"name",
      nationalid:"national_id", national_number:"national_id", national_no:"national_id", nid:"national_id",
      birth_date:"birth_date", date_of_birth:"birth_date", date_birth:"birth_date", dob:"birth_date", birthday:"birth_date",
      mobile:"phone", mobile_number:"phone", phone_number:"phone", telephone:"phone",
      area:"region", region_name:"region", area_name:"region",
      marital_status:"social_status", social_state:"social_status", social_case:"social_status",
      spouse:"spouse_name", spouse_full_name:"spouse_name", husband_name:"spouse_name", wife_name:"spouse_name",
      family_members:"family_count", family_size:"family_count", household_size:"family_count", family_number:"family_count",
      job:"income_source", work:"income_source", employment:"income_source", source_of_income:"income_source", work_source:"income_source",
      income:"income_value", monthly_income:"income_value", income_amount:"income_value",
      has_sick_member:"has_sick_member", sick_family_member:"has_sick_member", family_sick:"has_sick_member",
      disease_details:"disease_details", illness_details:"disease_details",
      detailed_address:"address", full_address:"address", remarks:"notes", volunteer_name:"volunteer", responsible_volunteer:"volunteer"
    };
    if(aliases[raw]) return aliases[raw];

    // Resolve old developer-created aliases by meaning, not only by technical key.
    if(/^(case_?id|رقم_?الحاله|كود_?الحاله)$/.test(raw) || /^(رقم_?الحاله|كود_?الحاله|case_?id)$/.test(labelText)) return "case_id";
    if(/^(الاسم|اسم_?الحاله|اسم_?المستفيد)$/.test(labelText)) return "name";
    if(/رقم_?قومي|الرقم_?القومي/.test(labelText)) return "national_id";
    if(/تاريخ_?(الميلاد|ميلاد)|يوم_?الميلاد/.test(labelText)) return "birth_date";
    if(/(موبايل|هاتف|تليفون)/.test(labelText)) return "phone";
    if(/(^|_)السن($|_)|العمر/.test(labelText)) return "age";
    if(/المنطقه/.test(labelText) && !/عنوان/.test(labelText)) return "region";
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
    if((raw === "status" || raw === "case") && /اجتماع/.test(sectionText)) return "social_status";
    return raw;
  }
  function isUuid(value){ return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "")); }
  function normalizeConditionalValue(value){
    const raw = String(value == null ? "" : value).trim();
    const low = raw.toLowerCase();
    if(["نعم","yes","true","1"].includes(low)) return "yes";
    if(["لا","no","false","0"].includes(low)) return "no";
    return raw;
  }
  function normalizeSection(row){
    return {
      id:String(row.id || row.section_id || row.section_key || ""),
      key:String(row.section_key || row.key || row.id || ""),
      name:String(row.title_ar || row.name_ar || row.name || row.section_key || "قسم"),
      active:row.is_active !== false,
      system:!!row.is_system,
      sortOrder:Number(row.sort_order) || 0
    };
  }
  function normalizeField(row){
    const options = row.options || row.config || {};
    const label = String(row.label_ar || row.label || row.field_key || "حقل");
    const sectionKey = String(row.section_key || options.sectionKey || "");
    const canonical = String(row.canonical_key || options.canonicalKey || row.field_key || "");
    const storageMode = String(row.storage_mode || options.storageMode || (options.computed ? "computed" : "dynamic")).toLowerCase();
    const storageColumn = String(row.storage_column || options.storageColumn || "");
    const key = normalizeFieldKey(canonical || row.field_key || row.source_field || row.sheet_column || row.id, label, sectionKey, options.sectionTitle || "");
    return {
      id:String(row.id || row.field_id || row.field_key || ""),
      sectionId:String(row.section_id || ""),
      sectionKey:sectionKey,
      key:key,
      canonicalKey:key,
      label:label,
      type:normalizeFieldKey(row.field_type || options.type || "text"),
      lookupListKey:String(row.lookup_list_key || options.lookupListKey || ""),
      required:!!row.required,
      active:row.is_active !== false,
      protected:!!row.is_system || storageMode === "fixed" || storageMode === "computed" || storageMode === "computed_fixed" || !!options.locked,
      sortOrder:Number(row.sort_order) || 0,
      storageMode:storageMode,
      storageColumn:storageColumn,
      options:options
    };
  }
  function ensureHealthSchema(sections, fields){
    sections = Array.isArray(sections) ? sections : [];
    fields = Array.isArray(fields) ? fields : [];
    let health = sections.find(function(section){
      const key = normalizeArabicText(section && section.key);
      const name = normalizeArabicText(section && section.name);
      return key === "health" || /الحاله_?الصحيه|الصحه/.test(name);
    });
    if(!health){
      health = Object.assign({}, FALLBACK_SECTIONS.find(function(s){return s.key === "health";}));
      sections.push(health);
    }
    health.key = "health";
    health.name = health.name || "الحالة الصحية";
    health.active = true;

    const required = ["has_sick_member","disease_details"];
    required.forEach(function(key){
      let field = fields.find(function(item){
        return normalizeFieldKey(item && item.key,item && item.label,item && item.sectionKey,health.name) === key;
      });
      const fallback = FALLBACK_FIELDS.find(function(item){return item.key === key;});
      if(!field && fallback){
        field = Object.assign({}, fallback, {
          sectionId:String(health.id || ""),
          sectionKey:"health",
          options:Object.assign({}, fallback.options || {}, {
            showInAdd:true,showInEdit:true,showInView:true,showInPrint:true
          })
        });
        fields.push(field);
      }else if(field){
        field.key = key;
        field.sectionId = String(health.id || field.sectionId || "");
        field.sectionKey = "health";
        field.active = true;
        field.options = Object.assign({}, field.options || {}, {
          compatibilityField:false,
          hiddenFromForms:false,
          showInAdd:true,
          showInEdit:true,
          showInView:true,
          showInPrint:true
        });
        delete field.options.mergedIntoFieldId;
        delete field.options.mergedBy;
      }
    });
    return {sections:sections,fields:fields};
  }
  async function loadSchema(){
    if(schemaCache) return schemaCache;
    try{
      const [sectionsRows, fieldsRows] = await Promise.all([
        request("/rest/v1/case_form_sections?select=*&is_active=eq.true&order=sort_order.asc", {headers:headers()}),
        request("/rest/v1/case_fields?select=*&is_active=eq.true&order=sort_order.asc", {headers:headers()})
      ]);
      let sections = (sectionsRows || []).map(normalizeSection).filter(s => s.id && s.active);
      let fields = (fieldsRows || []).map(normalizeField).filter(f => f.id && f.active && !NO_DYNAMIC_ATTACHMENT_TYPES.has(f.type));
      if(sections.length){
        fields = fields.map(field => {
          const section = field.sectionId ? sections.find(s => s.id === field.sectionId) : sections.find(s => s.key === field.sectionKey);
          if(!field.sectionKey && section) field.sectionKey = section.key;
          field.key = normalizeFieldKey(field.key, field.label, field.sectionKey, section && section.name || "");
          return field;
        });
        schemaCache = {sections:sections, fields:fields, fallback:false};
        fieldIdByKeyCache = Object.fromEntries(fields.filter(f => isUuid(f.id)).map(f => [f.key, f.id]));
        return schemaCache;
      }
    }catch(error){
      console.warn("تعذر تحميل مخطط الاستمارة؛ سيتم استخدام واجهة احتياطية مؤقتة دون تثبيتها في الذاكرة", error && error.message || error);
    }
    return {sections:FALLBACK_SECTIONS.slice(), fields:FALLBACK_FIELDS.slice(), fallback:true};
  }
  async function loadLookupOptions(){
    if(lookupCache) return lookupCache;
    const rows = await request("/rest/v1/lookup_options?select=*&is_active=eq.true&order=sort_order.asc", {headers:headers()}).catch(() => []);
    const fromDb = {};
    (rows || []).forEach(row => {
      const key = row.list_key || row.lookup_list_key || "";
      if(!key) return;
      (fromDb[key] = fromDb[key] || []).push({
        value:row.value || row.label_ar || row.option_key || "",
        label:row.label_ar || row.label || row.option_key || ""
      });
    });
    lookupCache = Object.assign({}, FALLBACK_LOOKUPS, fromDb);
    return lookupCache;
  }
  async function loadFieldIdsByKey(force){
    if(fieldIdByKeyCache && !force) return fieldIdByKeyCache;
    const rows = await request("/rest/v1/case_fields?select=id,field_key,canonical_key,storage_mode&is_active=eq.true", {headers:headers()});
    fieldIdByKeyCache = {};
    (rows || []).forEach(row => {
      const key = normalizeFieldKey(row && (row.canonical_key || row.field_key));
      if(key && String(row && row.storage_mode || "dynamic") === "dynamic" && isUuid(row && row.id)) fieldIdByKeyCache[key] = String(row.id);
    });
    return fieldIdByKeyCache;
  }
  function dynamicDisplayValue(row){
    if(!row) return "";
    if(row.value_text !== null && row.value_text !== undefined) return String(row.value_text);
    if(row.value_json === null || row.value_json === undefined) return "";
    return typeof row.value_json === "string" ? row.value_json : JSON.stringify(row.value_json);
  }
  async function loadCaseDynamicValues(caseId){
    if(!caseId) return {};
    const map = {};
    const schema = await loadSchema();
    const fieldById = Object.fromEntries((schema.fields || []).map(field => [String(field.id), field]));
    function store(row){
      const value = dynamicDisplayValue(row);
      const meta = fieldById[String(row && row.field_id || "")];
      const key = normalizeFieldKey(
        row && row.field_key || meta && meta.key || "",
        row && (row.label_ar || row.label) || meta && meta.label || "",
        meta && meta.sectionKey || "",
        ""
      );
      if(row && row.field_id) map[String(row.field_id)] = value;
      if(key && (!Object.prototype.hasOwnProperty.call(map,"key:" + key) || String(map["key:" + key] || "").trim() === "")){
        map["key:" + key] = value;
      }
    }
    try{
      const rows = await request("/rest/v1/rpc/get_case_dynamic_values_v603", {
        method:"POST", headers:headers(), body:JSON.stringify({target_case_id:caseId})
      });
      (rows || []).forEach(store);
      return map;
    }catch(error){
      console.warn("تعذر RPC تحميل الحقول الإضافية، سيتم استخدام القراءة المباشرة", error && error.message || error);
    }
    const [rows, idMap] = await Promise.all([
      request("/rest/v1/case_dynamic_values?select=field_id,value_text,value_json&case_id=eq." + encodeURIComponent(caseId), {headers:headers()}).catch(() => []),
      loadFieldIdsByKey().catch(() => ({}))
    ]);
    const keyById = Object.fromEntries(Object.entries(idMap || {}).map(([key,id]) => [id,key]));
    (rows || []).forEach(row => {
      const key = keyById[String(row.field_id || "")];
      store(Object.assign({}, row, {field_key:key || ""}));
    });
    return map;
  }
  function calculateAgeFromNationalId(value){
    const n = String(value || "").replace(/\D+/g, "");
    if(n.length !== 14) return "";
    const century = n.charAt(0) === "2" ? 1900 : n.charAt(0) === "3" ? 2000 : null;
    if(!century) return "";
    const yy = Number(n.slice(1,3));
    const mm = Number(n.slice(3,5));
    const dd = Number(n.slice(5,7));
    if(!Number.isInteger(yy) || mm < 1 || mm > 12 || dd < 1 || dd > 31) return "";
    const fullYear = century + yy;
    const birth = new Date(fullYear, mm - 1, dd);
    if(Number.isNaN(birth.getTime()) || birth.getFullYear() !== fullYear || birth.getMonth() !== mm - 1 || birth.getDate() !== dd) return "";
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const beforeBirthday = now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
    if(beforeBirthday) age -= 1;
    return age >= 0 && age < 130 ? String(age) : "";
  }
  function calculateAgeFromBirthDate(value){
    const text = String(value || "").trim();
    if(!text) return "";
    const match = text.match(/^(\d{4})[-\/]?(\d{1,2})[-\/]?(\d{1,2})$/);
    if(!match) return "";
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const birth = new Date(year, month - 1, day);
    if(!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() || Number.isNaN(birth.getTime()) || birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return "";
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    if(now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1;
    return age >= 0 && age < 130 ? String(age) : "";
  }
  function fieldId(field, mode){
    const mapped = SYSTEM_VALUE_IDS[mode][field.key];
    return mapped || "dyn_" + field.id + "_" + mode;
  }
  function currentFieldValue(field, mode, dynamicValues){
    const id = fieldId(field, mode);
    if(field.key === "case_id") return mode === "edit" ? currentEditLegacyCaseId : "يتم توليده تلقائيًا";
    if(field.key === "age"){
      const birthDate = dynamicValues && (dynamicValues["key:birth_date"] ?? dynamicValues[fieldIdByKeyCache && fieldIdByKeyCache.birth_date]) || currentEditCompatibilityValues.birth_date || "";
      const national = currentEditCompatibilityValues.national_id || valueOf(SYSTEM_VALUE_IDS[mode].national_id) || dynamicValues && (dynamicValues["key:national_id"] ?? dynamicValues[fieldIdByKeyCache && fieldIdByKeyCache.national_id]) || "";
      return calculateAgeFromBirthDate(birthDate) || calculateAgeFromNationalId(national);
    }
    if(mode === "edit" && (["fixed","computed","computed_fixed"].includes(field.storageMode)) && Object.prototype.hasOwnProperty.call(currentEditCompatibilityValues, field.key)){
      return String(currentEditCompatibilityValues[field.key] == null ? "" : currentEditCompatibilityValues[field.key]);
    }
    const hasById = Object.prototype.hasOwnProperty.call(dynamicValues || {}, field.id);
    const keyName = "key:" + field.key;
    const hasByKey = Object.prototype.hasOwnProperty.call(dynamicValues || {}, keyName);
    const dynamicValue = hasById ? dynamicValues[field.id] : (hasByKey ? dynamicValues[keyName] : undefined);
    if(field.key === "region"){
      const candidate = dynamicValue !== undefined && dynamicValue !== null ? String(dynamicValue).trim() : "";
      const compatibleName = String(currentEditCompatibilityValues.region || "").trim();
      if((!candidate || isUuid(candidate)) && compatibleName) return compatibleName;
    }
    if(field.storageMode === "dynamic" && dynamicValue !== undefined && dynamicValue !== null) return String(dynamicValue);
    if(mode === "edit" && Object.prototype.hasOwnProperty.call(currentEditCompatibilityValues, field.key)){
      return String(currentEditCompatibilityValues[field.key] == null ? "" : currentEditCompatibilityValues[field.key]);
    }
    if(isSystemMapped(field)) return valueOf(id);
    return dynamicValue == null ? "" : String(dynamicValue);
  }
  function inputHtml(field, mode, value, lookups){
    const id = fieldId(field, mode);
    const req = field.required || field.key === "name" ? " required" : "";
    const data = ' data-case-field-id="' + esc(field.id) + '" data-case-field-key="' + esc(field.key) + '" data-storage-mode="' + esc(field.storageMode || "dynamic") + '" data-storage-column="' + esc(field.storageColumn || "") + '"';
    const readonly = field.type === "computed" || field.options.readonly || field.key === "case_id" || field.key === "age" ? " readonly" : "";
    const common = data + req + readonly;
    if(field.key === "name"){
      return '<input type="text" id="' + esc(id) + '" value="' + esc(value) + '" autocomplete="off" placeholder="اكتب اسم الحالة"' + common + '>';
    }
    if(field.type === "computed"){
      return '<input type="text" id="' + esc(id) + '" value="' + esc(value) + '" class="computed-field" tabindex="-1"' + common + '>';
    }
    if(field.type === "region" || field.key === "region"){
      return '<select id="' + esc(id) + '" data-pending-region-value="' + esc(value) + '"' + common + '></select>';
    }
    if(field.type === "textarea"){
      return '<textarea id="' + esc(id) + '"' + common + '>' + esc(value) + '</textarea>';
    }
    if(field.type === "select" || field.type === "yes_no"){
      const lookupKey = field.lookupListKey || (field.type === "yes_no" ? "yes_no" : "");
      const options = (lookups[lookupKey] || []).map(o => '<option value="' + esc(o.value) + '" ' + (String(value) === String(o.value) ? "selected" : "") + '>' + esc(o.label) + '</option>').join("");
      return '<select id="' + esc(id) + '"' + common + '><option value="">اختر</option>' + options + '</select>';
    }
    const type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
    const extra = field.type === "nationalid" || field.type === "national_id" || field.type === "nationalId" || field.key === "national_id"
      ? ' class="number-validity-field" data-valid-length="14" maxlength="14" autocomplete="off" inputmode="numeric" pattern="[0-9]{14}" placeholder="الرقم القومي — 14 رقمًا"'
      : field.key === "phone" ? ' class="number-validity-field" data-valid-length="11" maxlength="11" autocomplete="off" inputmode="numeric" pattern="[0-9]{11}" placeholder="رقم الهاتف — 11 رقمًا"' : "";
    return '<input type="' + type + '" id="' + esc(id) + '" value="' + esc(value) + '"' + extra + common + '>';
  }
  function fieldHtml(field, mode, dynamicValues, lookups){
    const conditional = field.options && field.options.conditional || null;
    const conditionAttrs = conditional && conditional.fieldKey
      ? ' data-condition-field="' + esc(normalizeFieldKey(conditional.fieldKey)) + '" data-condition-value="' + esc(normalizeConditionalValue(conditional.value)) + '" data-condition-match="' + esc(conditional.match || "exact") + '"'
      : "";
    const requiredMark = field.required || field.key === "name" ? ' <span class="required-mark">*</span>' : "";
    const value = currentFieldValue(field, mode, dynamicValues);
    return '<div class="field case-engine-field" data-case-field-wrap="' + esc(field.key) + '"' + conditionAttrs + '><label>' + esc(field.label) + requiredMark + '</label>' + inputHtml(field, mode, value, lookups) + '</div>';
  }
  function sectionHtml(section, fields, mode, dynamicValues, lookups){
    return '<section class="add-section-card case-engine-section" data-case-section="' + esc(section.key) + '">'+
      '<div class="add-section-head"><h3>' + esc(section.name) + '</h3><div class="add-section-icon">▦</div></div>'+
      '<div class="polish-grid">' + fields.map(field => fieldHtml(field, mode, dynamicValues, lookups)).join("") + '</div>'+
    '</section>';
  }
  function bindFormEvents(root, mode){
    if(!root) return;
    const national = root.querySelector('[data-case-field-key="national_id"]') || el(SYSTEM_VALUE_IDS[mode].national_id);
    const birthDate = root.querySelector('[data-case-field-key="birth_date"]');
    const age = root.querySelector('[data-case-field-key="age"]') || el(SYSTEM_VALUE_IDS[mode].age);
    function refreshAge(){
      if(!age) return;
      const byBirthDate = birthDate ? calculateAgeFromBirthDate(birthDate.value) : "";
      age.value = byBirthDate || (national ? calculateAgeFromNationalId(national.value) : "");
    }
    if(national){
      ["input","change","blur"].forEach(eventName => national.addEventListener(eventName, refreshAge));
    }
    if(birthDate) ["input","change","blur"].forEach(eventName => birthDate.addEventListener(eventName, refreshAge));
    refreshAge();
    root.querySelectorAll("[data-case-field-id], [data-case-field-key]").forEach(input => {
      input.addEventListener("change", () => refreshConditionalFields(root));
      input.addEventListener("input", () => refreshConditionalFields(root));
    });
    refreshConditionalFields(root);
  }
  function valueByKey(root, key){
    const input = root && root.querySelector('[data-case-field-key="' + CSS.escape(key) + '"]');
    if(input) return normalizeConditionalValue(input.value);
    if(root && root.id === "dynamicEditCaseFormRoot" && Object.prototype.hasOwnProperty.call(currentEditCompatibilityValues,key)){
      return normalizeConditionalValue(currentEditCompatibilityValues[key]);
    }
    return "";
  }
  function isMarriedValue(value){
    const normalized = normalizeArabicText(value).replace(/_/g,"");
    return normalized === "married" || (normalized.includes("متزوج") && !normalized.includes("غيرمتزوج"));
  }
  function conditionMatches(current, expected, matchMode){
    if(matchMode === "semantic" && expected === "married") return isMarriedValue(current);
    return normalizeConditionalValue(current) === normalizeConditionalValue(expected);
  }
  function refreshConditionalFields(root){
    if(!root) return;
    root.querySelectorAll("[data-condition-field]").forEach(box => {
      const key = normalizeFieldKey(box.getAttribute("data-condition-field"));
      const expected = box.getAttribute("data-condition-value") || "";
      const matchMode = box.getAttribute("data-condition-match") || "exact";
      const current = valueByKey(root, key);
      const visible = conditionMatches(current, expected, matchMode);
      box.style.display = visible ? "" : "none";
      box.querySelectorAll("input,select,textarea").forEach(input => {
        input.disabled = !visible;
        if(!visible) input.value = "";
      });
    });
  }
  function setRegionSelectValue(id, wantedValue){
    const select = el(id);
    if(!select) return;
    const wanted = String(wantedValue == null ? "" : wantedValue).trim();
    if(!wanted){ select.value = ""; return; }
    const options = Array.from(select.options || []);
    const exact = options.find(option => String(option.value || "").trim() === wanted);
    const insensitive = options.find(option => String(option.value || "").trim().toLowerCase() === wanted.toLowerCase());
    const match = exact || insensitive;
    if(match){ select.value = match.value; return; }
    // Keep the stored region visible even when the regions list is temporarily
    // unavailable. RLS remains the final authorization layer.
    const option = document.createElement("option");
    option.value = wanted;
    option.textContent = wanted;
    option.dataset.compatibilityValue = "1";
    select.appendChild(option);
    select.value = wanted;
  }
  function refreshRegionsAndHints(){
    setTimeout(function(){
      const pending = Array.from(document.querySelectorAll("select[data-pending-region-value]"));
      const wanted = new Map(pending.map(node => [node.id, node.getAttribute("data-pending-region-value") || ""]));
      const applyWanted = function(){ wanted.forEach(function(value, id){ setRegionSelectValue(id, value); }); };
      let retries = 0;
      const retry = function(){ applyWanted(); if(++retries < 8) setTimeout(retry, 120); };
      if(typeof window.loadRegions === "function"){
        Promise.resolve(window.loadRegions()).then(retry, retry);
      }else{
        retry();
      }
      pending.forEach(function(select){
        if(select.__sona3RegionObserver) return;
        const observer = new MutationObserver(applyWanted);
        observer.observe(select,{childList:true});
        select.__sona3RegionObserver = observer;
      });
      if(typeof window.setupNumberValidityHints === "function") window.setupNumberValidityHints();
    }, 0);
  }
  async function buildFormHtml(mode, caseId){
    const schema = await loadSchema();
    const lookups = await loadLookupOptions();
    const dynamicValues = mode === "edit" ? await loadCaseDynamicValues(caseId || currentEditCaseId) : {};
    const candidates = schema.fields
      .filter(field => field.active && isVisibleMode(field, mode))
      .sort((a,b) => {
        const score = field => (field.options && field.options.compatibilityField ? 1000 : 0) + (field.options && field.options.hiddenFromForms ? 1000 : 0) + (Number(field.sortOrder) || 0);
        return score(a) - score(b);
      });
    const byCanonicalKey = new Map();
    candidates.forEach(field => {
      const key = normalizeFieldKey(field.key, field.label, field.sectionKey, "");
      field.key = key;
      if(!key || byCanonicalKey.has(key)) return;
      byCanonicalKey.set(key, field);
    });
    let fields = Array.from(byCanonicalKey.values()).sort((a,b) => a.sortOrder - b.sortOrder);
    if((fields.some(field => field.key === "national_id") || fields.some(field => field.key === "birth_date")) && !fields.some(field => field.key === "age")){
      const national = fields.find(field => field.key === "birth_date") || fields.find(field => field.key === "national_id");
      fields.push({
        id:"virtual-age", key:"age", label:"السن", type:"computed",
        sectionId:national.sectionId, sectionKey:national.sectionKey, required:false, active:true,
        protected:true, sortOrder:(Number(national.sortOrder)||0)+0.1, storageMode:"computed", storageColumn:"",
        options:{computed:true, compute:"age_from_birth_date_or_national_id", readonly:true, virtual:true, showInAdd:true, showInEdit:true, showInView:true, showInPrint:true}
      });
      fields.sort((a,b) => a.sortOrder - b.sortOrder);
    }
    const bySection = {};
    fields.forEach(field => {
      const key = field.sectionKey || field.sectionId || "default";
      (bySection[key] = bySection[key] || []).push(field);
    });
    return schema.sections
      .sort((a,b) => a.sortOrder - b.sortOrder)
      .map(section => {
        const sectionFields = bySection[section.key] || bySection[section.id] || [];
        return sectionFields.length ? sectionHtml(section, sectionFields, mode, dynamicValues, lookups) : "";
      })
      .join("");
  }
  async function renderDynamicCaseFields(mode, caseId){
    const html = await buildFormHtml(mode, caseId);
    if(mode === "edit") renderEditForm(html);
    else renderAddForm(html);
  }
  function renderAddForm(html){
    const card = document.querySelector("#add .add-polish-card");
    if(!card) return;
    const imageCard = card.querySelector(".polish-images-card");
    const saveWrap = card.querySelector(".polish-save-wrap");
    const msg = el("msg");
    const keep = [imageCard, saveWrap, msg].filter(Boolean);
    card.innerHTML = '<div id="caseFormEngineAddRoot" class="case-form-engine-root">' + html + '</div>';
    keep.forEach(node => card.appendChild(node));
    bindFormEvents(el("caseFormEngineAddRoot"), "add");
    refreshRegionsAndHints();
  }
  function renderEditForm(html){
    const box = document.querySelector("#editModal .modal-box");
    const note = document.querySelector("#editModal .modal-note");
    if(!box || !note) return;
    let root = el("dynamicEditCaseFormRoot");
    // Remove every legacy edit control before mounting the one schema-driven
    // form. Images, action buttons and the modal title are deliberately kept.
    Object.values(SYSTEM_VALUE_IDS.edit).forEach(function(id){
      const node = el(id);
      if(!node || (root && root.contains(node))) return;
      const field = node.closest(".field");
      if(field) field.remove(); else node.remove();
    });
    Array.from(box.querySelectorAll(":scope > .grid")).forEach(function(grid){
      if(!grid.querySelector("input[type=file], .upload-zone, [id*=Image], [id*=Preview]")) grid.remove();
    });
    const maybeBreak = note.nextElementSibling;
    if(maybeBreak && maybeBreak.tagName === "BR") maybeBreak.remove();
    Array.from(box.querySelectorAll(":scope > .field")).forEach(function(node){
      if(!node.querySelector("input[type=file], .upload-zone")) node.remove();
    });
    root = el("dynamicEditCaseFormRoot");
    if(!root){
      root = document.createElement("div");
      root.id = "dynamicEditCaseFormRoot";
      root.className = "case-form-engine-root v604-dynamic-only-form";
      note.insertAdjacentElement("afterend", root);
    }
    root.innerHTML = html;
    bindFormEvents(root, "edit");
    refreshRegionsAndHints();
  }
  function readEngineData(mode){
    const root = mode === "edit" ? el("dynamicEditCaseFormRoot") : el("caseFormEngineAddRoot");
    const byKey = {};
    const dynamic = {};
    if(root){
      root.querySelectorAll("[data-case-field-id]").forEach(input => {
        const key = normalizeFieldKey(input.getAttribute("data-case-field-key"));
        const id = String(input.getAttribute("data-case-field-id") || "");
        if(!key || key === "case_id" || key === "age") return;
        const value = input.disabled ? "" : String(input.value || "");
        byKey[key] = value;
        if(String(input.getAttribute("data-storage-mode") || "dynamic") === "dynamic") dynamic[id || key] = value;
      });
    }
    const resolved = function(key){
      if(Object.prototype.hasOwnProperty.call(byKey,key)) return byKey[key];
      if(mode === "edit" && Object.prototype.hasOwnProperty.call(currentEditCompatibilityValues,key)) return currentEditCompatibilityValues[key];
      return "";
    };
    return {
      name:resolved("name"),
      nationalId:resolved("national_id"),
      phone:resolved("phone"),
      address:resolved("address"),
      job:resolved("income_source"),
      status:resolved("social_status"),
      spouseName:resolved("spouse_name"),
      familyCount:resolved("family_count"),
      region:resolved("region"),
      volunteer:resolved("volunteer") || resolved("volunteer_name"),
      notes:resolved("notes"),
      priority:resolved("priority"),
      dynamic:dynamic,
      valuesByKey:Object.assign({},currentEditCompatibilityValues,byKey),
      renderedKeys:Object.keys(byKey)
    };
  }
  function collectDynamicRows(mode){
    const root = mode === "edit" ? el("dynamicEditCaseFormRoot") : el("caseFormEngineAddRoot");
    if(!root) return [];
    const seen = new Set();
    return Array.from(root.querySelectorAll('[data-case-field-id][data-storage-mode="dynamic"]')).map(input => {
      const key = normalizeFieldKey(input.getAttribute("data-case-field-key"));
      if(!key || key === "case_id" || key === "age" || seen.has(key)) return null;
      seen.add(key);
      return {
        field_key:key,
        field_id:String(input.getAttribute("data-case-field-id") || ""),
        value_text:input.disabled ? "" : String(input.value || ""),
        value_json:null
      };
    }).filter(Boolean);
  }
  async function saveDynamicCaseValues(caseId, mode){
    if(!caseId) return {success:false, message:"لا يوجد معرف حالة لحفظ الحقول الديناميكية"};
    const values = collectDynamicRows(mode);
    if(!values.length) return {success:true, saved:0, values:[]};
    try{
      const result = await request("/rest/v1/rpc/save_case_dynamic_values_v603", {
        method:"POST", headers:headers(), body:JSON.stringify({target_case_id:caseId, values:values})
      });
      return {success:true, saved:Number(result && result.saved_count) || values.length, values:values};
    }catch(error){
      console.warn("تعذر RPC حفظ الحقول الإضافية، سيتم استخدام upsert مباشر", error && error.message || error);
    }
    const idMap = await loadFieldIdsByKey(true);
    const now = new Date().toISOString();
    const rows = values.map(item => ({
      case_id:caseId,
      field_id:isUuid(item.field_id) ? item.field_id : idMap[item.field_key],
      value_text:item.value_text,
      value_json:item.value_json,
      updated_at:now
    })).filter(row => isUuid(row.field_id));
    if(!rows.length) throw new Error("تعذر ربط الحقول الإضافية بمخطط الاستمارة. شغّل SQL الخاص بالإصدار V6.0.6 ثم أعد المحاولة.");
    await request("/rest/v1/case_dynamic_values?on_conflict=case_id,field_id", {
      method:"POST",
      headers:headers({Prefer:"resolution=merge-duplicates,return=minimal"}),
      body:JSON.stringify(rows)
    });
    return {success:true, saved:rows.length, values:values};
  }
  function resetAddFormAfterSave(){
    const root = el("caseFormEngineAddRoot");
    if(root){
      root.querySelectorAll("input,textarea,select").forEach(input => {
        if(input.readOnly || input.id === "caseAutoId") return;
        input.value = "";
      });
      refreshConditionalFields(root);
    }
    try{ clearUploadZone({stopPropagation:function(){}}, "image1", "uploadZone1", "preview1", "placeholder1", "previewWrap1"); }catch(_){}
    try{ clearUploadZone({stopPropagation:function(){}}, "image2", "uploadZone2", "preview2", "placeholder2", "previewWrap2"); }catch(_){}
    renderDynamicCaseFields("add");
  }

  window.renderDynamicCaseFields = renderDynamicCaseFields;
  window.saveDynamicCaseValues = saveDynamicCaseValues;
  window.getCurrentCaseDynamicValues = collectDynamicRows;
  window.loadCaseDynamicValuesV604 = loadCaseDynamicValues;
  window.getCaseFormEngineData = readEngineData;
  window.resetAddFormAfterSave = resetAddFormAfterSave;
  window.setCurrentDynamicEditCaseId = function(caseId, legacyCaseId, context){
    currentEditCaseId = caseId || "";
    currentEditLegacyCaseId = legacyCaseId || "";
    currentEditCompatibilityValues = {};
    const source = context && (context.valuesByKey || context.dynamicMap || context) || {};
    Object.keys(source || {}).forEach(function(key){
      const canonical = normalizeFieldKey(key);
      const value = source[key];
      if(canonical && value !== undefined && value !== null && String(value).trim() !== "") currentEditCompatibilityValues[canonical] = String(value);
    });
    if(context && context.region && !currentEditCompatibilityValues.region) currentEditCompatibilityValues.region = String(context.region);
    if(context && context.caseId && !currentEditCompatibilityValues.case_id) currentEditCompatibilityValues.case_id = String(context.caseId);
    return renderDynamicCaseFields("edit", currentEditCaseId);
  };
  window.SONA3_CASE_FIELD_CANONICALIZER = Object.freeze({canonicalKey:normalizeFieldKey, calculateAgeFromNationalId:calculateAgeFromNationalId, calculateAgeFromBirthDate:calculateAgeFromBirthDate});
  window.SONA3_CASE_FORM_DIAGNOSTICS = Object.freeze({
    loadSchema:function(){ return loadSchema().then(function(schema){
      return {
        sections:(schema.sections||[]).map(function(s){return {id:s.id,key:s.key,name:s.name};}),
        fields:(schema.fields||[]).map(function(f){return {id:f.id,key:f.key,label:f.label,sectionKey:f.sectionKey,active:f.active,storageMode:f.storageMode,storageColumn:f.storageColumn,options:f.options};})
      };
    }); },
    buildHtml:function(mode,caseId){return buildFormHtml(mode||"add",caseId||"");},
    refresh:function(){schemaCache=null;lookupCache=null;fieldIdByKeyCache=null;return renderDynamicCaseFields("add");}
  });
  window.refreshCaseFormSchema = function(){
    schemaCache = null;
    lookupCache = null;
    fieldIdByKeyCache = null;
    return renderDynamicCaseFields("add");
  };

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", function(){ renderDynamicCaseFields("add"); }, {once:true});
  }else{
    renderDynamicCaseFields("add");
  }
})();

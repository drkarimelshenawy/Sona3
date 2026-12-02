/* ============================================================
   System Operation Center Rebuild — clean frontend owner
   Frontend only. Apps Script tools archived; Supabase/R2 checks only.
   ============================================================ */
(function systemOperationCenterRebuild(){
  'use strict';
  if(window.__SOC_REBUILD_OWNER__) return;
  window.__SOC_REBUILD_OWNER__ = true;

  var CENTER_ID = 'systemAdminCenter';
  var DEFAULT_SECTION = 'caseForm';
  var CONFIG = window.SONA3_CONFIG || {};
  var CLIENT_VERSION = 'SOC_SUPABASE_ONLY_V535_PLUS';
  var SESSION_KEY = 'sona3_v067_supabase_session';
  var DISABLED_SECTIONS = {};
  var SECTIONS = [
    {key:'caseForm', label:'تهيئة استمارة الحالة', icon:'🧩'},
    {key:'lookups', label:'تهيئة القوائم', icon:'☷'},
    {key:'roles', label:'تهيئة الأدوار والصلاحيات', icon:'🛡️'},
    {key:'identity', label:'الهوية والنسخة والتصميم', icon:'🎛️'},
    {key:'security', label:'حماية وضع المطور', icon:'🔐'},
    {key:'outputs', label:'قوالب التصدير والطباعة', icon:'🖨️'},
    {key:'health', label:'فحص النظام', icon:'🩺'},
    {key:'adminTools', label:'إدارة الفحص والنسخ الاحتياطي', icon:'🧰'}
  ];

  var state = {
    activeSection: DEFAULT_SECTION,
    loaded: {},
    loading: {},
    loadWarnings: {},
    selected: {
      caseSectionId: '',
      caseFieldId: '',
      lookupListId: '',
      roleCode: '',
      settingsGroup: '',
      outputTemplateId: '',
      lookupOptionId: '',
      outputFieldId: ''
    },
    entryUnlocked: false,
    caseFormLegacyView: false,
    data: {
      caseForm: {sections:[], fields:[], lookupLists:[]},
      lookups: {lists:[]},
      roles: {roles:[], permissions:[]},
      identity: {settings:[], groups:[]},
      outputs: {templates:[], fields:[], caseFields:[], lookupLists:[]},
      health: null,
      adminTools: {audit:null, logs:[]}
    }
  };

  function $(sel, root){ return (root || document).querySelector(sel); }
  function $all(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function safe(fn, fallback){ try{ return fn(); }catch(_){ return fallback; } }
  function esc(value){
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function(ch){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];
    });
  }
  function bool(value){ return value === true || String(value).toUpperCase() === 'TRUE' || String(value) === '1' || String(value).toLowerCase() === 'yes'; }
  function asArray(value){ return Array.isArray(value) ? value : []; }
  function byOrderName(a,b){ return (Number(a.sortOrder)||0)-(Number(b.sortOrder)||0) || String(a.name||a.title||a.label||'').localeCompare(String(b.name||b.title||b.label||''), 'ar'); }
  function findById(list, id){ id = String(id || ''); return asArray(list).find(function(x){ return String(x.id || x.roleCode || x.key || '') === id; }) || null; }
  function toast(message, type){
    if(typeof window.showToast === 'function') return window.showToast(message, type || 'info', 3500);
    var box = document.createElement('div');
    box.className = 'soc2-toast soc2-toast-' + (type || 'info');
    box.textContent = message;
    document.body.appendChild(box);
    setTimeout(function(){ box.classList.add('show'); }, 10);
    setTimeout(function(){ box.classList.remove('show'); setTimeout(function(){ box.remove(); }, 220); }, 3500);
  }

  function currentUserObj(){
    return window.__SONA3_DEV_OWNER_VERIFIED__ === true ? (window.currentUser || {}) : {};
  }
  function currentUsername(){
    var u = currentUserObj();
    return String(u.username || u.Username || u.userName || u.name || u.Name || 'غير معروف').trim() || 'غير معروف';
  }
  function currentRole(){
    var u = currentUserObj();
    return String(u.role || u.Role || u.roleCode || u.RoleCode || '').trim();
  }
  function isSuperAdmin(){
    var context = window.__SONA3_DEV_CONTEXT__ || {};
    var profile = context.profile || {};
    var permissions = context.permissions || {};
    var role = String(profile.role_code || profile.roleCode || '').trim().toLowerCase().replace(/[\s\-]+/g, '_');
    var canManage = permissions.canManageSystem === true || permissions.can_manage_system === true;
    return window.__SONA3_DEV_OWNER_VERIFIED__ === true && canManage &&
      (role === 'super_admin' || role === 'owner' || role === 'system_owner');
  }
  function savedSession(){ return safe(function(){ return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }, null); }
  function accessToken(){ var s = savedSession(); return s && s.access_token || ''; }
  function supabaseHeaders(){
    return {
      apikey: CONFIG.supabaseAnonKey || '',
      Authorization: 'Bearer ' + (accessToken() || CONFIG.supabaseAnonKey || ''),
      'Content-Type': 'application/json'
    };
  }
  function supabaseRequest(path, options){
    if(!isSuperAdmin()) return Promise.reject(new Error('لم يكتمل التحقق من صلاحية مالك النظام.'));
    if(!CONFIG.supabaseUrl) return Promise.reject(new Error('رابط التخزين الرئيسي غير مضبوط'));
    options = options || {};
    options.headers = Object.assign(supabaseHeaders(), options.headers || {});
    return fetch(CONFIG.supabaseUrl + path, options).then(function(res){
      return res.text().then(function(text){
        var data = null;
        if(text){ try{ data = JSON.parse(text); }catch(_){ data = text; } }
        if(!res.ok) throw new Error(data && (data.message || data.error_description || data.error) || 'تعذر الوصول للبيانات');
        return data;
      });
    });
  }
  function localSettingsMap(){
    var version = String(CONFIG.appVersion || window.__SONA3_APP_VERSION__ || 'v6.2.18');
    return {
      appName: CONFIG.appName || 'منظومة الحالات',
      appSubtitle: CONFIG.appShortName || '',
      appVersion: version,
      'identity.versionLabel': version,
      'identity.systemName': CONFIG.appName || 'منظومة الحالات',
      'identity.shortName': CONFIG.appShortName || '',
      'security.extraPasswordEnabled': 'FALSE',
      'maintenance.enabled': 'FALSE'
    };
  }
  function settingsArrayFromMap(map){
    return Object.keys(map || {}).map(function(key, index){
      return {id:key, key:key, label:key, value:map[key], group:String(key).split('.')[0] || 'general', type:'text', editable:false, public:true, sortOrder:index + 1};
    });
  }

  function enc(value){ return encodeURIComponent(String(value || '')); }
  function nowIso(){ return new Date().toISOString(); }
  function cleanKey(value, fallback){
    value = String(value || '').trim();
    if(!value) value = String(fallback || '').trim();
    value = value.toLowerCase().replace(/[^\w\u0600-\u06ff]+/g, '_').replace(/^_+|_+$/g, '');
    return value || ('item_' + Date.now());
  }
  function arrFromDb(value){
    if(Array.isArray(value)) return value;
    if(value === 'ALL') return ['ALL'];
    return String(value || '').split(/[|,،;؛\n]+/).map(function(x){ return String(x || '').trim(); }).filter(Boolean);
  }
  function restWrite(path, method, body){
    return supabaseRequest(path, {
      method:method || 'POST',
      headers:{Prefer:'return=representation,resolution=merge-duplicates'},
      body:JSON.stringify(body)
    });
  }
  function normalizeSettingRow(row, index, source){
    row = row || {};
    var key = row.setting_key || row.key || row.id || '';
    var value = row.setting_value;
    if((value === null || value === undefined || value === '') && row.value_json !== null && row.value_json !== undefined){
      value = typeof row.value_json === 'string' ? row.value_json : JSON.stringify(row.value_json);
    }
    return {id:key, key:key, label:key, value:value === undefined || value === null ? '' : String(value), group:String(key).split('.')[0] || source || 'general', type:'text', editable:true, public:!!row.is_public, sortOrder:index + 1};
  }
  function loadSystemSettingsBundle(){
    var sources=[
      {name:'system_settings',request:supabaseRequest('/rest/v1/system_settings?select=*')},
      {name:'settings',request:supabaseRequest('/rest/v1/settings?select=*')}
    ];
    return Promise.allSettled(sources.map(function(x){return x.request;})).then(function(results){
      var map = {}, warnings=[];
      settingsArrayFromMap(localSettingsMap()).forEach(function(item){ map[item.key]=Object.assign({},item,{editable:false,source:'local-fallback'}); });
      results.forEach(function(result,index){
        var source=sources[index].name;
        if(result.status==='rejected'){
          warnings.push(source+': '+(result.reason&&result.reason.message||'تعذر التحميل'));
          return;
        }
        (result.value||[]).forEach(function(row,i){var item=normalizeSettingRow(row,i+(index*1000),source);item.source=source;map[item.key]=item;});
      });
      if(results.every(function(r){return r.status==='rejected';})) throw new Error('تعذر تحميل system_settings وsettings؛ لم يتم اعتماد القيم المحلية كحالة سليمة.');
      return {success:true,settings:Object.keys(map).map(function(k){return map[k];}),groups:[],partial:warnings.length>0,warnings:warnings};
    });
  }
  function saveSettingsRows(table, changes){
    changes = asArray(changes);
    if(!changes.length) return Promise.resolve({success:true, message:'لا توجد تغييرات للحفظ'});
    var rows = changes.map(function(s){
      return {setting_key:s.key, setting_value:String(s.value === undefined || s.value === null ? '' : s.value), is_public:!!s.public, updated_at:nowIso()};
    });
    return restWrite('/rest/v1/' + table + '?on_conflict=setting_key', 'POST', rows).then(function(){ return {success:true, message:'تم حفظ الإعدادات في Supabase'}; });
  }
  function permissionGroupMeta(key){
    var groups=[
      {name:'الحالات والبحث',keys:['canView','canDetailedSearch','canAdd','canEdit','canDelete']},
      {name:'الاستخراج والطباعة',keys:['canExport','canExtractData','canExportCSV','canExportExcel','canExportPDF','canExportImagesZip','canPrintCards','canViewImages','canManageTemplates']},
      {name:'الإدارة وإعدادات النظام',keys:['canSettings','canManageUsers','canManagePasswords','canViewLogs','canManageRegions','canEditDesign','canManageNotifications','canManageSystem','canManageSecurityOverrides']},
      {name:'التوزيع والتسليم',keys:['canManageDistribution','canDirectDeliveryOnly']},
      {name:'الخدمات الطبية',keys:['canViewMedical','canAddMedical','canEditMedical','canApproveMedical','canDeleteMedical','canManageMedical']}
    ];
    for(var i=0;i<groups.length;i++){
      var pos=groups[i].keys.indexOf(key);
      if(pos>=0) return {group:groups[i].name,order:i*100+pos};
    }
    return {group:'أخرى',order:9999};
  }
  function loadRolePermissionsBundle(){
    return Promise.all([
      supabaseRequest('/rest/v1/roles?select=*&order=role_name.asc'),
      supabaseRequest('/rest/v1/permissions?select=*&order=permission_key.asc'),
      supabaseRequest('/rest/v1/role_permissions?select=role_code,permission_key,allowed')
    ]).then(function(parts){
      var actual={};
      (parts[2]||[]).forEach(function(row){ if(row.allowed) (actual[row.role_code]=actual[row.role_code]||[]).push(row.permission_key); });
      return {
        success:true,
        roles:(parts[0] || []).map(function(r){
          var defaults=actual[r.role_code] || arrFromDb(r.default_permissions);
          return {
            roleCode:r.role_code,
            roleName:r.role_name,
            active:bool(r.active),
            isSystemRole:bool(r.is_system_role),
            scopeType:r.scope_type || 'global',
            forceDenyPermissions:arrFromDb(r.force_deny_permissions).join('|'),
            configurablePermissions:arrFromDb(r.configurable_permissions).join('|'),
            defaultPermissions:defaults.join('|'),
            description:r.description || ''
          };
        }),
        permissions:(parts[1] || []).map(function(p){
          var key = p.permission_key || p.key || '';
          var meta=permissionGroupMeta(key);
          return {key:key, label:p.description || key, group:meta.group, order:meta.order};
        }).sort(function(a,b){return a.order-b.order || String(a.label).localeCompare(String(b.label),'ar');})
      };
    });
  }
  function saveRoleDefinition(role){
    role = role || {};
    var code = cleanKey(role.roleCode, role.roleName);
    var original = role.originalCode || code;
    if(original && original !== code){
      return Promise.reject(new Error('تغيير كود الدور غير مدعوم مباشرة. أنشئ دورًا جديدًا أو عدّل الاسم والصلاحيات فقط.'));
    }
    var requestData={
      role_code:code,
      role_name:role.roleName || code,
      active:!!role.active,
      scope_type:role.scopeType === 'region' ? 'multi_region' : (role.scopeType || 'global'),
      force_deny_permissions:arrFromDb(role.forceDenyPermissions),
      configurable_permissions:arrFromDb(role.configurablePermissions),
      default_permissions:arrFromDb(role.defaultPermissions),
      description:role.description || ''
    };
    if(code!=='super_admin'){
      ['force_deny_permissions','configurable_permissions','default_permissions'].forEach(function(key){
        requestData[key]=(requestData[key]||[]).filter(function(permission){return permission!=='canManageSecurityOverrides';});
      });
    }
    return supabaseRequest('/rest/v1/rpc/save_role_definition_v607',{
      method:'POST',headers:supabaseHeaders(),body:JSON.stringify({request_data:requestData})
    }).then(function(){return {success:true,message:'تم حفظ الدور ومزامنة صلاحياته الفعلية مع إدارة المستخدمين'};});
  }
  function loadCaseFormBundle(){
    return Promise.all([
      supabaseRequest('/rest/v1/case_form_sections?select=*&order=sort_order.asc'),
      supabaseRequest('/rest/v1/case_fields?select=*&order=sort_order.asc'),
      supabaseRequest('/rest/v1/lookup_lists?select=*&order=sort_order.asc').then(function(rows){return {rows:rows||[],warning:''};}).catch(function(err){return {rows:[],warning:'lookup_lists: '+(err&&err.message||'تعذر التحميل')};})
    ]).then(function(parts){
      var optionalLookup=parts[2]||{rows:[],warning:''};
      var legacySectionKeys = {basic_data:true,basic:true,contact:true,social_data:true,income_work:true,region_address:true,documents_images:true,legacy_compatibility:true};
      return {
        success:true,
        sections:(parts[0] || []).map(function(s){
          var key=String(s.section_key || '');
          return {id:s.id,key:key,name:s.title_ar || s.name || key,nameEn:s.title_en || '',active:bool(s.is_active),system:bool(s.is_system),legacy:!!legacySectionKeys[key],sortOrder:s.sort_order || 0,notes:s.notes || ''};
        }),
        fields:(parts[1] || []).map(function(f){
          var options = f.options || {};
          var storageMode=String(f.storage_mode || options.storageMode || (options.computed ? 'computed' : 'dynamic')).toLowerCase();
          var canonicalKey=String(f.canonical_key || options.canonicalKey || f.field_key || '');
          var storageColumn=String(f.storage_column || options.storageColumn || '');
          var conditional=options.conditional && typeof options.conditional === 'object' ? options.conditional : {};
          var legacy=storageMode === 'legacy' || bool(options.legacyField) || bool(options.compatibilityField) || bool(options.hiddenFromForms);
          var protectedField=bool(f.is_system) || storageMode === 'fixed' || storageMode === 'computed' || storageMode === 'computed_fixed';
          return {
            id:f.id,sectionId:f.section_id,key:f.field_key,label:f.label_ar || f.field_key,labelEn:f.label_en || '',type:f.field_type || 'text',sheetColumn:f.sheet_column || '',lookupListId:f.lookup_list_key || '',required:bool(f.required),active:bool(f.is_active),protected:protectedField,system:bool(f.is_system),legacy:legacy,computed:storageMode === 'computed' || storageMode === 'computed_fixed' || bool(options.computed),canonicalKey:canonicalKey,storageMode:storageMode,storageColumn:storageColumn,showAdd:options.showInAdd !== false,showEdit:options.showInEdit !== false,showView:options.showInView !== false,showPrint:options.showInPrint !== false,conditionalKey:String(conditional.fieldKey || ''),conditionalValue:String(conditional.value || ''),conditionalMatch:String(conditional.match || ''),sortOrder:f.sort_order || 0,notes:options.notes || '',options:options
          };
        }),
        lookupLists:(optionalLookup.rows || []).map(function(l){ return {id:l.list_key || l.id, title:l.name_ar || l.list_key || l.id, code:l.list_key || l.id}; }),
        partial:!!optionalLookup.warning,
        warnings:optionalLookup.warning?[optionalLookup.warning]:[]
      };
    });
  }
  function saveCaseSection(section){
    section = section || {};
    var id = section.sectionId || '';
    function persist(existing){
      existing=existing || null;
      var system=!!(existing && bool(existing.is_system));
      var body = {
        section_key:system ? existing.section_key : cleanKey(section.sectionKey, section.name),
        title_ar:section.name || (existing && existing.title_ar) || 'قسم جديد',
        title_en:section.sectionNameEn || null,
        is_active:system ? true : !!section.isActive,
        updated_at:nowIso()
      };
      if(id) return restWrite('/rest/v1/case_form_sections?id=eq.' + enc(id), 'PATCH', body).then(function(){ return {success:true, message:'تم حفظ القسم'}; });
      body.is_system=false;
      return restWrite('/rest/v1/case_form_sections', 'POST', body).then(function(){ return {success:true, message:'تم إنشاء القسم'}; });
    }
    if(!id) return persist(null);
    return supabaseRequest('/rest/v1/case_form_sections?id=eq.'+enc(id)+'&select=*&limit=1').then(function(rows){
      if(!rows || !rows[0]) throw new Error('تعذر العثور على القسم المطلوب.');
      return persist(rows[0]);
    });
  }
  function saveCaseField(field){
    field = field || {};
    var id = field.fieldId || '';
    function persist(existing){
      existing=existing || null;
      var existingOptions=existing && existing.options && typeof existing.options === 'object' ? existing.options : {};
      var existingMode=String(existing && existing.storage_mode || existingOptions.storageMode || '').toLowerCase();
      var protectedField=!!existing && (bool(existing.is_system) || existingMode === 'fixed' || existingMode === 'computed' || existingMode === 'computed_fixed');
      var legacy=!!existing && (existingMode === 'legacy' || bool(existingOptions.legacyField) || bool(existingOptions.compatibilityField) || bool(existingOptions.hiddenFromForms));
      if(legacy) throw new Error('الحقول القديمة محفوظة للقراءة فقط ولا يمكن تعديلها.');
      var requestedType=String(field.fieldType || 'text');
      if(/^(image|file|attachment|attachments)$/i.test(requestedType)) throw new Error('تم إلغاء المرفقات/الصور الديناميكية. صور البطاقة فقط ثابتة خارج تهيئة الاستمارة.');
      var key=protectedField ? String(existing.field_key || '') : cleanKey(field.fieldKey, field.sheetColumn || field.fieldLabelAr);
      var canonicalKey=protectedField ? String(existing.canonical_key || existingOptions.canonicalKey || key) : key;
      var storageMode=protectedField ? (existingMode || (requestedType === 'computed' ? 'computed' : 'fixed')) : 'dynamic';
      var storageColumn=protectedField ? (existing.storage_column || existingOptions.storageColumn || null) : null;
      var fieldType=protectedField ? String(existing.field_type || requestedType) : requestedType;
      var options=Object.assign({},existingOptions,{
        showInAdd:!!field.showInAdd,
        showInEdit:!!field.showInEdit,
        showInView:!!field.showInView,
        showInPrint:!!field.showInPrint,
        computed:storageMode === 'computed' || storageMode === 'computed_fixed',
        canonicalKey:canonicalKey,
        storageMode:storageMode,
        storageColumn:storageColumn,
        notes:field.notes || ''
      });
      delete options.hiddenFromForms;
      delete options.compatibilityField;
      delete options.legacyField;
      if(protectedField){
        // System fields may be relabelled/reordered and their visibility/required
        // flags may change, but their structural lookup/condition contract stays
        // immutable to prevent Developer Mode from breaking the canonical form.
        if(existingOptions.conditional) options.conditional=existingOptions.conditional;
        else delete options.conditional;
      }else if(field.conditionalKey){
        var oldConditional=existingOptions.conditional && typeof existingOptions.conditional === 'object' ? existingOptions.conditional : {};
        var conditionValue=String(field.conditionalValue || 'yes');
        var conditionMatch=String(field.conditionalMatch || oldConditional.match || '');
        if(!conditionMatch && String(field.conditionalKey)==='social_status' && conditionValue==='married') conditionMatch='semantic';
        options.conditional={fieldKey:String(field.conditionalKey),value:conditionValue};
        if(conditionMatch) options.conditional.match=conditionMatch;
      }else{
        delete options.conditional;
      }
      var body={
        section_id:field.sectionId || (existing && existing.section_id) || null,
        field_key:key,
        canonical_key:canonicalKey,
        storage_mode:storageMode,
        storage_column:storageColumn,
        label_ar:field.fieldLabelAr || (existing && existing.label_ar) || 'حقل جديد',
        label_en:field.fieldLabelEn || null,
        field_type:fieldType,
        sheet_column:protectedField ? existing.sheet_column : (field.sheetColumn || key),
        lookup_list_key:protectedField ? (existing.lookup_list_key || null) : (field.lookupListId || null),
        required:!!field.isRequired || key === 'name',
        is_active:protectedField ? true : !!field.isActive,
        is_system:protectedField ? true : false,
        options:options,
        updated_at:nowIso()
      };
      return supabaseRequest('/rest/v1/case_fields?select=id,field_key,canonical_key,storage_mode,options').then(function(rows){
        var duplicate=(rows || []).some(function(row){
          if(id && String(row.id) === String(id)) return false;
          var rowOptions=row.options || {};
          var rowMode=String(row.storage_mode || rowOptions.storageMode || '').toLowerCase();
          if(rowMode === 'legacy' || bool(rowOptions.legacyField) || bool(rowOptions.compatibilityField)) return false;
          return String(row.canonical_key || rowOptions.canonicalKey || row.field_key || '').toLowerCase() === canonicalKey.toLowerCase();
        });
        if(duplicate) throw new Error('يوجد حقل حالي آخر بنفس المفتاح المعتمد. لا يمكن إنشاء تكرار.');
        if(id) return restWrite('/rest/v1/case_fields?id=eq.' + enc(id), 'PATCH', body).then(function(){ return {success:true,message:'تم حفظ الحقل مع الحفاظ على إعداداته'}; });
        return restWrite('/rest/v1/case_fields','POST',body).then(function(){ return {success:true,message:'تم إنشاء الحقل الديناميكي'}; });
      });
    }
    if(!id) return persist(null);
    return supabaseRequest('/rest/v1/case_fields?id=eq.'+enc(id)+'&select=*&limit=1').then(function(rows){
      if(!rows || !rows[0]) throw new Error('تعذر العثور على الحقل المطلوب.');
      return persist(rows[0]);
    });
  }
  function loadLookupBundle(){
    return Promise.all([
      supabaseRequest('/rest/v1/lookup_lists?select=*&order=sort_order.asc'),
      supabaseRequest('/rest/v1/lookup_options?select=*&order=sort_order.asc')
    ]).then(function(parts){
      var optsByList = {};
      (parts[1] || []).forEach(function(o){
        var key = o.list_key || o.list_id || '';
        (optsByList[key] = optsByList[key] || []).push({id:o.id, key:o.option_key || o.key || o.id, label:o.label_ar || o.label || o.option_key, value:o.label_ar || o.value || o.option_key, active:bool(o.is_active), locked:bool(o.is_system), isDefault:!!((o.metadata || {}).isDefault), sortOrder:o.sort_order || 0, notes:(o.metadata || {}).notes || ''});
      });
      return {success:true, lists:(parts[0] || []).map(function(l){ var key = l.list_key || l.id; return {id:key, title:l.name_ar || key, category:l.category || 'case', field:l.target_field || '', active:bool(l.is_active), description:l.notes || '', sortOrder:l.sort_order || 0, options:optsByList[key] || []}; })};
    });
  }
  function saveLookupOption(option){
    option = option || {};
    var id = option.id || '';
    var body = {list_key:option.listId, option_key:cleanKey(option.key, option.value || option.label), label_ar:option.label || option.value || 'اختيار', label_en:null, is_active:!!option.isActive, metadata:{isDefault:!!option.isDefault, notes:option.notes || ''}, updated_at:nowIso()};
    if(id){ return restWrite('/rest/v1/lookup_options?id=eq.' + enc(id), 'PATCH', body).then(function(){ return {success:true, message:'تم حفظ الاختيار'}; }); }
    return restWrite('/rest/v1/lookup_options', 'POST', body).then(function(){ return {success:true, message:'تم إنشاء الاختيار'}; });
  }
  function loadOutputBundle(){
    var mandatory=[
      supabaseRequest('/rest/v1/output_templates?select=*&order=sort_order.asc'),
      supabaseRequest('/rest/v1/output_template_fields?select=*&order=sort_order.asc')
    ];
    var optional=[
      {name:'case_fields',request:supabaseRequest('/rest/v1/case_fields?select=id,field_key,label_ar&order=sort_order.asc')},
      {name:'lookup_lists',request:supabaseRequest('/rest/v1/lookup_lists?select=id,list_key,name_ar&order=sort_order.asc')}
    ];
    return Promise.all([Promise.all(mandatory),Promise.allSettled(optional.map(function(x){return x.request;}))]).then(function(all){
      var parts=all[0],optionalResults=all[1],warnings=[];
      function optionalRows(index){var result=optionalResults[index];if(result.status==='fulfilled')return result.value||[];warnings.push(optional[index].name+': '+(result.reason&&result.reason.message||'تعذر التحميل'));return [];}
      var caseRows=optionalRows(0),lookupRows=optionalRows(1);
      return {success:true,
        templates:(parts[0] || []).map(function(t){ var cfg=t.config || {}; return {id:t.id, key:t.template_key || t.id, name:t.name_ar || t.name || t.template_name || 'قالب', outputType:cfg.outputType || t.template_type || 'export_table', paperSize:cfg.paperSize || 'A4', orientation:cfg.orientation || 'portrait', active:bool(t.is_active !== undefined ? t.is_active : !t.deleted_at), sortOrder:t.sort_order || 0, notes:cfg.notes || ''}; }),
        fields:(parts[1] || []).map(function(f){ return {id:f.id, templateId:f.template_id, key:f.field_key || f.id, label:f.label_ar || f.field_key || f.source_field, sourceKey:f.source_field || f.field_key || '', sourceType:(f.config || {}).sourceType || 'caseField', width:(f.config || {}).width || '', align:(f.config || {}).align || 'right', required:!!((f.config || {}).required), active:bool(f.is_active), sortOrder:f.sort_order || 0, notes:(f.config || {}).notes || ''}; }),
        caseFields:caseRows.map(function(f){ return {id:f.id, key:f.field_key, label:f.label_ar || f.field_key}; }),
        lookupLists:lookupRows.map(function(l){ return {id:l.list_key || l.id, label:l.name_ar || l.list_key || l.id}; }),
        partial:warnings.length>0,warnings:warnings
      };
    });
  }
  function saveOutputTemplate(payload){
    payload = payload || {};
    var id = payload.templateId || '';
    var body = {template_key:cleanKey(payload.templateKey, payload.templateName), name_ar:payload.templateName || 'قالب', is_active:!!payload.isActive, config:{outputType:payload.outputType || 'export_table', paperSize:payload.paperSize || 'A4', orientation:payload.orientation || 'portrait', notes:payload.notes || ''}, updated_at:nowIso()};
    if(id){ return restWrite('/rest/v1/output_templates?id=eq.' + enc(id), 'PATCH', body).then(function(){ return {success:true, message:'تم حفظ القالب'}; }); }
    return restWrite('/rest/v1/output_templates', 'POST', body).then(function(){ return {success:true, message:'تم إنشاء القالب'}; });
  }
  function saveOutputField(payload){
    payload = payload || {};
    var id = payload.fieldId || '';
    var body = {template_id:payload.templateId, field_key:cleanKey(payload.sourceKey, payload.fieldLabel), label_ar:payload.fieldLabel || 'بند', source_field:payload.sourceKey || null, is_active:!!payload.isActive, config:{sourceType:payload.sourceType || 'caseField', width:payload.width || '', align:payload.align || 'right', required:!!payload.isRequired, notes:payload.notes || ''}, updated_at:nowIso()};
    if(id){ return restWrite('/rest/v1/output_template_fields?id=eq.' + enc(id), 'PATCH', body).then(function(){ return {success:true, message:'تم حفظ البند'}; }); }
    return restWrite('/rest/v1/output_template_fields', 'POST', body).then(function(){ return {success:true, message:'تم إنشاء البند'}; });
  }
  function exportSystemConfigBackup(){
    return Promise.all([
      supabaseRequest('/rest/v1/roles?select=*'),
      supabaseRequest('/rest/v1/permissions?select=*'),
      supabaseRequest('/rest/v1/settings?select=*'),
      supabaseRequest('/rest/v1/system_settings?select=*'),
      supabaseRequest('/rest/v1/case_form_sections?select=*'),
      supabaseRequest('/rest/v1/case_fields?select=*'),
      supabaseRequest('/rest/v1/lookup_lists?select=*'),
      supabaseRequest('/rest/v1/lookup_options?select=*'),
      supabaseRequest('/rest/v1/output_templates?select=*'),
      supabaseRequest('/rest/v1/output_template_fields?select=*')
    ]).then(function(parts){
      return {
        success:true,
        complete:true,
        fileName:'Sona3_Settings_Backup_' + new Date().toISOString().slice(0,10) + '.json',
        backup:{
          format:'sona3-settings-backup-v1',
          complete:true,
          createdAt:nowIso(),
          warning:'هذا الملف خاص بتهيئة النظام ولا يتضمن بيانات الحالات أو الصور.',
          roles:parts[0],
          permissions:parts[1],
          settings:parts[2],
          system_settings:parts[3],
          case_form_sections:parts[4],
          case_fields:parts[5],
          lookup_lists:parts[6],
          lookup_options:parts[7],
          output_templates:parts[8],
          output_template_fields:parts[9]
        }
      };
    });
  }

  function apps(payload, timeout){
    payload = Object.assign({currentUsername: currentUsername(), clientVersion: CLIENT_VERSION}, payload || {});
    var action = String(payload.action || '');
    if(action === 'getPublicSystemSettings'){
      return Promise.resolve({success:true, settings:localSettingsMap()});
    }
    if(action === 'getSystemSettingsBundle' || action === 'getSettings') return loadSystemSettingsBundle();
    if(action === 'saveSystemSettings') return saveSettingsRows('system_settings', payload.settings);
    if(action === 'updateSettings') return saveSettingsRows('settings', Object.keys(payload.settings || {}).map(function(k){ return {key:k, value:payload.settings[k]}; }));
    if(action === 'getSystemChangeLog'){
      return supabaseRequest('/rest/v1/audit_logs?select=*&order=created_at.desc&limit=' + (Number(payload.limit) || 60))
        .then(function(rows){ return {success:true, logs:rows || []}; });
    }
    if(action === 'getRolePermissionsBundle') return loadRolePermissionsBundle();
    if(action === 'saveRoleDefinition') return saveRoleDefinition(payload.role);
    if(action === 'toggleRoleDefinition') return restWrite('/rest/v1/roles?role_code=eq.' + enc(payload.roleCode), 'PATCH', {active:!!payload.active, updated_at:nowIso()}).then(function(){ return {success:true, message:'تم تحديث الدور'}; });
    if(action === 'getCaseFormSchemaBundle') return loadCaseFormBundle();
    if(action === 'saveCaseFormSection') return saveCaseSection(payload.section);
    if(action === 'saveCaseField') return saveCaseField(payload.field);
    if(action === 'toggleCaseField'){
      return supabaseRequest('/rest/v1/case_fields?select=id,field_key,is_system,storage_mode,options&id=eq.' + enc(payload.fieldId) + '&limit=1').then(function(rows){
        var f = rows && rows[0] || {};
        var options=f.options || {};
        var mode=String(f.storage_mode || options.storageMode || '').toLowerCase();
        var locked = bool(f.is_system) || mode === 'fixed' || mode === 'computed' || mode === 'computed_fixed' || mode === 'legacy' || bool(options.legacyField) || String(f.field_key || '').toLowerCase() === 'name';
        if(!payload.isActive && locked) throw new Error('لا يمكن تعطيل الحقول النظامية أو حقل الاسم.');
        return restWrite('/rest/v1/case_fields?id=eq.' + enc(payload.fieldId), 'PATCH', {is_active:!!payload.isActive, updated_at:nowIso()});
      }).then(function(){ return {success:true, message:'تم تحديث الحقل'}; });
    }
    if(action === 'getLookupBundle') return loadLookupBundle();
    if(action === 'saveLookupOption' || action === 'updateLookupOption') return saveLookupOption(payload.option);
    if(action === 'toggleLookupOption') return restWrite('/rest/v1/lookup_options?id=eq.' + enc(payload.optionId), 'PATCH', {is_active:!!payload.isActive, updated_at:nowIso()}).then(function(){ return {success:true, message:'تم تحديث الاختيار'}; });
    if(action === 'getOutputTemplateBundle') return loadOutputBundle();
    if(action === 'saveOutputTemplate') return saveOutputTemplate(payload);
    if(action === 'saveOutputTemplateField') return saveOutputField(payload);
    if(action === 'toggleOutputTemplate') return restWrite('/rest/v1/output_templates?id=eq.' + enc(payload.templateId), 'PATCH', {is_active:!!payload.isActive, updated_at:nowIso()}).then(function(){ return {success:true, message:'تم تحديث القالب'}; });
    if(action === 'toggleOutputTemplateField') return restWrite('/rest/v1/output_template_fields?id=eq.' + enc(payload.fieldId), 'PATCH', {is_active:!!payload.isActive, updated_at:nowIso()}).then(function(){ return {success:true, message:'تم تحديث البند'}; });
    if(action === 'reorderCaseFormSections'){
      return Promise.all(asArray(payload.orderedSectionIds).map(function(id,index){ return restWrite('/rest/v1/case_form_sections?id=eq.'+enc(id),'PATCH',{sort_order:(index+1)*10,updated_at:nowIso()}); })).then(function(){ return {success:true,message:'تم ترتيب الأقسام'}; });
    }
    if(action === 'reorderCaseFields'){
      return Promise.all(asArray(payload.orderedFieldIds).map(function(id,index){ return restWrite('/rest/v1/case_fields?id=eq.'+enc(id),'PATCH',{sort_order:(index+1)*10,updated_at:nowIso()}); })).then(function(){ return {success:true,message:'تم ترتيب الحقول'}; });
    }
    if(action === 'reorderLookupOptions'){
      return Promise.all(asArray(payload.orderedOptionIds).map(function(id,index){ return restWrite('/rest/v1/lookup_options?id=eq.'+enc(id),'PATCH',{sort_order:(index+1)*10,updated_at:nowIso()}); })).then(function(){ return {success:true,message:'تم ترتيب الاختيارات'}; });
    }
    if(action === 'reorderOutputTemplateFields'){
      return Promise.all(asArray(payload.order).map(function(id,index){ return restWrite('/rest/v1/output_template_fields?id=eq.'+enc(id),'PATCH',{sort_order:(index+1)*10,updated_at:nowIso()}); })).then(function(){ return {success:true,message:'تم ترتيب بنود القالب'}; });
    }
    if(action === 'reorderOutputTemplates'){
      return Promise.all(asArray(payload.order).map(function(id,index){ return restWrite('/rest/v1/output_templates?id=eq.'+enc(id),'PATCH',{sort_order:(index+1)*10,updated_at:nowIso()}); })).then(function(){ return {success:true,message:'تم ترتيب القوالب'}; });
    }
    if(action === 'exportSystemConfigBackup') return exportSystemConfigBackup();
    if(action === 'getSystemFinalAuditBundle'){
      return runHealthChecks().then(function(){
        var checks=asArray(state.data.health&&state.data.health.checks);
        var summary={ok:0,warnings:0,unknown:0,errors:0};
        checks.forEach(function(check){
          if(check.status==='ok') summary.ok++;
          else if(check.status==='warning') summary.warnings++;
          else if(check.status==='unknown'||check.status==='blocked') summary.unknown++;
          else summary.errors++;
        });
        return {success:true,checks:checks,summary:summary,generatedAt:nowIso()};
      });
    }
    if(/^setup|^seed|^reorder|^restore|^createSystemDriveBackup|^setupAdminToolsSchema/.test(action)){
      return Promise.reject(Object.assign(new Error('العملية غير مفعلة لأنها تحتاج Migration أو خدمة خادم موثقة.'),{code:'UNSUPPORTED_SERVER_ACTION',blocked:true}));
    }
    if(action === 'setMaintenanceMode') return saveSettingsRows('system_settings', [
      {key:'maintenance.enabled', value:payload.enabled ? 'TRUE' : 'FALSE'},
      {key:'maintenance.message', value:payload.message || ''},
      {key:'maintenance.allowedRoles', value:payload.allowedRoles || 'super_admin'}
    ]);
    if(action === 'getUsers') return supabaseRequest('/rest/v1/profiles?select=id&limit=1').then(function(rows){ return {success:true, rows:rows || []}; });
    if(action === 'getPublicRegions') return supabaseRequest('/rest/v1/regions?select=id,name&limit=1').then(function(rows){ return {success:true, rows:rows || []}; });
    if(action === 'getCases') return supabaseRequest('/rest/v1/cases?select=id&limit=1').then(function(rows){ return {success:true, rows:rows || []}; });
    return Promise.reject(new Error('هذه الأداة غير مفعلة في نسخة Supabase-only الحالية. لن يتم تنفيذ أي إجراء قديم.'));
  }


  function sleep(ms){ return new Promise(function(resolve){ setTimeout(resolve, ms || 0); }); }
  function settingsMap(){
    var out = {};
    asArray(state.data.identity && state.data.identity.settings).forEach(function(s){
      if(s && s.key) out[String(s.key)] = s.value;
    });
    return out;
  }
  function settingAny(keys, fallback){
    var map = settingsMap();
    for(var i=0;i<keys.length;i++){
      if(Object.prototype.hasOwnProperty.call(map, keys[i])) return map[keys[i]];
    }
    return fallback;
  }
  function simpleHash(text){
    text = String(text || '');
    var h = 2166136261;
    for(var i=0;i<text.length;i++){
      h ^= text.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return 'soc2_' + (h >>> 0).toString(16);
  }
  function getDeveloperPasswordHash(){ return ''; }
  function hasDeveloperPassword(){ return false; }
  function verifyDeveloperPassword(){ return true; }
  function passwordGateEnabled(){ return false; }
  function entryConfirmEnabled(){ return false; }
  function ensureSystemSettingsLoaded(){
    if(state.loaded.identity || state.loaded.security) return Promise.resolve();
    return apps({action:'getSystemSettingsBundle'}, 90000).then(function(res){
      state.data.identity = {settings:asArray(res.settings).sort(byOrderName), groups:asArray(res.groups)};
      state.loadWarnings.identity=state.loadWarnings.security=asArray(res.warnings);
      ensureSettingsSelection();
      state.loaded.identity = true;
      state.loaded.security = true;
      applySystemSettingsBridge();
    });
  }
  function setTextById(id, value, prefix){
    var el = document.getElementById(id);
    if(el && value) el.textContent = (prefix || '') + value;
  }
  function applySystemSettingsBridge(){
    var map = settingsMap();
    if(!Object.keys(map).length) return;
    var systemName = map['identity.systemName'] || map['appName'] || '';
    var orgName = map['identity.orgName'] || '';
    var shortName = map['identity.shortName'] || orgName || '';
    var version = String(CONFIG.appVersion || 'v6.2.18');
    var accent = map['design.accentColor'] || legacySetting('primaryColor', '') || map['primaryColor'] || '';
    var secondary = legacySetting('secondaryColor', '#2563eb') || '#2563eb';
    var loginTitle = map['texts.loginTitle'] || systemName;
    var loginSubtitle = map['texts.loginSubtitle'] || legacySetting('appSubtitle', '') || '';
    var compactTitle = map['identity.shortName'] || legacySetting('compactHeaderTitle', shortName) || shortName;
    var compactEnabled = legacySetting('compactHeaderEnabled', localStorage.getItem('azkar.compactHeaderEnabled') || 'TRUE');
    var legacySettings = {
      appName: systemName,
      appSubtitle: loginSubtitle,
      appVersion: version,
      primaryColor: accent,
      secondaryColor: secondary,
      compactHeaderEnabled: compactEnabled,
      compactHeaderTitle: compactTitle,
      systemAdminEntryPasswordEnabled: map['security.extraPasswordEnabled'],
      systemAdminPasswordEnabled: map['security.extraPasswordEnabled']
    };
    safe(function(){ window.__SOC_SETTINGS_CACHE__ = Object.assign({}, map); });
    safe(function(){ window.systemSettings = Object.assign(window.systemSettings || {}, map); });
    safe(function(){ window.__AZKAR_SETTINGS__ = Object.assign(window.__AZKAR_SETTINGS__ || {}, map, legacySettings); });
    safe(function(){ appSettings = Object.assign(appSettings || {}, legacySettings, {'identity.versionLabel':version}); });
    safe(function(){ if(window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply) version=window.SONA3_VERSION_SYNC.apply(version||window.SONA3_VERSION_SYNC.get(),{persist:true,source:'soc-load'}); });
    if(systemName) document.title = systemName;
    if(accent){
      document.documentElement.style.setProperty('--primary', accent);
      document.documentElement.style.setProperty('--soc2-accent', accent);
      document.documentElement.style.setProperty('--soc-accent', accent);
    }
    if(secondary){
      document.documentElement.style.setProperty('--secondary', secondary);
      document.documentElement.style.setProperty('--soc2-secondary', secondary);
    }
    safe(function(){ localStorage.setItem('azkar.compactHeaderTitle', compactTitle || 'صناع الحياة'); });
    safe(function(){ localStorage.setItem('azkar.compactHeaderEnabled', compactEnabled || 'TRUE'); });
    setTextById('appTitleText', systemName);
    setTextById('loginHeaderTitle', loginTitle || systemName);
    setTextById('loginAppNameText', systemName);
    setTextById('loginHeaderSubtitle', loginSubtitle);
    setTextById('appSubtitleText', loginSubtitle);
    setTextById('designPreviewTitle', systemName);
    setTextById('loginVersionBadge', version, version ? 'الإصدار ' : '');
    setTextById('sidebarVersionBadge', version, version ? 'الإصدار ' : '');
    setTextById('homeVersionChip', version);
    safe(function(){ document.querySelectorAll('.dt-version-footer,.design-version-note,[data-app-version]').forEach(function(el){ if(version) el.textContent = version; }); });
    safe(function(){ if(typeof window.updateVersionBadges === 'function') window.updateVersionBadges(); });
    safe(function(){ if(typeof window.v481ApplyCompactHeaderSettings === 'function') window.v481ApplyCompactHeaderSettings(); });
    safe(function(){ document.querySelectorAll('[data-system-name]').forEach(function(el){ if(systemName) el.textContent = systemName; }); });
    safe(function(){ document.querySelectorAll('[data-org-name], #orgNameHeader, #institutionName').forEach(function(el){ if(orgName) el.textContent = orgName; }); });
    window.dispatchEvent(new CustomEvent('soc-settings-updated', {detail:{settings:map, legacySettings:legacySettings}}));
  }
  function updateLocalSetting(key, value){
    var s = findSetting(key);
    if(s) s.value = value;
  }
  function mergeSettingsMap(map){
    map = map || {};
    Object.keys(map).forEach(function(key){
      var item = findSetting(key);
      if(item) item.value = map[key];
      else state.data.identity.settings.push({key:key, value:map[key], group:String(key).split('.')[0] || 'identity', label:key, type:'text', editable:false, public:true, sortOrder:9999});
    });
  }
  function loadPublicSystemSettingsBridge(){
    return apps({action:'getPublicSystemSettings'}, 45000).then(function(res){
      mergeSettingsMap(res.settings || {});
      applySystemSettingsBridge();
      return res;
    }).catch(function(){ return null; });
  }

  function saveSettingValue(key, value){
    return apps({action:'saveSystemSettings', settings:[{key:key, value:value}]}).then(function(res){
      updateLocalSetting(key, value);
      applySystemSettingsBridge();
      toast(res.message || 'تم الحفظ', 'success');
      state.loaded.identity = false;
      state.loaded.security = false;
      return res;
    });
  }

  function root(){ return document.getElementById(CENTER_ID); }

  function centerIsActive(){ var el = root(); return !!(el && el.classList.contains('active')); }

  function cleanupLegacyLayers(){
    safe(function(){ if(window.__V514_CLEANUP_OBSERVER__ && window.__V514_CLEANUP_OBSERVER__.disconnect) window.__V514_CLEANUP_OBSERVER__.disconnect(); });
    safe(function(){ window.__V514_CLEANUP_OBSERVER__ = null; window.__V514_CLEANUP_PENDING__ = false; });
    $all('#sacModeTopbar, .sac-mode-topbar, .system-admin-mode-topbar, .operation-center-legacy-topbar').forEach(function(el){
      el.style.display = 'none';
      el.setAttribute('aria-hidden','true');
    });
    var c = root();
    if(c){
      $all('.sac-topbar:not(#soc2LegacyActiveGuard), .sac-command-header, .sac-hero, .sac-legacy-header, .sac-nav-row', c).forEach(function(el){
        if(!el.classList.contains('soc2-stage')) el.remove();
      });
    }
  }

  function dedupeArray(list, keyFn, chooseFn){
    var map = {};
    asArray(list).forEach(function(item, index){
      if(!item) return;
      var key = String(keyFn(item) || ('row_' + index)).trim().toLowerCase();
      if(!map[key]) map[key] = item;
      else map[key] = chooseFn ? chooseFn(map[key], item) : map[key];
    });
    return Object.keys(map).map(function(k){ return map[k]; });
  }
  function choosePrimaryRecord(a, b){
    var as = (bool(a.active) ? 4 : 0) + (bool(a.protected) ? 2 : 0) + (bool(a.system) ? 1 : 0);
    var bs = (bool(b.active) ? 4 : 0) + (bool(b.protected) ? 2 : 0) + (bool(b.system) ? 1 : 0);
    if(bs > as) return b;
    if(bs < as) return a;
    return (Number(b.sortOrder)||999999) < (Number(a.sortOrder)||999999) ? b : a;
  }
  function sectionStableKey(s){ return s.key || s.sectionKey || s.id || s.name || ''; }
  function fieldStableKey(f){
    var section = String(f.sectionId || f.SectionID || '').trim();
    var key = String(f.key || f.fieldKey || f.FieldKey || f.sheetColumn || f.label || f.id || '').trim();
    var type = String(f.type || f.FieldType || '').trim();
    return section + '::' + key + '::' + type;
  }
  function normalizeCaseFormData(raw){
    var sections = dedupeArray(asArray(raw && raw.sections), sectionStableKey, choosePrimaryRecord).sort(byOrderName);
    var fields = dedupeArray(asArray(raw && raw.fields), fieldStableKey, choosePrimaryRecord).sort(byOrderName);
    return {sections:sections, fields:fields, lookupLists:dedupeArray(asArray(raw && raw.lookupLists), function(x){ return x.id || x.code || x.title || x.name || ''; }, choosePrimaryRecord)};
  }

  function syncNav(){
    $all('#systemAdminCenter .soc2-nav-btn').forEach(function(b){
      var on = b.getAttribute('data-section') === state.activeSection;
      b.classList.toggle('active', on);
      if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
      if(on && typeof b.scrollIntoView === 'function'){
        requestAnimationFrame(function(){ b.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'}); });
      }
    });
  }

  function installNavDelegation(){
    if(window.__SOC2_NAV_DELEGATED__) return;
    window.__SOC2_NAV_DELEGATED__ = true;
    document.addEventListener('click', function(e){
      var btn = e.target && e.target.closest ? e.target.closest('#systemAdminCenter .soc2-nav-btn') : null;
      if(!btn) return;
      e.preventDefault();
      e.stopPropagation();
      if(e.stopImmediatePropagation) e.stopImmediatePropagation();
      switchSection(btn.getAttribute('data-section'), btn);
    }, true);
  }

  function buildShell(){
    cleanupLegacyLayers();
    var el = root();
    if(!el) return;
    var u = currentUserObj();
    var name = currentUsername();
    var initial = String(name || 'م').trim().charAt(0) || 'م';
    if(!isSuperAdmin()){
      el.innerHTML = ''+
        '<div class="soc2-stage soc2-denied-stage">'+
          '<header class="soc2-devbar"><div class="soc2-userbox"><span>'+esc(initial)+'</span><strong>'+esc(name)+'</strong></div><div class="soc2-dev-title"><strong>وضع المطور</strong><small>بيئة تهيئة وبناء النظام</small></div><button type="button" class="soc2-exit" onclick="exitSystemAdminMode()">خروج</button></header>'+ 
          '<section class="soc2-denied-card"><div class="soc2-denied-icon">🔒</div><h2>هذا القسم مخصص لمالك النظام فقط</h2><p>لا يمكن عرض أو تعديل تهيئة النظام من هذا الحساب.</p><button type="button" class="soc2-btn primary" onclick="exitSystemAdminMode()">العودة للمنظومة</button></section>'+ 
        '</div>';
      return;
    }

    el.innerHTML = ''+
      '<div class="soc2-stage" aria-label="مركز تشغيل النظام">'+
        '<header class="soc2-devbar" id="socDeveloperTopbar">'+
          '<div class="soc2-userbox" title="المستخدم الحالي"><span id="socDeveloperUserInitial">'+esc(initial)+'</span><strong id="socDeveloperUserName">'+esc(name)+'</strong></div>'+ 
          '<div class="soc2-dev-title"><strong>وضع المطور</strong><small>بيئة تهيئة وبناء النظام</small></div>'+ 
          '<button type="button" class="soc2-exit" onclick="exitSystemAdminMode()" title="الخروج من وضع المطور" aria-label="الخروج من وضع المطور"><span>🚪</span><b>خروج</b></button>'+ 
        '</header>'+ 
        '<i id="soc2LegacyActiveGuard" class="sac-section active" aria-hidden="true"></i>'+
        '<section class="soc2-title-card soc2-title-card-compact">'+
          '<div><h2>مركز تشغيل النظام</h2><p>لوحة تهيئة وإعداد للمنظومة</p></div>'+ 
        '</section>'+ 
        '<nav class="soc2-nav" aria-label="أقسام مركز تشغيل النظام">'+SECTIONS.map(function(s){ return '<button type="button" class="soc2-nav-btn '+(s.key===state.activeSection?'active':'')+'" data-section="'+s.key+'"><span aria-hidden="true">'+s.icon+'</span><b>'+esc(s.label)+'</b></button>'; }).join('')+'</nav>'+ 
        '<main class="soc2-main" id="soc2Main"><div id="soc2SectionMount"></div></main>'+ 
      '</div>';
  }

  function setBodyMode(on){
    document.body.classList.toggle('soc2-mode', !!on);
    document.body.classList.toggle('system-admin-mode', !!on);
  }
  function closeSidebarIfAny(){ safe(function(){ if(typeof window.closeSidebar === 'function') window.closeSidebar(); }); }
  function activateCenterTab(){
    closeSidebarIfAny();
    if(typeof window.activateTab === 'function'){
      safe(function(){ window.activateTab(CENTER_ID); });
    }else{
      $all('.tab-content').forEach(function(c){ c.classList.remove('active'); });
      var c = root(); if(c) c.classList.add('active');
    }
    var c2 = root(); if(c2) c2.classList.add('active');
    setBodyMode(true);
  }

  function openCenter(section){
    section = section || DEFAULT_SECTION;
    if(!isSuperAdmin()) return realOpenCenter(section);
    if(state.entryUnlocked) return realOpenCenter(section);
    return showDeveloperEntryGate(section);
  }

  function realOpenCenter(section){
    state.activeSection = section || DEFAULT_SECTION;
    activateCenterTab();
    buildShell();
    if(isSuperAdmin()){
      logLocal('enter', 'دخول وضع المطور');
      renderActiveSection(true);
    }
    return true;
  }

  function exitCenter(){
    closeDeveloperEntryGate();
    closeModal();
    state.entryUnlocked = false;
    logLocal('exit', 'خروج يدوي');
    if(typeof window.SONA3_EXIT_DEVELOPER_CENTER === 'function') return window.SONA3_EXIT_DEVELOPER_CENTER();
    window.location.replace('/');
    return true;
  }

  function switchSection(section, btn){
    if(!section) section = DEFAULT_SECTION;
    if(section === DEFAULT_SECTION && !btn && centerIsActive() && state.activeSection && state.activeSection !== DEFAULT_SECTION){
      return false;
    }
    cleanupLegacyLayers();
    state.activeSection = section;
    syncNav();
    renderActiveSection(false);
    return true;
  }


  function buildDeveloperEntryGate(){
    var existing = document.getElementById('soc2EntryGate');
    if(existing) existing.remove();
    var wrap = document.createElement('div');
    wrap.id = 'soc2EntryGate';
    wrap.className = 'soc2-entry-gate';
    wrap.setAttribute('aria-hidden','true');
    wrap.innerHTML = ''+
      '<div class="soc2-entry-card" role="dialog" aria-modal="true" aria-labelledby="soc2EntryTitle">'+
        '<div class="soc2-entry-orb"><span>🔐</span></div>'+ 
        '<small class="soc2-entry-kicker">دخول محمي</small>'+ 
        '<h2 id="soc2EntryTitle">دخول مركز تشغيل النظام</h2>'+ 
        '<p>الرجاء تأكيد الدخول إلى وضع إعدادات المنظومة.</p>'+ 
        '<label class="soc2-entry-password" id="soc2EntryPasswordBox" style="display:none;">'+
          '<span>كلمة مرور وضع المطور</span>'+ 
          '<input type="password" id="soc2EntryPasswordInput" autocomplete="off" placeholder="أدخل كلمة المرور">'+
        '</label>'+ 
        '<div class="soc2-entry-status" id="soc2EntryStatus">جاري قراءة إعدادات الدخول...</div>'+ 
        '<div class="soc2-entry-error" id="soc2EntryError"></div>'+ 
        '<div class="soc2-entry-actions">'+
          '<button type="button" class="soc2-btn light" id="soc2EntryCancel">إلغاء</button>'+ 
          '<button type="button" class="soc2-btn primary" id="soc2EntryConfirm">دخول وضع المطور</button>'+ 
        '</div>'+ 
      '</div>';
    document.body.appendChild(wrap);
    $('#soc2EntryCancel', wrap).onclick = function(){ closeDeveloperEntryGate(); };
    wrap.addEventListener('click', function(e){ if(e.target === wrap) closeDeveloperEntryGate(); });
    setTimeout(function(){ wrap.classList.add('show'); wrap.setAttribute('aria-hidden','false'); }, 10);
    return wrap;
  }
  function closeDeveloperEntryGate(){
    var gate = document.getElementById('soc2EntryGate');
    if(gate){ gate.classList.remove('show'); gate.setAttribute('aria-hidden','true'); setTimeout(function(){ if(gate.parentNode) gate.remove(); }, 180); }
  }
  function setEntryGateBusy(gate, busy, text){
    var card = $('.soc2-entry-card', gate);
    var btn = $('#soc2EntryConfirm', gate);
    var cancel = $('#soc2EntryCancel', gate);
    var status = $('#soc2EntryStatus', gate);
    if(card) card.classList.toggle('busy', !!busy);
    if(btn){ btn.disabled = !!busy; btn.innerHTML = busy ? '<i></i><span>جاري التحقق...</span>' : 'دخول وضع المطور'; }
    if(cancel) cancel.disabled = !!busy;
    if(status && text) status.textContent = text;
  }
  function showDeveloperEntryGate(section){
    var gate = buildDeveloperEntryGate();
    setEntryGateBusy(gate, true, 'جاري قراءة إعدادات الدخول...');
    ensureSystemSettingsLoaded().then(function(){
      var needConfirm = entryConfirmEnabled();
      var pwEnabled = passwordGateEnabled();
      var hasPw = hasDeveloperPassword() || !!String(settingAny(['security.developerPassword','security.extraPassword','security.developerPasswordHash','security.extraPasswordHash','systemAdminEntryPassword','systemAdminPassword'], '') || '').trim();
      if(!needConfirm && !(pwEnabled && hasPw)){
        closeDeveloperEntryGate();
        state.entryUnlocked = true;
        return realOpenCenter(section);
      }
      var passwordBox = $('#soc2EntryPasswordBox', gate);
      var input = $('#soc2EntryPasswordInput', gate);
      var error = $('#soc2EntryError', gate);
      var status = $('#soc2EntryStatus', gate);
      if(passwordBox) passwordBox.style.display = (pwEnabled && hasPw) ? 'grid' : 'none';
      if(status) status.textContent = (pwEnabled && hasPw) ? 'أدخل كلمة المرور الإضافية ثم أكّد الدخول.' : 'كلمة المرور الإضافية غير مطلوبة حاليًا. أكّد الدخول للمتابعة.';
      setEntryGateBusy(gate, false);
      var confirm = $('#soc2EntryConfirm', gate);
      var submit = function(){
        error.textContent = '';
        var requirePw = pwEnabled && hasPw;
        if(requirePw && !verifyDeveloperPassword(input && input.value)){
          error.textContent = 'كلمة المرور غير صحيحة';
          var card = $('.soc2-entry-card', gate); if(card){ card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
          if(input) input.focus();
          return;
        }
        setEntryGateBusy(gate, true, 'جاري التحقق من الصلاحيات...');
        sleep(500).then(function(){
          setEntryGateBusy(gate, true, 'جاري تحميل مركز التشغيل...');
          return sleep(650);
        }).then(function(){
          closeDeveloperEntryGate();
          state.entryUnlocked = true;
          realOpenCenter(section);
        });
      };
      if(confirm) confirm.onclick = submit;
      if(input) input.onkeydown = function(e){ if(e.key === 'Enter') submit(); };
      setTimeout(function(){ if((pwEnabled && hasPw) && input) input.focus(); else if(confirm) confirm.focus(); }, 80);
    }).catch(function(err){
      var error = $('#soc2EntryError', gate);
      if(error) error.textContent = err.message || 'تعذر قراءة إعدادات الدخول';
      setEntryGateBusy(gate, false, 'تعذر قراءة إعدادات الدخول. يمكنك المحاولة مرة أخرى.');
    });
    return false;
  }

  function sectionHead(code, title, desc, actions){
    var codeHtml = code ? '<span>'+esc(code)+'</span>' : '';
    var descHtml = desc ? '<p>'+esc(desc)+'</p>' : '';
    return '<section class="soc2-section-head"><div>'+codeHtml+'<h3>'+esc(title)+'</h3>'+descHtml+'</div><div class="soc2-actions">'+(actions || '')+'</div></section>';
  }
  function button(label, cls, onclick, attrs){ return '<button type="button" class="soc2-btn '+(cls || '')+'" onclick="'+onclick+'" '+(attrs||'')+'>'+label+'</button>'; }
  function badge(text, kind){ return '<span class="soc2-badge '+(kind || '')+'">'+esc(text)+'</span>'; }
  function empty(text){ return '<div class="soc2-empty">'+esc(text || 'لا توجد بيانات للعرض')+'</div>'; }
  function loading(text){ return '<div class="soc2-loader"><div></div><strong>'+esc(text || 'جاري التحميل...')+'</strong></div>'; }
  function errorBox(msg){ return '<div class="soc2-error"><b>تعذر التحميل</b><span>'+esc(msg || 'حدث خطأ غير معروف')+'</span></div>'; }
  function partialWarning(sec){
    var warnings=asArray(state.loadWarnings[sec]);
    if(!warnings.length) return '';
    return '<div class="soc2-warning soc2-partial-warning"><b>تحميل جزئي</b><span>'+warnings.map(esc).join(' — ')+'</span></div>';
  }

  function renderActiveSection(forceLoad){
    cleanupLegacyLayers();
    syncNav();
    var mount = $('#soc2SectionMount');
    if(!mount) return;
    var sec = state.activeSection || DEFAULT_SECTION;
    if(!isSuperAdmin()) { buildShell(); return; }
    if(forceLoad || !state.loaded[sec]){
      mount.innerHTML = loading('جاري تجهيز القسم...');
      loadSection(sec).then(function(){ renderActiveSection(false); }).catch(function(err){
        mount.innerHTML = renderSectionFrame(sec, errorBox(err.message));
      });
      return;
    }
    mount.innerHTML = partialWarning(sec) + renderSection(sec);
    syncNav();
    cleanupLegacyLayers();
  }

  function loadSection(sec){
    if(state.loading[sec]) return state.loading[sec];
    var p;
    if(DISABLED_SECTIONS[sec]) p = Promise.resolve();
    else if(sec === 'caseForm') p = apps({action:'getCaseFormSchemaBundle', includeInactive:true}).then(function(res){ state.data.caseForm = normalizeCaseFormData(res); state.loadWarnings.caseForm=asArray(res.warnings); ensureCaseSelection(); });
    else if(sec === 'lookups') p = apps({action:'getLookupBundle', includeInactive:true}).then(function(res){ state.data.lookups = {lists:asArray(res.lists).sort(byOrderName)}; state.loadWarnings.lookups=asArray(res.warnings); ensureLookupSelection(); });
    else if(sec === 'roles') p = apps({action:'getRolePermissionsBundle'}).then(function(res){ state.data.roles = {roles:asArray(res.roles).sort(function(a,b){return String(a.roleName||'').localeCompare(String(b.roleName||''),'ar');}), permissions:asArray(res.permissions)}; state.loadWarnings.roles=asArray(res.warnings); ensureRoleSelection(); });
    else if(sec === 'identity' || sec === 'security') p = apps({action:'getSystemSettingsBundle'}).then(function(res){ state.data.identity = {settings:asArray(res.settings).sort(byOrderName), groups:asArray(res.groups)}; state.loadWarnings.identity=state.loadWarnings.security=asArray(res.warnings); ensureSettingsSelection(); applySystemSettingsBridge(); });
    else if(sec === 'outputs') p = apps({action:'getOutputTemplateBundle', includeInactive:true}).then(function(res){ state.data.outputs = {templates:asArray(res.templates).sort(byOrderName), fields:asArray(res.fields).sort(byOrderName), caseFields:asArray(res.caseFields), lookupLists:asArray(res.lookupLists)}; state.loadWarnings.outputs=asArray(res.warnings); ensureOutputSelection(); });
    else if(sec === 'health') p = runHealthChecks();
    else if(sec === 'adminTools') p = loadAdminTools();
    else p = Promise.resolve();
    state.loading[sec] = p.then(function(){ state.loaded[sec] = true; delete state.loading[sec]; }).catch(function(err){ delete state.loading[sec]; throw err; });
    return state.loading[sec];
  }
  function reload(sec){ state.loaded[sec || state.activeSection] = false; return renderActiveSection(true); }

  function renderSection(sec){
    if(DISABLED_SECTIONS[sec]) return renderDisabledSection(sec);
    if(sec === 'caseForm') return renderCaseForm();
    if(sec === 'lookups') return renderLookups();
    if(sec === 'roles') return renderRoles();
    if(sec === 'identity') return renderIdentity();
    if(sec === 'security') return renderSecurity();
    if(sec === 'outputs') return renderOutputs();
    if(sec === 'health') return renderHealth();
    if(sec === 'adminTools') return renderAdminTools();
    return empty('قسم غير معروف');
  }
  function renderSectionFrame(sec, content){ return '<div class="soc2-section">'+content+'</div>'; }
  function renderDisabledSection(sec){
    var labels = {};
    SECTIONS.forEach(function(item){ labels[item.key] = item.label; });
    return '<div class="soc2-section">'+
      sectionHead(labels[sec] || 'قسم غير مفعل', labels[sec] || 'قسم غير مفعل', 'تم قفل هذا القسم لأنه لم يتم نقله إلى Supabase داخل هذه الحزمة.', button('فحص النظام','primary','SOC.switchSection(\'health\')'))+
      '<section class="soc2-panel"><div class="soc2-panel-head"><b>غير مفعل في هذه النسخة</b>'+badge('Supabase-only','warn')+'</div>'+
      '<p class="soc2-muted">'+esc(DISABLED_SECTIONS[sec])+'</p>'+
      '<p class="soc2-muted">لا يتم الاتصال بأي مسار قديم، ولا يتم تنفيذ حفظ أو استرجاع خارج Supabase. لتفعيل هذا القسم يجب تسليم جداول/RLS وواجهات Supabase المقابلة له أولًا.</p>'+
      '</section></div>';
  }

  /* Case form */
  function caseFormVisibleSections(){
    var d=state.data.caseForm;
    var legacyView=!!state.caseFormLegacyView;
    return d.sections.filter(function(section){
      var hasMatchingField=d.fields.some(function(field){ return String(field.sectionId)===String(section.id) && (!!field.legacy===legacyView); });
      return legacyView ? (section.legacy || hasMatchingField) : (!section.legacy && (section.active || hasMatchingField));
    }).sort(byOrderName);
  }
  function ensureCaseSelection(){
    var sections=caseFormVisibleSections();
    if(!state.selected.caseSectionId && sections[0]) state.selected.caseSectionId=sections[0].id;
    if(!findById(sections,state.selected.caseSectionId) && sections[0]) state.selected.caseSectionId=sections[0].id;
    var fields=currentCaseFields();
    if(!state.selected.caseFieldId && fields[0]) state.selected.caseFieldId=fields[0].id;
    if(!findById(fields,state.selected.caseFieldId) && fields[0]) state.selected.caseFieldId=fields[0].id;
    if(!fields.length) state.selected.caseFieldId='';
  }
  function currentCaseSection(){ return findById(caseFormVisibleSections(),state.selected.caseSectionId); }
  function currentCaseFields(){
    var legacyView=!!state.caseFormLegacyView;
    return state.data.caseForm.fields.filter(function(f){ return String(f.sectionId)===String(state.selected.caseSectionId) && (!!f.legacy===legacyView); }).sort(byOrderName);
  }
  function currentCaseField(){ return findById(currentCaseFields(),state.selected.caseFieldId); }
  function selectCaseSection(id){ state.selected.caseSectionId=id;state.selected.caseFieldId='';ensureCaseSelection();renderActiveSection(false); }
  function selectCaseField(id){ state.selected.caseFieldId=id;renderActiveSection(false); }
  function setCaseFormLegacyView(enabled){ state.caseFormLegacyView=!!enabled;state.selected.caseSectionId='';state.selected.caseFieldId='';ensureCaseSelection();renderActiveSection(false); }
  function fieldTypeLabel(type){
    var map={text:'نص',textarea:'نص طويل',number:'رقم',select:'قائمة اختيار',yes_no:'نعم/لا',region:'منطقة',date:'تاريخ',nationalId:'رقم قومي',computed:'محسوب',phone:'هاتف'};
    return map[type] || type || 'نص';
  }
  function storageModeLabel(mode){
    var map={fixed:'ثابت',dynamic:'ديناميكي',computed:'محسوب',computed_fixed:'محسوب مرتبط بعمود ثابت',legacy:'قديم محفوظ'};
    return map[String(mode || '').toLowerCase()] || mode || 'غير محدد';
  }
  function renderCaseForm(){
    var d=state.data.caseForm;ensureCaseSelection();
    var sections=caseFormVisibleSections();
    var section=currentCaseSection();
    var fields=currentCaseFields();
    var field=currentCaseField();
    var legacyView=!!state.caseFormLegacyView;
    var tabs=button('الاستمارة الحالية',legacyView?'light':'primary','SOC.setCaseFormLegacyView(false)')+button('حقول قديمة محفوظة',legacyView?'primary':'light','SOC.setCaseFormLegacyView(true)');
    var actions=tabs+button('تحديث','light','SOC.reload()');
    if(!legacyView) actions+=button('إضافة قسم','primary','SOC.openCaseSectionModal()')+button('إضافة حقل','primary','SOC.openCaseFieldModal()');
    return '<div class="soc2-section">'+
      sectionHead('',legacyView?'الحقول القديمة المحفوظة':'تهيئة استمارة الحالة',legacyView?'عرض سجلات التوافق القديمة للقراءة فقط دون حذف بياناتها.':'مصدر موحد لشكل الحقول الثابتة والديناميكية والمحسوبة في الإضافة والتعديل والعرض والطباعة.',actions)+
      '<div class="soc2-builder-grid three">'+
        '<aside class="soc2-panel"><div class="soc2-panel-head"><b>'+(legacyView?'الأقسام القديمة':'أقسام الاستمارة')+'</b><span>'+sections.length+'</span></div><div class="soc2-list">'+
          (sections.length?sections.map(function(sec,i){return '<button type="button" class="soc2-list-row '+(sec.id===state.selected.caseSectionId?'active':'')+'" onclick="SOC.selectCaseSection(\''+esc(sec.id)+'\')"><div><strong>'+esc(sec.name || sec.id)+'</strong><small>'+(legacyView?'محفوظ للتوافق':(sec.system?'قسم نظامي محمي':'قسم ديناميكي'))+'</small></div><span>'+(i+1)+'</span>'+(sec.active?badge('مفعل','ok'):badge('معطل','muted'))+'</button>';}).join(''):empty('لا توجد أقسام'))+
        '</div>'+(!legacyView?'<div class="soc2-mini-actions">'+button('↑','light','SOC.moveCaseSection(-1)')+button('↓','light','SOC.moveCaseSection(1)')+'</div>':'')+'</aside>'+ 
        '<section class="soc2-panel"><div class="soc2-panel-head"><b>حقول القسم الحالي</b><span>'+fields.length+'</span></div><div class="soc2-list">'+
          (fields.length?fields.map(function(item){var locked=item.protected || legacyView;return '<article class="soc2-item '+(item.id===state.selected.caseFieldId?'active':'')+' '+(locked?'protected':'')+'" onclick="SOC.selectCaseField(\''+esc(item.id)+'\')"><div><strong>'+esc(item.label || item.id)+'</strong><small>'+esc(fieldTypeLabel(item.type))+' · '+esc(storageModeLabel(item.storageMode))+' · '+(item.required?'مطلوب':'اختياري')+'</small></div><div class="soc2-row-actions" onclick="event.stopPropagation()">'+(legacyView?badge('قراءة فقط','muted'):(item.protected?badge('نظامي محمي','warn'):(item.active?badge('مفعل','ok'):badge('معطل','muted'))))+button(legacyView?'عرض':'تعديل','tiny','SOC.openCaseFieldModal(\''+esc(item.id)+'\')')+(!locked?button(item.active?'تعطيل':'تفعيل','tiny '+(item.active?'danger':'success'),'SOC.toggleCaseField(\''+esc(item.id)+'\','+(!item.active)+')'):'')+'</div></article>';}).join(''):empty('لا توجد حقول في هذا القسم'))+
        '</div>'+(!legacyView?'<div class="soc2-mini-actions">'+button('↑ ترتيب','light','SOC.moveCaseField(-1)')+button('↓ ترتيب','light','SOC.moveCaseField(1)')+'</div>':'')+'</section>'+ 
        '<section class="soc2-panel"><div class="soc2-panel-head"><b>خصائص الحقل</b></div>'+renderCaseFieldProps(field,section)+'</section>'+ 
      '</div>'+ 
    '</div>';
  }
  function renderCaseFieldProps(f,section){
    if(!f) return empty('اختر حقلًا لعرض خصائصه');
    var flags=[['يظهر في الإضافة',f.showAdd],['يظهر في التعديل',f.showEdit],['يظهر في العرض',f.showView],['يظهر في الطباعة',f.showPrint],['مطلوب',f.required],['محسوب',f.computed],['محمي',f.protected]];
    var condition=f.conditionalKey ? (f.conditionalKey+' = '+(f.conditionalValue || 'yes')) : 'بدون شرط';
    return '<div class="soc2-props">'+
      '<div class="soc2-prop"><span>اسم الحقل</span><b>'+esc(f.label)+'</b></div><div class="soc2-prop"><span>المفتاح المعتمد</span><b>'+esc(f.canonicalKey || f.key)+'</b></div>'+ 
      '<div class="soc2-prop"><span>نوع الحقل</span><b>'+esc(fieldTypeLabel(f.type))+'</b></div><div class="soc2-prop"><span>نوع التخزين</span><b>'+esc(storageModeLabel(f.storageMode))+'</b></div>'+ 
      '<div class="soc2-prop"><span>القسم</span><b>'+esc(section ? section.name : '')+'</b></div><div class="soc2-prop"><span>عمود التخزين</span><b>'+esc(f.storageColumn || 'لا يوجد / ديناميكي')+'</b></div>'+ 
      '<div class="soc2-prop"><span>شرط الظهور</span><b>'+esc(condition)+'</b></div></div>'+ 
      '<div class="soc2-flag-grid">'+flags.map(function(x){return '<span class="'+(x[1]?'on':'off')+'">'+esc(x[0])+' <b>'+(x[1]?'ON':'OFF')+'</b></span>';}).join('')+'</div>'+ 
      '<div class="soc2-card-actions">'+button(state.caseFormLegacyView?'عرض التعريف':'تعديل الحقل','primary','SOC.openCaseFieldModal(\''+esc(f.id)+'\')')+'</div>';
  }

  function setupCaseSchema(){ return apps({action:'setupCaseFormSchema'},120000).then(function(res){toast(res.message || 'تم تجهيز بنية الاستمارة','success');reload('caseForm');}).catch(function(err){toast(err.message,'error');}); }
  function seedCaseDefaults(){ toast('الحقول الافتراضية تُدار من Migration الإصدار v6.1.8 ولا تُنشأ من الواجهة.', 'info'); }
  function openCaseSectionModal(id){
    if(state.caseFormLegacyView){toast('الأقسام القديمة محفوظة للقراءة فقط.','info');return;}
    var section=id?findById(state.data.caseForm.sections,id):null;
    var system=!!(section && section.system);
    openModal(section?'تعديل قسم':'إضافة قسم',''+
      '<form id="soc2ModalForm" class="soc2-form">'+
        '<input type="hidden" name="sectionId" value="'+esc(section && section.id)+'">'+
        '<label>اسم القسم بالعربي<input name="name" required value="'+esc(section && section.name)+'"></label>'+ 
        '<label>اسم القسم بالإنجليزي<input name="nameEn" value="'+esc(section && section.nameEn)+'"></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="isActive" '+(!section || section.active?'checked':'')+' '+(system?'disabled':'')+'> <span>القسم مفعل'+(system?' (نظامي محمي)':'')+'</span></label>'+ 
      '</form>',[
      {label:'إلغاء',cls:'light',action:closeModal},
      {label:'حفظ',cls:'primary',action:function(){var v=formValues();return apps({action:'saveCaseFormSection',section:{sectionId:v.sectionId,name:v.name,sectionNameEn:v.nameEn,isActive:system?true:!!v.isActive}}).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('caseForm');});}}
    ]);
  }
  function openCaseFieldModal(id){
    var f=id?findById(state.data.caseForm.fields,id):null;
    var readOnly=!!state.caseFormLegacyView || !!(f && f.legacy);
    var protectedField=!!(f && f.protected);
    var sections=caseFormVisibleSections().filter(function(s){return !s.legacy;});
    var lookups=state.data.caseForm.lookupLists;
    var types=['text','textarea','number','select','yes_no','region','date','nationalId','computed','phone'];
    var conditionFields=state.data.caseForm.fields.filter(function(item){return !item.legacy && (!f || item.id!==f.id);}).sort(byOrderName);
    var disabled=readOnly?' disabled':'';
    var identityLocked=(readOnly || protectedField)?' disabled':'';
    var keyValue=f ? (f.canonicalKey || f.key) : '';
    openModal(readOnly?'عرض حقل قديم':(f?'تعديل حقل':'إضافة حقل'),''+
      '<form id="soc2ModalForm" class="soc2-form two">'+
        '<input type="hidden" name="fieldId" value="'+esc(f && f.id)+'">'+
        '<label>اسم الحقل بالعربي<input name="label" required value="'+esc(f && f.label)+'"'+disabled+'></label>'+ 
        '<label>اسم الحقل بالإنجليزي<input name="labelEn" value="'+esc(f && f.labelEn)+'"'+disabled+'></label>'+ 
        '<label>المفتاح المعتمد<input name="fieldKey" value="'+esc(keyValue)+'" placeholder="example_field"'+identityLocked+'></label>'+ 
        '<label>نوع الحقل<select name="type"'+identityLocked+'>'+types.map(function(t){return '<option value="'+t+'" '+(f&&f.type===t?'selected':'')+'>'+fieldTypeLabel(t)+'</option>';}).join('')+'</select></label>'+ 
        '<label>القسم<select name="sectionId"'+disabled+'>'+sections.map(function(sec){return '<option value="'+esc(sec.id)+'" '+((f?f.sectionId:state.selected.caseSectionId)===sec.id?'selected':'')+'>'+esc(sec.name)+'</option>';}).join('')+'</select></label>'+ 
        '<label>نوع التخزين<input value="'+esc(storageModeLabel(f ? f.storageMode : 'dynamic'))+'" disabled></label>'+ 
        '<label>عمود التخزين<input value="'+esc(f && f.storageColumn || (f ? 'لا يوجد' : 'يُحفظ ديناميكيًا'))+'" disabled></label>'+ 
        '<label>القائمة المرتبطة<select name="lookupListId"'+(readOnly||protectedField?' disabled':'')+'><option value="">بدون</option>'+lookups.map(function(l){return '<option value="'+esc(l.id)+'" '+(f&&f.lookupListId===l.id?'selected':'')+'>'+esc(l.title || l.code || l.id)+'</option>';}).join('')+'</select></label>'+ 
        '<label>شرط الظهور من حقل<select name="conditionalKey"'+(readOnly||protectedField?' disabled':'')+'><option value="">بدون شرط</option>'+conditionFields.map(function(item){var key=item.canonicalKey || item.key;return '<option value="'+esc(key)+'" '+(f&&f.conditionalKey===key?'selected':'')+'>'+esc(item.label)+' ('+esc(key)+')</option>';}).join('')+'</select></label>'+ 
        '<label>قيمة الشرط<input name="conditionalValue" value="'+esc(f && f.conditionalValue)+'" placeholder="yes أو married"'+(readOnly||protectedField?' disabled':'')+'></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="isRequired" '+(f&&f.required?'checked':'')+disabled+'> <span>مطلوب</span></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="showInAdd" '+(!f||f.showAdd?'checked':'')+disabled+'> <span>يظهر في الإضافة</span></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="showInEdit" '+(!f||f.showEdit?'checked':'')+disabled+'> <span>يظهر في التعديل</span></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="showInView" '+(!f||f.showView?'checked':'')+disabled+'> <span>يظهر في العرض</span></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="showInPrint" '+(!f||f.showPrint?'checked':'')+disabled+'> <span>يظهر في الطباعة</span></label>'+ 
        '<label class="soc2-check"><input type="checkbox" name="isActive" '+(!f||f.active?'checked':'')+' '+((readOnly||protectedField)?'disabled':'')+'> <span>مفعل'+(protectedField?' (نظامي محمي)':'')+'</span></label>'+ 
        '<label class="soc2-full">ملاحظات<textarea name="notes"'+disabled+'>'+esc(f && f.notes)+'</textarea></label>'+ 
      '</form>',readOnly?[{label:'إغلاق',cls:'light',action:closeModal}]:[
      {label:'إلغاء',cls:'light',action:closeModal},
      {label:'حفظ',cls:'primary',action:function(){var v=formValues();var type=protectedField?(f.type || 'text'):(v.type || 'text');return apps({action:'saveCaseField',field:{fieldId:v.fieldId,fieldKey:protectedField?(f.canonicalKey || f.key):v.fieldKey,sectionId:v.sectionId,fieldLabelAr:v.label,fieldLabelEn:v.labelEn,fieldType:type,sheetColumn:protectedField?f.sheetColumn:(v.fieldKey || v.label),lookupListId:v.lookupListId,isRequired:!!v.isRequired,showInAdd:!!v.showInAdd,showInEdit:!!v.showInEdit,showInView:!!v.showInView,showInPrint:!!v.showInPrint,isActive:protectedField?true:!!v.isActive,isComputed:protectedField?f.computed:type==='computed',conditionalKey:v.conditionalKey,conditionalValue:v.conditionalValue,conditionalMatch:f&&f.conditionalMatch,notes:v.notes}}).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('caseForm');});}}
    ]);
  }
  function toggleCaseField(id,active){
    var f=findById(state.data.caseForm.fields,id);
    if(state.caseFormLegacyView || (f && f.legacy)){toast('الحقول القديمة محفوظة للقراءة فقط.','error');return Promise.resolve();}
    if(f && !active && (f.protected || String(f.key || '').toLowerCase()==='name')){toast('لا يمكن تعطيل الحقول النظامية أو حقل الاسم.','error');return Promise.resolve();}
    return apps({action:'toggleCaseField',fieldId:id,isActive:!!active}).then(function(res){toast(res.message || 'تم تحديث الحقل','success');reload('caseForm');}).catch(function(err){toast(err.message,'error');});
  }
  function moveInList(list,currentId,delta){var i=list.findIndex(function(x){return x.id===currentId;});if(i<0)return null;var j=i+delta;if(j<0||j>=list.length)return null;var copy=list.slice();var t=copy[i];copy[i]=copy[j];copy[j]=t;return copy;}
  function moveCaseSection(delta){if(state.caseFormLegacyView)return;var list=moveInList(caseFormVisibleSections(),state.selected.caseSectionId,delta);if(!list)return;return apps({action:'reorderCaseFormSections',orderedSectionIds:list.map(function(x){return x.id;})}).then(function(){reload('caseForm');});}
  function moveCaseField(delta){if(state.caseFormLegacyView)return;var list=moveInList(currentCaseFields(),state.selected.caseFieldId,delta);if(!list)return;return apps({action:'reorderCaseFields',sectionId:state.selected.caseSectionId,orderedFieldIds:list.map(function(x){return x.id;})}).then(function(){reload('caseForm');});}

  /* Lookups */
  function ensureLookupSelection(){ var lists=state.data.lookups.lists; if(!state.selected.lookupListId && lists[0]) state.selected.lookupListId=lists[0].id; if(!findById(lists,state.selected.lookupListId)&&lists[0]) state.selected.lookupListId=lists[0].id; var list=currentLookupList(); var opts=asArray(list&&list.options).sort(byOrderName); if(!state.selected.lookupOptionId && opts[0]) state.selected.lookupOptionId=opts[0].id; if(!opts.find(function(o){return o.id===state.selected.lookupOptionId;}) && opts[0]) state.selected.lookupOptionId=opts[0].id; }
  function currentLookupList(){ return findById(state.data.lookups.lists, state.selected.lookupListId); }
  function selectLookupList(id){ state.selected.lookupListId=id; state.selected.lookupOptionId=''; ensureLookupSelection(); renderActiveSection(false); }
  function selectLookupOption(id){ state.selected.lookupOptionId=id; renderActiveSection(false); }
  function renderLookups(){
    ensureLookupSelection(); var lists=state.data.lookups.lists; var list=currentLookupList(); var opts=asArray(list && list.options).sort(byOrderName);
    var actions=button('تحديث','light','SOC.reload()')+button('إضافة اختيار','primary','SOC.openLookupOptionModal()');
    return '<div class="soc2-section">'+sectionHead('تهيئة القوائم','تهيئة القوائم','إدارة اختيارات الحقول داخل الاستمارة مع معاينة حقيقية للاختيارات المفعلة.',actions)+
      '<div class="soc2-builder-grid three lookup">'+
        '<aside class="soc2-panel"><div class="soc2-panel-head"><b>القوائم</b><span>'+lists.length+'</span></div><div class="soc2-list">'+(lists.length?lists.map(function(l){return '<button type="button" class="soc2-list-row '+(l.id===state.selected.lookupListId?'active':'')+'" onclick="SOC.selectLookupList(\''+esc(l.id)+'\')"><div><strong>'+esc(l.title||l.id)+'</strong><small>'+esc(l.category||l.field||'قائمة اختيار')+'</small></div>'+(l.active?badge('مفعلة','ok'):badge('معطلة','muted'))+'</button>';}).join(''):empty('لا توجد قوائم'))+'</div></aside>'+ 
        '<section class="soc2-panel"><div class="soc2-panel-head"><b>اختيارات القائمة</b><span>'+opts.length+'</span></div><div class="soc2-list">'+(opts.length?opts.map(function(o){return '<article class="soc2-item '+(o.id===state.selected.lookupOptionId?'active':'')+'" onclick="SOC.selectLookupOption(\''+esc(o.id)+'\')"><div><strong>'+esc(o.label||o.value)+'</strong><small>'+esc(o.value||o.key)+' '+(o.isDefault?'· افتراضي':'')+'</small></div><div class="soc2-row-actions" onclick="event.stopPropagation()">'+(o.locked?badge('محمي','warn'):(o.active?badge('مفعل','ok'):badge('معطل','muted')))+button('تعديل','tiny','SOC.openLookupOptionModal(\''+esc(o.id)+'\')')+button(o.active?'تعطيل':'تفعيل','tiny '+(o.active?'danger':'success'),'SOC.toggleLookupOption(\''+esc(o.id)+'\','+(!o.active)+')')+'</div></article>';}).join(''):empty('لا توجد اختيارات'))+'</div><div class="soc2-mini-actions">'+button('↑ ترتيب','light','SOC.moveLookupOption(-1)')+button('↓ ترتيب','light','SOC.moveLookupOption(1)')+'</div></section>'+ 
        '<section class="soc2-panel"><div class="soc2-panel-head"><b>معاينة القائمة</b></div>'+(list?'<div class="soc2-preview"><label>'+esc(list.title||'قائمة')+'<select>'+opts.filter(function(o){return o.active;}).map(function(o){return '<option>'+esc(o.label||o.value)+'</option>';}).join('')+'</select></label><p>'+esc(list.description||'تظهر هنا الاختيارات المفعلة فقط كما ستظهر داخل الاستمارة.')+'</p></div>':empty('اختر قائمة'))+'</section>'+ 
      '</div></div>';
  }
  function setupLookupSchema(){ return apps({action:'setupLookupSchema'}, 120000).then(function(res){ toast(res.message || 'تم تجهيز بنية القوائم', 'success'); reload('lookups'); }).catch(function(err){ toast(err.message, 'error'); }); }
  function seedLookupDefaults(){ confirmAction('استكمال القوائم الافتراضية؟','سيتم إضافة القوائم والاختيارات الناقصة فقط.',function(){ return apps({action:'seedDefaultLookupLists'}).then(function(res){toast(res.message||'تم الاستكمال','success'); reload('lookups');}); }); }
  function currentLookupOption(id){ var list=currentLookupList(); return asArray(list&&list.options).find(function(o){return o.id===id;}) || null; }
  function openLookupOptionModal(id){ var list=currentLookupList(); if(!list) return toast('اختر قائمة أولًا','warning'); var o=id?currentLookupOption(id):null;
    openModal(o?'تعديل اختيار':'إضافة اختيار','<form id="soc2ModalForm" class="soc2-form"><input type="hidden" name="id" value="'+esc(o&&o.id)+'"><label>اسم الاختيار<input name="label" required value="'+esc(o&&o.label)+'"></label><label>القيمة<input name="value" value="'+esc(o&&o.value)+'"></label><label>كود داخلي اختياري<input name="key" value="'+esc(o&&o.key)+'"></label><label class="soc2-check"><input type="checkbox" name="isDefault" '+(o&&o.isDefault?'checked':'')+'> <span>اختيار افتراضي</span></label><label class="soc2-check"><input type="checkbox" name="isActive" '+(!o||o.active?'checked':'')+' '+(o&&o.locked?'disabled':'')+'> <span>مفعل</span></label><label>ملاحظات<textarea name="notes">'+esc(o&&o.notes)+'</textarea></label></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ',cls:'primary',action:function(){var v=formValues();return apps({action:o?'updateLookupOption':'saveLookupOption', option:{id:v.id, listId:list.id, label:v.label, value:v.value||v.label, key:v.key, isDefault:!!v.isDefault, isActive:!!v.isActive || (o&&o.locked), notes:v.notes}}).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('lookups');});}}
    ]);
  }
  function toggleLookupOption(id, active){ return apps({action:'toggleLookupOption', optionId:id, isActive:!!active}).then(function(res){toast(res.message||'تم التحديث','success');reload('lookups');}).catch(function(err){toast(err.message,'error');}); }
  function moveLookupOption(delta){ var list=currentLookupList(); if(!list) return; var opts=asArray(list.options).sort(byOrderName); var id=state.selected.lookupOptionId || (opts[0]&&opts[0].id); var ordered=moveInList(opts,id,delta); if(!ordered) return toast('لا يمكن تغيير الترتيب في هذا الاتجاه','warning'); return apps({action:'reorderLookupOptions', listId:list.id, orderedOptionIds:ordered.map(function(x){return x.id;})}).then(function(res){toast(res.message||'تم حفظ الترتيب','success'); reload('lookups');}); }

  /* Roles */
  function ensureRoleSelection(){ var roles=state.data.roles.roles; if(!state.selected.roleCode && roles[0]) state.selected.roleCode=roles[0].roleCode; if(!roles.find(function(r){return r.roleCode===state.selected.roleCode;})&&roles[0]) state.selected.roleCode=roles[0].roleCode; }
  function currentRoleDef(){ return state.data.roles.roles.find(function(r){return r.roleCode===state.selected.roleCode;}) || null; }
  function selectRole(code){ state.selected.roleCode=code; renderActiveSection(false); }
  function splitPipe(v){ v=String(v||''); if(v.toUpperCase()==='ALL') return 'ALL'; var m={}; v.split(/[|,،;؛\n]+/).forEach(function(x){x=String(x||'').trim(); if(x)m[x]=true;}); return m; }
  function permState(role, key){ var deny=splitPipe(role.forceDenyPermissions), conf=splitPipe(role.configurablePermissions), def=splitPipe(role.defaultPermissions); if(deny!=='ALL' && deny[key]) return 'deny'; if(def==='ALL'||def[key]) return 'default'; if(conf==='ALL'||conf[key]) return 'config'; return 'deny'; }
  function renderRoles(){ ensureRoleSelection(); var roles=state.data.roles.roles; var perms=state.data.roles.permissions; var role=currentRoleDef(); var groups={}; perms.forEach(function(p){ (groups[p.group]||(groups[p.group]=[])).push(p); }); var actions=button('تحديث','light','SOC.reload()')+button('تعديل الدور','primary','SOC.openRoleModal()');
    return '<div class="soc2-section">'+sectionHead('الأدوار والصلاحيات','تهيئة الأدوار والصلاحيات','إدارة سقف صلاحيات كل دور بثلاث حالات: ممنوع، اختياري، افتراضي.',actions)+
      '<div class="soc2-builder-grid roles">'+
        '<aside class="soc2-panel"><div class="soc2-panel-head"><b>الأدوار</b><span>'+roles.length+'</span></div><div class="soc2-list">'+(roles.length?roles.map(function(r){return '<button type="button" class="soc2-list-row '+(r.roleCode===state.selected.roleCode?'active':'')+'" onclick="SOC.selectRole(\''+esc(r.roleCode)+'\')"><div><strong>'+esc(r.roleName||r.roleCode)+'</strong><small>'+esc(r.scopeType||'global')+'</small></div>'+(r.active?badge('مفعل','ok'):badge('معطل','muted'))+'</button>';}).join(''):empty('لا توجد أدوار'))+'</div></aside>'+ 
        '<section class="soc2-panel wide"><div class="soc2-panel-head"><b>'+(role?esc(role.roleName):'تفاصيل الدور')+'</b>'+(role&&role.isSystemRole?badge('نظامي','warn'):'')+'</div>'+(role?renderRoleDetails(role,groups):empty('اختر دورًا'))+'</section>'+ 
      '</div></div>';
  }
  function renderRoleDetails(role, groups){ return '<div class="soc2-role-summary"><div><span>الكود</span><b>'+esc(role.roleCode)+'</b></div><div><span>النطاق</span><b>'+esc(role.scopeType||'global')+'</b></div><div><span>الحالة</span><b>'+(role.active?'مفعل':'معطل')+'</b></div></div><p class="soc2-muted">'+esc(role.description||'لا يوجد وصف')+'</p><div class="soc2-perm-groups">'+Object.keys(groups).map(function(g){return '<section><h4>'+esc(g)+'</h4><div class="soc2-perm-grid">'+groups[g].map(function(p){var st=permState(role,p.key);return '<div class="soc2-perm '+st+'"><span>'+esc(p.label)+'</span><b>'+(st==='default'?'افتراضي':st==='config'?'اختياري':'ممنوع')+'</b></div>';}).join('')+'</div></section>';}).join('')+'</div><div class="soc2-card-actions">'+button('تعديل الدور','primary','SOC.openRoleModal(\''+esc(role.roleCode)+'\')')+(role.roleCode==='super_admin'?'':button(role.active?'تعطيل الدور':'تفعيل الدور','danger','SOC.toggleRole(\''+esc(role.roleCode)+'\','+(!role.active)+')'))+'</div>'; }
  function seedRoleDefaults(){ confirmAction('استكمال الأدوار الافتراضية؟','سيتم إضافة الأدوار الافتراضية الناقصة فقط.',function(){return apps({action:'seedDefaultRoleDefinitions'}).then(function(res){toast(res.message||'تم الاستكمال','success');reload('roles');});}); }
  function openRoleModal(code){ var role=code?state.data.roles.roles.find(function(r){return r.roleCode===code;}):currentRoleDef(); if(!role) return; var perms=state.data.roles.permissions; var isSuper=role.roleCode==='super_admin'; var groupHtml=''; var grouped={}; perms.forEach(function(p){(grouped[p.group]||(grouped[p.group]=[])).push(p);}); Object.keys(grouped).forEach(function(g){ groupHtml += '<section class="soc2-form-perm-group"><h4>'+esc(g)+'</h4>'+grouped[g].map(function(p){var st=permState(role,p.key);return '<label><span>'+esc(p.label)+'</span><select name="perm__'+esc(p.key)+'" '+(isSuper?'disabled':'')+'><option value="deny" '+(st==='deny'?'selected':'')+'>ممنوع</option><option value="config" '+(st==='config'?'selected':'')+'>اختياري</option><option value="default" '+(st==='default'?'selected':'')+'>افتراضي</option></select></label>';}).join('')+'</section>'; });
    openModal('تعديل الدور','<form id="soc2ModalForm" class="soc2-form two"><label>كود الدور<input name="roleCode" required value="'+esc(role.roleCode)+'" '+(role.isSystemRole?'readonly':'')+'></label><label>اسم الدور<input name="roleName" required value="'+esc(role.roleName)+'"></label><label>النطاق<select name="scopeType"><option value="global" '+((role.scopeType||'global')==='global'?'selected':'')+'>عام</option><option value="region" '+(role.scopeType==='region'?'selected':'')+'>حسب المنطقة</option></select></label><label class="soc2-check"><input type="checkbox" name="active" '+(role.active?'checked':'')+' '+(isSuper?'disabled':'')+'> <span>مفعل</span></label><label class="soc2-full">الوصف<textarea name="description">'+esc(role.description)+'</textarea></label><div class="soc2-full soc2-form-perms">'+groupHtml+'</div></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ',cls:'primary',action:function(){var v=formValues(); var deny=[],conf=[],def=[]; perms.forEach(function(p){var st=v['perm__'+p.key] || (isSuper?'default':'deny'); if(st==='default'){def.push(p.key);conf.push(p.key);} else if(st==='config') conf.push(p.key); else deny.push(p.key);}); return apps({action:'saveRoleDefinition', role:{roleCode:v.roleCode, originalCode:role.roleCode, roleName:v.roleName, active:isSuper?true:!!v.active, scopeType:v.scopeType, forceDenyPermissions:isSuper?'':deny.join('|'), configurablePermissions:isSuper?'ALL':conf.join('|'), defaultPermissions:isSuper?'ALL':def.join('|'), description:v.description}}).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('roles');});}}
    ]);
  }
  function toggleRole(code, active){ return apps({action:'toggleRoleDefinition', roleCode:code, active:!!active}).then(function(res){toast(res.message||'تم التحديث','success');reload('roles');}).catch(function(err){toast(err.message,'error');}); }

  /* Identity + security */
  function groupLabel(g){ return {identity:'الهوية والنسخة',design:'التصميم',texts:'النصوص',maintenance:'وضع الصيانة',security:'الحماية'}[g] || g || 'إعدادات'; }
  function identityTabs(){ return [
    {key:'identityCard', label:'بطاقة تعريف المنظومة', count:2},
    {key:'miniHeader', label:'الهيدر المصغر', count:2},
    {key:'loginScreen', label:'شاشة الدخول', count:2},
    {key:'other', label:'أخرى', count:3}
  ]; }
  function ensureSettingsSelection(){
    var allowed = identityTabs().map(function(x){return x.key;});
    if(!state.selected.settingsGroup || allowed.indexOf(state.selected.settingsGroup) < 0) state.selected.settingsGroup = 'identityCard';
  }
  function settingsByGroup(g){ return state.data.identity.settings.filter(function(s){return s.group===g;}); }
  function selectSettingsGroup(g){ state.selected.settingsGroup=g; renderActiveSection(false); }
  function findSetting(key){ return state.data.identity.settings.find(function(s){return s.key===key;}) || null; }
  function settingVal(key, fallback){ var s=findSetting(key); return s ? s.value : fallback; }
  function settingCanEdit(key){ var s=findSetting(key); return !s || !!s.editable; }
  function legacySetting(key, fallback){
    return safe(function(){ if(typeof window.getSetting === 'function') return window.getSetting(key, fallback); }, undefined) ??
      safe(function(){ if(typeof getSetting === 'function') return getSetting(key, fallback); }, undefined) ??
      safe(function(){ return window.__AZKAR_SETTINGS__ && window.__AZKAR_SETTINGS__[key]; }, undefined) ??
      safe(function(){ return window.appSettings && window.appSettings[key]; }, undefined) ?? fallback;
  }
  function compactEnabledValue(){ return legacySetting('compactHeaderEnabled', safe(function(){return localStorage.getItem('azkar.compactHeaderEnabled');}, 'TRUE') || 'TRUE'); }
  function compactTitleValue(){ return settingVal('identity.shortName', legacySetting('compactHeaderTitle','صناع الحياة') || 'صناع الحياة'); }
  function secondaryColorValue(){ return legacySetting('secondaryColor', '#2563eb') || '#2563eb'; }
  function primaryColorValue(){ return settingVal('design.accentColor', legacySetting('primaryColor','#0f766e') || '#0f766e'); }
  function renderIdentity(){
    ensureSettingsSelection();
    var active = state.selected.settingsGroup;
    var actions = button('تحديث','light','SOC.reload()');
    return '<div class="soc2-section soc2-identity-section">'+
      sectionHead('', 'الهوية والنسخة والتصميم', 'إدارة هوية المنظومة ومعاينات التصميم بدون خلط إعدادات الحماية أو تشغيل الصيانة.', actions)+
      '<div class="soc2-builder-grid identity soc2-identity-grid"><aside class="soc2-panel"><div class="soc2-panel-head"><b>المجموعات</b></div><div class="soc2-list">'+
        identityTabs().map(function(t){return '<button type="button" class="soc2-list-row '+(active===t.key?'active':'')+'" onclick="SOC.selectSettingsGroup(\''+esc(t.key)+'\')"><strong>'+esc(t.label)+'</strong><span>'+t.count+'</span></button>';}).join('')+
      '</div></aside><section class="soc2-panel wide soc2-identity-workspace">'+renderIdentityPane(active)+'</section></div></div>';
  }
  function renderIdentityPane(active){
    if(active === 'miniHeader') return renderMiniHeaderPane();
    if(active === 'loginScreen') return renderLoginScreenPane();
    if(active === 'other') return renderOtherIdentityPane();
    return renderSystemIdentityCardPane();
  }
  function textInput(name, label, value, help, type){
    return '<label class="soc2-field"><span>'+esc(label)+'</span><input name="'+esc(name)+'" type="'+(type||'text')+'" value="'+esc(value)+'" oninput="SOC.updateIdentityPreviews()"></label>'+(help?'<p class="soc2-field-help">'+esc(help)+'</p>':'');
  }
  function textArea(name, label, value, help){
    return '<label class="soc2-field"><span>'+esc(label)+'</span><textarea name="'+esc(name)+'" oninput="SOC.updateIdentityPreviews()">'+esc(value)+'</textarea></label>'+(help?'<p class="soc2-field-help">'+esc(help)+'</p>':'');
  }
  function renderSystemIdentityCardPane(){
    var title = settingVal('identity.systemName','منظومة حالات صناع الحياة أبو المطامير');
    var subtitle = settingVal('texts.loginSubtitle', legacySetting('appSubtitle','نظام متكامل لإدارة وتتبع الحالات الاجتماعية'));
    return '<form id="soc2IdentityCardForm" class="soc2-identity-pane" onsubmit="return SOC.saveIdentityCard()">'+
      '<div class="soc2-pane-head"><div><h3>بطاقة تعريف المنظومة</h3><p>البيانات الأساسية التي تظهر في بطاقة هوية النظام ومعاينات الواجهة.</p></div>'+badge('معاينة مباشرة','ok')+'</div>'+ 
      textInput('systemName','اسم المنظومة', title, '')+
      textArea('subtitle','النص أسفل العنوان', subtitle, '')+
      renderSystemIdentityPreview(title, subtitle)+
      '<div class="soc2-card-actions"><button type="submit" class="soc2-btn primary">حفظ بطاقة التعريف</button></div></form>';
  }
  function renderSystemIdentityPreview(title, subtitle){
    return '<section class="soc2-live-preview-block"><h4>المعاينة</h4><div id="soc2SystemIdentityPreview" class="soc2-system-identity-preview" style="--p:'+esc(primaryColorValue())+';--s:'+esc(secondaryColorValue())+'"><b>'+esc(title)+'</b><span>'+esc(subtitle)+'</span></div></section>';
  }
  function renderMiniHeaderPane(){
    var enabled = bool(compactEnabledValue());
    var title = compactTitleValue();
    return '<form id="soc2MiniHeaderForm" class="soc2-identity-pane" onsubmit="return SOC.saveMiniHeaderSettings()">'+
      '<div class="soc2-pane-head"><div><h3>الهيدر المصغر</h3><p>إعدادات الكبسولة الزجاجية والعنوان الوسطي عند النزول في الصفحة.</p></div>'+badge(enabled?'مفعل':'غير مفعل', enabled?'ok':'muted')+'</div>'+ 
      '<label class="soc2-toggle-row"><span>تفعيل الكبسولة الزجاجية المصغرة</span><input name="compactEnabled" type="checkbox" '+(enabled?'checked':'')+' onchange="SOC.updateIdentityPreviews()"></label>'+ 
      textInput('compactTitle','العنوان الوسطي في الهيدر المصغر', title, 'يظهر في منتصف الشريط عند السكورول.')+
      '<section class="soc2-live-preview-block"><h4>معاينة الهيدر المصغر</h4><div id="soc2MiniHeaderPreview" class="soc2-mini-header-preview '+(enabled?'glass':'flat')+'"><span>'+esc(title)+'</span></div></section>'+ 
      '<div class="soc2-card-actions"><button type="submit" class="soc2-btn primary">حفظ إعدادات الهيدر</button></div></form>';
  }
  function renderLoginScreenPane(){
    var title = settingVal('texts.loginTitle', settingVal('identity.systemName','منظومة حالات صناع الحياة أبو المطامير'));
    var subtitle = settingVal('texts.loginSubtitle', legacySetting('appSubtitle','نظام متكامل لإدارة وتتبع الحالات الاجتماعية'));
    return '<form id="soc2LoginScreenForm" class="soc2-identity-pane" onsubmit="return SOC.saveLoginScreenSettings()">'+
      '<div class="soc2-pane-head"><div><h3>شاشة الدخول</h3><p>عنوان ووصف شاشة الدخول مع معاينة فورية قبل الحفظ.</p></div>'+badge('Login','ok')+'</div>'+ 
      textInput('loginTitle','عنوان شاشة الدخول', title, '')+
      textArea('loginSubtitle','وصف شاشة الدخول', subtitle, '')+
      '<section class="soc2-live-preview-block"><h4>معاينة شاشة الدخول</h4><div id="soc2LoginPreview" class="soc2-login-preview"><b>'+esc(title)+'</b><span>'+esc(subtitle)+'</span></div></section>'+ 
      '<div class="soc2-card-actions"><button type="submit" class="soc2-btn primary">حفظ شاشة الدخول</button></div></form>';
  }
  function renderOtherIdentityPane(){
    var version = String(CONFIG.appVersion || 'v6.2.18');
    var maintenanceTitle = settingVal('texts.maintenanceTitle','المنظومة في وضع الصيانة');
    var accessDenied = settingVal('texts.accessDenied','ليس لديك صلاحية لتنفيذ هذا الإجراء');
    var accessEditable = settingCanEdit('texts.accessDenied');
    return '<form id="soc2OtherIdentityForm" class="soc2-identity-pane" onsubmit="return SOC.saveOtherIdentitySettings()">'+
      '<div class="soc2-pane-head"><div><h3>أخرى</h3><p>رقم الإصدار والنصوص العامة فقط. تشغيل الصيانة نفسه موجود في قسم حماية وضع المطور.</p></div>'+badge('نصوص عامة','muted')+'</div>'+ 
      '<label class="soc2-field"><span>رقم الإصدار التنفيذي</span><input name="versionLabel" type="text" value="'+esc(version)+'" readonly aria-readonly="true"></label><p class="soc2-field-help">ثابت داخل البناء الحالي ولا يمكن تغييره من الإعدادات.</p>'+
      textInput('maintenanceTitle','عنوان الصيانة', maintenanceTitle, '')+
      textArea('accessDenied','رسالة رفض الوصول', accessDenied, accessEditable?'':'هذا الحقل مقفل في SystemSettings الحالي؛ سيتم حفظه في إعدادات الواجهة إن سمح الربط العام.')+
      '<section class="soc2-live-preview-block"><h4>معاينة النصوص</h4><div id="soc2OtherPreview" class="soc2-other-preview"><b>الإصدار: '+esc(version)+'</b><span>'+esc(maintenanceTitle)+'</span><small>'+esc(accessDenied)+'</small></div></section>'+ 
      '<div class="soc2-card-actions"><button type="submit" class="soc2-btn primary">حفظ الإعدادات</button></div></form>';
  }
  function updateIdentityPreviews(){
    var f = $('#soc2IdentityCardForm');
    if(f){ var t=f.elements.systemName.value||''; var sub=f.elements.subtitle.value||''; var p=$('#soc2SystemIdentityPreview'); if(p){ var b=p.querySelector('b'), sp=p.querySelector('span'); if(b)b.textContent=t; if(sp)sp.textContent=sub; } }
    f = $('#soc2MiniHeaderForm');
    if(f){ var en=!!f.elements.compactEnabled.checked; var mt=f.elements.compactTitle.value||''; var mp=$('#soc2MiniHeaderPreview'); if(mp){ mp.classList.toggle('glass', en); mp.classList.toggle('flat', !en); var ms=mp.querySelector('span'); if(ms)ms.textContent=mt; } }
    f = $('#soc2LoginScreenForm');
    if(f){ var lt=f.elements.loginTitle.value||''; var ls=f.elements.loginSubtitle.value||''; var lp=$('#soc2LoginPreview'); if(lp){ var lb=lp.querySelector('b'), lsp=lp.querySelector('span'); if(lb)lb.textContent=lt; if(lsp)lsp.textContent=ls; } }
    f = $('#soc2OtherIdentityForm');
    if(f){ var ov=f.elements.versionLabel.value||''; var om=f.elements.maintenanceTitle.value||''; var oa=f.elements.accessDenied.value||''; var op=$('#soc2OtherPreview'); if(op){ var ob=op.querySelector('b'), os=op.querySelector('span'), osm=op.querySelector('small'); if(ob)ob.textContent='الإصدار: '+ov; if(os)os.textContent=om; if(osm)osm.textContent=oa; } }
  }
  function updateLegacyLocalSettings(map){
    map = map || {};
    safe(function(){ window.__AZKAR_SETTINGS__ = Object.assign(window.__AZKAR_SETTINGS__ || {}, map); });
    safe(function(){ window.appSettings = Object.assign(window.appSettings || {}, map); });
    safe(function(){ appSettings = Object.assign(appSettings || {}, map); });
    if(map.compactHeaderEnabled !== undefined) safe(function(){ localStorage.setItem('azkar.compactHeaderEnabled', map.compactHeaderEnabled); });
    if(map.compactHeaderTitle !== undefined) safe(function(){ localStorage.setItem('azkar.compactHeaderTitle', map.compactHeaderTitle); });
  }
  function saveSystemSettingsBatch(changes){
    changes = (changes || []).filter(function(x){ return x && x.key && settingCanEdit(x.key); });
    if(!changes.length) return Promise.resolve({success:true, message:'لا توجد إعدادات نظام قابلة للحفظ'});
    return apps({action:'saveSystemSettings', settings:changes}, 90000);
  }
  function saveLegacySettings(map){
    map = map || {};
    updateLegacyLocalSettings(map);
    return apps({action:'updateSettings', settings:map}, 90000).catch(function(err){ console.warn('SOC legacy settings sync failed:', err); return {success:false, message:err.message}; });
  }
  function commitIdentitySettings(systemChanges, legacyMap, message){
    var localMap = {};
    (systemChanges||[]).forEach(function(c){ localMap[c.key]=c.value; updateLocalSetting(c.key, c.value); });
    return Promise.all([saveSystemSettingsBatch(systemChanges), saveLegacySettings(legacyMap || {})]).then(function(){
      mergeSettingsMap(localMap);
      updateLegacyLocalSettings(legacyMap || {});
      if(legacyMap && legacyMap.appVersion){
        try{ localStorage.removeItem('sona3.runtime.version'); }catch(_){}
        safe(function(){ if(window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply) window.SONA3_VERSION_SYNC.apply(legacyMap.appVersion,{persist:true,source:'soc-save'}); });
      }
      applySystemSettingsBridge();
      updateIdentityPreviews();
      safe(function(){ if(window.AzkarLiveSettingsSync && typeof window.AzkarLiveSettingsSync.refresh === 'function') window.AzkarLiveSettingsSync.refresh('soc-identity-save'); });
      toast(message || 'تم حفظ الإعدادات', 'success');
      return false;
    }).catch(function(err){ toast(err.message || 'تعذر الحفظ', 'error'); return false; });
  }
  function saveIdentityCard(){
    var f=$('#soc2IdentityCardForm'); if(!f) return false;
    var systemName=(f.elements.systemName.value||'').trim(); var subtitle=(f.elements.subtitle.value||'').trim();
    if(!systemName){ toast('اسم المنظومة مطلوب','warning'); return false; }
    return commitIdentitySettings([
      {key:'identity.systemName', value:systemName},
      {key:'texts.loginSubtitle', value:subtitle}
    ], {appName:systemName, appSubtitle:subtitle}, 'تم حفظ بطاقة تعريف المنظومة');
  }
  function saveMiniHeaderSettings(){
    var f=$('#soc2MiniHeaderForm'); if(!f) return false;
    var enabled=f.elements.compactEnabled.checked?'TRUE':'FALSE'; var title=(f.elements.compactTitle.value||'صناع الحياة').trim()||'صناع الحياة';
    return commitIdentitySettings([{key:'identity.shortName', value:title}], {compactHeaderEnabled:enabled, compactHeaderTitle:title}, 'تم حفظ إعدادات الهيدر المصغر');
  }
  function saveLoginScreenSettings(){
    var f=$('#soc2LoginScreenForm'); if(!f) return false;
    var title=(f.elements.loginTitle.value||'').trim(); var subtitle=(f.elements.loginSubtitle.value||'').trim();
    if(!title){ toast('عنوان شاشة الدخول مطلوب','warning'); return false; }
    return commitIdentitySettings([
      {key:'texts.loginTitle', value:title},
      {key:'texts.loginSubtitle', value:subtitle}
    ], {appName:title, appSubtitle:subtitle}, 'تم حفظ شاشة الدخول');
  }
  function saveOtherIdentitySettings(){
    var f=$('#soc2OtherIdentityForm'); if(!f) return false;
    var maintenanceTitle=(f.elements.maintenanceTitle.value||'').trim(); var accessDenied=(f.elements.accessDenied.value||'').trim();
    return commitIdentitySettings([
      {key:'texts.maintenanceTitle', value:maintenanceTitle},
      {key:'texts.accessDenied', value:accessDenied}
    ], {maintenanceTitle:maintenanceTitle, accessDenied:accessDenied}, 'تم حفظ النصوص العامة');
  }
  function renderSettingCard(s){ return '<article class="soc2-setting-card"><div><span>'+esc(groupLabel(s.group))+'</span><h4>'+esc(s.label||s.key)+'</h4><p>'+esc(formatSettingValue(s))+'</p></div><div>'+(s.editable?badge('قابل للتعديل','ok'):badge('مغلق','muted'))+button('تعديل','tiny primary','SOC.openSettingModal(\''+esc(s.key)+'\')', s.editable?'':'disabled')+'</div></article>'; }
  function formatSettingValue(s){ if(s.type==='boolean') return bool(s.value)?'مفعل':'غير مفعل'; return String(s.value||'') || '—'; }
  function setupSystemSettingsSchema(){ return apps({action:'setupSystemSettingsSchema'}, 120000).then(function(res){ toast(res.message || 'تم تجهيز إعدادات النظام', 'success'); reload('identity'); state.loaded.security=false; setTimeout(function(){ ensureSystemSettingsLoaded().then(applySystemSettingsBridge).catch(function(){}); }, 700); }).catch(function(err){ toast(err.message, 'error'); }); }
  function seedSystemSettings(){ confirmAction('استعادة الإعدادات الافتراضية؟','سيتم إضافة الإعدادات الناقصة فقط بدون حذف أي بيانات.',function(){return apps({action:'seedDefaultSystemSettings'}).then(function(res){toast(res.message||'تم الاستكمال','success');reload('identity');state.loaded.security=false; setTimeout(function(){ ensureSystemSettingsLoaded().then(applySystemSettingsBridge).catch(function(){}); }, 700);});}); }
  function openSettingModal(key){ var s=findSetting(key); if(!s || !s.editable) return; var input=''; var val=esc(s.value); if(s.type==='textarea') input='<textarea name="value">'+val+'</textarea>'; else if(s.type==='boolean') input='<select name="value"><option value="TRUE" '+(bool(s.value)?'selected':'')+'>مفعل</option><option value="FALSE" '+(!bool(s.value)?'selected':'')+'>غير مفعل</option></select>'; else if(s.options){ var opts=String(s.options).split(/[|,،;؛\n]+/).filter(Boolean); input='<select name="value">'+opts.map(function(o){return '<option value="'+esc(o)+'" '+(String(s.value)===o?'selected':'')+'>'+esc(o)+'</option>';}).join('')+'</select>'; } else input='<input name="value" type="'+(s.type==='number'?'number':s.type==='color'?'color':'text')+'" value="'+val+'">';
    openModal('تعديل إعداد','<form id="soc2ModalForm" class="soc2-form"><label>'+esc(s.label||s.key)+input+'</label><p class="soc2-muted">'+esc(s.notes||'')+'</p></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ',cls:'primary',action:function(){var v=formValues();return saveSettingValue(s.key, v.value).then(function(){closeModal();reload('identity');state.loaded.security=false;});}}
    ]);
  }
  function socSkipLoginEnabled(){
    try{
      if(typeof window.isSocSkipLoginEnabled === 'function') return window.isSocSkipLoginEnabled();
      var v = localStorage.getItem('azkar.soc.skipLogin.enabled');
      return v === null ? true : v !== 'false';
    }catch(_){ return true; }
  }
  function setSocSkipLoginEnabled(enabled){
    try{
      if(typeof window.setSocSkipLoginEnabled === 'function') window.setSocSkipLoginEnabled(!!enabled);
      else localStorage.setItem('azkar.soc.skipLogin.enabled', enabled ? 'true' : 'false');
    }catch(_){ }
  }
  function renderSocSkipLoginPanel(){
    return '<section class="soc2-panel soc2-skip-login-panel"><div class="soc2-panel-head"><b>بوابة مركز التشغيل</b>'+badge('جلسة Supabase موثقة','ok')+'</div><p class="soc2-muted">الدخول مقصور على مالك النظام بعد التحقق من جلسة Supabase والحساب النشط وصلاحية إدارة النظام. لا يوجد تخطي محلي أو اعتماد على بيانات قابلة للتعديل داخل المتصفح.</p></section>';
  }
  function toggleSocSkipLogin(){ toast('تم إلغاء التخطي المحلي نهائيًا في الإصدار الآمن','info'); }
  function renderSecurity(){ ensureSettingsSelection(); var sec=settingsByGroup('security'); var maint=settingsByGroup('maintenance'); var last=readLocalLog(); var actions=button('تحديث','light','SOC.reload()')+button('حفظ وضع الصيانة','warning','SOC.openMaintenanceModal()');
    return '<div class="soc2-section">'+sectionHead('حماية الدخول','حماية وضع المطور','إعدادات أمان الدخول والخمول ووضع الصيانة مع سجل محلي آخر دخول وخروج.',actions)+
      '<div class="soc2-card-grid security">'+sec.map(renderSettingCard).join('')+'</div>'+ 
      renderSocSkipLoginPanel()+
      renderDeveloperPasswordPanel()+
      '<section class="soc2-panel"><div class="soc2-panel-head"><b>وضع الصيانة</b>'+badge(bool(settingVal('maintenance.enabled'))?'مفعل':'غير مفعل', bool(settingVal('maintenance.enabled'))?'warn':'muted')+'</div><div class="soc2-maint-grid">'+maint.map(renderSettingMini).join('')+'</div></section>'+ 
      '<section class="soc2-panel"><div class="soc2-panel-head"><b>سجل دخول وخروج محلي</b></div><div class="soc2-log-list">'+(last.length?last.map(function(x){return '<div><b>'+esc(x.action)+'</b><span>'+esc(x.at)+' · '+esc(x.note||'')+'</span></div>';}).join(''):empty('لا يوجد سجل محلي بعد'))+'</div></section>'+ 
    '</div>';
  }
  function renderDeveloperPasswordPanel(){
    return '<section class="soc2-panel soc2-password-panel"><div class="soc2-panel-head"><b>حماية وضع المطور</b>'+badge('مؤمنة مركزيًا','ok')+'</div><p class="soc2-muted">أُلغيت كلمات المرور المحلية الضعيفة. التحقق يتم من Supabase ومن دور مالك النظام وصلاحية إدارة النظام في كل فتح.</p></section>';
  }
  function openDeveloperPasswordModal(){ toast('الحماية المحلية أُلغيت؛ استخدم كلمة مرور حساب Supabase','info'); }
  function clearDeveloperPassword(){ try{localStorage.removeItem('soc2DeveloperPasswordHash');}catch(_){} toast('لا توجد كلمة مرور محلية مستخدمة','info'); }

  function renderSettingMini(s){ return '<div><span>'+esc(s.label)+'</span><b>'+esc(formatSettingValue(s))+'</b></div>'; }
  function openMaintenanceModal(){
    openModal('تشغيل / إيقاف وضع الصيانة','<form id="soc2ModalForm" class="soc2-form"><div class="soc2-warning">تشغيل وضع الصيانة قد يمنع دخول المستخدمين العاديين.</div><label>الحالة<select name="enabled"><option value="FALSE" '+(!bool(settingVal('maintenance.enabled'))?'selected':'')+'>غير مفعلة</option><option value="TRUE" '+(bool(settingVal('maintenance.enabled'))?'selected':'')+'>مفعلة</option></select></label><label>رسالة الصيانة<textarea name="message">'+esc(settingVal('maintenance.message',''))+'</textarea></label><label>الأدوار المسموحة<input name="allowedRoles" value="'+esc(settingVal('maintenance.allowedRoles','super_admin'))+'"></label></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ','cls':'warning',action:function(){var v=formValues();return apps({action:'setMaintenanceMode',enabled:v.enabled==='TRUE',message:v.message,allowedRoles:v.allowedRoles}).then(function(res){toast(res.message||'تم حفظ وضع الصيانة','success');updateLocalSetting('maintenance.enabled', v.enabled);updateLocalSetting('maintenance.message', v.message);updateLocalSetting('maintenance.allowedRoles', v.allowedRoles);applySystemSettingsBridge();closeModal();reload('security');state.loaded.identity=false;});}}
    ]);
  }
  function logLocal(action,note){ var arr=readLocalLog(); arr.unshift({action:action==='enter'?'دخول':'خروج',at:new Date().toLocaleString('ar-EG'),note:note||'',user:currentUsername()}); localStorage.setItem('soc2LocalLog', JSON.stringify(arr.slice(0,20))); }
  function readLocalLog(){ return safe(function(){return JSON.parse(localStorage.getItem('soc2LocalLog')||'[]');},[]) || []; }

  /* Outputs */
  function ensureOutputSelection(){ var t=state.data.outputs.templates; if(!state.selected.outputTemplateId && t[0]) state.selected.outputTemplateId=t[0].id; if(!findById(t,state.selected.outputTemplateId)&&t[0]) state.selected.outputTemplateId=t[0].id; var fields=currentTemplateFields(); if(!state.selected.outputFieldId && fields[0]) state.selected.outputFieldId=fields[0].id; if(!fields.find(function(f){return f.id===state.selected.outputFieldId;}) && fields[0]) state.selected.outputFieldId=fields[0].id; }
  function currentTemplate(){ return findById(state.data.outputs.templates,state.selected.outputTemplateId); }
  function currentTemplateFields(){ return state.data.outputs.fields.filter(function(f){return f.templateId===state.selected.outputTemplateId;}).sort(byOrderName); }
  function selectTemplate(id){ state.selected.outputTemplateId=id; state.selected.outputFieldId=''; ensureOutputSelection(); renderActiveSection(false); }
  function selectOutputField(id){ state.selected.outputFieldId=id; renderActiveSection(false); }
  function renderOutputs(){ ensureOutputSelection(); var d=state.data.outputs; var tpl=currentTemplate(); var fields=currentTemplateFields(); var actions=button('تحديث','light','SOC.reload()')+button('إضافة قالب','primary','SOC.openOutputTemplateModal()')+button('إضافة بند','primary','SOC.openOutputFieldModal()');
    return '<div class="soc2-section">'+sectionHead('قوالب الإخراج','قوالب التصدير والطباعة','إدارة قوالب الإخراج وبنودها بدون حذف نهائي، مع معاينة ترتيب البنود.',actions)+
      '<div class="soc2-builder-grid three outputs"><aside class="soc2-panel"><div class="soc2-panel-head"><b>القوالب</b><span>'+d.templates.length+'</span></div><div class="soc2-list">'+(d.templates.length?d.templates.map(function(t){return '<button type="button" class="soc2-list-row '+(t.id===state.selected.outputTemplateId?'active':'')+'" onclick="SOC.selectTemplate(\''+esc(t.id)+'\')"><div><strong>'+esc(t.name||t.id)+'</strong><small>'+esc(t.outputType)+' · '+esc(t.paperSize)+'</small></div>'+(t.active?badge('مفعل','ok'):badge('معطل','muted'))+'</button>';}).join(''):empty('لا توجد قوالب'))+'</div></aside>'+ 
      '<section class="soc2-panel"><div class="soc2-panel-head"><b>بنود القالب</b><span>'+fields.length+'</span></div><div class="soc2-list">'+(fields.length?fields.map(function(f){return '<article class="soc2-item '+(f.id===state.selected.outputFieldId?'active':'')+'" onclick="SOC.selectOutputField(\''+esc(f.id)+'\')"><div><strong>'+esc(f.label||f.id)+'</strong><small>'+esc(f.sourceType)+' · '+esc(f.sourceKey)+' · '+esc(f.width)+'</small></div><div class="soc2-row-actions" onclick="event.stopPropagation()">'+(f.active?badge('مفعل','ok'):badge('معطل','muted'))+button('تعديل','tiny','SOC.openOutputFieldModal(\''+esc(f.id)+'\')')+button(f.active?'تعطيل':'تفعيل','tiny '+(f.active?'danger':'success'),'SOC.toggleOutputField(\''+esc(f.id)+'\','+(!f.active)+')')+'</div></article>';}).join(''):empty('لا توجد بنود'))+'</div><div class="soc2-mini-actions">'+button('↑ ترتيب','light','SOC.moveOutputField(-1)')+button('↓ ترتيب','light','SOC.moveOutputField(1)')+'</div></section>'+ 
      '<section class="soc2-panel"><div class="soc2-panel-head"><b>معاينة</b></div>'+(tpl?'<div class="soc2-output-preview"><h4>'+esc(tpl.name)+'</h4><p>'+esc(tpl.paperSize)+' · '+esc(tpl.orientation)+'</p><div>'+fields.filter(function(f){return f.active;}).map(function(f){return '<span>'+esc(f.label)+'</span>';}).join('')+'</div></div><div class="soc2-card-actions">'+button('تعديل القالب','primary','SOC.openOutputTemplateModal(\''+esc(tpl.id)+'\')')+button(tpl.active?'تعطيل القالب':'تفعيل القالب','danger','SOC.toggleOutputTemplate(\''+esc(tpl.id)+'\','+(!tpl.active)+')')+'</div>':empty('اختر قالبًا'))+'</section></div></div>';
  }
  function setupOutputSchema(){ return apps({action:'setupOutputTemplateSchema'}, 120000).then(function(res){ toast(res.message || 'تم تجهيز قوالب الإخراج', 'success'); reload('outputs'); }).catch(function(err){ toast(err.message, 'error'); }); }
  function seedOutputDefaults(){ confirmAction('استكمال القوالب الافتراضية؟','سيتم إضافة القوالب والبنود الناقصة فقط.',function(){return apps({action:'seedDefaultOutputTemplates'}).then(function(res){toast(res.message||'تم الاستكمال','success');reload('outputs');});}); }
  function openOutputTemplateModal(id){ var t=id?findById(state.data.outputs.templates,id):null; openModal(t?'تعديل قالب':'إضافة قالب','<form id="soc2ModalForm" class="soc2-form two"><input type="hidden" name="templateId" value="'+esc(t&&t.id)+'"><label>اسم القالب<input name="templateName" required value="'+esc(t&&t.name)+'"></label><label>النوع<select name="outputType"><option value="case_card">بطاقة حالة</option><option value="case_report">كشف حالات</option><option value="distribution_sheet">كشف توزيع</option><option value="export_table">تصدير بيانات</option><option value="summary_pdf">ملخص PDF</option></select></label><label>حجم الورق<input name="paperSize" value="'+esc((t&&t.paperSize)||'A4')+'"></label><label>الاتجاه<select name="orientation"><option value="portrait" '+(t&&t.orientation==='portrait'?'selected':'')+'>رأسي</option><option value="landscape" '+(t&&t.orientation==='landscape'?'selected':'')+'>أفقي</option></select></label><label class="soc2-check"><input type="checkbox" name="isActive" '+(!t||t.active?'checked':'')+'> <span>مفعل</span></label><label class="soc2-full">ملاحظات<textarea name="notes">'+esc(t&&t.notes)+'</textarea></label></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ',cls:'primary',action:function(){var v=formValues();return apps(Object.assign({action:'saveOutputTemplate'},v,{isActive:!!v.isActive})).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('outputs');});}}
    ]); }
  function currentOutputField(id){ return state.data.outputs.fields.find(function(f){return f.id===id;}) || null; }
  function openOutputFieldModal(id){ var tpl=currentTemplate(); if(!tpl)return toast('اختر قالبًا أولًا','warning'); var f=id?currentOutputField(id):null; var cf=state.data.outputs.caseFields; openModal(f?'تعديل بند':'إضافة بند','<form id="soc2ModalForm" class="soc2-form two"><input type="hidden" name="fieldId" value="'+esc(f&&f.id)+'"><input type="hidden" name="templateId" value="'+esc(tpl.id)+'"><label>عنوان البند<input name="fieldLabel" required value="'+esc(f&&f.label)+'"></label><label>مصدر البيانات<select name="sourceType"><option value="caseField" '+(f&&f.sourceType==='caseField'?'selected':'')+'>حقل من الاستمارة</option><option value="staticText" '+(f&&f.sourceType==='staticText'?'selected':'')+'>نص ثابت</option><option value="image" '+(f&&f.sourceType==='image'?'selected':'')+'>صورة</option><option value="separator" '+(f&&f.sourceType==='separator'?'selected':'')+'>فاصل</option><option value="computed" '+(f&&f.sourceType==='computed'?'selected':'')+'>قيمة محسوبة</option></select></label><label>المفتاح / الحقل<select name="sourceKey"><option value="">بدون</option>'+cf.map(function(x){var key=x.key||x.id;return '<option value="'+esc(key)+'" '+(f&&f.sourceKey===key?'selected':'')+'>'+esc(x.label||key)+'</option>';}).join('')+'</select></label><label>العرض<input name="width" value="'+esc((f&&f.width)||'')+'"></label><label>المحاذاة<select name="align"><option value="right" '+(f&&f.align==='right'?'selected':'')+'>يمين</option><option value="center" '+(f&&f.align==='center'?'selected':'')+'>وسط</option><option value="left" '+(f&&f.align==='left'?'selected':'')+'>يسار</option></select></label><label class="soc2-check"><input type="checkbox" name="isRequired" '+(f&&f.required?'checked':'')+'> <span>مطلوب</span></label><label class="soc2-check"><input type="checkbox" name="isActive" '+(!f||f.active?'checked':'')+'> <span>مفعل</span></label><label class="soc2-full">ملاحظات<textarea name="notes">'+esc(f&&f.notes)+'</textarea></label></form>',[
      {label:'إلغاء',cls:'light',action:closeModal},{label:'حفظ',cls:'primary',action:function(){var v=formValues();return apps(Object.assign({action:'saveOutputTemplateField'},v,{isActive:!!v.isActive,isRequired:!!v.isRequired})).then(function(res){toast(res.message||'تم الحفظ','success');closeModal();reload('outputs');});}}
    ]); }
  function toggleOutputTemplate(id, active){ return apps({action:'toggleOutputTemplate',templateId:id,isActive:!!active}).then(function(res){toast(res.message||'تم التحديث','success');reload('outputs');}); }
  function toggleOutputField(id, active){ return apps({action:'toggleOutputTemplateField',fieldId:id,isActive:!!active}).then(function(res){toast(res.message||'تم التحديث','success');reload('outputs');}); }
  function moveOutputField(delta){ var fields=currentTemplateFields(); var id=state.selected.outputFieldId || (fields[0]&&fields[0].id); var ordered=moveInList(fields,id,delta); if(!ordered) return toast('لا يمكن تغيير الترتيب في هذا الاتجاه','warning'); return apps({action:'reorderOutputTemplateFields', templateId:state.selected.outputTemplateId, order:ordered.map(function(x){return x.id;})}).then(function(res){toast(res.message||'تم حفظ الترتيب','success'); reload('outputs');}); }
  function moveOutputTemplate(delta){ var t=state.data.outputs.templates; var id=state.selected.outputTemplateId || (t[0]&&t[0].id); var ordered=moveInList(t,id,delta); if(!ordered) return toast('لا يمكن تغيير الترتيب في هذا الاتجاه','warning'); return apps({action:'reorderOutputTemplates', order:ordered.map(function(x){return x.id;})}).then(function(res){toast(res.message||'تم حفظ ترتيب القوالب','success'); reload('outputs');}); }

  /* Health */
  function tableHealthCheck(section,table,select){
    return {name:section+' — '+table,run:function(){
      return supabaseRequest('/rest/v1/'+table+'?select='+(select||'*')+'&limit=1').then(function(){return {status:'ok',message:'نجح اختبار القراءة من '+table+'.'};});
    }};
  }
  function rpcSchemaHealthCheck(rpcName){
    return {name:'الأدوار والصلاحيات — RPC '+rpcName,run:function(){
      return supabaseRequest('/rest/v1/').then(function(schema){
        var exists=!!(schema&&schema.paths&&(schema.paths['/rpc/'+rpcName]||schema.paths['/rpc/'+rpcName+'/']));
        return exists?{status:'ok',message:'الـRPC ظاهر في مخطط PostgREST.'}:{status:'failed',message:'الـRPC غير ظاهر في مخطط PostgREST.'};
      });
    }};
  }
  function runHealthChecks(){
    var checks = [
      {name:'جلسة المالك',run:function(){return Promise.resolve(isSuperAdmin()&&accessToken()?{status:'ok',message:'تم التحقق من الحساب والصلاحية من الخادم.'}:{status:'failed',message:'لا توجد جلسة مالك موثقة.'});}},
      {name:'تطابق الإصدار',run:function(){var expected='v6.2.18',actual=String(CONFIG.appVersion||'');return Promise.resolve(actual===expected?{status:'ok',message:'الإصدار التنفيذي متطابق: '+expected}:{status:'failed',message:'الإصدار الفعلي '+actual+' لا يطابق '+expected+'.'});}},
      tableHealthCheck('تهيئة استمارة الحالة','case_form_sections','id,section_key'),
      tableHealthCheck('تهيئة استمارة الحالة','case_fields','id,field_key'),
      tableHealthCheck('تهيئة القوائم','lookup_lists','id,list_key'),
      tableHealthCheck('تهيئة القوائم','lookup_options','id,list_key'),
      tableHealthCheck('الأدوار والصلاحيات','roles','role_code'),
      tableHealthCheck('الأدوار والصلاحيات','permissions','permission_key'),
      tableHealthCheck('الأدوار والصلاحيات','role_permissions','role_code,permission_key'),
      rpcSchemaHealthCheck('save_role_definition_v607'),
      tableHealthCheck('الهوية والتصميم','system_settings','setting_key'),
      tableHealthCheck('الهوية والتصميم','settings','setting_key'),
      tableHealthCheck('قوالب التصدير والطباعة','output_templates','id,template_key'),
      tableHealthCheck('قوالب التصدير والطباعة','output_template_fields','id,template_id'),
      tableHealthCheck('إدارة الفحص','audit_logs','id,created_at'),
      tableHealthCheck('النظام التشغيلي','profiles','id'),
      tableHealthCheck('النظام التشغيلي','regions','id,name'),
      tableHealthCheck('النظام التشغيلي','cases','id'),
      tableHealthCheck('النظام التشغيلي','medical_requests','id'),
      {name:'تخزين الصور والروابط الموقعة',run:function(){return Promise.resolve(CONFIG.r2WorkerUrl?{status:'unknown',message:'الخدمة مضبوطة؛ اختبار الرفع والتنزيل الفعلي موجود ضمن اختبار Staging فقط.'}:{status:'warning',message:'رابط خدمة الصور غير مضبوط.'});}},
      {name:'مصفوفة RLS حسب الأدوار',run:function(){return Promise.resolve({status:'unknown',message:'تحتاج بيئة Staging: شغّل npm run test:staging بعد ضبط الحسابات.'});}},
      {name:'الكتابة والتعديل والتراجع',run:function(){return Promise.resolve({status:'unknown',message:'تحتاج بيئة Staging غير إنتاجية: شغّل npm run test:staging.'});}}
    ];
    return Promise.all(checks.map(function(check){return Promise.resolve().then(check.run).then(function(result){result=result||{};return {name:check.name,status:result.status||'ok',message:result.message||'تم الاختبار بنجاح.'};}).catch(function(err){return {name:check.name,status:'failed',message:err&&err.message||'تعذر تنفيذ الفحص.'};});})).then(function(rows){
      state.data.health={checks:rows,generatedAt:new Date().toLocaleString('ar-EG')};
      return state.data.health;
    });
  }
  function healthLabel(status){
    return {ok:'سليم',warning:'تحذير',unknown:'غير مُختبر',blocked:'محجوب',failed:'خطأ',error:'خطأ'}[status]||'غير معروف';
  }
  function renderHealth(){ var h=state.data.health; var actions=button('إعادة الفحص','primary','SOC.reload(\'health\')'); return '<div class="soc2-section">'+sectionHead('فحص النظام','فحص النظام','فحوصات قراءة آمنة مع تمييز ما لم يُختبر فعليًا، دون أي كتابة على بيانات الإنتاج.',actions)+(h?'<div class="soc2-health-grid">'+h.checks.map(function(c){return '<article class="soc2-health-card '+c.status+'"><b>'+esc(c.name)+'</b><span>'+esc(healthLabel(c.status))+'</span><p>'+esc(c.message)+'</p></article>';}).join('')+'</div><p class="soc2-muted">آخر فحص: '+esc(h.generatedAt)+'</p>':empty('لم يتم الفحص بعد'))+'</div>'; }

  /* Admin tools */
  function loadAdminTools(){ return apps({action:'getSystemChangeLog',limit:60}).then(function(res){ state.data.adminTools.logs = asArray(res.logs); state.data.adminTools.loadError=''; }).catch(function(error){ state.data.adminTools.logs=[]; state.data.adminTools.loadError=error&&error.message||'تعذر تحميل السجل.'; }); }
  function renderAdminTools(){ var d=state.data.adminTools; var actions=button('تحديث السجل','light','SOC.reload()'); return '<div class="soc2-section">'+sectionHead('الفحص ونسخة الإعدادات','إدارة الفحص ونسخة الإعدادات','فحص قراءة آمن وتصدير نسخة تهيئة واضحة لا تشمل بيانات الحالات أو الصور.',actions)+
    '<div class="soc2-tools-grid">'+
      toolCard('إعادة فحص النظام','يعيد تشغيل نفس فحوصات قسم فحص النظام ويعرض ملخصًا محدثًا.','SOC.runFinalAudit()','إعادة الفحص')+
      toolCard('تصدير تهيئة النظام','تنزيل JSON لإعدادات المركز والقوائم والقوالب فقط، بدون الحالات أو الصور.','SOC.exportConfigBackup()','تصدير الإعدادات')+
    '</div>'+
    '<section class="soc2-panel"><div class="soc2-panel-head"><b>آخر الإجراءات</b><span>'+d.logs.length+'</span></div>'+(d.loadError?'<div class="soc2-warning">'+esc(d.loadError)+'</div>':'')+'<div class="soc2-log-list">'+(d.logs.length?d.logs.map(function(x){return '<div><b>'+esc(x.Action||x.action||x.changeAction||'إجراء')+'</b><span>'+esc(x.Timestamp||x.timestamp||x.CreatedAt||'')+' · '+esc(x.Details||x.details||x.Status||'')+'</span></div>';}).join(''):empty(d.loadError?'تعذر تحميل السجل':'لا يوجد سجل بعد'))+'</div></section>'+ 
    '</div>'; }
  function setupAdminToolsSchema(){ return apps({action:'setupAdminToolsSchema'}, 120000).then(function(res){ toast(res.message || 'تم تجهيز أدوات الإدارة', 'success'); reload('adminTools'); }).catch(function(err){ toast(err.message, 'error'); }); }
  function toolCard(title,desc,onclick,label){return '<article class="soc2-tool-card"><h4>'+esc(title)+'</h4><p>'+esc(desc)+'</p><button type="button" class="soc2-btn primary" onclick="'+onclick+'">'+esc(label)+'</button></article>';}
  function runFinalAudit(){ return apps({action:'getSystemFinalAuditBundle'},120000).then(function(res){ state.data.adminTools.audit=res; openModal('نتيجة إعادة فحص النظام', renderAuditResult(res), [{label:'إغلاق',cls:'primary',action:closeModal}]); }); }
  function renderAuditResult(res){ var sum=res.summary||{}; return '<div class="soc2-audit"><div>'+badge('سليم: '+(sum.ok||0),'ok')+badge('تحذيرات: '+(sum.warnings||0),'warn')+badge('غير مُختبر: '+(sum.unknown||0),'muted')+badge('أخطاء: '+(sum.errors||0),'danger')+'</div><div class="soc2-health-grid">'+asArray(res.checks).map(function(x){return '<article class="soc2-health-card '+esc(x.status||'unknown')+'"><b>'+esc(x.name)+'</b><span>'+esc(healthLabel(x.status))+'</span><p>'+esc(x.message||'')+'</p></article>';}).join('')+'</div></div>'; }
  function createDriveBackup(){ toast('النسخ الكامل إلى Google Drive غير مفعّل: يلزم موصل خادم موثّق أولًا. استخدم تصدير تهيئة النظام المتاح.', 'warning'); return false; }
  function exportConfigBackup(){ return apps({action:'exportSystemConfigBackup'},120000).then(function(res){ var blob=new Blob([JSON.stringify(res.backup||{},null,2)],{type:'application/json;charset=utf-8'}); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=res.fileName||('Azkar_Config_Backup_'+Date.now()+'.json'); document.body.appendChild(a); a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},500); toast('تم تجهيز ملف التصدير','success'); }); }
  function openRestoreModal(){ toast('استرجاع الإعدادات غير مفعّل حتى تتوفر Migration وخدمة خادم موثّقتان؛ لن تُرسل أي بيانات.', 'warning'); return false; }

  /* Modal helpers */
  function openModal(title, bodyHtml, actions){
    closeModal();
    var wrap=document.createElement('div'); wrap.className='soc2-modal-backdrop'; wrap.id='soc2ModalBackdrop';
    wrap.innerHTML='<div class="soc2-modal" role="dialog" aria-modal="true"><header><h3>'+esc(title)+'</h3><button type="button" aria-label="إغلاق" onclick="SOC.closeModal()">×</button></header><div class="soc2-modal-body">'+bodyHtml+'</div><footer id="soc2ModalActions"></footer></div>';
    document.body.appendChild(wrap); document.body.classList.add('soc2-modal-open');
    var footer=$('#soc2ModalActions',wrap);
    actions.forEach(function(a){ var b=document.createElement('button'); b.type='button'; b.className='soc2-btn '+(a.cls||''); b.textContent=a.label; b.onclick=function(){ var out=a.action && a.action(); if(out && typeof out.then==='function'){ b.disabled=true; b.textContent='جاري التنفيذ...'; out.catch(function(err){toast(err.message||'حدث خطأ','error');}).finally(function(){ if(document.body.contains(b)){ b.disabled=false; b.textContent=a.label; } }); } }; footer.appendChild(b); });
    setTimeout(function(){ wrap.classList.add('show'); },10);
  }
  function closeModal(){ var m=$('#soc2ModalBackdrop'); if(m){ m.classList.remove('show'); setTimeout(function(){m.remove();},160); } document.body.classList.remove('soc2-modal-open'); }
  function formValues(){ var form=$('#soc2ModalForm'); var out={}; if(!form) return out; Array.prototype.slice.call(form.elements).forEach(function(el){ if(!el.name || el.type==='file') return; if(el.type==='checkbox') out[el.name]=el.checked; else out[el.name]=el.value; }); return out; }
  function confirmAction(title, msg, action){ openModal(title,'<div class="soc2-confirm"><p>'+esc(msg)+'</p></div>',[{label:'إلغاء',cls:'light',action:closeModal},{label:'تأكيد',cls:'danger',action:function(){ var r=action(); if(r&&r.then) return r.then(closeModal); closeModal(); }}]); }

  function normalizeSidebarButton(){
    var panel=document.getElementById('sidePanel'); if(!panel) return;
    var groups=$all('#sideSystemAdminGroup', panel);
    if(!groups.length){
      var group=document.createElement('div'); group.id='sideSystemAdminGroup'; group.className='v417-side-group soc-operation-direct-card soc2-sidebar-entry'; group.setAttribute('data-v500-owner-only','true'); group.innerHTML='<button type="button" id="sideSystemAdminMainItem" class="side-item v417-side-item soc-operation-direct-btn"><span class="v417-label soc-builder-nav-label"><span class="soc-builder-nav-icon" aria-hidden="true"></span><span>مركز تشغيل النظام</span></span></button>'; panel.appendChild(group); groups=[group];
    }
    var keep=groups[groups.length-1]; groups.slice(0,-1).forEach(function(g){g.remove();}); keep.className='v417-side-group soc-operation-direct-card soc2-sidebar-entry'; keep.setAttribute('data-v500-owner-only','true');
    var main=keep.querySelector('#sideSystemAdminMainItem,button') || document.createElement('button'); main.type='button'; main.id='sideSystemAdminMainItem'; main.className='side-item v417-side-item soc-operation-direct-btn'; main.innerHTML='<span class="v417-label soc-builder-nav-label"><span class="soc-builder-nav-icon" aria-hidden="true"></span><span>مركز تشغيل النظام</span></span>'; main.onclick=function(){ return openCenter('caseForm'); }; if(main.parentElement!==keep){ keep.innerHTML=''; keep.appendChild(main); }
    $all('[data-v500-sac], #systemAdminSubmenu, .side-toggle', keep).forEach(function(el){el.remove();});
    keep.style.display = isSuperAdmin() ? '' : 'none';
    var version=document.getElementById('sidebarVersionBadge'); var logout=panel.querySelector('.side-logout'); if(logout) panel.insertBefore(keep, logout); else if(version && version.parentElement===panel) panel.insertBefore(keep, version.nextSibling); else if(keep.parentElement!==panel) panel.appendChild(keep);
  }

  function install(){
    installNavDelegation();
    cleanupLegacyLayers();
    buildShell();
    applySystemSettingsBridge();
    loadPublicSystemSettingsBridge();
    normalizeSidebarButton();
    var oldBuild = window.v417BuildSidebar;
    if(typeof oldBuild === 'function' && !oldBuild.__soc2Wrapped){
      var wrapped=function(){ var r=oldBuild.apply(this, arguments); setTimeout(normalizeSidebarButton, 0); setTimeout(normalizeSidebarButton, 120); return r; };
      wrapped.__soc2Wrapped = true; window.v417BuildSidebar = wrapped; safe(function(){ v417BuildSidebar = wrapped; });
    }
  }

  var socApi = {
    reload: reload,
    switchSection: switchSection,
    selectCaseSection: selectCaseSection,
    selectCaseField: selectCaseField,
    setCaseFormLegacyView: setCaseFormLegacyView,
    setupCaseSchema: setupCaseSchema,
    seedCaseDefaults: seedCaseDefaults,
    openCaseSectionModal: openCaseSectionModal,
    openCaseFieldModal: openCaseFieldModal,
    toggleCaseField: toggleCaseField,
    moveCaseSection: moveCaseSection,
    moveCaseField: moveCaseField,
    selectLookupList: selectLookupList,
    selectLookupOption: selectLookupOption,
    setupLookupSchema: setupLookupSchema,
    openLookupOptionModal: openLookupOptionModal,
    toggleLookupOption: toggleLookupOption,
    moveLookupOption: moveLookupOption,
    selectRole: selectRole,
    openRoleModal: openRoleModal,
    toggleRole: toggleRole,
    selectSettingsGroup: selectSettingsGroup,
    updateIdentityPreviews: updateIdentityPreviews,
    saveIdentityCard: saveIdentityCard,
    saveMiniHeaderSettings: saveMiniHeaderSettings,
    saveLoginScreenSettings: saveLoginScreenSettings,
    saveOtherIdentitySettings: saveOtherIdentitySettings,
    setupSystemSettingsSchema: setupSystemSettingsSchema,
    openSettingModal: openSettingModal,
    openMaintenanceModal: openMaintenanceModal,
    openDeveloperPasswordModal: openDeveloperPasswordModal,
    clearDeveloperPassword: clearDeveloperPassword,
    toggleSocSkipLogin: toggleSocSkipLogin,
    applySystemSettingsBridge: applySystemSettingsBridge,
    selectTemplate: selectTemplate,
    selectOutputField: selectOutputField,
    setupOutputSchema: setupOutputSchema,
    openOutputTemplateModal: openOutputTemplateModal,
    openOutputFieldModal: openOutputFieldModal,
    toggleOutputTemplate: toggleOutputTemplate,
    toggleOutputField: toggleOutputField,
    moveOutputField: moveOutputField,
    moveOutputTemplate: moveOutputTemplate,
    setupAdminToolsSchema: setupAdminToolsSchema,
    runFinalAudit: runFinalAudit,
    createDriveBackup: createDriveBackup,
    exportConfigBackup: exportConfigBackup,
    openRestoreModal: openRestoreModal,
    closeModal: closeModal
  };

  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('#soc2ModalBackdrop')) closeModal(); });
  function verifiedInstall(){
    if(window.__SONA3_DEV_OWNER_VERIFIED__ !== true) return;
    window.SOC = Object.freeze(socApi);
    window.openSystemAdminCenter = openCenter;
    window.switchSystemAdminSection = switchSection;
    window.soc2ExitCenter = exitCenter;
    if(!window.__SONA3_V510_DIRECT_DEV_EXIT__) window.exitSystemAdminMode = exitCenter;
    window.systemAdminComingSoon = function(message){ toast(message || 'تم استبدال هذا الجزء بواجهة تشغيل فعلية.', 'info'); };
    install();
  }
  if(window.__SONA3_DEV_OWNER_VERIFIED__ === true) verifiedInstall();
  else window.addEventListener('sona3:developer-owner-verified',verifiedInstall,{once:true});
  window.addEventListener('load', function(){
    if(window.__SONA3_DEV_OWNER_VERIFIED__ !== true) return;
    loadPublicSystemSettingsBridge();
    cleanupLegacyLayers();
    buildShell();
    applySystemSettingsBridge();
    normalizeSidebarButton();
  }, {once:true});
})();

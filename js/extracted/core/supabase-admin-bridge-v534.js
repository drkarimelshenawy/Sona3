/* ============================================================
   Sona3 v070 — Supabase admin bridge
   Scope: replaces operational Apps Script reads/writes for users,
   settings, regions, notifications and export templates when the
   matching Supabase schema/RLS exists. Admin secrets are never used in this browser file.
   ============================================================ */
(function(){
  "use strict";
  if(window.__SONA3_V070_SUPABASE_ADMIN_BRIDGE__) return;
  window.__SONA3_V070_SUPABASE_ADMIN_BRIDGE__ = true;

  const CONFIG = window.SONA3_CONFIG || {};
  const VERSION = String(CONFIG.appVersion || window.__SONA3_APP_VERSION__ || "353");
  const SUPABASE_URL = CONFIG.supabaseUrl || "";
  const ANON_KEY = CONFIG.supabaseAnonKey || "";
  const SESSION_KEY = "sona3_v067_supabase_session";
  const CUTOVER_MESSAGE = "تم تعطيل Apps Script نهائيًا. Supabase هو مصدر الحقيقة الوحيد.";

  function safe(fn, fallback){ try{ return fn(); }catch(_){ return fallback; } }
  function toast(message, type, ms){ try{ if(typeof showToast === "function") showToast(message, type || "info", ms || 3500); }catch(_){} }
  function savedSession(){ return safe(function(){ return JSON.parse((window.Sona3Platform?.sessionStorage ? window.Sona3Platform.sessionStorage.get() : localStorage.getItem("sona3_v067_supabase_session")) || "null"); }, null); }
  function accessToken(){ const s = savedSession(); return s && s.access_token; }
  function currentUserId(){ const u = safe(function(){ return currentUser || window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null"); }, null) || {}; return u.id || u.userId || null; }
  function headers(authenticated, extra){
    return Object.assign({
      apikey: ANON_KEY,
      Authorization: "Bearer " + (authenticated && accessToken() ? accessToken() : ANON_KEY),
      "Content-Type": "application/json"
    }, extra || {});
  }
  function enc(value){ return encodeURIComponent(String(value == null ? "" : value)); }
  function nowIso(){ return new Date().toISOString(); }
  function cleanKey(value, fallback){
    const source = String(value || fallback || "template").trim().toLowerCase();
    const cleaned = source
      .replace(/[^\u0600-\u06FFa-z0-9]+/gi, "_")
      .replace(/^_+|_+$/g, "");
    return cleaned || ("template_" + Date.now());
  }
  const SENSITIVE_SETTING_KEYS = new Set(["addPassword","editPassword","deletePassword"]);
  function redactSensitiveSettings(value){
    if(!value || typeof value !== "object") return value;
    const copy = Array.isArray(value) ? value.slice() : Object.assign({}, value);
    Object.keys(copy).forEach(function(key){
      if(SENSITIVE_SETTING_KEYS.has(key)) copy[key] = "[redacted]";
    });
    return copy;
  }
  function normalizeBool(value){
    if(typeof value === "boolean") return value;
    const v = String(value || "").trim().toLowerCase();
    return ["true","1","yes","y","on","مفعل"].includes(v);
  }
  function legacyRole(roleCode){
    const r = String(roleCode || "").toLowerCase().replace(/[\s\-]+/g,"_");
    if(r === "super_admin" || r === "superadmin") return "SuperAdmin";
    if(r === "admin") return "Admin";
    if(r === "general_supervisor") return "general_supervisor";
    if(r === "region_manager") return "region_manager";
    if(r === "medical_manager") return "medical_manager";
    if(r === "volunteer") return "Volunteer";
    return roleCode || "Volunteer";
  }
  function roleCode(role){
    const r = String(role || "").toLowerCase().replace(/[\s\-]+/g,"_");
    if(r === "owner" || r === "superadmin" || r === "super_admin") return "super_admin";
    if(r === "admin") return "admin";
    if(r === "general_supervisor" || r === "supervisor") return "general_supervisor";
    if(r === "region_manager") return "region_manager";
    if(r === "medical_manager") return "medical_manager";
    if(r === "volunteer" || r === "data_entry") return "volunteer";
    return r || "volunteer";
  }
  function roleDefaults(role){
    const r = roleCode(role);
    const isSuper = r === "super_admin";
    const isAdmin = r === "admin";
    const isGeneralSupervisor = r === "general_supervisor";
    const isRegionManager = r === "region_manager";
    const isMedicalManager = r === "medical_manager";
    const isVolunteer = r === "volunteer";
    return {
      canView: isSuper || isAdmin || isGeneralSupervisor || isRegionManager || isMedicalManager || isVolunteer,
      canDetailedSearch: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canAdd: isSuper || isAdmin || isGeneralSupervisor || isRegionManager || isVolunteer,
      canEdit: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canDelete: false, // actual role_permissions/profile_permissions are authoritative
      canExport: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canSettings: isSuper || isAdmin,
      canManageUsers: isSuper || isAdmin,
      canManagePasswords: isSuper || isAdmin,
      canViewLogs: isSuper || isAdmin,
      canManageTemplates: isSuper || isAdmin,
      canManageRegions: isSuper || isAdmin,
      canEditDesign: isSuper || isAdmin,
      canManageNotifications: isSuper,
      canOpenOperationsCenter: isSuper,
      canManageSystem: isSuper,
      canManageDistribution: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canDirectDeliveryOnly: isRegionManager,
      canExtractData: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canExportCSV: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canExportExcel: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canExportPDF: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canExportImagesZip: isSuper || isAdmin || isGeneralSupervisor,
      canPrintCards: isSuper || isAdmin || isGeneralSupervisor || isRegionManager,
      canViewMedical: isSuper || isAdmin || isGeneralSupervisor || isMedicalManager,
      canAddMedical: isSuper || isAdmin || isGeneralSupervisor || isMedicalManager,
      canEditMedical: isSuper || isAdmin || isGeneralSupervisor || isMedicalManager,
      canApproveMedical: isSuper || isAdmin || isMedicalManager,
      canDeleteMedical: isSuper || isAdmin,
      canManageMedical: isSuper || isAdmin || isMedicalManager
    };
  }
  const PERMISSION_MAP = {
    canView:"can_view",
    canDetailedSearch:"can_detailed_search",
    canAdd:"can_add",
    canEdit:"can_edit",
    canDelete:"can_delete",
    canExport:"can_export",
    canSettings:"can_settings",
    canExtractData:"can_extract_data",
    canExportCSV:"can_export_csv",
    canExportExcel:"can_export_excel",
    canExportPDF:"can_export_pdf",
    canExportImagesZip:"can_export_images_zip",
    canPrintCards:"can_print_cards",
    canManageTemplates:"can_manage_templates",
    canManageUsers:"can_manage_users",
    canManagePasswords:"can_manage_passwords",
    canViewLogs:"can_view_logs",
    canManageRegions:"can_manage_regions",
    canEditDesign:"can_edit_design",
    canManageNotifications:"can_manage_notifications",
    canOpenOperationsCenter:"can_open_operations_center",
    canManageSystem:"can_manage_system",
    canManageDistribution:"can_manage_distribution",
    canDirectDeliveryOnly:"can_direct_delivery_only",
    canViewMedical:"can_view_medical",
    canAddMedical:"can_add_medical",
    canEditMedical:"can_edit_medical",
    canApproveMedical:"can_approve_medical",
    canDeleteMedical:"can_delete_medical",
    canManageMedical:"can_manage_medical"
  };
  const PERMISSION_KEYS = Object.keys(PERMISSION_MAP);
  const PROTECTED_PERMISSION_KEYS = new Set(["canManageSystem","canManageUsers","canManagePasswords","canSettings","canEditDesign","canManageRegions","canViewLogs","canManageNotifications"]);
  function currentActorIsSuperAdmin(){
    const user = safe(function(){ return window.currentUser || JSON.parse(localStorage.getItem("currentUser") || "null"); }, null) || {};
    return roleCode(user.roleCode || user.role) === "super_admin";
  }
  function permissionPayloadFromCamel(payload){
    const out = {};
    // The browser sends the complete explicit selection. Authorization and role-rank
    // enforcement are performed again inside the Edge Function.
    Object.keys(PERMISSION_MAP).forEach(function(camel){
      if(Object.prototype.hasOwnProperty.call(payload || {}, camel)){
        out[camel] = !!payload[camel];
      }
    });
    return out;
  }
  function permissionOverridesFromCamel(payload){
    return PERMISSION_KEYS.map(function(camel){
      return {
        permission_key: camel,
        allowed: !!(payload && payload[camel])
      };
    });
  }
  function permissionKeyToCamel(key){
    const value = String(key || "");
    if(PERMISSION_KEYS.includes(value)) return value;
    const match = PERMISSION_KEYS.find(function(camel){ return PERMISSION_MAP[camel] === value; });
    return match || value;
  }
  function normalizePermissionRow(row){
    if(!row) return null;
    const key = row.permission_key || row.permissionKey || row.permission || row.key;
    if(!key) return null;
    return {
      roleCode: row.role_code || row.roleCode || row.role || "",
      userId: row.user_id || row.userId || "",
      permissionKey: permissionKeyToCamel(key),
      allowed: row.allowed === true || String(row.allowed).toLowerCase() === "true" || String(row.allowed) === "1"
    };
  }
  async function listRolePermissionMap(){
    try{
      const rows = await request("/rest/v1/role_permissions?select=role_code,permission_key,allowed", {headers:headers(true)});
      const map = {};
      (rows || []).map(normalizePermissionRow).filter(Boolean).forEach(function(row){
        const role = roleCode(row.roleCode);
        if(!role || !row.permissionKey) return;
        map[role] = map[role] || {};
        map[role][row.permissionKey] = row.allowed;
      });
      return map;
    }catch(err){
      console.warn("role_permissions load skipped", err && err.message || err);
      return {};
    }
  }
  async function listUserPermissionMap(){
    try{
      const rows = await request("/rest/v1/profile_permissions?select=user_id,permission_key,allowed", {headers:headers(true)});
      const map = {};
      (rows || []).map(normalizePermissionRow).filter(Boolean).forEach(function(row){
        if(!row.userId || !row.permissionKey) return;
        map[row.userId] = map[row.userId] || {};
        map[row.userId][row.permissionKey] = row.allowed;
      });
      return map;
    }catch(err){
      console.warn("profile_permissions load skipped", err && err.message || err);
      return {};
    }
  }
  async function saveUserPermissionOverrides(userId, payload){
    if(!userId) return;
    const rows = permissionOverridesFromCamel(payload).map(function(row){
      return {
        user_id:userId,
        permission_key:row.permission_key,
        allowed:row.allowed,
        created_at:nowIso(),
        updated_at:nowIso()
      };
    });
    await request("/rest/v1/profile_permissions?user_id=eq." + enc(userId), {
      method:"DELETE",
      headers:headers(true, {Prefer:"return=minimal"})
    }).catch(function(err){
      console.warn("profile_permissions cleanup skipped", err && err.message || err);
    });
    if(rows.length){
      await request("/rest/v1/profile_permissions", {
        method:"POST",
        headers:headers(true, {Prefer:"return=minimal"}),
        body:JSON.stringify(rows)
      });
    }
    await audit("UPDATE_USER_PERMISSIONS", "profile_permissions", userId, null, {permissions:rows.length});
  }

  async function request(path, options){
    const res = await fetch(SUPABASE_URL + path, options || {});
    const text = await res.text();
    let data = null;
    if(text){ try{ data = JSON.parse(text); }catch(_){ data = text; } }
    if(!res.ok){
      const stage = data && data.stage ? String(data.stage) : "";
      const base = data && (data.message || data.error_description || data.error) || "تعذر تنفيذ الطلب";
      const msg = stage ? base + " [" + stage + "]" : base;
      const error = new Error(msg);
      error.status = res.status;
      error.data = data;
      error.stage = stage;
      throw error;
    }
    return data;
  }

  async function edgeFunction(name, body){
    const result = await request("/functions/v1/" + name, {
      method:"POST",
      headers:headers(true),
      body:JSON.stringify(body || {})
    });
    if(result && result.success === false){
      const err = new Error(result.message || "تعذر تنفيذ العملية المطلوبة.");
      err.edgeFunction = name;
      err.result = result;
      throw err;
    }
    return result || {};
  }

  async function audit(action, entityType, entityId, before, after){
    try{
      await request("/rest/v1/audit_logs", {
        method:"POST",
        headers:headers(true, {Prefer:"return=minimal"}),
        body:JSON.stringify({actor_id:currentUserId(), action, target_table:entityType, target_id:String(entityId || ""), details:{before:before || null, after:after || null}, created_at:nowIso()})
      });
    }catch(err){ console.warn("audit_logs insert skipped", err && err.message || err); }
  }

  async function listSettings(){
    try{
      const rows = await request("/rest/v1/settings?select=setting_key,setting_value,value_json&order=setting_key.asc", {headers:headers(true)});
      const settings = {};
      (rows || []).forEach(function(row){
        if(!row || !row.setting_key) return;
        let value = row.setting_value;
        if((value == null || value === "") && row.value_json != null) value = row.value_json;
        if(value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "value")) value = value.value;
        settings[row.setting_key] = value == null ? "" : value;
      });
      return {success:true, settings};
    }catch(err){
      console.warn("settings unavailable", err && err.message || err);
      return {success:false, settings:{}, message:"تعذر تحميل الإعدادات حاليًا."};
    }
  }

  async function updateActionPasswords(passwords){
    passwords = passwords || {};
    const result = await request("/rest/v1/rpc/set_action_passwords", {
      method:"POST",
      headers:headers(true),
      body:JSON.stringify({password_updates:{add:String(passwords.add || ""),edit:String(passwords.edit || ""),delete:String(passwords.delete || "")}})
    });
    return {success:result === true, message:result === true ? "تم تحديث كلمات مرور العمليات بأمان" : "تعذر تحديث كلمات مرور العمليات"};
  }

  async function updateSettings(settings, category){
    settings = settings || {};
    const actor = currentUserId();
    const publicKeys = new Set(["appName","appSubtitle","primaryColor","secondaryColor","caseCardView","appVersion","compactHeaderEnabled","compactHeaderTitle"]);
    const rows = Object.keys(settings).map(function(key){
      const value = settings[key] == null ? "" : String(settings[key]);
      return {setting_key:key, setting_value:value, value_json:{value:value, category:category || "general"}, is_public:publicKeys.has(key), updated_by:actor, updated_at:nowIso()};
    });
    if(!rows.length) return {success:false, message:"لا توجد إعدادات للحفظ"};
    await request("/rest/v1/settings?on_conflict=setting_key", {
      method:"POST",
      headers:headers(true, {Prefer:"resolution=merge-duplicates,return=representation"}),
      body:JSON.stringify(rows)
    });
    await audit("UPDATE_SETTINGS", "settings", category || "general", null, redactSensitiveSettings(settings));
    return {success:true, message:"تم حفظ الإعدادات بنجاح"};
  }

  async function rpcV619(name, body){
    return request("/rest/v1/rpc/" + encodeURIComponent(name), {method:"POST",headers:headers(true),body:JSON.stringify(body || {})});
  }

  async function listAuditLogs(page, pageSize){
    try{
      const legacySingleLimit = pageSize == null && Number(page) > 100;
      const safePage = legacySingleLimit ? 1 : Math.max(Number(page) || 1, 1);
      const safeSize = legacySingleLimit ? 100 : Math.min(Math.max(Number(pageSize) || 100, 10), 100);
      const offset = (safePage - 1) * safeSize;
      const rows = await request("/rest/v1/audit_logs?select=*&order=created_at.desc&limit=" + safeSize + "&offset=" + offset, {headers:headers(true)});
      return {success:true,page:safePage,pageSize:safeSize,hasMore:(rows || []).length === safeSize,logs:(rows || []).map(function(row){
        const details = row.details && typeof row.details === "object" ? row.details : {};
        return {dateTime:row.created_at, username:row.actor_username || row.actor_id || "-", action:row.action, relatedCaseId:row.target_id, targetTable:row.target_table || "", details:details, raw:row};
      })};
    }catch(err){
      return {success:false, logs:[], message:"تعذر تحميل سجل النشاطات حاليًا."};
    }
  }

  async function listUserRegions(){
    try{
      const rows = await request("/rest/v1/user_regions?select=user_id,regions(name)&order=user_id.asc", {headers:headers(true)});
      const map = {};
      (rows || []).forEach(function(row){
        const uid = row && row.user_id;
        const name = row && row.regions && row.regions.name;
        if(uid && name){ (map[uid] = map[uid] || []).push(String(name)); }
      });
      return map;
    }catch(_){ return {}; }
  }

  function normalizeProfile(row, regionMap, rolePermissionMap, userPermissionMap){
    const defs = roleDefaults(row.role_code);
    const active = row.is_active !== false && row.status !== "disabled" && !row.deleted_at;
    const roleCodeValue = roleCode(row.role_code || row.role);
    const roleOverrides = rolePermissionMap && rolePermissionMap[roleCodeValue] || {};
    const userOverrides = userPermissionMap && userPermissionMap[row.id] || {};
    const profile = Object.assign({
      userId: row.id,
      id: row.id,
      username: row.username || row.display_name || row.email || row.id,
      email: row.email || "",
      displayName: row.display_name || row.full_name || row.username || "",
      role: legacyRole(row.role_code || row.role),
      roleCode: row.role_code || row.role || "volunteer",
      active: active,
      isActive: active,
      deletedAt: row.deleted_at || null,
      allowedAllRegions: !!row.allowed_all_regions,
      allowedRegionsList: (regionMap && regionMap[row.id]) || [],
      allowedRegions: ((regionMap && regionMap[row.id]) || []).join("|"),
      bypassAddPassword: !!row.bypass_add_password,
      bypassEditPassword: !!row.bypass_edit_password,
      bypassDeletePassword: !!row.bypass_delete_password
    }, defs);
    Object.keys(roleOverrides).forEach(function(permission){
      profile[permission] = !!roleOverrides[permission];
    });
    Object.keys(PERMISSION_MAP).forEach(function(camel){
      const col = PERMISSION_MAP[camel];
      if(Object.prototype.hasOwnProperty.call(row, col) && row[col] !== null && row[col] !== undefined){
        profile[camel] = !!row[col];
      }
    });
    Object.keys(userOverrides).forEach(function(permission){
      profile[permission] = !!userOverrides[permission];
    });
    return profile;
  }

  async function listUsers(){
    let result;
    try{
      result = await request("/rest/v1/rpc/list_user_profiles_for_management_v610", {
        method:"POST", headers:headers(true), body:"{}"
      });
    }catch(error610){
      console.warn("V610 users RPC unavailable; trying V606 compatibility RPC", error610 && error610.message || error610);
      try{
        result = await request("/rest/v1/rpc/list_user_profiles_for_management_v606", {
          method:"POST", headers:headers(true), body:"{}"
        });
      }catch(error606){
        console.warn("V606 users RPC unavailable; trying V605 compatibility RPC", error606 && error606.message || error606);
        try{
          result = await request("/rest/v1/rpc/list_user_profiles_for_management_v605", {
            method:"POST", headers:headers(true), body:"{}"
          });
        }catch(error605){
          result = await request("/rest/v1/rpc/list_user_profiles_for_management_v604", {
            method:"POST", headers:headers(true), body:"{}"
          });
        }
      }
    }
    const profiles = Array.isArray(result) ? result : (result && Array.isArray(result.users) ? result.users : []);
    const users = profiles.map(function(row){
      const allowed = Array.isArray(row.allowed_regions) ? row.allowed_regions : [];
      const regionNames = allowed.map(function(region){ return typeof region === "string" ? region : (region && region.name || ""); }).filter(Boolean);
      const roleMap = {};
      roleMap[roleCode(row.role_code || row.role)] = row.role_permissions && typeof row.role_permissions === "object" ? row.role_permissions : {};
      const userMap = {};
      userMap[row.id] = row.profile_permissions && typeof row.profile_permissions === "object" ? row.profile_permissions : {};
      const regionMap = {}; regionMap[row.id] = regionNames;
      return normalizeProfile(row, regionMap, roleMap, userMap);
    });
    return {success:true, users:users, total:users.length};
  }

  async function updateUserProfile(payload){
    payload = payload || {};
    const isCreate = !payload.userId;
    if(isCreate && !payload.password){
      return {success:false, message:"كلمة المرور مطلوبة عند إنشاء مستخدم جديد"};
    }
    const body = {
      user_id: payload.userId || undefined,
      username: payload.username || null,
      password: isCreate ? payload.password : undefined,
      display_name: payload.displayName || payload.username || null,
      phone: payload.phone || null,
      role_code: roleCode(payload.role),
      is_active: payload.active !== false,
      allowed_regions: payload.allowedRegionsList || payload.allowedRegions || [],
      permissions: permissionPayloadFromCamel(payload)
    };
    if(payload.requestId || payload.request_id) body.request_id = payload.requestId || payload.request_id;
    if(Object.prototype.hasOwnProperty.call(payload,"allowedAllRegions")) body.allowed_all_regions=!!payload.allowedAllRegions;
    if(Object.prototype.hasOwnProperty.call(payload,"bypassAddPassword")) body.bypass_add_password=!!payload.bypassAddPassword;
    if(Object.prototype.hasOwnProperty.call(payload,"bypassEditPassword")) body.bypass_edit_password=!!payload.bypassEditPassword;
    if(Object.prototype.hasOwnProperty.call(payload,"bypassDeletePassword")) body.bypass_delete_password=!!payload.bypassDeletePassword;
    if(isCreate){
      const created = await edgeFunction("admin-create-user", body);
      return Object.assign({success:true, message:"تم إنشاء المستخدم بنجاح"}, created || {});
    }
    const updated = await edgeFunction("admin-update-user", body);
    document.dispatchEvent(new CustomEvent("sona3:request-permission-refresh", {detail:{targetUserId:payload.userId}}));
    const actor = window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser();
    if(actor && String(actor.id || actor.userId) === String(payload.userId)){
      try{
        await window.SONA3_SESSION_MANAGER.invalidatePermissions();
        if(typeof window.loadRegions === "function") await window.loadRegions();
      }catch(contextError){ console.warn("context refresh after user update failed", contextError); }
    }
    document.dispatchEvent(new CustomEvent("sona3:user-management-saved", {detail:{targetUserId:payload.userId, result:updated}}));
    if(payload.password){
      const passwordResult = await changeUserPassword(payload.userId, payload.password);
      if(!passwordResult || passwordResult.success === false){
        throw new Error(passwordResult && passwordResult.message || "تم تحديث بيانات المستخدم، لكن تعذر تغيير كلمة المرور. راجع نشر وظيفة تغيير كلمة المرور ثم أعد المحاولة.");
      }
    }
    return Object.assign({success:true, message:payload.password ? "تم تحديث المستخدم وتغيير كلمة المرور بنجاح" : "تم تحديث بيانات المستخدم بنجاح"}, updated || {});
  }

  async function disableUser(userId){
    if(!userId) return {success:false, message:"معرّف المستخدم غير موجود"};
    const result = await edgeFunction("admin-disable-user", {user_id:userId});
    return Object.assign({success:true, message:"تم تعطيل المستخدم بنجاح"}, result || {});
  }

  async function enableUser(userId){
    if(!userId) return {success:false, message:"معرّف المستخدم غير موجود"};
    const result = await edgeFunction("admin-enable-user", {user_id:userId});
    return Object.assign({success:true, message:"تم تفعيل المستخدم بنجاح"}, result || {});
  }

  async function safeDeleteUser(userId){
    if(!userId) return {success:false, message:"معرّف المستخدم غير موجود"};
    const result = await edgeFunction("admin-delete-user", {user_id:userId});
    return Object.assign({success:true, message:"تم حذف المستخدم حذفًا آمنًا مع الاحتفاظ بالبيانات المرتبطة"}, result || {});
  }

  async function restoreUser(userId){
    if(!userId) return {success:false, message:"معرّف المستخدم غير موجود"};
    const result = await edgeFunction("admin-restore-user", {user_id:userId});
    document.dispatchEvent(new CustomEvent("sona3:request-permission-refresh", {detail:{targetUserId:userId}}));
    return Object.assign({success:true, message:"تمت استعادة المستخدم بنجاح"}, result || {});
  }

  async function changeUserPassword(targetUserId, newPassword){
    if(!targetUserId || !newPassword) return {success:false, message:"بيانات تغيير كلمة المرور غير مكتملة"};
    try{
      const result = await edgeFunction("admin-change-user-password", {user_id:targetUserId, new_password:newPassword});
      return Object.assign({success:true, message:"تم تغيير كلمة المرور بنجاح"}, result || {});
    }catch(err){
      return {success:false, edgeFunctionRequired:true, message:err && err.message || "تعذر تغيير كلمة المرور حاليًا."};
    }
  }

  async function listRegionRecords(){
    const rows = await request("/rest/v1/regions?select=*&deleted_at=is.null&is_active=eq.true&order=name.asc", {headers:headers(true)});
    return {success:true, regions:(rows || []).map(r => r.name).filter(Boolean), records:rows || []};
  }
  async function addRegion(name){
    const rows = await request("/rest/v1/regions", {method:"POST", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify({name:String(name || "").trim(), is_active:true})});
    await audit("ADD_REGION", "regions", rows && rows[0] && rows[0].id, null, rows && rows[0]);
    return {success:true, region:rows && rows[0], message:"تمت إضافة المنطقة بنجاح"};
  }
  async function updateRegion(oldName, name){
    const rows = await request("/rest/v1/regions?name=eq." + enc(oldName), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify({name:String(name || "").trim(), updated_at:nowIso()})});
    await audit("UPDATE_REGION", "regions", oldName, {name:oldName}, {name});
    return {success:true, region:rows && rows[0], message:"تم تحديث المنطقة بنجاح"};
  }
  async function previewRegionDelete(name){
    return rpcV619("preview_region_delete_v619", {target_region_id:null,target_region_name:String(name || "")});
  }
  async function deleteRegion(name, reason){
    return rpcV619("delete_region_v619", {target_region_id:null,target_region_name:String(name || ""),reason:String(reason || "تعطيل المنطقة من لوحة الإدارة")});
  }

  function normalizeNotification(row){
    row = row || {};
    return {
      notificationId: row.id || row.legacy_notification_id || "",
      revision: row.revision || 1,
      enabled: row.enabled !== false && !row.deleted_at,
      title: row.title || "",
      body: row.body || row.message || "",
      type: row.notification_type || row.type || "toast",
      repeatMode: row.repeat_mode || row.repeatMode || "once",
      placement: row.placement || "afterLogin",
      level: row.level || "info",
      createdAt: row.created_at || ""
    };
  }
  async function listNotifications(activeOnly){
    let query = "/rest/v1/notifications?select=*&deleted_at=is.null&order=created_at.desc";
    if(activeOnly) query += "&enabled=eq.true";
    const rows = await request(query, {headers:headers(true)});
    return {success:true, notifications:(rows || []).map(normalizeNotification)};
  }
  async function saveNotification(notification){
    notification = notification || {};
    const id = notification.notificationId && !String(notification.notificationId).startsWith("ntf_") ? notification.notificationId : undefined;
    const body = {
      title: notification.title,
      body: notification.body || notification.message || "",
      message: notification.body || notification.message || "",
      notification_type: notification.type || notification.notification_type || "toast",
      type: notification.type || notification.notification_type || "toast",
      enabled: notification.enabled !== false,
      placement: notification.placement || "afterLogin",
      level: notification.level || "info",
      repeat_mode: notification.repeatMode || "once",
      repeatMode: notification.repeatMode || "once",
      revision: Number(notification.revision || 1) || 1,
      updated_by: currentUserId(),
      updated_at:nowIso()
    };
    let rows;
    if(id){
      rows = await request("/rest/v1/notifications?id=eq." + enc(id), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(body)});
    }else{
      body.created_by = currentUserId();
      rows = await request("/rest/v1/notifications", {method:"POST", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(body)});
    }
    await audit("SAVE_NOTIFICATION", "notifications", id || rows && rows[0] && rows[0].id, null, body);
    return {success:true, notification:rows && rows[0], message:"تم حفظ الإشعار بنجاح"};
  }
  async function updateNotificationStatus(id, enabled){
    const rows = await request("/rest/v1/notifications?id=eq." + enc(id), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify({enabled:!!enabled, updated_by:currentUserId(), updated_at:nowIso()})});
    await audit("UPDATE_NOTIFICATION_STATUS", "notifications", id, null, {enabled});
    return {success:true, notification:rows && rows[0], message: enabled ? "تم تفعيل الإشعار" : "تم إيقاف الإشعار"};
  }
  async function deleteNotification(id){
    const rows = await request("/rest/v1/notifications?id=eq." + enc(id), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify({enabled:false, deleted_at:nowIso(), updated_by:currentUserId(), updated_at:nowIso()})});
    await audit("DELETE_NOTIFICATION", "notifications", id, null, {deleted:true});
    return {success:true, notification:rows && rows[0], message:"تم حذف الإشعار بنجاح"};
  }

  function isUuid(value){
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
  }
  function normalizeDistribution(row, itemRows){
    row = row || {};
    return {
      id: row.id || "",
      legacyId: row.legacy_distribution_id || "",
      name: row.name || "",
      type: row.distribution_type || "",
      date: row.scheduled_date || "",
      mode: "general",
      notes: row.notes || "",
      status: row.distribution_status || "active",
      createdAt: row.created_at || "",
      updatedAt: row.updated_at || "",
      items: (itemRows || []).map(function(item){
        return {
          key: item.item_key || item.id || "",
          caseId: item.case_id || "",
          regionId: item.region_id || "",
        deliveryStatus: item.delivery_status || "غير محدد",
        deliveryNotes: item.delivery_notes || "",
        deliveredAt: item.delivered_at || "",
        supabaseCaseId: item.case_id || "",
        __distributionItemId:item.id || ""
      };
      })
    };
  }
  async function listDistributions(){
    const distributions = await request("/rest/v1/distributions?select=*&deleted_at=is.null&order=updated_at.desc", {headers:headers(true)});
    const ids = (distributions || []).map(function(row){ return row.id; }).filter(Boolean);
    let items = [];
    if(ids.length){
      items = await request("/rest/v1/distribution_items?select=*&distribution_id=in.(" + ids.map(enc).join(",") + ")", {headers:headers(true)});
    }
    const itemsByDistribution = {};
    (items || []).forEach(function(item){
      const id = item.distribution_id;
      if(id){ (itemsByDistribution[id] = itemsByDistribution[id] || []).push(item); }
    });
    return {success:true, campaigns:(distributions || []).map(function(row){ return normalizeDistribution(row, itemsByDistribution[row.id] || []); })};
  }
  async function saveDistribution(campaign){
    campaign = campaign || {};
    const existingId = isUuid(campaign.id) ? campaign.id : "";
    const payload = {
      name:String(campaign.name || "").trim(),
      distribution_type:campaign.type || null,
      distribution_status:campaign.status || "active",
      scheduled_date:campaign.date || null,
      notes:campaign.notes || null,
      updated_by:currentUserId(),
      updated_at:nowIso()
    };
    if(!payload.name) return {success:false, message:"اسم التوزيع مطلوب"};
    let rows;
    if(existingId){
      rows = await request("/rest/v1/distributions?id=eq." + enc(existingId), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(payload)});
    }else{
      payload.legacy_distribution_id = campaign.id && !isUuid(campaign.id) ? String(campaign.id) : ("DIST-" + Date.now());
      payload.created_by = currentUserId();
      rows = await request("/rest/v1/distributions", {method:"POST", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(payload)});
    }
    const saved = rows && rows[0];
    if(!saved || !saved.id) return {success:false, message:"تعذر حفظ التوزيع"};
    await request("/rest/v1/distribution_items?distribution_id=eq." + enc(saved.id), {method:"DELETE", headers:headers(true, {Prefer:"return=minimal"})});
    const itemRows = (campaign.items || []).map(function(item){
      return {
        distribution_id:saved.id,
        case_id:isUuid(item.supabaseCaseId) ? item.supabaseCaseId : (isUuid(item.caseId) ? item.caseId : null),
        item_key:String(item.key || item.caseId || ""),
        region_id:isUuid(item.regionId) ? item.regionId : null,
        delivery_status:item.deliveryStatus || "غير محدد",
        delivery_notes:item.deliveryNotes || null,
        delivered_at:item.deliveryStatus === "استلم" ? (item.deliveredAt || nowIso()) : null,
        delivered_by:item.deliveryStatus === "استلم" ? currentUserId() : null,
        updated_at:nowIso()
      };
    }).filter(function(item){ return item.item_key; });
    let savedItems = [];
    if(itemRows.length){
      savedItems = await request("/rest/v1/distribution_items", {method:"POST", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(itemRows)});
    }
    await audit("SAVE_DISTRIBUTION", "distributions", saved.id, null, {name:saved.name, items:itemRows.length});
    return {success:true, campaign:normalizeDistribution(saved, savedItems || []), message:"تم حفظ التوزيع بنجاح"};
  }
  async function previewDistributionDelete(id){
    if(!id) return {success:false, message:"معرّف التوزيع غير موجود"};
    return rpcV619("preview_distribution_delete_v619", {target_distribution_id:id});
  }
  async function deleteDistribution(id, reason){
    if(!id) return {success:false, message:"معرّف التوزيع غير موجود"};
    return rpcV619("delete_distribution_v619", {target_distribution_id:id,reason:String(reason || "حذف التوزيع من لوحة الإدارة")});
  }
  async function bulkUpdateDelivery(id, status, visibleIds, exceptionIds){
    return rpcV619("bulk_update_delivery_v619", {
      target_distribution_id:id, target_status:status,
      visible_item_ids:Array.isArray(visibleIds) ? visibleIds : null,
      exception_item_ids:Array.isArray(exceptionIds) ? exceptionIds : []
    });
  }

  function normalizeOutputTemplate(template, fieldsByTemplate){
    template = template || {};
    const cfg = template.config || {};
    const id = String(template.id || "");
    const outputType = String(cfg.outputType || template.template_type || "export_table");
    const active = template.is_active !== false && !template.deleted_at;
    if(!id || !active || outputType !== "export_table") return null;
    const fields = (fieldsByTemplate[id] || [])
      .filter(function(field){ return field && field.is_active !== false; })
      .sort(function(a,b){ return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0); })
      .map(function(field){ return String(field.source_field || field.field_key || "").trim(); })
      .filter(Boolean);
    return {
      templateId: "output:" + id,
      templateName: String(template.name_ar || template.name || template.template_name || template.template_key || "قالب"),
      fields: fields,
      createdAt: template.created_at || "",
      updatedAt: template.updated_at || "",
      isDefault:false,
      source:"output_templates"
    };
  }
  async function listExportTemplates(){
    const [outputRows, outputFields] = await Promise.all([
      request("/rest/v1/output_templates?select=*&deleted_at=is.null&order=sort_order.asc", {headers:headers(true)}).catch(function(){
        return request("/rest/v1/output_templates?select=*&order=sort_order.asc", {headers:headers(true)}).catch(function(){ return []; });
      }),
      request("/rest/v1/output_template_fields?select=*&order=sort_order.asc", {headers:headers(true)}).catch(function(){ return []; })
    ]);
    const fieldsByTemplate = {};
    (outputFields || []).forEach(function(field){
      const key = field && field.template_id;
      if(key){ (fieldsByTemplate[key] = fieldsByTemplate[key] || []).push(field); }
    });
    const outputTemplates = (outputRows || []).map(function(row){ return normalizeOutputTemplate(row, fieldsByTemplate); }).filter(function(t){ return t && t.templateId && t.templateName && t.fields && t.fields.length; });
    const seen = new Set();
    const templates = outputTemplates.filter(function(t){
      const key = t.templateId;
      if(seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return {success:true, templates:templates};
  }
  async function saveExportTemplate(template){
    template = template || {};
    const rawId = String(template.templateId || "");
    const outputId = rawId.indexOf("output:") === 0 ? rawId.slice(7) : "";
    const fields = Array.isArray(template.fields) ? template.fields.filter(Boolean) : [];
    const body = {
      template_key:cleanKey(template.templateKey, template.templateName),
      name_ar:template.templateName || "قالب",
      is_active:true,
      config:{outputType:"export_table", paperSize:"A4", orientation:"portrait", notes:""},
      updated_at:nowIso()
    };
    let rows;
    if(outputId){
      rows = await request("/rest/v1/output_templates?id=eq." + enc(outputId), {method:"PATCH", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(body)});
    }else{
      rows = await request("/rest/v1/output_templates", {method:"POST", headers:headers(true, {Prefer:"return=representation"}), body:JSON.stringify(body)});
    }
    const saved = rows && rows[0];
    const savedId = saved && saved.id || outputId;
    if(!savedId) return {success:false, message:"تعذر حفظ القالب"};
    await request("/rest/v1/output_template_fields?template_id=eq." + enc(savedId), {
      method:"PATCH",
      headers:headers(true, {Prefer:"return=minimal"}),
      body:JSON.stringify({is_active:false, updated_at:nowIso()})
    }).catch(function(){});
    if(fields.length){
      const fieldRows = fields.map(function(fieldKey, index){
        return {
          template_id:savedId,
          field_key:cleanKey(fieldKey, fieldKey),
          label_ar:String(fieldKey),
          source_field:String(fieldKey),
          is_active:true,
          sort_order:index + 1,
          config:{sourceType:"caseField", width:"", align:"right", required:false, notes:""},
          updated_at:nowIso()
        };
      });
      await request("/rest/v1/output_template_fields", {
        method:"POST",
        headers:headers(true, {Prefer:"return=minimal"}),
        body:JSON.stringify(fieldRows)
      });
    }
    await audit("SAVE_OUTPUT_TEMPLATE", "output_templates", savedId, null, {name:body.name_ar, fields:fields.length});
    return {success:true, templateId:"output:" + savedId, message:"تم حفظ قالب التصدير بنجاح"};
  }
  async function deleteExportTemplate(id){
    if(String(id || "").indexOf("output:") === 0){
      const outputId = String(id).slice(7);
      await request("/rest/v1/output_templates?id=eq." + enc(outputId), {
        method:"PATCH",
        headers:headers(true, {Prefer:"return=representation"}),
        body:JSON.stringify({is_active:false, deleted_at:nowIso(), updated_at:nowIso()})
      }).catch(function(){
        return request("/rest/v1/output_templates?id=eq." + enc(outputId), {
          method:"PATCH",
          headers:headers(true, {Prefer:"return=representation"}),
          body:JSON.stringify({is_active:false, updated_at:nowIso()})
        });
      });
      await audit("DELETE_OUTPUT_TEMPLATE", "output_templates", outputId, null, {deleted:true});
      return {success:true, message:"تم حذف قالب التصدير بنجاح"};
    }
    return {success:false, message:"اختر قالبًا محفوظًا من قوالب الإخراج لحذفه."};
  }

  window.SONA3_V070_SUPABASE_ADMIN_BRIDGE = Object.freeze({
    version:VERSION,
    request,
    listSettings,
    updateSettings,
    updateActionPasswords,
    listAuditLogs,
    listUsers,
    updateUserProfile,
    disableUser,
    enableUser,
    safeDeleteUser,
    restoreUser,
    changeUserPassword,
    listRegionRecords,
    addRegion,
    updateRegion,
    previewRegionDelete,
    deleteRegion,
    listNotifications,
    saveNotification,
    updateNotificationStatus,
    deleteNotification,
    listDistributions,
    saveDistribution,
    previewDistributionDelete,
    deleteDistribution,
    bulkUpdateDelivery,
    listExportTemplates,
    saveExportTemplate,
    deleteExportTemplate,
    cutoverMessage:CUTOVER_MESSAGE
  });
})();

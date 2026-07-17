/* Sona3 V6.0.3 — Users & Permissions Refactor
 * Keeps the existing database role codes and developer-center compatibility.
 */
(function(){
  "use strict";

  const ROLE_LABELS = Object.freeze({
    super_admin:"Owner",
    admin:"Admin",
    general_supervisor:"مشرف عام",
    region_manager:"مسئول منطقة",
    volunteer:"متطوع",
    medical_manager:"مسئول خدمات طبية"
  });
  const SETTINGS_CHILDREN = ["permCanManageUsers","permCanManagePasswords","permCanViewLogs","permCanManageRegions","permCanEditDesign","permCanManageNotifications"];
  const EXPORT_CHILDREN = ["permCanExportCSV","permCanExportExcel","permCanExportPDF","permCanExportImagesZip","permCanPrintCards","permCanManageTemplates"];
  const MEDICAL_CHILDREN = ["permCanAddMedical","permCanEditMedical","permCanApproveMedical","permCanDeleteMedical"];
  const ALL_PERMISSION_LABELS = Object.freeze({
    canView:"عرض الحالات", canDetailedSearch:"البحث التفصيلي", canAdd:"إضافة حالة", canEdit:"تعديل حالة", canDelete:"حذف حالة",
    canExport:"تفعيل التصدير", canExtractData:"دخول استخراج البيانات", canExportCSV:"تصدير CSV", canExportExcel:"تصدير Excel",
    canExportPDF:"تصدير PDF", canExportImagesZip:"تصدير صور الأرشيف", canPrintCards:"طباعة البطاقات", canManageTemplates:"إدارة القوالب",
    canSettings:"دخول الإعدادات", canManageUsers:"إدارة المستخدمين", canManagePasswords:"إدارة كلمات المرور", canViewLogs:"عرض سجل النشاطات",
    canManageRegions:"إدارة المناطق", canEditDesign:"تعديل التصميم", canManageNotifications:"إدارة مركز الإشعارات", canOpenOperationsCenter:"مركز العمليات والمزامنة",
    canManageDistribution:"إدارة التوزيع والتسليم", canDirectDeliveryOnly:"تسليم مباشر فقط",
    canViewMedical:"عرض الخدمات الطبية", canAddMedical:"إضافة طلب طبي", canEditMedical:"تعديل طلب طبي", canApproveMedical:"اعتماد طلب طبي",
    canDeleteMedical:"حذف/تعطيل طلب طبي", canManageMedical:"إدارة كاملة للخدمات الطبية",
    canManageSecurityOverrides:"إدارة التجاوزات الأمنية — Owner فقط",
    bypassAddPassword:"تجاوز باسورد الإضافة", bypassEditPassword:"تجاوز باسورد التعديل", bypassDeletePassword:"تجاوز باسورد الحذف"
  });

  function byId(id){ return document.getElementById(id); }
  function checked(id){ const el=byId(id); return !!(el && el.checked); }
  function setCheckedSafe(id,value){ const el=byId(id); if(el) el.checked=!!value; }
  function normalizeRole(value){
    const r=String(value||"").trim().toLowerCase().replace(/[\s\-]+/g,"_");
    if(["owner","superadmin","super_admin"].includes(r)) return "super_admin";
    if(["admin"].includes(r)) return "admin";
    if(["general_supervisor","supervisor"].includes(r)) return "general_supervisor";
    if(["region_manager","regional_manager"].includes(r)) return "region_manager";
    if(["medical_manager","medical"].includes(r)) return "medical_manager";
    return "volunteer";
  }
  function actorObject(){
    let user=window.currentUser || null;
    try{ if(!user && typeof currentUser!=="undefined") user=currentUser; }catch(_){ }
    if(!user){ try{ user=JSON.parse(localStorage.getItem("currentUser")||"null"); }catch(_){ } }
    return user || {};
  }
  function actorRole(){
    const u=actorObject();
    return normalizeRole(u.roleCode || u.role_code || u.role || "");
  }
  function actorIsOwner(){ return actorRole()==="super_admin"; }
  function canManageUsers(){
    return actorIsOwner() || (typeof window.userHasPermission==="function" && window.userHasPermission("canManageUsers"));
  }
  function esc(value){
    if(typeof window.escapeText==="function") return window.escapeText(value);
    return String(value==null?"":value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function userById(id){
    const rows=window.settingsUsers || (typeof settingsUsers!=="undefined" ? settingsUsers : []);
    return (rows||[]).find(x=>String(x.userId)===String(id));
  }
  function setDependencyVisual(id, locked, reason){
    const input=byId(id); if(!input) return;
    const label=input.closest("label");
    input.disabled=false; // selectable in the editor; dependencies are applied automatically.
    input.setAttribute("aria-describedby", locked ? "permissionDependencyHint" : "");
    if(label){
      label.classList.remove("permission-dependent-disabled","permission-locked","is-locked");
      label.classList.toggle("permission-auto-parent",!!locked);
      if(reason) label.dataset.dependencyHint=reason; else delete label.dataset.dependencyHint;
      label.removeAttribute("title");
    }
  }
  function ensureParentForChild(childId,parentId){
    const child=byId(childId);
    if(!child || child.dataset.v603ParentBound) return;
    child.dataset.v603ParentBound="1";
    child.addEventListener("change",function(){
      if(child.checked) setCheckedSafe(parentId,true);
      window.syncPermissionDependenciesV603();
    });
  }

  window.syncPermissionDependenciesV603=function(){
    const roleSelect=byId("userFormRole");
    if(roleSelect){
      Array.from(roleSelect.options||[]).forEach(option=>{
        const role=normalizeRole(option.value);
        option.disabled=!actorIsOwner() && role==="super_admin";
      });
    }
    SETTINGS_CHILDREN.forEach(id=>{
      ensureParentForChild(id,"permCanSettings");
      if(checked(id)) setCheckedSafe("permCanSettings",true);
      setDependencyVisual(id,!checked("permCanSettings"),"سيتم تفعيل دخول الإعدادات تلقائيًا عند اختيار هذه الصلاحية");
    });
    ensureParentForChild("permCanExtractData","permCanExport");
    if(checked("permCanExtractData")) setCheckedSafe("permCanExport",true);
    EXPORT_CHILDREN.forEach(id=>{
      const el=byId(id);
      if(el && !el.dataset.v603ExtractBound){
        el.dataset.v603ExtractBound="1";
        el.addEventListener("change",function(){
          if(el.checked){ setCheckedSafe("permCanExport",true); setCheckedSafe("permCanExtractData",true); }
          window.syncPermissionDependenciesV603();
        });
      }
      if(checked(id)){ setCheckedSafe("permCanExport",true); setCheckedSafe("permCanExtractData",true); }
      setDependencyVisual(id,!checked("permCanExtractData"),"سيتم تفعيل التصدير ودخول الاستخراج تلقائيًا");
    });
    MEDICAL_CHILDREN.forEach(id=>{
      ensureParentForChild(id,"permCanViewMedical");
      if(checked(id)) setCheckedSafe("permCanViewMedical",true);
      setDependencyVisual(id,!checked("permCanViewMedical"),"سيتم تفعيل عرض الخدمات الطبية تلقائيًا");
    });
    if(checked("permCanManageMedical")){
      setCheckedSafe("permCanViewMedical",true);
      MEDICAL_CHILDREN.forEach(id=>setCheckedSafe(id,true));
    }
    if(checked("permCanManageDistribution") && checked("permCanDirectDeliveryOnly")) setCheckedSafe("permCanDirectDeliveryOnly",false);
    ["permCanManageDistribution","permCanDirectDeliveryOnly"].forEach(id=>{
      const el=byId(id); if(!el || el.dataset.v603MutualBound) return;
      el.dataset.v603MutualBound="1";
      el.addEventListener("change",function(){
        if(!el.checked) return;
        setCheckedSafe(id==="permCanManageDistribution"?"permCanDirectDeliveryOnly":"permCanManageDistribution",false);
      });
    });

    // Protected administrative permissions remain fully editable for Owner and
    // visibly read-only for every other role. The Edge Function repeats this
    // protection server-side.
    ["permCanSettings",...SETTINGS_CHILDREN].forEach(id=>{
      const input=byId(id); if(!input) return;
      const locked=!actorIsOwner();
      input.disabled=locked;
      const label=input.closest("label");
      if(label){
        label.classList.toggle("permission-dependent-disabled",locked);
        if(locked) label.title="هذه الصلاحية لا يعدلها إلا Owner"; else label.removeAttribute("title");
      }
    });

    // V6.0.9: Security Overrides are Owner-only in UI and database.
    ["userFormAllowedAllRegions","permBypassAddPassword","permBypassEditPassword","permBypassDeletePassword"].forEach(id=>{
      const input=byId(id); if(!input) return;
      const locked=!actorIsOwner();
      input.disabled=locked;
      input.setAttribute("aria-disabled",locked?"true":"false");
      const label=input.closest("label") || input.parentElement;
      if(label){
        label.classList.toggle("permission-dependent-disabled",locked);
        if(locked) label.title="Security Override — متاح للـ Owner فقط"; else label.removeAttribute("title");
      }
    });
  };
  window.syncPermissionDependencies=window.syncPermissionDependenciesV603;
  window.syncSettingsPermissionDependencies=window.syncPermissionDependenciesV603;

  function permissionValue(user,key){
    if(!user) return false;
    if(Object.prototype.hasOwnProperty.call(user,key)) return !!user[key];
    return false;
  }
  function permissionSummary(user){
    const groups=[
      ["الحالات والبحث",["canView","canDetailedSearch","canAdd","canEdit","canDelete"]],
      ["الاستخراج والطباعة",["canExport","canExtractData","canExportCSV","canExportExcel","canExportPDF","canExportImagesZip","canPrintCards","canManageTemplates"]],
      ["الإدارة والإعدادات",["canSettings","canManageUsers","canManagePasswords","canViewLogs","canManageRegions","canEditDesign","canManageNotifications","canOpenOperationsCenter"]],
      ["التوزيع",["canManageDistribution","canDirectDeliveryOnly"]],
      ["الخدمات الطبية",["canViewMedical","canAddMedical","canEditMedical","canApproveMedical","canDeleteMedical","canManageMedical"]],
      ["تجاوز كلمات المرور",["bypassAddPassword","bypassEditPassword","bypassDeletePassword"]]
    ];
    return groups.map(([title,keys])=>`<section class="v603-perm-view-group"><h4>${esc(title)}</h4><div class="v603-perm-view-grid">${keys.map(key=>`<span class="v603-perm-state ${permissionValue(user,key)?"on":"off"}">${permissionValue(user,key)?"✓":"—"} ${esc(ALL_PERMISSION_LABELS[key]||key)}</span>`).join("")}</div></section>`).join("");
  }
  function ensurePermissionsModal(){
    let modal=byId("v603PermissionsViewModal");
    if(modal) return modal;
    modal=document.createElement("div");
    modal.id="v603PermissionsViewModal";
    modal.className="v603-modal-backdrop";
    modal.innerHTML=`<div class="v603-modal-card" role="dialog" aria-modal="true" aria-labelledby="v603PermissionsViewTitle"><button type="button" class="v603-modal-close" aria-label="إغلاق" onclick="closeUserPermissionsV603()">×</button><h3 id="v603PermissionsViewTitle">عرض الصلاحيات</h3><div id="v603PermissionsViewBody"></div><div class="v603-modal-actions"><button type="button" class="btn btn-light" onclick="closeUserPermissionsV603()">إغلاق</button></div></div>`;
    modal.addEventListener("click",e=>{ if(e.target===modal) window.closeUserPermissionsV603(); });
    document.body.appendChild(modal);
    return modal;
  }
  window.viewUserPermissionsV603=function(userId){
    const user=userById(userId); if(!user){ window.showToast&&window.showToast("لم يتم العثور على المستخدم","error"); return; }
    const modal=ensurePermissionsModal();
    byId("v603PermissionsViewTitle").textContent="صلاحيات: "+(user.username||"");
    byId("v603PermissionsViewBody").innerHTML=permissionSummary(user);
    modal.classList.add("open"); document.body.classList.add("v603-modal-open");
  };
  window.closeUserPermissionsV603=function(){ const modal=byId("v603PermissionsViewModal"); if(modal) modal.classList.remove("open"); document.body.classList.remove("v603-modal-open"); };

  window.toggleUserActivationV603=async function(userId){
    if(!canManageUsers()){ window.showPermissionDenied&&window.showPermissionDenied(); return; }
    const user=userById(userId); if(!user) return;
    const action=user.active?"تعطيل":"تفعيل";
    if(!confirm(`${action} المستخدم ${user.username}؟\nلن يتم حذف أي حالة أو منطقة أو سجل مرتبط به.`)) return;
    const bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    const method=user.active?"disableUser":"enableUser";
    try{
      window.showLoader&&window.showLoader(`جاري ${action} المستخدم...`);
      const result=await bridge[method](userId);
      window.hideLoader&&window.hideLoader();
      window.showToast&&window.showToast(result.message||`تم ${action} المستخدم`,"success");
      if(typeof window.loadUsersForSettings==="function") await window.loadUsersForSettings(true,{silent:true});
    }catch(error){ window.hideLoader&&window.hideLoader(); window.showToast&&window.showToast(error.message||"تعذر تنفيذ العملية","error",7000); }
  };
  window.safeDeleteUserV603=async function(userId){
    if(!actorIsOwner()){ window.showPermissionDenied&&window.showPermissionDenied(); return; }
    const user=userById(userId); if(!user) return;
    if(normalizeRole(user.role)==="super_admin" && String(user.userId)===String(actorObject().userId||actorObject().id||"")){
      window.showToast&&window.showToast("لا يمكن حذف حساب Owner المستخدم حاليًا","warning"); return;
    }
    const phrase=prompt(`حذف آمن للمستخدم ${user.username}\nسيتم منع دخوله وإخفاؤه من القائمة النشطة، مع الاحتفاظ بكل الحالات والمناطق والسجلات المرتبطة به.\nاكتب اسم المستخدم للتأكيد:`);
    if(phrase!==String(user.username||"")) return;
    const bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.safeDeleteUser!=="function"){ window.showToast&&window.showToast("وظيفة الحذف الآمن غير منشورة","error"); return; }
    try{
      window.showLoader&&window.showLoader("جاري تنفيذ الحذف الآمن...");
      const result=await bridge.safeDeleteUser(userId);
      window.hideLoader&&window.hideLoader();
      window.showToast&&window.showToast(result.message||"تم الحذف الآمن","success");
      if(typeof window.loadUsersForSettings==="function") await window.loadUsersForSettings(true,{silent:true});
    }catch(error){ window.hideLoader&&window.hideLoader(); window.showToast&&window.showToast(error.message||"تعذر الحذف الآمن","error",7000); }
  };

  window.sona3UserRoleLabel=function(user){ return ROLE_LABELS[normalizeRole(user&&user.role)] || "-"; };

  window.renderSettingsUsers=function(){
    const box=byId("usersResults"); if(!box) return;
    const rows=(window.settingsUsers || (typeof settingsUsers!=="undefined"?settingsUsers:[]) || []).filter(user=>!user.deletedAt);
    if(!rows.length){ box.innerHTML='<div class="result-card">لا يوجد مستخدمون للعرض</div>'; return; }
    box.innerHTML=`<div class="v603-users-table-wrap"><table class="v603-users-table"><thead><tr><th>المستخدم</th><th>النوع</th><th>النطاق</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${rows.map(user=>{
      const regions=(typeof window.sona3UserAllowedRegions==="function"?window.sona3UserAllowedRegions(user):(user.allowedRegionsList||[]))||[];
      const scope=user.allowedAllRegions?"كل المناطق":(regions.length?regions.join("، "):"بدون مناطق محددة");
      const id=esc(user.userId||"");
      return `<tr><td><strong>${esc(user.username||"-")}</strong>${user.displayName&&user.displayName!==user.username?`<small>${esc(user.displayName)}</small>`:""}</td><td><span class="v603-role-badge">${esc(ROLE_LABELS[normalizeRole(user.role)]||user.role||"-")}</span></td><td>${esc(scope)}</td><td><span class="v603-status ${user.active?"on":"off"}">${user.active?"مفعل":"موقوف"}</span></td><td><div class="v603-user-actions"><button type="button" class="mini-btn" onclick="viewUserPermissionsV603('${id}')">عرض الصلاحيات</button><button type="button" class="mini-btn mini-edit" onclick="editUserInForm('${id}')">تعديل المستخدم والصلاحيات</button><button type="button" class="mini-btn ${user.active?"mini-warn":"mini-success"}" onclick="toggleUserActivationV603('${id}')">${user.active?"تعطيل":"تفعيل"}</button>${actorIsOwner()?`<button type="button" class="mini-btn mini-delete" onclick="safeDeleteUserV603('${id}')">حذف آمن</button>`:""}</div></td></tr>`;
    }).join("")}</tbody></table></div>`;
  };

  // Force a fresh list after each management operation; do not reuse the previous user's cache.
  const originalLoad=window.loadUsersForSettings;
  window.loadUsersForSettings=async function(force, options){
    const silent=!!(options&&options.silent);
    if(!canManageUsers()){ window.showPermissionDenied&&window.showPermissionDenied(); return; }
    if(force){
      try{ if(typeof settingsUsers!=="undefined") settingsUsers=[]; }catch(_){ }
      window.settingsUsers=[];
    }
    const bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.listUsers!=="function") return originalLoad&&originalLoad();
    try{
      if(!silent) window.showLoader&&window.showLoader("جاري تحميل المستخدمين...");
      const result=await bridge.listUsers();
      if(!silent) window.hideLoader&&window.hideLoader();
      if(!result.success) throw new Error(result.message||"تعذر تحميل المستخدمين");
      const rows=result.users||[];
      try{ settingsUsers=rows; }catch(_){ }
      window.settingsUsers=rows;
      window.renderSettingsUsers();
      return rows;
    }catch(error){ if(!silent) window.hideLoader&&window.hideLoader(); if(!silent) window.showToast&&window.showToast(error.message||"تعذر تحميل المستخدمين","error",7000); else console.warn("silent users refresh failed",error); }
  };

  function updateRoleLabels(){
    const select=byId("userFormRole"); if(!select) return;
    Array.from(select.options||[]).forEach(option=>{ option.textContent=ROLE_LABELS[normalizeRole(option.value)]||option.textContent; });
  }
  function bind(){
    updateRoleLabels();
    ["permCanSettings","permCanExport","permCanExtractData","permCanViewMedical","permCanManageMedical",...SETTINGS_CHILDREN,...EXPORT_CHILDREN,...MEDICAL_CHILDREN].forEach(id=>{
      const el=byId(id); if(!el || el.dataset.v603GenericBound) return;
      el.dataset.v603GenericBound="1";
      el.addEventListener("change",window.syncPermissionDependenciesV603);
    });
    window.syncPermissionDependenciesV603();
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",bind,{once:true}); else bind();
})();

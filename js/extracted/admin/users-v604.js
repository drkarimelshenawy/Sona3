/* Sona3 V6.0.6 — complete user registry, status filters and Owner-safe management UI. */
(function(){
  "use strict";
  if(window.__SONA3_USERS_V606__) return;
  window.__SONA3_USERS_V606__=true;

  const ROLE_LABELS={super_admin:"Owner",admin:"Admin",general_supervisor:"مشرف عام",region_manager:"مسئول منطقة",volunteer:"متطوع",medical_manager:"مسئول خدمات طبية"};
  let activeFilter="total";

  function esc(v){return typeof window.escapeText==="function"?window.escapeText(v):String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function roleCode(v){const r=String(v||"").toLowerCase().trim().replace(/[\s-]+/g,"_");return r==="owner"||r==="superadmin"?"super_admin":r;}
  function actor(){try{return window.currentUser||JSON.parse(localStorage.getItem("currentUser")||"null")||{};}catch(_){return window.currentUser||{};}}
  function isOwner(){const u=actor();return roleCode(u.roleCode||u.role_code||u.role)==="super_admin";}
  function rows(){try{return window.settingsUsers||(typeof settingsUsers!=="undefined"?settingsUsers:[])||[];}catch(_){return window.settingsUsers||[];}}
  function regionsOf(user){return typeof window.sona3UserAllowedRegions==="function"?(window.sona3UserAllowedRegions(user)||[]):(user.allowedRegionsList||[]);}
  function statusOf(user){if(user.deletedAt||user.deleted_at||String(user.status||"").toLowerCase()==="deleted")return {key:"deleted",label:"محذوف آمنًا"};if(user.active||user.isActive)return {key:"active",label:"مفعل"};return {key:"disabled",label:"موقوف"};}
  function filteredUsers(users){return activeFilter==="total"?users:users.filter(user=>statusOf(user).key===activeFilter);}

  window.setUsersStatusFilterV606=function(filter){
    activeFilter=["total","active","disabled","deleted"].includes(filter)?filter:"total";
    window.renderSettingsUsers();
  };

  function userActionsHtml(user,id,deleted,compact){
    const buttons = [
      `<button type="button" class="mini-btn" onclick="viewUserPermissionsV603('${id}')">عرض الصلاحيات</button>`
    ];
    if(deleted){
      if(isOwner()) buttons.push(`<button type="button" class="mini-btn mini-success" onclick="restoreUserV610('${id}')">استعادة المستخدم</button>`);
      else buttons.push('<span class="v604-user-archived-note">محفوظ للسجلات فقط</span>');
    }else{
      buttons.push(`<button type="button" class="mini-btn mini-edit" onclick="editUserInForm('${id}')">تعديل المستخدم والصلاحيات</button>`);
      buttons.push(`<button type="button" class="mini-btn ${user.active?"mini-warn":"mini-success"}" onclick="toggleUserActivationV603('${id}')">${user.active?"تعطيل":"تفعيل"}</button>`);
      if(isOwner()) buttons.push(`<button type="button" class="mini-btn mini-delete" onclick="safeDeleteUserV603('${id}')">حذف آمن</button>`);
    }
    if(!compact) return `<div class="v603-user-actions">${buttons.join("")}</div>`;
    return `<details class="v620-user-actions-menu"><summary aria-label="إجراءات المستخدم" title="الإجراءات">⋮</summary><div class="v620-user-actions-popover">${buttons.join("")}</div></details>`;
  }

  window.renderSettingsUsers=function(){
    const box=document.getElementById("usersResults");if(!box)return;
    const users=rows().slice().sort((a,b)=>String(a.username||"").localeCompare(String(b.username||""),"ar"));
    if(!users.length){box.innerHTML='<div class="result-card">لا يوجد مستخدمون للعرض</div>';return;}
    const counts={total:users.length,active:0,disabled:0,deleted:0};
    users.forEach(u=>counts[statusOf(u).key]++);
    const labels={total:"الإجمالي",active:"المفعل",disabled:"الموقوف",deleted:"المحذوف آمنًا"};
    const summary='<div class="v606-users-summary" role="group" aria-label="فلترة المستخدمين">'+["total","active","disabled","deleted"].map(key=>
      `<button type="button" class="v606-user-filter ${key} ${activeFilter===key?"is-active":""}" onclick="setUsersStatusFilterV606('${key}')" aria-pressed="${activeFilter===key}"><span>${labels[key]}</span><strong>${counts[key]}</strong></button>`
    ).join("")+'</div>';
    const visible=filteredUsers(users);
    const tableRows=[];
    const cards=[];
    visible.forEach(user=>{
      const id=esc(user.userId||user.id||"");
      const role=roleCode(user.roleCode||user.role||"");
      const roleLabel=ROLE_LABELS[role]||role||"-";
      const status=statusOf(user);
      const scope=user.allowedAllRegions?"كل المناطق":(regionsOf(user).join("، ")||"بدون مناطق محددة");
      const deleted=status.key==="deleted";
      const displayName=user.displayName&&user.displayName!==user.username?user.displayName:"";
      tableRows.push(`<tr class="v604-user-row ${deleted?"is-deleted":""}" data-user-status="${status.key}"><td><strong>${esc(user.username||"-")}</strong>${displayName?`<small>${esc(displayName)}</small>`:""}</td><td><span class="v603-role-badge">${esc(roleLabel)}</span></td><td>${esc(scope)}</td><td><span class="v603-status ${status.key}">${esc(status.label)}</span></td><td>${userActionsHtml(user,id,deleted,false)}</td></tr>`);
      cards.push(`<article class="v620-user-card ${deleted?"is-deleted":""}" data-user-status="${status.key}"><div class="v620-user-card-head"><div class="v620-user-identity"><strong>${esc(user.username||"-")}</strong>${displayName?`<small>${esc(displayName)}</small>`:""}</div>${userActionsHtml(user,id,deleted,true)}</div><div class="v620-user-card-meta"><span class="v603-role-badge">${esc(roleLabel)}</span><span class="v603-status ${status.key}">${esc(status.label)}</span></div><dl><div><dt>نطاق المناطق</dt><dd>${esc(scope)}</dd></div></dl></article>`);
    });
    const empty=`<div class="result-card v606-filter-empty">لا يوجد مستخدمون ضمن فلتر «${labels[activeFilter]}»</div>`;
    box.innerHTML=summary+(visible.length?`<div class="v603-users-table-wrap v620-users-desktop"><table class="v603-users-table"><thead><tr><th>المستخدم</th><th>النوع</th><th>نطاق المناطق</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>${tableRows.join("")}</tbody></table></div><div class="v620-users-cards" aria-label="قائمة المستخدمين">${cards.join("")}</div>`:empty);
  };

  const originalEdit=window.editUserInForm;
  window.editUserInForm=function(userId){
    const user=rows().find(u=>String(u.userId||u.id)===String(userId));
    if(user&&user.deletedAt){window.showToast&&window.showToast("المستخدم محذوف حذفًا آمنًا ولا يمكن تعديله.","warning",5000);return;}
    return originalEdit&&originalEdit(userId);
  };
  try{editUserInForm=window.editUserInForm;}catch(_){ }

  window.restoreUserV610=async function(userId){
    if(!isOwner()){ window.showPermissionDenied&&window.showPermissionDenied(); return; }
    if(!confirm("استعادة المستخدم المحذوف آمنًا وإعادة تفعيله؟")) return;
    const bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge||typeof bridge.restoreUser!=="function"){ window.showToast&&window.showToast("خدمة الاستعادة غير متاحة", "error"); return; }
    try{
      window.showLoader&&window.showLoader("جاري استعادة المستخدم...");
      const result=await bridge.restoreUser(userId);
      window.hideLoader&&window.hideLoader();
      window.showToast&&window.showToast(result.message||"تمت استعادة المستخدم", "success");
      if(typeof window.loadUsersForSettings==="function") await window.loadUsersForSettings(true,{silent:true});
    }catch(error){ window.hideLoader&&window.hideLoader(); window.showToast&&window.showToast(error.message||"تعذر استعادة المستخدم", "error",7000); }
  };

  document.addEventListener("sona3:session-ready",function(){
    // Reset only the visual filter. User rows are owned by loadUsersForSettings;
    // clearing them here could race with the fresh Supabase response.
    activeFilter="total";
  });
  document.addEventListener("sona3:user-management-saved",function(){
    if(document.getElementById("usersResults") && typeof window.loadUsersForSettings==="function") window.loadUsersForSettings(true,{silent:true});
  });
})();

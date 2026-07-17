/* Sona3 V6.0.7 — final compatibility and permission runtime. */
(function(){
  "use strict";
  if(window.__SONA3_V607_RELEASE_RUNTIME__) return;
  window.__SONA3_V607_RELEASE_RUNTIME__ = true;

  function has(permission){
    if(window.SONA3_SESSION_MANAGER && typeof window.SONA3_SESSION_MANAGER.hasPermission === "function"){
      return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    }
    return typeof window.userHasPermission === "function" && window.userHasPermission(permission);
  }
  function medicalHas(permission){
    return has("canManageMedical") || has(permission);
  }
  function setControlState(control, allowed, message){
    if(!control) return;
    control.dataset.permissionLocked = allowed ? "false" : "true";
    control.classList.toggle("v607-permission-disabled", !allowed);
    control.setAttribute("aria-disabled", allowed ? "false" : "true");
    if("disabled" in control) control.disabled = !allowed;
    if(!allowed) control.title = message || "غير متاح وفق صلاحيات المستخدم";
    else if(control.title === "غير متاح وفق صلاحيات المستخدم" || control.title.indexOf("صلاحية") !== -1) control.title = "";
  }

  function applyMedicalPermissions(root){
    root = root && root.querySelectorAll ? root : document;
    var addAllowed = medicalHas("canAddMedical");
    var editAllowed = medicalHas("canEditMedical");
    var approveAllowed = medicalHas("canApproveMedical");
    var deleteAllowed = medicalHas("canDeleteMedical");

    var add = root.querySelector ? root.querySelector("#medAddBtn") : null;
    if(add) setControlState(add, addAllowed, "ليس لديك صلاحية إضافة طلب طبي");
    var save = root.querySelector ? root.querySelector("#medSaveBtn") : null;
    if(save){
      var form = document.getElementById("medForm");
      var editing = !!(form && form.dataset.id);
      var approvalOnly = !!(form && form.dataset.approvalOnly === "1");
      var allowed = editing ? (approvalOnly ? approveAllowed : editAllowed) : addAllowed;
      setControlState(save, allowed, approvalOnly ? "ليس لديك صلاحية اعتماد الطلب الطبي" : "ليس لديك صلاحية حفظ الطلب الطبي");
    }
    (root.querySelectorAll ? root.querySelectorAll("#medicalPage [data-edit]") : []).forEach(function(btn){
      setControlState(btn, editAllowed || approveAllowed, "ليس لديك صلاحية تعديل أو اعتماد الطلب الطبي");
    });
    (root.querySelectorAll ? root.querySelectorAll("#medicalPage [data-del]") : []).forEach(function(btn){
      setControlState(btn, deleteAllowed, "ليس لديك صلاحية حذف الطلب الطبي");
    });
  }

  function styleRecentModal(){
    var modal = document.getElementById("v409RecentCaseModal");
    if(!modal) return;
    modal.classList.add("v607-recent-case-modal");
    var box = modal.querySelector(".modal-box");
    if(box) box.classList.add("v607-recent-case-modal-box");
    var body = document.getElementById("v409RecentModalBody");
    if(body) body.classList.add("v607-recent-case-modal-body");
  }

  var oldOpenRecent = window.v416OpenRecentCase;
  if(typeof oldOpenRecent === "function" && !oldOpenRecent.__v607Wrapped){
    var wrapped = async function(){
      var result = await oldOpenRecent.apply(this, arguments);
      styleRecentModal();
      return result;
    };
    wrapped.__v607Wrapped = true;
    wrapped.__v607Original = oldOpenRecent;
    window.v416OpenRecentCase = wrapped;
  }

  document.addEventListener("click", function(event){
    var target = event.target && event.target.closest ? event.target.closest("#medicalPage [data-permission-locked='true'], #medModal [data-permission-locked='true']") : null;
    if(!target) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if(typeof window.showPermissionDenied === "function") window.showPermissionDenied(target.title || "ليس لديك الصلاحية الطبية المطلوبة");
  }, true);

  function refresh(){
    applyMedicalPermissions(document);
    styleRecentModal();
  }

  var observer = new MutationObserver(function(mutations){
    mutations.forEach(function(mutation){
      Array.prototype.forEach.call(mutation.addedNodes || [], function(node){
        if(node && node.nodeType === 1){
          applyMedicalPermissions(node);
          if(node.id === "v409RecentCaseModal" || (node.querySelector && node.querySelector("#v409RecentCaseModal"))) styleRecentModal();
        }
      });
    });
  });

  function boot(){
    refresh();
    if(document.body) observer.observe(document.body,{childList:true,subtree:true});
    document.addEventListener("sona3:permissions-changed", refresh);
    document.addEventListener("sona3:session-ready", refresh);
    if(window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getSession()){
      window.SONA3_SESSION_MANAGER.refreshContext(true).then(refresh).catch(function(){});
    }
  }

  window.SONA3_V607 = Object.freeze({
    version:"6.0.7",
    releaseCode:"v607-permissions-health-stable-20260714",
    refreshPermissions:refresh,
    hasPermission:has
  });

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",boot,{once:true});
  else boot();
})();

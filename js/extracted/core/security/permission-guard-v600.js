/* Sona3 V6.0.2 — hard UI locks. Locked controls do not execute handlers or data loads. */
(function(){
  "use strict";
  if(window.SONA3_PERMISSION_GUARD) return;

  var RULES = [
    [".tab-btn[data-tab='search'],[data-az-tab='search']","canView"],
    [".tab-btn[data-tab='add'],#homeAddTile,#quickAddBtn,#sideAddItem,[data-az-tab='add']","canAdd"],
    [".tab-btn[data-tab='manage'],[data-az-tab='manage']","canView"],
    [".tab-btn[data-tab='extract'],#homeExtractTile,[data-az-tab='extract']","canExtractData"],
    [".tab-btn[data-tab='distribution'],#homeDistributionTile,#sideDistributionItem,[data-az-tab='distribution']","canOpenDistribution"],
    ["#homeDetailedResearchTile,#sideDetailedResearchItem,[data-az-tab='detailedResearch']","canDetailedSearch"],
    [".tab-btn[data-tab='medical'],#homeMedicalTile,#sideMedicalItem,[data-az-tab='medical']","canViewMedical"],
    ["#sideOperationsCenterItem,#operationsTopButton","canOpenOperationsCenter"],
    [".tab-btn[data-tab='settings'],#sideSettingsItem,[data-az-tab='settings']","canOpenSettings"],
    ["#sideNotificationsSettingsItem,[onclick*=\"openSettingsSection('notifications')\"],[onclick*=\"switchSettingsSection('notifications')\"]","canManageNotifications"],
    ["#exportSearchBtn,[onclick*='exportManageCSV'],[onclick*='exportAllCSV'],[onclick*='exportMissingDataCSV'],[onclick*='exportSelectedCasesCSV']","canExportCSV"],
    ["[onclick*='exportManageExcel'],[onclick*='exportAllExcel'],[onclick*='exportMissingDataExcel'],[onclick*='exportSelectedCasesExcel']","canExportExcel"],
    ["[onclick*='previewManagePDF'],[onclick*='exportSelectedCasesPDF']","canExportPDF"],
    ["[onclick*='exportCardsZip']","canExportImagesZip"],
    ["[onclick*='previewCardsPrint'],[onclick*='printCardsA4'],[onclick*='downloadCardsPdfDirect']","canPrintCards"],
    ["[onclick*='saveExportTemplate'],[onclick*='deleteExportTemplate']","canManageTemplates"],
    ["[onclick*=" + '"' + "openSettingsSection('users')" + '"' + "],[onclick*=" + '"' + "switchSettingsSection('users')" + '"' + "]","canManageUsers"],
    ["[onclick*=" + '"' + "openSettingsSection('passwords')" + '"' + "],[onclick*=" + '"' + "switchSettingsSection('passwords')" + '"' + "]","canManagePasswords"],
    ["[onclick*=" + '"' + "openSettingsSection('logs')" + '"' + "],[onclick*=" + '"' + "switchSettingsSection('logs')" + '"' + "]","canViewLogs"],
    ["[onclick*=" + '"' + "openSettingsSection('regions')" + '"' + "],[onclick*=" + '"' + "switchSettingsSection('regions')" + '"' + "]","canManageRegions"],
    ["[onclick*=" + '"' + "openSettingsSection('design')" + '"' + "],[onclick*=" + '"' + "switchSettingsSection('design')" + '"' + "]","canEditDesign"]
  ];
  var GUARDED_FUNCTIONS = {
    performSearch:"canView", submitForm:"canAdd", saveEdit:"canEdit", deleteCase:"canDelete",
    exportSearchCSV:"canExportCSV", exportManageCSV:"canExportCSV", exportAllCSV:"canExportCSV",
    exportSelectedCasesCSV:"canExportCSV", exportSelectedCasesExcel:"canExportExcel",
    exportSelectedCasesPDF:"canExportPDF", previewManagePDF:"canExportPDF",
    openDetailedResearch:"canDetailedSearch", openMedicalServices:"canViewMedical"
  };

  function has(permission){
    if(window.SONA3_SESSION_MANAGER) return window.SONA3_SESSION_MANAGER.hasPermission(permission);
    return typeof window.userHasPermission === "function" && window.userHasPermission(permission);
  }
  function lock(el, permission){
    if(!el) return;
    var allowed = has(permission);
    el.dataset.sona3Permission = permission;
    el.dataset.permissionLocked = allowed ? "false" : "true";
    el.classList.toggle("locked-option", !allowed);
    el.setAttribute("aria-disabled", allowed ? "false" : "true");
    if(!allowed){
      if(!Object.prototype.hasOwnProperty.call(el.dataset,"sona3OriginalTabindex")) el.dataset.sona3OriginalTabindex = el.getAttribute("tabindex") || "";
      el.setAttribute("tabindex","-1");
      if("disabled" in el){
        if(!Object.prototype.hasOwnProperty.call(el.dataset,"sona3OriginalDisabled")) el.dataset.sona3OriginalDisabled = el.disabled ? "1" : "0";
        el.disabled = true;
      }
      el.title = "غير متاح وفق صلاحيات المستخدم";
    }else{
      if(el.dataset.sona3OriginalTabindex !== undefined){
        if(el.dataset.sona3OriginalTabindex) el.setAttribute("tabindex",el.dataset.sona3OriginalTabindex); else el.removeAttribute("tabindex");
      }
      if("disabled" in el && el.dataset.sona3OriginalDisabled !== undefined) el.disabled = el.dataset.sona3OriginalDisabled === "1";
      if(el.title === "غير متاح وفق صلاحيات المستخدم") el.title = "";
    }
  }
  function apply(root){
    root = root && root.querySelectorAll ? root : document;
    RULES.forEach(function(rule){
      try{
        if(root.nodeType === 1 && root.matches && root.matches(rule[0])) lock(root,rule[1]);
        root.querySelectorAll(rule[0]).forEach(function(el){lock(el,rule[1]);});
      }catch(_){}
    });
  }
  function blockedTarget(target){ return target && target.closest && target.closest("[data-permission-locked='true']"); }
  ["click","dblclick","pointerdown","touchstart","submit"].forEach(function(type){
    document.addEventListener(type,function(event){
      if(blockedTarget(event.target)){
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      }
    },true);
  });
  document.addEventListener("keydown",function(event){
    if((event.key === "Enter" || event.key === " ") && blockedTarget(event.target)){
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    }
  },true);
  function guardFunctions(){
    Object.keys(GUARDED_FUNCTIONS).forEach(function(name){
      var fn = window[name];
      if(typeof fn !== "function" || fn.__sona3PermissionGuarded) return;
      var permission = GUARDED_FUNCTIONS[name];
      var wrapped = function(){ if(!has(permission)) return false; return fn.apply(this,arguments); };
      wrapped.__sona3PermissionGuarded = true;
      wrapped.__sona3Original = fn;
      if(fn.__sona3Owner) wrapped.__sona3Owner = fn.__sona3Owner;
      window[name] = wrapped;
    });
  }
  function refresh(){ apply(document); guardFunctions(); }
  var observer = new MutationObserver(function(mutations){
    mutations.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes || [],function(node){ if(node.nodeType === 1) apply(node); }); });
    guardFunctions();
  });
  function boot(){
    refresh();
    observer.observe(document.body,{childList:true,subtree:true});
    document.addEventListener("sona3:permissions-changed",refresh);
    document.addEventListener("sona3:session-ready",refresh);
  }
  window.SONA3_PERMISSION_GUARD = Object.freeze({apply:refresh,isAllowed:has,rules:RULES});
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",boot,{once:true}); else boot();
})();

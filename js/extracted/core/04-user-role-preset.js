/* ============================================================
   V443 CORE/UI BATCH — User role presets
   Split from former v414CorePermissionsAndVersion owner.
   ============================================================ */
(function v443UserRolePreset(){
    'use strict';
    const ctx = window.__v443CoreContext;
    const OWNER_FLAG = '__v443UserRolePresetOwner';
    if(!ctx || window[OWNER_FLAG]){ return; }
    window[OWNER_FLAG] = true;

    window.applyRolePreset = function applyRolePreset(){
        const roleEl = document.getElementById('userFormRole');
        const role = roleEl ? roleEl.value : 'Viewer';
        const detailBase = {
            canExtractData:false, canExportCSV:false, canExportExcel:false, canExportPDF:false,
            canExportImagesZip:false, canPrintCards:false, canManageTemplates:false,
            canManageUsers:false, canManagePasswords:false, canViewLogs:false, canManageRegions:false, canEditDesign:false,
            canManageNotifications:false, canOpenOperationsCenter:false, canManageDistribution:false, canDirectDeliveryOnly:false
        };
        const presets = {
            SuperAdmin:{view:true,add:true,edit:true,del:true,export:true,settings:true,bAdd:true,bEdit:true,bDelete:true,detail:Object.assign({}, detailBase, {canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:true,canPrintCards:true,canManageTemplates:true,canManageUsers:true,canManagePasswords:true,canViewLogs:true,canManageRegions:true,canEditDesign:true,canManageNotifications:true,canOpenOperationsCenter:true,canManageDistribution:true})},
            Admin:{view:true,add:true,edit:true,del:true,export:true,settings:true,bAdd:false,bEdit:false,bDelete:false,detail:Object.assign({}, detailBase, {canExtractData:true,canExportCSV:true,canExportExcel:true,canExportPDF:true,canExportImagesZip:true,canPrintCards:true,canManageTemplates:true,canManageUsers:true,canManagePasswords:true,canViewLogs:true,canManageRegions:true,canEditDesign:true})},
            Volunteer:{view:true,add:true,edit:false,del:false,export:false,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:Object.assign({}, detailBase)},
            Viewer:{view:true,add:false,edit:false,del:false,export:false,settings:false,bAdd:false,bEdit:false,bDelete:false,detail:Object.assign({}, detailBase)}
        };
        const p = presets[role] || presets.Viewer;
        setCheck('permCanView',p.view);
        setCheck('permCanAdd',p.add);
        setCheck('permCanEdit',p.edit);
        setCheck('permCanDelete',p.del);
        setCheck('permCanExport',p.export);
        setCheck('permCanSettings',p.settings);
        setDetailedPermissionChecks(p.detail);
        setCheck('permBypassAddPassword',p.bAdd);
        setCheck('permBypassEditPassword',p.bEdit);
        setCheck('permBypassDeletePassword',p.bDelete);
    };
})();

/* ============================================================
   V443 CORE/UI BATCH — Core runtime context
   Behavior-preserving split of former js/core/01-permissions-version.js.
   Loads after build-info and before version/dark-mode/permissions modules.
   ============================================================ */
(function v443CoreRuntime(){
    'use strict';
    const CONTEXT_KEY = '__v443CoreContext';
    if(window[CONTEXT_KEY]){ return; }

    const VERSION = String(window.__SONA3_APP_VERSION__ || '5.1.0');
    const base = {
        getSetting: window.getSetting,
        userHasPermission: window.userHasPermission,
        getTabPermission: window.getTabPermission,
        applyPermissionLocks: window.applyPermissionLocks,
        activateTab: window.activateTab,
        loadSettings: window.loadSettings,
        updateVersionBadges: window.updateVersionBadges,
        showLogin: window.showLogin,
        showApp: window.showApp,
        initDistributionAndDelivery: window.initDistributionAndDelivery,
        switchDeliveryTab: window.switchDeliveryTab
    };

    function safe(fn, fallback){
        try{ return typeof fn === 'function' ? fn() : fallback; }
        catch(e){ try{ console.warn('v443 core runtime', e); }catch(_){} return fallback; }
    }
    function setText(id, value){
        const el = document.getElementById(id);
        if(el){ el.textContent = value; }
    }
    function setVersionLabels(){
        return typeof window.sona3ApplyVersionLabels === 'function' ? window.sona3ApplyVersionLabels() : undefined;
    }
    function isSuperAdminUser(user){
        const role = String(user && user.role || '').trim().toLowerCase();
        return !!user && (role === 'superadmin' || role === 'super_admin' || role === 'super admin' || role === 'owner' || role === 'system_owner');
    }
    function explicitPermission(user, permission){
        if(!user){ return null; }
        if(Object.prototype.hasOwnProperty.call(user, permission)){
            return normalizeBool(user[permission]);
        }
        return null;
    }
    function hasExplicitPermission(user, permission){
        return !!user && Object.prototype.hasOwnProperty.call(user, permission);
    }
    function basePermission(permission){
        if(typeof base.userHasPermission === 'function'){
            return base.userHasPermission(permission);
        }
        return false;
    }
    function bind(name, value){
        try{ window[name] = value; }catch(e){}
        try{ eval(name + ' = window[name]'); }catch(e){}
    }

    window[CONTEXT_KEY] = {
        VERSION: VERSION,
        base: base,
        safe: safe,
        setText: setText,
        setVersionLabels: setVersionLabels,
        isSuperAdminUser: isSuperAdminUser,
        explicitPermission: explicitPermission,
        hasExplicitPermission: hasExplicitPermission,
        basePermission: basePermission,
        bind: bind
    };

    // Compatibility marker for older diagnostics that checked the v414 owner.
    window.__v414CorePermissionsAndVersionOwner = true;
})();

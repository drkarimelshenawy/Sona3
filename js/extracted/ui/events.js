/* ============================================================
   Azkar V451 — Events Migration Batch
   Owner: v451EventDelegationOwner
   الهدف: نقل أحداث آمنة من inline onclick إلى event delegation بدون تغيير أسماء الدوال العامة.
   النطاق الحالي محافظ: القائمة الجانبية + أزرار الهيدر + اختصارات الصفحة الرئيسية/الشريط السريع.
   ============================================================ */
(function v451InstallEventDelegation(){
    'use strict';

    const OWNER_FLAG = '__v451EventDelegationOwner';
    if(window[OWNER_FLAG]){ return; }
    window[OWNER_FLAG] = true;

    function warn(message){
        try{ console.warn('[V451 events]', message); }catch(_){ /* noop */ }
    }

    function callGlobal(functionName, args){
        const fn = window[functionName];
        if(typeof fn !== 'function'){
            warn('Missing global function: ' + functionName);
            return undefined;
        }
        return fn.apply(window, args || []);
    }

    function getAttr(el, name){
        return el && el.getAttribute ? el.getAttribute(name) : '';
    }

    function findEventElement(start){
        let node = start;
        while(node && node !== document){
            if(node.getAttribute && node.hasAttribute('data-az-click')){
                return node;
            }
            node = node.parentNode;
        }
        return null;
    }

    const clickActions = {
        closeSidebar: function(){ return callGlobal('closeSidebar'); },
        toggleDarkMode: function(_el, event){ return callGlobal('toggleDarkMode', [event]); },
        openHomeFromSidebar: function(){ return callGlobal('openHomeFromSidebar'); },
        toggleSideSubmenu: function(el){ return callGlobal('toggleSideSubmenu', [getAttr(el, 'data-az-target')]); },
        openTabFromSidebar: function(el){ return callGlobal('openTabFromSidebar', [getAttr(el, 'data-az-tab')]); },
        openFirstAllowedSettingsSection: function(){ return callGlobal('openFirstAllowedSettingsSection'); },
        openSettingsHome: function(){ return callGlobal('openSettingsHome'); },
        openSettingsSection: function(el){ return callGlobal('openSettingsSection', [getAttr(el, 'data-az-section')]); },
        logout: function(){ return callGlobal('logout'); },
        openSidebar: function(){ return callGlobal('openSidebar'); },
        loadCSVTrue: function(){ return callGlobal('loadCSV', [true]); },
        quickNavigate: function(el){ return callGlobal('quickNavigate', [getAttr(el, 'data-az-tab')]); },
        openDeveloperCenter: function(){ return callGlobal('openDeveloperCenter'); },
        openOperationsCenter: function(){ return callGlobal('openOperationsCenter'); }
    };

    function handleDocumentClick(event){
        const el = findEventElement(event.target);
        if(!el){ return; }

        const actionName = getAttr(el, 'data-az-click');
        const action = clickActions[actionName];
        if(typeof action !== 'function'){
            warn('Unknown data-az-click action: ' + actionName);
            return;
        }

        action(el, event);
    }

    document.addEventListener('click', handleDocumentClick, false);

    window.__azkarV451Events = {
        owner: 'v451EventDelegationOwner',
        migrated: 'sidebar-header-home-navigation-clicks',
        clickActions: Object.keys(clickActions).slice()
    };
})();

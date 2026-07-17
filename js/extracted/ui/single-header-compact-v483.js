/* ============================================================
   V483 SINGLE HEADER COMPACT REWORK
   Scope: existing app-shell-top only.
   Implements solution 1: Single Header + Sticky + Internal Fade.
   No duplicate header, no sidebar/sync logic changes.
   ============================================================ */
(function v483SingleHeaderCompactRework(){
    'use strict';
    const OWNER_FLAG = '__AZKAR_V483_SINGLE_HEADER_COMPACT_OWNER';
    if(window[OWNER_FLAG]){ return; }
    window[OWNER_FLAG] = true;

    const THRESHOLD = 50;
    const DEFAULT_TITLE = 'صناع الحياة';
    let rafId = 0;
    let installed = false;

    function byId(id){ return document.getElementById(id); }
    function safe(fn, fallback){ try{ return typeof fn === 'function' ? fn() : fallback; }catch(_){ return fallback; } }
    function boolValue(value, fallback){
        const raw = String(value == null ? fallback : value).trim().toUpperCase();
        return raw === 'TRUE' || raw === '1' || raw === 'YES' || raw === 'ON';
    }
    function getStored(key){ return safe(function(){ return localStorage.getItem(key); }, null); }
    function getSettingValue(key, fallback){ return safe(function(){ return typeof getSetting === 'function' ? getSetting(key, fallback) : fallback; }, fallback); }
    function compactEnabled(){
        const local = getStored('azkar.compactHeaderEnabled');
        if(local !== null){ return boolValue(local, true); }
        return boolValue(getSettingValue('compactHeaderEnabled', 'TRUE'), true);
    }
    function compactTitle(){
        const field = byId('designCompactHeaderTitle');
        const activeFieldValue = field && document.activeElement === field ? field.value : '';
        const local = getStored('azkar.compactHeaderTitle');
        return String(activeFieldValue || local || getSettingValue('compactHeaderTitle', DEFAULT_TITLE) || DEFAULT_TITLE).trim() || DEFAULT_TITLE;
    }
    function topBar(){ return document.querySelector('.app-shell-top'); }
    function ensureTitle(top){
        if(!top){ return null; }
        top.classList.add('v481-floating-ready', 'v483-single-header-ready');
        let title = top.querySelector('.v481-compact-title');
        if(!title){
            title = document.createElement('div');
            title.className = 'v481-compact-title';
            title.id = 'v481CompactHeaderTitle';
            title.setAttribute('aria-hidden', 'true');
            const identity = top.querySelector('.top-identity');
            if(identity && identity.parentNode === top){
                top.insertBefore(title, identity.nextSibling);
            }else{
                top.appendChild(title);
            }
        }
        title.textContent = compactTitle();
        return title;
    }
    function apply(){
        rafId = 0;
        const top = topBar();
        if(!top){ return; }
        ensureTitle(top);
        const enabled = compactEnabled();
        const compact = !!(enabled && window.scrollY > THRESHOLD);
        const main = byId('mainApp');
        document.body.classList.toggle('v484-fixed-header-from-start', enabled);
        document.body.classList.toggle('v604-compact-header-controller', enabled);
        if(main) main.classList.toggle('v484-fixed-header-ready', enabled);
        top.classList.toggle('v484-fixed-header-ready', enabled);
        document.body.classList.toggle('v481-compact-header-active', enabled);
        document.body.classList.toggle('v481-compact-header-disabled', !enabled);
        document.body.classList.remove('v482-compact-header-fading');
        document.body.classList.toggle('v483-single-header-compact-active', compact);
        top.classList.toggle('is-compact', compact);
    }
    function schedule(){
        if(rafId){ return; }
        rafId = window.requestAnimationFrame(apply);
    }
    function bindDesignFields(){
        const enabled = byId('designCompactHeaderEnabled');
        const title = byId('designCompactHeaderTitle');
        if(enabled && !enabled.__v483Bound){
            enabled.__v483Bound = true;
            enabled.addEventListener('change', function(){ window.setTimeout(schedule, 0); });
        }
        if(title && !title.__v483Bound){
            title.__v483Bound = true;
            title.addEventListener('input', function(){ window.setTimeout(schedule, 0); });
        }
    }
    function install(){
        ensureTitle(topBar());
        bindDesignFields();
        schedule();
        if(installed){ return; }
        installed = true;
        window.addEventListener('scroll', schedule, {passive:true});
        window.addEventListener('resize', schedule, {passive:true});
        window.addEventListener('orientationchange', schedule, {passive:true});
        document.addEventListener('visibilitychange', schedule);
        const originalApply = window.v481ApplyCompactHeaderSettings;
        window.v481ApplyCompactHeaderSettings = function(){
            const result = originalApply ? originalApply.apply(this, arguments) : undefined;
            schedule();
            return result;
        };
    }

    if(document.readyState === 'loading'){
        document.addEventListener('DOMContentLoaded', install);
    }else{
        install();
    }
    window.addEventListener('load', function(){
        install();
        schedule();
    }, {once:true});
})();

/* Sona3 V6.1.0 plus — one persisted theme owner for every page and modal. */
(function sona3DarkModeOwner(){
    'use strict';
    if(window.__SONA3_DARK_MODE_V610__) return;
    window.__SONA3_DARK_MODE_V610__ = true;
    const KEY = 'sona3.theme.mode';
    const legacyKeys = ['darkMode', 'theme'];
    const root = document.documentElement;

    function storedMode(){
        try{
            const value = localStorage.getItem(KEY);
            if(value === 'dark' || value === 'light') return value;
            for(const legacyKey of legacyKeys){
                const legacy = String(localStorage.getItem(legacyKey) || '').toLowerCase();
                if(['dark','true','1'].includes(legacy)) return 'dark';
                if(['light','false','0'].includes(legacy)) return 'light';
            }
        }catch(_){ }
        return null;
    }
    function resolveMode(mode){
        if(mode === 'dark' || mode === 'light') return mode;
        const saved = storedMode();
        if(saved) return saved;
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    function updateButtons(isDark){
        document.querySelectorAll('[onclick*="toggleDarkMode"], [data-theme-toggle], [data-az-click="toggleDarkMode"]').forEach(function(button){
            button.setAttribute('aria-pressed', String(isDark));
            button.setAttribute('title', isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن');
            button.setAttribute('aria-label', isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن');
            if(button.dataset.themeIconOnly === 'true' || button.id === 'sidebarDarkToggle') button.textContent = isDark ? '☀️' : '🌙';
        });
    }
    function apply(mode, persist){
        const next = resolveMode(mode);
        const dark = next === 'dark';
        root.classList.toggle('dark-mode', dark);
        document.body && document.body.classList.toggle('dark-mode', dark);
        root.dataset.theme = next;
        root.style.colorScheme = next;
        const meta = document.querySelector('meta[name="theme-color"]');
        if(meta) meta.setAttribute('content', dark ? '#0f172a' : '#0f766e');
        if(persist !== false){ try{ localStorage.setItem(KEY, next); }catch(_){ } }
        updateButtons(dark);
        document.dispatchEvent(new CustomEvent('sona3:theme-changed', {detail:{mode:next, dark:dark}}));
        return next;
    }
    window.toggleDarkMode = function(){ return apply(root.classList.contains('dark-mode') ? 'light' : 'dark', true); };
    window.SONA3_DARK_MODE = Object.freeze({apply:apply, get:function(){ return root.dataset.theme || resolveMode(); }, key:KEY});
    function init(){ apply(null, false); }
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();

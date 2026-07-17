/* ===== B07) Regions loading — Supabase only v5.3.4 ===== */
async function loadRegions(){
    try{
        let regions = [];

        function isTrustedRegionName(value){
            const v = String(value || '').replace(/\s+/g,' ').trim();
            if(!v || v.length > 120){ return false; }
            const lower = v.toLowerCase();
            const blocked = new Set([
                'all','true','false','status','success','error','active','inactive','yes','no','on','off',
                'afterlogin','allimages','always','never','manual','auto','default','global','local',
                'super_admin','admin','general_supervisor','supervisor_general','volunteer','region_manager','manager_region',
                'super admin','مشرف عام','متطوع','مسئول منطقة','مسؤول منطقة',
                'complete','incomplete','missingnationalid','missingphone','missingboth',
                'canview','canadd','canedit','candelete','canexport','cansettings'
            ]);
            if(blocked.has(lower) || blocked.has(v)){ return false; }
            if(/^can[A-Z_]/.test(v) || /^Can[A-Z_]/.test(v)){ return false; }
            // Region names may legitimately be Arabic, Latin, numeric or mixed.
            return /[\p{L}\p{N}]/u.test(v);
        }

        function normalizeRegions(list){
            const out = [];
            (Array.isArray(list) ? list : []).forEach(item => {
                String(item || '')
                    .split(/[|,،;؛\n]+/)
                    .map(x => x.trim())
                    .filter(isTrustedRegionName)
                    .forEach(x => { if(out.indexOf(x) === -1){ out.push(x); } });
            });
            return out.sort((a,b)=>a.localeCompare(b,'ar'));
        }

        // Region scope is authoritative only when it comes from the signed
        // session context.  Never infer a user's scope from visible cases.
        let user = (window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser()) || window.currentUser || {};
        if(!user || !user.id || user.sessionContext !== true){
            try{ await window.SONA3_SESSION_MANAGER.refreshContextStrict(); }catch(_){ }
            user = (window.SONA3_SESSION_MANAGER && window.SONA3_SESSION_MANAGER.getUser && window.SONA3_SESSION_MANAGER.getUser()) || window.currentUser || {};
        }
        const userId = String(user.id || user.userId || 'anonymous');
        const storageKey = 'sona3AuthoritativeRegionsV610:' + userId;
        const contextRegions = normalizeRegions(user.allowedRegionsList || []);
        if(user.sessionContext === true && (contextRegions.length || user.allowedAllRegions === true)){
            regions = contextRegions;
            try{ localStorage.setItem(storageKey, JSON.stringify(regions)); }catch(_){ }
        }else{
            // Do not infer or reuse a scope without a signed session context.
            regions = [];
        }

        window.cachedRegions = regions;
        window.regions = regions;
        window.__azkarTrustedRegions = regions.slice();
        try{ localStorage.setItem(storageKey, JSON.stringify(regions)); }catch(e){}

        const regionSelectIds = [
            'region','manageRegion','editRegion','incompleteRegionFilter','dataExportRegion','imageExportRegion',
            'extractRegion','exportRegion','extractRegionFilter','exportRegionFilter','dataExportRegionFilter','imageExportRegionFilter'
        ];
        const dynamicExtractRegionSelects = Array.from(document.querySelectorAll([
            '#extract select[id*="Region"]','#extract select[id*="region"]','#extract select[name*="Region"]','#extract select[name*="region"]',
            '.extract-section select[id*="Region"]','.extract-section select[id*="region"]','.extract-section select[name*="Region"]','.extract-section select[name*="region"]'
        ].join(',')));
        const selects = Array.from(new Set(regionSelectIds.map(id => document.getElementById(id)).concat(dynamicExtractRegionSelects).filter(Boolean)));

        function isAllRegionsSelect(select){
            const id = select.id || '';
            const name = select.getAttribute('name') || '';
            const className = select.className || '';
            const marker = (id + ' ' + name + ' ' + className).toLowerCase();
            const explicitAllIds = ['manageRegion','incompleteRegionFilter','dataExportRegion','imageExportRegion','extractRegion','exportRegion','extractRegionFilter','exportRegionFilter','dataExportRegionFilter','imageExportRegionFilter'];
            return explicitAllIds.includes(id) || (!!select.closest('#extract,.extract-section') && marker.includes('region'));
        }

        selects.forEach(select => {
            const previous = select.value;
            select.innerHTML = '';
            if(isAllRegionsSelect(select)){
                const allOption = document.createElement('option');
                allOption.value = '';
                allOption.textContent = 'كل المناطق';
                select.appendChild(allOption);
            }else if(select.id === 'region' || select.id === 'editRegion'){
                const emptyOption = document.createElement('option');
                emptyOption.value = '';
                emptyOption.textContent = 'اختر المنطقة';
                emptyOption.disabled = true;
                emptyOption.selected = true;
                select.appendChild(emptyOption);
            }
            regions.forEach(r => {
                const opt = document.createElement('option');
                opt.value = r;
                opt.textContent = r;
                select.appendChild(opt);
            });
            if(previous && regions.includes(previous)){ select.value = previous; }
        });

        if(typeof window.v493RenderAllowedRegionsCheckboxes === 'function'){
            try{ window.v493RenderAllowedRegionsCheckboxes(window.v493ReadAllowedRegions ? window.v493ReadAllowedRegions() : ''); }catch(e){}
        }
        if(typeof window.v493ApplyRegionDropdownScope === 'function'){
            try{ window.v493ApplyRegionDropdownScope(); }catch(e){}
        }
        return regions;
    }catch(err){
        console.error(err);
        showToast('تعذر تحديث قائمة المناطق؛ تم الاحتفاظ بآخر قائمة سليمة', 'warning');
        const keep = Array.isArray(window.cachedRegions) ? window.cachedRegions.slice() : [];
        window.regions = keep;
        window.__azkarTrustedRegions = keep.slice();
        return keep;
    }
}

function loadNameSuggestions(){ return; }

/* V6.0.9: client-side dropdown scope mirrors the authoritative session context.
   Supabase RLS remains the final protection for read/search/export/write. */
window.v493ApplyRegionDropdownScope = function(){
    try{
        const user = currentUser || window.currentUser || JSON.parse(localStorage.getItem('currentUser') || 'null') || {};
        const role = String(user.roleCode || user.role || '').trim().toLowerCase().replace(/[\s\-]+/g, '_');
        if(user.allowedAllRegions === true || String(user.allowedAllRegions).toLowerCase() === 'true') return;
        if(role === 'super_admin' || role === 'superadmin' || role === 'owner' || role === 'admin' || role === 'general_supervisor' || role === 'medical_manager') return;
        let allowed = user.allowedRegionsList || user.allowedRegions || user.AllowedRegions || [];
        if(!Array.isArray(allowed)){ allowed = String(allowed || '').split(/[|,،;؛\n]+/); }
        const allowedSet = new Set(allowed.map(v => String(v || '').trim()).filter(Boolean));
        if(!allowedSet.size) return;
        const selectIds = ['region','editRegion','manageRegion','incompleteRegionFilter','dataExportRegion','imageExportRegion','extractRegion','exportRegion','extractRegionFilter','exportRegionFilter','dataExportRegionFilter','imageExportRegionFilter'];
        const dynamic = Array.from(document.querySelectorAll(['#extract select[id*="Region"]', '#extract select[id*="region"]', '.extract-section select[id*="Region"]', '.extract-section select[id*="region"]'].join(',')));
        const selects = Array.from(new Set(selectIds.map(id => document.getElementById(id)).concat(dynamic).filter(Boolean)));
        selects.forEach(select => {
            const currentAllowed = !select.value || allowedSet.has(String(select.value || '').trim());
            Array.from(select.options || []).forEach(option => {
                const value = String(option.value || option.textContent || '').trim();
                const isAll = value === '' || /كل المناطق|اختر المنطقة/.test(value);
                const ok = isAll || allowedSet.has(value);
                option.disabled = !ok;
                option.hidden = !ok;
                option.style.display = ok ? '' : 'none';
            });
            if(!currentAllowed){ select.value = ''; }
        });
    }catch(err){ console.warn('تعذر تطبيق نطاق مناطق مسؤول المنطقة', err); }
};

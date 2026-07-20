/* V439_MODULES_BATCH: relocated from js/patches/05-recent-cases-print.js. Behavior-preserving move. */
/* ============================================================
   05) RECENT CASES + PRINT ACTIONS — v416
   Owner: v416RecentCasesAndPrintOwner
   - Keeps the UI behavior from v409.
   - Removes duplicate version-label ownership; v414 owns version labels.
   - Fixes recent rows source to read lexical allRows, not only window.allRows.
   - Keeps old v409 public aliases for compatibility with existing inline HTML/CSS.
   ============================================================ */
(function v416RecentCasesAndPrintOwner(){
    'use strict';
    const PATCH_VERSION = 'V4.3.3 CL recent cases + print actions owner';
    const OWNER_FLAG = '__v416RecentPrintOwnerInstalled';

    function warn(err){ try{ console.warn(PATCH_VERSION, err); }catch(_){} }
    function safe(fn){ try{ return fn(); }catch(err){ warn(err); return null; } }
    function esc(value){
        if(typeof escapeText === 'function'){
            return escapeText(value == null ? '' : String(value));
        }
        return String(value == null ? '' : value)
            .replace(/&/g,'&amp;')
            .replace(/</g,'&lt;')
            .replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;')
            .replace(/'/g,'&#39;');
    }
    function escJs(value){
        return String(value == null ? '' : value)
            .replace(/\\/g,'\\\\')
            .replace(/'/g,"\\'")
            .replace(/\n/g,'\\n')
            .replace(/\r/g,'');
    }

    function getRowsSource(){
        try{
            if(typeof allRows !== 'undefined' && Array.isArray(allRows)){ return allRows; }
        }catch(e){}
        return Array.isArray(window.allRows) ? window.allRows : [];
    }
    function getRecentRows(){
        const rows = getRowsSource();
        if(typeof sortCasesNewestFirst === 'function'){
            return sortCasesNewestFirst(rows).slice(0,3);
        }
        return rows.slice(-3).reverse();
    }
    function directImageUrl(url){
        if(!url){ return ''; }
        if(typeof ensureDirectDriveLink === 'function'){
            return ensureDirectDriveLink(url);
        }
        return url;
    }

    window.v416RecentCaches = window.v416RecentCaches || {};
    // Compatibility alias: old inline handlers/CSS may still refer to v409 naming.
    window.v409RecentCaches = window.v416RecentCaches;

    function getRecentRow(containerId, index){
        const cache = window.v416RecentCaches && window.v416RecentCaches[containerId];
        return Array.isArray(cache) ? cache[index] : null;
    }

    function ensureRecentModal(){
        let modal = document.getElementById('v409RecentCaseModal');
        if(modal){ return modal; }
        modal = document.createElement('div');
        modal.id = 'v409RecentCaseModal';
        modal.className = 'modal-overlay';
        modal.innerHTML = '<div class="modal-box">'
            + '<h2 class="modal-title" id="v409RecentModalTitle">عرض الحالة</h2>'
            + '<div id="v409RecentModalBody"></div>'
            + '<div class="modal-actions">'
            + '<button class="btn btn-light" type="button" onclick="v416CloseRecentCaseModal()">إغلاق</button>'
            + '<button class="btn btn-primary" type="button" id="v409RecentModalEditBtn">تعديل</button>'
            + '</div></div>';
        document.body.appendChild(modal);
        return modal;
    }

    window.v416CloseRecentCaseModal = function(){
        const modal = document.getElementById('v409RecentCaseModal');
        if(modal){ modal.style.display = 'none'; }
    };

    window.v416OpenRecentCase = async function(containerId, index){
        let row = getRecentRow(containerId, index);
        if(!row){
            if(typeof showToast === 'function'){ showToast('لم يتم العثور على الحالة','error'); }
            return;
        }
        const modal = ensureRecentModal();
        const title = document.getElementById('v409RecentModalTitle');
        const body = document.getElementById('v409RecentModalBody');
        const editBtn = document.getElementById('v409RecentModalEditBtn');
        modal.style.display = 'flex';
        if(body){ body.innerHTML = '<div class="result-card">جاري تحميل كل تفاصيل الحالة...</div>'; }
        try{
            const bridge = window.SONA3_V067_SUPABASE_READ_BRIDGE;
            if(row.__supabaseId && bridge && typeof bridge.getCaseById === 'function'){
                const fresh = await bridge.getCaseById(row.__supabaseId);
                if(fresh){
                    row = fresh;
                    if(window.v416RecentCaches && Array.isArray(window.v416RecentCaches[containerId])){
                        window.v416RecentCaches[containerId][index] = fresh;
                    }
                }
            }
        }catch(error){ warn(error); }
        if(title){ title.textContent = row[1] || 'عرض الحالة'; }
        if(body){
            const dynamicHtml = typeof window.sona3RecentCaseDetailsHtml === 'function'
                ? window.sona3RecentCaseDetailsHtml(row)
                : (typeof window.sona3CaseDynamicDetailsHtml === 'function' ? window.sona3CaseDynamicDetailsHtml(row,{modal:true}) : '');
            body.innerHTML = dynamicHtml || '<div class="result-card">لا توجد تفاصيل مسجلة لهذه الحالة</div>';
        }
        if(editBtn){
            editBtn.onclick = function(){
                window.v416CloseRecentCaseModal();
                if(typeof requireActionPassword === 'function'){
                    requireActionPassword('edit','🔐 باسورد التعديل','اكتب باسورد التعديل لفتح بيانات الحالة',function(){
                        if(typeof openEditModal === 'function'){ openEditModal(row); }
                    });
                }else if(typeof openEditModal === 'function') openEditModal(row);
            };
        }
    };

    window.v416EditRecentCase = function(containerId, index){
        const row = getRecentRow(containerId, index);
        if(!row){
            if(typeof showToast === 'function'){ showToast('لم يتم العثور على الحالة','error'); }
            return;
        }
        if(typeof userHasPermission === 'function' && !userHasPermission('canEdit')){
            if(typeof showPermissionDenied === 'function'){ showPermissionDenied(); }
            return;
        }
        if(!row[10]){
            if(typeof showToast === 'function'){
                showToast('لا يمكن تعديل هذه الحالة قبل إضافة الرقم التعريفي للحالة','warning',4500);
            }
            return;
        }
        if(typeof requireActionPassword === 'function'){
            requireActionPassword('edit','🔐 باسورد التعديل','اكتب باسورد التعديل لفتح بيانات الحالة',function(){
                if(typeof openEditModal === 'function'){ openEditModal(row); }
            });
        }else if(typeof openEditModal === 'function'){
            openEditModal(row);
        }
    };

    function setRecentHtml(list, html){
        const next = String(html == null ? "" : html);
        if(list && list.innerHTML !== next) list.innerHTML = next;
    }

    function renderRecentCasesWithActions(containerId){
        const list = document.getElementById(containerId);
        if(!list){ return; }
        const recent = getRecentRows();
        window.v416RecentCaches[containerId] = recent;
        window.v409RecentCaches = window.v416RecentCaches;
        if(!recent.length){
            setRecentHtml(list, '<div class="home-empty-note">لا توجد حالات للعرض حتى الآن</div>');
            return;
        }
        setRecentHtml(list, recent.map(function(row, index){
            const safeContainerId = escJs(containerId);
            return '<div class="home-activity-row v409-recent-row">'
                + '<div class="home-activity-badge">＋</div>'
                + '<div class="home-activity-main">'
                + '<strong>'+esc(row[1] || 'بدون اسم')+'</strong>'
                + '<span>'+esc(row[8] || 'بدون منطقة')+' · '+esc(row[9] || 'بدون متطوع')+'</span>'
                + '</div>'
                + '<div class="v409-recent-actions">'
                + '<button type="button" class="mini-btn mini-info" onclick="v416OpenRecentCase(\''+safeContainerId+'\','+index+')">عرض</button>'
                + '<button type="button" class="mini-btn mini-edit" onclick="v416EditRecentCase(\''+safeContainerId+'\','+index+')">تعديل</button>'
                + '</div>'
                + '</div>';
        }).join(''));
    }

    function installRecentCasesPatch(){
        if(typeof window.renderRecentCasesList === 'function' && !window.renderRecentCasesList.__v416Actions){
            const patched = function(containerId){ renderRecentCasesWithActions(containerId); };
            patched.__v416Actions = true;
            patched.__v409Actions = true;
            window.renderRecentCasesList = patched;
            try{ renderRecentCasesList = patched; }catch(e){}
        }
        if(typeof window.updateHomeDashboard === 'function' && !window.updateHomeDashboard.__v416RecentActions){
            const previous = window.updateHomeDashboard;
            const patchedHome = function(){
                const result = previous.apply(this, arguments);
                safe(function(){ renderRecentCasesWithActions('homeRecentCases'); });
                return result;
            };
            patchedHome.__v416RecentActions = true;
            patchedHome.__v409RecentActions = true;
            window.updateHomeDashboard = patchedHome;
            try{ updateHomeDashboard = patchedHome; }catch(e){}
        }
        safe(function(){ renderRecentCasesWithActions('homeRecentCases'); });
        safe(function(){ renderRecentCasesWithActions('searchRecentCases'); });
    }

    window.v416PreviewDeliveryReport = function(){
        if(typeof renderDeliveryPrintPreview === 'function'){
            renderDeliveryPrintPreview();
        }
        const isMobile = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
        if(isMobile && typeof v403OpenDeliveryFullPreview === 'function'){
            setTimeout(function(){ safe(function(){ v403OpenDeliveryFullPreview(); }); }, 50);
        }
    };

    function installPrintActionsPatch(){
        const panel = document.getElementById('dtPanelPrint');
        const preview = document.getElementById('dtPrintPreview');
        if(!panel || !preview){ return; }

        panel.querySelectorAll('.dt-actions').forEach(function(actions){
            const html = actions.innerHTML || '';
            if(html.indexOf('openDeliveryFieldsModal') !== -1 && html.indexOf('printDeliveryReport') !== -1){
                actions.classList.add('v409-print-old-actions');
                actions.setAttribute('aria-hidden','true');
            }
        });

        let grid = document.getElementById('v409PrintActionGrid');
        if(!grid){
            grid = document.createElement('div');
            grid.id = 'v409PrintActionGrid';
            grid.className = 'v409-print-action-grid';
            grid.setAttribute('data-owner','v416');
            grid.innerHTML = '<button type="button" class="btn btn-light v409-span-3" onclick="openDeliveryFieldsModal()">اختيار أعمدة الكشف</button>'
                + '<button type="button" class="btn btn-light v409-span-3" onclick="v416PreviewDeliveryReport()">معاينة الكشف</button>'
                + '<button type="button" class="btn btn-primary v409-span-2" onclick="printDeliveryReport()">طباعة / PDF</button>'
                + '<button type="button" class="btn btn-excel v409-span-2" onclick="exportDeliveryExcel()">Excel</button>'
                + '<button type="button" class="btn btn-csv v409-span-2" onclick="exportDeliveryCSV()">CSV</button>';
            preview.insertAdjacentElement('afterend', grid);
        }else{
            grid.setAttribute('data-owner','v416');
            const previewBtn = grid.querySelector('[onclick*="v409PreviewDeliveryReport"]');
            if(previewBtn){ previewBtn.setAttribute('onclick','v416PreviewDeliveryReport()'); }
        }
    }

    function exposeCompatibilityAliases(){
        window.v409CloseRecentCaseModal = window.v416CloseRecentCaseModal;
        window.v409OpenRecentCase = window.v416OpenRecentCase;
        window.v409EditRecentCase = window.v416EditRecentCase;
        window.v409PreviewDeliveryReport = window.v416PreviewDeliveryReport;
    }

    function installAll(){
        window[OWNER_FLAG] = true;
        exposeCompatibilityAliases();
        installRecentCasesPatch();
        installPrintActionsPatch();
    }

    if(document.readyState === 'loading'){
        document.addEventListener('DOMContentLoaded', installAll);
    }else{
        installAll();
    }
})();

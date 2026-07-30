/* ============================================================
   js/notifications.js — الإشعارات والتنبيهات ومركز الإشعارات
   Extracted from app.js (Phase 3D)
   ============================================================ */
/* ============================================================
   V4.3.3 CL — Notification Center readiness patch
   Prepared for Notifications sheet columns:
   notificationId, revision, enabled, title, body, type, repeatMode, placement, level, createdBy, createdAt, updatedAt
   ============================================================ */
let settingsNotifications = [];
let activeNotificationsCache = [];

function notificationBool(value){
    return value === true || String(value).toUpperCase() === "TRUE";
}

function normalizeNotification(raw){
    const n = raw || {};
    return {
        notificationId: String(n.notificationId || n.id || '').trim(),
        revision: parseInt(n.revision || 1, 10) || 1,
        enabled: notificationBool(Object.prototype.hasOwnProperty.call(n,'enabled') ? n.enabled : true),
        title: String(n.title || '').trim(),
        body: String(n.body || n.message || '').trim(),
        type: String(n.notification_type || n.type || 'toast').trim() || 'toast',
        repeatMode: String(n.repeat_mode || n.repeatMode || 'once').trim() || 'once',
        placement: String(n.placement || 'afterLogin').trim() || 'afterLogin',
        level: String(n.level || 'info').trim() || 'info',
        createdBy: String(n.createdBy || '').trim(),
        createdAt: String(n.createdAt || '').trim(),
        updatedAt: String(n.updatedAt || '').trim()
    };
}

function notificationLabel(value, group){
    const maps = {
        type:{toast:'Toast',bar:'شريط تنبيه',modal:'نافذة'},
        repeatMode:{once:'مرة واحدة لكل مستخدم',daily:'مرة واحدة يوميًا',always:'تظهر دائمًا'},
        placement:{beforeLogin:'قبل تسجيل الدخول',afterLogin:'بعد تسجيل الدخول'},
        level:{info:'عادي',success:'نجاح',warning:'تحذير',danger:'مهم'}
    };
    return (maps[group] && maps[group][value]) || value || '-';
}

function notificationLevelToToastType(level){
    if(level === 'danger'){ return 'error'; }
    if(level === 'warning'){ return 'warning'; }
    if(level === 'success'){ return 'success'; }
    return 'info';
}

function notificationStorageKey(n){
    return 'caseSystemNotificationSeen_' + encodeURIComponent(n.notificationId) + '_rev_' + encodeURIComponent(n.revision);
}

function notificationTodayKey(){
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}

function shouldShowNotification(n){
    if(!n || !n.enabled || !n.notificationId){ return false; }
    const key = notificationStorageKey(n);
    if(n.repeatMode === 'always'){
        return true;
    }
    if(n.repeatMode === 'daily'){
        return localStorage.getItem(key) !== notificationTodayKey();
    }
    return localStorage.getItem(key) !== 'TRUE';
}

function markNotificationSeen(n){
    if(!n || !n.notificationId || n.repeatMode === 'always'){
        return;
    }
    const key = notificationStorageKey(n);
    if(n.repeatMode === 'daily'){
        localStorage.setItem(key, notificationTodayKey());
    }else{
        localStorage.setItem(key, 'TRUE');
    }
}

function showNotificationToast(n){
    const title = n.title ? n.title + ': ' : '';
    showToast(title + (n.body || ''), notificationLevelToToastType(n.level), 5200);
    markNotificationSeen(n);
}

function ensureNotificationBarHost(){
    let host = document.getElementById('notificationBarHost');
    if(!host){
        host = document.createElement('div');
        host.id = 'notificationBarHost';
        host.className = 'notification-bar-host';
        document.body.appendChild(host);
    }
    return host;
}

function showNotificationBar(n){
    const host = ensureNotificationBarHost();
    const bar = document.createElement('div');
    bar.className = 'notification-bar ' + (n.level || 'info');
    bar.innerHTML = `
        <div>
            <strong>${escapeText(n.title || 'إشعار')}</strong>
            <span>${escapeText(n.body || '')}</span>
        </div>
        <button type="button" aria-label="إغلاق الإشعار">×</button>
    `;
    const closeBtn = bar.querySelector('button');
    closeBtn.addEventListener('click', function(){
        markNotificationSeen(n);
        bar.remove();
    });
    host.appendChild(bar);
}

let currentModalNotification = null;
function showNotificationModal(n){
    currentModalNotification = n;
    const overlay = document.getElementById('notificationModal');
    setTextIfExists('notificationModalLevel', notificationLabel(n.level, 'level'));
    setTextIfExists('notificationModalTitle', n.title || 'إشعار');
    setTextIfExists('notificationModalBody', n.body || '');
    if(overlay){ overlay.style.display = 'flex'; }
}

function closeNotificationModal(){
    const overlay = document.getElementById('notificationModal');
    if(currentModalNotification){
        markNotificationSeen(currentModalNotification);
    }
    currentModalNotification = null;
    if(overlay){ overlay.style.display = 'none'; }
}

function displayNotification(n){
    if(!shouldShowNotification(n)){ return; }
    if(n.type === 'bar'){
        showNotificationBar(n);
    }else if(n.type === 'modal'){
        showNotificationModal(n);
    }else{
        showNotificationToast(n);
    }
}

function notificationPlacementIsActive(placement){
    const loginScreen = document.getElementById('loginScreen');
    const mainApp = document.getElementById('mainApp');
    if(placement === 'beforeLogin'){
        return !!loginScreen
            && loginScreen.style.display !== 'none'
            && (!mainApp || mainApp.style.display === 'none');
    }
    if(placement === 'afterLogin'){
        return !!mainApp && mainApp.style.display !== 'none';
    }
    return true;
}

async function loadActiveNotifications(placement){
    try{
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        if(!bridge || typeof bridge.listNotifications !== "function") return;
        const result = await bridge.listNotifications(true);
        if(!result || !result.success){ return; }
        activeNotificationsCache = (result.notifications || []).map(normalizeNotification);
        activeNotificationsCache
            .filter(n => n.enabled && (!placement || n.placement === placement))
            .forEach(n => setTimeout(function(){
                if(notificationPlacementIsActive(placement)){
                    displayNotification(n);
                }
            }, n.type === 'modal' ? 600 : 250));
    }catch(err){
        // الإشعارات مساعدة وليست مانعة لتشغيل النظام.
    }
}

function handleNotificationCenterToggle(box){
    if(!box || !box.open){ return; }
    document.querySelectorAll('.notification-collapse').forEach(other=>{
        if(other !== box){ other.open = false; }
    });
}

document.addEventListener("toggle", function(event){
    var target = event.target;
    if(target && target.matches && target.matches(".notification-collapse")){
        handleNotificationCenterToggle(target);
    }
}, true);

function getNotificationFormData(){
    const idInput = document.getElementById('notificationFormId');
    const revInput = document.getElementById('notificationFormRevision');
    const existingId = idInput ? idInput.value.trim() : '';
    return normalizeNotification({
        notificationId: existingId || ('ntf_' + Date.now()),
        revision: revInput ? (revInput.value || '1') : '1',
        enabled: document.getElementById('notificationEnabled')?.value === 'TRUE',
        title: document.getElementById('notificationTitle')?.value || '',
        body: document.getElementById('notificationBody')?.value || '',
        type: document.getElementById('notificationType')?.value || 'toast',
        repeatMode: document.getElementById('notificationRepeatMode')?.value || 'once',
        placement: document.getElementById('notificationPlacement')?.value || 'afterLogin',
        level: document.getElementById('notificationLevel')?.value || 'info',
        createdBy: currentUser ? currentUser.username : ''
    });
}

function resetNotificationForm(){
    setValueIfExists('notificationFormId','');
    setValueIfExists('notificationFormRevision','1');
    setValueIfExists('notificationTitle','');
    setValueIfExists('notificationBody','');
    setValueIfExists('notificationType','toast');
    setValueIfExists('notificationRepeatMode','once');
    setValueIfExists('notificationPlacement','afterLogin');
    setValueIfExists('notificationLevel','info');
    setValueIfExists('notificationEnabled','TRUE');
}

function editNotificationInForm(notificationId){
    const n = settingsNotifications.find(x => String(x.notificationId) === String(notificationId));
    if(!n){
        showToast('لم يتم العثور على الإشعار', 'error');
        return;
    }
    const newBox = document.getElementById('newNotificationBox');
    const oldBox = document.getElementById('oldNotificationsBox');
    if(oldBox){ oldBox.open = false; }
    if(newBox){ newBox.open = true; }
    setValueIfExists('notificationFormId', n.notificationId);
    setValueIfExists('notificationFormRevision', String(n.revision || 1));
    setValueIfExists('notificationTitle', n.title || '');
    setValueIfExists('notificationBody', n.body || '');
    setValueIfExists('notificationType', n.type || 'toast');
    setValueIfExists('notificationRepeatMode', n.repeatMode || 'once');
    setValueIfExists('notificationPlacement', n.placement || 'afterLogin');
    setValueIfExists('notificationLevel', n.level || 'info');
    setValueIfExists('notificationEnabled', n.enabled ? 'TRUE' : 'FALSE');
    document.getElementById('notifications')?.scrollIntoView({behavior:'smooth',block:'start'});
}

async function saveNotificationFromCenter(){
    if(!userHasPermission('canManageNotifications')){ showPermissionDenied(); return; }
    const notification = getNotificationFormData();
    if(!notification.title || !notification.body){ showToast('عنوان الإشعار ونص الرسالة مطلوبان', 'warning'); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.saveNotification !== 'function'){
        showToast('حفظ الإشعارات يحتاج جدول notifications في Supabase. لن يتم تعديل Google Sheet.', 'error', 6500);
        return;
    }
    try{
        showLoader('جاري حفظ الإشعار في Supabase...');
        const result = await bridge.saveNotification(notification);
        hideLoader();
        if(!result || !result.success){ showToast((result && result.message) || 'حدث خطأ أثناء حفظ الإشعار', 'error'); return; }
        showToast(result.message || 'تم حفظ الإشعار في Supabase', 'success');
        resetNotificationForm();
        const oldBox = document.getElementById('oldNotificationsBox');
        const newBox = document.getElementById('newNotificationBox');
        if(newBox){ newBox.open = false; }
        if(oldBox){ oldBox.open = true; }
        await loadAllNotificationsForCenter();
    }catch(err){
        hideLoader();
        showToast(err.message || 'تعذر حفظ الإشعار في Supabase. لن يتم تعديل Google Sheet.', 'error', 6500);
    }
}

async function loadAllNotificationsForCenter(){
    if(!userHasPermission('canManageNotifications')){ showPermissionDenied(); return; }
    const list = document.getElementById('previousNotificationsList');
    try{
        if(list){ list.innerHTML = '<div class="dt-empty">جاري تحميل الإشعارات من Supabase...</div>'; }
        const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
        const result = bridge && typeof bridge.listNotifications === 'function' ? await bridge.listNotifications(false) : {success:false, notifications:[]};
        if(!result || !result.success){
            if(list){ list.innerHTML = '<div class="dt-empty">الإشعارات تحتاج جدول notifications في Supabase. لن يتم استخدام Google Sheet.</div>'; }
            return;
        }
        settingsNotifications = (result.notifications || []).map(normalizeNotification);
        renderNotificationsList();
    }catch(err){
        if(list){ list.innerHTML = '<div class="dt-empty">تعذر تحميل إشعارات Supabase.</div>'; }
    }
}

function renderNotificationsList(){
    const list = document.getElementById('previousNotificationsList');
    if(!list){ return; }
    if(!settingsNotifications.length){
        list.innerHTML = '<div class="dt-empty">لا توجد إشعارات محفوظة حتى الآن.</div>';
        return;
    }
    list.innerHTML = settingsNotifications.map(n=>{
        const safeId = escapeText(n.notificationId);
        return `
        <div class="notification-card ${n.enabled ? '' : 'disabled'}">
            <div class="notification-card-head">
                <div>
                    <h4>${escapeText(n.title || '-')}</h4>
                    <p>${escapeText(n.body || '')}</p>
                </div>
                <span class="badge ${n.enabled ? 'notification-status-on' : 'notification-status-off'}">${n.enabled ? 'مفعل' : 'موقوف'}</span>
            </div>
            <div class="notification-meta">
                <span class="badge">${escapeText(notificationLabel(n.type,'type'))}</span>
                <span class="badge">${escapeText(notificationLabel(n.repeatMode,'repeatMode'))}</span>
                <span class="badge">${escapeText(notificationLabel(n.placement,'placement'))}</span>
                <span class="badge">${escapeText(notificationLabel(n.level,'level'))}</span>
                <span class="badge">Revision ${escapeText(String(n.revision || 1))}</span>
            </div>
            <div class="notification-actions">
                <button class="mini-btn mini-info" onclick="editNotificationInForm('${safeId}')">تعديل</button>
                <button class="mini-btn ${n.enabled ? 'mini-delete' : 'mini-info'}" onclick="toggleNotificationStatus('${safeId}', ${n.enabled ? 'false' : 'true'})">${n.enabled ? 'إيقاف' : 'تفعيل'}</button>
                <button class="mini-btn mini-edit" onclick="resendNotification('${safeId}')">إعادة إرسال</button>
                <button class="mini-btn mini-delete" onclick="deleteNotificationFromCenter('${safeId}')">حذف</button>
            </div>
        </div>`;
    }).join('');
}

async function toggleNotificationStatus(notificationId, enabled){
    if(!userHasPermission('canManageNotifications')){ showPermissionDenied(); return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.updateNotificationStatus !== 'function'){
        showToast('تحديث الإشعارات يحتاج جدول notifications في Supabase. لن يتم تعديل Google Sheet.', 'error', 6500);
        return;
    }
    try{
        showLoader(enabled ? 'جاري تفعيل الإشعار في Supabase...' : 'جاري إيقاف الإشعار في Supabase...');
        const result = await bridge.updateNotificationStatus(notificationId, enabled);
        hideLoader();
        showToast((result && result.message) || (enabled ? 'تم تفعيل الإشعار' : 'تم إيقاف الإشعار'), result && result.success ? 'success' : 'error');
        if(result && result.success){ await loadAllNotificationsForCenter(); }
    }catch(err){
        hideLoader();
        showToast(err.message || 'تعذر تحديث الإشعار في Supabase', 'error', 6500);
    }
}

async function resendNotification(notificationId){
    if(!userHasPermission('canManageNotifications')){ showPermissionDenied(); return; }
    showToast('إعادة الإرسال الجماعي تحتاج جدول notification_reads أو Edge Function لاحقًا. لن يتم تعديل Google Sheet.', 'warning', 7000);
}

async function deleteNotificationFromCenter(notificationId){
    if(!userHasPermission('canManageNotifications')){ showPermissionDenied(); return; }
    if(!confirm('هل تريد حذف هذا الإشعار؟')){ return; }
    const bridge = window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge || typeof bridge.deleteNotification !== 'function'){
        showToast('حذف الإشعارات يحتاج جدول notifications في Supabase. لن يتم تعديل Google Sheet.', 'error', 6500);
        return;
    }
    try{
        showLoader('جاري حذف الإشعار من Supabase...');
        const result = await bridge.deleteNotification(notificationId);
        hideLoader();
        showToast((result && result.message) || 'تم حذف الإشعار', result && result.success ? 'success' : 'error');
        if(result && result.success){ await loadAllNotificationsForCenter(); }
    }catch(err){
        hideLoader();
        showToast(err.message || 'تعذر حذف الإشعار من Supabase', 'error', 6500);
    }
}

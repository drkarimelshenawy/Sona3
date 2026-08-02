/* Sona3 v535 production UI sanitizer.
   Keeps user-facing messages professional and avoids exposing runtime internals. */
(function(){
  "use strict";
  if(window.__SONA3_V535_PRO_UI_SANITIZER__) return;
  window.__SONA3_V535_PRO_UI_SANITIZER__ = true;

  const TECH_RE = /(Supabase|Apps Script|Google Sheet|Google Drive|Edge Function|Edge Functions|R2|Worker|worker|bridge|schema|RLS|profiles|audit_logs|export_templates|notification_reads|settings|system_settings|public\.|\/rest\/v1|\/auth\/v1|rnliavliecgcfpocriya|script\.google|macros\/s|جوجل|سوبابيز|ابب\s*سكريبت|آب\s*سكريبت|قاعدة البيانات|الخادم|السكيما|الصلاحيات التقنية)/i;
  const LOGIN_RE = /(invalid login credentials|invalid credentials|jwt|token|فشل تسجيل الدخول|لم يتم تسجيل الدخول|كلمة مرور المستخدم|auth|session)/i;
  const LOADING_RE = /(جاري|تحميل|حفظ|حذف|تحديث|تجهيز|استعادة|فتح|إنشاء|انشاء|رفع|processing|loading|saving|deleting|updating)/i;
  const FIELD_LABELS = Object.freeze({
    caseAutoId:"رقم الحالة",
    caseAge:"السن",
    "dyn_fallback-address_add":"العنوان",
    "dyn_fallback-income-value_add":"قيمة الدخل",
    "dyn_fallback-assets_add":"الممتلكات",
    "dyn_fallback-disease_add":"بيانات المرض",
    "dyn_fallback-house-type_add":"نوع السكن",
    "dyn_fallback-roof-type_add":"نوع السقف",
    "dyn_fallback-has-debt_add":"هل توجد ديون",
    "dyn_fallback-has-sick_add":"هل يوجد مريض في الأسرة"
  });

  function stripTechnicalWords(text){
    return String(text || "")
      .replace(/\s*(في|من|عبر)?\s*Supabase/ig, "")
      .replace(/\s*عبر\s+Edge Functions?/ig, "")
      .replace(/\s*من\s+Google Sheet/ig, "")
      .replace(/\s*في\s+Google Sheet/ig, "")
      .replace(/\s*لن يتم تعديل Google Sheet\.?/ig, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeLoader(message){
    let text = stripTechnicalWords(message);
    if(!text) return "جاري تنفيذ العملية...";
    if(/تسجيل الدخول/i.test(text)) return "جاري تسجيل الدخول...";
    if(/استعادة الجلسة/i.test(text)) return "جاري استعادة الجلسة...";
    if(/تحميل.*الإعدادات|settings/i.test(text)) return "جاري تحميل إعدادات النظام...";
    if(/تحميل.*الإشعار|الإشعارات|notification/i.test(text)) return "جاري تحميل الإشعارات...";
    if(/حفظ.*الإشعار|notification/i.test(text)) return "جاري حفظ الإشعار...";
    if(/حذف.*الإشعار|notification/i.test(text)) return "جاري حذف الإشعار...";
    if(/الخدمات الطبية|medical/i.test(text)) return "جاري تحميل الخدمات الطبية...";
    if(/أول صفحة من الحالات|الحالات/i.test(text)) return "جاري تحميل بيانات النظام...";
    if(!/^جاري/.test(text) && LOADING_RE.test(text)) return text;
    return text;
  }

  function normalize(message, fallback){
    let text = String(message == null ? "" : message).trim();
    if(!text) return fallback || "تم تنفيذ العملية.";
    if(LOADING_RE.test(text) && !/(تعذر|خطأ|فشل|failed|error|denied|not allowed|invalid)/i.test(text)){
      return normalizeLoader(text);
    }
    if(LOGIN_RE.test(text)){
      return "اسم المستخدم أو كلمة المرور غير صحيحة.";
    }
    if(/permission denied|not allowed|42501|403|401|RLS/i.test(text)){
      return "ليس لديك صلاحية لتنفيذ هذه العملية.";
    }
    if(/failed to fetch|network|load failed|timeout|تعذر الاتصال/i.test(text)){
      return "تعذر الاتصال حاليًا. تحقق من الإنترنت ثم حاول مرة أخرى.";
    }
    if(TECH_RE.test(text)){
      if(/حفظ|save|update|insert|delete|تحديث|حذف|إضافة|اضافة/i.test(text)){
        return "تعذر إتمام العملية حاليًا. حاول مرة أخرى.";
      }
      if(/تحميل|load|list|read|جلب/i.test(text)){
        return "تعذر تحميل البيانات حاليًا. حاول مرة أخرى.";
      }
      return fallback || "تعذر تنفيذ العملية حاليًا.";
    }
    return text
      ? stripTechnicalWords(text) || (fallback || "تم تنفيذ العملية.")
      : (fallback || "تم تنفيذ العملية.");
  }

  window.sona3SanitizeUiMessage = normalize;

  function installToastWrapper(){
    if(typeof window.showToast !== "function" || window.showToast.__sona3Sanitized) return;
    const original = window.showToast;
    const wrapped = function(message, type, duration){
      return original.call(this, normalize(message, type === "success" ? "تم تنفيذ العملية بنجاح." : "تعذر تنفيذ العملية."), type, duration);
    };
    wrapped.__sona3Sanitized = true;
    window.showToast = wrapped;
  }

  function installLoaderWrapper(){
    if(typeof window.showLoader !== "function" || window.showLoader.__sona3Sanitized) return;
    const original = window.showLoader;
    const wrapped = function(message){
      return original.call(this, normalizeLoader(message || "جاري تنفيذ العملية..."));
    };
    wrapped.__sona3Sanitized = true;
    window.showLoader = wrapped;
  }

  const MESSAGE_SCOPE_SELECTOR = [
    ".toast", ".toast-message", "#toastContainer", ".notification", ".notification-message",
    "#globalLoader", "#globalLoaderText", ".loader-message", ".loader-text",
    "[role=alert]", "[aria-live=polite]", "[aria-live=assertive]", ".error-message", ".status-message"
  ].join(",");

  function isMessageTextNode(node){
    var parent = node && node.parentElement;
    return !!(parent && parent.closest && parent.closest(MESSAGE_SCOPE_SELECTOR));
  }

  function sanitizeNodeText(node){
    if(!node || node.nodeType !== 3 || !isMessageTextNode(node)) return;
    const value = node.nodeValue || "";
    if(TECH_RE.test(value) || LOGIN_RE.test(value)){
      node.nodeValue = LOADING_RE.test(value)
        ? normalizeLoader(value)
        : normalize(value, "تعذر تنفيذ العملية حاليًا.");
    }
  }

  function sanitizeTree(root){
    try{
      var scope = root && root.querySelectorAll ? root : document;
      var containers = [];
      if(scope.matches && scope.matches(MESSAGE_SCOPE_SELECTOR)) containers.push(scope);
      if(scope.querySelectorAll) containers = containers.concat(Array.from(scope.querySelectorAll(MESSAGE_SCOPE_SELECTOR)));
      containers.forEach(function(container){
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        let node;
        while((node = walker.nextNode())) sanitizeNodeText(node);
      });
    }catch(_){}
  }

  function cleanAccessibleText(value){
    return String(value || "").replace(/\s+/g, " ").replace(/[*:：]+$/g, "").trim().slice(0, 140);
  }

  function nearbyFieldLabel(field){
    if(!field) return "";
    if(field.id && FIELD_LABELS[field.id]) return FIELD_LABELS[field.id];
    if(field.getAttribute("placeholder")) return cleanAccessibleText(field.getAttribute("placeholder"));
    var wrapped = field.closest && field.closest("label");
    if(wrapped) return cleanAccessibleText(wrapped.textContent);
    var parent = field.parentElement;
    if(parent){
      var label = null;
      try{ label = parent.querySelector(":scope > label, :scope > .field-label, :scope > .form-label"); }catch(_){}
      if(label) return cleanAccessibleText(label.textContent);
      var wrap = field.closest && field.closest("[data-case-field-wrap],.field,.form-group,.filter-field");
      if(wrap){
        var candidate = wrap.querySelector("label,.field-label,.form-label,[data-field-label]");
        if(candidate && candidate !== field) return cleanAccessibleText(candidate.textContent || candidate.getAttribute("data-field-label"));
        var explicit = wrap.getAttribute("data-field-label");
        if(explicit) return cleanAccessibleText(explicit);
      }
    }
    return "";
  }

  function enhanceAccessibility(root){
    var scope = root && root.querySelectorAll ? root : document;
    if(!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll("input:not([type=hidden]),select,textarea").forEach(function(field){
      if(field.getAttribute("aria-label") || field.getAttribute("aria-labelledby") || field.title) return;
      var label = nearbyFieldLabel(field);
      if(label) field.setAttribute("aria-label", label);
    });
    scope.querySelectorAll("button:not([type])").forEach(function(button){
      if(!button.closest("form")) button.type = "button";
    });
  }

  let sanitizerObserver = null;
  const pendingRoots = new Set();
  let sanitizeScheduled = false;

  function scheduleSanitize(root){
    if(root && root.nodeType === 1) pendingRoots.add(root);
    if(sanitizeScheduled) return;
    sanitizeScheduled = true;
    const run = function(){
      sanitizeScheduled = false;
      const roots = Array.from(pendingRoots);
      pendingRoots.clear();
      roots.slice(0, 40).forEach(function(node){ sanitizeTree(node); enhanceAccessibility(node); });
      roots.slice(40).forEach(function(node){ pendingRoots.add(node); });
      if(pendingRoots.size) scheduleSanitize();
    };
    if(typeof window.requestIdleCallback === "function"){
      window.requestIdleCallback(run, {timeout:300});
    }else{
      window.setTimeout(run, 32);
    }
  }

  function boot(){
    installToastWrapper();
    installLoaderWrapper();
    if(sanitizerObserver) return;
    sanitizeTree(document.body);
    enhanceAccessibility(document);
    try{
      sanitizerObserver = new MutationObserver(function(mutations){
        mutations.forEach(function(m){
          (m.addedNodes || []).forEach(function(node){
            if(node.nodeType === 3) sanitizeNodeText(node);
            else if(node.nodeType === 1) scheduleSanitize(node);
          });
        });
      });
      // Deliberately do not observe characterData. Rewriting text while watching
      // the same text node can create an expensive feedback loop on mobile.
      sanitizerObserver.observe(document.body || document.documentElement, {childList:true, subtree:true});
    }catch(_){ }
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, {once:true});
  else boot();
  setTimeout(boot, 500);
  setTimeout(boot, 1500);
})();

/* Sona3 V600 — centralized non-destructive error handling. */
(function(){
  "use strict";
  if(window.SONA3_ERROR_MANAGER) return;
  var recent = new Map();
  function messageOf(error){
    var raw = String(error && (error.message || error.error_description || error.error) || error || "حدث خطأ غير متوقع");
    var low = raw.toLowerCase();
    if(low.indexOf("failed to fetch") >= 0 || low.indexOf("network") >= 0 || low.indexOf("load failed") >= 0) return "تعذر الاتصال بالخدمة مؤقتًا. تحقق من الإنترنت وأعد المحاولة.";
    if(low.indexOf("jwt") >= 0 || low.indexOf("token") >= 0 || low.indexOf("unauthorized") >= 0 || low.indexOf("401") >= 0) return "انتهت جلسة الدخول. سجّل الدخول مرة أخرى.";
    if(low.indexOf("permission") >= 0 || low.indexOf("forbidden") >= 0 || low.indexOf("row-level security") >= 0 || low.indexOf("42501") >= 0) return "ليست لديك صلاحية لتنفيذ هذه العملية.";
    if(low.indexOf("conflict") >= 0 || low.indexOf("stale") >= 0 || low.indexOf("409") >= 0) return "تم تعديل السجل بواسطة مستخدم آخر. حدّث البيانات ثم أعد المحاولة.";
    return raw.length > 240 ? raw.slice(0,237) + "..." : raw;
  }
  function report(error, context, options){
    options = options || {};
    var msg = options.message || messageOf(error);
    var key = (context || "global") + "|" + msg;
    var now = Date.now();
    if(now - (recent.get(key) || 0) < 1500) return msg;
    recent.set(key, now);
    if(options.console !== false) console.error("[Sona3 V600]", context || "error", error);
    if(options.toast !== false && typeof window.showToast === "function") window.showToast(msg, options.type || "error", options.duration || 5500);
    document.dispatchEvent(new CustomEvent("sona3:error", {detail:{context:context || "global", message:msg, error:error || null}}));
    return msg;
  }
  async function retry(operation, options){
    options = options || {};
    var attempts = Math.max(1, Number(options.attempts) || 3);
    var delay = Math.max(100, Number(options.delay) || 450);
    var last;
    for(var i=0;i<attempts;i++){
      try{return await operation(i);}catch(error){
        last = error;
        var status = Number(error && error.status) || 0;
        if((status >= 400 && status < 500 && status !== 408 && status !== 429) || i === attempts-1) break;
        await new Promise(function(resolve){setTimeout(resolve, delay * (i+1));});
      }
    }
    throw last;
  }
  window.SONA3_ERROR_MANAGER = Object.freeze({messageOf:messageOf, report:report, retry:retry});
})();

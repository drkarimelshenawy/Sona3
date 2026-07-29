/* Sona3 V6.1.0 plus — release-level UI consistency and safe refresh hooks. */
(function sona3V610PlusRelease(){
  "use strict";
  if(window.__SONA3_V610_PLUS_RELEASE__) return;
  window.__SONA3_V610_PLUS_RELEASE__ = true;

  // هذا الملف متوافق مع إصدارات أقدم، لكنه لا يملك حق تغيير نسخة التشغيل.
  // V6.2.0 هو الحد الأدنى، ومالك الإصدار المركزي يمنع أي Regression.
  const AUTHORITATIVE_VERSION = "v6.2.0";
  function cleanVersion(value){ var v=String(value||"").replace(/^الإصدار\s*/i,"").trim(); if(v&&!/^v/i.test(v))v="v"+v; return /^v\d+\.\d+\.\d+$/.test(v)?v:AUTHORITATIVE_VERSION; }
  function applyVersion(value, persist){
    if(window.__SONA3_V620_VERSION_OWNER__ && window.SONA3_VERSION_SYNC && window.SONA3_VERSION_SYNC.apply !== applyVersion){
      return window.SONA3_VERSION_SYNC.apply(value || window.SONA3_VERSION_SYNC.get(), {persist:persist!==false,source:"v610-compat"});
    }
    const version = cleanVersion(value || AUTHORITATIVE_VERSION);
    const label = "الإصدار " + version;
    window.__SONA3_RUNTIME_VERSION__ = version;
    window.__SONA3_APP_VERSION__ = version;
    window.__SONA3_APP_VERSION_LABEL__ = label;
    if(persist !== false){ try{ localStorage.setItem("sona3.runtime.version", version); }catch(_){ } }
    if(window.SONA3_CONFIG) window.SONA3_CONFIG.appVersion = version;
    try{ if(window.appSettings) window.appSettings.appVersion = version; }catch(_){ }
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-sona3-version]").forEach(function(node){ node.textContent = label; });
    const chip = document.getElementById("homeVersionChip");
    if(chip) chip.textContent = version;
    const designInput = document.getElementById("designAppVersion");
    if(designInput && document.activeElement !== designInput) designInput.value = version;
    if(typeof window.sona3ApplyVersionLabels === "function") window.sona3ApplyVersionLabels();
    document.dispatchEvent(new CustomEvent("sona3:version-changed", {detail:{version:version,label:label}}));
    return version;
  }
  window.SONA3_VERSION_SYNC = Object.freeze({apply:applyVersion, clean:cleanVersion});
  window.addEventListener("storage", function(event){
    if(event.key === "sona3.runtime.version" && event.newValue) applyVersion(event.newValue, false);
  });

  function installToastDeduplication(){
    const original = window.showToast;
    if(typeof original !== "function" || original.__sona3V610Wrapped) return;
    const recent = new Map();
    function wrapped(message, type, duration){
      const key = String(type || "info") + "|" + String(message || "").replace(/\s+/g, " ").trim();
      const now = Date.now();
      const last = recent.get(key) || 0;
      if(now - last < 1200) return;
      recent.set(key, now);
      if(recent.size > 80){ recent.forEach(function(timestamp, oldKey){ if(now - timestamp > 10000) recent.delete(oldKey); }); }
      return original.apply(this, arguments);
    }
    wrapped.__sona3V610Wrapped = true;
    window.showToast = wrapped;
  }

  function refreshScopedUi(){
    if(typeof window.loadRegions === "function") Promise.resolve(window.loadRegions()).catch(function(){});
    if(typeof window.fillExtractRegionSelect === "function"){
      window.fillExtractRegionSelect("dataExportRegion");
      window.fillExtractRegionSelect("imageExportRegion");
    }
  }
  document.addEventListener("sona3:session-ready", function(){ setTimeout(refreshScopedUi, 0); });
  document.addEventListener("sona3:request-permission-refresh", function(){ setTimeout(refreshScopedUi, 0); });

  document.addEventListener("DOMContentLoaded", function(){
    installToastDeduplication();
    try{ applyVersion(AUTHORITATIVE_VERSION); }catch(_){ applyVersion(AUTHORITATIVE_VERSION); }
  }, {once:true});
  installToastDeduplication();
})();

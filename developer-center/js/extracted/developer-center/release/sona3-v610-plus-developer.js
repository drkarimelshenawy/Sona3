/* Sona3 V6.1.0 plus — remove legacy controls that only returned fake success. */
(function sona3V610DeveloperCleanup(){
  "use strict";
  if(window.__SONA3_V610_DEVELOPER_CLEANUP__) return;
  window.__SONA3_V610_DEVELOPER_CLEANUP__ = true;
  const unsupported = /SOC\.(?:setupSystemSettingsSchema|seed[A-Za-z]+|move(?:CaseSection|CaseField|LookupOption|OutputField)|runFinalAudit|createSystemDriveBackup|openRestoreModal|restore[A-Za-z]+)/;
  function removeUnsupportedControls(root){
    (root || document).querySelectorAll("[onclick]").forEach(function(node){
      if(unsupported.test(String(node.getAttribute("onclick") || ""))){
        const card = node.closest("button, .soc2-mini-actions, .soc2-tool-card");
        if(card) card.remove();
      }
    });
  }
  function normalizeVersionInput(){
    const input = document.querySelector('[name="versionLabel"]');
    if(input) input.value = String(input.value || "").replace(/^الإصدار\s*/i, "");
  }
  function applyStoredTheme(){
    try{
      const mode=localStorage.getItem("sona3.theme.mode");
      const dark=mode==="dark" || (!mode && window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.classList.toggle("dark-mode",dark);
      document.body.classList.toggle("dark-mode",dark);
      document.documentElement.dataset.theme=dark?"dark":"light";
      document.documentElement.style.colorScheme=dark?"dark":"light";
    }catch(_){ }
  }
  document.addEventListener("DOMContentLoaded", function(){
    applyStoredTheme();
    removeUnsupportedControls();
    normalizeVersionInput();
    const observer = new MutationObserver(function(){ removeUnsupportedControls(); normalizeVersionInput(); });
    observer.observe(document.body, {childList:true,subtree:true});
  });
})();

/* Sona3 V6.1.0 plus — remove legacy controls that only returned fake success. */
(function sona3V610DeveloperCleanup(){
  "use strict";
  if(window.__SONA3_V610_DEVELOPER_CLEANUP__) return;
  window.__SONA3_V610_DEVELOPER_CLEANUP__ = true;
  const unsupported = /SOC\.(?:setup[A-Za-z]+|seed[A-Za-z]+|createSystemDriveBackup|openRestoreModal|restore[A-Za-z]+)/;
  function removeUnsupportedControls(root){
    const scope = root && root.querySelectorAll ? root : document;
    if(!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll("[onclick]").forEach(function(node){
      if(unsupported.test(String(node.getAttribute("onclick") || ""))){
        const card = node.closest("button, .soc2-mini-actions, .soc2-tool-card");
        if(card) card.remove();
      }
    });
  }
  function normalizeVersionInput(){
    const doc = window.document;
    if(!doc || !doc.querySelector) return;
    const input = doc.querySelector('[name="versionLabel"]');
    if(input){
      input.value = String((window.SONA3_CONFIG && window.SONA3_CONFIG.appVersion) || "v6.2.0");
      input.readOnly = true;
      input.setAttribute("aria-readonly","true");
    }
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
    if(document.body){
      const observer = new MutationObserver(function(){
        const doc = window.document;
        if(!doc || !doc.documentElement){ observer.disconnect(); return; }
        removeUnsupportedControls(doc);
        normalizeVersionInput();
      });
      observer.observe(document.body, {childList:true,subtree:true});
    }
  });
})();

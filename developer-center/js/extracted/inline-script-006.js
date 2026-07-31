// V620 corrective: final Developer Center exit delegates to the secure shared owner.
(function(){
  "use strict";
  window.__SONA3_V510_DIRECT_DEV_EXIT__ = true;
  window.__SONA3_V512_DIRECT_DEV_EXIT__ = true;
  function closeTransientUi(){
    try{ if(typeof closeModal === "function") closeModal(); }catch(_){}
    try{ if(typeof closeDeveloperEntryGate === "function") closeDeveloperEntryGate(); }catch(_){}
    try{ var loader=document.getElementById("socLoaderMask"); if(loader) loader.style.display="none"; }catch(_){}
    try{ document.body.classList.remove("soc-confirm-open","soc2-modal-open","soc-entry-open"); }catch(_){}
  }
  function doExitSystemAdminMode(){
    closeTransientUi();
    if(typeof window.SONA3_EXIT_DEVELOPER_CENTER === "function") return window.SONA3_EXIT_DEVELOPER_CENTER();
    window.location.replace("/");
    return true;
  }
  window.exitSystemAdminMode=function(){
    if(typeof window.showSocConfirm === "function"){
      window.showSocConfirm("الخروج من وضع المطور","هل تريد الخروج من وضع المطور والعودة للمنظومة؟",doExitSystemAdminMode);
      return false;
    }
    return doExitSystemAdminMode();
  };
  window.confirmDeveloperLogout=window.exitSystemAdminMode;
})();

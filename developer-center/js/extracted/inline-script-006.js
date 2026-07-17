// V512: final direct exit owner for the standalone Developer Center.
(function(){
  "use strict";
  window.__SONA3_V510_DIRECT_DEV_EXIT__ = true;
  window.__SONA3_V512_DIRECT_DEV_EXIT__ = true;

  function closeTransientUi(){
    try{ if(typeof closeModal === "function") closeModal(); }catch(_){}
    try{ if(typeof closeDeveloperEntryGate === "function") closeDeveloperEntryGate(); }catch(_){}
    try{
      var loader = document.getElementById("socLoaderMask");
      if(loader) loader.style.display = "none";
    }catch(_){}
    try{ document.body.classList.remove("soc-confirm-open","soc2-modal-open","soc-entry-open"); }catch(_){}
  }

  function clearSessionSoft(){
    try{ if(typeof clearSocSession === "function") clearSocSession(); }catch(_){}
    try{ localStorage.removeItem("azkar.soc.currentUser"); }catch(_){}
    try{ localStorage.removeItem("azkar.soc.handoffUser"); }catch(_){}
    try{ window.currentUser = null; }catch(_){}
  }

  function mainUrl(){
    try{
      var url = new URL("../index.html", window.location.href);
      url.searchParams.set("fromDeveloper", "1");
      url.searchParams.set("_", String(Date.now()));
      return url.href;
    }catch(_){
      return "../index.html?fromDeveloper=1";
    }
  }

  function doExitSystemAdminMode(){
    closeTransientUi();
    clearSessionSoft();
    var url = mainUrl();
    try{
      window.location.replace(url);
      setTimeout(function(){ window.location.href = url; }, 350);
    }catch(_){
      window.location.href = url;
    }
    return true;
  }

  window.exitSystemAdminMode = function(){
    if(typeof window.showSocConfirm === "function"){
      window.showSocConfirm("الخروج من وضع المطور", "هل تريد الخروج من وضع المطور والعودة للمنظومة؟", doExitSystemAdminMode);
      return false;
    }
    if(window.confirm && !window.confirm("هل تريد الخروج من وضع المطور والعودة للمنظومة؟")) return false;
    return doExitSystemAdminMode();
  };

  window.confirmDeveloperLogout = window.exitSystemAdminMode;
  try{ exitSystemAdminMode = window.exitSystemAdminMode; confirmDeveloperLogout = window.confirmDeveloperLogout; }catch(_){}
})();

/* Sona3 V600 — controlled PWA update flow. */
(function(){
  "use strict";
  if(window.__SONA3_V600_PWA_UPDATE__) return;
  window.__SONA3_V600_PWA_UPDATE__ = true;
  if(!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  var refreshing = false;
  function notify(registration){
    if(!registration || !registration.waiting) return;
    var accepted = false;
    if(typeof window.showToast === "function"){
      window.showToast("يوجد إصدار جديد جاهز. اضغط هنا للتحديث.", "info", 12000);
      var toast = document.querySelector(".toast:last-child,.sona3-toast:last-child,.notification-toast:last-child");
      if(toast) toast.addEventListener("click", function(){accepted=true; registration.waiting.postMessage({type:"SKIP_WAITING"});},{once:true});
    }
    setTimeout(function(){
      if(!accepted && confirm("يوجد إصدار جديد من المنظومة. هل تريد التحديث الآن؟")) registration.waiting.postMessage({type:"SKIP_WAITING"});
    }, 650);
  }
  navigator.serviceWorker.addEventListener("controllerchange", function(){
    if(refreshing) return;
    refreshing = true;
    location.reload();
  });
  window.addEventListener("load", function(){
    navigator.serviceWorker.register("/service-worker.js", {updateViaCache:"none"}).then(function(reg){
      if(reg.waiting) notify(reg);
      reg.addEventListener("updatefound", function(){
        var worker = reg.installing;
        if(!worker) return;
        worker.addEventListener("statechange", function(){ if(worker.state === "installed" && navigator.serviceWorker.controller) notify(reg); });
      });
      setInterval(function(){reg.update().catch(function(){});}, 30*60*1000);
    }).catch(function(error){ console.warn("Service worker registration skipped", error); });
  }, {once:true});
})();

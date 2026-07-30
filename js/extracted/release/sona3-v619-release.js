/* Sona3 v6.1.9 — scoped production release layer over v6.1.8 HF4. */
(function(){
  "use strict";
  if(window.__SONA3_V619_RELEASE__) return;
  window.__SONA3_V619_RELEASE__ = true;

  var VERSION = "v6.2.0";
  var BUILD = "v620-20260730-remediation2";
  var hiddenSplash = false;
  var splashHideRequested = false;
  var splashCssWaitStartedAt = 0;
  var splashCssWaitTimer = 0;
  var splashCssRecoveryShown = false;
  var SPLASH_CSS_WAIT_LIMIT_MS = 15000;
  var SPLASH_MIN_VISIBLE_MS = 1500;
  var exceptionIds = new Set();
  var logPage = 1;
  var logPageSize = 100;
  var logHasMore = false;

  function safe(fn, fallback){ try{return fn();}catch(_){return fallback;} }
  function themeMeta(){ return document.querySelector('meta[name="theme-color"]'); }
  function lockSplashThemeColor(){ var meta=themeMeta(); if(meta) meta.setAttribute("content","#082b5d"); }
  function restoreThemeColor(){
    var meta=themeMeta(); if(!meta) return;
    var dark=document.documentElement.classList.contains("dark-mode") || document.documentElement.dataset.theme==="dark";
    meta.setAttribute("content",dark?"#0f172a":"#0f766e");
  }
  function user(){ return safe(function(){return window.currentUser || currentUser || JSON.parse(localStorage.getItem("currentUser") || "null") || {};}, {}); }
  function role(){ return String(user().roleCode || user().role || "").trim().toLowerCase().replace(/[\s-]+/g,"_"); }
  function isGlobal(){ var u=user(),r=role(); return u.allowedAllRegions===true || ["owner","system_owner","super_admin","superadmin"].includes(r); }
  function arr(v){ return Array.isArray(v) ? v.map(function(x){return String(x||"").trim();}).filter(Boolean) : []; }

  function applyVersion(){
    if(window.__SONA3_V620_VERSION_OWNER__&&window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply){return window.SONA3_VERSION_SYNC.apply(window.SONA3_VERSION_SYNC.get(),{persist:true,source:"v619-compat"});}
    window.__SONA3_APP_VERSION__=VERSION;
    window.__SONA3_RUNTIME_VERSION__=VERSION;
    window.__SONA3_APP_VERSION_LABEL__="الإصدار "+VERSION;
    window.__SONA3_BUILD_TAG__=BUILD;
    if(window.SONA3_CONFIG){ window.SONA3_CONFIG.appVersion=VERSION; window.SONA3_CONFIG.releaseCode=BUILD; }
    safe(function(){ if(window.appSettings) window.appSettings.appVersion=VERSION; });
    safe(function(){ if(typeof appSettings!=="undefined") appSettings.appVersion=VERSION; });
    safe(function(){ localStorage.setItem("sona3.runtime.version",VERSION); });
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-app-version],[data-sona3-version]").forEach(function(n){ n.textContent=(n.id==="loginVersionBadge"||n.id==="sidebarVersionBadge"||n.classList.contains("dt-version-footer"))?"الإصدار "+VERSION:VERSION; });
    var chip=document.getElementById("homeVersionChip"); if(chip) chip.textContent=VERSION;
    var input=document.getElementById("designAppVersion"); if(input&&document.activeElement!==input){input.value=VERSION;input.placeholder="مثال: "+VERSION;}
  }

  var REQUIRED_BOOT_CSS = [
    "sona3-early-safety-v620.css",
    "sona3-v620-runtime.css"
  ];

  function criticalCssLinks(){
    var links=Array.from(document.querySelectorAll('link[rel="stylesheet"][href]'));
    return REQUIRED_BOOT_CSS.map(function(fileName){
      return links.find(function(link){
        return safe(function(){
          return new URL(link.href,window.location.href).pathname.endsWith("/"+fileName);
        },false);
      }) || null;
    }).filter(Boolean);
  }

  function criticalStylesReady(){
    var links=criticalCssLinks();
    if(links.length!==REQUIRED_BOOT_CSS.length) return false;
    return links.every(function(link){ return !!link.sheet; });
  }

  function removeSplashNow(){
    if(hiddenSplash) return;
    var splash=document.getElementById("sona3AppSplash");
    if(!splash){ hiddenSplash=true; return; }
    hiddenSplash=true;
    if(splashCssWaitTimer){ clearTimeout(splashCssWaitTimer); splashCssWaitTimer=0; }
    splash.classList.add("sona3-splash-release","is-hidden");
    splash.setAttribute("aria-hidden","true");
    document.documentElement.classList.remove("splash-open","sona3-splash-open");
    document.body && document.body.classList.remove("splash-open","sona3-splash-open","no-scroll");
    lockSplashThemeColor();
    setTimeout(function(){
      if(splash.parentNode) splash.parentNode.removeChild(splash);
      restoreThemeColor();
    },300);
  }

  function showCssRecovery(){
    if(splashCssRecoveryShown || hiddenSplash) return;
    splashCssRecoveryShown=true;
    var splash=document.getElementById("sona3AppSplash");
    if(!splash) return;
    var box=document.createElement("div");
    box.id="sona3CssRecoveryMessage";
    box.setAttribute("role","alert");
    box.style.cssText="position:absolute;left:16px;right:16px;bottom:28px;z-index:5;max-width:440px;margin:auto;padding:14px;border-radius:12px;background:rgba(255,255,255,.96);color:#082b5d;text-align:center;font:600 14px/1.6 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.22)";
    box.innerHTML='<div>تعذر استكمال تحميل تنسيق التطبيق.</div><button type="button" style="margin-top:10px;border:0;border-radius:9px;padding:9px 16px;background:#082b5d;color:#fff;font:inherit;cursor:pointer">إعادة المحاولة</button>';
    var button=box.querySelector("button");
    if(button) button.addEventListener("click",function(){ window.location.reload(); });
    splash.appendChild(box);
  }

  function scheduleSplashRelease(){
    if(hiddenSplash || !splashHideRequested) return;
    if(criticalStylesReady()){
      var startedAt=Number(window.__SONA3_SPLASH_STARTED_AT__||0);
      var remaining=startedAt?Math.max(0,SPLASH_MIN_VISIBLE_MS-(Date.now()-startedAt)):0;
      if(remaining>16){
        if(!splashCssWaitTimer){
          splashCssWaitTimer=setTimeout(function(){splashCssWaitTimer=0;scheduleSplashRelease();},remaining);
        }
        return;
      }
      removeSplashNow();
      return;
    }
    if(!splashCssWaitStartedAt) splashCssWaitStartedAt=Date.now();
    if(Date.now()-splashCssWaitStartedAt>=SPLASH_CSS_WAIT_LIMIT_MS){
      showCssRecovery();
      return;
    }
    if(splashCssWaitTimer) return;
    splashCssWaitTimer=setTimeout(function(){
      splashCssWaitTimer=0;
      scheduleSplashRelease();
    },100);
  }

  function hideSplash(){
    splashHideRequested=true;
    scheduleSplashRelease();
  }

  function wrapOutcome(name){
    var original=window[name];
    if(typeof original!=="function" || original.__sona3V619Wrapped) return;
    var wrapped=function(){
      var result;
      try{
        result=original.apply(this,arguments);
        return result;
      }finally{
        if(result&&typeof result.finally==="function") result.finally(hideSplash);
        else hideSplash();
      }
    };
    wrapped.__sona3V619Wrapped=true;
    window[name]=wrapped;
  }
  function visible(el){ return !!(el && getComputedStyle(el).display!=="none" && getComputedStyle(el).visibility!=="hidden"); }
  function checkBootState(){
    var app=document.getElementById("app")||document.getElementById("mainApp")||document.querySelector(".app-container");
    var login=document.getElementById("loginScreen")||document.querySelector(".login-screen");
    if(visible(app)||visible(login)) hideSplash();
  }

  function regionScope(){
    var u=user();
    return {
      all:isGlobal(),
      ids:new Set(arr(u.allowedRegionIds||u.allowed_regions_ids||u.regionIds)),
      names:new Set(arr(u.allowedRegionsList||u.allowed_regions||u.regions))
    };
  }
  function canAccessRegion(regionId,regionName){
    var s=regionScope(); if(s.all) return true;
    var id=String(regionId||"").trim(), name=String(regionName||"").trim();
    return (!!id&&s.ids.has(id)) || (!!name&&s.names.has(name));
  }
  function filterByRegion(items){
    return (items||[]).filter(function(item){ return canAccessRegion(item.regionId||item.region_id||item.beneficiary_region_id,item.region||item.regionName||item.beneficiary_region_name); });
  }
  function isRegionSelect(select){
    var key=[select.id,select.name,select.getAttribute("aria-label"),select.previousElementSibling&&select.previousElementSibling.textContent].join(" ");
    return /region|منطق/i.test(key);
  }
  function applyRegionSelectScope(root){
    if(isGlobal()) return;
    var scopeRoot=root||document;
    var selects=[];
    if(scopeRoot.matches&&scopeRoot.matches("select")) selects.push(scopeRoot);
    if(scopeRoot.querySelectorAll) selects=selects.concat(Array.from(scopeRoot.querySelectorAll("select")));
    selects.forEach(function(select){
      if(!isRegionSelect(select)) return;
      Array.from(select.options).forEach(function(option){
        var value=String(option.value||"").trim(), text=String(option.textContent||"").trim();
        if(!value || /كل المناطق|اختر.*منطق/i.test(text)) return;
        if(!canAccessRegion(value,text)) option.remove();
      });
    });
  }
  window.SONA3_REGION_SCOPE_V619=Object.freeze({canAccessRegion:canAccessRegion,filterByRegion:filterByRegion,applyRegionSelectScope:applyRegionSelectScope,isGlobal:isGlobal});

  function itemId(item){ return String(item&&item.__distributionItemId||""); }
  function currentItems(){ return safe(function(){return dtCurrentCampaign.items||[];},[]); }
  function findItem(id){ return currentItems().find(function(i){return itemId(i)===String(id);}); }
  function renderExceptions(){
    var chips=document.getElementById("dtExceptionChips"), count=document.getElementById("dtExceptionCount");
    if(count) count.textContent=String(exceptionIds.size);
    if(!chips) return;
    chips.innerHTML=Array.from(exceptionIds).map(function(id){
      var i=findItem(id), label=i?(i.name+" · "+(i.caseId||"بدون CaseID")):id;
      return '<span class="dt-exception-chip"><span>'+escapeText(label)+'</span><button type="button" data-remove-exception="'+escapeText(id)+'" aria-label="إزالة">×</button></span>';
    }).join("");
  }
  function renderExceptionSuggestions(){
    var input=document.getElementById("dtExceptionSearch"), box=document.getElementById("dtExceptionSuggestions");
    if(!input||!box) return;
    var q=String(input.value||"").trim().toLowerCase();
    if(!q){box.hidden=true;box.innerHTML="";return;}
    var rows=currentItems().filter(function(i){
      var id=itemId(i); if(!id||exceptionIds.has(id)) return false;
      return [i.name,i.caseId,i.nationalId,i.region,i.phone].join(" ").toLowerCase().includes(q);
    }).slice(0,20);
    box.innerHTML=rows.map(function(i){return '<button type="button" class="dt-exception-suggestion" data-add-exception="'+escapeText(itemId(i))+'"><strong>'+escapeText(i.name||"بدون اسم")+'</strong><small>'+escapeText([i.caseId||"بدون CaseID",i.nationalId||"بدون رقم قومي",i.region||"بدون منطقة",i.phone||"بدون هاتف"].join(" · "))+'</small></button>';}).join("");
    box.hidden=!rows.length;
  }
  function resetExceptions(){ exceptionIds.clear(); var input=document.getElementById("dtExceptionSearch"); if(input) input.value=""; renderExceptions(); renderExceptionSuggestions(); }

  async function runBulk(status,scope){
    var campaign=safe(function(){return dtCurrentCampaign;},null);
    if(!campaign||!campaign.id){ if(typeof showToast==="function") showToast("احفظ التوزيع أولًا قبل التحديث الجماعي","warning",5000); return; }
    var bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(!bridge||typeof bridge.bulkUpdateDelivery!=="function"){ showToast("وظيفة التحديث الجماعي الآمن غير متاحة","error",6000); return; }
    var candidates=scope==="visible"?safe(function(){return dtLastReviewItems||[];},[]):currentItems();
    var visibleIds=scope==="visible"?candidates.map(itemId).filter(Boolean):null;
    var excluded=Array.from(exceptionIds);
    var willChange=candidates.filter(function(i){var id=itemId(i);return id&&!exceptionIds.has(id)&&i.deliveryStatus!==status;}).length;
    var hidden=scope==="visible"?Math.max(currentItems().length-candidates.length,0):0;
    var summary="سيتم تعديل: "+willChange+" حالة.\nسيتم استثناء: "+excluded.length+" حالة.\nالعناصر غير الظاهرة التي لن تتغير: "+hidden+" حالة.\nالحالة المستهدفة: "+status+".";
    if(!confirm(summary+"\n\nهل تريد التنفيذ؟")) return;
    var buttons=document.querySelectorAll("#dtPanelReview .dt-actions button"); buttons.forEach(function(b){b.disabled=true;});
    try{
      if(typeof showLoader==="function") showLoader("جاري تنفيذ التحديث الجماعي...");
      var result=await bridge.bulkUpdateDelivery(campaign.id,status,visibleIds,excluded);
      if(!result||result.success===false) throw new Error(result&&result.message||"تعذر تنفيذ التحديث الجماعي");
      var target=new Set((scope==="visible"?visibleIds:currentItems().map(itemId)).filter(Boolean));
      currentItems().forEach(function(i){var id=itemId(i);if(target.has(id)&&!exceptionIds.has(id))i.deliveryStatus=status;});
      safe(function(){replaceCampaignInCache(dtCurrentCampaign);});
      safe(function(){renderDeliveryAll();});
      resetExceptions();
      showToast("تم تحديث "+Number(result.updated_count||0)+" حالة، واستثناء "+Number(result.excluded_count||0)+" حالة","success",5000);
    }catch(err){ showToast(err.message||"تعذر تنفيذ التحديث الجماعي","error",7000); }
    finally{ if(typeof hideLoader==="function")hideLoader(); buttons.forEach(function(b){b.disabled=false;}); }
  }

  function installDistribution(){
    var uiSwitch=function(tab){
      ["manage","review","print","direct"].forEach(function(t){
        var panel=document.getElementById("dtPanel"+t.charAt(0).toUpperCase()+t.slice(1));
        var btn=document.getElementById("dtTab"+t.charAt(0).toUpperCase()+t.slice(1)+"Btn");
        if(panel) panel.classList.toggle("active",t===tab);
        if(btn) btn.classList.toggle("active",t===tab);
      });
      if(typeof renderDeliveryTabContent==="function") renderDeliveryTabContent(tab);
      if(tab==="manage"){
        var a=document.getElementById("dtPreviousDistributionsBox"),b=document.getElementById("dtCreateDistributionBox");
        if(a)a.open=false;if(b)b.open=false;
      }
      setTimeout(function(){applyRegionSelectScope(document.getElementById("distribution")||document);},0);
    };
    if(window.SONA3_DISTRIBUTION && typeof window.SONA3_DISTRIBUTION.switchTab==="function"){
      window.switchDeliveryTab=window.SONA3_DISTRIBUTION.switchTab;
    }else{
      window.switchDeliveryTab=uiSwitch;
    }
    window.markDeliveryAllReceived=function(){runBulk("استلم","all");};
    window.markDeliveryAllPostponed=function(){runBulk("مؤجل","all");};
    window.markDeliveryAllNotReceived=function(){runBulk("لم يستلم","all");};
    window.applyDeliveryBulkToVisible=function(){var e=document.getElementById("dtBulkStatus");runBulk(e?e.value:"استلم","visible");};
  }

  function actionLabel(action){
    var map={DELETE_REGION_V619:"تعطيل منطقة",DELETE_DISTRIBUTION_V619:"حذف توزيع",BULK_UPDATE_DELIVERY_V619:"تحديث جماعي للتسليم",SAVE_DISTRIBUTION:"حفظ توزيع",UPDATE_USER:"تعديل مستخدم",UPDATE_USER_V610:"تعديل مستخدم",update_user_v610:"تعديل مستخدم",UPDATE_PASSWORD_SETTINGS:"تعديل كلمات المرور",UPDATE_ACTION_PASSWORDS:"تعديل كلمات مرور العمليات"};
    return map[action] || (typeof translateAction==="function"?translateAction(action):action||"عملية");
  }
  function detailsObject(log){ return log&&log.details&&typeof log.details==="object"?log.details:{}; }
  function auditSummary(log){
    var d=detailsObject(log), a=String(log.action||""), failed=String(d.result||"").toLowerCase()==="failed";
    if(failed){
      var target=d.region_name||d.distribution_name||log.relatedCaseId||"الهدف المحدد";
      return "فشلت محاولة «"+actionLabel(a)+"» على "+target+". "+(d.reason||d.error||"لم تكتمل العملية.");
    }
    if(a==="DELETE_REGION_V619") return "تم تعطيل المنطقة «"+(d.region_name||log.relatedCaseId||"")+"» مع الاحتفاظ بـ"+Number(d.cases_count||0)+" حالة و"+Number(d.medical_requests_count||0)+" طلب طبي.";
    if(a==="DELETE_DISTRIBUTION_V619") return "تم حذف التوزيع «"+(d.distribution_name||log.relatedCaseId||"")+"» مع الاحتفاظ بـ"+Number(d.total_items||0)+" عنصر للمراجعة.";
    if(a==="BULK_UPDATE_DELIVERY_V619") return "تم تطبيق حالة «"+(d.target_status||"")+"» على "+Number(d.updated_count||0)+" حالة واستثناء "+Number(d.excluded_count||0)+" حالة.";
    if(a==="SAVE_DISTRIBUTION") return "تم حفظ توزيع «"+(d.name||"")+"» ويضم "+Number(d.items||0)+" حالة.";
    if(a==="UPDATE_PASSWORD_SETTINGS"||a==="UPDATE_ACTION_PASSWORDS") return "تم تعديل إعدادات كلمات مرور العمليات.";
    if(a==="UPDATE_USER"||a==="UPDATE_USER_V610"||a==="update_user_v610") return "تم تعديل بيانات المستخدم «"+(d.username||d.display_name||log.relatedCaseId||"")+"».";
    return d.message||d.summary||actionLabel(a);
  }
  async function loadLogs(page){
    if(typeof userHasPermission==="function"&&!userHasPermission("canViewLogs")){showPermissionDenied();return;}
    logPage=Math.max(Number(page)||1,1);
    var status=document.getElementById("logsStatus"),list=document.getElementById("logsList"),bridge=window.SONA3_V070_SUPABASE_ADMIN_BRIDGE;
    if(status)status.textContent="جاري تحميل سجل النشاطات..."; if(list)list.innerHTML="";
    try{
      if(typeof showLoader==="function")showLoader("جاري تحميل سجل النشاطات...");
      var result=bridge&&typeof bridge.listAuditLogs==="function"?await bridge.listAuditLogs(logPage,logPageSize):{success:false,logs:[]};
      if(!result.success)throw new Error(result.message||"سجل النشاطات غير متاح");
      lastLogs=result.logs||[]; logHasMore=!!result.hasMore; renderLogs();
    }catch(err){if(status)status.textContent=err.message||"تعذر تحميل السجل";}
    finally{if(typeof hideLoader==="function")hideLoader();}
  }
  function renderLogs(){
    var list=document.getElementById("logsList"),status=document.getElementById("logsStatus");if(!list)return;
    var q=String(document.getElementById("logSearchInput")&&document.getElementById("logSearchInput").value||"").trim().toLowerCase();
    var af=document.getElementById("logActionFilter"),filter=af?af.value:"";
    var logs=(lastLogs||[]).filter(function(log){var raw=JSON.stringify(log.details||{});return (!filter||String(log.action||"")===filter)&&(!q||[log.username,log.action,log.relatedCaseId,raw,auditSummary(log)].join(" ").toLowerCase().includes(q));});
    if(status)status.textContent="الصفحة "+logPage+" · عدد العمليات المعروضة: "+logs.length;
    var cards=logs.map(function(log){var raw=JSON.stringify(log.raw||log.details||{},null,2);return '<div class="log-card"><div class="log-card-head"><span class="log-action-badge">'+escapeText(actionLabel(log.action))+'</span><div class="log-meta">'+escapeText(formatLogDate(log.dateTime))+'</div></div><div class="log-meta"><strong>المستخدم:</strong> '+escapeText(log.username||"-")+'</div><div class="log-details">'+escapeText(auditSummary(log))+'</div><details class="technical-details"><summary>تفاصيل تقنية</summary><pre>'+escapeText(raw)+'</pre></details></div>';}).join("");
    if(!cards)cards='<div class="empty-settings-card"><h3>لا توجد عمليات</h3><p>لا توجد نتائج مطابقة.</p></div>';
    list.innerHTML=cards+'<div class="logs-pagination"><button class="btn btn-light" id="logsPrevBtn" type="button">السابق</button><span>صفحة '+logPage+'</span><button class="btn btn-light" id="logsNextBtn" type="button">التالي</button></div>';
    var prev=document.getElementById("logsPrevBtn"),next=document.getElementById("logsNextBtn");if(prev){prev.disabled=logPage<=1;prev.onclick=function(){loadLogs(logPage-1);};}if(next){next.disabled=!logHasMore;next.onclick=function(){loadLogs(logPage+1);};}
  }

  function bind(){
    criticalCssLinks().forEach(function(link){
      link.addEventListener("load",scheduleSplashRelease,{once:true});
      link.addEventListener("error",scheduleSplashRelease,{once:true});
    });
    window.addEventListener("load",scheduleSplashRelease,{once:true});
    lockSplashThemeColor();
    applyVersion(); wrapOutcome("showApp"); wrapOutcome("showLogin"); checkBootState(); installDistribution(); applyRegionSelectScope(document);
    window.loadLogsForSettings=function(){return loadLogs(1);}; window.renderLogsList=renderLogs;
    document.addEventListener("sona3:session-ready",function(){applyVersion();checkBootState();applyRegionSelectScope(document);});
    document.addEventListener("sona3:version-changed",applyVersion);
    document.addEventListener("sona3:theme-changed",function(){if(document.getElementById("sona3AppSplash"))lockSplashThemeColor();});
    document.addEventListener("input",function(e){if(e.target&&e.target.id==="dtExceptionSearch")renderExceptionSuggestions();});
    document.addEventListener("click",function(e){
      var add=e.target&&e.target.closest&&e.target.closest("[data-add-exception]"); if(add){exceptionIds.add(add.getAttribute("data-add-exception"));renderExceptions();var i=document.getElementById("dtExceptionSearch");if(i)i.value="";renderExceptionSuggestions();return;}
      var rem=e.target&&e.target.closest&&e.target.closest("[data-remove-exception]"); if(rem){exceptionIds.delete(rem.getAttribute("data-remove-exception"));renderExceptions();return;}
      if(!e.target.closest(".dt-exception-picker")){var b=document.getElementById("dtExceptionSuggestions");if(b)b.hidden=true;}
    });
    new MutationObserver(function(mutations){mutations.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType!==1)return;applyRegionSelectScope(n);if(n.parentElement&&n.parentElement.matches("select"))applyRegionSelectScope(n.parentElement);});});}).observe(document.documentElement,{childList:true,subtree:true});
    setTimeout(checkBootState,250); setTimeout(checkBootState,1200); setTimeout(function(){ splashHideRequested=true; scheduleSplashRelease(); },15000);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
})();

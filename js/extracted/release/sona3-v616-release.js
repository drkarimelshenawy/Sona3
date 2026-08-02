/* Sona3 v6.1.6 Final Production — scoped medical/PDF, lifecycle and regression fixes. */
(function(){
  "use strict";
  if(window.__SONA3_V616_RELEASE__) return;
  window.__SONA3_V616_RELEASE__ = true;

  var VERSION = "v6.2.0";
  var BUILD = "v620-20260730-remediation2";
  var STORE_KEY = "sona3.medicalServices.v083";
  var MEDICAL_LOAD_KEY = "sona3.medical.v616.lastLoaded";
  var PRELOAD_PREFIX = "sona3.fullLoad.v616.";
  var SERVICE_TYPES = ["عملية","علاج","كشف","تحاليل","أشعة","جهاز طبي","علاج طبيعي","أخرى"];
  var STATUSES = ["جديد","تحت المراجعة","مستندات ناقصة","بانتظار عرض سعر","معتمد","مرفوض","تم الدفع جزئيًا","تم الدفع بالكامل","تم التنفيذ","متابعة شهرية","مغلق"];
  var REQUEST_NATURE = ["تنفيذ مرة واحدة","متابعة شهرية / علاج شهري","متابعة مؤقتة"];
  var PRIORITIES = ["عادي","مهم","عاجل","طارئ"];
  var ATTACHMENT_TYPES = ["مرفق طبي","تقرير طبي","روشتة","أشعة","تحاليل","عرض سعر","إيصال دفع","بطاقة / إثبات","أخرى"];
  var activeMedicalDetailsId = "";
  var activeMedicalDetailsSnapshot = null;
  var MEDICAL_DETAILS_LAYER_KEY = "medical-details";
  var medicalShellReady = false;
  var medicalFirstLoadDone = false;
  var currentFormRoute = null;
  var draftTimer = null;
  var caseSearchRows = new Map();
  var caseSearchTimer = null;
  var caseSearchSequence = 0;
  var pendingFilesByRoute = new Map();
  var removedAttachmentsByRoute = new Map();
  var removedAttachmentReasonsByRoute = new Map();
  var formVisibilityHandlerBound = false;
  var formDirty = false;
  var formBaseline = "";
  var navigationBypass = false;
  var recentLoadingSeen = false;
  var readinessRan = false;
  var VIEW_STATE_PREFIX = "sona3.viewState.v616.";
  var medicalGroupCollapseState = new Map();

  function safe(fn,fallback){try{return fn();}catch(_){return fallback;}}
  function $(id){return document.getElementById(id);}
  function esc(value){return String(value==null?"":value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch];});}
  function num(value){var n=Number(String(value==null?"":value).replace(/[^\d.-]/g,""));return Number.isFinite(n)?n:0;}
  function money(value){return num(value).toLocaleString("ar-EG");}
  function hasValue(value){return value!==null&&value!==undefined&&String(value).trim()!=="";}
  function amountText(value){return hasValue(value)?money(value)+" ج.م":"";}
  function remainingNullable(row){
    var candidates=[row&&row.approvedAmount,row&&row.requestedAmount,row&&row.expectedCost],basis=null,found=false;
    for(var i=0;i<candidates.length;i++){if(hasValue(candidates[i])){basis=num(candidates[i]);found=true;break;}}
    if(!found)return null;
    return Math.max(basis-(hasValue(row&&row.paidAmount)?num(row.paidAmount):0),0);
  }
  function generatedFileName(parts,extension){
    return window.SONA3_FILE_NAMES.build(parts,extension||"");
  }
  function toast(message,type,ms){if(typeof window.showToast==="function")window.showToast(message,type||"info",ms||3000);}
  function permission(key){
    if(window.SONA3_SESSION_MANAGER&&typeof window.SONA3_SESSION_MANAGER.hasPermission==="function")return window.SONA3_SESSION_MANAGER.hasPermission(key);
    return typeof window.userHasPermission==="function"&&window.userHasPermission(key);
  }
  function readMedical(){var rows=safe(function(){return JSON.parse(localStorage.getItem(STORE_KEY)||"[]");},[]);return Array.isArray(rows)?rows:[];}
  function bridge(){return window.SONA3_V085_MEDICAL||null;}
  function currentRows(){var b=bridge();if(b&&typeof b.getItems==="function"){var rows=b.getItems();if(Array.isArray(rows)&&((typeof b.isLoaded==="function"&&b.isLoaded())||rows.length))return rows;}return readMedical();}
  function remaining(row){var basis=num(row.approvedAmount)||num(row.requestedAmount)||num(row.expectedCost);return Math.max(basis-num(row.paidAmount),0);}
  function fmtDate(value){if(!value)return "-";var d=new Date(value);return Number.isNaN(d.getTime())?String(value):d.toLocaleString("ar-EG");}
  function statusClass(status){
    status=String(status||"");
    if(status==="تحت المراجعة")return "status-review";
    if(status==="مرفوض")return "status-rejected";
    if(status==="معتمد")return "status-approved";
    if(status==="تم التنفيذ")return "status-executed";
    if(status==="متابعة شهرية")return "status-monthly";
    return "";
  }
  function activateOnly(id){
    if(typeof window.closeSidebar==="function")window.closeSidebar();
    document.querySelectorAll(".tab-btn").forEach(function(el){el.classList.remove("active");});
    document.querySelectorAll(".tab-content").forEach(function(el){el.classList.remove("active");});
    var page=$(id);if(page)page.classList.add("active");
    document.body.classList.remove("home-view","settings-mode","distribution-mode");
    if(typeof window.updateQuickNav==="function")window.updateQuickNav(id==="medical"||id==="medicalFormPage"?"medical":"");
  }
  function hasUnsavedForm(){return !!(formDirty&&$("medForm")&&$("medicalFormPage")&&$("medicalFormPage").classList.contains("active"));}
  function confirmDiscardChanges(){return !hasUnsavedForm()||window.confirm("هناك تعديلات غير محفوظة. هل تريد مغادرة الاستمارة وفقد هذه التعديلات؟");}
  function activeTabId(){var active=document.querySelector(".tab-content.active");return active&&active.id||"";}
  function viewStateKey(id){return VIEW_STATE_PREFIX+String(id||"");}
  function saveActiveViewState(){
    var id=activeTabId();if(!id||id==="medicalFormPage")return;var root=$(id);if(!root)return;
    var values={};root.querySelectorAll("input[id],select[id]").forEach(function(el){if(el.type==="file"||el.type==="password"||el.type==="hidden")return;if(!/(search|filter|region|status|service|nature|volunteer)/i.test(el.id))return;values[el.id]=el.value;});
    safe(function(){sessionStorage.setItem(viewStateKey(id),JSON.stringify({scrollY:window.scrollY||0,values:values,at:Date.now()}));});
  }
  function restoreViewState(id){
    var state=safe(function(){return JSON.parse(sessionStorage.getItem(viewStateKey(id))||"null");},null);if(!state)return;
    Object.keys(state.values||{}).forEach(function(key){var el=$(key);if(el&&el.value!==state.values[key])el.value=state.values[key];});
    if(id==="medical"&&medicalShellReady)renderMedical(false);
    requestAnimationFrame(function(){window.scrollTo(0,Number(state.scrollY)||0);});
  }
  function navigate(tab,options){
    options=options||{};
    var active=window.__SONA3_MEDICAL_FORM_ACTIVE__;
    var sameForm=tab==="medicalForm"&&active&&String(active.mode||"add")===String(options.mode||"add")&&String(active.id||"")===String(options.id||"");
    if(!navigationBypass&&!sameForm&&!confirmDiscardChanges())return false;
    if(!sameForm)saveActiveViewState();
    if(window.SONA3_NAVIGATION_MANAGER&&typeof window.SONA3_NAVIGATION_MANAGER.navigate==="function")return window.SONA3_NAVIGATION_MANAGER.navigate(tab,options);
    return false;
  }

  /* ---------------- Medical list ---------------- */
  function ensureMedicalPage(){
    var page=$("medical");
    if(!page){
      page=document.createElement("div");page.id="medical";page.className="tab-content";
      ($("mainApp")||document.querySelector(".container")||document.body).appendChild(page);
    }
    if(!medicalShellReady){
      page.innerHTML='<div class="v613-medical-page" id="medicalPage">'+
        '<section class="v613-medical-stats-shell v613-medical-summary-card"><div class="v613-medical-summary-title"><h2>الخدمات الطبية</h2></div><div class="v613-medical-stats" id="v613MedicalStats"></div><div class="v613-export-row"><button type="button" class="v613-export-btn" id="medExportCsvBtn">CSV</button><button type="button" class="v613-export-btn" id="medExportPdfBtn">كشف PDF</button></div></section>'+
        '<section class="v613-medical-tools"><div class="v613-search-row"><input class="v613-search-input" id="medSearchInput" placeholder="بحث بالاسم أو الرقم القومي أو رقم الطلب"><button type="button" class="v613-primary-btn v613-search-btn" id="medSearchBtn">بحث</button></div>'+
        '<div class="v613-filter-row"><button type="button" class="v613-filter-toggle" id="medExtraFilterBtn" title="فلاتر إضافية" aria-label="إظهار الفلاتر الإضافية">☷</button><select id="medServiceFilter" aria-label="فلتر نوع الخدمة الطبية"><option value="">كل الخدمات</option>'+SERVICE_TYPES.map(function(v){return '<option value="'+esc(v)+'">'+esc(v)+'</option>';}).join("")+'</select><select id="medStatusFilter" aria-label="فلتر حالة الطلب الطبي"><option value="">كل الحالات</option>'+STATUSES.map(function(v){return '<option value="'+esc(v)+'">'+esc(v)+'</option>';}).join("")+'</select></div>'+
        '<div class="v613-extra-filters" id="medExtraFilters"><select id="medRegionFilter"><option value="">كل المناطق</option></select><select id="medNatureFilter"><option value="">كل أنواع المتابعة</option>'+REQUEST_NATURE.map(function(v){return '<option value="'+esc(v)+'">'+esc(v)+'</option>';}).join("")+'</select></div>'+
        '<button type="button" class="v613-primary-btn v613-add-bar" id="medAddBar">＋ إضافة طلب خدمة طبية</button></section>'+
        '<div class="v613-med-list-head"><h3>الطلبات المسجلة</h3><span id="medVisibleCount">0 طلب</span></div><div class="v613-med-list" id="medRequestList"></div>'+
        '<button type="button" class="v613-fab" id="medFloatingAdd" title="إضافة طلب خدمة طبية" aria-label="إضافة طلب خدمة طبية">＋</button></div>';
      bindMedicalPage();medicalShellReady=true;
    }
    return page;
  }
  function bindMedicalPage(){
    var search=$("medSearchInput"), status=$("medStatusFilter"), service=$("medServiceFilter"), region=$("medRegionFilter"), nature=$("medNatureFilter");
    $("medSearchBtn").addEventListener("click",function(){renderMedical(true);});
    if(search)search.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();renderMedical(true);}});
    [status,service,region,nature].forEach(function(el){if(el)el.addEventListener("change",function(){renderMedical(true);});});
    $("medExtraFilterBtn").addEventListener("click",function(){$("medExtraFilters").classList.toggle("open");});
    [$("medAddBar"),$("medFloatingAdd")].forEach(function(el){el.addEventListener("click",function(){navigate("medicalForm",{mode:"add"});});});
    $("medExportCsvBtn").addEventListener("click",exportMedicalCsv);
    $("medExportPdfBtn").addEventListener("click",function(){printMedicalList(filteredMedicalRows());});
    $("medRequestList").addEventListener("click",function(event){
      var linkedResearch=event.target.closest("[data-med-linked-research]");
      if(linkedResearch){openLinkedDetailedResearch(linkedResearch.getAttribute("data-med-linked-research"));return;}
      var groupToggle=event.target.closest("[data-med-group-toggle]");
      if(groupToggle){
        var group=groupToggle.closest("[data-med-group-key]");if(!group)return;
        var key=group.getAttribute("data-med-group-key")||"",collapsed=!group.classList.contains("collapsed");
        group.classList.toggle("collapsed",collapsed);groupToggle.setAttribute("aria-expanded",collapsed?"false":"true");medicalGroupCollapseState.set(key,collapsed);return;
      }
      var view=event.target.closest("[data-v613-view]");
      if(view){var row=currentRows().find(function(x){return String(x.id)===String(view.getAttribute("data-v613-view"));});if(row)openMedicalDetails(row);return;}
      var edit=event.target.closest("[data-v613-edit]");if(edit){navigate("medicalForm",{mode:"edit",id:edit.getAttribute("data-v613-edit")});return;}
      var pdf=event.target.closest("[data-v613-pdf]");if(pdf){var row=currentRows().find(function(x){return String(x.id)===String(pdf.getAttribute("data-v613-pdf"));});if(row)printMedicalCase(row);}
    });
  }
  function cssEscape(value){return window.CSS&&CSS.escape?CSS.escape(String(value)):String(value).replace(/["\\]/g,"\\$&");}
  function populateRegionFilter(rows){
    var select=$("medRegionFilter");if(!select)return;var selected=select.value;
    var values=Array.from(new Set(rows.map(function(x){return String(x.region||"").trim();}).filter(Boolean))).sort(function(a,b){return a.localeCompare(b,"ar");});
    select.innerHTML='<option value="">كل المناطق</option>'+values.map(function(v){return '<option value="'+esc(v)+'">'+esc(v)+'</option>';}).join("");
    if(values.indexOf(selected)!==-1)select.value=selected;
  }
  function filteredMedicalRows(sourceRows){
    var rows=Array.isArray(sourceRows)?sourceRows:currentRows();
    var q=String($("medSearchInput")&&$("medSearchInput").value||"").trim().toLowerCase();
    var status=String($("medStatusFilter")&&$("medStatusFilter").value||"");
    var service=String($("medServiceFilter")&&$("medServiceFilter").value||"");
    var region=String($("medRegionFilter")&&$("medRegionFilter").value||"");
    var nature=String($("medNatureFilter")&&$("medNatureFilter").value||"");
    return rows.filter(function(x){
      var hay=[x.beneficiaryName,x.caseName,x.nationalId,x.medicalId,x.id,x.phone,x.linkedCaseKey].join(" ").toLowerCase();
      return (!q||hay.indexOf(q)!==-1)&&(!status||x.status===status)&&(!service||(x.serviceTypes||[]).indexOf(service)!==-1)&&(!region||x.region===region)&&(!nature||x.requestNature===nature);
    });
  }
  function renderStats(rows){
    var active=rows.filter(function(x){return ["مرفوض","تم التنفيذ","مغلق"].indexOf(x.status)===-1;}).length;
    var monthly=rows.filter(function(x){return x.status==="متابعة شهرية"||String(x.requestNature||"").indexOf("شهرية")!==-1;}).length;
    var remain=rows.reduce(function(sum,x){return sum+remaining(x);},0);
    $("v613MedicalStats").innerHTML=[
      ["إجمالي الطلبات",rows.length.toLocaleString("ar-EG")],
      ["طلبات نشطة",active.toLocaleString("ar-EG")],
      ["متابعة شهرية",monthly.toLocaleString("ar-EG")],
      ["إجمالي المتبقي",money(remain)+" ج.م"]
    ].map(function(item){return '<div class="v613-medical-stat"><small>'+item[0]+'</small><strong>'+item[1]+'</strong></div>';}).join("");
  }
  function detailField(label,value,wide){
    if(value==null||String(value).trim()==="")return "";
    return '<div class="v619-med-detail-field '+(wide?"wide":"")+'"><small>'+esc(label)+'</small><b>'+esc(value)+'</b></div>';
  }
  function medicalAttachmentCount(row){
    var records=Array.isArray(row&&row.attachmentRecords)?row.attachmentRecords.filter(Boolean):[];
    if(records.length)return records.length;
    return Array.isArray(row&&row.attachments)?row.attachments.filter(Boolean).length:0;
  }
  function attachmentTypeText(item){return String(item&&item.type||"مرفق طبي").trim()||"مرفق طبي";}
  function medicalAttachmentGallery(row,context){
    var records=Array.isArray(row&&row.attachmentRecords)?row.attachmentRecords.filter(Boolean):[];
    if(!records.length)return '<div class="v619-med-attachments-empty">لا توجد مرفقات طبية محفوظة.</div>';
    var beneficiary=String(row&& (row.beneficiaryName||row.caseName)||"الحالة").trim()||"الحالة";
    return '<div class="v619-med-attachment-gallery '+(context==="form"?"form-gallery":"")+'">'+records.map(function(item,index){
      var type=attachmentTypeText(item),name=item.name||("مرفق "+(index+1).toLocaleString("ar-EG")),downloadName=beneficiary+" - "+type;
      var media=item.url?'<button type="button" class="v619-med-attachment-image" data-med-image="'+esc(item.url)+'" data-med-download-url="'+esc(item.originalUrl||item.url)+'" data-med-download-name="'+esc(downloadName)+'" data-med-download-mime="'+esc(item.mimeType||"")+'" data-sona3-r2-key="'+esc(item.r2Key||"")+'"><img src="'+esc(item.url)+'" alt="'+esc(type)+'" loading="lazy" decoding="async"></button>':'<div class="v619-med-attachment-unavailable">'+(item.signedUnavailable?'الصورة غير متاحة مؤقتًا':'لا تتوفر معاينة')+'</div>';
      return '<figure class="v619-med-attachment-card">'+media+'<figcaption><span>'+esc(type)+'</span><small>'+esc(name)+'</small></figcaption></figure>';
    }).join("")+'</div>';
  }
  function detailSection(number,title,body){return body?'<section class="v619-med-detail-section"><h4><span>'+esc(number)+'</span>'+esc(title)+'</h4><div class="v619-med-detail-grid">'+body+'</div></section>':"";}
  function medicalRowId(row){return String(row&&(row.id||row.medicalId)||"");}
  function detailedResearchKey(row){
    var key=String(row&&row.linkedCaseKey||"").trim();
    if(key.indexOf("DRSEARCH:")===0)return key;
    var id=String(row&&row.linkedResearchId||"").trim();
    return id?"DRSEARCH:"+id:"";
  }
  function detailedResearchId(row){var key=detailedResearchKey(row);return key.indexOf("DRSEARCH:")===0?key.slice(9):"";}
  function detailedResearchMeta(row){
    var key=detailedResearchKey(row),id=detailedResearchId(row),resolved=key?findCase(key):null;
    return {key:key,id:id,name:String(row&&row.caseName||resolved&&resolved.name||"").trim(),code:String(row&&row.linkedResearchCode||resolved&&resolved.researchCode||"").trim()};
  }
  function buildDetailedMedicalGroups(rows){
    var groups=new Map();
    (rows||[]).forEach(function(item){
      var key=detailedResearchKey(item);if(!key)return;
      if(!groups.has(key))groups.set(key,{rows:[],beneficiaries:new Set()});
      var group=groups.get(key),beneficiary=String(item.beneficiaryName||"").trim().toLowerCase();
      group.rows.push(item);group.beneficiaries.add(beneficiary||("__row__"+medicalRowId(item)));
    });
    return groups;
  }
  function detailedMedicalGroup(row,groups){
    var key=detailedResearchKey(row);if(!key)return null;
    if(groups&&groups.has(key))return groups.get(key);
    return buildDetailedMedicalGroups(currentRows()).get(key)||null;
  }
  function medicalServiceText(row){
    var values=(row&&row.serviceTypes||[]).concat(row&&row.otherService?[row.otherService]:[]).filter(Boolean);
    return values.join("، ")||"خدمة طبية غير محددة";
  }
  function medicalGroupTitle(count, linked, researchName){
    count=Number(count)||0;
    if(linked){
      if(count===1)return "خدمة طبية مرتبطة ببحث: "+researchName;
      if(count===2)return "خدمتان طبيتان مرتبطتان ببحث: "+researchName;
      return count.toLocaleString("ar-EG")+" خدمات طبية مرتبطة ببحث: "+researchName;
    }
    if(count===1)return "خدمة طبية غير مرتبطة ببحث تفصيلي";
    if(count===2)return "خدمتان طبيتان غير مرتبطتين ببحث تفصيلي";
    return count.toLocaleString("ar-EG")+" خدمات طبية غير مرتبطة ببحث تفصيلي";
  }
  function buildMedicalListGroups(rows){
    var linked=new Map(),unlinked=[];
    (rows||[]).forEach(function(row){
      var key=detailedResearchKey(row);
      if(!key){unlinked.push(row);return;}
      if(!linked.has(key))linked.set(key,{key:key,rows:[],meta:detailedResearchMeta(row)});
      linked.get(key).rows.push(row);
    });
    var result=Array.from(linked.values());
    if(unlinked.length)result.push({key:"__unlinked__",rows:unlinked,meta:null});
    return result;
  }
  function medicalListGroupHtml(group,allGroups){
    var linked=!!(group.meta&&group.meta.id),key=group.key||"__unlinked__",collapsed=medicalGroupCollapseState.get(key)===true,count=group.rows.length;
    var title=medicalGroupTitle(count,linked,group.meta&&group.meta.name||"بدون اسم");
    var secondary=linked
      ? [group.meta.code?"كود البحث: "+group.meta.code:"",(detailedMedicalGroup(group.rows[0],allGroups)&&detailedMedicalGroup(group.rows[0],allGroups).beneficiaries.size||count).toLocaleString("ar-EG")+" مستفيد"].filter(Boolean).join(" • ")
      : "طلبات مستقلة غير تابعة لبحث حالة تفصيلي";
    return '<section class="v620-med-group '+(linked?'linked':'unlinked')+(collapsed?' collapsed':'')+'" data-med-group-key="'+esc(key)+'">'+
      '<header class="v620-med-group-head"><button type="button" class="v620-med-group-toggle" data-med-group-toggle aria-expanded="'+(collapsed?'false':'true')+'"><span class="v620-med-group-arrow">⌄</span><span><b>'+esc(title)+'</b><small>'+esc(secondary)+'</small></span></button>'+
      (linked?'<button type="button" class="v620-med-group-open" data-med-linked-research="'+esc(group.meta.id)+'">فتح البحث التفصيلي</button>':'')+'</header>'+
      '<div class="v620-med-group-body">'+group.rows.map(function(row){return cardHtml(row,allGroups,true);}).join("")+'</div></section>';
  }
  function groupedMedicalListHtml(rows,allGroups){
    return buildMedicalListGroups(rows).map(function(group){return medicalListGroupHtml(group,allGroups);}).join("");
  }
  function linkedResearchCardHtml(row,groups){
    var meta=detailedResearchMeta(row),group=detailedMedicalGroup(row,groups);
    if(!meta.key||!meta.id)return '<div class="v620-med-link-badge unlinked"><span>غير مرتبطة ببحث تفصيلي</span></div>';
    var beneficiaryCount=group?group.beneficiaries.size:1;
    return '<div class="v620-med-link-badge linked"><button type="button" data-med-linked-research="'+esc(meta.id)+'"><span>مرتبط ببحث: '+esc(meta.name||"بدون اسم")+'</span>'+(meta.code?'<small>كود '+esc(meta.code)+'</small>':'')+'</button><em>'+beneficiaryCount.toLocaleString("ar-EG")+' مستفيد مرتبط بهذا البحث</em></div>';
  }
  function linkedResearchDetailsHtml(row){
    var meta=detailedResearchMeta(row),group=detailedMedicalGroup(row);
    if(!meta.key||!meta.id)return "";
    var currentId=medicalRowId(row),related=(group&&group.rows||[]).filter(function(item){return medicalRowId(item)!==currentId;});
    var summary=group?group.beneficiaries.size.toLocaleString("ar-EG")+' مستفيد • '+group.rows.length.toLocaleString("ar-EG")+' خدمة':'بحث تفصيلي مرتبط';
    var list=related.length?'<div class="v620-med-related-list">'+related.map(function(item){return '<div class="v620-med-related-item"><div><b>'+esc(item.beneficiaryName||"بدون اسم")+'</b><small>'+esc([item.relation,medicalServiceText(item)].filter(Boolean).join(" • "))+'</small></div><span class="'+esc(statusClass(item.status))+'">'+esc(item.status||"جديد")+'</span></div>';}).join("")+'</div>':'<div class="v620-med-related-empty">لا توجد خدمات طبية أخرى مرتبطة بهذا البحث.</div>';
    return '<section class="v619-med-detail-section v620-med-linked-details"><h4><span>٧</span>الخدمات المرتبطة بنفس البحث التفصيلي</h4><div class="v620-med-linked-details-head"><button type="button" data-med-linked-research="'+esc(meta.id)+'"><b>'+esc(meta.name||"بدون اسم")+'</b>'+(meta.code?'<small>كود البحث: '+esc(meta.code)+'</small>':'')+'</button><em>'+esc(summary)+'</em></div>'+list+'</section>';
  }
  function openLinkedDetailedResearch(id){
    id=String(id||"").trim();
    var api=window.SONA3_DETAILED_RESEARCH;
    if(!id||!api||typeof api.openFromMainSearch!=="function"){toast("تعذر فتح البحث التفصيلي المرتبط","error",3500);return false;}
    var open=function(){Promise.resolve(api.openFromMainSearch(id)).catch(function(error){toast(error&&error.message||"تعذر فتح البحث التفصيلي المرتبط","error",4000);});};
    var modal=$("v619MedicalDetailsModal");
    if(modal&&modal.classList.contains("open")){closeMedicalDetails({afterClose:open});return true;}
    open();return true;
  }
  function medicalLayerCanCloseOnEscape(){
    var lightbox=$("imgLightbox");
    return !(lightbox&&lightbox.classList.contains("open"));
  }
  function hideMedicalDetails(){
    var snapshot=activeMedicalDetailsSnapshot;
    var modal=$("v619MedicalDetailsModal");
    if(modal){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");document.body.classList.remove("v619-med-modal-open");}
    activeMedicalDetailsId="";
    activeMedicalDetailsSnapshot=null;
    if(snapshot)setTimeout(function(){window.scrollTo({top:Number(snapshot.scrollY)||0,left:0,behavior:"auto"});},0);
  }
  function closeMedicalDetails(options){
    options=options||{};
    window.SONA3_LAYER_HISTORY.close(MEDICAL_DETAILS_LAYER_KEY,{
      reason:options.reason||"close-button",
      afterClose:options.afterClose
    });
  }
  function ensureMedicalDetailsModal(){
    var modal=$("v619MedicalDetailsModal");if(modal)return modal;
    modal=document.createElement("div");modal.id="v619MedicalDetailsModal";modal.className="v619-med-details-modal";modal.setAttribute("aria-hidden","true");
    modal.innerHTML='<div class="v619-med-details-dialog" role="dialog" aria-modal="true" aria-labelledby="v619MedicalDetailsName"><header><div><small>تفاصيل طلب الخدمة الطبية</small><h3 id="v619MedicalDetailsName"></h3><p id="v619MedicalDetailsMeta"></p></div><button type="button" data-med-modal-close aria-label="إغلاق">×</button></header><main id="v619MedicalDetailsBody"></main><footer><button type="button" class="edit" data-med-modal-edit>تعديل</button><button type="button" class="pdf" data-med-modal-pdf>PDF</button><button type="button" data-med-modal-close>إغلاق</button></footer></div>';
    document.body.appendChild(modal);
    modal.addEventListener("click",function(event){
      if(event.target===modal||event.target.closest("[data-med-modal-close]")){closeMedicalDetails();return;}
      var image=event.target.closest("[data-med-image]");if(image){
        var src=image.getAttribute("data-med-image");
        if(src&&window.SONA3_IMAGE_VIEWER)window.SONA3_IMAGE_VIEWER.open(image);
        return;
      }
      var linkedResearch=event.target.closest("[data-med-linked-research]");
      if(linkedResearch){openLinkedDetailedResearch(linkedResearch.getAttribute("data-med-linked-research"));return;}
      if(event.target.closest("[data-med-modal-edit]")){
        var id=activeMedicalDetailsId;
        closeMedicalDetails({afterClose:function(){if(id)navigate("medicalForm",{mode:"edit",id:id});}});return;
      }
      if(event.target.closest("[data-med-modal-pdf]")){var row=currentRows().find(function(x){return String(x.id)===String(activeMedicalDetailsId);});if(row)printMedicalCase(row);}
    });
    return modal;
  }
  function medicalAuditName(row,key){var name=row&&row[key+"ByName"],id=row&&row[key+"By"];return name||(id?"اسم المستخدم غير متاح":"");}
  function openMedicalDetails(row,options){
    options=options||{};
    var modal=ensureMedicalDetailsModal(),id=String(row.id||row.medicalId||"");activeMedicalDetailsId=id;
    activeMedicalDetailsSnapshot={id:id,scrollY:options.scrollY==null?window.scrollY:Number(options.scrollY)};
    $("v619MedicalDetailsName").textContent=row.beneficiaryName||row.caseName||"بدون اسم";
    $("v619MedicalDetailsMeta").textContent=[row.medicalId||id,row.status,row.region].filter(Boolean).join(" • ");
    var services=(row.serviceTypes||[]).concat(row.otherService?[row.otherService]:[]).join("، ");
    var request=detailField("رقم الطلب",row.medicalId||id)+detailField("حالة الطلب",row.status)+detailField("مصدر الطلب",row.source)+detailField("المنطقة",row.region);
    var beneficiary=detailField("اسم متلقي الخدمة",row.beneficiaryName,true)+detailField("الحالة المرتبطة",row.caseName||"طلب مستقل")+detailField("صلة المستفيد",row.relation)+detailField("الرقم القومي",row.nationalId)+detailField("السن",row.age)+detailField("النوع",row.gender)+detailField("الهاتف",row.phone)+detailField("العنوان",row.address,true);
    var medical=detailField("نوع الخدمة",services,true)+detailField("التشخيص",row.diagnosis,true)+detailField("التخصص",row.specialty)+detailField("الجهة الطبية",row.providerName)+detailField("الأولوية",row.priority)+detailField("نوع المتابعة",row.requestNature);
    var finance=detailField("التكلفة المتوقعة",amountText(row.expectedCost))+detailField("المبلغ المطلوب",amountText(row.requestedAmount))+detailField("المبلغ المعتمد",amountText(row.approvedAmount))+detailField("المدفوع",amountText(row.paidAmount))+detailField("المتبقي",amountText(remainingNullable(row)));
    var notes=detailField("الملاحظات",row.notes,true);
    var audit=detailField("أنشأ السجل",medicalAuditName(row,"created"))+detailField("تاريخ الإنشاء",row.createdAt?fmtDate(row.createdAt):"")+detailField("آخر من عدّل",medicalAuditName(row,"updated"))+detailField("تاريخ آخر تعديل",row.updatedAt?fmtDate(row.updatedAt):"");
    var linkedDetails=linkedResearchDetailsHtml(row),attachmentNumber=linkedDetails?"٨":"٧";
    $("v619MedicalDetailsBody").innerHTML=detailSection("١","بيانات الطلب",request)+detailSection("٢","بيانات متلقي الخدمة",beneficiary)+detailSection("٣","الخدمة والحالة الطبية",medical)+detailSection("٤","البيانات المالية",finance)+detailSection("٥","المتابعة والملاحظات",notes)+detailSection("٦","معلومات السجل",audit)+linkedDetails+'<section class="v619-med-detail-section attachments"><h4><span>'+attachmentNumber+'</span>المرفقات الطبية <em>'+medicalAttachmentCount(row).toLocaleString("ar-EG")+'</em></h4>'+medicalAttachmentGallery(row,"details")+'</section>';
    var edit=modal.querySelector("[data-med-modal-edit]");if(edit)edit.disabled=!(permission("canEditMedical")||permission("canApproveMedical"));
    modal.classList.add("open");modal.setAttribute("aria-hidden","false");document.body.classList.add("v619-med-modal-open");
    if(!options.fromHistory){
      var snapshot=Object.assign({},activeMedicalDetailsSnapshot),restoreRow=row;
      window.SONA3_LAYER_HISTORY.open({
        key:MEDICAL_DETAILS_LAYER_KEY,
        id:id,
        onClose:hideMedicalDetails,
        onRestore:function(){openMedicalDetails(restoreRow,{fromHistory:true,scrollY:snapshot.scrollY});},
        closeOnEscape:true,
        canCloseOnEscape:medicalLayerCanCloseOnEscape,
        state:{sona3:true,tab:"medical",scrollY:snapshot.scrollY},
        snapshot:snapshot
      });
    }
  }
  async function openMedicalDetailsById(id){
    id=String(id||"").trim();if(!id)return false;
    await openMedicalServices();
    var row=currentRows().find(function(item){return medicalRowId(item)===id;});
    if(!row){toast("تعذر العثور على الخدمة الطبية المطلوبة","error",4000);return false;}
    openMedicalDetails(row);return true;
  }
  function cardHtml(row,groups,insideGroup){
    var id=String(row.id||row.medicalId||""),cls=statusClass(row.status),tags=(row.serviceTypes||[]).concat(row.otherService?[row.otherService]:[]),attachments=medicalAttachmentCount(row);
    var canEdit=permission("canEditMedical")||permission("canApproveMedical"),canDelete=permission("canDeleteMedical");
    return '<article class="v613-request-card v619-med-request-card '+cls+'">'+
      '<div class="v613-request-top"><div><h3>'+esc(row.beneficiaryName||row.caseName||"بدون اسم")+'</h3><p>'+esc([row.region,row.caseName||"طلب مستقل",row.relation].filter(Boolean).join(" · "))+'</p></div><span class="v613-status '+cls+'">'+esc(row.status||"جديد")+'</span></div>'+
      '<div class="v613-request-body"><div class="v619-med-card-grid"><div class="v613-request-cell request-id"><small>رقم الطلب</small><b>'+esc(row.medicalId||id||"-")+'</b></div><div class="v613-request-cell diagnosis"><small>التشخيص</small><b>'+esc(row.diagnosis||"لا يوجد تشخيص مسجل")+'</b></div></div>'+
      '<div class="v613-tags">'+(tags.length?tags.map(function(v){return '<span class="v613-tag">'+esc(v)+'</span>';}).join(""):'<span class="v613-tag">لا توجد خدمات محددة</span>')+'</div>'+
      (insideGroup?"":linkedResearchCardHtml(row,groups))+
      '<div class="v619-med-card-meta"><span>'+esc(row.requestNature||"تنفيذ مرة واحدة")+'</span><span>'+esc(row.priority||"عادي")+'</span><span class="attachments">📎 '+attachments.toLocaleString("ar-EG")+' مرفق</span></div>'+
      '<div class="v613-actions v619-med-card-actions"><button type="button" class="view" data-v613-view="'+esc(id)+'">عرض التفاصيل</button><button type="button" data-v613-edit="'+esc(id)+'" '+(canEdit?"":"disabled")+'>تعديل</button><button type="button" data-v613-pdf="'+esc(id)+'">PDF</button><button type="button" class="delete" data-del="'+esc(id)+'" '+(canDelete?"":"disabled")+'>حذف</button></div></div></article>';
  }
  function renderMedical(preserveScroll){
    ensureMedicalPage();var y=preserveScroll?window.scrollY:null;var rows=currentRows(),groups=buildDetailedMedicalGroups(rows);populateRegionFilter(rows);renderStats(rows);var filtered=filteredMedicalRows(rows);
    $("medVisibleCount").textContent=filtered.length.toLocaleString("ar-EG")+" طلب";
    $("medRequestList").innerHTML=filtered.length?groupedMedicalListHtml(filtered,groups):'<div class="v613-med-empty">لا توجد طلبات مطابقة.</div>';
    if(y!=null)requestAnimationFrame(function(){window.scrollTo(0,y);});
  }
  async function openMedicalServices(){
    window.__SONA3_MEDICAL_FORM_ACTIVE__ = null;
    if(!permission("canViewMedical")){if(typeof window.showPermissionDenied==="function")window.showPermissionDenied("ليس لديك صلاحية عرض الخدمات الطبية");return false;}
    ensureMedicalPage();activateOnly("medical");renderMedical(true);
    if(!medicalFirstLoadDone){
      if($("medRequestList")&&!currentRows().length)$("medRequestList").innerHTML=skeletonHtml(3);
      var b=bridge();var first=!b||typeof b.isLoaded!=="function"||!b.isLoaded();
      try{
        if(first&&typeof window.showLoader==="function")window.showLoader("جاري تحميل بيانات الخدمات الطبية...");
        if(b&&typeof b.ensureLoaded==="function")await b.ensureLoaded(false);
        medicalFirstLoadDone=true;localStorage.setItem(MEDICAL_LOAD_KEY,String(Date.now()));renderMedical(true);
      }catch(error){toast(error.message||"تعذر تحميل الخدمات الطبية","error",5500);}
      finally{if(first&&typeof window.hideLoader==="function")window.hideLoader();}
    }
    setTimeout(function(){restoreViewState("medical");},0);
    return true;
  }
  function skeletonHtml(count){count=Math.max(1,Number(count)||1);return '<div class="v615-skeleton-list">'+Array.from({length:count}).map(function(){return '<div class="v615-skeleton-card"><span></span><span></span><span></span></div>';}).join("")+'</div>';}
  async function refreshMedicalInBackground(force){
    var b=bridge();if(!b||typeof b.ensureLoaded!=="function")return currentRows();
    toast("جاري تحديث الخدمات الطبية في الخلفية...","info",1800);
    try{var rows=await b.ensureLoaded(!!force);renderMedical(true);toast("تم تحديث الخدمات الطبية","success",1800);return rows;}catch(error){toast(error.message||"تعذر تحديث الخدمات الطبية","error",4000);throw error;}
  }

  /* ---------------- Standalone medical form ---------------- */
  function ensureFormPage(){
    var page=$("medicalFormPage");if(!page){page=document.createElement("div");page.id="medicalFormPage";page.className="tab-content";($("mainApp")||document.querySelector(".container")||document.body).appendChild(page);}return page;
  }
  function caseRows(){var rows=Array.isArray(window.allRows)?window.allRows:safe(function(){return Array.isArray(allRows)?allRows:[];},[]);return (rows||[]).filter(Boolean);}
  function isDetailedCase(row){return !!(row&&row.__detailedResearch);}
  function caseKey(row){return String(row&&(isDetailedCase(row)?row.__medicalKey:(row[10]||row.__supabaseId||row.id))||"");}
  function caseName(row){return String(row&&(isDetailedCase(row)?row.name:(row[1]||row.name||row.case_name))||"");}
  function caseNational(row){return String(row&&(isDetailedCase(row)?row.nationalId:(row[2]||row.nationalId||row.national_id))||"");}
  function casePhone(row){return String(row&&(isDetailedCase(row)?row.phone:(row[3]||row.phone))||"");}
  function caseAddress(row){return String(row&&(isDetailedCase(row)?row.address:(row[4]||row.address))||"");}
  function caseRegion(row){return String(row&&(isDetailedCase(row)?row.region:(row[8]||row.region||row.region_name))||"");}
  function caseLabel(row){return [isDetailedCase(row)?"بحث تفصيلي":"",caseName(row)||"بدون اسم",isDetailedCase(row)?row.researchCode:caseKey(row),caseNational(row),casePhone(row),caseRegion(row)].filter(Boolean).join(" - ");}
  function findCase(key){
    key=String(key||"");if(!key)return null;
    if(caseSearchRows.has(key))return caseSearchRows.get(key)||null;
    var api=window.SONA3_DETAILED_RESEARCH;
    if(api&&typeof api.isDetailedKey==="function"&&api.isDetailedKey(key)&&typeof api.getByMedicalKey==="function")return api.getByMedicalKey(key)||null;
    return caseRows().find(function(row){return caseKey(row)===key;})||null;
  }
  function knownRegions(selected){
    var set=new Set();caseRows().forEach(function(row){var v=caseRegion(row).trim();if(v)set.add(v);});currentRows().forEach(function(row){var v=String(row.region||"").trim();if(v)set.add(v);});
    safe(function(){(window.regions||[]).forEach(function(v){v=String(v||"").trim();if(v)set.add(v);});});
    return '<option value="">اختر المنطقة</option>'+Array.from(set).sort(function(a,b){return a.localeCompare(b,"ar");}).map(function(v){return '<option value="'+esc(v)+'" '+(v===selected?"selected":"")+'>'+esc(v)+'</option>';}).join("");
  }
  function options(values,selected,empty){return (empty?['<option value="">'+esc(empty)+'</option>']:[]).concat(values.map(function(v){return '<option value="'+esc(v)+'" '+(String(v)===String(selected||"")?"selected":"")+'>'+esc(v)+'</option>';})).join("");}
  function checks(values,selected){selected=Array.isArray(selected)?selected:[];return values.map(function(v){return '<label class="v613-checkbox"><input type="checkbox" name="serviceTypes" value="'+esc(v)+'" '+(selected.indexOf(v)!==-1?"checked":"")+'><span>'+esc(v)+'</span></label>';}).join("");}
  function draftKey(mode,id){return "sona3.medicalDraft.v615."+(mode==="edit"?String(id||""):"new");}
  function routeKey(mode,id){return (mode==="edit"?"edit:":"add:")+String(id||"new");}
  function currentRouteKey(){return currentFormRoute?routeKey(currentFormRoute.mode,currentFormRoute.id):"";}
  function readDraft(mode,id){return safe(function(){return JSON.parse(sessionStorage.getItem(draftKey(mode,id))||"null");},null);}
  function clearDraft(mode,id){safe(function(){sessionStorage.removeItem(draftKey(mode,id));});}
  function serializeForm(){
    var form=$("medForm");if(!form)return null;var data={__savedAt:Date.now()};form.querySelectorAll("input,select,textarea").forEach(function(el){if(!el.id||el.type==="file")return;if(el.type==="checkbox")data[el.id||el.name+":"+el.value]=el.checked;else data[el.id]=el.value;});
    data.serviceTypes=Array.from(form.querySelectorAll('input[name="serviceTypes"]:checked')).map(function(x){return x.value;});return data;
  }
  function saveDraftNow(){if(!currentFormRoute)return;var data=serializeForm();if(data)safe(function(){sessionStorage.setItem(draftKey(currentFormRoute.mode,currentFormRoute.id),JSON.stringify(data));});}
  function saveDraftSoon(){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraftNow,180);}
  function restoreDraft(data,row,mode){
    if(!data)return;row=row||{};var protectedValues={medRequestMode:row.linkedCaseKey?"linked":"independent",medLinkedCase:row.linkedCaseKey,medCaseName:row.caseName,medBeneficiaryName:row.beneficiaryName,medRelation:row.relation,medNationalId:row.nationalId,medAge:row.age,medPhone:row.phone,medRegion:row.region,medAddress:row.address,medSource:row.source};
    Object.keys(data).forEach(function(id){if(id==="serviceTypes"||id==="__savedAt")return;var el=$(id);if(!el)return;var value=data[id];if(mode==="edit"&&(value===""||value==null)&&String(protectedValues[id]||"")!=="")value=protectedValues[id];if(el.type==="checkbox")el.checked=!!value;else el.value=value==null?"":value;});
    if(Array.isArray(data.serviceTypes)&&data.serviceTypes.length)document.querySelectorAll('input[name="serviceTypes"]').forEach(function(el){el.checked=data.serviceTypes.indexOf(el.value)!==-1;});
  }
  function normalizePendingAttachment(item){
    if(item&&item.file)return {id:item.id||("med-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)),file:item.file,type:String(item.type||"مرفق طبي")||"مرفق طبي"};
    return item?{id:"med-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),file:item,type:"مرفق طبي"}:null;
  }
  function getPendingAttachments(){var key=currentRouteKey(),items=key&&pendingFilesByRoute.has(key)?pendingFilesByRoute.get(key):[];return (items||[]).map(normalizePendingAttachment).filter(function(item){return item&&item.file;});}
  function getPendingFiles(){return getPendingAttachments().map(function(item){return item.file;});}
  function setPendingAttachments(items){var key=currentRouteKey();if(key)pendingFilesByRoute.set(key,(items||[]).map(normalizePendingAttachment).filter(Boolean));}
  function clearPendingFiles(mode,id){pendingFilesByRoute.delete(routeKey(mode,id));}
  function markPendingFileUploaded(file){var items=getPendingAttachments().filter(function(item){return item.file!==file;});setPendingAttachments(items);previewFileList(items);}
  function addPendingAttachment(file,type){var items=getPendingAttachments();items.push(normalizePendingAttachment({file:file,type:type||"مرفق طبي"}));setPendingAttachments(items);formDirty=true;saveDraftNow();previewFileList(items);}
  function replacePendingAttachment(index,file){var items=getPendingAttachments(),item=items[Number(index)];if(!item)return;item.file=file;setPendingAttachments(items);formDirty=true;previewFileList(items);}
  function updatePendingAttachmentType(index,type){var items=getPendingAttachments(),item=items[Number(index)];if(!item)return;item.type=String(type||"مرفق طبي")||"مرفق طبي";setPendingAttachments(items);formDirty=true;saveDraftSoon();}
  function getRemovedAttachmentIds(){var key=currentRouteKey();return key&&removedAttachmentsByRoute.has(key)?Array.from(removedAttachmentsByRoute.get(key)):[];}
  function getRemovedAttachments(){var key=currentRouteKey(),ids=getRemovedAttachmentIds(),reasons=key&&removedAttachmentReasonsByRoute.get(key);return ids.map(function(id){return {id:id,reason:(reasons&&reasons.get(id))||""};});}
  function clearRemovedAttachments(mode,id){var key=routeKey(mode,id);removedAttachmentsByRoute.delete(key);removedAttachmentReasonsByRoute.delete(key);}
  function markAttachmentForRemoval(id,reason){var key=currentRouteKey(),cleanReason=String(reason||"").trim();if(!key||!id||!cleanReason||cleanReason.length>500)return false;var set=removedAttachmentsByRoute.get(key)||new Set(),reasons=removedAttachmentReasonsByRoute.get(key)||new Map();set.add(String(id));reasons.set(String(id),cleanReason);removedAttachmentsByRoute.set(key,set);removedAttachmentReasonsByRoute.set(key,reasons);formDirty=true;saveDraftSoon();return true;}
  function calculateAge(nationalId){
    var id=String(nationalId||"").replace(/\D/g,"");if(id.length!==14||!["2","3"].includes(id[0]))return "";
    var year=(id[0]==="2"?1900:2000)+Number(id.slice(1,3)),month=Number(id.slice(3,5)),day=Number(id.slice(5,7));var born=new Date(year,month-1,day);if(born.getFullYear()!==year||born.getMonth()!==month-1||born.getDate()!==day)return "";
    var today=new Date(),age=today.getFullYear()-year;if(today.getMonth()<month-1||(today.getMonth()===month-1&&today.getDate()<day))age--;return age>=0&&age<130?String(age):"";
  }
  function modeSection(linked){return '<section class="v613-form-section"><h3>نوع الطلب</h3><div class="v613-mode-toggle"><button type="button" class="v613-mode-btn '+(linked?"active":"")+'" data-med-mode="linked">مرتبط بحالة من السيستم</button><button type="button" class="v613-mode-btn '+(!linked?"active":"")+'" data-med-mode="independent">غير مرتبط بحالة</button></div><select id="medRequestMode"><option value="linked" '+(linked?"selected":"")+'>linked</option><option value="independent" '+(!linked?"selected":"")+'>independent</option></select><div class="v613-form-grid" id="medLinkedFields" style="margin-top:9px;'+(linked?"":"display:none")+'"><label class="full">بحث في حالات السيستم<input id="medCaseSearch" placeholder="اكتب اسم الحالة أو CaseID أو رقم قومي أو رقم هاتف"></label><label class="full">اختر الحالة<select id="medLinkedCase"></select><span class="v613-help">تظهر النتائج المطابقة لبيانات الحالات المتاحة للحساب.</span></label><label class="full">اسم الحالة المرتبطة<input id="medCaseName" readonly></label></div></section>';}
  function formHtml(mode,row){
    row=row||{};var linked=!!row.linkedCaseKey,editing=mode==="edit",canRemoveAttachment=editing&&permission("canDeleteMedical"),canEditExistingAttachment=editing&&permission("canEditMedical")&&canRemoveAttachment;
    var existing=(row.attachmentRecords||[]).map(function(a,index){var type=attachmentTypeText(a),name=a.name||("مرفق "+(index+1).toLocaleString("ar-EG"));var media=a.url?'<button type="button" class="v619-med-attachment-image" data-med-image="'+esc(a.url)+'" data-sona3-r2-key="'+esc(a.r2Key||"")+'"><img src="'+esc(a.url)+'" alt="'+esc(type)+'" loading="lazy"></button>':'<div class="v619-med-attachment-unavailable">'+(a.signedUnavailable?'الصورة غير متاحة مؤقتًا':'محفوظ بدون معاينة')+'</div>';var actions=(a.id&&(canEditExistingAttachment||canRemoveAttachment))?'<div class="v619-med-attachment-actions">'+(canEditExistingAttachment&&a.url?'<button type="button" class="v619-med-edit-existing" data-edit-existing="'+esc(a.id)+'" aria-label="تعديل الصورة ونوع المرفق" title="تعديل الصورة ونوع المرفق">✎</button>':'')+(canRemoveAttachment?'<button type="button" class="v615-remove-attachment" data-remove-attachment="'+esc(a.id)+'" aria-label="حذف المرفق" title="حذف المرفق">×</button>':'')+'</div>':'';return '<figure class="v619-med-attachment-card existing" data-existing-attachment="'+esc(a.id||"")+'">'+media+actions+'<figcaption><span>'+esc(type)+'</span><small>'+esc(name)+'</small></figcaption></figure>';}).join("");
    return '<div class="v613-form-page"><header class="v613-form-hero"><div><h2>'+(editing?'تعديل طلب خدمة طبية':'إضافة طلب خدمة طبية')+'</h2><p>'+(editing?esc(row.medicalId||row.id||""):"تُحفظ البيانات داخل نفس الصفحة حتى إتمام العملية")+'</p></div><button type="button" class="v613-back-btn" id="medFormBackBtn">رجوع</button></header>'+
      '<form id="medForm" data-id="'+esc(editing?row.id||"":"")+'" novalidate>'+
      (editing?'<section class="v613-form-status-first"><div class="v613-form-grid"><label class="full">حالة الطلب<select id="medStatus">'+options(STATUSES,row.status||"جديد")+'</select><span class="v613-help">تم وضع حالة الطلب أولًا لتسهيل تحديثها.</span></label></div></section>':"")+
      modeSection(linked)+
      '<section class="v613-form-section"><h3>بيانات الطلب الأساسية</h3><div class="v613-form-grid"><label>رقم الطلب الطبي<input id="medMedicalIdView" value="'+esc(row.medicalId||row.id||"يتولد تلقائيًا عند الحفظ")+'" readonly></label><label>المنطقة<select id="medRegion">'+knownRegions(row.region||"")+'</select></label><label class="full">العنوان التفصيلي<textarea id="medAddress">'+esc(row.address||"")+'</textarea></label><label class="full">مصدر الطلب<input id="medSource" value="'+esc(row.source||"")+'" placeholder="لجنة / متطوع / اتصال / أخرى"></label></div></section>'+
      '<section class="v613-form-section"><h3>بيانات متلقي الخدمة</h3><div class="v613-form-grid"><label>اسم متلقي الخدمة<input id="medBeneficiaryName" value="'+esc(row.beneficiaryName||"")+'" required></label><label>صلته بالحالة<select id="medRelation">'+options(["نفس الشخص","زوجة","زوج","ابن","ابنة","أب","أم","أخ","أخت","أخرى"],row.relation||"","اختر")+'</select></label><label>الرقم القومي للمريض<input id="medNationalId" inputmode="numeric" maxlength="14" value="'+esc(row.nationalId||"")+'"></label><label>السن (محسوب تلقائيًا)<input id="medAge" type="number" value="'+esc(row.age||"")+'" readonly></label><label>هاتف للتواصل<input id="medPhone" inputmode="tel" value="'+esc(row.phone||"")+'"></label><label>النوع<select id="medGender">'+options(["ذكر","أنثى"],row.gender||"","اختر")+'</select></label></div></section>'+
      '<section class="v613-form-section"><h3>بيانات الخدمة الطبية</h3><div class="v613-form-grid"><label class="full">نوع الخدمة<div class="v613-checkboxes">'+checks(SERVICE_TYPES,row.serviceTypes||[])+'</div></label><label class="full" id="medOtherWrap" style="display:none">نوع خدمة أخرى<input id="medOtherService" value="'+esc(row.otherService||"")+'"></label><label>طبيعة الطلب<select id="medRequestNature">'+options(REQUEST_NATURE,row.requestNature||"تنفيذ مرة واحدة")+'</select></label>'+(!editing?'<label>حالة الطلب<select id="medStatus">'+options(STATUSES,row.status||"جديد")+'</select></label>':'')+'<label class="full">التشخيص / وصف الحالة<textarea id="medDiagnosis">'+esc(row.diagnosis||"")+'</textarea></label><label>التخصص الطبي<input id="medSpecialty" value="'+esc(row.specialty||"")+'"></label><label>الأولوية<select id="medPriority">'+options(PRIORITIES,row.priority||"عادي")+'</select></label><label>الجهة الطبية<input id="medProviderName" value="'+esc(row.providerName||"")+'"></label></div></section>'+
      '<section class="v613-form-section"><h3>الاعتماد المالي</h3><div class="v613-form-grid"><label>التكلفة المتوقعة<input id="medExpectedCost" inputmode="decimal" value="'+esc(row.expectedCost==null?"":row.expectedCost)+'"></label><label>المبلغ المطلوب<input id="medRequestedAmount" inputmode="decimal" value="'+esc(row.requestedAmount==null?"":row.requestedAmount)+'"></label><label>المبلغ المعتمد<input id="medApprovedAmount" inputmode="decimal" value="'+esc(row.approvedAmount==null?"":row.approvedAmount)+'"></label><label>المبلغ المدفوع<input id="medPaidAmount" inputmode="decimal" value="'+esc(row.paidAmount==null?"":row.paidAmount)+'"></label></div></section>'+
      '<section class="v613-form-section v619-med-attachments-form"><h3>المرفقات الطبية</h3><p class="v619-med-attachments-help">يمكن إضافة أي عدد من الصور. نوع المرفق اختياري ويبدأ افتراضيًا باسم «مرفق طبي».</p><div class="v619-med-upload-actions"><button type="button" id="medChooseGallery">اختيار من المعرض</button><button type="button" id="medOpenCamera">تصوير بالكاميرا</button><input id="medAttachmentFile" type="file" accept="image/*" multiple hidden><input id="medAttachmentCamera" type="file" accept="image/*" capture="environment" hidden></div><div class="v615-upload-progress" id="medUploadProgress" hidden><div><span id="medUploadProgressText">جاري رفع الصور...</span><b id="medUploadProgressValue">0%</b></div><progress id="medUploadProgressBar" max="100" value="0"></progress></div><div class="v613-file-preview v619-med-pending-gallery" id="medFilePreview"></div>'+(existing?'<div class="v619-med-existing-block"><strong>المرفقات المحفوظة</strong><div class="v619-med-attachment-gallery form-gallery">'+existing+'</div></div>':'')+'<div class="v613-form-grid"><label class="full">ملاحظات<textarea id="medNotes">'+esc(row.notes||"")+'</textarea></label></div></section>'+
      '<div class="v613-form-actions"><button type="button" class="v613-save-btn" id="medSaveBtn">حفظ</button><button type="button" class="v613-cancel-btn" id="medCancelStandalone">إلغاء</button></div></form></div>';
  }
  function ensureSelectedCaseOption(select,selected,fallbackRow){
    if(!select||!selected)return;var exists=Array.from(select.options).some(function(option){return String(option.value)===String(selected);});
    if(!exists){var label=fallbackRow&&fallbackRow.caseName?[fallbackRow.caseName,fallbackRow.nationalId,fallbackRow.phone,fallbackRow.region].filter(Boolean).join(" - "):"الحالة المرتبطة المحفوظة";select.insertAdjacentHTML("beforeend",'<option value="'+esc(selected)+'">'+esc(label)+'</option>');}
    select.value=String(selected);
  }
  function detailedMedicalRow(raw){
    if(!raw)return null;if(isDetailedCase(raw))return raw;
    var id=raw.id||raw.research_id;if(!id)return null;
    return {__detailedResearch:true,__medicalKey:"DRSEARCH:"+id,id:id,researchCode:raw.research_code||raw.researchCode||"",name:raw.beneficiary_name||raw.name||"",nationalId:raw.national_id||raw.nationalId||"",phone:raw.phone||"",region:raw.region_name||raw.region||raw.village_address||"",address:raw.village_address||raw.address||"",age:raw.calculated_age==null?(raw.age==null?"":raw.age):raw.calculated_age};
  }
  function renderCaseOptions(rows,detailedRows,selected,fallbackRow,loading){
    var select=$("medLinkedCase");if(!select)return;var seen=new Set(),combined=[];
    (rows||[]).concat(detailedRows||[]).forEach(function(row){var key=caseKey(row);if(!key||seen.has(key))return;seen.add(key);caseSearchRows.set(key,row);combined.push(row);});
    var optionsHtml=combined.slice(0,150).map(function(row){var key=caseKey(row);return '<option value="'+esc(key)+'" '+(String(key)===String(selected||"")?"selected":"")+'>'+esc(caseLabel(row))+'</option>';}).join("");
    select.innerHTML='<option value="">'+(loading?"جاري استكمال البحث...":"اختر الحالة")+'</option>'+optionsHtml;
    ensureSelectedCaseOption(select,selected,fallbackRow);
  }
  function cachedDetailedRows(query){
    var api=window.SONA3_DETAILED_RESEARCH;if(!api||typeof api.medicalOptions!=="function")return [];
    var host=document.createElement("select");host.innerHTML=safe(function(){return api.medicalOptions(query,"");},"");
    return Array.from(host.options).map(function(option){var key=String(option.value||"");if(!key)return null;var row=api.getByMedicalKey&&api.getByMedicalKey(key);return row||caseSearchRows.get(key)||null;}).filter(Boolean);
  }
  function matchesCaseQuery(row,lower){return !lower||[caseName(row),caseKey(row),caseNational(row),casePhone(row),caseRegion(row),isDetailedCase(row)&&row.researchCode].join(" ").toLowerCase().indexOf(lower)!==-1;}
  function updateCaseOptions(query,selected,fallbackRow){
    var q=String(query||"").trim(),lower=q.toLowerCase();
    var local=caseRows().filter(function(row){return matchesCaseQuery(row,lower);});
    var detailedCached=cachedDetailedRows(q).filter(function(row){return matchesCaseQuery(row,lower);});
    renderCaseOptions(local,detailedCached,selected,fallbackRow,!!q);
    clearTimeout(caseSearchTimer);var seq=++caseSearchSequence;if(q.length<2)return;
    caseSearchTimer=setTimeout(async function(){
      try{
        var rb=window.SONA3_V067_SUPABASE_READ_BRIDGE,api=window.SONA3_DETAILED_RESEARCH;
        var jobs=[rb&&typeof rb.searchCasesFromSupabase==="function"?rb.searchCasesFromSupabase(q,{limit:100,pageSize:100}):Promise.resolve([]),api&&typeof api.listRows==="function"?api.listRows(q):Promise.resolve([])];
        var results=await Promise.allSettled(jobs);if(seq!==caseSearchSequence||!$("medLinkedCase"))return;
        var systemRows=results[0].status==="fulfilled"&&Array.isArray(results[0].value)?results[0].value.filter(function(row){return matchesCaseQuery(row,lower);}):[];
        var detailedRows=results[1].status==="fulfilled"&&Array.isArray(results[1].value)?results[1].value.map(detailedMedicalRow).filter(function(row){return row&&matchesCaseQuery(row,lower);}):[];
        renderCaseOptions(systemRows,detailedRows,selected,fallbackRow,false);
        var count=systemRows.length+detailedRows.length,help=document.querySelector("#medLinkedCase + .v613-help");if(help)help.textContent=count?"تم العثور على "+count.toLocaleString("ar-EG")+" نتيجة مطابقة من حالات النظام والبحث التفصيلي.":"لا توجد حالات مطابقة لعبارة البحث.";
      }catch(error){if(seq!==caseSearchSequence)return;toast(error.message||"تعذر البحث في الحالات","error",3500);renderCaseOptions(local,detailedCached,selected,fallbackRow,false);}
    },280);
  }
  function applyLinkedCase(){
    var row=findCase($("medLinkedCase").value);if(!row)return;$("medCaseName").value=caseName(row);var region=caseRegion(row),regionSelect=$("medRegion");if(region&&regionSelect&&!Array.from(regionSelect.options).some(function(option){return option.value===region;}))regionSelect.insertAdjacentHTML("beforeend",'<option value="'+esc(region)+'">'+esc(region)+'</option>');if(regionSelect)regionSelect.value=region;$("medAddress").value=caseAddress(row);if(!$("medBeneficiaryName").value)$("medBeneficiaryName").value=caseName(row);if(!$("medPhone").value)$("medPhone").value=casePhone(row);if(!$("medNationalId").value)$("medNationalId").value=caseNational(row);if(!$("medRelation").value)$("medRelation").value="نفس الشخص";if(isDetailedCase(row)&&!$("medSource").value)$("medSource").value=row.researchCode||"بحث حالة تفصيلي";$("medAge").value=isDetailedCase(row)&&row.age!==""?String(row.age):calculateAge($("medNationalId").value);saveDraftSoon();
  }
  function syncMode(mode){
    $("medRequestMode").value=mode;document.querySelectorAll("[data-med-mode]").forEach(function(btn){btn.classList.toggle("active",btn.getAttribute("data-med-mode")===mode);});$("medLinkedFields").style.display=mode==="linked"?"grid":"none";if(mode!=="linked"){$("medLinkedCase").value="";$("medCaseName").value="";}saveDraftSoon();
  }
  function updateOtherService(){var selected=Array.from(document.querySelectorAll('input[name="serviceTypes"]:checked')).map(function(x){return x.value;});$("medOtherWrap").style.display=selected.indexOf("أخرى")!==-1?"grid":"none";}
  function medicalAttachmentTypeOptions(selected){return ATTACHMENT_TYPES.map(function(type){return '<option value="'+esc(type)+'" '+(String(type)===String(selected||"مرفق طبي")?'selected':'')+'>'+esc(type)+'</option>';}).join("");}
  function previewFileList(items){
    var host=$("medFilePreview");if(!host)return;host.innerHTML="";(items||getPendingAttachments()).forEach(function(raw,index){var item=normalizePendingAttachment(raw);if(!item||!item.file||!String(item.file.type||"").startsWith("image/"))return;var url=URL.createObjectURL(item.file),card=document.createElement("figure");card.className="v619-med-pending-card";card.innerHTML='<div class="v619-med-attachment-actions"><button type="button" class="v619-med-edit-pending" data-edit-pending="'+index+'" aria-label="تعديل الصورة" title="تعديل الصورة">✎</button><button type="button" class="v615-remove-pending" data-remove-pending="'+index+'" aria-label="إزالة الصورة" title="إزالة الصورة">×</button></div><img alt="معاينة المرفق"><figcaption><select data-pending-type="'+index+'" aria-label="نوع المرفق">'+medicalAttachmentTypeOptions(item.type)+'</select><small>'+esc(item.file.name||"مرفق طبي")+'</small></figcaption>';var img=card.querySelector("img");img.src=url;img.addEventListener("load",function(){URL.revokeObjectURL(url);},{once:true});img.addEventListener("error",function(){URL.revokeObjectURL(url);},{once:true});host.appendChild(card);});
  }
  function openMedicalEditor(file,title){
    return new Promise(function(resolve){var api=window.SONA3_IMAGE_EDITOR;if(!api||typeof api.openFile!=="function"){resolve(file);return;}var done=false,finish=function(value){if(done)return;done=true;resolve(value||null);};var opened=api.openFile(file,{baseId:"medicalAttachmentEditor"+Date.now()+Math.random().toString(36).slice(2,6),editorTitle:title||"تعديل مرفق طبي",editorAriaLabel:"محرر المرفق الطبي",toolbarAriaLabel:"أدوات تعديل المرفق الطبي",snapshotRootId:"medicalFormPage",successMessage:"تم اعتماد المرفق الطبي",onComplete:function(edited){finish(edited);},onCancel:function(){finish(null);}});if(!opened)finish(file);});
  }
  async function queueMedicalFiles(files){
    files=(files||[]).filter(function(file){return file&&String(file.type||"").startsWith("image/");});
    for(var i=0;i<files.length;i++){var edited=await openMedicalEditor(files[i],"تعديل المرفق "+(i+1).toLocaleString("ar-EG")+" من "+files.length.toLocaleString("ar-EG"));if(edited)addPendingAttachment(edited,"مرفق طبي");}
  }
  function previewFiles(input){var files=Array.from(input&&input.files||[]);if(input)input.value="";if(!files.length)return;formDirty=true;saveDraftNow();queueMedicalFiles(files).catch(function(error){toast(error.message||"تعذر تجهيز المرفقات","error",4500);});}
  function removePendingFile(index){var items=getPendingAttachments();items.splice(Number(index),1);setPendingAttachments(items);formDirty=true;previewFileList(items);}
  async function editPendingFile(index){var items=getPendingAttachments(),item=items[Number(index)];if(!item)return;var edited=await openMedicalEditor(item.file,"تعديل المرفق الطبي");if(!edited)return;var type=await chooseMedicalAttachmentType(item.type);if(!type)return;item.file=edited;item.type=type;setPendingAttachments(items);formDirty=true;saveDraftSoon();previewFileList(items);}
  function chooseMedicalAttachmentType(selected){
    return new Promise(function(resolve){var overlay=document.createElement("div");overlay.className="v619-med-type-overlay";overlay.innerHTML='<div class="v619-med-type-dialog" role="dialog" aria-modal="true" aria-labelledby="v619MedTypeTitle"><h3 id="v619MedTypeTitle">نوع المرفق الطبي</h3><p>اختر النوع الذي سيظهر مع الصورة بعد الحفظ.</p><select aria-label="نوع المرفق">'+medicalAttachmentTypeOptions(selected||"مرفق طبي")+'</select><div><button type="button" data-med-type-cancel>إلغاء</button><button type="button" class="confirm" data-med-type-confirm>اعتماد</button></div></div>';document.body.appendChild(overlay);var select=overlay.querySelector("select"),done=false,onKey=function(event){if(event.key==="Escape")finish(null);};function finish(value){if(done)return;done=true;document.removeEventListener("keydown",onKey);overlay.remove();resolve(value);}overlay.addEventListener("click",function(event){if(event.target===overlay||event.target.closest("[data-med-type-cancel]")){finish(null);return;}if(event.target.closest("[data-med-type-confirm]"))finish(select.value||"مرفق طبي");});document.addEventListener("keydown",onKey);requestAnimationFrame(function(){select.focus();});});
  }
  async function existingAttachmentFile(item){
    if(!item||!item.url)throw new Error("الصورة غير متاحة للتعديل حاليًا");var response=await fetch(item.url,{cache:"no-store"});if(!response.ok)throw new Error("تعذر تحميل الصورة الأصلية للتعديل");var blob=await response.blob();if(!String(blob.type||"").startsWith("image/"))throw new Error("المرفق المحفوظ ليس صورة قابلة للتعديل");var name=String(item.name||"medical-attachment").trim()||"medical-attachment";if(!/\.[a-z0-9]{2,5}$/i.test(name)){var ext=(blob.type.split("/")[1]||"jpg").replace("jpeg","jpg");name+="."+ext;}return new File([blob],name,{type:blob.type||"image/jpeg",lastModified:Date.now()});
  }
  async function editExistingAttachment(row,id,card){
    var item=(row&&row.attachmentRecords||[]).find(function(entry){return String(entry&&entry.id||"")===String(id||"");});if(!item)return;try{toast("جاري تجهيز المرفق للتعديل...","info",1800);var file=await existingAttachmentFile(item),edited=await openMedicalEditor(file,"تعديل المرفق الطبي");if(!edited)return;var type=await chooseMedicalAttachmentType(attachmentTypeText(item));if(!type)return;addPendingAttachment(edited,type);if(!markAttachmentForRemoval(item.id,"استبدال المرفق بعد تعديل الصورة أو نوع المرفق")){throw new Error("تعذر تجهيز استبدال المرفق");}if(card)card.remove();toast("تم تجهيز المرفق المعدل. اضغط حفظ لاعتماد التغيير.","success",4200);}catch(error){toast(error.message||"تعذر تعديل المرفق","error",5000);}
  }
  function bindForm(mode,row){
    var form=$("medForm"),draft=readDraft(mode,row&&row.id);restoreDraft(draft,row,mode);var linkedValue=(draft&&draft.medLinkedCase)||row&&row.linkedCaseKey||"";updateCaseOptions("",linkedValue,row);ensureSelectedCaseOption($("medLinkedCase"),linkedValue,row);if(linkedValue)$("medLinkedCase").value=linkedValue;if(row&&row.caseName&&!$("medCaseName").value)$("medCaseName").value=row.caseName;
    syncMode($("medRequestMode").value||((row&&row.linkedCaseKey)?"linked":"independent"));updateOtherService();previewFileList(getPendingAttachments());
    document.querySelectorAll("[data-med-mode]").forEach(function(btn){btn.addEventListener("click",function(){syncMode(btn.getAttribute("data-med-mode"));});});
    $("medCaseSearch").addEventListener("input",function(){updateCaseOptions(this.value,$("medLinkedCase").value,row);});$("medLinkedCase").addEventListener("change",applyLinkedCase);
    $("medNationalId").addEventListener("input",function(){this.value=this.value.replace(/\D/g,"").slice(0,14);$("medAge").value=calculateAge(this.value);saveDraftSoon();});
    $("medChooseGallery").addEventListener("click",function(){saveDraftNow();$("medAttachmentFile").click();});$("medOpenCamera").addEventListener("click",function(){saveDraftNow();$("medAttachmentCamera").click();});
    $("medAttachmentFile").addEventListener("change",function(event){event.preventDefault();event.stopPropagation();previewFiles(this);});$("medAttachmentCamera").addEventListener("change",function(event){event.preventDefault();event.stopPropagation();previewFiles(this);});
    document.querySelectorAll('input[name="serviceTypes"]').forEach(function(el){el.addEventListener("change",function(){updateOtherService();saveDraftSoon();});});
    $("medExpectedCost").addEventListener("input",function(){if(!$("medRequestedAmount").value.trim())$("medRequestedAmount").value=this.value;});
    form.addEventListener("submit",function(event){event.preventDefault();event.stopPropagation();});
    form.addEventListener("input",function(){formDirty=true;saveDraftSoon();});form.addEventListener("change",function(){formDirty=true;saveDraftSoon();});
    form.addEventListener("change",function(event){var type=event.target.closest("[data-pending-type]");if(type){updatePendingAttachmentType(type.getAttribute("data-pending-type"),type.value);return;}formDirty=true;saveDraftSoon();});
    form.addEventListener("click",function(event){var editExisting=event.target.closest("[data-edit-existing]");if(editExisting){event.preventDefault();editExistingAttachment(row,editExisting.getAttribute("data-edit-existing"),editExisting.closest("[data-existing-attachment]"));return;}var image=event.target.closest("[data-med-image]");if(image){event.preventDefault();var src=image.getAttribute("data-med-image");if(src&&window.SONA3_IMAGE_VIEWER)window.SONA3_IMAGE_VIEWER.open(image);return;}var editPending=event.target.closest("[data-edit-pending]");if(editPending){editPendingFile(editPending.getAttribute("data-edit-pending"));return;}var pending=event.target.closest("[data-remove-pending]");if(pending){removePendingFile(pending.getAttribute("data-remove-pending"));return;}var remove=event.target.closest("[data-remove-attachment]");if(remove){var reason=window.prompt("سبب حذف أو أرشفة المرفق (إلزامي، حتى 500 حرف):","");if(reason===null)return;reason=String(reason).trim();if(!reason){toast("سبب الحذف أو الأرشفة مطلوب","warning",4200);return;}if(reason.length>500){toast("سبب الحذف أو الأرشفة يجب ألا يتجاوز 500 حرف","warning",4200);return;}if(!window.confirm("سيُرسل طلب الأرشفة مع سبب موثق. هل تريد المتابعة؟"))return;if(!markAttachmentForRemoval(remove.getAttribute("data-remove-attachment"),reason)){toast("تعذر تجهيز طلب أرشفة المرفق","error",4200);return;}var item=remove.closest("[data-existing-attachment]");if(item)item.remove();}});
    if(!formVisibilityHandlerBound){document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")saveDraftNow();});formVisibilityHandlerBound=true;}
    function cancel(){if(!confirmDiscardChanges())return;navigationBypass=true;clearDraft(mode,row&&row.id);clearPendingFiles(mode,row&&row.id);clearRemovedAttachments(mode,row&&row.id);formDirty=false;currentFormRoute=null;window.__SONA3_MEDICAL_FORM_ACTIVE__=null;navigate("medical",{});navigationBypass=false;}
    $("medCancelStandalone").addEventListener("click",cancel);$("medFormBackBtn").addEventListener("click",cancel);
    var canFullEdit=permission("canEditMedical"),canApprove=permission("canApproveMedical");if(mode==="edit"&&!canFullEdit&&canApprove){form.dataset.approvalOnly="1";var allowed=new Set(["medStatus","medApprovedAmount","medPaidAmount","medNotes"]);form.querySelectorAll("input,select,textarea").forEach(function(control){if(!allowed.has(control.id))control.disabled=true;});["medChooseGallery","medOpenCamera"].forEach(function(id){var button=$(id);if(button){button.disabled=true;button.setAttribute("aria-disabled","true");}});}
    formBaseline=JSON.stringify(serializeForm()||{});formDirty=false;
  }
  async function openMedicalFormRoute(mode,id){
    mode=mode==="edit"?"edit":"add";id=id||null;
    if(currentFormRoute&&currentFormRoute.mode===mode&&String(currentFormRoute.id||"")===String(id||"")&&$("medForm")&&$("medicalFormPage")&&$("medicalFormPage").classList.contains("active")){window.__SONA3_MEDICAL_FORM_ACTIVE__={mode:mode,id:id};activateOnly("medicalFormPage");return true;}
    if(mode==="add"&&!permission("canAddMedical")){if(typeof window.showPermissionDenied==="function")window.showPermissionDenied("ليس لديك صلاحية إضافة طلب طبي");return false;}if(mode==="edit"&&!(permission("canEditMedical")||permission("canApproveMedical"))){if(typeof window.showPermissionDenied==="function")window.showPermissionDenied("ليس لديك صلاحية تعديل الطلب الطبي");return false;}
    var b=bridge();try{if(b&&typeof b.ensureLoaded==="function"&&!b.isLoaded()){if(typeof window.showLoader==="function")window.showLoader("جاري تجهيز استمارة الخدمة الطبية...");await b.ensureLoaded(false);}}catch(error){toast(error.message||"تعذر تجهيز الاستمارة","error",5000);return false;}finally{if(typeof window.hideLoader==="function")window.hideLoader();}
    var row=mode==="edit"?currentRows().find(function(x){return String(x.id)===String(id);}):{};if(mode==="edit"&&!row){toast("لم يتم العثور على الطلب الطبي","error",4000);navigate("medical",{replace:true});return false;}
    if(mode==="add"&&window.SONA3_DETAILED_RESEARCH_MEDICAL_DRAFT){var d=window.SONA3_DETAILED_RESEARCH_MEDICAL_DRAFT;row={linkedCaseKey:d.__medicalKey||"",caseName:d.name||"",region:d.region||"",address:d.address||"",source:d.researchCode||"بحث حالة تفصيلي",beneficiaryName:d.name||"",relation:"نفس الشخص",nationalId:d.nationalId||"",age:d.age==null?"":d.age,phone:d.phone||""};window.SONA3_DETAILED_RESEARCH_MEDICAL_DRAFT=null;}
    currentFormRoute={mode:mode,id:row&&row.id||null};window.__SONA3_MEDICAL_FORM_ACTIVE__={mode:mode,id:row&&row.id||null};var page=ensureFormPage();page.innerHTML=formHtml(mode,row);activateOnly("medicalFormPage");bindForm(mode,row);if(row.linkedCaseKey){syncMode("linked");updateCaseOptions("",row.linkedCaseKey,row);ensureSelectedCaseOption($("medLinkedCase"),row.linkedCaseKey,row);$("medLinkedCase").value=row.linkedCaseKey;if(mode==="add")applyLinkedCase();}if(mode==="add"&&row.linkedCaseKey)toast("تم ملء بيانات البحث التفصيلي. راجع البيانات ثم اضغط حفظ.","success",4500);requestAnimationFrame(function(){window.scrollTo(0,0);});return true;
  }

  function updateUploadProgress(event){
    var detail=event&&event.detail||{},box=$("medUploadProgress"),bar=$("medUploadProgressBar"),text=$("medUploadProgressText"),value=$("medUploadProgressValue");if(!box)return;
    if(detail.done){box.hidden=true;return;}box.hidden=false;var total=Math.max(1,Number(detail.total)||1),loaded=Math.max(0,Number(detail.loaded)||0),percent=Math.min(100,Math.round(loaded/total*100));if(bar)bar.value=percent;if(value)value.textContent=percent+"%";if(text)text.textContent=detail.retry?"إعادة محاولة الصورة التي تعذر رفعها...":"جاري رفع الصور: "+loaded+" من "+total;
  }

  /* ---------------- CSV and print ---------------- */
  function exportMedicalCsv(){
    var rows=filteredMedicalRows(),heads=["رقم الطلب","متلقي الخدمة","الحالة المرتبطة","الرقم القومي","الهاتف","المنطقة","الخدمات","الحالة","التشخيص","التكلفة","المعتمد","المدفوع","المتبقي"];
    window.SONA3_EXPORT_MANAGER.exportCSV({
      headers:heads,
      rows:rows.map(function(x){return [x.medicalId||x.id,x.beneficiaryName,x.caseName,x.nationalId,x.phone,x.region,(x.serviceTypes||[]).join(" | "),x.status,x.diagnosis,x.expectedCost,x.approvedAmount,x.paidAmount,remaining(x)];}),
      fileName:generatedFileName(["الخدمات الطبية","كشف الخدمات الطبية"],"csv")
    });
  }
  function printField(label,value,wide){return '<div class="v613-print-field '+(wide?"wide":"")+'"><small>'+esc(label)+'</small><strong>'+esc(value==null||value===""?"غير محدد":value)+'</strong></div>';}
  function printSection(title,body){return '<section class="v613-print-section"><h2>'+esc(title)+'</h2><div class="v613-print-grid">'+body+'</div></section>';}
  function waitPrintImages(root){var images=Array.from(root.querySelectorAll("img"));return Promise.all(images.map(function(img){return new Promise(function(resolve){if(img.complete){resolve();return;}var done=function(){resolve();};img.addEventListener("load",done,{once:true});img.addEventListener("error",done,{once:true});setTimeout(done,8000);});}));}
  function fitMedicalSummaryPage(root){
    var page=root&&root.querySelector(".v616-print-summary-page"),content=page&&page.querySelector(".v616-print-summary-scale");if(!page||!content)return;
    root.classList.add("v616-print-measuring");page.classList.remove("v619-med-print-compact");content.style.transform="none";content.style.width="100%";void content.offsetHeight;
    var available=Math.max(1,page.clientHeight),needed=Math.max(1,content.scrollHeight);
    if(needed>available){page.classList.add("v619-med-print-compact");void content.offsetHeight;needed=Math.max(1,content.scrollHeight);}
    var scale=Math.min(1,available/needed);if(scale<.999){scale=Math.max(.84,scale*.992);content.style.transform="scale("+scale+")";content.style.width=(100/scale)+"%";content.style.transformOrigin="top right";}
    root.classList.remove("v616-print-measuring");
  }
  async function showPrint(title,caseNameText,body,options){
    options=options||{};var old=document.querySelector(".v613-print-root");if(old)old.remove();var root=document.createElement("div");root.className="v613-print-root v616-print-root med-print-root";
    var header='<header class="v613-print-header"><h1>'+esc(title)+'</h1>'+(caseNameText?'<div class="case-name">'+esc(caseNameText)+'</div>':"")+'<div class="v613-print-meta">تاريخ الطباعة: '+esc(new Date().toLocaleString("ar-EG"))+'</div></header>';
    root.innerHTML=options.fullMarkup?body:header+body;document.body.appendChild(root);
    if(document.fonts&&document.fonts.ready)await Promise.race([document.fonts.ready,new Promise(function(resolve){setTimeout(resolve,2500);})]);await waitPrintImages(root);await new Promise(function(resolve){requestAnimationFrame(function(){requestAnimationFrame(resolve);});});if(options.fitMedicalSummary)fitMedicalSummaryPage(root);
    var previousTitle=document.title,titleChanged=false;if(options.fileName){document.title=String(options.fileName).replace(/\.pdf$/i,"");titleChanged=true;}
    var removed=false;var cleanup=function(delay){if(removed)return;removed=true;if(titleChanged)document.title=previousTitle;setTimeout(function(){if(root.parentNode)root.remove();},delay||2500);window.removeEventListener("afterprint",afterPrint);};var afterPrint=function(){cleanup(15000);};window.addEventListener("afterprint",afterPrint,{once:true});setTimeout(function(){if(root.parentNode)window.print();},100);setTimeout(function(){cleanup(0);},120000);
  }
  function medicalPrintIcon(name){
    var paths={request:'<rect x="5" y="4" width="14" height="17" rx="2"></rect><path d="M9 4.5V3h6v1.5"></path><path d="M9 9h6M9 13h6M9 17h4"></path>',user:'<circle cx="12" cy="8" r="3.5"></circle><path d="M5 21c.7-4.2 3-6.3 7-6.3s6.3 2.1 7 6.3"></path>',medical:'<path d="M20.5 9.3c0 5.2-8.5 10.2-8.5 10.2S3.5 14.5 3.5 9.3A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 8.5 1.3Z"></path><path d="M8 11h2l1.2-2.5 1.6 5 1.2-2.5h2"></path>',finance:'<rect x="3" y="6" width="18" height="13" rx="2"></rect><path d="M3 10h18M16 14h2"></path>',note:'<path d="M6 3h9l3 3v15H6z"></path><path d="M14 3v4h4M9 11h6M9 15h6"></path>',attachment:'<path d="M8.5 12.5 14 7a3 3 0 1 1 4.2 4.2l-7 7a5 5 0 0 1-7.1-7.1l7.4-7.4"></path>',id:'<rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="8" cy="11" r="2"></circle><path d="M5.5 16c.5-1.8 1.3-2.7 2.5-2.7s2 .9 2.5 2.7M13 10h5M13 14h4"></path>',phone:'<path d="M7.2 3.8 10 7 8.3 9.2c1.3 2.7 3.1 4.5 5.8 5.8l2.2-1.7 3.2 2.8c.4.4.5 1 .2 1.5-.8 1.4-2.2 2.2-3.8 2.2C9.4 19.8 4.2 14.6 4.2 8.1c0-1.6.8-3 2.2-3.8.5-.3 1.1-.2 1.5.2Z"></path>',age:'<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M8 3v4M16 3v4M4 9h16M8 13h2M14 13h2M8 17h2"></path>',relation:'<circle cx="8" cy="8" r="3"></circle><circle cx="16" cy="9" r="2.5"></circle><path d="M3 20c.5-4 2.2-6 5-6s4.5 2 5 6M13 15c1-.8 2.1-1.2 3.3-1.2 2.5 0 4 1.7 4.5 5.2"></path>',location:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle>',service:'<path d="M9 3v4M15 3v4M7 5h10v5a5 5 0 0 1-10 0Z"></path><path d="M12 15v2a4 4 0 0 0 8 0v-2"></path><circle cx="20" cy="13" r="2"></circle>',specialty:'<circle cx="12" cy="7" r="3"></circle><path d="M5 20c.7-4.5 3-6.7 7-6.7s6.3 2.2 7 6.7"></path><path d="M12 13.5v6M9 16.5h6"></path>',hospital:'<path d="M5 21V5h14v16M9 21v-4h6v4M9 9h6M12 6v6M8 13h2M14 13h2"></path>',diagnosis:'<path d="M6 3h9l3 3v15H6z"></path><path d="M14 3v4h4M9 12h2l1-2 1.5 4 1-2H17"></path>',priority:'<path d="M5 21V4"></path><path d="M5 5h11l-2 4 2 4H5"></path>',followup:'<path d="M20 7v5h-5"></path><path d="M18.5 16a8 8 0 1 1 .8-8.8L20 12"></path>',name:'<circle cx="12" cy="8" r="3.5"></circle><path d="M5 21c.7-4.2 3-6.3 7-6.3s6.3 2.1 7 6.3"></path>'};var body=paths[name]||paths.request;return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+body+'</svg>';
  }
  function printMedicalCase(row){
    row=row||{};
    var records=(row.attachmentRecords||[]).filter(function(item){return item&&item.url;});
    var attachmentCount=medicalAttachmentCount(row);
    var totalPages=1+Math.ceil(records.length/4);
    var services=(row.serviceTypes||[]).concat(row.otherService?[row.otherService]:[]).filter(Boolean).join("، ")||"غير محدد";
    var requestCode=row.medicalId||row.id||"";
    var linked=row.requestMode==="linked"||row.linkedCaseId||row.linkedLegacyCaseId||row.linkedResearchId||row.linkedCaseKey;
    var linkedLookupKey=row.linkedCaseKey||(row.linkedResearchId?"DRSEARCH:"+row.linkedResearchId:"")||row.linkedLegacyCaseId||row.linkedCaseId||"";
    var linkedRecord=linked?findCase(linkedLookupKey):null;
    var linkedName=caseName(linkedRecord)||row.caseName||row.beneficiaryName||"";
    var linkedNational=caseNational(linkedRecord)||row.linkedNationalId||row.nationalId||"";
    var linkedCode=(linkedRecord&&(isDetailedCase(linkedRecord)?linkedRecord.researchCode:caseKey(linkedRecord)))||row.linkedResearchCode||row.linkedLegacyCaseId||row.caseId||row.linkedCaseKey||"";
    var sourceText=row.source||"";
    var printDate=new Date().toLocaleString("ar-EG");
    function clean(value){return value==null?"":String(value).trim();}
    function summaryCell(label,value,icon,primary){
      return '<div class="v620-med-summary-cell '+(primary?'primary':'')+'"><small>'+(icon?medicalPrintIcon(icon):'')+'<span>'+esc(label)+'</span></small><strong>'+esc(clean(value))+'</strong></div>';
    }
    function field(label,value,icon,classes,badge){
      var valueText=clean(value);
      return '<div class="v620-med-field '+(classes||'')+'"><small>'+(icon?medicalPrintIcon(icon):'')+'<span>'+esc(label)+'</span></small><strong class="'+(badge?'v620-med-value-badge':'')+'">'+esc(valueText)+'</strong></div>';
    }
    function financeField(label,value){
      return '<div class="v620-med-finance-field"><small>'+esc(label)+'</small><strong>'+esc(amountText(value))+'</strong></div>';
    }
    var header='<header class="v620-med-print-header">'+
      '<div class="v620-med-brand"><strong>صُنّاع الحياة</strong><small>إدارة الحالات والخدمات الطبية</small></div>'+
      '<div class="v620-med-title-block"><h1>استمارة خدمة طبية</h1><div class="v620-med-request-line"><span>رمز الطلب:</span><b>'+esc(requestCode)+'</b><span class="v620-med-status-icon">'+medicalPrintIcon("followup")+'</span><strong class="v620-med-status">'+esc(row.status||"جديد")+'</strong></div></div>'+
      '<div class="v620-med-print-date"><span>تاريخ الطباعة</span><b>'+esc(printDate)+'</b></div>'+
      '</header>';
    var summary='<section class="v620-med-summary-card"><div class="v620-med-summary-grid">'+
      summaryCell("اسم المستفيد",row.beneficiaryName||row.caseName,"name",true)+
      summaryCell("السن",row.age,"age")+
      summaryCell("الرقم القومي",row.nationalId,"id")+
      summaryCell("المنطقة",row.region,"location")+
      (linked?summaryCell("بحث الحالة باسم",linkedName,"user",true)+summaryCell("الرقم القومي",linkedNational,"id")+summaryCell("كود البحث",linkedCode,"request")+summaryCell("صلة المستفيد",row.relation,"relation"):"")+
      '</div></section>';
    var medical='<section class="v620-med-section"><h2>'+medicalPrintIcon("medical")+'<span>تفاصيل الخدمة الطبية</span></h2><div class="v620-med-grid">'+
      field("نوع الخدمة",services,"service","span-2")+
      field("التخصص",row.specialty,"specialty","span-2")+
      field("نوع المتابعة",row.requestNature,"followup","span-2")+
      field("درجة الأولوية",row.priority,"priority","span-1",true)+
      field("مصدر الطلب",sourceText,"request","span-1")+
      field("التشخيص",row.diagnosis,"diagnosis","wide diagnosis")+
      '</div></section>';
    var finance='<section class="v620-med-section v620-med-finance"><h2>'+medicalPrintIcon("finance")+'<span>التفاصيل المالية</span></h2><div class="v620-med-finance-grid">'+
      financeField("التكلفة المتوقعة",row.expectedCost)+
      financeField("المبلغ المطلوب",row.requestedAmount)+
      financeField("المبلغ المعتمد",row.approvedAmount)+
      financeField("المبلغ المدفوع",row.paidAmount)+
      financeField("المبلغ المتبقي",remainingNullable(row))+
      '</div></section>';
    var bottom='<section class="v620-med-bottom">'+
      '<div><h3>'+medicalPrintIcon("note")+'<span>الملاحظات</span></h3><p>'+esc(clean(row.notes)||"لا توجد ملاحظات.")+'</p></div>'+
      '<div><h3>'+medicalPrintIcon("attachment")+'<span>المرفقات</span></h3><p>'+esc(attachmentCount?attachmentCount.toLocaleString("ar-EG")+" مرفق طبي":"لا توجد مرفقات طبية.")+'</p></div>'+
      '</section>';
    var footer='<footer class="v620-med-footer"><span>تم إنشاء الاستمارة إلكترونيًا من منظومة صُنّاع الحياة</span><span>صفحة ١ من '+totalPages.toLocaleString("ar-EG")+'</span></footer>';
    var attachmentPages="";
    for(var pageIndex=0;pageIndex<Math.ceil(records.length/4);pageIndex++){
      var pageRecords=records.slice(pageIndex*4,pageIndex*4+4),pageNumber=pageIndex+2;
      var images=pageRecords.map(function(item,localIndex){
        var absoluteIndex=pageIndex*4+localIndex;
        return '<figure class="v619-med-print-attachment"><img src="'+esc(item.url)+'" alt="'+esc(attachmentTypeText(item))+'"><figcaption><strong>'+esc(attachmentTypeText(item))+'</strong><span>المرفق '+(absoluteIndex+1).toLocaleString("ar-EG")+(item.name?' — '+esc(item.name):'')+'</span></figcaption></figure>';
      }).join("");
      attachmentPages+='<section class="v619-med-print-attachments-root"><header><div><h2>'+medicalPrintIcon("attachment")+'<span>المرفقات الطبية</span></h2><p>'+esc(row.beneficiaryName||row.caseName||"")+' — '+esc(requestCode)+'</p></div><span>عدد المرفقات: '+records.length.toLocaleString("ar-EG")+'</span></header><div class="v619-med-print-attachments-grid">'+images+'</div><footer><span>صفحة '+pageNumber.toLocaleString("ar-EG")+' من '+totalPages.toLocaleString("ar-EG")+'</span><span>المرفقات '+(pageIndex*4+1).toLocaleString("ar-EG")+'–'+(pageIndex*4+pageRecords.length).toLocaleString("ar-EG")+'</span></footer></section>';
    }
    var body='<section class="v616-print-summary-page'+(records.length?' has-attachments':'')+'"><div class="v616-print-summary-scale">'+header+summary+medical+finance+bottom+footer+'</div></section>'+attachmentPages;
    var subject=row.beneficiaryName||row.caseName||requestCode||"بدون اسم";
    return showPrint("","",body,{fullMarkup:true,fitMedicalSummary:true,fileName:generatedFileName(["الخدمات الطبية","استمارة خدمة طبية",subject],"")});
  }
  function printMedicalList(rows){var body=rows.length?rows.map(function(x){return '<article class="v613-print-list-card"><h2>'+esc(x.beneficiaryName||x.caseName||"بدون اسم")+'</h2><p>'+esc([x.medicalId||x.id,x.region,x.status].filter(Boolean).join(" — "))+'</p><p>'+esc((x.serviceTypes||[]).join(" — ")+" | "+(x.diagnosis||""))+'</p><p>المتبقي: '+esc(money(remaining(x)))+' ج.م</p></article>';}).join(""):'<p>لا توجد طلبات.</p>';return showPrint("كشف الخدمات الطبية","",body,{fileName:generatedFileName(["الخدمات الطبية","كشف الخدمات الطبية"],"")});}


  /* ---------------- Settings landing ---------------- */
  function openSettingsHome(){if(typeof window.closeSidebar==="function")window.closeSidebar();return navigate("settings",{});}
  function applySettingsLanding(){var parsed=window.SONA3_NAVIGATION_MANAGER&&window.SONA3_NAVIGATION_MANAGER.parseLocation?window.SONA3_NAVIGATION_MANAGER.parseLocation():{};if(parsed.tab==="settings"&&!parsed.section)document.querySelectorAll(".settings-section,.settings-nav").forEach(function(el){el.classList.remove("active");});}

  /* ---------------- Operations section preloader ---------------- */
  var PRELOAD_SECTIONS=[
    {key:"cases",title:"الحالات وإدارة الحالات",description:"تحميل كل الحالات المتاحة للحساب للاستخدام دون إعادة التحميل بين صفحات الحالات."},
    {key:"distribution",title:"التوزيع والتسليم",description:"تحميل كل حالات التوزيع وتجهيز قوائم المناطق والتسليم مسبقًا."},
    {key:"medical",title:"الخدمات الطبية",description:"تحديث وتحميل كل طلبات الخدمات الطبية والتقارير المرتبطة."},
    {key:"research",title:"البحث التفصيلي",description:"تحميل بيانات البحث التفصيلي المتاحة وتجهيزها للاستخدام الطبي."}
  ];
  function preloadMeta(key){return safe(function(){return JSON.parse(localStorage.getItem(PRELOAD_PREFIX+key)||"null");},null);}
  function setPreloadMeta(key,data){localStorage.setItem(PRELOAD_PREFIX+key,JSON.stringify(data));}
  function ensureOperationsPreload(){
    var page=$("operationsCenterPage");if(!page||$("opsPreloadSection"))return;var section=document.createElement("section");section.className="ops-preload-section";section.id="opsPreloadSection";section.innerHTML='<h3>تحميل بيانات أقسام البرنامج</h3><div class="ops-preload-grid" id="opsPreloadGrid">'+PRELOAD_SECTIONS.map(function(item){var meta=preloadMeta(item.key);return '<article class="ops-preload-card" data-preload-card="'+item.key+'"><h4>'+esc(item.title)+'</h4><p>'+esc(item.description)+'</p><div class="ops-preload-meta"><span id="preloadCount-'+item.key+'">الحجم: غير محسوب</span><span id="preloadTime-'+item.key+'">'+(meta&&meta.at?'آخر تحميل: '+esc(new Date(meta.at).toLocaleString("ar-EG")):'لم يُحمّل بعد')+'</span></div><button type="button" class="ops-preload-btn" data-preload="'+item.key+'">تحميل كامل البيانات</button><div class="ops-preload-status" id="preloadStatus-'+item.key+'">'+(meta?'محمل سابقًا: '+esc(meta.count||0)+' سجل':'جاهز عند الطلب')+'</div></article>';}).join("")+'</div>';var actions=page.querySelector(".ops-actions");if(actions)actions.insertAdjacentElement("afterend",section);else page.appendChild(section);section.addEventListener("click",function(event){var btn=event.target.closest("[data-preload]");if(btn)requestSectionPreload(btn.getAttribute("data-preload"),btn);});estimateAllSections();
  }
  async function estimateSection(key){
    if(key==="cases"||key==="distribution"){var rb=window.SONA3_V067_SUPABASE_READ_BRIDGE;if(rb&&typeof rb.getCaseCounts==="function"){var stats=await rb.getCaseCounts();return Number(stats&&stats.total||0);}}
    if(key==="medical")return currentRows().length;
    if(key==="research"&&window.SONA3_DETAILED_RESEARCH&&typeof window.SONA3_DETAILED_RESEARCH.listRows==="function"){var rows=await Promise.resolve(window.SONA3_DETAILED_RESEARCH.listRows(""));return Array.isArray(rows)?rows.length:0;}
    return 0;
  }
  async function estimateAllSections(){PRELOAD_SECTIONS.forEach(async function(item){try{var count=await estimateSection(item.key),el=$("preloadCount-"+item.key);if(el)el.textContent="الحجم: "+count.toLocaleString("ar-EG")+" سجل";}catch(_){}});}
  function riskMessage(count,title){if(count>3000)return 'بيانات «'+title+'» هائلة جدًا ('+count.toLocaleString("ar-EG")+' سجل). يُنصح بعدم التحميل الكامل إلا عند ضرورة تشغيلية واضحة، لأنه قد يسبب ضغطًا كبيرًا على السيرفر والاتصال.';if(count>500)return 'تحميل '+count.toLocaleString("ar-EG")+' سجل من «'+title+'» قد يسبب ضغطًا على السيرفر ويستغرق وقتًا. استخدمه فقط عند الحاجة للعمل على كل البيانات دون تنقل متكرر.';return 'سيتم تحميل '+count.toLocaleString("ar-EG")+' سجل تقريبًا من «'+title+'». قد يحدث ضغط مؤقت على الاتصال، وسيستمر التحديث في الخلفية دون إغلاق الشاشة.';}
  function confirmDialog(title,message){return new Promise(function(resolve){var overlay=document.createElement("div");overlay.className="v613-confirm-overlay";overlay.innerHTML='<div class="v613-confirm-box"><h3>'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="v613-confirm-actions"><button type="button" class="v613-confirm-ok">موافقة</button><button type="button" class="v613-confirm-cancel">إلغاء</button></div></div>';document.body.appendChild(overlay);function done(value){overlay.remove();resolve(value);}overlay.querySelector(".v613-confirm-ok").addEventListener("click",function(){done(true);});overlay.querySelector(".v613-confirm-cancel").addEventListener("click",function(){done(false);});overlay.addEventListener("click",function(e){if(e.target===overlay)done(false);});});}
  function setGlobalRows(rows,total){rows=Array.isArray(rows)?rows.slice():[];var rb=window.SONA3_V067_SUPABASE_READ_BRIDGE;if(rb&&typeof rb.acceptPrefetchedCases==="function")rb.acceptPrefetchedCases(rows,total||rows.length);else{window.allRows=rows.slice();safe(function(){allRows=rows.slice();});window.__SONA3_CASES_TOTAL__=Math.max(Number(total)||0,rows.length);window.__SONA3_FULL_CASES_PRELOADED__=rows.length>0;}}
  async function preloadCases(onProgress){var rb=window.SONA3_V067_SUPABASE_READ_BRIDGE;if(!rb||typeof rb.exportCases!=="function")throw new Error("جسر قراءة الحالات غير متاح");var result=await rb.exportCases({pageSize:500,maxRows:100000,onProgress:onProgress});var rows=result&&Array.isArray(result.rows)?result.rows:[];setGlobalRows(rows,result.total||rows.length);return {count:rows.length,total:result.total||rows.length};}
  async function executePreload(key,status){
    if(key==="cases")return preloadCases(function(p){status("جاري تحميل "+p.loaded.toLocaleString("ar-EG")+" من "+p.total.toLocaleString("ar-EG"));});
    if(key==="distribution"){var result=await preloadCases(function(p){status("جاري تحميل حالات التوزيع: "+p.loaded.toLocaleString("ar-EG")+" من "+p.total.toLocaleString("ar-EG"));});if(typeof window.loadDeliveryCandidateRegionsFromSupabase==="function")await window.loadDeliveryCandidateRegionsFromSupabase();if(typeof window.populateDeliveryRegions==="function")window.populateDeliveryRegions();if(typeof window.renderDeliveryAll==="function")window.renderDeliveryAll();window.__SONA3_DISTRIBUTION_FULL_CASES__=true;return result;}
    if(key==="medical"){var b=bridge();if(!b||typeof b.ensureLoaded!=="function")throw new Error("خدمة البيانات الطبية غير متاحة");var rows=await b.ensureLoaded(true);renderMedical(true);return {count:rows.length,total:rows.length};}
    if(key==="research"){if(!window.SONA3_DETAILED_RESEARCH)throw new Error("البحث التفصيلي غير متاح");if(typeof window.SONA3_DETAILED_RESEARCH.preloadForMedical==="function")await window.SONA3_DETAILED_RESEARCH.preloadForMedical();var list=typeof window.SONA3_DETAILED_RESEARCH.listRows==="function"?await Promise.resolve(window.SONA3_DETAILED_RESEARCH.listRows("")):[];return {count:Array.isArray(list)?list.length:0,total:Array.isArray(list)?list.length:0};}
    throw new Error("قسم غير معروف");
  }
  async function requestSectionPreload(key,button){
    var item=PRELOAD_SECTIONS.find(function(x){return x.key===key;});if(!item)return;var count=0;try{count=await estimateSection(key);}catch(_){}var accepted=await confirmDialog("تأكيد التحميل الكامل",riskMessage(count,item.title));if(!accepted)return;var statusEl=$("preloadStatus-"+key);button.disabled=true;button.textContent="جاري التحميل...";var setStatus=function(text){if(statusEl)statusEl.textContent=text;toast(text,"info",1400);};
    try{setStatus("بدأ التحميل في الخلفية...");var result=await executePreload(key,setStatus),meta={at:Date.now(),count:result.count||0,total:result.total||result.count||0};setPreloadMeta(key,meta);if(statusEl)statusEl.textContent="تم تحميل "+meta.count.toLocaleString("ar-EG")+" سجل بنجاح";var time=$("preloadTime-"+key);if(time)time.textContent="آخر تحميل: "+new Date(meta.at).toLocaleString("ar-EG");toast("اكتمل تحميل بيانات "+item.title,"success",2400);}
    catch(error){if(statusEl)statusEl.textContent=error.message||"فشل التحميل";toast(error.message||"تعذر التحميل الكامل","error",5000);}finally{button.disabled=false;button.textContent="تحميل كامل البيانات";}
  }

  /* ---------------- Permission and legacy hooks ---------------- */
  function patchOperationsPermission(){
    var item=$("sideOperationsCenterItem");if(item){var allowed=permission("canOpenOperationsCenter");item.style.display=allowed?"":"none";item.setAttribute("aria-hidden",allowed?"false":"true");item.dataset.permissionLocked=allowed?"false":"true";item.classList.toggle("locked-option",!allowed);}
  }
  function bindEvents(){
    document.addEventListener("sona3:medical-data-updated",function(){if($("medical")&&$("medical").classList.contains("active"))renderMedical(true);});
    document.addEventListener("sona3:medical-saved",function(){formDirty=false;navigationBypass=true;if(currentFormRoute){clearDraft(currentFormRoute.mode,currentFormRoute.id);clearPendingFiles(currentFormRoute.mode,currentFormRoute.id);clearRemovedAttachments(currentFormRoute.mode,currentFormRoute.id);currentFormRoute=null;}window.__SONA3_MEDICAL_FORM_ACTIVE__=null;medicalFirstLoadDone=true;renderMedical(false);navigate("medical",{replace:true});navigationBypass=false;});
    document.addEventListener("sona3:medical-upload-progress",updateUploadProgress);
    document.addEventListener("sona3:medical-deleted",function(){renderMedical(true);});
    document.addEventListener("sona3:navigation",function(event){var detail=event.detail||{};if(detail.tab==="settings"){applySettingsLanding();setTimeout(enhanceUsersSection,0);}if(detail.tab==="operationsCenter")setTimeout(function(){ensureOperationsPreload();ensureReadinessSection();},0);setTimeout(function(){restoreViewState(detail.tab==="medicalForm"?"medicalFormPage":detail.tab);},60);});
    document.addEventListener("sona3:session-ready",function(){patchOperationsPermission();setTimeout(applyVersionEverywhere,0);});document.addEventListener("sona3:permissions-changed",patchOperationsPermission);document.addEventListener("sona3:version-changed",function(event){setTimeout(function(){applyVersionEverywhere(event&&event.detail&&event.detail.version);},0);});
  }
  function installNavigationGuard(){
    var original=window.SONA3_NAVIGATION_MANAGER;if(!original||original.__v616Guard)return;
    var wrapped={};Object.keys(original).forEach(function(key){wrapped[key]=original[key];});
    wrapped.navigate=function(tab,options){options=options||{};var active=window.__SONA3_MEDICAL_FORM_ACTIVE__,same=tab==="medicalForm"&&active&&String(active.mode||"add")===String(options.mode||"add")&&String(active.id||"")===String(options.id||"");if(!navigationBypass&&!same&&!confirmDiscardChanges())return false;if(!same)saveActiveViewState();return original.navigate(tab,options);};
    wrapped.__v616Guard=true;window.SONA3_NAVIGATION_MANAGER=wrapped;
    window.activateTab=function(tab){return wrapped.navigate(tab,{});};
    window.quickNavigate=function(tab){if(typeof window.closeSidebar==="function")window.closeSidebar();return wrapped.navigate(tab,{});};
    window.openTabFromSidebar=function(tab){if(typeof window.closeSidebar==="function")window.closeSidebar();return wrapped.navigate(tab,{});};
    window.openHomeFromSidebar=function(){if(typeof window.closeSidebar==="function")window.closeSidebar();return wrapped.navigate("home",{});};
    window.openSettingsSection=function(section){if(typeof window.closeSidebar==="function")window.closeSidebar();return wrapped.navigate("settings",{section:section||null});};
  }
  function enhanceUsersSection(){
    var section=$("settings-section-users");if(!section||section.dataset.v615Compact==="1")return;var head=section.querySelector(":scope > .settings-section-head"),newButton=head&&Array.from(head.querySelectorAll("button")).find(function(btn){return /مستخدم جديد/.test(btn.textContent||"");});
    if(newButton){newButton.id="v615FloatingAddUser";newButton.className="v615-floating-add-user";newButton.textContent="＋";newButton.title="إضافة مستخدم جديد";newButton.setAttribute("aria-label","إضافة مستخدم جديد");section.appendChild(newButton);}if(head)head.remove();section.dataset.v615Compact="1";
  }
  function patchRecentCasesLoading(){
    var lastGood={homeRecentCases:"",searchRecentCases:""};
    var renderAttempts={homeRecentCases:0,searchRecentCases:0};
    var scheduled=false;
    function getRows(){var cached=Array.isArray(window.__SONA3_HOME_RECENT_ROWS__)?window.__SONA3_HOME_RECENT_ROWS__:[],rows=Array.isArray(window.allRows)?window.allRows:safe(function(){return Array.isArray(allRows)?allRows:[];},[]);return rows&&rows.length?rows:cached;}
    function hasRenderedRows(list){return !!(list&&list.querySelector(".home-activity-row,.v409-recent-row"));}
    function setHtml(list,html){if(list&&list.innerHTML!==html)list.innerHTML=html;}
    function snapshot(id){var list=$(id);if(list&&hasRenderedRows(list))lastGood[id]=list.innerHTML;}
    function fix(id){
      var list=$(id);if(!list)return;var rows=getRows(),loading=window.__SONA3_HOME_RECENT_LOADING__===true;
      if(hasRenderedRows(list)){snapshot(id);renderAttempts[id]=0;delete list.dataset.v616RecentState;return;}
      if(rows.length&&typeof window.renderRecentCasesList==="function"&&renderAttempts[id]<2){
        renderAttempts[id]+=1;safe(function(){window.renderRecentCasesList(id);});
        if(hasRenderedRows(list)){snapshot(id);renderAttempts[id]=0;return;}
      }
      if(loading){
        list.dataset.v616RecentState="loading";
        setHtml(list,lastGood[id]?lastGood[id]+'<div class="v616-recent-background-note">جاري تحديث آخر الحالات المسجلة…</div>':'<div class="v615-recent-loading"><span>جاري تحميل آخر الحالات المسجلة…</span>'+skeletonHtml(2)+'</div>');
        return;
      }
      if(lastGood[id]){setHtml(list,lastGood[id]);delete list.dataset.v616RecentState;return;}
      list.dataset.v616RecentState="empty";setHtml(list,'<div class="home-empty-note">لا توجد حالات للعرض الآن</div>');
    }
    function fixAll(){fix("homeRecentCases");fix("searchRecentCases");}
    function scheduleFixAll(){if(scheduled)return;scheduled=true;(window.requestAnimationFrame||function(cb){return setTimeout(cb,16);})(function(){scheduled=false;fixAll();});}
    var previousHome=window.updateHomeDashboard;
    if(typeof previousHome==="function"&&!previousHome.__v616Recent){
      var home=function(){["homeRecentCases","searchRecentCases"].forEach(snapshot);var result=previousHome.apply(this,arguments);scheduleFixAll();return result;};
      home.__v616Recent=true;window.updateHomeDashboard=home;safe(function(){updateHomeDashboard=home;});
    }
    var previousList=window.renderRecentCasesList;
    if(typeof previousList==="function"&&!previousList.__v616Recent){
      var listFn=function(id){snapshot(id);var result=previousList.apply(this,arguments);scheduleFixAll();return result;};
      listFn.__v616Recent=true;window.renderRecentCasesList=listFn;safe(function(){renderRecentCasesList=listFn;});
    }
    // No MutationObserver here. The previous observer watched the same nodes it
    // rewrote and could create a self-sustaining render loop on mobile.
    document.addEventListener("sona3:data-refresh-success",scheduleFixAll);
    document.addEventListener("sona3:data-refresh-error",scheduleFixAll);
    scheduleFixAll();setTimeout(scheduleFixAll,250);setTimeout(scheduleFixAll,800);
  }

  function uniformInlineStates(){document.querySelectorAll(".home-empty-note,.dt-empty,.v613-med-empty,.ops-empty").forEach(function(el){el.classList.add("v615-inline-state");el.setAttribute("role","status");});}
  function lastSyncText(){var rows=safe(function(){return JSON.parse(localStorage.getItem("sona3.operations.syncLog.v526")||"[]");},[]);return rows&&rows[0]&&rows[0].at?new Date(rows[0].at).toLocaleString("ar-EG"):"لم تُسجل مزامنة بعد";}
  function readinessItem(label,value,status){return '<div class="v615-readiness-item '+status+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';}
  async function runReadinessChecks(){
    var results=[],add=function(name,ok,detail){results.push({name:name,ok:!!ok,detail:detail||""});};var rb=window.SONA3_V067_SUPABASE_READ_BRIDGE;
    add("تسجيل الدخول",!!(window.SONA3_SESSION_MANAGER&&window.SONA3_SESSION_MANAGER.getUser&&window.SONA3_SESSION_MANAGER.getUser()),"جلسة المستخدم");
    add("الصلاحيات",!!(window.SONA3_SESSION_MANAGER&&typeof window.SONA3_SESSION_MANAGER.hasPermission==="function"),"مدير الصلاحيات");
    try{var stats=rb&&typeof rb.getCaseCounts==="function"?await rb.getCaseCounts():null;add("قاعدة البيانات",!!stats,"قراءة إحصائيات الحالات");}catch(error){add("قاعدة البيانات",false,error.message||"فشل الاتصال");}
    add("البحث",typeof window.performSearch==="function"&&!!(rb&&typeof rb.searchCasesFromSupabase==="function"),"البحث المحلي والبعيد");
    add("ملفات PDF",typeof window.exportSelectedCasesPDF==="function"&&!!(window.SONA3_V616_MEDICAL||window.SONA3_V615_MEDICAL),"كشوفات الحالات والخدمات الطبية");
    add("المرفقات",!!(window.SONA3_V085_MEDICAL&&window.SONA3_CONFIG&&window.SONA3_CONFIG.r2WorkerUrl),"التخزين الطبي");
    add("التصدير",typeof window.exportSearchCSV==="function"&&typeof window.exportSelectedCasesPDF==="function","CSV وPDF");
    var host=$("v615ReadinessResults");if(host)host.innerHTML=results.map(function(r){return '<div class="v615-test-row '+(r.ok?"pass":"fail")+'"><b>'+(r.ok?"PASS":"FAIL")+'</b><span>'+esc(r.name)+'</span><small>'+esc(r.detail)+'</small></div>';}).join("");var passed=results.filter(function(r){return r.ok;}).length,summary=$("v615ReadinessSummary");if(summary)summary.textContent=passed+" / "+results.length+" اختبارات ناجحة";return results;
  }
  function ensureReadinessSection(){
    var page=$("operationsCenterPage");if(!page||$("v615ReadinessSection"))return;var section=document.createElement("section");section.id="v615ReadinessSection";section.className="v615-readiness-section";section.innerHTML='<div class="v615-readiness-head"><div><h3>جاهزية النظام</h3><small id="v615ReadinessSummary">جاري فحص الحالة…</small></div><button type="button" id="v615RunReadiness">إعادة الاختبار</button></div><div class="v615-readiness-grid" id="v615ReadinessGrid">'+readinessItem("قاعدة البيانات",navigator.onLine===false?"غير متصل":"متصل مبدئيًا",navigator.onLine===false?"fail":"pass")+readinessItem("التخزين",window.SONA3_V085_MEDICAL?"جاهز":"غير متاح",window.SONA3_V085_MEDICAL?"pass":"fail")+readinessItem("آخر مزامنة",lastSyncText(),"info")+readinessItem("الإصدار",effectiveVersion(),"pass")+'</div><div class="v615-readiness-results" id="v615ReadinessResults">'+skeletonHtml(2)+'</div>';var actions=page.querySelector(".ops-actions");if(actions)actions.insertAdjacentElement("afterend",section);else page.appendChild(section);$("v615RunReadiness").addEventListener("click",runReadinessChecks);if(!readinessRan){readinessRan=true;runReadinessChecks();}
  }
  function cleanVersion(value){if(window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.clean)return window.SONA3_VERSION_SYNC.clean(value);return VERSION;}
  function effectiveVersion(value){if(window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.get)return window.SONA3_VERSION_SYNC.get();return cleanVersion(value||window.__SONA3_APP_VERSION__||VERSION);}
  function applyVersionEverywhere(explicit){
    if(window.__SONA3_V620_VERSION_OWNER__&&window.SONA3_VERSION_SYNC&&window.SONA3_VERSION_SYNC.apply){return window.SONA3_VERSION_SYNC.apply(explicit||window.SONA3_VERSION_SYNC.get(),{persist:true,source:"v616-compat"});}
    var version=effectiveVersion(explicit),label="الإصدار "+version;window.__SONA3_APP_VERSION__=version;window.__SONA3_RUNTIME_VERSION__=version;window.__SONA3_APP_VERSION_LABEL__=label;window.__SONA3_BUILD_TAG__=BUILD;
    if(window.SONA3_CONFIG){window.SONA3_CONFIG.appVersion=version;window.SONA3_CONFIG.releaseCode=BUILD;}safe(function(){if(window.appSettings)window.appSettings.appVersion=version;});safe(function(){if(typeof appSettings!=="undefined")appSettings.appVersion=version;});safe(function(){if(localStorage.getItem("sona3.runtime.version")!==version)localStorage.setItem("sona3.runtime.version",version);});
    document.querySelectorAll("#loginVersionBadge,#sidebarVersionBadge,.dt-version-footer,[data-app-version],[data-sona3-version]").forEach(function(el){el.textContent=el.id==="loginVersionBadge"||el.id==="sidebarVersionBadge"||el.classList.contains("dt-version-footer")?label:version;});var chip=$("homeVersionChip");if(chip)chip.textContent=version;var input=$("designAppVersion");if(input&&document.activeElement!==input){input.value=version;input.placeholder="مثال: "+version;}if(typeof window.sona3ApplyVersionLabels==="function")window.sona3ApplyVersionLabels();return version;
  }
  function installBeforeUnload(){window.addEventListener("beforeunload",function(event){if(!hasUnsavedForm())return;saveDraftNow();event.preventDefault();event.returnValue="";});}
  function observeUi(){
    var timer=0;
    function relevant(node){
      if(!node||node.nodeType!==1)return false;
      if(node.matches&&node.matches(".home-empty-note,.dt-empty,.v613-med-empty,.ops-empty,#settings-section-users,#operationsCenterPage"))return true;
      return !!(node.querySelector&&node.querySelector(".home-empty-note,.dt-empty,.v613-med-empty,.ops-empty,#settings-section-users,#operationsCenterPage"));
    }
    function run(){timer=0;uniformInlineStates();enhanceUsersSection();if($("operationsCenter")&&$("operationsCenter").classList.contains("active"))ensureReadinessSection();}
    var observer=new MutationObserver(function(mutations){
      var needed=mutations.some(function(m){return Array.prototype.some.call(m.addedNodes||[],relevant);});
      if(!needed||timer)return;
      timer=setTimeout(run,80);
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }

  function boot(){
    applyVersionEverywhere();installNavigationGuard();installBeforeUnload();
    window.openMedicalServices=openMedicalServices;window.openMedicalFormRoute=openMedicalFormRoute;window.openSettingsHome=openSettingsHome;
    var originalSwitchSettings=window.switchSettingsSection;
    if(typeof originalSwitchSettings==="function"&&!originalSwitchSettings.__v616){
      var switchWrapper=function(section){return navigate("settings",{section:section});};
      switchWrapper.__v616=true;switchWrapper.__original=originalSwitchSettings;window.switchSettingsSection=switchWrapper;
    }
    window.SONA3_V616_MEDICAL={open:openMedicalServices,openForm:openMedicalFormRoute,openDetails:openMedicalDetailsById,refresh:refreshMedicalInBackground,render:renderMedical,printCase:printMedicalCase,printList:printMedicalList,exportCsv:exportMedicalCsv,resolveCase:findCase};window.SONA3_V615_MEDICAL=window.SONA3_V616_MEDICAL;window.SONA3_V614_MEDICAL=window.SONA3_V616_MEDICAL;
    window.SONA3_V616_MEDICAL_FILES={getFiles:getPendingFiles,getAttachments:getPendingAttachments,getRemovedAttachmentIds:getRemovedAttachmentIds,getRemovedAttachments:getRemovedAttachments,markUploaded:markPendingFileUploaded,clearCurrent:function(){if(currentFormRoute){clearPendingFiles(currentFormRoute.mode,currentFormRoute.id);clearRemovedAttachments(currentFormRoute.mode,currentFormRoute.id);}},saveDraft:saveDraftNow};window.SONA3_V615_MEDICAL_FILES=window.SONA3_V616_MEDICAL_FILES;window.SONA3_V614_MEDICAL_FILES=window.SONA3_V616_MEDICAL_FILES;
    window.SONA3_V616_SECTION_PRELOADER={ensure:ensureOperationsPreload,load:requestSectionPreload,estimate:estimateSection};window.SONA3_V615_SECTION_PRELOADER=window.SONA3_V616_SECTION_PRELOADER;window.SONA3_V613_SECTION_PRELOADER=window.SONA3_V616_SECTION_PRELOADER;
    window.SONA3_V616_READINESS={run:runReadinessChecks,ensure:ensureReadinessSection};window.SONA3_V615_READINESS=window.SONA3_V616_READINESS;
    bindEvents();patchOperationsPermission();applySettingsLanding();patchRecentCasesLoading();enhanceUsersSection();uniformInlineStates();
    // Startup must stay lean and interactive. Operations preload/readiness and
    // UI observers are activated by explicit navigation instead of booting
    // hidden sections and database checks behind the home page.
    setTimeout(function(){applyVersionEverywhere();},0);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})();

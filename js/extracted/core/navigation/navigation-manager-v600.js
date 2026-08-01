/* Sona3 V6.1.5 — centralized SPA routing with form-preserving restore and deterministic deep links. */
(function(){
  "use strict";
  if(window.SONA3_NAVIGATION_MANAGER) return;

  var originalActivate = typeof window.activateTab === "function" ? window.activateTab : null;
  var originalOpenSettings = typeof window.openSettingsSection === "function" ? window.openSettingsSection : null;
  var internalActivation = false;
  var internalSettings = false;
  var initialized = false;

  var ROUTES = {
    home:{path:"/", permission:null}, search:{path:"/search", permission:"canView"},
    add:{path:"/cases/new", permission:"canAdd"}, manage:{path:"/cases", permission:"canView"},
    extract:{path:"/extract", permission:"canExtractData"}, distribution:{path:"/distribution", permission:"canOpenDistribution"},
    detailedResearch:{path:"/research/detailed", permission:"canDetailedSearch"}, medical:{path:"/medical", permission:"canViewMedical"},
    medicalForm:{path:"/medical/new", permission:"canViewMedical"},
    notifications:{path:"/notifications", permission:"canManageNotifications"}, settings:{path:"/settings", permission:"canOpenSettings"},
    operationsCenter:{path:"/operations", permission:"canOpenOperationsCenter"}
  };
  var PATHS = {};
  Object.keys(ROUTES).forEach(function(tab){ if(tab!=="medicalForm") PATHS[ROUTES[tab].path] = tab; });
  PATHS["/index.html"] = "home"; PATHS[""] = "home";

  function user(){ return window.SONA3_SESSION_MANAGER ? window.SONA3_SESSION_MANAGER.getUser() : window.currentUser; }
  function permission(permissionKey){
    if(!permissionKey) return true;
    if(window.SONA3_SESSION_MANAGER) return window.SONA3_SESSION_MANAGER.hasPermission(permissionKey);
    return typeof window.userHasPermission === "function" && window.userHasPermission(permissionKey);
  }
  function allowed(tab,options){
    options=options||{};
    if(tab==="medicalForm") return options.mode==="edit" ? (permission("canEditMedical")||permission("canApproveMedical")) : permission("canAddMedical");
    var route=ROUTES[tab]; return !!route && permission(route.permission);
  }
  function cleanPath(path){ path=String(path||"/").replace(/\/{2,}/g,"/"); if(path.length>1&&path.endsWith("/"))path=path.slice(0,-1); return path||"/"; }
  function developerReturnState(){
    try{
      var saved = JSON.parse(sessionStorage.getItem("sona3.developer.return") || "null");
      var rootPath=cleanPath(window.location.pathname)==="/";
      var state = saved && saved.state || null;
      if(saved && saved.pending && rootPath){
        return Object.assign({},state&&state.tab?state:{tab:"home"},{__developerReturn:true,__returnScrollY:Number(saved.scrollY)||0});
      }
    }catch(_){}
    return null;
  }
  function consumeDeveloperReturn(){
    try{
      var saved=JSON.parse(sessionStorage.getItem("sona3.developer.return")||"null");
      if(saved){saved.pending=false;saved.restoredAt=Date.now();sessionStorage.setItem("sona3.developer.return",JSON.stringify(saved));}
    }catch(_){}
  }
  function parseLocation(){
    var returnState=developerReturnState();
    if(returnState) return returnState;
    var path=cleanPath(window.location.pathname);
    if(path==="/login") return {auth:"login",tab:null};
    if(path.indexOf("/developer-center")!==-1) return {tab:"home"};
    if(path==="/medical/new") return {tab:"medicalForm",mode:"add",id:null};
    var medicalEdit=path.match(/^\/medical\/([^/]+)\/edit$/);
    if(medicalEdit) return {tab:"medicalForm",mode:"edit",id:decodeURIComponent(medicalEdit[1])};
    if(path.indexOf("/settings/")===0) return {tab:"settings",section:decodeURIComponent(path.split("/")[2]||"")};
    return {tab:PATHS[path]||null};
  }
  function sameMedicalFormRoute(parsed){
    if(!parsed||parsed.tab!=="medicalForm")return false;
    var active=window.__SONA3_MEDICAL_FORM_ACTIVE__;var page=document.getElementById("medicalFormPage");
    return !!(active&&page&&page.classList.contains("active")&&String(active.mode||"add")===String(parsed.mode||"add")&&String(active.id||"")===String(parsed.id||""));
  }
  function routeFor(tab,options){
    options=options||{};
    if(tab==="medicalForm") return options.mode==="edit"&&options.id ? "/medical/"+encodeURIComponent(options.id)+"/edit" : "/medical/new";
    var route=ROUTES[tab]||ROUTES.home;
    return tab==="settings"&&options.section ? "/settings/"+encodeURIComponent(options.section) : route.path;
  }
  function storageKey(){var u=user()||{};return "sona3.lastRoute."+(u.id||u.userId||u.username||"guest");}
  function remember(tab,options){options=options||{};try{localStorage.setItem(storageKey(),JSON.stringify({tab:tab,section:options.section||null,mode:options.mode||null,id:options.id||null,at:Date.now()}));}catch(_){}}
  function clearRemembered(){try{localStorage.removeItem(storageKey());}catch(_){}}
  function firstAllowed(){return ["home","search","manage","add","extract","distribution","detailedResearch","medical","settings","operationsCenter"].find(function(tab){return allowed(tab);})||"home";}
  function updateURL(tab,mode,options){
    options=options||{};
    var path=routeFor(tab,options),state={sona3:true,tab:tab,section:options.section||null,mode:options.mode||null,id:options.id||null};
    if(mode==="replace"||cleanPath(location.pathname)===cleanPath(path)) history.replaceState(state,"",path);
    else history.pushState(state,"",path);
  }
  function setLoginRoute(){ history.replaceState({sona3:true,auth:"login"},"","/login"); }
  function activateBase(tab){ if(!originalActivate)return false; internalActivation=true; try{originalActivate.call(window,tab);}finally{internalActivation=false;} return true; }
  function openSettingsBase(section){ if(!originalOpenSettings)return false; internalSettings=true; try{return originalOpenSettings.call(window,section);}finally{internalSettings=false;} }
  function clearSettingsSelection(){
    document.querySelectorAll(".settings-section,.settings-nav").forEach(function(el){el.classList.remove("active");});
    document.body.classList.add("settings-mode");
  }
  function activateSpecial(tab,options){
    if(tab==="medicalForm"){
      if(typeof window.openMedicalFormRoute!=="function") return false;
      return window.openMedicalFormRoute(options.mode||"add",options.id||null,{fromNavigation:true})!==false;
    }
    if(tab==="operationsCenter"&&typeof window.openOperationsCenter==="function") return window.openOperationsCenter({fromNavigation:true})!==false;
    return activateBase(tab);
  }
  function navigate(tab,options){
    options=options||{}; tab=ROUTES[tab]?tab:"home";
    if(!allowed(tab,options)){
      if(options.fallback!==false){var fallback=firstAllowed();activateSpecial(fallback,{});updateURL(fallback,"replace",{});remember(fallback,{});} return false;
    }
    if(tab==="medicalForm"&&sameMedicalFormRoute({tab:tab,mode:options.mode||"add",id:options.id||null})){
      updateURL(tab,"replace",options);remember(tab,options);return true;
    }
    if(!activateSpecial(tab,options)) return false;
    if(tab==="settings"){
      if(options.section) openSettingsBase(options.section); else clearSettingsSelection();
    }
    updateURL(tab,options.replace||options.fromHistory?"replace":"push",options);
    remember(tab,options);
    document.dispatchEvent(new CustomEvent("sona3:navigation",{detail:{tab:tab,section:options.section||null,mode:options.mode||null,id:options.id||null}}));
    return true;
  }
  function resetToHome(){ clearRemembered(); return navigate("home",{replace:true}); }
  function restoreFromURL(){
    if(!user()){ setLoginRoute(); return false; }
    var parsed=parseLocation();
    if(parsed.auth==="login") return resetToHome();
    if(parsed.tab&&allowed(parsed.tab,parsed)){
      if(sameMedicalFormRoute(parsed)){remember(parsed.tab,parsed);return true;}
      var restored=navigate(parsed.tab,Object.assign({fromHistory:true},parsed));
      if(parsed.__developerReturn){
        consumeDeveloperReturn();
        setTimeout(function(){window.scrollTo({top:Number(parsed.__returnScrollY)||0,left:0,behavior:"auto"});},0);
      }
      return restored;
    }
    var saved=readRemembered();
    if(saved&&allowed(saved.tab,saved)) return navigate(saved.tab,Object.assign({replace:true},saved));
    return navigate(firstAllowed(),{replace:true});
  }
  function readRemembered(){try{return JSON.parse(localStorage.getItem(storageKey())||"null");}catch(_){return null;}}
  function onPopState(event){
    // The image editor/viewer owns this history step. Re-activating the current
    // application tab here would destroy an in-progress form (notably detailed
    // research creation) when the image is approved or closed.
    if(window.__SONA3_IMAGE_HISTORY_POPSTATE__ === true) return;
    if(!user()){setLoginRoute();return;}
    var state=event.state&&event.state.sona3?event.state:parseLocation(),tab=state.tab||"home";
    if(!allowed(tab,state)){navigate(firstAllowed(),{replace:true});return;}
    if(tab==="medicalForm"&&sameMedicalFormRoute(state)){remember(tab,state);return;}
    activateSpecial(tab,state);
    if(tab==="settings"){if(state.section)openSettingsBase(state.section);else clearSettingsSelection();}
    remember(tab,state);
    document.dispatchEvent(new CustomEvent("sona3:navigation",{detail:{tab:tab,section:state.section||null,mode:state.mode||null,id:state.id||null,history:true}}));
  }
  function install(){
    if(initialized)return;initialized=true;
    window.addEventListener("popstate",onPopState);
    window.activateTab=function(tabName){if(internalActivation)return originalActivate&&originalActivate.call(window,tabName);return navigate(tabName);};
    if(originalOpenSettings){window.openSettingsSection=function(section){if(internalSettings)return originalOpenSettings.call(window,section);if(!allowed("settings"))return false;return navigate("settings",{section:section||null});};}
    document.addEventListener("sona3:session-ready",function(){setTimeout(function(){if(cleanPath(location.pathname)==="/login")resetToHome();else restoreFromURL();},0);});
    document.addEventListener("sona3:session-cleared",setLoginRoute);
    document.addEventListener("sona3:permissions-changed",function(){var current=parseLocation();if(current.tab&&!allowed(current.tab,current))navigate(firstAllowed(),{replace:true});});
    if(user())setTimeout(restoreFromURL,0); else setTimeout(setLoginRoute,0);
  }
  window.SONA3_NAVIGATION_MANAGER=Object.freeze({routes:ROUTES,navigate:navigate,activateTab:activateBase,updateURL:updateURL,restoreFromURL:restoreFromURL,permissionCheck:allowed,parseLocation:parseLocation,setLoginRoute:setLoginRoute,resetToHome:resetToHome,clearRemembered:clearRemembered});
  install();
})();

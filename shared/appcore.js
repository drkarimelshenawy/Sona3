/* Public AppCore v1 config client; no user or case information is transmitted. */
(function (global) {
  'use strict';
  const projectId = 'sona3';
  const platform = global.Sona3Platform.id;
  const identity = Object.freeze({projectId, platform, version: '6.2.1-dev', buildNumber: 62001});
  const gateway = 'https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/';
  const cacheKey = 'appcore:v1:sona3:' + platform;
  const defaults = () => ({maintenance:false, flags:{}, revision:0, source:'local'});
  function validate(value, now) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join(',') !== ['schemaVersion','projectId','platform','revision','expiresAt','maintenance','flags'].sort().join(',') ||
        value.schemaVersion !== 1 || value.projectId !== projectId || value.platform !== platform ||
        !Number.isSafeInteger(value.revision) || value.revision < 1 ||
        !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now || value.expiresAt > now + 86400000 ||
        typeof value.maintenance !== 'boolean' || !value.flags || typeof value.flags !== 'object' ||
        Array.isArray(value.flags) || Object.keys(value.flags).length > 50) throw Error('Invalid AppCore config');
    for (const [key, flag] of Object.entries(value.flags)) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) || typeof flag !== 'boolean' || ['constructor','prototype'].includes(key)) throw Error('Invalid AppCore flag');
    }
    return value;
  }
  async function readConfig({fetchImpl=global.fetch.bind(global), storage, now=Date.now(), pilot=false}={}) {
    if (!storage) { try { storage=global.localStorage; } catch (_) {} }
    const key=cacheKey+(pilot?':pilot':'');
    const endpoint=gateway+(pilot?'pilot/':'')+'apps/sona3/'+platform+'/config';
    let previous;
    let lastRevision=0;
    let remembered;
    try {
      remembered=JSON.parse(storage?.getItem(key));
      const expiry=remembered?.expiresAt;
      if (Number.isSafeInteger(expiry)) lastRevision=validate(remembered,Math.min(now,expiry-1)).revision;
      if (lastRevision && expiry>now) previous=remembered;
    } catch (_) {}
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetchImpl(endpoint, {credentials:'omit', redirect:'error', cache:'no-store', signal:controller.signal});
      if (!response.ok) throw Error('AppCore unavailable');
      const current = validate(await response.json(), now);
      if (current.revision < lastRevision) throw Error('Stale revision');
      if (current.revision===lastRevision && remembered && (current.expiresAt!==remembered.expiresAt ||
          current.maintenance!==remembered.maintenance ||
          Object.keys(current.flags).length!==Object.keys(remembered.flags).length ||
          Object.entries(current.flags).some(([name,value])=>remembered.flags[name]!==value))) throw Error('Conflicting revision');
      try { storage?.setItem(key, JSON.stringify(current)); } catch (_) {}
      return {...current, source:'network'};
    } catch (_) { return previous && previous.expiresAt>now ? {...previous, source:'cache'} : defaults(); }
    finally { clearTimeout(timer); }
  }
  let lastRefresh=0;
  let refreshPending;
  let expiryTimer;
  function applyConfig(config) {
    const doc=global.document;
    if (!doc?.body) return;
    let advisory=doc.getElementById('sona3-appcore-advisory');
    if (config.maintenance || config.flags?.service_notice === true) {
      if (!advisory) {
        advisory=doc.createElement('aside');
        advisory.id='sona3-appcore-advisory';
        advisory.setAttribute('role','status');
        advisory.style.cssText='padding:.5rem 1rem;text-align:center;background:#fff4cf;color:#352600';
        doc.body.prepend(advisory);
      }
      advisory.textContent=config.maintenance?'تجري صيانة لبعض الخدمات. يمكنك متابعة استخدام الوظائف المتاحة.':
        'قد تتأخر بعض الخدمات مؤقتًا.';
    } else advisory?.remove();
    clearTimeout(expiryTimer);
    if (config.expiresAt) expiryTimer=setTimeout(()=>applyConfig(defaults()),Math.max(0,config.expiresAt-Date.now()));
    global.dispatchEvent(new CustomEvent('sona3:appcore-config',{detail:{
      source:config.source,revision:config.revision,maintenance:config.maintenance
    }}));
  }
  function refresh() {
    if(refreshPending || Date.now()-lastRefresh<15*60*1000)return refreshPending;
    lastRefresh=Date.now();
    refreshPending=readConfig().then(applyConfig).finally(()=>{refreshPending=null;});
    return refreshPending;
  }
  if (global.document) {
    global.document.addEventListener('DOMContentLoaded',refresh,{once:true});
    global.document.addEventListener('visibilitychange',()=>{if(!global.document.hidden)refresh();});
    global.addEventListener('online',refresh);
  }
  const pilotDeviceKey='appcore:pilot-device:sona3:'+platform;
  const firestoreUrl='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents:commit';
  let pairingRequest=null;
  let pairingEpoch=0;
  async function pairPilotDevice({token,fetchImpl=global.fetch.bind(global),storage=global.localStorage,now=Date.now()}={}) {
    if (pairingRequest) return pairingRequest;
    let saved;
    try { saved=JSON.parse(storage.getItem(pilotDeviceKey)); } catch (_) {}
    const explicit=token!==undefined;
    const capability=explicit?token:saved?.token;
    if(typeof capability!=='string'||!/^[a-f0-9]{64}$/.test(capability))return {status:'not_paired'};
    if(!explicit&&Number.isFinite(saved?.nextAt)&&saved.nextAt>now)return {status:'deferred'};
    const name='projects/appcore-2026/databases/(default)/documents/pairedDevices/sona3/items/'+capability;
    const request={writes:[{
      update:{name,fields:{versionCode:{integerValue:String(identity.buildNumber)}}},
      updateMask:{fieldPaths:['versionCode']},
      updateTransforms:[{fieldPath:'lastSeen',setToServerValue:'REQUEST_TIME'}],
      currentDocument:{exists:true}
    }]};
    const epoch=pairingEpoch;
    pairingRequest=(async()=>{
      try{
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),5000);
        let response, body;
        try {
          response=await fetchImpl(firestoreUrl,{method:'POST',redirect:'error',credentials:'omit',
            signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
          if(response.ok)body=await response.json();
          else await response.body?.cancel?.();
        } finally { clearTimeout(timer); }
        if(epoch!==pairingEpoch)return {status:'forgotten'};
        if(!response.ok||!body?.commitTime){
          if(!explicit&&response.status===404)storage.removeItem(pilotDeviceKey);
          else if(!explicit)storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,nextAt:now+3600000}));
          return {status:'rejected'};
        }
        storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,nextAt:now+3660000}));
        return {status:'paired'};
      }catch{
        if(!explicit&&epoch===pairingEpoch){
          try{storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,nextAt:now+300000}));}catch(_){}
        }
        return {status:'unavailable'};
      }
    })().finally(()=>{pairingRequest=null;});
    return pairingRequest;
  }
  function forgetPilotDevice() {
    pairingEpoch++;
    try { global.localStorage.removeItem(pilotDeviceKey); } catch (_) {}
  }
  if(global.document){
    const heartbeat=()=>{try{ if(global.localStorage.getItem(pilotDeviceKey))void pairPilotDevice(); }catch(_){}};
    global.document.addEventListener('DOMContentLoaded',heartbeat,{once:true});
    global.addEventListener('online',heartbeat);
    global.document.addEventListener('visibilitychange',()=>{if(!global.document.hidden)heartbeat();});
  }
  global.Sona3AppCore = Object.freeze({
    identity, readConfig, refresh,
    registerDevice: pairPilotDevice, forgetPilotDevice,
    async reportHealth() { return {status:'pending', reason:'No anonymous telemetry ingestion protocol'}; }
  });
})(window);

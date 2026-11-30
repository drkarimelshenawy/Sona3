/* Public AppCore v1 config client; no user or case information is transmitted. */
(function (global) {
  'use strict';
  const projectId = 'sona3';
  const platform = global.Sona3Platform.id;
  const identity = Object.freeze({projectId, platform, version: platform==='android'?'6.2.9':'6.2.0', buildNumber: platform==='android'?62010:62000});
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
  const pilotStorage=()=>global.Sona3Platform?.pairingStorage??global.localStorage;
  const firestoreUrl='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents:commit';
  let pairingRequest=null;
  let pairingEpoch=0;
  async function pairPilotDevice({token,fetchImpl=global.fetch.bind(global),storage=pilotStorage(),now=Date.now()}={}) {
    if (pairingRequest) return pairingRequest;
    let saved;
    try { saved=JSON.parse(storage.getItem(pilotDeviceKey)); } catch (_) {}
    const explicit=token!==undefined;
    const capability=explicit?token:saved?.token;
    if(typeof capability!=='string'||!/^[a-f0-9]{64}$/.test(capability))return {status:'not_paired'};
    if(!explicit&&saved?.buildNumber===identity.buildNumber&&Number.isFinite(saved?.nextAt)&&saved.nextAt>now)return {status:'deferred'};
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
          else if(!explicit)storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,buildNumber:identity.buildNumber,nextAt:now+3600000}));
          return {status:'rejected'};
        }
        storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,buildNumber:identity.buildNumber,nextAt:now+3660000}));
        return {status:'paired'};
      }catch{
        if(!explicit&&epoch===pairingEpoch){
          try{storage.setItem(pilotDeviceKey,JSON.stringify({token:capability,buildNumber:identity.buildNumber,nextAt:now+300000}));}catch(_){}
        }
        return {status:'unavailable'};
      }
    })().finally(()=>{pairingRequest=null;});
    return pairingRequest;
  }
  function forgetPilotDevice() {
    pairingEpoch++;
    void setPilotMetrics(false).catch(()=>{});
    try { pilotStorage().removeItem(pilotDeviceKey); } catch (_) {}
  }
  if(global.document){
    const heartbeat=()=>{try{ if(pilotStorage().getItem(pilotDeviceKey))void pairPilotDevice(); }catch(_){}};
    global.document.addEventListener('DOMContentLoaded',heartbeat,{once:true});
    global.addEventListener('online',heartbeat);
    global.document.addEventListener('visibilitychange',()=>{if(!global.document.hidden)heartbeat();});
  }
  const consentKey='appcore:pilot-consent:'+platform;
  let launches=0,errors=0,startupBucket=0;
  const consent=()=>{
    try{return JSON.parse(global.localStorage.getItem(consentKey))||{};}catch{return {};}
  };
  function setConsent(next){global.localStorage.setItem(consentKey,JSON.stringify(next));}
  function pairedName(){
    const value=JSON.parse(pilotStorage().getItem(pilotDeviceKey));
    if(!/^[a-f0-9]{64}$/.test(value?.token??'')){const e=Error('اقرن جهاز الاختبار أولاً');e.code='not-paired';throw e;}
    return 'projects/appcore-2026/databases/(default)/documents/pairedDevices/sona3/items/'+value.token;
  }
  async function updatePilotFields(fields,timestamp,options={}){
    const response=await global.fetch(firestoreUrl,{
      method:'POST',credentials:'omit',redirect:'error',signal:options.signal??AbortSignal.timeout(7000),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({writes:[{
        update:{name:options.name??pairedName(),fields},updateMask:{fieldPaths:Object.keys(fields)},
        updateTransforms:[{fieldPath:timestamp,setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:true}
      }]})
    });
    if(!response.ok){await response.body?.cancel?.();const e=Error('تعذر تحديث جهاز الاختبار');e.code='firestore-'+response.status;throw e;}
    await response.body?.cancel?.();
  }
  async function getPilotPushModule(){return import('/shared/push/client.mjs');}
  let pushPending,lastPushRefresh=0;
  let lastPushToken=null;
  function enablePilotPush(interactive=true){
    if(pushPending)return pushPending;
    if(!interactive&&(!consent().push||Date.now()-lastPushRefresh<3600000))return;
    pairedName();
    lastPushRefresh=Date.now();
    const native=global.Sona3Platform.enablePush;
    pushPending=Promise.resolve().then(async()=>{
      const token=native?await native(interactive):await (await getPilotPushModule()).enablePush(interactive);
      if(typeof token!=='string'||token.length<20||token.length>4096){const e=Error('لا يوجد رمز إشعارات صالح');e.code='invalid-push-token';throw e;}
      if(token!==lastPushToken || !consent().push){await updatePilotFields({pushToken:{stringValue:token}},'pushUpdatedAt');lastPushToken=token;}
      setConsent({...consent(),push:true});
    }).catch(error=>{lastPushRefresh=0;throw error;}).finally(()=>{pushPending=null;});
    return pushPending;
  }
  async function disablePilotPush(){
    if(pushPending)await pushPending.catch(()=>{});
    setConsent({...consent(),push:false});lastPushToken=null;
    try{await updatePilotFields({pushToken:{stringValue:''}},'pushUpdatedAt');}
    finally{
      const native=global.Sona3Platform.disablePush;
      if(native)await native();else await (await getPilotPushModule()).disablePush();
    }
  }
  let metricsPending,lastMetrics=0,metricsEpoch=0,metricsAbort=null,metricsTransition=Promise.resolve();
  async function setPilotMetrics(enabled){
    if(typeof enabled!=='boolean')throw Error('Invalid consent');
    const epoch=++metricsEpoch;
    if(enabled)pairedName();
    // Revoke synchronously, before any asynchronous native or network operation.
    setConsent({...consent(),metrics:false});
    launches=0;errors=0;
    metricsAbort?.abort();
    const pending=metricsPending;
    const work=metricsTransition.catch(()=>{}).then(async()=>{
      if(pending)await pending.catch(()=>{});
      if(epoch!==metricsEpoch)return;
      if(global.Sona3Platform.statePilotMetrics)await global.Sona3Platform.statePilotMetrics(enabled);
      if(epoch!==metricsEpoch)return;
      if(enabled){pairedName();setConsent({...consent(),metrics:true});launches=1;lastMetrics=0;}
    });
    metricsTransition=work;
    return work;
  }
  async function sendPilotMetrics(){
    if(metricsPending||!consent().metrics||Date.now()-lastMetrics<3600000)return;
    const epoch=metricsEpoch,name=pairedName(),controller=new AbortController();
    metricsAbort=controller;
    const allowed=()=>epoch===metricsEpoch&&consent().metrics===true&&!controller.signal.aborted&&pairedName()===name;
    lastMetrics=Date.now();
    const timer=setTimeout(()=>controller.abort(),7000);
    metricsPending=(async()=>{
      const count=await global.Sona3Platform.peekPilotCrashes?.()??0;
      if(!allowed())return;
      const nativeCrashes=Number.isSafeInteger(count)?Math.min(1000,Math.max(0,count)):0;
      if(!launches&&!errors&&!nativeCrashes)return;
      const captured={launches,errors,startupBucket,nativeCrashes};
      const fields=Object.fromEntries(Object.entries(captured).map(([k,v])=>[k,{integerValue:String(v)}]));
      await updatePilotFields({metrics:{mapValue:{fields}}},'metricsAt',{name,signal:controller.signal});
      if(!allowed())return;
      launches=Math.max(0,launches-captured.launches);errors=Math.max(0,errors-captured.errors);
      if(nativeCrashes)await global.Sona3Platform.ackPilotCrashes?.(nativeCrashes);
    })();
    try{await metricsPending;}catch(error){if(epoch===metricsEpoch){lastMetrics=Date.now()-55*60*1000;throw error;}}finally{clearTimeout(timer);metricsPending=null;if(metricsAbort===controller)metricsAbort=null;}
  }
  function readPilotDocument(collection,{fetchImpl=global.fetch.bind(global)}={}){
    return fetchImpl('https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/'+collection+'/sona3',{
      credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)
    }).then(async response=>{
      if(!response.ok)return null;
      const value=await response.json();
      return value.name==='projects/appcore-2026/databases/(default)/documents/'+collection+'/sona3'?value.fields??null:null;
    }).catch(()=>null);
  }
  async function readPilotBulletin(options){
    const f=await readPilotDocument('pilotBulletins',options);
    const title=f?.title?.stringValue,body=f?.body?.stringValue,revision=Number(f?.revision?.integerValue);
    if(f?.appId?.stringValue!=='sona3'||f?.active?.booleanValue!==true||!Number.isSafeInteger(revision)||revision<1||
       typeof title!=='string'||!title||title.length>100||typeof body!=='string'||!body||body.length>1000)return null;
    return {title,body,revision};
  }
  async function readPilotRelease(options){
    const f=await readPilotDocument('pilotReleases',options);
    if(f?.appId?.stringValue!=='sona3'||f?.version?.stringValue!=='PILOT-ONLY'||
       f?.code?.integerValue!=='2100000000'||f?.mandatory?.booleanValue!==false)return null;
    return {available:true,synthetic:true,installable:false};
  }
  if(global.document){
    launches=consent().metrics?1:0;
    // Coarse counters only; never inspect or serialize an exception, stack, message, location or user data.
    const onError=()=>{if(consent().metrics)errors=Math.min(errors+1,1000);};
    global.addEventListener('error',onError);
    global.addEventListener('unhandledrejection',onError);
    global.addEventListener('load',()=>{
      const elapsed=global.performance?.now()??0;
      startupBucket=elapsed<500?1:elapsed<1500?2:elapsed<5000?3:4;
    },{once:true});
    const pilotSync=()=>{
      // Retain only existing explicit metrics consent. Never enable it automatically.
      void automaticNotifications(false);
      sendPilotMetrics().catch(()=>{});
    };
    global.addEventListener('online',pilotSync);
    global.document.addEventListener('visibilitychange',()=>{if(!global.document.hidden)pilotSync();});
    global.document.addEventListener('DOMContentLoaded',pilotSync,{once:true});
  }
  async function checkUpdate(options){
    if(platform!=='android')return null;
    const f=await readPilotDocument('publishedReleases',options);
    const code=Number(f?.code?.integerValue),url=f?.url?.stringValue,sha256=f?.sha256?.stringValue,version=f?.version?.stringValue;
    if(f?.appId?.stringValue!=='sona3'||f.mandatory?.booleanValue!==false||
      !Number.isSafeInteger(code)||code<=identity.buildNumber||code>2100000000||
      !/^https:\/\/github\.com\/drkarimelshenawy\/Sona3\/releases\/download\/[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*\.apk$/.test(url??'')||
      !/^[a-f0-9]{64}$/.test(sha256??'')||typeof version!=='string'||!version||version.length>50)return null;
    return {code,url,sha256,version};
  }
  // No developer or enrollment controls in the normal user interface.
  let automaticPending, lastAutomatic=0;
  function pairedLocally(){try{return /^[a-f0-9]{64}$/.test(JSON.parse(pilotStorage().getItem(pilotDeviceKey))?.token??'');}catch{return false;}}
  async function automaticNotifications(interactive=false){
    if(automaticPending)return automaticPending;
    if(!interactive&&Date.now()-lastAutomatic<3600000)return;
    lastAutomatic=Date.now();
    automaticPending=(async()=>{
      const registration=await import('/shared/push/installation.mjs');
      await registration.registerInstallation({platform,versionCode:identity.buildNumber});
      if(pairedLocally()){
        await enablePilotPush(interactive);
        return;
      }
      const native=global.Sona3Platform.enablePush;
      const token=native?await native(interactive):await (await getPilotPushModule()).enablePush(interactive);
      await registration.registerInstallation({platform,versionCode:identity.buildNumber,pushToken:token});
    })().catch(()=>{lastAutomatic=Date.now()-55*60*1000;}).finally(()=>{automaticPending=null;});
    return automaticPending;
  }
  function askNotificationsOnce(){
    // Web permission must be requested in a user gesture. Never reprompt after denial.
    if(platform==='web'){
      if(!global.Notification)return;
      if(global.Notification.permission==='granted'){void automaticNotifications(true);return;}
      if(global.Notification.permission!=='default')return;
      const marker='sona3:notification-permission-offered';
      try{if(global.localStorage.getItem(marker))return;}catch{return;}
      const request=()=>{
        try{global.localStorage.setItem(marker,'1');}catch{return;}
        // Start the permission request synchronously in the trusted click, before imports.
        global.Notification.requestPermission().then(p=>{if(p==='granted')void automaticNotifications(true);}).catch(()=>{});
      };
      global.document.addEventListener('click',request,{once:true,capture:true});
    }else{
      const marker='sona3:notification-permission-offered';
      let first=false;try{first=!global.localStorage.getItem(marker);if(first)global.localStorage.setItem(marker,'1');}catch{}
      void automaticNotifications(first);
    }
  }
  const releaseSdk=()=>import('/shared/appcore-v2/sdk/web/release-policy-v2.mjs');
  const localLanguage=()=>global.document?.documentElement?.lang==='en'?'en':'ar';
  let updateNoticeChecked=false;
  let dirtyWork=false;
  if(global.document)global.document.addEventListener('input',event=>{
    if(event.target?.matches?.('input,textarea,select,[contenteditable]'))dirtyWork=true;
  },true);
  async function checkUniversalUpdate({fetchImpl=global.fetch.bind(global),now=Date.now()}={}){
    const {resolveReleasePolicy}=await releaseSdk();
    const outcome=await resolveReleasePolicy(projectId,platform,identity.buildNumber,{
      fetchImpl,now,language:localLanguage(),
      capabilities:['required-update-v2',...(platform==='web'?['safe-web-activation-v2']:[])],
      unsavedChanges:platform==='web'&&dirtyWork
    });
    if(outcome.legacyFallback && platform==='android'){
      const legacy=await checkUpdate({fetchImpl});
      return legacy?{state:'optional',localAccess:true,legacyFallback:true,
        release:{versionCode:legacy.code,versionName:legacy.version,url:legacy.url,sha256:legacy.sha256,
          title:'إصدار جديد متاح',notes:'',size:null}}:{state:'unavailable',localAccess:true,legacyFallback:true};
    }
    return outcome;
  }
  async function waitingBuild(worker){
    return new Promise(resolve=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();resolve(null);},3000);
      channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.versionCode);};
      worker.postMessage({type:'SONA3_BUILD'},[channel.port2]);
    });
  }
  async function activateWeb(outcome){
    const {createSafeWebActivation}=await import('/shared/appcore-v2/sdk/web/safe-activation-v2.mjs');
    const receiptKey='sona3:web-v2-activation';
    const activation=createSafeWebActivation({projectId,currentVersion:identity.buildNumber,
      hasUnsavedWork:async()=>dirtyWork,
      prepareAssets:async marker=>{
        const registration=await global.navigator.serviceWorker?.getRegistration();
        await registration?.update();
        const worker=registration?.waiting;
        if(!worker||worker.state!=='installed'||await waitingBuild(worker)!==marker.versionCode)throw Error('Build not ready');
        return {verifiedVersion:marker.versionCode,worker};
      },
      activateAssets:async prepared=>{
        const activated=new Promise((resolve,reject)=>{
          const worker=prepared.worker;
          if(worker.state==='activated'){resolve();return;}
          const timeout=setTimeout(()=>{worker.removeEventListener('statechange',check);reject(Error('Activation timed out'));},10000);
          const check=()=>{if(worker.state==='activated'){clearTimeout(timeout);worker.removeEventListener('statechange',check);resolve();}
            else if(worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',check);reject(Error('Activation failed'));}};
          worker.addEventListener('statechange',check);
        });
        prepared.worker.postMessage({type:'SKIP_WAITING'});
        await activated;
        // Receipt is checked by the new build; opening the installer or reloading is not success.
        global.location.reload();
      },
      writeReceipt:async value=>global.sessionStorage.setItem(receiptKey,JSON.stringify(value)),
      readReceipt:async()=>JSON.parse(global.sessionStorage.getItem(receiptKey)||'null'),
      clearReceipt:async()=>global.sessionStorage.removeItem(receiptKey)});
    return activation.activate(outcome,{userConfirmed:true});
  }
  const updateReceiptKey='sona3:android-update-receipt';
  let updateBusy=false;
  function rememberUpdate(release){
    try{global.localStorage.setItem(updateReceiptKey,JSON.stringify({versionCode:release.versionCode,startedAt:Date.now()}));}catch{}
  }
  function clearUpdateReceipt(){try{global.localStorage.removeItem(updateReceiptKey);}catch{}}
  function confirmInstalledUpdate(){
    try{
      const receipt=JSON.parse(global.localStorage.getItem(updateReceiptKey)||'null');
      if(!receipt)return;
      if(receipt.versionCode===identity.buildNumber&&Date.now()-receipt.startedAt<7*86400000){
        clearUpdateReceipt();global.showToast?.('تم تحديث التطبيق بنجاح.');
      }else if(receipt.versionCode<identity.buildNumber||Date.now()-receipt.startedAt>=7*86400000)clearUpdateReceipt();
    }catch{}
  }
  function updateNotice(outcome){
    if(updateBusy)return;
    const release=outcome.release,web=platform==='web',required=outcome.state==='required-online-services';
    const en=localLanguage()==='en',t=(ar,english)=>en?english:ar;
    let notice=global.document.getElementById('sona3-smart-update');
    if(notice)notice.remove();
    notice=global.document.createElement('aside');notice.id='sona3-smart-update';
    notice.className='sona3-update-card';notice.setAttribute('role','region');notice.setAttribute('aria-label',t('تحديث التطبيق','App update'));
    const heading=global.document.createElement('strong');heading.textContent=release.title||t('إصدار جديد متاح','New app version available');
    const detail=global.document.createElement('p');
    const versions=global.document.createElement('bdi');versions.dir='ltr';versions.textContent=identity.version+' → '+release.versionName;
    detail.append(versions);if(release.size)detail.append(' · '+(release.size/1048576).toFixed(2)+' MB');
    const notes=global.document.createElement('p');notes.textContent=release.notes||release.message||'';
    const permission=global.document.createElement('small');permission.className='sona3-update-hint';permission.hidden=web;
    permission.textContent=t('قد يطلب Android السماح بالتثبيت من صُنّاع الحياة. لن يُثبّت التحديث دون موافقتك.','Android may request installation permission. Installation always requires your approval.');
    const progress=global.document.createElement('p');progress.setAttribute('aria-live','polite');progress.className='sona3-update-status';
    const meter=global.document.createElement('progress');meter.hidden=true;meter.max=100;meter.setAttribute('aria-label',t('تقدم التنزيل','Download progress'));
    const figures=global.document.createElement('p');figures.className='sona3-update-figures';figures.hidden=true;figures.dir='ltr';
    const speed=global.document.createElement('small');speed.className='sona3-update-hint';speed.hidden=true;
    const action=global.document.createElement('button');action.type='button';action.textContent=web?t('تحديث سريع للتطبيق','Quick app update'):t('تحديث الآن','Update now');
    const later=global.document.createElement('button');later.type='button';later.textContent=t('لاحقًا','Later');
    const cancel=global.document.createElement('button');cancel.type='button';cancel.textContent=t('إلغاء التنزيل','Cancel download');cancel.hidden=true;
    let sampleBytes=0,sampleTime=0,rate=0,cancelling=false;
    const clock=()=>global.performance?.now?.()??Date.now();
    function render(value){
      const {stage,downloaded,total}=value;
      const amount=(downloaded/1048576).toFixed(2);
      meter.hidden=figures.hidden=false;
      if(total>0){
        const percent=Math.min(100,Math.floor(downloaded*100/total));
        meter.value=percent;figures.textContent=percent+'% · '+amount+' / '+(total/1048576).toFixed(2)+' MB';
      }else{meter.removeAttribute('value');figures.textContent=amount+' MB';}
      if(cancelling)return;
      const labels={
        connecting:t('جارٍ الاتصال بخادم التنزيل...','Connecting to download server…'),
        retrying:t('انقطع الاتصال؛ جارٍ استئناف التنزيل أو إعادة المحاولة...','Connection interrupted; retrying or resuming…'),
        downloading:t('جارٍ تنزيل التحديث...','Downloading update…'),
        hash:t('اكتمل التنزيل؛ جارٍ التحقق من سلامة الملف SHA-256...','Download complete; verifying SHA-256…'),
        signature:t('جارٍ التحقق من الحزمة وشهادة التوقيع...','Verifying package and signing certificate…'),
        ready:t('تم التحقق؛ التحديث جاهز للتثبيت.','Verified; ready to install.'),
        installing:t('جارٍ فتح مثبت Android...','Opening Android installer…')
      };
      progress.textContent=labels[stage]||labels.downloading;
      cancel.disabled=stage==='installing';
      const now=clock();
      if(stage==='downloading'&&downloaded>sampleBytes&&now-sampleTime>=500){
        const instant=(downloaded-sampleBytes)*1000/(now-sampleTime);
        rate=rate?rate*.65+instant*.35:instant;sampleTime=now;sampleBytes=downloaded;
      }else if(stage!=='downloading'||downloaded<sampleBytes){sampleBytes=downloaded;sampleTime=now;rate=0;}
      speed.hidden=stage!=='downloading'||!(rate>0)||downloaded===total;
      if(!speed.hidden){
        const eta=total>downloaded?Math.ceil((total-downloaded)/rate):null;
        speed.textContent=(rate/1024).toFixed(0)+' KB/s'+(eta===null?'':t(' · المتبقي تقريبًا ',' · Approx. remaining ')+Math.floor(eta/60)+':'+String(eta%60).padStart(2,'0'));
      }
      if(stage==='ready'||stage==='installing')rememberUpdate(release);
    }
    cancel.onclick=async()=>{
      if(cancelling)return;cancelling=true;cancel.disabled=true;
      progress.textContent=t('جارٍ إلغاء التنزيل...','Cancelling download…');
      try{await global.Sona3Platform.cancelUpdate?.();}
      catch{cancelling=false;cancel.disabled=false;progress.textContent=t('تعذر تأكيد الإلغاء؛ انتظر نتيجة العملية.','Cancellation could not be confirmed; check the operation result.');}
    };
    action.onclick=async()=>{
      if(updateBusy)return;
      updateBusy=true;action.disabled=true;later.disabled=true;cancelling=false;sampleBytes=0;sampleTime=clock();rate=0;
      progress.textContent=t('جارٍ تحديث التطبيق...','Updating app…');
      try{
        if(web){
          const result=await activateWeb(outcome);
          if(result.state!=='activation-requested')throw Error(result.state);
        }else{
          cancel.hidden=false;cancel.disabled=false;
          render({stage:'connecting',downloaded:0,total:release.size||null});
          await global.Sona3Platform.verifyUpdate({url:release.url,sha256:release.sha256,code:release.versionCode,
            size:release.size,signerSha256:release.signerSha256},render);
          rememberUpdate(release);
          progress.textContent=t('تم فتح المثبّت؛ أكمل التثبيت ثم افتح التطبيق الجديد.','Installer opened; finish installation and reopen the app.');
        }
      }catch(error){
        if(!web)clearUpdateReceipt();
        const errors={
          cancelled:t('تم إلغاء التنزيل. يمكنك إعادة المحاولة.','Download cancelled. You can retry.'),
          install_permission_required:t('اسمح بالتثبيت من التطبيق ثم أعد المحاولة.','Allow installation from this app, then retry.'),
          network_timeout:t('انتهت مهلة الاتصال؛ أعد المحاولة.','Connection timed out. Retry.'),
          native_timeout:t('انتهت مهلة العملية؛ تحقق من الاتصال وأعد المحاولة.','Operation timed out. Check connection and retry.'),
          network_error:t('انقطع الاتصال أو تعذر التنزيل بعد المحاولات.','Download failed after retries. Check your connection.'),
          storage_full:t('مساحة التخزين غير كافية.','Not enough storage.'),
          storage_error:t('تعذر حفظ ملف التحديث.','Could not save the update file.'),
          hash_mismatch:t('فشل فحص بصمة الملف؛ لن يتم تثبيته.','File hash mismatch; installation blocked.'),
          signature_mismatch:t('الحزمة أو التوقيع غير مطابق؛ لن يتم تثبيته.','Package or signature mismatch; installation blocked.'),
          size_mismatch:t('حجم الملف غير مطابق؛ لن يتم تثبيته.','File size mismatch; installation blocked.'),
          source_unavailable:t('ملف التحديث غير متاح على الخادم.','Update file unavailable on server.'),
          invalid_source:t('مصدر التنزيل غير معتمد.','Untrusted download source.'),
          invalid_update:t('التحديث غير صالح أو توجد عملية أخرى جارية.','Invalid update or another operation is running.'),
          installer_unavailable:t('تعذر فتح مثبت Android.','Could not open Android installer.')
        };
        progress.textContent=errors[error?.code]||t('تعذر إتمام التحديث. حاول مرة أخرى.','Update failed. Try again.');
        action.textContent=t('إعادة المحاولة','Retry');
      }finally{updateBusy=false;action.disabled=false;later.disabled=false;cancel.hidden=true;speed.hidden=true;}
    };
    later.onclick=()=>{if(!updateBusy)notice.remove();};
    notice.append(heading,detail,notes,permission,progress,meter,figures,speed,action);
    if(!required)notice.append(later);
    if(!web)notice.append(cancel);
    global.document.body.prepend(notice);
  }
  async function offerUpdate(manual=false){
    if(updateBusy||(updateNoticeChecked&&!manual)||!global.document?.body)return;
    updateNoticeChecked=true;
    try{
      const outcome=await checkUniversalUpdate();
      if(['optional','required-online-services','activate-web'].includes(outcome.state)&&outcome.release){
        if(platform==='web'&&outcome.state==='activate-web'&&!dirtyWork){
          const result=await activateWeb(outcome);
          if(result.state==='activation-requested')return;
        }
        updateNotice(outcome);
      }else if(manual){
        const message=outcome.state==='unavailable'?'لا يوجد تحديث متاح حاليًا.':
          outcome.state==='deferred-unsaved-work'?'احفظ عملك قبل تحديث التطبيق.':'تعذر التحقق من وجود تحديث.';
        if(global.showToast)global.showToast(message);else global.alert(message);
      }
    }catch{if(manual)global.alert('تعذر التحقق من وجود تحديث.');}
  }
  if(global.document)global.document.addEventListener('DOMContentLoaded',()=>{
    if(platform==='android')confirmInstalledUpdate();
    if(platform==='web'){
      try{
        const key='sona3:web-v2-activation';const receipt=JSON.parse(global.sessionStorage.getItem(key)||'null');
        if(receipt){global.sessionStorage.removeItem(key);
          if(receipt.projectId===projectId&&receipt.versionCode===identity.buildNumber&&Date.now()-receipt.startedAt<86400000)
            global.showToast?.('تم تحديث التطبيق بنجاح.');
        }
      }catch{}
    }
    const developer=global.document.getElementById('sideDeveloperModeItem');
    if(developer){
      const launch=global.document.createElement('button');
      launch.type='button';launch.className='side-item';launch.textContent='التحقق من وجود تحديثات';
      launch.onclick=()=>{global.closeSidebar?.();void offerUpdate(true);};
      developer.after(launch);
    }
    void offerUpdate();
    // Native permission prompt once, Web prompt from an actual user gesture after login.
    global.document.addEventListener('sona3:session-ready',askNotificationsOnce,{once:true});
    if(global.currentUser?.id)askNotificationsOnce();
  },{once:true});
  global.Sona3AppCore = Object.freeze({
    identity, readConfig, refresh,
    registerDevice: pairPilotDevice, forgetPilotDevice,
    enablePilotPush, disablePilotPush, setPilotMetrics, sendPilotMetrics, readPilotBulletin, readPilotRelease, checkUpdate, checkUniversalUpdate,
    async reportHealth() { return {status:'pending', reason:'No anonymous telemetry ingestion protocol'}; }
  });
})(window);

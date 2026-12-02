/* Public AppCore v1 config client; no user or case information is transmitted. */
(function (global) {
  'use strict';
  const projectId = 'sona3';
  const platform = global.Sona3Platform.id;
  const identity = Object.freeze({projectId, platform, version:'6.2.18', buildNumber:62019});
  const gateway = 'https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/';
  const cacheKey = 'appcore:v1:sona3:' + platform;
  const defaults = () => ({maintenance:false, flags:{}, revision:0, source:'local'});
  function validate(value, now, pilot=false) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join(',') !== ['schemaVersion','projectId','platform','revision','expiresAt','maintenance','flags'].sort().join(',') ||
        value.schemaVersion !== 1 || value.projectId !== projectId || value.platform !== platform ||
        !Number.isSafeInteger(value.revision) || value.revision < 1 ||
        !Number.isSafeInteger(value.expiresAt) || (!(!pilot && value.expiresAt===0) && (value.expiresAt <= now || value.expiresAt > now + 86400000)) ||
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
    const endpoint=gateway+(pilot?'pilot/':'')+'apps/sona3/'+platform+'/config'+(pilot?'':'?persistent=1');
    let previous;
    let lastRevision=0;
    let remembered;
    try {
      remembered=JSON.parse(storage?.getItem(key));
      const expiry=remembered?.expiresAt;
      if (Number.isSafeInteger(expiry)) lastRevision=validate(remembered,expiry===0?now:Math.min(now,expiry-1),pilot).revision;
      if (lastRevision && (expiry===0&&!pilot||expiry>now)) previous=remembered;
    } catch (_) {}
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetchImpl(endpoint, {credentials:'omit', redirect:'error', cache:'no-store', signal:controller.signal});
      if (!response.ok) throw Error('AppCore unavailable');
      const current = validate(await response.json(), now, pilot);
      if (current.revision < lastRevision) throw Error('Stale revision');
      if (current.revision===lastRevision && remembered && ((pilot && current.expiresAt!==remembered.expiresAt) ||
          current.maintenance!==remembered.maintenance ||
          Object.keys(current.flags).length!==Object.keys(remembered.flags).length ||
          Object.entries(current.flags).some(([name,value])=>remembered.flags[name]!==value))) throw Error('Conflicting revision');
      try { storage?.setItem(key, JSON.stringify(current)); } catch (_) {}
      return {...current, source:'network'};
    } catch (_) { return previous && (!pilot&&previous.expiresAt===0||previous.expiresAt>now) ? {...previous, source:'cache'} : defaults(); }
    finally { clearTimeout(timer); }
  }
  let lastRefresh=0;
  let refreshPending;
  let expiryTimer;
  function applyConfig(config) {
    const doc=global.document;
    if (!doc?.body) return;
    let advisory=doc.getElementById('sona3-appcore-advisory');
    if (config.maintenance) {
      if (!advisory) {
        advisory=doc.createElement('aside');
        advisory.id='sona3-appcore-advisory';
        advisory.setAttribute('role','status');
        advisory.style.cssText='padding:.5rem 1rem;text-align:center;background:#fff4cf;color:#352600';
        doc.body.prepend(advisory);
      }
      advisory.textContent='تجري صيانة لبعض الخدمات. يمكنك متابعة استخدام الوظائف المتاحة.';
    } else advisory?.remove();
    clearTimeout(expiryTimer);
    if (config.expiresAt) expiryTimer=setTimeout(()=>applyConfig(defaults()),Math.max(0,config.expiresAt-Date.now()));
    global.dispatchEvent(new CustomEvent('sona3:appcore-config',{detail:{
      source:config.source,revision:config.revision,maintenance:config.maintenance
    }}));
  }
  function refresh() {
    if(refreshPending || Date.now()-lastRefresh<60*1000)return refreshPending;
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
  // Public announcements contain administrator-authored text only, never case or user data.
  let bulletinPending=false,bulletinLast=0,bulletinSeen=0;
  async function refreshPublicBulletin({read=readPilotDocument,config=readConfig,now=Date.now()}={}){
    const doc=global.document;
    if(!doc?.body||doc.hidden||bulletinPending||now-bulletinLast<60000)return;
    bulletinPending=true;bulletinLast=now;
    const id='sona3-appcore-bulletin';
    try{
      const cfg=await config();
      if(cfg.maintenance||cfg.flags?.disable_bulletins===true){doc.getElementById(id)?.remove();return}
      const f=await read('publicBulletins');
      if(!f){doc.getElementById(id)?.remove();return;}
      const title=f.title?.stringValue,body=f.body?.stringValue,revision=Number(f.revision?.integerValue);
      if(f.appId?.stringValue!=='sona3'||!Number.isSafeInteger(revision)||revision<1||revision<bulletinSeen)return;
      if(f.active?.booleanValue!==true){doc.getElementById(id)?.remove();bulletinSeen=revision;return}
      if(typeof title!=='string'||!title||title.length>100||typeof body!=='string'||!body||body.length>1000)return;
      let dismissed=0;try{dismissed=Number(global.localStorage.getItem('appcore:bulletin:sona3:dismissed'))||0}catch{}
      if(revision<=dismissed){doc.getElementById(id)?.remove();return}
      if(revision===bulletinSeen&&doc.getElementById(id))return;
      bulletinSeen=revision;doc.getElementById(id)?.remove();
      const banner=doc.createElement('aside'),heading=doc.createElement('strong'),message=doc.createElement('p'),close=doc.createElement('button');
      banner.id=id;banner.setAttribute('role','status');banner.style.cssText='position:fixed;inset:auto 12px max(12px,env(safe-area-inset-bottom));z-index:9000;max-width:480px;margin:auto;padding:16px;border:1px solid #b6c7da;border-radius:16px;background:#fff;color:#092b50;box-shadow:0 4px 18px #0002;direction:rtl;overflow-wrap:anywhere;max-height:40vh;overflow:auto';
      heading.textContent=title;message.textContent=body;message.style.whiteSpace='pre-wrap';close.type='button';close.textContent='إغلاق';close.className='btn btn-light';close.onclick=()=>{try{global.localStorage.setItem('appcore:bulletin:sona3:dismissed',String(revision))}catch{}banner.remove()};
      banner.append(heading,message,close);doc.body.append(banner);
    }catch{}finally{bulletinPending=false}
  }
  if(global.document){
    global.document.addEventListener('DOMContentLoaded',refreshPublicBulletin,{once:true});
    global.document.addEventListener('visibilitychange',refreshPublicBulletin);
    global.addEventListener('online',refreshPublicBulletin);
    global.setInterval(refreshPublicBulletin,60000);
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
  const operational=()=>import('/shared/push/universal.mjs');
  const localOperational=async()=>{await import('/shared/push/operational-state.js');return global.Sona3OperationalState;};
  function pairedLocally(){try{return /^[a-f0-9]{64}$/.test(JSON.parse(pilotStorage().getItem(pilotDeviceKey))?.token??'');}catch{return false;}}
  const opsHooks=()=>({pairedPush:pairedLocally()?enablePilotPush:undefined,disablePaired:pairedLocally()?disablePilotPush:async()=>{const native=global.Sona3Platform.disablePush;if(native)await native();else await (await getPilotPushModule()).disablePush();}});
  async function automaticNotifications(interactive=false){
    try{
      const local=await localOperational(),s=await local.initializeDefaults();
      if(s.registration||s.withdrawPending){
        const mod=await operational();
        // Ask Android once using its own permission dialog, never change an earlier denial.
        let requestPermission=interactive;
        if(platform==='android'&&s.registration&&s.broadcast&&!s.withdrawPending&&!await global.Sona3Platform.pushPermission?.()){
          if(!s.notificationPrompted){await local.markNotificationPrompted();requestPermission=true;}
        }
        await mod.reportOperational(identity,{...opsHooks(),interactive:requestPermission});
      }
      else if(pairedLocally()&&!s.withdrawPending)await enablePilotPush(interactive);
    }catch{}
  }
  function askNotificationsOnce(){
    // Browser permission must originate from an explicit gesture.
    if(platform==='web'&&global.Notification?.permission==='default'){
      global.Notification.requestPermission().then(async p=>{if(p==='granted')await automaticNotifications(true);else global.showToast?.('يمكنك السماح بالإشعارات من إعدادات المتصفح.');}).catch(()=>{});
    }else if(platform==='android')void Promise.resolve(global.Sona3Platform.enablePush?.(true)).then(()=>automaticNotifications(true)).catch(()=>{});
    else void automaticNotifications(true);
  }
  async function operationalConsentPanel(){
    const local=await localOperational(),s=await local.read();
    if(global.document.getElementById('sona3-operational-consent'))return;
    const panel=global.document.createElement('aside');panel.id='sona3-operational-consent';panel.className='sona3-update-card';panel.style.zIndex='10000';
    const title=global.document.createElement('strong');title.textContent='الإشعارات والخصوصية';
    const summary=global.document.createElement('p');summary.textContent='اختياراتك هنا اختيارية ويمكن تغييرها في أي وقت. لا تُشارك أسماء المستخدمين أو بيانات الحالات مع خدمة التحديث والإشعارات.';
    function checkbox(label,value){const row=global.document.createElement('label'),input=global.document.createElement('input');input.type='checkbox';input.checked=value;row.append(input,' '+label);row.style.display='block';row.style.margin='.6rem 0';panel.append(row);return input;}
    panel.append(title,summary);
    const privacy=global.document.createElement('details'),privacyTitle=global.document.createElement('summary'),privacyAr=global.document.createElement('p'),privacyEn=global.document.createElement('p');
    privacyTitle.textContent='بيان الخصوصية والدعم / Privacy & support';
    privacyAr.textContent="صُنّاع الحياة يستخدم Supabase لتسجيل دخول المستخدمين المخوّلين وإدارة بيانات الحالات والخدمات. قد تتضمن السجلات بيانات شخصية وطبية حساسة؛ ويجب استخدامها فقط في حدود الصلاحيات والغرض من الخدمة. أما AppCore فيستخدم معرّف تثبيت عشوائيًا والمنصة والإصدار وآخر اتصال، ورمز الإشعارات عند السماح بها. لا تُنقل بيانات الحالات أو الحسابات الشخصية إلى سجل AppCore. يمكنك تغيير اختيارات التسجيل والإشعارات هنا؛ وقد ينتظر سحب التسجيل الاتصال بالخادم. للاستفسار عن الخصوصية أو ممارسة الحقوق المنطبقة: AppCore.web@gmail.com.";
    privacyEn.lang='en';privacyEn.dir='ltr';privacyEn.textContent="Sona3 uses Supabase for authorized user sessions and case and service records, which may include sensitive personal and medical information. AppCore is separate: it uses a random installation identifier, platform, version, last contact and, when permitted, a notification token. Case information and personal accounts are not reported to the AppCore registry. Registration and notification choices can be changed here; withdrawal may require connectivity. For privacy inquiries or applicable rights: AppCore.web@gmail.com.";
    privacy.append(privacyTitle,privacyAr,privacyEn);panel.append(privacy);
    const registration=checkbox('المساعدة في إدارة إصدارات التطبيق بمعرّف عشوائي',s.registration),broadcast=checkbox('استقبال أخبار التطبيق والتنبيهات العامة',s.broadcast);
    function update(){broadcast.disabled=!registration.checked;if(!registration.checked)broadcast.checked=false;}
    registration.onchange=update;update();
    const save=global.document.createElement('button');save.type='button';save.textContent='حفظ الاختيارات';
    const status=global.document.createElement('p');status.setAttribute('role','status');
    save.onclick=async()=>{
      save.disabled=true;const value={registration:registration.checked,broadcast:broadcast.checked,metricsConsent:false};
      // Browser permission requires the actual user gesture. Ask only if explicitly opting into broadcasts.
      if(value.broadcast&&platform==='web'&&global.Notification?.permission==='default')try{await global.Notification.requestPermission();}catch{}
      try{
        const stored=await local.consent(value);
        if(platform==='android')await Promise.resolve(global.Sona3Platform.operationalConsent?.(stored.registration&&stored.metricsConsent,stored.registration&&stored.broadcast)).catch(()=>{});
        panel.remove();
        // The local choice is durable even when the network or Firebase is unavailable.
        if(stored.registration||stored.withdrawPending){const mod=await operational();const result=await mod.saveConsent(identity,value,{...opsHooks(),interactive:value.broadcast});if(result?.state==='withdrawal-pending')global.showToast?.('سحب الاشتراك على الخادم ينتظر الاتصال.');}
      }catch{global.showToast?.('تعذر إتمام حفظ أو مزامنة الاختيارات. يمكنك المحاولة مرة أخرى.');if(panel.isConnected)save.disabled=false;}
    };
    const close=global.document.createElement('button');close.type='button';close.textContent='إغلاق';close.onclick=()=>panel.remove();
    panel.append(save,close,status);global.document.body.append(panel);
  }
  function recordOperational(kind,id){return import('/shared/push/operational-state.js').then(()=>global.Sona3OperationalState.record(kind,id)).catch(()=>{});}
  const releaseSdk=()=>import('/shared/appcore-v2/sdk/web/release-policy-v2.mjs');
  const localLanguage=()=>global.document?.documentElement?.lang==='en'?'en':'ar';
  let updateNoticeChecked=false;
  const dirtyScopes=new Map();let editEpoch=0;
  const dirtyWork=()=>dirtyScopes.size>0;
  const workEpoch=scope=>dirtyScopes.get(scope)??0;
  function savedWork(scope,epoch){if(workEpoch(scope)===epoch)dirtyScopes.delete(scope);}
  if(global.document){
    const mark=event=>{
      if(!event.target?.matches?.('input,textarea,select,[contenteditable]')||event.target.closest?.('#sona3-operational-consent,#sona3-smart-update'))return;
      const scope=event.target.closest?.('#add,#editModal,#dtCreateDistributionBox,#loginScreen')?.id||'other';
      dirtyScopes.set(scope,++editEpoch);
    };
    global.document.addEventListener('input',mark,true);global.document.addEventListener('change',mark,true);
    global.document.addEventListener('sona3:session-ready',()=>dirtyScopes.delete('loginScreen'));
  }
  async function checkUniversalUpdate({fetchImpl=global.fetch.bind(global),now=Date.now(),ignoreDirty=false}={}){
    // Web distribution is intentionally outside Sona3's selected scope.
    if(platform==='web')return {state:'unavailable',localAccess:true,legacyFallback:true};
    const {resolveReleasePolicy}=await releaseSdk();
    const outcome=await resolveReleasePolicy(projectId,platform,identity.buildNumber,{
      fetchImpl,now,language:localLanguage(),
      capabilities:['required-update-v2',...(platform==='web'?['safe-web-activation-v2']:[])],
      unsavedChanges:platform==='web'&&!ignoreDirty&&dirtyWork()
    });
    if(outcome.legacyFallback && platform==='android'){
      let failed=false;
      const legacy=await checkUpdate({fetchImpl:async(...args)=>{try{const result=await fetchImpl(...args);if(!result.ok&&result.status!==404)failed=true;return result;}catch(e){failed=true;throw e;}}});
      if(failed)return {state:'unavailable',localAccess:true,legacyFallback:false};
      return legacy?{state:'optional',localAccess:true,legacyFallback:true,
        release:{versionCode:legacy.code,versionName:legacy.version,url:legacy.url,sha256:legacy.sha256,
          title:'إصدار جديد متاح',notes:'',size:null}}:{state:'unavailable',localAccess:true,legacyFallback:true};
    }
    return outcome.state==='required-online-services'?{...outcome,state:'optional'}:outcome;
  }
  async function authorizeAndroidUpdate(release,check=checkUniversalUpdate){
    const current=await check();
    if(current.distributionStopped===true)return {allowed:false,stopped:true};
    const valid=['optional','required-online-services'].includes(current.state)&&current.release?.versionCode===release.versionCode&&current.release.sha256===release.sha256&&current.release.url===release.url;
    return {allowed:!!valid,stopped:false};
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
      hasUnsavedWork:async()=>dirtyWork(),
      prepareAssets:async marker=>{
        const registration=await global.navigator.serviceWorker?.getRegistration();
        if(!registration)throw Error('Worker not available');
        await registration.update();
        let worker=registration.waiting;
        const deadline=Date.now()+15000;
        while(!worker&&Date.now()<deadline){
          if(registration.active&&await waitingBuild(registration.active)===marker.versionCode){worker=registration.active;break;}
          await new Promise(resolve=>setTimeout(resolve,200));worker=registration.waiting;
        }
        if(!worker||!['installed','activated'].includes(worker.state)||await waitingBuild(worker)!==marker.versionCode)throw Error('Build not ready');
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
        if(prepared.worker.state!=='activated')prepared.worker.postMessage({type:'SKIP_WAITING'});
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
  async function confirmInstalledUpdate(){
    try{
      const receipt=JSON.parse(global.localStorage.getItem(updateReceiptKey)||'null');
      if(!receipt)return;
      if(receipt.versionCode===identity.buildNumber&&Date.now()-receipt.startedAt<7*86400000&&await global.Sona3Platform.nativeVersion?.()===identity.buildNumber){
        void recordOperational('updatesSucceeded','android:'+identity.buildNumber).then(clearUpdateReceipt);global.showToast?.('تم تحديث التطبيق بنجاح.');
      }else if(receipt.versionCode<identity.buildNumber||Date.now()-receipt.startedAt>=7*86400000)clearUpdateReceipt();
    }catch{}
  }
  let nativeCard=null;
  const activeStages=['queued','connecting','downloading','paused','hash','signature'];
  function nativeRelease(state){
    return {versionCode:state.versionCode,versionName:state.versionName,url:state.url,sha256:state.sha256,signerSha256:state.signerSha256,size:state.size};
  }
  function updateNotice(outcome,initial=null){
    if(updateBusy)return;
    const release=outcome.release,web=platform==='web',required=outcome.state==='required-online-services';
    const en=localLanguage()==='en',t=(ar,english)=>en?english:ar;
    if(nativeCard?.release.versionCode===release.versionCode&&nativeCard.notice.isConnected){void nativeCard.refresh();return;}
    nativeCard?.dispose();nativeCard=null;
    global.document.getElementById('sona3-smart-update')?.remove();
    const notice=global.document.createElement('aside');notice.id='sona3-smart-update';notice.className='sona3-update-card';
    if(notice.dataset)notice.dataset.noticeBuild=String(outcome.release?.versionCode??'');
    notice.setAttribute('role','region');notice.setAttribute('aria-label',t('تحديث التطبيق','App update'));
    const heading=global.document.createElement('strong');heading.textContent=release.title||t('إصدار جديد متاح','New app version available');
    const detail=global.document.createElement('p'),versions=global.document.createElement('bdi');versions.dir='ltr';
    versions.textContent=identity.version+' → '+release.versionName;detail.append(versions);
    if(release.size)detail.append(' · '+(release.size/1048576).toFixed(2)+' MB');
    const message=global.document.createElement('p');message.textContent=release.message||'';
    const notes=global.document.createElement('p');notes.textContent=release.notes||'';
    const progress=global.document.createElement('p');progress.className='sona3-update-status';progress.setAttribute('aria-live','polite');
    const meter=global.document.createElement('progress');meter.max=100;meter.hidden=true;meter.setAttribute('aria-label',t('تقدم التنزيل','Download progress'));
    const figures=global.document.createElement('p');figures.className='sona3-update-figures';figures.dir='ltr';figures.hidden=true;
    const speed=global.document.createElement('small');speed.className='sona3-update-hint';speed.hidden=true;
    const action=global.document.createElement('button');action.type='button';action.textContent=t('تحديث الآن','Update now');
    const later=global.document.createElement('button');later.type='button';later.textContent=t('لاحقًا','Later');
    const cancel=global.document.createElement('button');cancel.type='button';cancel.textContent=t('إلغاء التنزيل','Cancel download');cancel.hidden=true;
    const hint=global.document.createElement('small');hint.className='sona3-update-hint';
    hint.textContent=web?'':t('يمكنك مغادرة التطبيق أثناء التنزيل والعودة إليه. سيطلب Android موافقتك قبل التثبيت.','You can leave and return during download. Android will ask before installing.');
    let lastPolicyProbe=0,timer=null,disposed=false,busy=false,reading=false,stage='idle',attempted=Boolean(initial),lastBytes=0,lastTime=0,rate=0,zeroSince=0;
    const clock=()=>Date.now();
    const dispose=()=>{disposed=true;global.clearTimeout(timer);if(nativeCard?.notice===notice)nativeCard=null;};
    const close=()=>{dispose();notice.remove();};
    function errorText(code){
      const errors={
        native_timeout:t('تعذر الحصول على حالة التنزيل من Android؛ لم نلغِ التنزيل.','Could not read Android download status; download was not cancelled.'),
        native_operation_failed:t('تعذر الاتصال بخدمة التنزيل في Android.','Could not access the Android download service.'),
        install_permission_required:t('اسمح بتثبيت التطبيقات من صُنّاع الحياة ثم اضغط تثبيت التحديث. الملف محفوظ.','Allow installation from this app, then tap Install. The file is retained.'),
        storage_full:t('مساحة التخزين غير كافية.','Not enough storage.'),storage_error:t('تعذر حفظ ملف التحديث.','Could not save update.'),
        hash_mismatch:t('بصمة الملف غير مطابقة؛ تم منع التثبيت.','File hash mismatch; installation blocked.'),
        signature_mismatch:t('الحزمة أو التوقيع غير مطابق؛ تم منع التثبيت.','Package/signature mismatch; installation blocked.'),
        size_mismatch:t('حجم الملف غير مطابق؛ تم منع التثبيت.','File size mismatch; installation blocked.'),
        invalid_update:t('بيانات التحديث غير صالحة.','Invalid update metadata.'),
        invalid_source:t('تعذر الوصول إلى مصدر التنزيل المعتمد.','Trusted source unavailable.'),
        source_forbidden:t('خادم التنزيل رفض الوصول إلى الملف.','Download access denied.'),
        source_not_found:t('ملف التحديث غير موجود على الخادم.','Update file not found.'),
        download_missing:t('لم يعد التنزيل موجودًا لدى Android.','Android download no longer exists.'),
        download_stalled:t('لم يستقبل Android أي بيانات خلال مهلة التنزيل. يمكنك إعادة المحاولة.','Android received no bytes before the download deadline. Retry.'),
        update_busy:t('يوجد تحديث آخر قيد التنزيل.','Another update is in progress.'),
        not_ready:t('لم يكتمل التحقق من الملف بعد.','File is not verified yet.'),
        distribution_stopped:t('أوقفت الإدارة توزيع هذا التحديث.','Update distribution has been stopped.'),
        policy_unconfirmed:t('تعذر تأكيد إتاحة هذا التحديث حاليًا؛ تحقق من الاتصال أو أعد فحص التحديثات.','Update availability could not be confirmed. Check your connection or check for updates again.')
      };
      return errors[code]||(/^download_error_\d+$/.test(code||'')?t('تعذر تنزيل الملف؛ رمز Android: ','Download failed; Android code: ')+code.split('_').pop():t('تعذر إتمام العملية. حاول مرة أخرى.','Operation failed. Retry.'));
    }
    function render(value){
      if(disposed)return;
      if(value.stage!=='idle'&&value.versionCode&&value.versionCode!==release.versionCode)return;
      const previous=stage;stage=value.stage;
      const downloaded=Math.max(0,Number(value.downloaded)||0),total=Number(value.total)||release.size||0;
      const active=activeStages.includes(stage);updateBusy=active;
      action.disabled=active||busy;later.disabled=active||busy;cancel.hidden=!active&&stage!=='ready';cancel.disabled=busy;
      if(stage!=='idle'){
        meter.hidden=figures.hidden=false;
        if(total>0){const percent=Math.min(100,Math.floor(downloaded*100/total));meter.value=percent;figures.textContent=percent+'% · '+(downloaded/1048576).toFixed(2)+' / '+(total/1048576).toFixed(2)+' MB';}
        else{meter.removeAttribute('value');figures.textContent=(downloaded/1048576).toFixed(2)+' MB';}
      }
      const labels={
        queued:t('في انتظار بدء التنزيل في Android...','Queued in Android…'),
        connecting:t('جارٍ الاتصال بخادم التنزيل...','Connecting to download server…'),
        downloading:t('جارٍ تنزيل التحديث...','Downloading update…'),
        paused:t('التنزيل متوقف مؤقتًا؛ سيُستأنف عند توفر الاتصال.','Download paused; Android will resume when connected.'),
        hash:t('اكتمل التنزيل؛ جارٍ فحص الملف والتوقيع...','Download complete; verifying file and signature…'),
        signature:t('جارٍ التحقق من التوقيع...','Verifying signature…'),
        ready:t('تم التحقق من التحديث. اضغط لتثبيته.','Update verified. Tap to install.'),
        failed:errorText(value.reason),idle:attempted?t('تم إيقاف التنزيل. يمكنك إعادة المحاولة.','Download stopped. You can retry.'):''
      };
      progress.textContent=labels[stage]||'';
      if(stage==='paused'&&value.reason==='paused_3')progress.textContent=t('في انتظار اتصال Wi-Fi؛ سيُستأنف التنزيل تلقائيًا.','Waiting for Wi-Fi; download will resume automatically.');
      const now=clock();
      if(stage==='connecting'&&downloaded===0){if(previous!=='connecting'||!zeroSince)zeroSince=now;if(now-zeroSince>45000)progress.textContent=t('Android ما زال يحاول الاتصال بالخادم؛ يمكنك الإلغاء أو الانتظار.','Android is still connecting; you can cancel or wait.');}else zeroSince=0;
      if(stage==='downloading'&&downloaded>lastBytes&&lastTime&&now>lastTime){const instant=(downloaded-lastBytes)*1000/(now-lastTime);rate=rate?rate*.65+instant*.35:instant;lastBytes=downloaded;lastTime=now;}
      else if(previous!==stage||downloaded<lastBytes||!lastTime){lastBytes=downloaded;lastTime=now;rate=0;}
      speed.hidden=stage!=='downloading'||!(rate>0)||downloaded===total;
      if(!speed.hidden)speed.textContent=(rate/1024).toFixed(0)+' KB/s'+(total>downloaded?' · '+Math.ceil((total-downloaded)/rate)+' s':'');
      action.textContent=stage==='ready'?t('تثبيت التحديث','Install update'):attempted?t('إعادة المحاولة','Retry'):t('تحديث الآن','Update now');
      if(stage==='failed'&&previous!=='failed')void recordOperational('updatesFailed','android:'+release.versionCode+':'+Date.now());
    }
    const schedule=()=>{global.clearTimeout(timer);if(!disposed&&activeStages.includes(stage))timer=global.setTimeout(()=>void refresh(),1000);};
    async function refresh(){
      if(web||disposed||busy||reading)return activeStages.includes(stage)||stage==="ready"||stage==="failed";
      reading=true;
      try{
        const value=await global.Sona3Platform.updateStatus();
        if(!disposed&&!busy)render(value);
        if(!disposed&&!busy&&activeStages.includes(stage)&&Date.now()-lastPolicyProbe>=30000){
          lastPolicyProbe=Date.now();
          const policy=await authorizeAndroidUpdate(release).catch(()=>null);
          if(policy?.stopped&&!disposed&&!busy){
            await global.Sona3Platform.cancelUpdate();
            render({stage:'failed',downloaded:0,total:release.size,reason:'distribution_stopped'});
            return false;
          }
        }
        return value?.stage!=="idle";
      }catch(error){
        if(!disposed&&!busy){progress.textContent=errorText(error?.code);if(!attempted){action.disabled=false;later.disabled=false;}}
        return attempted;
      }finally{
        reading=false;
        if(!disposed&&!busy){if(activeStages.includes(stage))schedule();else if(attempted&&stage==='idle'&&updateBusy)updateBusy=false;}
      }
    }
    action.onclick=async()=>{
      if(busy||updateBusy)return;
      busy=true;action.disabled=later.disabled=true;cancel.disabled=true;
      try{
        if(!web){
          const policy=await authorizeAndroidUpdate(release);
          if(!policy.allowed){
            if(policy.stopped){await global.Sona3Platform.cancelUpdate();render({stage:'failed',downloaded:0,total:release.size,reason:'distribution_stopped'});}
            else progress.textContent=errorText('policy_unconfirmed');
            return;
          }
          lastPolicyProbe=Date.now();
        }
        if(web){
          updateBusy=true;const result=await activateWeb(outcome);
          if(result.state!=='activation-requested')throw Error(result.state);
        }else if(stage==='ready'){
          await global.Sona3Platform.installUpdate();
          rememberUpdate(release);progress.textContent=t('تم فتح المثبّت؛ أكمل التثبيت.','Installer opened; finish installation.');
        }else{
          attempted=true;updateBusy=true;stage='queued';meter.value=0;meter.hidden=figures.hidden=false;cancel.hidden=false;
          progress.textContent=t('جارٍ بدء التنزيل في Android...','Starting Android download…');
          const value=await global.Sona3Platform.startUpdate({url:release.url,sha256:release.sha256,code:release.versionCode,versionName:release.versionName,size:release.size,signerSha256:release.signerSha256});
          render(value);
        }
      }catch(error){
        progress.textContent=errorText(error?.code);
        if(!web&&stage!=='ready'){stage='idle';updateBusy=false;action.textContent=t('إعادة المحاولة','Retry');}
      }finally{
        busy=false;if(web)updateBusy=false;
        action.disabled=later.disabled=activeStages.includes(stage);cancel.disabled=false;
        if(!web){if(activeStages.includes(stage))schedule();else if(stage==='idle')void refresh();}
      }
    };
    cancel.onclick=async()=>{
      if(busy)return;busy=true;cancel.disabled=true;global.clearTimeout(timer);
      try{await global.Sona3Platform.cancelUpdate();render({stage:'idle',downloaded:0,total:release.size});meter.value=0;figures.textContent='0%';}
      catch(error){progress.textContent=errorText(error?.code);}
      finally{busy=false;action.disabled=later.disabled=activeStages.includes(stage);cancel.disabled=false;schedule();}
    };
    later.onclick=()=>{if(!updateBusy&&!busy)close();};
    notice.append(heading,detail,message,notes,hint,progress,meter,figures,speed,action);
    if(!required)notice.append(later);if(!web)notice.append(cancel);
    global.document.body.prepend(notice);
    if(!web){nativeCard={notice,release,refresh,dispose};if(initial)render(initial);schedule();}
  }
  async function restoreNativeUpdate(){
    if(platform!=='android'||!global.Sona3Platform.updateStatus)return false;
    if(nativeCard?.notice.isConnected)return await nativeCard.refresh();
    try{
      const state=await global.Sona3Platform.updateStatus();
      if(state?.stage&&state.stage!=='idle'&&state.versionCode>identity.buildNumber){
        updateNotice({state:'optional',release:nativeRelease(state)},state);return true;
      }
    }catch{}
    return false;
  }
  // Manual checks always display their own progress and outcome; no toast-only or silent activation.
  async function manualUpdateCheck(check=checkUniversalUpdate,noticeTarget=0){
    const doc=global.document;
    if(!doc?.body||doc.getElementById('sona3-update-check'))return;
    const en=localLanguage()==='en',t=(ar,english)=>en?english:ar;
    const panel=doc.createElement('aside');panel.id='sona3-update-check';panel.className='sona3-update-card';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-label',t('التحقق من وجود تحديثات','Check for updates'));
    panel.style.zIndex='10001';
    const title=doc.createElement('strong');title.textContent=t('التحقق من وجود تحديثات','Check for updates');
    const current=doc.createElement('p');current.textContent=t('الإصدار الحالي: ','Current version: ')+identity.version;
    const status=doc.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const progress=doc.createElement('progress');progress.setAttribute('aria-label',t('جارٍ التحقق','Checking'));
    const retry=doc.createElement('button');retry.type='button';retry.textContent=t('إعادة المحاولة','Retry');retry.hidden=true;
    const proceed=doc.createElement('button');proceed.type='button';proceed.textContent=t('عرض التحديث','View update');proceed.hidden=true;
    const close=doc.createElement('button');close.type='button';close.textContent=t('إغلاق','Close');
    let generation=0,closed=false,outcome=null;
    const dismiss=()=>{closed=true;generation++;panel.remove();};
    close.onclick=dismiss;
    proceed.onclick=()=>{const found=outcome;dismiss();if(found)updateNotice(found);else void restoreNativeUpdate();};
    async function run(){
      const token=++generation;outcome=null;progress.hidden=false;retry.hidden=true;proceed.hidden=true;
      status.textContent=t('جارٍ التحقق من وجود تحديثات...','Checking for updates…');
      try{
        // For a notice, verify its production release before presenting even an active native download.
        const verified=noticeTarget?await check():null;
        // Existing native download must not be cancelled or superseded by a manual check.
        const active=platform==='android'&&global.Sona3Platform.updateStatus?await global.Sona3Platform.updateStatus().catch(()=>null):null;
        if(closed||token!==generation)return;
        if(active&&active.stage!=='idle'&&active.versionCode>identity.buildNumber&&active.stage!=='failed'&&(!noticeTarget||noticeBuild(verified)===active.versionCode)){
          status.textContent=t('يوجد تحديث قيد التنزيل أو جاهز للتثبيت.','An update is downloading or ready to install.');
          proceed.textContent=t('متابعة التحديث','View current update');proceed.hidden=false;return;
        }
        const result=verified??await check();
        if(closed||token!==generation)return;
        if(['optional','required-online-services','activate-web'].includes(result.state)&&result.release){
          outcome=result;status.textContent=t('إصدار جديد متاح: ','New version available: ')+result.release.versionName+(result.release.size?' · '+(result.release.size/1048576).toFixed(2)+' MB':'');
          proceed.textContent=t('عرض التحديث','View update');proceed.hidden=false;
        }else if(result.distributionStopped===true){
          status.textContent=t('أوقفت الإدارة توزيع التحديث الحالي.','Update distribution is stopped.');
        }else if(result.state==='unavailable'&&(result.release||result.legacyFallback)||result.state==='no-v2-record'){
          status.textContent=t('أنت تستخدم أحدث إصدار متاح حاليًا. لا توجد تحديثات.','You are using the latest available version. No updates found.');
        }else if(result.state==='deferred-unsaved-work'){
          status.textContent=t('يوجد تحديث، احفظ عملك أولًا ثم أعد التحقق.','An update is available. Save your work and check again.');retry.hidden=false;
        }else if(result.state==='client-update-required'){
          status.textContent=t('يوجد تحديث يتطلب إصدارًا متوافقًا من التطبيق.','An update requires a compatible app version.');retry.hidden=false;
        }else{
          status.textContent=t('تعذر التحقق من وجود تحديثات. تحقق من الاتصال ثم أعد المحاولة.','Could not check for updates. Check your connection and retry.');retry.hidden=false;
        }
      }catch{
        if(!closed&&token===generation){status.textContent=t('تعذر الاتصال بخادم التحديث. حاول مرة أخرى.','Could not reach the update server. Retry.');retry.hidden=false;}
      }finally{if(!closed&&token===generation)progress.hidden=true;}
    }
    retry.onclick=run;panel.append(title,current,status,progress,retry,proceed,close);doc.body.prepend(panel);
    await run();
  }
  // Android-only notification routing. The same fresh production resolver and existing UI
  // are used for both warm/cold launch. Legacy fallback is not eligible for a V2 notice.
  function noticeBuild(outcome){
    return !outcome?.legacyFallback&&!outcome?.distributionStopped&&['optional','required-online-services'].includes(outcome?.state)
      &&Number.isSafeInteger(outcome.release?.versionCode)&&outcome.release.versionCode>identity.buildNumber?outcome.release.versionCode:0;
  }
  async function reconcileNotice(outcome){
    if(platform!=='android')return;
    const active=noticeBuild(outcome);
    const known=active||outcome?.distributionStopped||outcome?.release||outcome?.legacyFallback;
    await global.Sona3Platform.reconcileUpdateNotice?.(known?active:-1,localLanguage()).catch(()=>{});
  }
  let handlingNotice=false,noticeAgain=false;
  async function handleUpdateNotice(resolve=checkUniversalUpdate){
    if(platform!=='android'||!global.Sona3Platform.takeUpdateNotice)return false;
    if(handlingNotice){noticeAgain=true;return true;}
    handlingNotice=true;let handled=false;
    try{
      const pending=await global.Sona3Platform.takeUpdateNotice();
      const target=pending?.versionCode;
      if(!Number.isSafeInteger(target)||target<=identity.buildNumber)return false;
      handled=true;
      const check=async()=>{
        const outcome=await resolve();
        await reconcileNotice(outcome);
        return noticeBuild(outcome)===target?outcome:{state:'unavailable',localAccess:true,legacyFallback:false,
          ...(outcome.distributionStopped?{distributionStopped:true}:outcome.release||outcome.legacyFallback?{release:{}}:{})};
      };
      if(pending.tap){
        // Recheck at tap, even if a download is already visible. Never auto-install.
        const checked=await check();
        if(!global.document.getElementById('sona3-update-check')){
          let first=true;
          await manualUpdateCheck(()=>{if(first){first=false;return Promise.resolve(checked);}return check();},target);
        }
      }else{
        const outcome=await check();
        if(noticeBuild(outcome)===target&&!updateBusy&&!global.document.getElementById('sona3-update-check')
          &&global.document.getElementById('sona3-smart-update')?.dataset?.noticeBuild!==String(target))updateNotice(outcome);
      }
      return handled;
    }catch{return handled;}
    finally{handlingNotice=false;if(noticeAgain){noticeAgain=false;void handleUpdateNotice();}}
  }
  async function offerUpdate(manual=false,showMessage=manual){
    if(global.document?.getElementById('sona3-update-check')||(updateNoticeChecked&&!manual)||!global.document?.body)return;
    if(await restoreNativeUpdate())return;
    if(updateBusy)return;
    updateNoticeChecked=true;
    try{
      const outcome=await checkUniversalUpdate();
      if(platform==='android')await reconcileNotice(outcome);
      if(['optional','required-online-services','activate-web'].includes(outcome.state)&&outcome.release){
        if(platform==='web'&&outcome.state==='activate-web'&&!dirtyWork()){
          const result=await activateWeb(outcome);
          if(result.state==='activation-requested')return;
        }
        if(platform!=='android'||global.document.getElementById('sona3-smart-update')?.dataset?.noticeBuild!==String(outcome.release.versionCode))updateNotice(outcome);
      }else {
        if(!updateBusy&&!nativeCard)global.document.getElementById('sona3-smart-update')?.remove();
        if(!showMessage)return;
        const message=outcome.state==='unavailable'?(outcome.release||outcome.legacyFallback?'لا يوجد تحديث متاح حاليًا.':'تعذر الاتصال بخادم التحديث. حاول مرة أخرى.'):
          outcome.state==='deferred-unsaved-work'?'احفظ عملك قبل تحديث التطبيق.':'تعذر التحقق من وجود تحديث.';
        if(global.showToast)global.showToast(message);else global.alert(message);
      }
    }catch{if(!updateBusy&&!nativeCard)global.document.getElementById('sona3-smart-update')?.remove();if(showMessage)global.alert('تعذر التحقق من وجود تحديث.');}
  }
  // Fresh policy only: no cached required update may block offline/local work.
  async function allowOnlineService(){
    // Selected scope: no forced updates or restriction of ordinary services.
    return true;
  }
  if(global.document)global.document.addEventListener('DOMContentLoaded',()=>{
    if(platform==='android')void confirmInstalledUpdate();
    if(platform==='web')void (async()=>{
      try{
        const key='sona3:web-v2-activation',receipt=JSON.parse(global.sessionStorage.getItem(key)||'null');
        if(!receipt)return;
        if(Date.now()-receipt.startedAt>=86400000||receipt.versionCode<identity.buildNumber){global.sessionStorage.removeItem(key);return;}
        const worker=global.navigator.serviceWorker?.controller;
        if(receipt.projectId===projectId&&receipt.versionCode===identity.buildNumber&&worker&&await waitingBuild(worker)===identity.buildNumber){
          await recordOperational('updatesSucceeded','web:'+identity.buildNumber);global.sessionStorage.removeItem(key);global.showToast?.('تم تحديث التطبيق بنجاح.');
        }
      }catch{}
    })();
    const developer=global.document.getElementById('sideDeveloperModeItem');
    if(developer){
      if(platform==='web'&&global.Notification?.permission==='default'){
        const allow=global.document.createElement('button');allow.type='button';allow.className='side-item';allow.textContent='تفعيل إشعارات المتصفح';
        allow.onclick=()=>{global.closeSidebar?.();askNotificationsOnce();};developer.after(allow);
      }
      const launch=global.document.createElement('button');
      launch.type='button';launch.className='side-item';launch.textContent='التحقق من وجود تحديثات';
      launch.onclick=()=>{global.closeSidebar?.();void manualUpdateCheck();};
      developer.after(launch);
    }
    const notificationSettings=global.document.getElementById('settings-section-notifications');
    if(notificationSettings){
      const privacy=global.document.createElement('button');privacy.type='button';privacy.className='btn';privacy.textContent='تفضيلات الإشعارات والخصوصية';
      privacy.onclick=()=>void operationalConsentPanel().catch(()=>{});
      notificationSettings.append(privacy);
      if(platform==='web'&&global.Notification){
        const allow=global.document.createElement('button');allow.type='button';allow.className='btn';allow.textContent='تفعيل إشعارات المتصفح';allow.onclick=askNotificationsOnce;
        notificationSettings.append(allow);
      }
    }
    if(platform==='android'){
      global.addEventListener('sona3-update-notice',()=>void handleUpdateNotice());
      void global.Sona3Platform.reconcileUpdateNotice?.(-1,localLanguage()).catch(()=>{});
      if(typeof MutationObserver==='function')new MutationObserver(()=>void global.Sona3Platform.reconcileUpdateNotice?.(-1,localLanguage()).catch(()=>{}))
        .observe(global.document.documentElement,{attributes:true,attributeFilter:['lang']});
      void handleUpdateNotice().then(handled=>{if(!handled)void offerUpdate();});
    }else void offerUpdate();
    void automaticNotifications(false);
    let lastPolicyCheck=Date.now();
    const refreshPolicy=()=>{if(!updateBusy&&Date.now()-lastPolicyCheck>30000){lastPolicyCheck=Date.now();void offerUpdate(true,false);}};
    global.addEventListener('online',()=>{lastPolicyCheck=0;refreshPolicy();void automaticNotifications(false);});
    global.addEventListener('offline',()=>{if(platform==='web'&&!updateBusy)global.document.getElementById('sona3-smart-update')?.remove();});
    const onReturn=()=>{if(!global.document.hidden){if(platform==='android')void handleUpdateNotice().then(handled=>{if(!handled){void restoreNativeUpdate();refreshPolicy();}});else{void restoreNativeUpdate();refreshPolicy();}void automaticNotifications(false);}};
    global.document.addEventListener('visibilitychange',onReturn);global.addEventListener('sona3-native-resume',onReturn);
    global.setInterval(()=>{if(!global.document.hidden)refreshPolicy();},60000);
  },{once:true});
  global.Sona3AppCore = Object.freeze({
    identity, readConfig, refresh, allowOnlineService, workEpoch, savedWork,
    registerDevice: pairPilotDevice, forgetPilotDevice,
    enablePilotPush, disablePilotPush, setPilotMetrics, sendPilotMetrics, readPilotBulletin, readPilotRelease, checkUpdate, checkUniversalUpdate,
    async reportHealth() { return {status:'pending', reason:'No anonymous telemetry ingestion protocol'}; }
  });
})(window);

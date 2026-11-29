/* Public AppCore v1 config client; no user or case information is transmitted. */
(function (global) {
  'use strict';
  const projectId = 'sona3';
  const platform = global.Sona3Platform.id;
  const identity = Object.freeze({projectId, platform, version: '6.2.5', buildNumber: 62006});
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
      Promise.resolve().then(()=>enablePilotPush(false)).catch(()=>{});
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
  function openPilotTools() {
    const doc=global.document;
    if(!doc?.body)return;
    if(doc.getElementById('sona3-appcore-pilot'))return;
    const panel=doc.createElement('dialog');
    panel.dir='rtl';
    panel.id='sona3-appcore-pilot';
    panel.setAttribute('aria-label','الإشعارات والتحديثات');
    panel.style.cssText='box-sizing:border-box;width:min(30rem,calc(100vw - 28px));max-width:100%;max-height:82dvh;overflow:auto;padding:18px;border:1px solid #a5bbc9;border-radius:20px;background:Canvas;color:CanvasText;box-shadow:0 16px 60px #0005;font:inherit';
    const heading=doc.createElement('h2');heading.textContent='الإشعارات والتحديثات';heading.style.cssText='margin:0 0 8px;font-size:1.25rem;color:#168296';
    const state=doc.createElement('p');state.style.cssText='font-size:.86rem;line-height:1.6;margin:0 0 12px;overflow-wrap:anywhere';
    const refreshState=()=>{let paired=false;try{paired=/^[a-f0-9]{64}$/.test(JSON.parse(pilotStorage().getItem(pilotDeviceKey))?.token??'');}catch(_){}const c=consent();state.textContent='المنصة: '+platform+' · '+(paired?'مرتبط محليًا':'غير مرتبط')+' | الإشعارات: '+(c.push?'مفعّلة محليًا':'غير مفعّلة')+' | القياسات: '+(c.metrics?'مسموح بها':'متوقفة');};
    const labels={'not-paired':'اربط جهاز الاختبار أولاً','permission-denied':'لم يتم منح إذن الإشعارات','permission-pending':'طلب الإذن قيد الانتظار','firebase-unconfigured':'إعداد Firebase غير موجود','firebase-init-failed':'تعذر تهيئة Firebase','firebase-installation-auth':'تعذر اعتماد تثبيت Firebase','fcm-authentication':'تعذر مصادقة FCM','fcm-service-unavailable':'خدمة FCM غير متاحة الآن','fcm-token-failed':'تعذر إنشاء رمز FCM','invalid-push-token':'رمز الإشعارات غير صالح','firestore-403':'رفضت Firestore تحديث الجهاز؛ تحقق من الربط أو مهلة إعادة التسجيل','firestore-404':'جهاز الاختبار غير موجود','worker-timeout':'لم يصبح عامل الإشعارات جاهزًا','worker-redundant':'تعذر تثبيت عامل الإشعارات','worker-security':'رفض المتصفح تسجيل عامل الإشعارات لأسباب أمنية','worker-registration-failed':'فشل تسجيل ملف عامل الإشعارات','worker-init-unconfirmed':'لم يؤكد عامل الإشعارات الجديد اكتمال تهيئة Firebase','unsupported':'المتصفح لا يدعم الإشعارات','install_permission_required':'اسمح بتثبيت التحديثات من صُنّاع الحياة ثم أعد فحص التحديث','installer_unavailable':'تعذر فتح مثبت Android','verification_failed':'فشل التحقق من الملف أو توقيعه'};
    const errorLabel=e=>{const code=String(e?.code??'');return labels[code]??(/^(?:messaging|installations|app)\/[a-z0-9-]{1,64}$/.test(code)?'Firebase: '+code:'تعذر إتمام العملية؛ أعد المحاولة بعد التحقق من الاتصال.');};
    const grid=doc.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:8px';
    const token=doc.createElement('input');
    token.type='password';token.autocomplete='off';token.placeholder='رمز ربط الجهاز من المسؤول';token.setAttribute('aria-label','رمز ربط الجهاز');
    token.style.cssText='box-sizing:border-box;width:100%;min-height:46px;border:1px solid #a5bbc9;border-radius:10px;padding:10px;margin-bottom:10px;background:Canvas;color:CanvasText;font:inherit;direction:ltr';
    const status=doc.createElement('p');status.setAttribute('role','status');status.style.cssText='margin:14px 0 0;padding:10px;border-radius:10px;background:color-mix(in srgb, CanvasText 7%, Canvas);overflow-wrap:anywhere;line-height:1.6';
    const button=(label,fn)=>{
      const element=doc.createElement('button');element.type='button';element.textContent=label;
      element.style.cssText='min-height:44px;min-width:0;padding:9px;border-radius:10px;border:1px solid #a5bbc9;background:Canvas;color:CanvasText;font:inherit;font-size:.86rem;cursor:pointer;overflow-wrap:anywhere';
      element.onclick=async()=>{element.disabled=true;status.textContent='جارٍ تنفيذ الطلب…';try{status.textContent=await fn()??'تم الطلب';}
        catch(error){status.textContent=errorLabel(error);}
        finally{element.disabled=false;refreshState();}};
      return element;
    };
    panel.append(heading,state,token,grid,status);refreshState();
    grid.append(button('ربط الجهاز',async()=>{
      const value=token.value.trim();token.value='';
      const result=await pairPilotDevice({token:value});return ({paired:'تم ربط الجهاز بنجاح',rejected:'رفض الربط؛ تحقق من الرمز أو مهلة التحديث',unavailable:'تعذر الاتصال بخدمة الربط',not_paired:'رمز الربط غير صالح',deferred:'الجهاز مرتبط بالفعل'})[result.status]??'تعذر تأكيد الربط';
    }),button('تفعيل الإشعارات',async()=>{await enablePilotPush(true);return 'تم تسجيل الجهاز لاستقبال الإشعارات';}),button('إيقاف الإشعارات',disablePilotPush),
    button('السماح بقياسات اختبار محدودة',async()=>{if(!global.confirm('ترسل عدادات فقط إلى AppCore مرتبطة برمز جهاز الاختبار، بدون بيانات الحالات. هل توافق؟'))return 'أُلغي الطلب';await setPilotMetrics(true);await sendPilotMetrics();}),
    button('إيقاف القياسات',()=>setPilotMetrics(false)),
    button('فحص إعدادات Pilot',async()=>{const cfg=await readConfig({pilot:true});return 'المصدر '+cfg.source+' | المراجعة '+cfg.revision+' | الصيانة '+(cfg.maintenance?'مفعلة':'متوقفة')+' | تنبيه الخدمة '+(cfg.flags.service_notice?'مفعّل':'متوقف');}),
    button('عرض إعلان Pilot',async()=>{const data=await readPilotBulletin();return data?data.title+' — '+data.body:'لا يوجد إعلان نشط';}),
    button('فحص تحديث Pilot',async()=>await readPilotRelease()?'ظهر سجل اختبار تحديث؛ لا يوجد ملف للتثبيت':'لا يوجد تحديث اختباري'),
    button('فحص تحديث التطبيق',async()=>{
      const release=await checkUpdate();
      if(!release||!global.Sona3Platform.verifyUpdate)return 'لا يوجد تحديث Android متاح';
      if(!global.confirm('تنزيل الإصدار '+release.version+' والتحقق من توقيعه؟'))return 'أُلغي الطلب';
      await global.Sona3Platform.verifyUpdate(release);
      return 'تم التحقق من الملف وفتح مثبّت Android. أكمل التثبيت بنفسك.';
    }),button('إغلاق',()=>{panel.close();}));
    const privacy=doc.createElement('p');privacy.textContent='القياسات الأساسية مرتبطة برمز جهاز الاختبار وليست مجهّلة تمامًا. لا يُرسل نص الأخطاء أو محتوى الحالات. إيقاف القياسات يمنع إرسالًا جديدًا؛ العينات السابقة محفوظة وفق سياسة AppCore.';privacy.style.cssText='font-size:.8rem;line-height:1.5';panel.insertBefore(privacy,grid);
    const onNotice=()=>{if(panel.isConnected)status.textContent='وصل إشعار AppCore اختباري';else global.removeEventListener('sona3:pilot-notification',onNotice);};
    global.addEventListener('sona3:pilot-notification',onNotice);
    panel.addEventListener('close',()=>{global.removeEventListener('sona3:pilot-notification',onNotice);panel.remove();},{once:true});
    doc.body.prepend(panel);
    panel.showModal();
  }
  let updateNoticeChecked=false;
  async function offerUpdate(){
    if(platform!=='android'||updateNoticeChecked||!global.Sona3Platform.verifyUpdate)return;
    updateNoticeChecked=true;
    try{
      const release=await checkUpdate();
      if(!release||!global.document?.body)return;
      const notice=global.document.createElement('aside');
      notice.setAttribute('role','status');
      notice.style.cssText='padding:.65rem 1rem;text-align:center;background:#e9f5f7;color:#143342';
      const label=global.document.createElement('span');label.textContent='يتوفر تحديث لصُنّاع الحياة: '+release.version+' ';
      const install=global.document.createElement('button');install.type='button';install.textContent='تنزيل وتثبيت';
      const close=global.document.createElement('button');close.type='button';close.textContent='لاحقًا';
      install.onclick=async()=>{if(!global.confirm('تنزيل التحديث والتحقق منه قبل فتح المثبّت؟'))return;install.disabled=true;try{await global.Sona3Platform.verifyUpdate(release);label.textContent='تم فتح المثبّت؛ أكمل التثبيت. ';}catch(e){label.textContent=e?.code==='install_permission_required'?'اسمح بالتثبيت من صُنّاع الحياة ثم أعد المحاولة. ':'تعذر التحقق أو فتح التحديث. ';}finally{install.disabled=false;}};
      close.onclick=()=>notice.remove();notice.append(label,install,close);global.document.body.prepend(notice);
    }catch{ /* offline or invalid release: preserve app access */ }
  }
  if(global.document)global.document.addEventListener('DOMContentLoaded',()=>{
    const developer=global.document.getElementById('sideDeveloperModeItem');
    if(developer){
      const launch=global.document.createElement('button');
      launch.type='button';launch.className='side-item';launch.textContent='الإشعارات والتحديثات';
      launch.onclick=()=>{global.closeSidebar?.();openPilotTools();};
      developer.after(launch);
    }
    void offerUpdate();
  },{once:true});
  global.Sona3AppCore = Object.freeze({
    identity, readConfig, refresh,
    registerDevice: pairPilotDevice, forgetPilotDevice,
    enablePilotPush, disablePilotPush, setPilotMetrics, sendPilotMetrics, readPilotBulletin, readPilotRelease, checkUpdate, openPilotTools,
    async reportHealth() { return {status:'pending', reason:'No anonymous telemetry ingestion protocol'}; }
  });
})(window);

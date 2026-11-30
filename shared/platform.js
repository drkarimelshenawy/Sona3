(function (global) {
  'use strict';
  const bridge = global.Sona3Native;
  const bootstrap = global.__sona3NativeStart;
  delete global.__sona3NativeStart;
  const android = Boolean(bootstrap && bridge && typeof bridge.postMessage === 'function');
  const pairingKey = 'appcore:pilot-device:sona3:android';
  let pairing = android ? bootstrap.pairing ?? null : null;
  const sessionKey = 'sona3_v067_supabase_session';
  let session = android ? bootstrap.session : null;
  let online = android ? bootstrap.online : navigator.onLine;
  let nextRequest = 0;
  const pending = new Map();

  function invoke(op, fields = {}, wait=15000, onProgress) {
    return new Promise((resolve, reject) => {
      const id = ++nextRequest;
      const update=op==='verify-update';
      const fail=code=>{
        const request=pending.get(id);if(!request)return;
        pending.delete(id);global.clearTimeout(request.timeout);global.clearTimeout(request.idle);
        const error=Error('تعذر إتمام العملية على Android');error.code=code;reject(error);
        if(update)void invoke('cancel-update').catch(()=>{});
      };
      const timeout=global.setTimeout(()=>fail('native_timeout'),wait);
      const request={resolve,reject,timeout,onProgress,idle:null,lastProgress:null};
      request.arm=()=>{if(!update)return;global.clearTimeout(request.idle);request.idle=global.setTimeout(()=>fail('download_stalled'),45000);};
      pending.set(id,request);request.arm();
      try { bridge.postMessage(JSON.stringify({id, op, ...fields})); }
      catch (error) { global.clearTimeout(timeout);global.clearTimeout(request.idle); pending.delete(id); reject(error); }
    });
  }

  if (android) {
    bridge.onmessage = event => {
      let reply;
      try { reply = JSON.parse(event.data); } catch (_) { return; }
      const request = pending.get(reply.id);
      if (!request) return;
      if(reply.progress===true){
        const stages=['connecting','retrying','downloading','hash','signature','ready','installing'];
        if(Number.isSafeInteger(reply.downloaded)&&reply.downloaded>=0&&
           (reply.total===null||Number.isSafeInteger(reply.total)&&reply.total>0&&reply.downloaded<=reply.total)){
          const stage=stages.includes(reply.stage)?reply.stage:'downloading';
          const marker=stage+':'+reply.downloaded;
          if(request.lastProgress!==marker){request.lastProgress=marker;request.arm();}
          try{request.onProgress?.({stage,downloaded:reply.downloaded,total:reply.total});}catch{}
        }
        return;
      }
      pending.delete(reply.id);
      global.clearTimeout(request.timeout);global.clearTimeout(request.idle);
      if (reply.ok) request.resolve(reply.value);
      else {const e=Error('تعذر إتمام العملية على Android');e.code=/^[a-z_-]{1,60}$/.test(reply.code??'')?reply.code:'native-operation-failed';request.reject(e);}
    };
  }

  function warnStorage() {
    const message = 'تعذر تحديث التخزين الآمن للجلسة على هذا الجهاز';
    if (typeof global.showToast === 'function') global.showToast(message, 'error');
    else global.alert(message);
  }

  const sessionStorage = Object.freeze({
    get: () => android ? session : global.localStorage.getItem(sessionKey),
    set(value) {
      if (!android) { global.localStorage.setItem(sessionKey, value); return; }
      session = value;
      invoke('session', {value}).catch(warnStorage);
    },
    remove() {
      global.localStorage.removeItem(sessionKey);
      if (!android) return;
      session = null;
      invoke('session', {value:null}).catch(warnStorage);
    }
  });

  if (android) {
    const legacy = global.localStorage.getItem(sessionKey);
    if (legacy !== null) {
      global.localStorage.removeItem(sessionKey);
      if (session === null && legacy !== 'null') sessionStorage.set(legacy);
    }
  }

  const pairingStorage = android ? Object.freeze({
    getItem: () => pairing,
    setItem(_key, value) {
      pairing = value;
      invoke('pilot-pairing', {value}).then(() => global.localStorage.removeItem(pairingKey)).catch(warnStorage);
    },
    removeItem() {
      pairing = null;
      global.localStorage.removeItem(pairingKey);
      invoke('pilot-pairing', {value:null}).catch(warnStorage);
    }
  }) : null;
  if (pairingStorage) {
    try {
      const legacyPairing = global.localStorage.getItem(pairingKey);
      if (pairing === null && /^[a-f0-9]{64}$/.test(JSON.parse(legacyPairing)?.token ?? '')) {
        pairingStorage.setItem(pairingKey, legacyPairing);
      } else {
        global.localStorage.removeItem(pairingKey);
      }
    } catch (_) { global.localStorage.removeItem(pairingKey); }
  }

  async function sendBlob(op, blob, name) {
    if (blob.size > 20 * 1024 * 1024) throw Error('حجم الملف أكبر من الحد المتاح للتصدير');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(Error('تعذر قراءة الملف'));
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.readAsDataURL(blob);
    });
    await invoke(op, {name, mime:blob.type.split(';')[0], data});
  }

  if (android) global.print = () => {
    invoke('print').catch(error => global.alert(error.message));
  };

  if (android) document.addEventListener('click', event => {
    const link = event.target.closest?.('a[download]');
    if (!link || !link.href.startsWith('blob:')) return;
    event.preventDefault();
    fetch(link.href).then(response => response.blob())
      .then(blob => sendBlob('save', blob, link.download || 'مستند'))
      .catch(error => global.alert(error.message));
  }, true);

  global.Sona3Platform = Object.freeze({
    id: android ? 'android' : 'web',
    capabilities: Object.freeze({camera:android, files:android, notifications:android, secureStorage:android}),
    sessionStorage,
    pairingStorage,
    exportBlob: android ? (blob, name) => sendBlob('save', blob, name) : null,
    shareBlob: android ? (blob, name) => sendBlob('share', blob, name) : null,
    viewPdf: android ? (blob, name) => sendBlob('pdf', blob, name) : null,
    print: async () => { if (android) await invoke('print'); else global.print(); },
    nativeVersion: android ? () => invoke("native-version") : null,
    pushPermission: android ? () => invoke("push-permission") : null,
    operationalConsent: android ? (metrics,broadcast) => invoke("operational-consent",{metrics,broadcast}) : null,
    operationalMetrics: android ? () => invoke("operational-metrics") : null,
    broadcastTopics: android ? enabled => invoke("broadcast-topics",{enabled},90000) : null,
    enablePush: android ? interactive => invoke("push-enable",{interactive:interactive===true},120000) : null,
    disablePush: android ? () => invoke("push-disable") : null,
    statePilotMetrics: android ? enabled => invoke("metrics-consent",{enabled}) : null,
    peekPilotCrashes: android ? () => invoke("metrics-peek") : null,
    ackPilotCrashes: android ? count => invoke("metrics-ack",{count}) : null,
    verifyUpdate: android ? (release,onProgress) => invoke("verify-update",release,660000,onProgress) : null,
    cancelUpdate: android ? () => invoke("cancel-update") : null,
    networkOnline: () => android ? online : navigator.onLine,
    setNetworkOnline(value) {
      if (!android || online === Boolean(value)) return;
      online = Boolean(value);
      global.dispatchEvent(new Event(online ? 'online' : 'offline'));
    },
    onNetworkChange(callback) {
      const handler = () => callback(android ? online : navigator.onLine);
      global.addEventListener('online', handler);
      global.addEventListener('offline', handler);
      return () => {
        global.removeEventListener('online', handler);
        global.removeEventListener('offline', handler);
      };
    }
  });
})(window);

// Shared page/worker storage, no user or case identity. One atomic IDB transaction per event.
(function(g){
 'use strict';
 const names=['updatesSucceeded','updatesFailed','notificationsReceived','notificationsOpened'];
 const empty=()=>({decided:false,registration:false,broadcast:false,metricsConsent:false,observed:false,counters:Object.fromEntries(names.map(k=>[k,0])),seen:{},withdrawPending:false});
 let db;
 function open(){
  if(!db)db=new Promise((resolve,reject)=>{
   const r=g.indexedDB.open('sona3-appcore-operational-v2',1);
   r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  }).catch(e=>{db=null;throw e});return db;
 }
 async function transaction(fn){
  const database=await open();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('state','readwrite'),store=tx.objectStore('state'),read=store.get('current');let result;
   read.onsuccess=()=>{try{const state=read.result||empty();result=fn(state);store.put(state,'current');}catch(e){tx.abort();reject(e)}};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage transaction aborted'));
  });
 }
 function validId(id){return typeof id==='string'&&/^[A-Za-z0-9:._%-]{1,220}$/.test(id)}
 function reduce(state,kind,id,now=Date.now()){
  if(!validId(id)||!names.includes(kind))return false;
  for(const [key,value] of Object.entries(state.seen))if(now-value.at>30*86400000)delete state.seen[key];
  const key=kind+':'+id;
  if(Object.hasOwn(state.seen,key)||Object.keys(state.seen).length>=8192)return false;
  if(kind==='notificationsOpened'&&!Object.hasOwn(state.seen,'notificationsReceived:'+id))return false;
  state.seen[key]={at:now};
  if(state.registration&&state.metricsConsent){
   if(kind==='notificationsOpened'&&state.counters.notificationsOpened>=state.counters.notificationsReceived)return true;
   state.counters[kind]=Math.min(1000000,state.counters[kind]+1);state.observed=true;
  }
  return true;
 }
 // Defaults apply only to an undecided installation; never overwrite a recorded refusal.
 function initializeDefaults(s){
   if(!s.decided&&!s.withdrawPending){s.decided=true;s.registration=true;}
   // The legacy broadcast field remains a compatibility mirror, not a user preference.
   s.broadcast=s.registration===true&&!s.withdrawPending;
   // Final selected scope: no notification/update analytics in Sona3.
   s.metricsConsent=false;s.observed=false;s.counters=empty().counters;
   return {...s,seen:undefined};
 }
 g.Sona3OperationalState=Object.freeze({
  initializeDefaults:()=>transaction(initializeDefaults),
  markNotificationPrompted:()=>transaction(s=>{s.notificationPrompted=true;}),
  defaultState:initializeDefaults,
  read:()=>transaction(s=>({...s,seen:undefined})),
  consent:value=>transaction(s=>{
   if(s.registration&&!value.registration)s.withdrawPending=true;
   s.decided=true;s.registration=value.registration===true;s.broadcast=s.registration&&!s.withdrawPending;s.metricsConsent=false;
   if(!s.metricsConsent){s.observed=false;s.counters=empty().counters;}
   return {...s,seen:undefined};
  }),
  clearWithdrawal:()=>transaction(s=>{s.withdrawPending=false}),
  record:(kind,id)=>transaction(s=>reduce(s,kind,id)),
  // A duplicate is rejected before display; receipt recorded only after showNotification resolves.
  reserve:id=>transaction(s=>{
   if(!validId(id))return false;const key='reserved:'+id,now=Date.now();
   for(const [k,v] of Object.entries(s.seen))if(now-v.at>30*86400000)delete s.seen[k];
   if(Object.hasOwn(s.seen,key)||Object.keys(s.seen).length>=8190)return false;
   s.seen[key]={at:now};return true;
  }),
  release:id=>transaction(s=>{delete s.seen['reserved:'+id]}),
  setLegacyProof:value=>transaction(s=>{s.legacyProof=value}),
  // Pure reducer is used in regression tests; does not expose authentication.
  reduce,empty
 });
})(globalThis);

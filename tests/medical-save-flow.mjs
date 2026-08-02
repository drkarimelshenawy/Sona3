import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=fs.readFileSync(path.join(root,'js/extracted/sona3-v085-medical-supabase-bridge.js'),'utf8');
const memory=new Map();
const storage={
  getItem:key=>memory.has(String(key))?memory.get(String(key)):null,
  setItem:(key,value)=>memory.set(String(key),String(value)),
  removeItem:key=>memory.delete(String(key)),
  clear:()=>memory.clear()
};
storage.setItem('sona3_v067_supabase_session',JSON.stringify({access_token:'medical-test-token',user:{id:'user-1'}}));

const events=[];
const toasts=[];
const modal={classList:{removed:[],remove(name){this.removed.push(name);}}};
const form={dataset:{}};
const values={
  medForm:form,
  medModal:modal,
  medRequestMode:{value:'independent'},
  medBeneficiaryName:{value:'مستفيد اختبار'},
  medRegion:{value:'القاهرة'},
  medAddress:{value:''},medSource:{value:''},medRelation:{value:''},medAge:{value:''},medGender:{value:''},medPhone:{value:''},medNationalId:{value:''},
  medOtherService:{value:''},medRequestNature:{value:'تنفيذ مرة واحدة'},medDiagnosis:{value:''},medSpecialty:{value:''},medPriority:{value:'عادي'},medProviderName:{value:''},medStatus:{value:'جديد'},
  medExpectedCost:{value:''},medRequestedAmount:{value:''},medApprovedAmount:{value:''},medPaidAmount:{value:''},medNotes:{value:''},medMedicalIdView:{value:''},medAttachmentType:{value:'مرفق طبي'}
};

let postedPayload=null;
let medicalListReads=0;
const savedRow={
  id:'medical-row-1',legacy_medical_id:'MED-TEST-1',linked_source_type:'case',linked_case_id:null,linked_legacy_case_id:null,linked_research_id:null,linked_research_code:null,case_name:null,
  beneficiary_region_id:'region-1',beneficiary_region_name:'القاهرة',beneficiary_address:null,source:null,beneficiary_name:'مستفيد اختبار',beneficiary_relation:null,beneficiary_age:null,beneficiary_gender:null,beneficiary_phone:null,beneficiary_national_id:null,
  service_types:['كشف طبي'],other_service_type:null,request_nature:'تنفيذ مرة واحدة',diagnosis:null,specialty:null,priority:'عادي',provider_name:null,request_status:'جديد',expected_cost:null,requested_amount:null,approved_amount:null,paid_amount:null,notes:null,
  created_by:'user-1',updated_by:'user-1',created_at:'2026-08-02T00:00:00Z',updated_at:'2026-08-02T00:00:00Z'
};

async function mockFetch(input,options={}){
  const url=String(typeof input==='string'?input:input.url||'');
  if(url.includes('/rest/v1/regions')) return new Response(JSON.stringify([{id:'region-1',name:'القاهرة'}]),{status:200,headers:{'Content-Type':'application/json'}});
  if(url.endsWith('/rest/v1/medical_requests') && options.method==='POST'){
    postedPayload=JSON.parse(options.body);
    return new Response(JSON.stringify([savedRow]),{status:201,headers:{'Content-Type':'application/json'}});
  }
  if(url.includes('/rest/v1/medical_requests?select=*')){
    medicalListReads+=1;
    throw new Error('simulated refresh failure');
  }
  if(url.includes('/rest/v1/medical_request_attachments')) return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
  return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
}

const document={
  readyState:'complete',
  getElementById:id=>values[id]||null,
  querySelectorAll:selector=>selector==='input[name="serviceTypes"]:checked'?[{value:'كشف طبي'}]:[],
  addEventListener(){},
  dispatchEvent(event){events.push(event);return true;}
};
class CustomEventPolyfill{constructor(type,init={}){this.type=type;this.detail=init.detail;}}
const window={
  SONA3_CONFIG:{supabaseUrl:'https://mock.supabase.local',supabaseAnonKey:'anon',r2WorkerUrl:'https://mock.r2',strictSupabaseOnly:true},
  currentUser:{id:'user-1',displayName:'مستخدم الاختبار'},
  SONA3_SESSION_MANAGER:{hasPermission:()=>true,getUser(){return window.currentUser;}},
  SONA3_PROFILE_RESOLVER:{resolve:async()=>({})},
  SONA3_REGION_SCOPE_V619:{filterByRegion:rows=>rows},
  SONA3_V616_MEDICAL_FILES:{getAttachments:()=>[],getFiles:()=>[],getRemovedAttachments:()=>[]},
  showToast:(message,type)=>toasts.push({message,type}),
  crypto:globalThis.crypto
};
window.window=window;
const context={window,document,localStorage:storage,fetch:mockFetch,Response,AbortController,CustomEvent:CustomEventPolyfill,console,setTimeout,clearTimeout,alert(){},confirm(){return true;},Map,Set,Promise,Date,Math,JSON,Array,Object,String,Number,Error,encodeURIComponent};
vm.createContext(context);
vm.runInContext(source,context,{filename:'sona3-v085-medical-supabase-bridge.js'});

const start=Date.now();
const saved=await window.SONA3_V085_MEDICAL.saveCurrentForm();
const elapsed=Date.now()-start;
await new Promise(resolve=>setTimeout(resolve,20));

const failures=[];
if(!saved||saved.id!=='medical-row-1') failures.push('saveCurrentForm did not return the saved row');
if(elapsed>1000) failures.push(`save waited for background refresh (${elapsed}ms)`);
if(!postedPayload) failures.push('medical request POST was not sent');
for(const key of ['expected_cost','requested_amount','approved_amount','paid_amount']){
  if(postedPayload?.[key]!==null) failures.push(`${key} must remain nullable when the form is blank`);
}
if(!events.some(event=>event.type==='sona3:medical-saved')) failures.push('medical saved event was not dispatched');
if(!modal.classList.removed.includes('open')) failures.push('medical form was not closed after confirmed save');
if(window.SONA3_V085_MEDICAL.getItems().length!==1) failures.push('saved row was not inserted into the in-memory list immediately');
if(medicalListReads<1) failures.push('background refresh was not started');
if(!toasts.some(item=>/تم حفظ الطلب الطبي/.test(item.message))) failures.push('success toast was not shown');

if(failures.length){console.error(failures.join('\n'));process.exit(1);}
console.log('PASS: Medical save resolves immediately, nullable finance fields remain null, and failed refresh does not block the form.');

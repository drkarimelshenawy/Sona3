import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repository=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const android=process.argv.includes('--android-assets');
const root=android?path.join(repository,'platform/android/app/src/main/assets/web'):repository;
const {versionName}=JSON.parse(fs.readFileSync(path.join(root,'version.json'),'utf8'));
const chromium=process.env.CHROMIUM_BIN||['/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome'].find(fs.existsSync);
if(!chromium)throw new Error('Chromium is required. Set CHROMIUM_BIN.');
const source=file=>fs.readFileSync(path.join(root,file),'utf8')+`\n//# sourceURL=${file}`;
function freePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});s.on('error',reject);});}
class CDP{
  constructor(url){this.url=url;this.id=0;this.pending=new Map();this.listeners=new Map();}
  async connect(){this.ws=new WebSocket(this.url);await new Promise((res,rej)=>{this.ws.addEventListener('open',res,{once:true});this.ws.addEventListener('error',rej,{once:true});});this.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=this.pending.get(m.id);if(!p)return;this.pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);return;}for(const fn of this.listeners.get(m.method)||[])fn(m.params||{});});}
  send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise((resolve,reject)=>this.pending.set(id,{resolve,reject}));}
  on(method,fn){const a=this.listeners.get(method)||[];a.push(fn);this.listeners.set(method,a);}
  close(){try{this.ws.close();}catch{}}
}
async function waitFor(fn,timeout=20000){const start=Date.now();while(Date.now()-start<timeout){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw new Error('Timed out waiting for Developer Center');}

const debugPort=await freePort();
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sona3-e2e-'));
const chrome=spawn(chromium,['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',`--remote-debugging-port=${debugPort}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';chrome.stderr.on('data',d=>stderr+=d);
let cdp;
try{
  let version;
  for(let i=0;i<150;i++){try{const r=await fetch(`http://127.0.0.1:${debugPort}/json/version`);if(r.ok){version=await r.json();break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  if(!version)throw new Error('Chromium DevTools did not start.');
  const targets=await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  cdp=new CDP(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await cdp.connect();
  const browserErrors=[];
  cdp.on('Runtime.exceptionThrown',p=>browserErrors.push(p.exceptionDetails?.exception?.description||p.exceptionDetails?.text||'Runtime exception'));
  cdp.on('Log.entryAdded',p=>{if(p.entry?.level==='error')browserErrors.push(p.entry.text);});
  await Promise.all([cdp.send('Runtime.enable'),cdp.send('Log.enable')]);

  const setup=`(()=>{
    const memory=new Map();
    const storage={getItem:k=>memory.has(String(k))?memory.get(String(k)):null,setItem:(k,v)=>memory.set(String(k),String(v)),removeItem:k=>memory.delete(String(k)),clear:()=>memory.clear(),key:i=>[...memory.keys()][i]||null,get length(){return memory.size;}};
    Object.defineProperty(window,'localStorage',{value:storage,configurable:true});
    Object.defineProperty(window,'sessionStorage',{value:storage,configurable:true});
    const ownerSession=JSON.stringify({access_token:'e2e-owner-token'});
    if(${android}) window.__sona3DeveloperSession=ownerSession;
    else localStorage.setItem('sona3_v067_supabase_session',ownerSession);
    window.SONA3_CONFIG={supabaseUrl:'https://mock.supabase.local',supabaseAnonKey:'anon',appVersion:'v${versionName}',r2WorkerUrl:'https://mock.r2'};
    document.documentElement.lang='ar';document.documentElement.dir='rtl';
    document.body.innerHTML='<div id="loginScreen"><button id="loginBtn"></button><button id="returnToMainBtn"></button><div id="loginError"></div></div><div id="mainApp" hidden inert><main class="tab-content active" id="systemAdminCenter" hidden inert></main></div><div id="socLoaderMask"><div id="socLoaderText"></div></div>';
    const owner={id:'owner-test'};
    const context={profile:{id:'owner-test',user_id:'owner-test',username:'E2E-Owner',display_name:'E2E Owner',role_code:'super_admin',is_active:true,deleted_at:null},permissions:{canManageSystem:true,can_manage_system:true},role_label:'مالك النظام',permission_stamp:'e2e'};
    const rows={system_settings:[{setting_key:'identity.systemName',setting_value:'E2E System',is_public:true},{setting_key:'maintenance.enabled',setting_value:'FALSE',is_public:false}],settings:[],roles:[{role_code:'super_admin',role_name:'مالك النظام',active:true,is_system_role:true,scope_type:'global',default_permissions:['canManageSystem']}],permissions:[{permission_key:'canManageSystem',description:'إدارة النظام'}],role_permissions:[{role_code:'super_admin',permission_key:'canManageSystem',allowed:true}],case_form_sections:[{id:'sec-1',section_key:'basic',title_ar:'البيانات الأساسية',is_active:true,is_system:true,sort_order:10}],case_fields:[{id:'field-1',section_id:'sec-1',field_key:'name',canonical_key:'name',storage_mode:'fixed',storage_column:'name',label_ar:'الاسم',field_type:'text',required:true,is_active:true,is_system:true,sort_order:10,options:{}}],lookup_lists:[{id:'list-1',list_key:'social_status',name_ar:'الحالة الاجتماعية',is_active:true,sort_order:10}],lookup_options:[{id:'opt-1',list_key:'social_status',option_key:'single',label_ar:'أعزب',is_active:true,is_system:true,sort_order:10,metadata:{}}],output_templates:[{id:'tpl-1',template_key:'case',name_ar:'قالب حالة',is_active:true,sort_order:10,config:{}}],output_template_fields:[{id:'out-1',template_id:'tpl-1',field_key:'name',label_ar:'الاسم',source_field:'name',is_active:true,sort_order:10,config:{}}],audit_logs:[],profiles:[{id:'owner-test'}],regions:[{id:'r1',name:'منطقة اختبار'}],cases:[{id:'c1'}],medical_requests:[{id:'m1'}]};
    const response=(data,status=200)=>Promise.resolve(new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}));
    window.fetch=(input,options)=>{const url=String(typeof input==='string'?input:input.url||'');if(url.includes('/auth/v1/user'))return response(owner);if(url.includes('/rest/v1/rpc/current_app_context'))return response(context);const marker='/rest/v1/';const pos=url.indexOf(marker);if(pos>=0){if(options?.headers?.Authorization!=='Bearer e2e-owner-token')return response({message:'Missing owner token'},401);const after=url.slice(pos+marker.length);if(!after||after.startsWith('?'))return response({paths:{'/rpc/save_role_definition_v607':{post:{}}}});const table=after.split(/[?/#]/)[0];if(table==='rpc')return response({});return response(rows[table]||[]);}return response({},404);};
    window.removeOwnerPermission=()=>{context.permissions.canManageSystem=false;context.permissions.can_manage_system=false;};
  })()`;
  const setupResult=await cdp.send('Runtime.evaluate',{expression:setup,awaitPromise:true});
  if(setupResult.exceptionDetails) throw new Error('Setup failed: '+(setupResult.exceptionDetails.exception?.description||setupResult.exceptionDetails.text));
  for(const file of ['developer-center/js/extracted/developer-center/standalone-soc.js','developer-center/js/extracted/developer-center/admin/system-operation-center-rebuild.js','developer-center/js/extracted/inline-script-006.js']){
    const r=await cdp.send('Runtime.evaluate',{expression:source(file),awaitPromise:true});
    if(r.exceptionDetails)throw new Error(`Script failed: ${file}`);
  }
  const cssText=fs.readFileSync(path.join(root,'css/release/sona3-v619-release.css'),'utf8');
  await cdp.send('Runtime.evaluate',{expression:`(()=>{const style=document.createElement('style');style.id='e2eReleaseCss';style.textContent=${JSON.stringify(cssText)};document.head.appendChild(style);})()`});
  await cdp.send('Runtime.evaluate',{expression:'enterDeveloperCenter()',awaitPromise:true});
  try{
    await waitFor(async()=>{const r=await cdp.send('Runtime.evaluate',{expression:'Boolean(window.__SONA3_DEV_OWNER_VERIFIED__&&window.SOC&&document.querySelectorAll(".soc2-nav-btn").length===8)',returnByValue:true});return r.result.value;});
  }catch(error){
    const d=await cdp.send('Runtime.evaluate',{expression:'({verified:window.__SONA3_DEV_OWNER_VERIFIED__,hasSOC:Boolean(window.SOC),hasEnter:typeof enterDeveloperCenter,hasFetch:typeof fetch,loginError:document.getElementById("loginError")?.textContent,body:document.body.innerText.slice(0,1000),currentUser:window.currentUser,context:window.__SONA3_DEV_CONTEXT__})',returnByValue:true});
    throw new Error(error.message+'\n'+JSON.stringify({diag:d.result.value,browserErrors,stderr},null,2));
  }

  const expression=`(async()=>{const sleep=ms=>new Promise(r=>setTimeout(r,ms));const keys=['caseForm','lookups','roles','identity','security','outputs','health','adminTools'];const results=[];for(const key of keys){const nav=document.querySelector('.soc2-nav-btn[data-section="'+key+'"]');if(!nav){results.push({key,ok:false,error:'missing nav'});continue;}nav.click();await sleep(200);const mount=document.getElementById('soc2SectionMount');const error=mount&&mount.querySelector('.soc2-error');const safe=[...(mount?.querySelectorAll('.soc2-actions button')||[])].find(b=>/تحديث|إعادة الفحص/.test(b.textContent));if(safe){safe.click();await sleep(220);}results.push({key,ok:!!mount&&!error&&mount.textContent.trim().length>0,error:error?.textContent||''});}const body=document.body.textContent;const forbidden=['استكمال القوائم الافتراضية','استكمال الأدوار الافتراضية','استعادة الافتراضي','استكمال القوالب الافتراضية'].filter(x=>body.includes(x));const panel=document.createElement('div');panel.id='sidePanel';panel.innerHTML='<button class="side-close"></button><button class="sidebar-dark-toggle"></button>';document.body.appendChild(panel);const closeStyle=getComputedStyle(panel.querySelector('.side-close'));const darkStyle=getComputedStyle(panel.querySelector('.sidebar-dark-toggle'));const closeLeft=parseFloat(closeStyle.left),darkLeft=parseFloat(darkStyle.left),closeWidth=parseFloat(closeStyle.width);const controlSpacing=Number.isFinite(closeLeft)&&Number.isFinite(darkLeft)&&Number.isFinite(closeWidth)&&closeLeft+closeWidth<=darkLeft;panel.remove();return {results,forbidden,controlSpacing,navCount:document.querySelectorAll('.soc2-nav-btn').length,verified:window.__SONA3_DEV_OWNER_VERIFIED__===true};})()`;
  const evaluated=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  const result=evaluated.result.value;const failed=result.results.filter(x=>!x.ok);
  if(!result.verified||result.navCount!==8||!result.controlSpacing||failed.length||result.forbidden.length||browserErrors.length)throw new Error(JSON.stringify({result,browserErrors},null,2));
  const sessionCheck=await cdp.send('Runtime.evaluate',{expression:`(async()=>{
    if (window.__sona3DeveloperSession !== undefined) throw Error('Unconsumed Android bootstrap');
    const key='sona3_v067_supabase_session';
    if (${android} && localStorage.getItem(key)!==null) throw Error('Android owner session stored in localStorage');
    clearSocSession();
    if (getSession()?.access_token!=='e2e-owner-token') throw Error('Leaving Developer Center cleared the app session');
    removeOwnerPermission();
    if(await enterDeveloperCenter() || !document.getElementById('mainApp').hidden) throw Error('Unprivileged session entered Developer Center');
    return true;
  })()`,awaitPromise:true,returnByValue:true});
  if(!sessionCheck.result.value)throw new Error(sessionCheck.exceptionDetails?.exception?.description||'Developer Center session check failed');
  console.log(`PASS: Developer Center ${android?'packaged Android assets and native-session fixture':'Web session'} — ${result.navCount}/8 sections, safe controls, retained session and denied access without owner permission.`);
}finally{
  cdp?.close();chrome.kill('SIGTERM');await new Promise(resolve=>{const t=setTimeout(resolve,1500);chrome.once('exit',()=>{clearTimeout(t);resolve();});});
  for(let i=0;i<5;i++){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});break;}catch{await new Promise(r=>setTimeout(r,200));}}
}

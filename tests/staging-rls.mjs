const URL_BASE=String(process.env.SONA3_STAGING_URL||'').replace(/\/$/,'');
const ANON=process.env.SONA3_STAGING_ANON_KEY||'';
const ACCOUNTS_JSON=process.env.SONA3_STAGING_ACCOUNTS_JSON||'';
const ALLOW=process.env.SONA3_STAGING_ALLOW_WRITE_TESTS==='true';
if(!URL_BASE||!ANON||!ACCOUNTS_JSON){
  console.error('Missing SONA3_STAGING_URL, SONA3_STAGING_ANON_KEY or SONA3_STAGING_ACCOUNTS_JSON.');
  process.exit(2);
}
if(!ALLOW){console.error('Set SONA3_STAGING_ALLOW_WRITE_TESTS=true only for a disposable non-production Staging project.');process.exit(2);}
if(!/staging|localhost|127\.0\.0\.1/i.test(URL_BASE) && process.env.SONA3_STAGING_CONFIRM!=='I_UNDERSTAND_NON_PRODUCTION'){
  console.error('Staging URL is not clearly non-production. Set SONA3_STAGING_CONFIRM=I_UNDERSTAND_NON_PRODUCTION to confirm.');process.exit(2);
}
const accounts=JSON.parse(ACCOUNTS_JSON);
const TABLE=process.env.SONA3_STAGING_TEST_TABLE||'system_settings';
const KEY=process.env.SONA3_STAGING_TEST_KEY_COLUMN||'setting_key';
const VALUE=process.env.SONA3_STAGING_TEST_VALUE_COLUMN||'setting_value';
const readTables=['profiles','regions','cases','medical_requests','case_form_sections','case_fields','lookup_lists','lookup_options','roles','permissions','role_permissions','system_settings','settings','output_templates','output_template_fields','audit_logs'];
function headers(token,extra={}){return {apikey:ANON,Authorization:`Bearer ${token||ANON}`,'Content-Type':'application/json',...extra};}
async function auth(account){
  const r=await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`,{method:'POST',headers:headers(null),body:JSON.stringify({email:account.email,password:account.password})});
  const data=await r.json();if(!r.ok)throw new Error(`Auth failed for ${account.role||account.email}: ${data.message||r.status}`);return data.access_token;
}
async function request(token,path,options={}){const r=await fetch(`${URL_BASE}/rest/v1/${path}`,{...options,headers:headers(token,options.headers||{})});const text=await r.text();let data;try{data=text?JSON.parse(text):null;}catch{data=text;}return {ok:r.ok,status:r.status,data};}
const sessions={};for(const account of accounts){sessions[account.role]=await auth(account);}
let failures=[];
for(const account of accounts){
  const token=sessions[account.role];
  const expected=account.expect||{};
  for(const table of expected.readTables||readTables){const r=await request(token,`${table}?select=*&limit=1`);if(!r.ok)failures.push(`${account.role}: expected read ${table}, got ${r.status}`);}
  for(const table of expected.denyReadTables||[]){const r=await request(token,`${table}?select=*&limit=1`);if(r.ok)failures.push(`${account.role}: expected RLS deny read ${table}`);}
}
const owner=accounts.find(x=>x.role==='owner'||x.role==='super_admin');
if(!owner)failures.push('Owner/super_admin account is required for CRUD rollback test.');
else{
  const ownerToken=sessions[owner.role];const testKey=`sona3.e2e.${Date.now()}`;
  const body={[KEY]:testKey,[VALUE]:'created'};
  let r=await request(ownerToken,`${TABLE}`,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
  if(!r.ok)failures.push(`owner create failed: ${r.status}`);
  r=await request(ownerToken,`${TABLE}?${KEY}=eq.${encodeURIComponent(testKey)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({[VALUE]:'updated'})});
  if(!r.ok)failures.push(`owner update failed: ${r.status}`);
  r=await request(ownerToken,`${TABLE}?${KEY}=eq.${encodeURIComponent(testKey)}`,{method:'GET'});
  if(!r.ok||!Array.isArray(r.data)||String(r.data[0]?.[VALUE])!=='updated')failures.push('owner update verification failed');
  for(const account of accounts.filter(x=>x!==owner&&x.expect?.denyWriteSystemSettings)){
    const deniedKey=`${testKey}.${account.role}`;
    const attempt=await request(sessions[account.role],`${TABLE}`,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({[KEY]:deniedKey,[VALUE]:'denied-test'})});
    if(attempt.ok){failures.push(`${account.role}: RLS unexpectedly allowed write to ${TABLE}`);await request(ownerToken,`${TABLE}?${KEY}=eq.${encodeURIComponent(deniedKey)}`,{method:'DELETE'});}
  }
  r=await request(ownerToken,`${TABLE}?${KEY}=eq.${encodeURIComponent(testKey)}`,{method:'DELETE'});
  if(!r.ok)failures.push(`owner rollback delete failed: ${r.status}`);
  r=await request(ownerToken,`${TABLE}?${KEY}=eq.${encodeURIComponent(testKey)}`,{method:'GET'});
  if(!r.ok||!Array.isArray(r.data)||r.data.length)failures.push('rollback verification failed');
}
if(failures.length){console.error(failures.join('\n'));process.exit(1);}console.log(`PASS: Staging CRUD rollback and RLS matrix for ${accounts.length} roles.`);

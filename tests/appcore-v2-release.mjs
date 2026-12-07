import assert from 'node:assert/strict';
import {resolveReleasePolicy} from '../shared/appcore-v2/sdk/web/release-policy-v2.mjs';

const now=1800000000000;
const sha='a'.repeat(64);
const release={schemaVersion:2,projectId:'sona3',platform:'android',channel:'production',state:'published',
  mode:'deadline',minimumVersion:62000,availableAt:now-1000,mandatoryAt:now+1000,stopped:false,
  versionCode:62008,versionName:'6.2.7',url:'https://github.com/drkarimelshenawy/Sona3/releases/download/v6.2.7/signed.apk',
  size:1024,sha256:sha,signerSha256:sha,titleAr:'إصدار جديد متاح',messageAr:'تحسينات'};
const fields=Object.fromEntries(Object.entries(release).map(([key,value])=>[key,
  typeof value==='boolean'?{booleanValue:value}:typeof value==='number'?{integerValue:String(value)}:{stringValue:value}]));
const get=body=>async(url)=>{
  assert.match(url,/simpleReleases\/sona3_android_production$/);
  return {ok:true,status:200,json:async()=>({fields:body})};
};
const options={now,capabilities:['required-update-v2']};
const optional=await resolveReleasePolicy('sona3','android',62007,{...options,fetchImpl:get(fields)});
assert.equal(optional.state,'optional');
assert.equal(optional.release.versionCode,62008);
assert.equal(optional.release.size,1024);
const newerCode=await resolveReleasePolicy('sona3','android',62019,{...options,fetchImpl:get({...fields,
  mode:{stringValue:'optional'},versionCode:{integerValue:'62020'},versionName:{stringValue:'6.2.2'},
  url:{stringValue:'https://github.com/drkarimelshenawy/Sona3/releases/download/v6.2.2-vc62020/Sona3-6.2.2-vc62020-signed.apk'}
})});
assert.equal(newerCode.state,'optional');
assert.equal(newerCode.release.versionName,'6.2.2');
const required=await resolveReleasePolicy('sona3','android',62007,{...options,now:now+2000,fetchImpl:get(fields)});
assert.equal(required.state,'required-online-services');
assert.equal(required.localAccess,true);
const stopped=await resolveReleasePolicy('sona3','android',62007,{...options,fetchImpl:get({...fields,stopped:{booleanValue:true}})});
assert.equal(stopped.state,'unavailable');assert.equal(stopped.legacyFallback,false);assert.equal(stopped.distributionStopped,true);assert.equal(optional.distributionStopped,false);
const offline=await resolveReleasePolicy('sona3','android',62007,{...options,fetchImpl:async()=>{throw Error('offline')}});
assert.equal(offline.state,'unavailable');assert.equal(offline.legacyFallback,false);
const missing=await resolveReleasePolicy('sona3','android',62007,{...options,fetchImpl:async()=>({status:404})});
assert.equal(missing.legacyFallback,true);
const future=await resolveReleasePolicy('sona3','android',62007,{...options,fetchImpl:get({...fields,availableAt:{integerValue:String(now+2000)}})});
assert.equal(future.state,'unavailable');assert.equal(future.legacyFallback,false);
const web=await resolveReleasePolicy('sona3','web',62000,{...options,unsavedChanges:true,fetchImpl:async()=>({ok:true,status:200,json:async()=>({fields:{...fields,
  platform:{stringValue:'web'},versionCode:{integerValue:'62001'},url:{stringValue:'https://sona3.pages.dev/version.json'},mode:{stringValue:'silent'}
}})})});
assert.equal(web.state,'deferred-unsaved-work');
console.log('PASS V2 schedule, stopped, offline, V1 fallback, local access, and unsaved Web work');

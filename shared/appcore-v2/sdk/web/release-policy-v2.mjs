import {normalizePresentation,localizedPresentation} from '../../dashboard/release-presentation.mjs';
import {validAsset,shaPattern} from '../../dashboard/apk-trust.mjs';
import {releaseSources} from '../../dashboard/release-sources.mjs';
import {evaluateUpdate,validatePolicy} from '../../dashboard/update-policy-v2.mjs';

const projects={exmore:['android'],altabloh:['android','web'],sona3:['android','web']};
const endpoint='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/simpleReleases/';

export async function resolveReleasePolicy(projectId,platform,currentVersion,{capabilities=[],unsavedChanges=false,fetchImpl=fetch,now=Date.now(),language='ar'}={}){
  if(!Object.hasOwn(projects,projectId)||!projects[projectId].includes(platform))throw Error('Unsupported release target');
  try{
    const key=projectId+'_'+platform+'_production';
    const r=await fetchImpl(endpoint+key,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(r.status===404)return {state:'no-v2-record',localAccess:true,legacyFallback:true};
    if(!r.ok)return {state:'unavailable',localAccess:true,legacyFallback:false};
    const d=(await r.json()).fields;
    const string=key=>d[key]?.stringValue;
    const int=key=>Number(d[key]?.integerValue);
    if(int('schemaVersion')!==2||string('projectId')!==projectId||string('platform')!==platform||
       string('channel')!=='production'||string('state')!=='published')throw Error('Invalid release record');
    const policy=validatePolicy({mode:string('mode'),minimumVersion:int('minimumVersion'),availableAt:int('availableAt'),
      mandatoryAt:int('mandatoryAt'),stopped:d.stopped?.booleanValue},platform);
    const versionCode=int('versionCode'),versionName=string('versionName');
    if(!versionName||!Number.isSafeInteger(versionCode)||versionCode<1||policy.minimumVersion>versionCode)throw Error('Invalid release version');
    if(platform==='android'&&(!validAsset(projectId,string('url'),int('size'),string('sha256'))||!shaPattern.test(string('signerSha256')||'')))throw Error('Invalid APK release');
    if(platform==='web'&&string('url')!==releaseSources[projectId].web+'/version.json')throw Error('Invalid web origin');
    const outcome=evaluateUpdate({policy,platform,currentVersion,newVersion:versionCode,capabilities,unsavedChanges,now});
    const presentation=normalizePresentation(Object.fromEntries(['titleAr','titleEn','messageAr','messageEn','notesEn'].map(k=>[k,string(k)||''])));
    const localized=localizedPresentation({...presentation,notes:string('notes')||''},language);
    return {...outcome,distributionStopped:policy.stopped===true,legacyFallback:false,release:{versionCode,versionName,notes:localized.notes,title:localized.title,message:localized.message,presentation,url:string('url'),
      sha256:string('sha256'),signerSha256:string('signerSha256'),size:int('size')}};
  }catch{
    return {state:'unavailable',localAccess:true,legacyFallback:false};
  }
}

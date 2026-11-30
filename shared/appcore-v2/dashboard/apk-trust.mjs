import {releaseSources} from './release-sources.mjs';
export const shaPattern=/^[a-f0-9]{64}$/;
export function apkKey(project,sha){if(!Object.hasOwn(releaseSources,project)||!shaPattern.test(sha))throw Error('Invalid APK identity');return project+'_'+sha;}
export const uploadLimit=90*1024*1024;
export function centralAsset(project,sha){
 apkKey(project,sha);
 return {tag:'appcore-'+project+'-'+sha,name:'signed.apk',url:'https://github.com/drkarimelshenawy/AppCore/releases/download/appcore-'+project+'-'+sha+'/signed.apk'};
}
export function isCentralAsset(project,url,sha){return !!releaseSources[project]&&shaPattern.test(sha)&&url===centralAsset(project,sha).url;}
export function validAsset(project,url,size,sha){
 const source=releaseSources[project];
 if(!source||!shaPattern.test(sha)||!Number.isSafeInteger(size)||size<1||size>100*1024*1024||typeof url!=='string')return false;
 if(isCentralAsset(project,url,sha))return size<=uploadLimit;
 const prefix='https://github.com/drkarimelshenawy/'+source.repo+'/releases/download/';
 return url.startsWith(prefix)&&/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/.test(url.slice(prefix.length))&&!url.slice(prefix.length).split('/').some(x=>x==='.'||x==='..');
}
export function candidateFromRecord(project,sha,record){
 if(!record||record.projectId!==project||record.sha256!==sha||record.applicationId!==releaseSources[project]?.package||record.verification!=='verified'||!validAsset(project,record.url,record.size,sha)||!shaPattern.test(record.signerSha256)||!Number.isSafeInteger(record.versionCode)||record.versionCode<1||record.versionCode>2100000000||typeof record.versionName!=='string'||!record.versionName||record.versionName.length>50)throw Error('Verified release is required');
 return record;
}

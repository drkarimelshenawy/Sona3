// General notifications only. No arbitrary topic names or sensitive payloads.
const supported={exmore:['android'],altabloh:['android','web'],sona3:['android','web']};
export function broadcastPlatforms(project,platform){
 const all=supported[project];if(!Object.hasOwn(supported,project)||!all||platform!=='all'&&!all.includes(platform))throw Error('Unsupported broadcast scope');
 return platform==='all'?[...all]:[platform];
}
export function broadcastTarget(project,platform,audience,versionCode=0){
 const platforms=broadcastPlatforms(project,platform);
 if(!['all','version'].includes(audience)||!Number.isSafeInteger(versionCode)||versionCode<0||versionCode>2100000000||audience==='version'&&versionCode<1||audience==='all'&&versionCode!==0)throw Error('Invalid broadcast audience');
 return {collection:'simpleBroadcastJobs',capabilities:platforms.map(k=>project+'_'+k),job:{projectId:project,platform,audience,versionCode},target:audience==='all'?'all-users':'version-'+versionCode};
}
export function supportsBroadcast(record,audience){
 return record?.state==='verified'&&record.broadcastV2===true&&(audience!=='version'||record.versionTargetingV2===true);
}
export function providerTarget(project,platform,audience,versionCode){
 const b=broadcastTarget(project,platform,audience,versionCode);
 if(platform!=='android')throw Error('Web broadcasts use consented installation tokens, not topics');
 const topics=b.capabilities.map(key=>'appcore_v2_'+key+(audience==='version'?'_v'+versionCode:'_all'));
 return topics.length===1?{topic:topics[0]}:{condition:topics.map(t=>"'"+t+"' in topics").join(' || ')};
}

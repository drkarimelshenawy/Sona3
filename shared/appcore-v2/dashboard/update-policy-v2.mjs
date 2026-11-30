// Additive policy evaluation. Existing v1 records remain untouched.
export function validatePolicy(p,platform){
 if(!p||!['android','web'].includes(platform)||!['optional','required','deadline','scheduled','silent'].includes(p.mode))throw Error('Invalid policy');
 if(platform==='android'&&p.mode==='silent')throw Error('Silent Android installation forbidden');
 for(const key of ['availableAt','mandatoryAt'])if(p[key]!=null&&(!Number.isSafeInteger(p[key])||p[key]<0))throw Error('Invalid schedule');
 if(p.mode==='scheduled'&&!p.availableAt)throw Error('Availability date required');
 if(p.mode==='deadline'&&(!p.mandatoryAt||p.mandatoryAt<=(p.availableAt||0)))throw Error('Invalid deadline');
 if(!Number.isSafeInteger(p.minimumVersion)||p.minimumVersion<0)throw Error('Invalid minimum version');
 if(typeof p.stopped!=='boolean')throw Error('Invalid distribution state');
 return {...p};
}
export function evaluateUpdate({policy,platform,currentVersion,newVersion,capabilities=[],now=Date.now(),unsavedChanges=false}){
 const p=validatePolicy(policy,platform);
 if(!Number.isSafeInteger(currentVersion)||!Number.isSafeInteger(newVersion)||newVersion<=currentVersion||p.stopped||(p.availableAt&&now<p.availableAt))return {state:'unavailable',localAccess:true};
 const required=p.mode==='required'||p.mode==='deadline'&&now>=p.mandatoryAt||currentVersion<p.minimumVersion;
 if(required&&!capabilities.includes('required-update-v2'))return {state:'client-update-required',localAccess:true};
 if(platform==='web'&&unsavedChanges)return {state:'deferred-unsaved-work',localAccess:true};
 if(platform==='web'&&p.mode==='silent'&&!capabilities.includes('safe-web-activation-v2'))return {state:'client-update-required',localAccess:true};
 return {state:required?'required-online-services':p.mode==='silent'?'activate-web':'optional',localAccess:true};
}

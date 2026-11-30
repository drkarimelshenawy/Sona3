import {verifyWebMarker,releaseSources} from '../../dashboard/release-sources.mjs';
const eligible=new Set(['optional','activate-web','required-online-services']);
export const webUpdateLabels=Object.freeze({
 ar:{action:'تحديث سريع للتطبيق',progress:'جارٍ تحديث التطبيق...',success:'تم تحديث التطبيق بنجاح',failure:'تعذر التحديث، حاول مرة أخرى',required:'يلزم تحديث التطبيق للمتابعة'},
 en:{action:'Quick app update',progress:'Updating app…',success:'App updated successfully',failure:'Update failed; try again',required:'Update required to continue'}
});
export function createSafeWebActivation({projectId,currentVersion,hasUnsavedWork,prepareAssets,activateAssets,writeReceipt,readReceipt,clearReceipt,fetchImpl=fetch,clock=()=>Date.now()}){
 if(!releaseSources[projectId]?.web||!Number.isSafeInteger(currentVersion)||currentVersion<1||[hasUnsavedWork,prepareAssets,activateAssets,writeReceipt,readReceipt,clearReceipt].some(f=>typeof f!=='function'))throw Error('Missing app integration hooks');
 let running=false;
 return {
  async activate(outcome,{userConfirmed=false}={}){
   if(running||!eligible.has(outcome?.state))return {state:'unavailable',localAccess:true};
   if(outcome.state!=='activate-web'&&userConfirmed!==true)return {state:'confirmation-required',localAccess:true};
   if(await hasUnsavedWork())return {state:'deferred-unsaved-work',localAccess:true};
   const expected=outcome.release?.versionCode;
   if(!Number.isSafeInteger(expected)||expected<=currentVersion||outcome.release.url!==releaseSources[projectId].web+'/version.json')return {state:'unavailable',localAccess:true};
   running=true;
   try{
    const verified=await verifyWebMarker(projectId,fetchImpl);
    if(verified.versionCode!==expected)throw Error('Web release changed');
    const prepared=await prepareAssets(verified);
    if(prepared?.verifiedVersion!==expected)throw Error('Assets not verified');
    if(await hasUnsavedWork())return {state:'deferred-unsaved-work',localAccess:true};
    await writeReceipt({projectId,versionCode:expected,startedAt:clock()});
    // App-specific service worker hook must not clear local storage or user data.
    await activateAssets(prepared);
    return {state:'activation-requested',localAccess:true};
   }catch{await clearReceipt().catch(()=>{});return {state:'activation-failed',localAccess:true}}
   finally{running=false}
  },
  async confirmCurrentBuild(){
   const receipt=await readReceipt();if(!receipt||receipt.projectId!==projectId)return {state:'no-pending-update'};
   await clearReceipt();
   if(!Number.isSafeInteger(receipt.startedAt)||clock()-receipt.startedAt>86400000||receipt.versionCode!==currentVersion)return {state:'activation-unconfirmed'};
   return {state:'updated',versionCode:currentVersion};
  }
 };
}

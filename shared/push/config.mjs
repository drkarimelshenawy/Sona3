import value from '../../config/appcore-push.mjs';
export function readInstallationConfig(){
 const {projectId,appId,messagingSenderId,apiKey,vapidKey}=value??{};
 if(projectId!=='appcore-2026'||!/^1:316863421809:web:[a-f0-9]+$/.test(appId??'')||
  messagingSenderId!=='316863421809'||!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey??''))throw Error('Sona3 installation is unconfigured');
 return {options:{projectId,appId,messagingSenderId,apiKey},vapidKey};
}
export function readPushConfig(){
 const result=readInstallationConfig();
 if(!/^[A-Za-z0-9_-]{87}$/.test(result.vapidKey??''))throw Error('Sona3 messaging is unconfigured');
 return result;
}

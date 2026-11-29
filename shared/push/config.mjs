import value from '../../config/appcore-push.mjs';
export function readPushConfig(){
 const {projectId,appId,messagingSenderId,apiKey,vapidKey}=value??{};
 if(projectId!=='appcore-2026'||!/^1:316863421809:web:[a-f0-9]+$/.test(appId??'')||
  messagingSenderId!=='316863421809'||!/^AIza[A-Za-z0-9_-]{35}$/.test(apiKey??'')||
  !/^[A-Za-z0-9_-]{87}$/.test(vapidKey??''))throw Error('Sona3 pilot messaging is unconfigured');
 return {options:{projectId,appId,messagingSenderId,apiKey},vapidKey};
}

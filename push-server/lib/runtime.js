import {randomBytes} from 'node:crypto';
import {getStore} from '@netlify/blobs';
import webpush from 'web-push';
import {createService} from './service.js';
import {productionKeys,productionEnrollment} from './keys.js';
export async function service(context){
 if(context?.deploy?.context!=='production')throw new Error('Push backend is production-only.');
 const keyStore=getStore({name:'checklist-push-keys-production',consistency:'strong'});
 const keys=await productionKeys({context:context.deploy.context,store:keyStore,generate:()=>webpush.generateVAPIDKeys()});
 const ownerStore=getStore({name:'checklist-push-owner-production',consistency:'strong'});
 const enrollment=await productionEnrollment({context:context.deploy.context,store:ownerStore,generate:()=>({code:randomBytes(18).toString('base64url')})});
 const settings={origin:process.env.APP_ORIGIN||'https://dubdy7.github.io',enrollmentCode:enrollment.code,publicKey:keys.publicKey,privateKey:keys.privateKey};
 const store=getStore({name:'checklist-push',consistency:'strong'});
 const send=(subscription,payload,options)=>webpush.sendNotification(subscription,payload,{...options,timeout:8000,vapidDetails:{subject:'https://dubdy7.github.io/daily-checklist/',publicKey:settings.publicKey,privateKey:settings.privateKey}});
 return createService({store,send,settings});
}

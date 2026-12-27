import {getStore} from '@netlify/blobs';
import webpush from 'web-push';
import {createService} from './service.js';
export function service(){
 const settings={origin:process.env.APP_ORIGIN||'https://dubdy7.github.io',enrollmentCode:process.env.ENROLLMENT_CODE,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY};
 const store=getStore({name:'checklist-push',consistency:'strong'});
 const send=(subscription,payload,options)=>webpush.sendNotification(subscription,payload,{...options,timeout:8000,vapidDetails:{subject:'https://dubdy7.github.io/daily-checklist/',publicKey:settings.publicKey,privateKey:settings.privateKey}});
 return createService({store,send,settings});
}

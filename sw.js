import {dayKey} from './core.js';
import {pushMessage} from './push-plan.js';
/* Change VERSION whenever any shipped asset changes. Cache only this app's files. */
const VERSION='1.5.0';
const PREFIX='haru-daily-checklist-'+new URL(self.registration.scope).pathname+'-';
const CACHE=PREFIX+VERSION;
const FILES=['./','./index.html','./style.css','./app.js','./core.js','./storage.js','./push-client.js','./push-plan.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))));});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);await self.clients.claim();})());});
self.addEventListener('message',event=>{if(event.data?.type==='APPLY_UPDATE')self.skipWaiting();});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 const relative='./'+url.pathname.slice(new URL(self.registration.scope).pathname.length);
 if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html').then(hit=>hit||fetch(event.request))));return;}
 if(FILES.includes(relative))event.respondWith(caches.open(CACHE).then(cache=>cache.match(new Request(url.origin+url.pathname)).then(hit=>hit||fetch(event.request))));
});

async function notificationState(){return new Promise(resolve=>{const request=indexedDB.open('haru-daily-checklist',1);request.onupgradeneeded=()=>request.result.createObjectStore('app');request.onerror=()=>resolve(null);request.onblocked=()=>resolve(null);request.onsuccess=()=>{const db=request.result;try{const get=db.transaction('app').objectStore('app').get('state');get.onsuccess=()=>{db.close();resolve(get.result||null);};get.onerror=()=>{db.close();resolve(null);};}catch{db.close();resolve(null);}};});}
self.addEventListener('push',event=>{event.waitUntil((async()=>{
 let payload={};try{payload=event.data?.json()||{};}catch{}
 const state=await notificationState(),body=pushMessage(state,payload,dayKey());
 // Web Push must display a visible notification, even if an offline completion
 // reached the device before the server. In that case show the completed state.
 await self.registration.showNotification('체크리스트',{body,icon:new URL('./icon-192.png',self.registration.scope).href,badge:new URL('./icon-192.png',self.registration.scope).href,tag:payload.type==='test'?'checklist-test':'checklist-'+dayKey(),renotify:false,data:{url:self.registration.scope}});
})());});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 for(const client of windows)if(client.url.startsWith(self.registration.scope)){client.postMessage({type:'OPEN_TODAY'});return client.focus();}
 return self.clients.openWindow(self.registration.scope);
})());});

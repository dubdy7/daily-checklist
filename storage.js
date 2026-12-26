import {freshState,validateState} from './core.js';
let db;
export function openStore() {return new Promise((resolve,reject)=>{
 const request=indexedDB.open('haru-daily-checklist',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('app');
 request.onsuccess=()=>{db=request.result;db.onversionchange=()=>{db.close();location.reload();};resolve();};
 request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('다른 탭을 닫고 다시 열어 주세요.'));
});}
export function loadState() {return new Promise((resolve,reject)=>{const request=db.transaction('app').objectStore('app').get('state');request.onsuccess=()=>{try{resolve(request.result?validateState(request.result):freshState());}catch(e){reject(e);}};request.onerror=()=>reject(request.error);});}
// A read/write transaction always reads the newest committed state, including other tabs.
export function changeState(change) {return new Promise((resolve,reject)=>{
 let result,error;const tx=db.transaction('app','readwrite');const store=tx.objectStore('app');const get=store.get('state');
 get.onsuccess=()=>{try{const current=get.result?validateState(get.result):freshState();result=change(current)||current;result.updatedAt=new Date().toISOString();result=validateState(result);store.put(result,'state');}catch(e){error=e;tx.abort();}};
 tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||tx.error||new Error('저장하지 못했습니다.'));tx.onerror=()=>{};
});}

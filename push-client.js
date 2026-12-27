import {loadPushState,changePushState} from './storage.js';
import {notificationPlan} from './push-plan.js';
const esc=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base64Bytes=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0));
function token(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
async function fetchJSON(url,options={}){const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);try{const response=await fetch(url,{...options,cache:'no-store',signal:abort.signal});let body;try{body=await response.json();}catch{throw new Error('알림 서버에 연결하지 못했습니다.');}if(!response.ok){const error=new Error(body.error||'알림 서버에 연결하지 못했습니다.');error.status=response.status;throw error;}return body;}finally{clearTimeout(timer);}}
export class PushClient{
 constructor({getState,onChange,message}){Object.assign(this,{getState,onChange,message,prefs:{enabled:false,registered:false},busy:false,loaded:false,available:false,error:'',queue:Promise.resolve()});}
 supported(){return 'Notification'in window&&'PushManager'in window&&'serviceWorker'in navigator;}
 isHome(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
 isIOS(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
 async init(){
  try{
   this.prefs=await loadPushState();
   let config;try{config=await fetchJSON('./push-config.json');}catch{config={api:this.prefs.api};}
   if(!config?.api){this.loaded=true;this.onChange();return;}
   const api=new URL(config.api);if(api.protocol!=='https:'&&api.hostname!=='127.0.0.1'&&api.hostname!=='localhost')throw new Error('알림 서버 주소를 확인해 주세요.');this.api=api.href;
   if(!this.supported()||(this.isIOS()&&!this.isHome())){this.loaded=true;this.onChange();return;}
   let remote;try{remote=await fetchJSON(this.url('config'));}catch(error){if(!this.prefs.publicKey||this.prefs.api!==this.api)throw error;remote={ready:true,publicKey:this.prefs.publicKey};this.error='인터넷에 연결하면 알림 상태를 확인합니다.';}
   if(!remote.ready||typeof remote.publicKey!=='string')throw new Error('알림 서버 연결을 확인해 주세요.');
   this.publicKey=remote.publicKey;this.registration=await navigator.serviceWorker.ready;this.subscription=await this.registration.pushManager.getSubscription();this.available=true;
   if(this.prefs.enabled&&(!this.subscription||Notification.permission!=='granted')){this.prefs=await changePushState(p=>({...p,enabled:false,registered:false}));}
   this.loaded=true;this.onChange();if(this.prefs.enabled)this.scheduleSync();
  }catch(error){this.loaded=true;this.error=error.message||'알림 연결을 확인해 주세요.';this.onChange();}
 }
 url(op){const url=new URL(this.api);url.searchParams.set('op',op);return url.href;}
 async post(op,body){return fetchJSON(this.url(op),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+this.prefs.token},body:JSON.stringify(body)});}
 markup(){
  if(this.isIOS()&&!this.isHome())return '<section class="section-card"><h2>알림</h2><p>홈 화면에 추가한 앱에서 알림을 켤 수 있습니다.</p></section>';
  if(!this.supported())return '<section class="section-card"><h2>알림</h2><p>이 브라우저에서는 푸시 알림을 지원하지 않습니다.</p></section>';
  if(!this.loaded)return '<section class="section-card"><h2>알림</h2><p>알림 연결 확인 중</p></section>';
  if(!this.available)return `<section class="section-card"><h2>알림</h2><p>${esc(this.error||'알림 서버 연결 준비 중')}</p></section>`;
  const denied=Notification.permission==='denied',on=this.prefs.enabled&&!denied;
  return `<section class="section-card push-section"><h2>알림</h2><p>${on?'오후 6시, 할 일이 남아 있으면 알려드립니다.':'앱을 닫아도 오늘 할 일을 알려드립니다.'}</p>${!on&&!denied&&!this.prefs.registered?'<label class="push-code-label">연결 코드<input id="push-code" type="password" autocomplete="off" placeholder="처음 연결할 때 한 번 입력"></label>':''}${denied?'<p>아이폰 설정 → 알림 → 체크리스트에서 알림을 허용해 주세요.</p>':`<div class="button-group">${on?'<button class="button" data-action="push-test">테스트 알림</button><button class="button" data-action="push-disable">알림 끄기</button>':'<button class="button primary" data-action="push-enable">알림 켜기</button>'}</div>`}<p class="status-line" id="push-status" role="status">${esc(this.busy?'처리 중…':this.error||(on?'알림 켜짐':'알림 꺼짐'))}</p></section>`;
 }
 async enable(code){
  if(this.busy||!this.available)return;
  if(!this.prefs.registered&&!code?.trim()){this.message('연결 코드를 입력해 주세요.');return;}
  this.busy=true;this.error='';
  // subscribe is invoked directly from the click, before any await, for iPhone permission UI.
  try{
   const subscribing=this.subscription?Promise.resolve(this.subscription):this.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64Bytes(this.publicKey)});
   this.onChange();this.subscription=await subscribing;
   this.prefs=await changePushState(p=>({...p,token:p.token||token(),api:this.api,publicKey:this.publicKey,revision:(p.revision||0)+1}));
   await this.post('register',{...notificationPlan(this.getState()),zone:Intl.DateTimeFormat().resolvedOptions().timeZone,revision:this.prefs.revision,subscription:this.subscription.toJSON(),enrollmentCode:code?.trim()||''});
   this.prefs=await changePushState(p=>({...p,enabled:true,registered:true}));this.message('알림을 켰습니다. 테스트 알림으로 확인해 주세요.');
  }catch(error){this.error=Notification.permission==='denied'?'아이폰 알림 설정에서 허용해 주세요.':error.message||'알림을 켜지 못했습니다.';this.message(this.error);}
  finally{this.busy=false;this.onChange();}
 }
 scheduleSync(){clearTimeout(this.syncTimer);if(!this.prefs.enabled||!this.available)return;this.syncTimer=setTimeout(()=>{this.queue=this.queue.then(()=>this.sync()).catch(()=>{});},350);}
 async sync(){
  if(!this.prefs.enabled||!this.available)return;
  try{this.prefs=await changePushState(p=>({...p,revision:(p.revision||0)+1}));await this.post('sync',{...notificationPlan(this.getState()),zone:Intl.DateTimeFormat().resolvedOptions().timeZone,revision:this.prefs.revision});this.error='';}
  catch(error){if([401,410].includes(error.status)){this.prefs=await changePushState(p=>({...p,enabled:false,registered:false}));this.error='알림을 다시 연결해 주세요.';}else this.error='완료 기록 전송 대기 중 · 인터넷 연결 시 다시 시도합니다.';}
  this.onChange();
 }
 async test(){if(this.busy||!this.prefs.enabled)return;this.busy=true;this.onChange();try{await this.post('test',{});this.message('테스트 알림을 보냈습니다. 잠금 화면을 확인해 주세요.');}catch(error){this.error=error.message;this.message(this.error);}finally{this.busy=false;this.onChange();}}
 async disable(){
  if(this.busy)return;this.busy=true;this.onChange();let server=false,device=false;
  try{try{await this.post('unsubscribe',{});server=true;}catch(error){server=[401,410].includes(error.status);}
   try{device=!this.subscription||await this.subscription.unsubscribe();}catch{}
   if(!server&&!device)throw new Error('인터넷에 연결한 뒤 다시 꺼 주세요.');
   this.subscription=device?null:this.subscription;this.prefs=await changePushState(p=>({...p,enabled:false,registered:false}));this.error='';this.message('알림을 껐습니다.');
  }catch(error){this.error=error.message;this.message(this.error);}finally{this.busy=false;this.onChange();}
 }
}

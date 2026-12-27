import {createHash,timingSafeEqual} from 'node:crypto';
const MAX_BODY=20000;
class InputError extends Error {}
const hash=value=>createHash('sha256').update(value).digest('hex');
const equal=(a,b)=>timingSafeEqual(Buffer.from(hash(String(a))),Buffer.from(hash(String(b))));
const dateOK=value=>typeof value==='string'&&/^(20|21)\d\d-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export function localTime(now,zone){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));return {day:`${parts.year}-${parts.month}-${parts.day}`,hour:Number(parts.hour)};}
export function sanitizePlan(value){
 if(!value||!Array.isArray(value.days)||value.days.length>7||value.days.some(d=>!Number.isInteger(d)||d<0||d>6)||!Array.isArray(value.dates)||value.dates.length>1000||value.dates.some(d=>!dateOK(d)))throw new InputError('일정 형식이 올바르지 않습니다.');
 return {days:[...new Set(value.days)].sort(),dates:[...new Set(value.dates)].sort()};
}
export function sanitizeSubscription(value){
 if(!value||typeof value.endpoint!=='string'||value.endpoint.length>4096)throw new InputError('알림 구독을 확인해 주세요.');
 let endpoint;try{endpoint=new URL(value.endpoint);}catch{throw new InputError('알림 주소가 올바르지 않습니다.');}
 const host=endpoint.hostname.toLowerCase();
 const allowed=host==='web.push.apple.com'||host.endsWith('.push.apple.com')||host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host.endsWith('.notify.windows.com');
 if(endpoint.protocol!=='https:'||endpoint.port||endpoint.username||endpoint.password||endpoint.hash||!allowed)throw new InputError('지원하지 않는 알림 주소입니다.');
 const key=value.keys?.p256dh,auth=value.keys?.auth;
 if(typeof key!=='string'||typeof auth!=='string'||!/^[A-Za-z0-9_-]+$/.test(key)||!/^[A-Za-z0-9_-]+$/.test(auth)||Buffer.from(key,'base64url').length!==65||Buffer.from(auth,'base64url').length!==16)throw new InputError('알림 키를 확인해 주세요.');
 return {endpoint:endpoint.href,keys:{p256dh:key,auth}};
}
function updateFields(body){
 const plan=sanitizePlan(body.plan),zone=body.zone;
 if(typeof zone!=='string'||zone.length>80)throw new InputError('시간대를 확인해 주세요.');
 try{localTime(new Date(),zone);}catch{throw new InputError('시간대를 확인해 주세요.');}
 if(!dateOK(body.day)||typeof body.complete!=='boolean'||!Number.isSafeInteger(body.revision)||body.revision<0)throw new InputError('완료 기록을 확인해 주세요.');
 return {plan,zone,day:body.day,complete:body.complete,revision:body.revision};
}
export function isDue(record,now){
 const {day,hour}=localTime(now,record.zone);
 const weekday=new Date(day+'T12:00:00Z').getUTCDay();
 return hour>=18&&hour<22&&(record.plan.days.includes(weekday)||record.plan.dates.includes(day))&&!(record.day===day&&record.complete);
}
export function createService({store,send,settings,clock=()=>new Date()}){
 const origin=settings.origin||'https://dubdy7.github.io';
 const ready=()=>typeof settings.enrollmentCode==='string'&&settings.enrollmentCode.length>=16&&!!settings.publicKey&&!!settings.privateKey;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, Cache-Control, Pragma'};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 async function read(key){return store.getWithMetadata(key,{type:'json',consistency:'strong'});}
 async function replace(key,fn){for(let n=0;n<4;n++){const entry=await read(key);if(!entry)return null;const data=fn(entry.data);if(data===null)return entry.data;const saved=await store.setJSON(key,data,{onlyIfMatch:entry.etag});if(saved.modified)return data;}throw new Error('다시 시도해 주세요.');}
 async function deliver(record,payload,topic){return send(record.subscription,JSON.stringify(payload),{TTL:3600,urgency:'normal',topic});}
 async function handle(request){
  const requestOrigin=request.headers.get('Origin');
  if(requestOrigin&&requestOrigin!==origin)return new Response('',{status:403});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!ready())return reply({error:'알림 서버 설정이 완료되지 않았습니다.'},503);
  const operation=new URL(request.url).searchParams.get('op')||'config';
  if(request.method==='GET'&&operation==='config')return reply({ready:true,publicKey:settings.publicKey,hour:18,minutes:0});
  if(request.method!=='POST'||requestOrigin!==origin)return reply({error:'허용되지 않은 요청입니다.'},403);
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('Authorization')||'');
  if(!match)return reply({error:'기기 연결이 필요합니다.'},401);
  const id=hash(match[1]),key='devices/'+id;
  let body;try{if(Number(request.headers.get('Content-Length')||0)>MAX_BODY)return reply({error:'요청이 너무 큽니다.'},413);const text=await request.text();if(Buffer.byteLength(text)>MAX_BODY)return reply({error:'요청이 너무 큽니다.'},413);body=JSON.parse(text);}catch{return reply({error:'요청을 읽을 수 없습니다.'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'요청을 확인해 주세요.'},400);
  try{
   let entry=await read(key);
   if(operation==='register'){
    if(!entry&&!equal(body.enrollmentCode||'',settings.enrollmentCode))return reply({error:'연결 코드를 확인해 주세요.'},401);
    const subscription=sanitizeSubscription(body.subscription),fields=updateFields(body);
    if(!entry){const {blobs}=await store.list({prefix:'devices/'});if(blobs.length>=10)return reply({error:'연결 가능한 기기 수를 초과했습니다.'},409);await store.setJSON(key,{...fields,subscription,createdAt:clock().toISOString(),updatedAt:clock().toISOString()},{onlyIfNew:true});}
    else await replace(key,old=>({...old,...(fields.revision>=old.revision?fields:{}),subscription,updatedAt:clock().toISOString()}));
    return reply({ok:true});
   }
   if(!entry)return reply({error:'알림을 다시 연결해 주세요.'},401);
   if(operation==='sync'){
    const fields=updateFields(body);
    await replace(key,old=>fields.revision>=old.revision?{...old,...fields,updatedAt:clock().toISOString()}:null);
    return reply({ok:true});
   }
   if(operation==='unsubscribe'){await store.delete(key);return reply({ok:true});}
   if(operation==='test'){
    const now=clock(),stamp=now.toISOString().slice(0,10),limit=`tests/${stamp}/${id}/${Math.floor(now.getTime()/60000)}`;
    if(!(await store.setJSON(limit,{at:now.toISOString()},{onlyIfNew:true})).modified)return reply({error:'테스트 알림은 1분 후 다시 보낼 수 있습니다.'},429);
    try{await deliver(entry.data,{type:'test',title:'체크리스트',body:'테스트 알림입니다.',tag:'checklist-test'},'checklist-test');return reply({ok:true});}
    catch(error){if([404,410].includes(error.statusCode)){await store.delete(key);return reply({error:'알림 연결이 만료됐습니다. 다시 켜 주세요.'},410);}await store.delete(limit);return reply({error:'알림을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'},503);}
   }
   return reply({error:'지원하지 않는 요청입니다.'},404);
  }catch(error){return error instanceof InputError?reply({error:error.message},400):reply({error:'요청을 처리하지 못했습니다. 다시 시도해 주세요.'},503);}
 }
 async function dispatch(){
  if(!ready())throw new Error('알림 서버 설정이 완료되지 않았습니다.');
  const now=clock(),summary={sent:0,skipped:0,failed:0,expired:0};
  for await(const page of store.list({prefix:'devices/',paginate:true})){
   for(const item of page.blobs){
    const entry=await read(item.key);if(!entry||!isDue(entry.data,now)){summary.skipped++;continue;}
    const {day}=localTime(now,entry.data.zone),id=item.key.slice(8),claim=`claims/${day}/${id}`;
    const previous=await read(claim);
    if(previous&&(previous.data.state!=='sending'||now.getTime()-Date.parse(previous.data.at)<5*60*1000)){summary.skipped++;continue;}
    const reservation=await store.setJSON(claim,{at:now.toISOString(),state:'sending'},previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
    if(!reservation.modified){summary.skipped++;continue;}
    const current=await read(item.key);
    if(!current||!isDue(current.data,now)){await store.delete(claim);summary.skipped++;continue;}
    try{await deliver(current.data,{type:'reminder',day,title:'체크리스트',body:'오늘 할 일이 남아 있습니다.',tag:'checklist-'+day},'daily-'+day);await store.setJSON(claim,{at:now.toISOString(),state:'sent'});summary.sent++;}
    catch(error){if([404,410].includes(error.statusCode)){await store.delete(item.key);summary.expired++;}else{await store.delete(claim);summary.failed++;}}
   }
  }
  // Exact date prefixes keep cleanup bounded. Do not log subscription endpoints.
  if(now.getUTCHours()===0&&now.getUTCMinutes()<15){for(const [prefix,days]of [['claims',90],['tests',7]]){const day=new Date(now.getTime()-days*86400000).toISOString().slice(0,10);const result=await store.list({prefix:prefix+'/'+day+'/'});for(const item of result.blobs)await store.delete(item.key);}}
  return summary;
 }
 return {handle,dispatch};
}

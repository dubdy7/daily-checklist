// Pure calendar and data functions. No network or framework dependency.
export const SCHEMA = 1;
export const CATEGORIES = {daily:'일상',study:'공부',health:'건강',other:'기타'};
export const WEEK = ['일','월','화','수','목','금','토'];
export function dayKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function parseDay(key) { const [y,m,d] = key.split('-').map(Number); return new Date(y,m-1,d,12); }
export function validDay(key) { return typeof key==='string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && key>='2000-01-01' && key<='2199-12-31' && dayKey(parseDay(key))===key; }
export function shiftDay(key,n) { const d=parseDay(key); d.setDate(d.getDate()+n); return dayKey(d); }
export function freshState() { return {schema:SCHEMA,tasks:[],records:{},settings:{largeText:false},lastBackup:null,updatedAt:new Date().toISOString()}; }
export function versionAt(task,key) { let result; for (const v of task.versions) if(v.from<=key) result=v; return result; }
export function occurs(v,key) { if(!v || !v.active) return false; const w=parseDay(key).getDay(); return v.repeat==='daily' || (v.repeat==='weekdays' && w>=1 && w<=5) || (v.repeat==='custom' && v.days.includes(w)) || (v.repeat==='once' && v.date===key); }
export function itemsFor(state,key) {
 const marks=state.records[key]||{};
 const items=state.tasks.flatMap(task=>{const v=versionAt(task,key); const mark=marks[task.id]; if(!occurs(v,key)&&!mark) return []; return [{id:task.id,...(mark ? {title:mark.title,category:mark.category} : v),done:!!mark,repeat:v?.repeat,days:v?.days,date:v?.date}];});
 return items;
}
export function revise(task,revision) { const versions=task.versions.filter(v=>v.from!==revision.from); versions.push(revision); versions.sort((a,b)=>a.from.localeCompare(b.from)); task.versions=versions; }
export function repeatLabel(v) { return v.repeat==='daily'?'매일':v.repeat==='weekdays'?'월–금':v.repeat==='once'?`${v.date.slice(5).replace('-','/')} 하루만`:v.days.map(d=>WEEK[d]).join('·'); }
export function validateState(input) {
 const fail=()=>{throw new Error('지원하는 하루 백업 파일이 아니거나 데이터가 손상되었습니다.');};
 if(!input||typeof input!=='object'||input.schema!==SCHEMA||!Array.isArray(input.tasks)||input.tasks.length>10000||!input.records||typeof input.records!=='object'||Array.isArray(input.records)) fail();
 const ids=new Set(); const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
 const text=t=>typeof t==='string'&&t.trim().length>0&&t.length<=160;
 const tasks=input.tasks.map(t=>{
  if(!t||!safeId(t.id)||ids.has(t.id)||!Array.isArray(t.versions)||!t.versions.length||t.versions.length>10000)fail(); ids.add(t.id);
  let last='';const versions=t.versions.map(v=>{
   if(!v||!validDay(v.from)||v.from<=last||!text(v.title)||!Object.hasOwn(CATEGORIES,v.category)||typeof v.active!=='boolean'||!['daily','weekdays','custom','once'].includes(v.repeat))fail();
   if(!Array.isArray(v.days)||v.days.some(d=>!Number.isInteger(d)||d<0||d>6)||new Set(v.days).size!==v.days.length||(v.repeat==='custom'&&!v.days.length)||(v.repeat==='once'&&!validDay(v.date)))fail();
   last=v.from;return {from:v.from,title:v.title.trim(),category:v.category,active:v.active,repeat:v.repeat,days:[...v.days],date:v.repeat==='once'?v.date:null};
  });return {id:t.id,versions};
 });
 if(Object.keys(input.records).length>75000)fail();
 const records={};for(const [key,marks] of Object.entries(input.records)){
  if(!validDay(key)||!marks||typeof marks!=='object'||Array.isArray(marks)||Object.keys(marks).length>10000)fail();
  const clean={};for(const [id,mark] of Object.entries(marks)) {if(!ids.has(id)||!mark||!text(mark.title)||!Object.hasOwn(CATEGORIES,mark.category))fail();clean[id]={title:mark.title.trim(),category:mark.category};}if(Object.keys(clean).length) records[key]=clean;
 }
 const lastBackup=typeof input.lastBackup==='string'&&Number.isFinite(Date.parse(input.lastBackup))?input.lastBackup:null;
 return {schema:SCHEMA,tasks,records,settings:{largeText:input.settings?.largeText===true},lastBackup,updatedAt:typeof input.updatedAt==='string'?input.updatedAt:new Date().toISOString()};
}
export function readBackup(text) { let value;try{value=JSON.parse(text);}catch{throw new Error('JSON 백업 파일을 읽을 수 없습니다.');} if(!value||value.app!=='haru-checklist'||value.format!==1)throw new Error('하루에서 내보낸 백업 파일을 선택해 주세요.');return validateState(value.data); }
export function makeBackup(state) { return JSON.stringify({app:'haru-checklist',format:1,exportedAt:new Date().toISOString(),data:state},null,2); }

// Count completed scheduled days. An unfinished today stays open until midnight;
// days with no scheduled tasks are rest days and neither add nor break a streak.
export function streakFor(state,today=dayKey()) {
 const items=itemsFor(state,today),pending=items.filter(item=>!item.done).length;
 const completedToday=items.length>0&&pending===0;
 const first=state.tasks.reduce((earliest,task)=>task.versions[0].from<earliest?task.versions[0].from:earliest,today);
 let count=0;
 for(let key=completedToday?today:shiftDay(today,-1);key>=first;key=shiftDay(key,-1)) {
  const dayItems=itemsFor(state,key);
  if(!dayItems.length)continue;
  if(dayItems.some(item=>!item.done))break;
  count++;
 }
 return {count,completedToday,pending,total:items.length};
}
export function reminderFor(state,date=new Date()) {
 const items=itemsFor(state,dayKey(date)),pending=items.filter(item=>!item.done).length;
 return {pending,total:items.length,due:date.getHours()>=18&&pending>0};
}

// A fixed Monday-to-Sunday view. Completion is derived from the checklist,
// never written by the weekly view itself.
export function weekFor(state,today=dayKey()) {
 const start=shiftDay(today,-((parseDay(today).getDay()+6)%7));
 return Array.from({length:7},(_,offset)=>{
  const key=shiftDay(start,offset),items=itemsFor(state,key),done=items.filter(item=>item.done).length;
  const status=key>today?'future':!items.length?'rest':done===items.length?'complete':key===today?'pending':'missed';
  return {key,label:WEEK[parseDay(key).getDay()],status,done,total:items.length,isToday:key===today};
 });
}

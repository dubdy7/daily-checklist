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
export function occurs(v,key) { if(!v || !v.active) return false; if(v.plan&&(key<v.plan.start||(v.plan.end&&key>v.plan.end)||v.plan.excluded.includes(key)))return false; const w=parseDay(key).getDay(); return v.repeat==='period' || v.repeat==='daily' || (v.repeat==='weekdays' && w>=1 && w<=5) || (v.repeat==='custom' && v.days.includes(w)) || (v.repeat==='once' && v.date===key); }
// Return the Nth scheduled day, skipping rest dates. The goal stays fixed.
export function periodEnd(start,targetDays,excluded=[]){
 if(!validDay(start)||!Number.isSafeInteger(targetDays)||targetDays<1||targetDays>75000)return null;
 const rest=new Set(excluded);
 for(let key=start;validDay(key);key=shiftDay(key,1)){
  if(!rest.has(key)&&!--targetDays)return key;
 }
 return null;
}
// Old plans infer workload from dated revisions. New plans store it explicitly.
function versionIndex(task,key){let index=-1;task.versions.forEach((v,i)=>{if(v.from<=key)index=i;});return index;}
function baselineDays(task,index){
 const target=task.versions[index]?.plan?.targetDays;
 if(Number.isSafeInteger(target))return target;
 let total=0;
 for(let i=0;i<=index;i++){
  const v=task.versions[i];if(!v.active||!v.plan)continue;
  let start=v.from>v.plan.start?v.from:v.plan.start;
  let end=i<index?shiftDay(task.versions[i+1].from,-1):v.plan.end;
  if(v.plan.end&&(!end||v.plan.end<end))end=v.plan.end;
  if(!end)continue;
  if(end<start)continue;
  const utc=key=>{const [y,m,d]=key.split('-').map(Number);return Date.UTC(y,m-1,d);};
  total+=(utc(end)-utc(start))/86400000+1-v.plan.excluded.filter(key=>key>=start&&key<=end).length;
 }
 return total;
}
function completedDays(task,records,until){return Object.entries(records).filter(([key,marks])=>key<=until&&marks[task.id]).map(([key])=>key).sort();}
export function periodForecast(task,records,today=dayKey()){
 const index=Math.max(0,versionIndex(task,today)),v=task.versions[index],p=v.plan;
 if(!p||p.kind!=='period'||!p.rollover)return null;
 const completed=completedDays(task,records,today),done=completed.length,total=baselineDays(task,index),remaining=Math.max(0,total-done);
 if(!v.active)return {end:p.end,total,done,remaining,pending:0,future:0};
 if(!remaining)return {end:completed.at(-1)||p.end,total,done,remaining,pending:0,future:0};
 let key=[today,p.start,v.from].sort().at(-1);
 if(records[key]?.[task.id])key=shiftDay(key,1);
 const excluded=new Set(p.excluded);let left=remaining,end=p.end;
 while(left&&validDay(key)){if(!excluded.has(key)){left--;end=key;}if(left)key=shiftDay(key,1);}
 const pending=versionAt(task,today)?.active&&today>=p.start&&!excluded.has(today)&&!records[today]?.[task.id]?1:0;
 return {end,total,done,remaining,pending,future:Math.max(0,remaining-pending)};
}
export function taskOccurs(task,records,key,today=dayKey(),forecast){
 const index=versionIndex(task,key),v=task.versions[index];
 if(!v?.plan?.rollover||v.plan.kind!=='period')return occurs(v,key);
 if(!v.active||key<v.plan.start||v.plan.excluded.includes(key))return false;
 if(key<today)return completedDays(task,records,shiftDay(key,-1)).length<baselineDays(task,index);
 const projected=forecast||periodForecast(task,records,today);
 return !!projected&&key<=projected.end&&projected.remaining>0;
}
export function itemsFor(state,key,today=dayKey()) {
 const marks=state.records[key]||{};
 return state.tasks.flatMap(task=>{
  const v=versionAt(task,key),mark=marks[task.id],forecast=periodForecast(task,state.records,today);
  if(!taskOccurs(task,state.records,key,today,forecast)&&!mark)return [];
  const plan=v?.plan?{...v.plan,...(forecast&&key>=today?{end:forecast.end,baselineEnd:v.plan.end}:{})}:null;
  return [{id:task.id,...(mark?{title:mark.title,category:mark.category}:v),done:!!mark,...(plan?{plan}:{}),repeat:v?.repeat,days:v?.days,date:v?.date}];
 });
}
export function revise(task,revision) { const versions=task.versions.filter(v=>v.from!==revision.from); versions.push(revision); versions.sort((a,b)=>a.from.localeCompare(b.from)); task.versions=versions; }
export function repeatLabel(v) { if(v.plan)return v.plan.kind==='daily'?'일일':`${v.plan.start.slice(5).replace('-','/')} – ${v.plan.end.slice(5).replace('-','/')}`; return v.repeat==='daily'?'매일':v.repeat==='weekdays'?'월–금':v.repeat==='once'?`${v.date.slice(5).replace('-','/')} 하루만`:v.days.map(d=>WEEK[d]).join('·'); }
export function validateState(input) {
 const fail=()=>{throw new Error('지원하는 하루 백업 파일이 아니거나 데이터가 손상되었습니다.');};
 if(!input||typeof input!=='object'||input.schema!==SCHEMA||!Array.isArray(input.tasks)||input.tasks.length>10000||!input.records||typeof input.records!=='object'||Array.isArray(input.records)) fail();
 const ids=new Set(); const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
 const text=t=>typeof t==='string'&&t.trim().length>0&&t.length<=160;
 const tasks=input.tasks.map(t=>{
  if(!t||!safeId(t.id)||ids.has(t.id)||!Array.isArray(t.versions)||!t.versions.length||t.versions.length>10000)fail(); ids.add(t.id);
  let last='';const versions=t.versions.map(v=>{
   if(!v||!validDay(v.from)||v.from<=last||!text(v.title)||!Object.hasOwn(CATEGORIES,v.category)||typeof v.active!=='boolean'||!['daily','weekdays','custom','once','period'].includes(v.repeat))fail();
   if(!Array.isArray(v.days)||v.days.some(d=>!Number.isInteger(d)||d<0||d>6)||new Set(v.days).size!==v.days.length||(v.repeat==='custom'&&!v.days.length)||(v.repeat==='once'&&!validDay(v.date)))fail();
   let plan;
   if(v.plan!==undefined){
    const p=v.plan;
    if(!p||!['period','daily'].includes(p.kind)||!validDay(p.start)||!(p.end===null||validDay(p.end))||(p.kind==='period'?(!p.end||p.end<p.start||v.repeat!=='period'):(p.end!==null||v.repeat!=='daily'))||typeof p.color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(p.color)||!Array.isArray(p.excluded)||p.excluded.length>75000||p.excluded.some(d=>!validDay(d)||d<p.start||(p.end&&d>p.end&&!p.rollover))||new Set(p.excluded).size!==p.excluded.length)fail();
    if(p.targetDays!==undefined&&(p.kind!=='period'||!p.rollover||!Number.isSafeInteger(p.targetDays)||p.targetDays<1||p.targetDays>75000||periodEnd(p.start,p.targetDays,p.excluded)!==p.end))fail();
    if(p.rollover!==undefined&&(typeof p.rollover!=='boolean'||p.rollover&&p.kind!=='period'))fail();
    plan={...(p.rollover?{rollover:true}:{}),...(p.targetDays!==undefined?{targetDays:p.targetDays}:{}),kind:p.kind,start:p.start,end:p.end,color:p.color.toLowerCase(),excluded:[...p.excluded].sort()};
   }
   if(v.repeat==='period'&&!plan)fail();
   last=v.from;return {...(plan?{plan}:{}),from:v.from,title:v.title.trim(),category:v.category,active:v.active,repeat:v.repeat,days:[...v.days],date:v.repeat==='once'?v.date:null};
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
 const items=itemsFor(state,today,today),pending=items.filter(item=>!item.done).length;
 const completedToday=items.length>0&&pending===0;
 const first=state.tasks.reduce((earliest,task)=>task.versions[0].from<earliest?task.versions[0].from:earliest,today);
 let count=0;
 for(let key=completedToday?today:shiftDay(today,-1);key>=first;key=shiftDay(key,-1)) {
  const dayItems=itemsFor(state,key,today);
  if(!dayItems.length)continue;
  if(dayItems.some(item=>!item.done))break;
  count++;
 }
 return {count,completedToday,pending,total:items.length};
}
export function reminderFor(state,date=new Date()) {
 const items=itemsFor(state,dayKey(date),dayKey(date)),pending=items.filter(item=>!item.done).length;
 return {pending,total:items.length,due:date.getHours()>=18&&pending>0};
}

// A shared day status for the records calendar and weekly streak view.
// A missed day has at least one unfinished scheduled item and is in the past.
export function daySummary(state,key,today=dayKey()) {
 const items=itemsFor(state,key,today),done=items.filter(item=>item.done).length,total=items.length;
 const status=key>today?'future':!total?'rest':done===total?'complete':key===today?'pending':'missed';
 return {status,done,total,items};
}
// The records calendar uses a discrete completion scale, with separate
// states for rest, future dates and today's still-open zero-completion day.
export function historyLevel({status,done,total}) {
 if(status==='future'||status==='rest')return status;
 if(!done)return status==='pending'?'open':'zero';
 if(done===total)return 'full';
 const ratio=done/total;
 return ratio<=.25?'low':ratio<=.5?'medium':ratio<=.75?'high':'near';
}
// A Monday-to-Sunday view; previous weeks are evaluated against the real today.
export function weekFor(state,today=dayKey(),reference=today) {
 const start=shiftDay(reference,-((parseDay(reference).getDay()+6)%7));
 return Array.from({length:7},(_,offset)=>{
  const key=shiftDay(start,offset),{status,done,total}=daySummary(state,key,today);
  return {key,label:WEEK[parseDay(key).getDay()],status,done,total,isToday:key===today};
 });
}

// A plan uses the same dated revisions and completion records as today's list.
export function planVersion(task,today=dayKey()){return versionAt(task,today)||task.versions[0];}
export function planDay(task,records,key,today=dayKey()){
 const v=versionAt(task,key),mark=records[key]?.[task.id];
 if(mark)return 'complete';
 if(v?.active&&v.plan&&key>=v.plan.start&&(!v.plan.end||v.plan.rollover||key<=v.plan.end)&&v.plan.excluded.includes(key))return 'excluded';
 if(!taskOccurs(task,records,key,today))return 'rest';
 return key>today?'future':key===today?'pending':'missed';
}
export function planStats(task,records,today=dayKey()){
 const current=planVersion(task,today);
 const forecast=periodForecast(task,records,today);
 if(forecast){
  const starts=task.versions.filter(v=>v.plan).map(v=>v.from>v.plan.start?v.from:v.plan.start);
  let missed=0;
  for(let key=starts.sort()[0];key<today&&validDay(key);key=shiftDay(key,1))if(!records[key]?.[task.id]&&taskOccurs(task,records,key,today,forecast))missed++;
  return {done:forecast.done,total:forecast.total,missed,pending:forecast.pending,future:forecast.future,percent:forecast.total?Math.min(100,Math.round(forecast.done/forecast.total*100)):0};
 }
 const starts=task.versions.filter(v=>v.plan).map(v=>v.plan.start);
 const start=starts.reduce((a,b)=>a<b?a:b,today);
 let end=current.plan.kind==='daily'?today:current.plan.end;
 // A previous daily version may have run beyond the edited period's end.
 for(let i=0;i<task.versions.length-1;i++){
  const v=task.versions[i];if(!v.active||!v.plan)continue;
  const until=shiftDay(task.versions[i+1].from,-1),bound=v.plan.end&&v.plan.end<until?v.plan.end:until;
  if(bound>end)end=bound;
 }
 for(const [key,marks] of Object.entries(records))if(marks[task.id]&&key>end)end=key;
 let done=0,total=0,missed=0,pending=0,future=0;
 for(let key=start;key<=end;key=shiftDay(key,1)){
  const status=planDay(task,records,key,today);
  if(['complete','missed','pending','future'].includes(status))total++;
  if(status==='complete')done++;
  if(status==='missed')missed++;
  if(status==='pending')pending++;
  if(status==='future')future++;
 }
 return {done,total,missed,pending,future,percent:total?Math.round(done/total*100):0};
}

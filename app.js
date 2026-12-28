import {WEEK,dayKey,parseDay,validDay,shiftDay,freshState,versionAt,itemsFor,revise,repeatLabel,readBackup,makeBackup,streakFor,reminderFor,weekFor,daySummary,historyLevel} from './core.js';
import {openStore,loadState,changeState} from './storage.js';
import {PushClient} from './push-client.js';
import {createPlans} from './plans-ui.js';
import {createNavigation} from './navigation.js';
let navigation;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=freshState(),selected=dayKey(),today=dayKey(),tab='today',month=selected.slice(0,7),streakWeek=null,busy=false,registration,offlineReady=false,backupCandidate=null;
let lastReminderAt=0,lastReminderDay='';
let channel;try{channel=new BroadcastChannel('haru-daily-checklist');}catch{}
const main=$('#main'),form=$('#task-form'),dialog=$('#task-dialog'),settingsDialog=$('#settings-dialog'),settingsContent=$('#settings-content');
const pushClient=new PushClient({getState:()=>state,onChange:()=>{if(settingsDialog.open)renderSettings();},message:toast});
const plans=createPlans({main,getState:()=>state,mutate,toast,toggle:toggleRecord,onNavigate:()=>navigation?.sync(),onBack:()=>navigation?.backTo(view=>view.tab==='plans'&&!view.plans.detailId&&!view.dialogs.length)});
const fullDate=key=>new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(parseDay(key));
function toast(message){const host=$('#confirm-dialog').open?$('#confirm-dialog'):document.querySelector('#plan-dialog[open]')|| (dialog.open?dialog:settingsDialog.open?settingsDialog:document.body);host.append($('#toast'));$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3200);}
function report(error){console.error(error);toast(error.name==='QuotaExceededError'?'저장 공간이 부족합니다. 백업 후 기기 공간을 확보해 주세요.':'저장하지 못했습니다. '+(error.message||'다시 시도해 주세요.'));}
async function mutate(fn){if(busy)return false;busy=true;try{state=await changeState(fn);channel?.postMessage('changed');render();pushClient.scheduleSync();return true;}catch(e){report(e);return false;}finally{busy=false;}}
function heading(title){return `<div class="page-heading"><h1>${title}</h1></div>`;}
function dateBar(){return `<div class="date-bar"><button class="icon-button" data-action="prev-day" aria-label="이전 날짜">‹</button><label class="date-select"><span>${selected.replaceAll('-','.')} (${WEEK[parseDay(selected).getDay()]})</span><input id="jump-date" type="date" min="2000-01-01" max="2199-12-31" value="${selected}" aria-label="날짜 선택"></label><button class="icon-button" data-action="next-day" aria-label="다음 날짜">›</button></div>`;}
function render(){
 
 for(const button of document.querySelectorAll('[data-tab]')){if(button.dataset.tab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
 if(tab==='today')renderToday();else if(tab==='streak')renderStreak();else if(tab==='plans')plans.render();else renderHistory();
 if(settingsDialog.open)renderSettings();
 navigation?.sync();
}
function renderToday(){
 const items=itemsFor(state,selected,today),done=items.filter(t=>t.done).length,percent=items.length?Math.round(done/items.length*100):0;
 const isPast=selected<today,isFuture=selected>today;
 const reminder=reminderFor(state);
 main.innerHTML=`<div class="page-heading"><div class="heading-title"><h1>${selected===today?'오늘':'할 일'}</h1>${selected!==today?'<button class="text-button" data-action="go-today">오늘로</button>':''}</div>${!isPast?'<button class="button primary" data-action="add"><span aria-hidden="true">＋</span> 할 일 추가</button>':''}</div>`+dateBar()+
 (items.length?`<section class="completion" aria-label="완료 현황"><span>${done} / ${items.length} 완료</span><div class="progress-track" role="progressbar" aria-label="완료율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div></section>`:'')+
 (selected===today&&reminder.due?`<p class="reminder" role="status">오늘 할 일 ${reminder.pending}개가 남았습니다.</p>`:'')+
 `<div class="task-list">${items.length?items.map(t=>`<article class="task-row ${t.done?'done':''} ${t.plan?'planned-task':''}" ${t.plan?`style="--plan-color:${t.plan.color};--plan-tint:${t.plan.color}14"`:""}><button class="check-button" data-action="toggle" data-id="${esc(t.id)}" aria-label="${esc(t.title)}" aria-pressed="${t.done}" ${isFuture?'disabled':''}><span aria-hidden="true">✓</span></button><div class="task-info"><div class="task-title">${esc(t.title)}</div>${t.plan||t.repeat!=='daily'?`<div class="task-meta">${esc(repeatLabel(t))}</div>`:''}</div>${!isPast?`<button class="edit-button" data-action="edit" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 수정">···</button>`:''}</article>`).join(''):'<div class="empty">할 일이 없습니다.</div>'}</div>`;
}
const dayLegend=()=>`<div class="day-legend"><span><i class="legend-done"></i>완료</span><span><i class="legend-miss">×</i>미완료</span><span><i class="legend-pending"></i>진행 중</span><span><i class="legend-rest"></i>할 일 없음</span></div>`;
function renderStreak(){
 const streak=streakFor(state,today),week=weekFor(state,today,streakWeek||today),currentWeek=week.some(day=>day.isToday);
 const statusLabels={complete:'완료',pending:'진행 중',missed:'미완료',rest:'할 일 없음',future:'예정'};
 main.innerHTML=heading('연속')+`
 <section class="streak-hero" aria-label="연속 성공 기록">
  <div class="flame ${streak.count>0?'active':''}" aria-hidden="true">
   <svg viewBox="0 0 128 136" focusable="false"><defs><linearGradient id="flame-blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>
   <g class="flame-shape"><path fill="url(#flame-blue)" d="M64 8C56 28 78 37 67 55C61 46 52 40 47 31C47 55 25 62 25 86C25 108 42 121 64 121C87 121 104 106 104 84C104 58 87 44 88 28C82 35 79 42 79 47C75 31 65 23 64 8Z"/><path class="flame-inner" fill="#dbeafe" d="M65 66C64 78 50 84 50 96C50 105 56 111 65 111C74 111 81 105 81 95C81 85 71 77 65 66Z"/></g></svg>
  </div>
  <div class="streak-count" aria-label="${streak.count}일 연속 성공">${streak.count}</div><p class="streak-caption">일 연속 성공</p>
  ${streak.completedToday?'<span class="today-complete">오늘 완료</span>':''}
 </section>
 <section class="week-section" aria-label="주간 완료 기록"><div class="week-heading"><button class="icon-button" data-action="prev-week" aria-label="이전 주" ${validDay(shiftDay(week[0].key,-7))?'':'disabled'}>‹</button><div class="week-heading-center"><h2>${currentWeek?'이번 주':'주간 기록'}</h2><span>${week[0].key.slice(5).replace('-','.')} – ${week[6].key.slice(5).replace('-','.')}</span></div><button class="icon-button" data-action="next-week" aria-label="다음 주" ${currentWeek?'disabled':''}>›</button></div>
 <div class="week-days">${week.map(day=>`<button class="week-day ${day.status} ${day.isToday?'today':''}" data-streak-day="${day.key}" aria-label="${fullDate(day.key)} · ${statusLabels[day.status]} · 할 일 보기" ${day.isToday?'aria-current="date"':''} ${day.status==='future'||!validDay(day.key)?'disabled':''}><span class="week-label">${day.label}</span><span class="week-circle" aria-hidden="true">${day.status==='complete'?'✓':day.status==='missed'?'×':''}</span></button>`).join('')}</div>${dayLegend()}${!currentWeek?'<button class="text-button" data-action="current-week">이번 주로</button>':''}</section>`;
}
function historyLegend(){return `<div class="heat-legend" aria-label="달성률 색상 안내"><div class="heat-legend-scale">${[['zero','0%'],['low','1–25%'],['medium','26–50%'],['high','51–75%'],['near','76–99%'],['full','100%']].map(([level,label])=>`<span><i class="heat-${level}"></i><span>${label}</span></span>`).join('')}</div><div class="heat-legend-notes"><span><i class="heat-rest"></i>할 일 없음</span><span><i class="heat-open"></i>오늘 진행 중</span><span><i class="heat-future"></i>미래</span><span><i class="miss-dot"></i>미완료</span></div></div>`;}
function renderHistory(){
 const [year,mon]=month.split('-').map(Number),first=new Date(year,mon-1,1,12),days=new Date(year,mon,0,12).getDate();
 const cells=[];
 for(let n=1;n<=days;n++){
  const key=`${month}-${String(n).padStart(2,'0')}`,summary=daySummary(state,key,today),{status,done,total}=summary,level=historyLevel(summary);
  cells.push(`<button class="calendar-day heat-day heat-${level} ${status} ${key===selected?'selected':''} ${key===today?'today':''} ${done?'has-record':''}" data-day="${key}" aria-label="${mon}월 ${n}일${key<=today?`, ${total}개 중 ${done}개 완료`:`, 예정 ${total}개`}${status==='missed'?', 미완료':''}" aria-pressed="${key===selected}">${n}<span class="day-dot" aria-hidden="true"></span></button>`);
 }
 const {items,done,total,status}=daySummary(state,selected,today);
 main.innerHTML=`<div class="page-heading"><div class="heading-title"><h1>기록</h1>${selected!==today||month!==today.slice(0,7)?'<button class="text-button" data-action="go-today">오늘로</button>':''}</div></div>`+
 `<section class="section-card"><div class="calendar-top"><button class="icon-button" data-action="prev-month" aria-label="이전 달">‹</button><h2>${year}년 ${mon}월</h2><button class="icon-button" data-action="next-month" aria-label="다음 달">›</button></div><div class="calendar">${WEEK.map(w=>`<span class="weekday">${w}</span>`).join('')}${'<span></span>'.repeat(first.getDay())}${cells.join('')}</div>${historyLegend()}</section>`+
 `<section class="section-card"><h2>${fullDate(selected)}</h2><p class="record-summary">${done} / ${total} 완료${total&&selected<=today?` (${Math.round(done/total*100)}%)`:''}${status==='missed'?` · <strong class="history-missed">${total-done}개 미완료</strong>`:status==='pending'?` · ${total-done}개 진행 중`:''}</p>${items.length?items.map(t=>`<div class="history-row"><span class="${t.done?'':status==='missed'?'missed':'unchecked'}" aria-hidden="true">${t.done?'✓':status==='missed'?'×':'○'}</span><span>${esc(t.title)}</span><span class="history-status ${!t.done&&status==='missed'?'history-missed':''}">${t.done?'완료':status==='missed'?'미완료':status==='future'?'예정':'진행 중'}</span></div>`).join(''):'<p>할 일이 없습니다.</p>'}<button class="text-button" data-action="open-day">할 일 보기</button></section>`;
}
function storageStatus(){return offlineReady?'오프라인 사용 준비 완료':navigator.onLine?'오프라인 사용 준비 중':'오프라인 · 준비 상태를 확인해 주세요';}
function renderSettings(){
 const archived=state.tasks.filter(t=>!versionAt(t,today)?.active);
 settingsContent.innerHTML=pushClient.markup()+
 `<section class="section-card"><h2>백업</h2><p>기기 변경 전 기록을 파일로 저장하세요.</p><div class="button-group"><button class="button" data-action="export">내보내기</button><button class="button" data-action="import">가져오기</button></div><input type="file" id="backup-file" accept=".json,application/json" hidden>${state.lastBackup?`<p class="status-line">최근 내보내기 · ${esc(new Date(state.lastBackup).toLocaleDateString('ko-KR'))}</p>`:''}</section>`+
 `<section class="section-card"><h2>보관함 <span class="count">${archived.length}</span></h2>${archived.length?archived.map(t=>`<div class="settings-row"><strong>${esc(t.versions.at(-1).title)}</strong><button class="button small" data-action="restore" data-id="${esc(t.id)}">다시 사용</button></div>`).join(''):'<p>보관한 할 일이 없습니다.</p>'}</section>`+
 `<section class="section-card"><h2>앱</h2><p class="status-line" id="offline-status">${storageStatus()}</p><div id="update-slot">${registration?.waiting?'<button class="button primary" data-action="update">새 버전 적용</button>':'<button class="button" data-action="check-update">업데이트 확인</button>'}</div><details><summary>설치 안내</summary><p>사파리 공유 → 홈 화면에 추가</p></details><span class="app-version">1.8.4</span></section>`;
}
function openTask(id){
 const task=state.tasks.find(t=>t.id===id),v=task?versionAt(task,today):null;form.reset();form.elements.id.value=id||'';$('#dialog-title').textContent=id?'할 일 수정':'할 일 추가';
 form.elements.title.value=v?.title||'';form.elements.category.value=v?.category||'daily';form.elements.repeat.value=v?.repeat||'daily';form.elements.date.value=v?.date||(selected>today?selected:today);form.elements.date.min=today;
 $('.day-options').innerHTML=WEEK.map((w,i)=>`<label><input type="checkbox" name="days" value="${i}" ${v?.days.includes(i)?'checked':''}><span>${w}</span></label>`).join('');
 $('#archive-task').hidden=!id;$('#form-error').textContent='';repeatFields();dialog.showModal();form.elements.title.focus();
}
function repeatFields(){$('#weekdays').hidden=form.elements.repeat.value!=='custom';$('#once-label').hidden=form.elements.repeat.value!=='once';form.elements.date.required=form.elements.repeat.value==='once';}
function confirmAction(title,message,button='계속'){return new Promise(resolve=>{const box=$('#confirm-dialog');$('#confirm-title').textContent=title;$('#confirm-message').textContent=message;$('#confirm-ok').textContent=button;box.showModal();let settled=false;function finish(value){if(settled)return;settled=true;box.close();$('#confirm-ok').onclick=null;$('#confirm-cancel').onclick=null;box.removeEventListener('cancel',cancel);resolve(value);}function cancel(e){e.preventDefault();finish(false);}$('#confirm-ok').onclick=()=>finish(true);$('#confirm-cancel').onclick=()=>finish(false);box.addEventListener('cancel',cancel);});}
function downloadBackup(data,prefix='haru-backup') {const blob=new Blob([makeBackup(data)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${prefix}-${dayKey()}-${Date.now()}.json`;(settingsDialog.open?settingsDialog:document.body).append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function exportBackup(){try{const current=await loadState();downloadBackup(current);await mutate(s=>{s.lastBackup=new Date().toISOString();});toast('백업 파일을 내보냈어요. 파일 저장을 확인해 주세요.');}catch(e){report(e);}}
async function archive(id){const task=state.tasks.find(t=>t.id===id);if(!task)return;const v=versionAt(task,today);if(!v)return;if(!await confirmAction('보관할까요?','오늘부터 숨깁니다. 지난 기록은 유지됩니다.','보관하기'))return;
 const ok=await mutate(s=>{const t=s.tasks.find(t=>t.id===id);const latest=versionAt(t,today);revise(t,{...latest,from:today,active:false});});if(ok){dialog.close();toast('보관했습니다.');}}
async function applyUpdate(){if(busy||dialog.open||plans.hasOpenDialog()||$('#confirm-dialog').open){toast('열린 창을 닫고 다시 시도해 주세요.');return;}registration?.waiting?.postMessage({type:'APPLY_UPDATE'});}
async function toggleRecord(id,key){
 if(key>today)return;
 const wasComplete=streakFor(state,today).completedToday;
 const saved=await mutate(s=>{const item=itemsFor(s,key,today).find(t=>t.id===id);if(!item)return;const marks=s.records[key]||{};if(marks[id])delete marks[id];else marks[id]={title:item.title,category:item.category};if(Object.keys(marks).length)s.records[key]=marks;else delete s.records[key];});
 const current=streakFor(state,today);if(saved&&key===today&&!wasComplete&&current.completedToday)toast(`연속 ${current.count}일 성공`);
}
async function action(name,id){
 if(name==='push-enable')return pushClient.enable($('#push-code')?.value);
 if(name==='push-test')return pushClient.test();
 if(name==='push-disable')return pushClient.disable();
 if(name==='add')return openTask();if(name==='edit'){const task=state.tasks.find(t=>t.id===id);if(task&&versionAt(task,today)?.plan){tab='plans';render();return plans.open(id);}return openTask(id);}if(name==='archive')return archive(id);
 if(name==='toggle')return toggleRecord(id,selected);
 if(name==='restore'){await mutate(s=>{const t=s.tasks.find(t=>t.id===id);if(!t)return;const v=versionAt(t,today)||t.versions.at(-1);revise(t,{...v,from:today,active:true,date:v.repeat==='once'?today:v.date});});return;}
 if(name==='prev-day'||name==='next-day'){const next=shiftDay(selected,name==='prev-day'?-1:1);if(validDay(next)){selected=next;render();}return;}
 if(name==='go-today'){selected=today;month=today.slice(0,7);render();return;}
 if(name==='prev-week'||name==='next-week'){const week=weekFor(state,today,streakWeek||today),next=shiftDay(week[0].key,name==='prev-week'?-7:7);if(validDay(next)&&next<=today){streakWeek=weekFor(state,today,next).some(day=>day.isToday)?null:next;render();}return;}
 if(name==='current-week'){streakWeek=null;render();return;}
 if(name==='prev-month'||name==='next-month'){const [y,m]=month.split('-').map(Number),next=dayKey(new Date(y,m-1+(name==='prev-month'?-1:1),1,12)).slice(0,7);if(validDay(next+'-01')){month=next;render();}return;}
 if(name==='open-day'){tab='today';render();return;}
 if(name==='export')return exportBackup();if(name==='import')return $('#backup-file').click();
 if(name==='update')return applyUpdate();
 if(name==='check-update'){if(!navigator.onLine){toast('업데이트 확인에는 인터넷이 필요해요.');return;}try{if(!registration){await setupWorker();}await registration?.update();toast(registration?.waiting?'새 버전이 준비됐어요.':'업데이트를 확인했어요. 새 버전이 있으면 표시됩니다.');if(settingsDialog.open)renderSettings();}catch{toast('업데이트를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.');}return;}
 if(name==='confirm-import'){
  if(!backupCandidate)return;const candidate=backupCandidate;
  if(!await confirmAction('백업으로 복원할까요?',`현재 기록을 선택한 파일로 교체합니다.\n할 일 ${candidate.tasks.length}개 · 체크 기록 ${Object.keys(candidate.records).length}일\n\n현재 기록도 교체 직전에 복구용 파일로 내보냅니다. 파일을 보관해 주세요.`,'기록 복원'))return;
  const ok=await mutate(s=>{downloadBackup(s,'haru-before-restore');return structuredClone(candidate);});if(ok){backupCandidate=null;selected=today;toast('백업에서 기록을 복원했어요.');}return;
 }
}
function onContentClick(e){
 if(plans.click(e))return;
 const streakDay=e.target.closest('[data-streak-day]');if(streakDay){selected=streakDay.dataset.streakDay;tab='today';render();return;}
 const day=e.target.closest('[data-day]');if(day){selected=day.dataset.day;render();return;}
 const button=e.target.closest('[data-action]');if(button)Promise.resolve(action(button.dataset.action,button.dataset.id)).catch(report);
}
async function onContentChange(e){
 if(e.target.id==='jump-date'&&validDay(e.target.value)){selected=e.target.value;render();}
 if(e.target.id==='backup-file'){
  const file=e.target.files[0];if(!file)return;try{if(file.size>10*1024*1024)throw new Error('백업 파일은 10MB 이하만 가져올 수 있어요.');backupCandidate=readBackup(await file.text());await action('confirm-import');}catch(error){toast(error.message);}finally{backupCandidate=null;if($('#backup-file'))$('#backup-file').value='';}
 }
}
for(const content of [main,settingsContent]){content.addEventListener('click',onContentClick);content.addEventListener('change',onContentChange);}
$('#open-settings').addEventListener('click',()=>{renderSettings();if(!settingsDialog.open)settingsDialog.showModal();});
$('#close-settings').addEventListener('click',()=>settingsDialog.close());
settingsDialog.addEventListener('close',()=>{if($('#toast').parentElement===settingsDialog){document.body.append($('#toast'));$('#toast').classList.remove('show');}});
for(const button of document.querySelectorAll('[data-tab]'))button.addEventListener('click',()=>{tab=button.dataset.tab;if(tab==='history'){month=selected.slice(0,7);}render();window.scrollTo({top:0});});
$('#close-dialog').addEventListener('click',()=>dialog.close());$('#archive-task').addEventListener('click',()=>archive(form.elements.id.value).catch(report));form.elements.repeat.addEventListener('change',repeatFields);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;const title=form.elements.title.value.trim(),repeat=form.elements.repeat.value,days=[...form.querySelectorAll('[name=days]:checked')].map(el=>Number(el.value)),date=form.elements.date.value,id=form.elements.id.value;
 if(!title){$('#form-error').textContent='할 일을 적어 주세요.';return;}if(repeat==='custom'&&!days.length){$('#form-error').textContent='반복할 요일을 하나 이상 선택해 주세요.';return;}if(repeat==='once'&&(!validDay(date)||date<today)){$('#form-error').textContent='오늘 이후의 날짜를 선택해 주세요.';return;}
 const revision={from:today,title,category:form.elements.category.value,repeat,days,date:repeat==='once'?date:null,active:true};
 const ok=await mutate(s=>{if(id){const task=s.tasks.find(t=>t.id===id);if(!task)throw new Error('할 일을 찾을 수 없습니다.');revise(task,revision);}else{s.tasks.push({id:crypto.randomUUID(),versions:[revision]});}});
 if(ok){dialog.close();toast(id?'수정했습니다.':'추가했습니다.');}
});
channel?.addEventListener('message',async()=>{try{state=await loadState();render();}catch(e){report(e);}});
function checkDate(){const next=dayKey();if(next!==today){if(selected===today)selected=next;today=next;render();pushClient.scheduleSync();}}
function checkReminder(){
 checkDate();
 if(tab!=='today'||selected!==today||document.visibilityState!=='visible'||dialog.open||plans.hasOpenDialog()||settingsDialog.open||$('#confirm-dialog').open)return;
 const reminder=reminderFor(state),now=Date.now();
 // Quiet in-app reminders only: at most once per 30 minutes while visible.
 if(reminder.due&&(lastReminderDay!==today||now-lastReminderAt>=30*60*1000)){
  lastReminderDay=today;lastReminderAt=now;
  render();toast(`오늘 할 일 ${reminder.pending}개가 남았습니다.`);
 }else if(!reminder.due&&$('#main .reminder'))render();
}
setInterval(checkReminder,30000);
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'){checkDate();try{state=await loadState();render();checkReminder();pushClient.scheduleSync();}catch(e){report(e);}}});
async function refreshOfflineStatus(){try{const ready=await navigator.serviceWorker.ready;const names=await caches.keys();offlineReady=!!ready.active&&names.some(n=>n.startsWith('haru-daily-checklist-'+new URL(ready.scope).pathname+'-'));}catch{offlineReady=false;}if(settingsDialog.open)renderSettings();}
async function setupWorker(){
 if(!('serviceWorker' in navigator))return;
 try{registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});refreshOfflineStatus();registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'){refreshOfflineStatus();if(navigator.serviceWorker.controller)toast('새 버전이 준비됐어요. 설정에서 적용할 수 있어요.');}});});if(registration.waiting&&settingsDialog.open)renderSettings();}catch(e){console.warn('Offline setup:',e);if(settingsDialog.open)renderSettings();}
}
navigator.serviceWorker?.addEventListener('message',event=>{if(event.data?.type==='OPEN_TODAY'&&!dialog.open&&!plans.hasOpenDialog()&&!$('#confirm-dialog').open){if(settingsDialog.open)settingsDialog.close();selected=today;tab='today';render();}});
let hadController=!!navigator.serviceWorker?.controller;
navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(hadController)location.reload();else{hadController=true;refreshOfflineStatus();}});
window.addEventListener('online',()=>{if(settingsDialog.open)renderSettings();pushClient.scheduleSync();});window.addEventListener('offline',()=>{if(settingsDialog.open)renderSettings();});
function navigationView(){return {tab,selected,month,streakWeek,plans:plans.getView(),dialogs:[...document.querySelectorAll('dialog[open]')].map(box=>box.id)};}
function restoreNavigation(view){
 tab=view.tab;selected=view.selected;month=view.month;streakWeek=view.streakWeek??null;plans.setView(view.plans);
 for(const box of document.querySelectorAll('dialog[open]'))if(!view.dialogs.includes(box.id)){
  if(box.id==='confirm-dialog')$('#confirm-cancel').click();else box.close();
 }
 render();
 for(const id of view.dialogs){const box=document.getElementById(id);if(box&&!box.open)box.showModal();}
}
try{await openStore();state=await loadState();render();navigation=createNavigation({read:navigationView,restore:restoreNavigation});new MutationObserver(()=>navigation.sync()).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});setupWorker();pushClient.init();checkReminder();}catch(error){console.error(error);main.innerHTML=heading('저장소를 열 수 없습니다')+'<div class="section-card"><h2>다시 열어 주세요</h2><p>일반 사파리 창 또는 홈 화면에 추가한 앱에서 실행해 주세요. 기기 저장 공간이 부족하다면 공간을 확보해 주세요. 기존 사이트 데이터를 삭제하기 전에는 백업 파일이 있는지 확인해 주세요.</p><button class="button" onclick="location.reload()">다시 시도</button></div>';}



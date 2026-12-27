import {CATEGORIES,WEEK,dayKey,parseDay,validDay,shiftDay,freshState,versionAt,itemsFor,revise,repeatLabel,readBackup,makeBackup} from './core.js';
import {openStore,loadState,changeState} from './storage.js';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=freshState(),selected=dayKey(),today=dayKey(),tab='today',filter='all',month=selected.slice(0,7),busy=false,registration,offlineReady=false,backupCandidate=null;
let channel;try{channel=new BroadcastChannel('haru-daily-checklist');}catch{}
const main=$('#main'),form=$('#task-form'),dialog=$('#task-dialog');
const fullDate=key=>new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(parseDay(key));
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3200);}
function report(error){console.error(error);toast(error.name==='QuotaExceededError'?'저장 공간이 부족합니다. 백업 후 기기 공간을 확보해 주세요.':'저장하지 못했습니다. '+(error.message||'다시 시도해 주세요.'));}
async function mutate(fn){if(busy)return false;busy=true;try{state=await changeState(fn);channel?.postMessage('changed');render();return true;}catch(e){report(e);return false;}finally{busy=false;}}
function hero(title,description,eyebrow='A LITTLE EVERY DAY'){return `<p class="eyebrow">${eyebrow}</p><div class="hero-heading"><h1>${title}</h1><div class="hero-plant" aria-hidden="true"><span></span></div></div><p class="intro">${description}</p>`;}
function backupReminder(){const count=state.tasks.length;const old=!state.lastBackup||(Date.now()-Date.parse(state.lastBackup)>30*86400000);return count&&old?'<div class="backup-reminder">소중한 기록, 가끔 파일로 간직해 주세요. <button class="text-button" data-action="export">백업하기 ↗</button></div>':'';}
function dateBar(){return `<div class="date-bar"><button class="icon-button" data-action="prev-day" aria-label="이전 날짜">‹</button><strong>${fullDate(selected)}</strong><label class="date-picker" aria-label="날짜 선택"><input id="jump-date" type="date" min="2000-01-01" max="2199-12-31" value="${selected}" aria-label="날짜 선택"></label><button class="icon-button" data-action="next-day" aria-label="다음 날짜">›</button>${selected!==today?'<button class="text-button" data-action="go-today">오늘</button>':''}</div>`;}
function render(){
 document.body.classList.toggle('large-text',state.settings.largeText);
 for(const button of document.querySelectorAll('[data-tab]')){if(button.dataset.tab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
 if(tab==='today')renderToday();else if(tab==='history')renderHistory();else renderSettings();
}
function renderToday(){
 const items=itemsFor(state,selected),done=items.filter(t=>t.done).length,percent=items.length?Math.round(done/items.length*100):0;
 const visible=items.filter(t=>filter==='all'||t.category===filter);const isPast=selected<today,isFuture=selected>today;
 main.innerHTML=hero(isPast?'그날의 작은 걸음.':isFuture?'미리 그려보는 하루.':'하나씩, 나다운 하루.',isPast?'지나온 날의 기록을 돌아보세요. 빠뜨린 체크도 남길 수 있어요.':isFuture?'예정된 할 일을 살펴보세요. 체크는 해당 날짜부터 할 수 있어요.':'거창하지 않아도 괜찮아요. 오늘의 작은 약속부터.')+dateBar()+
 `<section class="progress-card" aria-label="완료 현황"><div><div class="progress-label">${isPast?'이날의':isFuture?'예정된':'오늘의'} 작은 성취</div><div class="progress-title">${!items.length?'가벼운 시작을 기다려요':done===items.length?'모두 해냈어요. 수고했어요!':done?'좋아요, 하나씩 쌓이고 있어요':'첫 번째 체크를 기다려요'}</div><div class="progress-track" role="progressbar" aria-label="완료율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div></div><div class="progress-count"><div class="progress-number">${done}<small> / ${items.length}</small></div><span>${percent}% 완료</span></div></section>`+
 `<div class="list-heading"><h2>${isPast?'그날의':isFuture?'예정된':'오늘의'} 할 일 <span class="count">${items.length}</span></h2>${!isPast?'<button class="button primary small" data-action="add">＋ 할 일 추가</button>':''}</div>`+
 `<div class="filters" role="group" aria-label="분류별 보기">${Object.entries({all:'전체',...CATEGORIES}).map(([key,label])=>`<button class="filter ${filter===key?'active':''}" data-filter="${key}" aria-pressed="${filter===key}">${label}</button>`).join('')}</div>`+
 `<div class="task-list">${visible.length?visible.map(t=>`<article class="task-row ${t.done?'done':''}"><button class="check-button" data-action="toggle" data-id="${esc(t.id)}" aria-label="${esc(t.title)}" aria-pressed="${t.done}" ${isFuture?'disabled':''}>✓</button><div class="task-info"><div class="task-title">${esc(t.title)}</div><div class="task-meta"><span class="category-dot ${t.category}"></span>${CATEGORIES[t.category]}<span>·</span>${esc(repeatLabel(t))}</div></div>${!isPast?`<button class="edit-button" data-action="edit" data-id="${esc(t.id)}" aria-label="${esc(t.title)} 수정">···</button>`:''}</article>`).join(''):`<div class="empty"><span class="empty-icon" aria-hidden="true">${filter==='all'?'✧':'⌁'}</span><strong>${filter!=='all'?'이 분류에는 할 일이 없어요':isPast?'이날 등록된 할 일이 없어요':'아직 정해진 할 일이 없어요'}</strong><p>${filter!=='all'?'다른 분류를 선택해 보세요.':isPast?'기록은 할 일을 등록한 날짜부터 남아요.':'매일 하고 싶은 작은 일 하나를 적어 보세요.'}</p>${!isPast&&filter==='all'?'<button class="button" data-action="add">첫 할 일 만들기</button>':''}</div>`}</div>`+
 (!isPast&&!state.tasks.length?'<div class="install-note">아이폰에서는 사파리의 공유 메뉴 → ‘홈 화면에 추가’로 설치해 주세요. 설치한 앱에서 할 일을 등록하면 됩니다.</div>':'')+backupReminder()+`<p class="gentle-note"><span>✧</span> ${isPast?'기록은 비교가 아닌, 나를 알아가는 일.':'작은 실천이 모여 나만의 리듬이 됩니다.'}</p>`;
}
function renderHistory(){
 const [year,mon]=month.split('-').map(Number),first=new Date(year,mon-1,1,12),days=new Date(year,mon,0,12).getDate();
 let completeDays=0,total=0,checked=0;const cells=[];
 for(let n=1;n<=days;n++){const key=`${month}-${String(n).padStart(2,'0')}`,items=itemsFor(state,key),done=items.filter(t=>t.done).length;if(key<=today){total+=items.length;checked+=done;if(items.length&&done===items.length)completeDays++;}cells.push(`<button class="calendar-day ${key===selected?'selected':''} ${key===today?'today':''} ${done?'has-record':''} ${items.length&&done===items.length?'complete':''}" data-day="${key}" aria-label="${mon}월 ${n}일${key<=today?`, ${items.length}개 중 ${done}개 완료`:`, 예정 ${items.length}개`}" ${key===selected?'aria-pressed="true"':'aria-pressed="false"'}>${n}<span class="day-dot"></span></button>`);}
 const items=itemsFor(state,selected);
 main.innerHTML=hero('쌓여가는 나의 날들.','작은 체크 하나하나가 나의 시간이 됩니다.','MY DAILY FOOTPRINTS')+
 `<section class="section-card"><div class="calendar-top"><button class="icon-button" data-action="prev-month" aria-label="이전 달">‹</button><h2>${year}년 ${mon}월</h2><button class="icon-button" data-action="next-month" aria-label="다음 달">›</button></div><div class="calendar">${WEEK.map(w=>`<span class="weekday">${w}</span>`).join('')}${'<span></span>'.repeat(first.getDay())}${cells.join('')}</div></section>`+
 `<div class="stats"><div class="stat"><strong>${checked}</strong><span>이번 달 완료</span></div><div class="stat"><strong>${completeDays}</strong><span>모두 해낸 날</span></div><div class="stat"><strong>${total?Math.round(checked/total*100):0}%</strong><span>오늘까지 완료율</span></div></div>`+
 `<section class="section-card"><h2>${fullDate(selected)}</h2>${items.length?items.map(t=>`<div class="history-row"><span class="${t.done?'':'missed'}">${t.done?'✓':'○'}</span><span>${esc(t.title)}</span></div>`).join(''):'<p>이날 등록된 할 일이 없어요.</p>'}<button class="text-button" data-action="open-day">이 날짜의 체크리스트 보기 →</button></section>`;
}
function storageStatus(){return offlineReady?'오프라인 사용 준비 완료':navigator.onLine?'오프라인 사용 준비 중':'오프라인 · 준비 상태를 확인해 주세요';}
function renderSettings(){
 const active=state.tasks.filter(t=>versionAt(t,today)?.active),archived=state.tasks.filter(t=>!versionAt(t,today)?.active);
 main.innerHTML=hero('오래, 편안하게.','나의 기록은 내 기기에. 필요한 설정만 담았어요.','MAKE YOURSELF AT HOME')+
 `<section class="section-card"><h2>기록 백업</h2><p>기록은 이 기기에 저장되며 다른 기기에 자동으로 동기화되지 않아요. 휴대폰을 바꾸거나 앱·사이트 데이터를 지우기 전에 백업 파일을 ‘파일’ 앱에 보관해 주세요.</p><div class="button-group"><button class="button primary" data-action="export">백업 파일 내보내기</button><button class="button" data-action="import">백업 가져오기</button></div><input type="file" id="backup-file" accept=".json,application/json" hidden><p class="status-line">${state.lastBackup?'최근 백업 내보내기: '+esc(new Date(state.lastBackup).toLocaleString('ko-KR')):'아직 백업을 내보내지 않았어요.'}</p><p class="muted">내보낸 뒤 파일이 실제로 저장되었는지 확인해 주세요. 가져오기는 현재 기록을 백업 파일의 내용으로 교체합니다.</p></section>`+
 `<section class="section-card"><h2>사용 환경</h2><div class="settings-row"><div><strong>할 일 글씨 크게 보기</strong><small>체크리스트의 글씨를 키웁니다.</small></div><button class="switch" role="switch" aria-checked="${state.settings.largeText}" aria-label="할 일 글씨 크게 보기" data-action="large-text"><span></span></button></div><div class="settings-row"><div><strong>기록 보관 보호</strong><small>브라우저에 데이터의 지속 보관을 요청합니다.<br>기기 초기화·직접 삭제까지 막아주지는 않아요.</small></div><button class="button small" data-action="persist">보관 요청</button></div></section>`+
 `<section class="section-card"><h2>할 일 관리 <span class="muted">${active.length}개 사용 중</span></h2><p>보관한 할 일은 오늘부터 목록에서 숨겨집니다. 이전 날짜의 기록은 남아 있어요.</p>${active.map(t=>{const v=versionAt(t,today);return `<div class="settings-row"><div><strong>${esc(v.title)}</strong><small>${CATEGORIES[v.category]} · ${esc(repeatLabel(v))}</small></div><div class="controls"><button class="button small" data-action="edit" data-id="${esc(t.id)}">수정</button><button class="button small" data-action="archive" data-id="${esc(t.id)}">보관</button></div></div>`;}).join('')||'<p>사용 중인 할 일이 없어요.</p>'}<button class="text-button" data-action="add">＋ 새 할 일 추가</button>${archived.length?`<details><summary>보관한 할 일 ${archived.length}개</summary>${archived.map(t=>`<div class="settings-row"><strong>${esc(t.versions.at(-1).title)}</strong><button class="button small" data-action="restore" data-id="${esc(t.id)}">다시 사용</button></div>`).join('')}</details>`:''}</section>`+
 `<section class="section-card"><h2>홈 화면에 두고 쓰세요</h2><p>아이폰 사파리에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택해 주세요. 홈 화면에서 실행한 뒤 기록을 시작하는 것을 권합니다. 이미 사파리에 기록했다면 먼저 백업한 뒤 설치한 앱에서 가져와 주세요.</p><p>처음 열 때와 업데이트할 때는 인터넷이 필요해요. 아래에 ‘오프라인 사용 준비 완료’가 표시되면 인터넷 없이도 체크하고 기록할 수 있어요.</p><p class="status-line" id="offline-status">${storageStatus()}</p><div id="update-slot">${registration?.waiting?'<button class="button" data-action="update">새 버전 적용하기</button>':'<button class="button" data-action="check-update">업데이트 확인</button>'}</div></section>`+
 `<section class="section-card about"><h2>하루 <span class="muted">1.0.1</span></h2><p>비용 없이, 로그인 없이, 나만의 속도로.<br>체크 항목과 기록은 GitHub로 전송되지 않습니다. 앱을 닫았을 때 정해진 시간에 울리는 알림 기능은 포함하지 않습니다.</p><p><a href="https://github.com/dubdy7/daily-checklist" target="_blank" rel="noopener noreferrer">소스 코드와 사용 안내 ↗</a></p></section>`;
}
function openTask(id){
 const task=state.tasks.find(t=>t.id===id),v=task?versionAt(task,today):null;form.reset();form.elements.id.value=id||'';$('#dialog-title').textContent=id?'할 일 수정':'할 일 추가';
 form.elements.title.value=v?.title||'';form.elements.category.value=v?.category||'daily';form.elements.repeat.value=v?.repeat||'daily';form.elements.date.value=v?.date||(selected>today?selected:today);form.elements.date.min=today;
 $('.day-options').innerHTML=WEEK.map((w,i)=>`<label><input type="checkbox" name="days" value="${i}" ${v?.days.includes(i)?'checked':''}><span>${w}</span></label>`).join('');
 $('#archive-task').hidden=!id;$('#form-error').textContent='';repeatFields();dialog.showModal();form.elements.title.focus();
}
function repeatFields(){$('#weekdays').hidden=form.elements.repeat.value!=='custom';$('#once-label').hidden=form.elements.repeat.value!=='once';form.elements.date.required=form.elements.repeat.value==='once';}
function confirmAction(title,message,button='계속'){return new Promise(resolve=>{const box=$('#confirm-dialog');$('#confirm-title').textContent=title;$('#confirm-message').textContent=message;$('#confirm-ok').textContent=button;box.showModal();let settled=false;function finish(value){if(settled)return;settled=true;box.close();$('#confirm-ok').onclick=null;$('#confirm-cancel').onclick=null;box.removeEventListener('cancel',cancel);resolve(value);}function cancel(e){e.preventDefault();finish(false);}$('#confirm-ok').onclick=()=>finish(true);$('#confirm-cancel').onclick=()=>finish(false);box.addEventListener('cancel',cancel);});}
function downloadBackup(data,prefix='haru-backup') {const blob=new Blob([makeBackup(data)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${prefix}-${dayKey()}-${Date.now()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function exportBackup(){try{const current=await loadState();downloadBackup(current);await mutate(s=>{s.lastBackup=new Date().toISOString();});toast('백업 파일을 내보냈어요. 파일 저장을 확인해 주세요.');}catch(e){report(e);}}
async function archive(id){const task=state.tasks.find(t=>t.id===id);if(!task)return;const v=versionAt(task,today);if(!v)return;if(!await confirmAction('할 일을 보관할까요?','오늘부터 목록에서 숨겨집니다. 지난 기록은 남고, 설정에서 다시 사용할 수 있어요.','보관하기'))return;
 const ok=await mutate(s=>{const t=s.tasks.find(t=>t.id===id);const latest=versionAt(t,today);revise(t,{...latest,from:today,active:false});});if(ok){dialog.close();toast('할 일을 보관했어요.');}}
async function applyUpdate(){if(busy||dialog.open||$('#confirm-dialog').open){toast('열린 창을 닫고 다시 시도해 주세요.');return;}registration?.waiting?.postMessage({type:'APPLY_UPDATE'});}
async function action(name,id){
 if(name==='add')return openTask();if(name==='edit')return openTask(id);if(name==='archive')return archive(id);
 if(name==='toggle'){
  if(selected>today)return;const key=selected;const ok=await mutate(s=>{const item=itemsFor(s,key).find(t=>t.id===id);if(!item)return;const marks=s.records[key]||{};if(marks[id])delete marks[id];else marks[id]={title:item.title,category:item.category};if(Object.keys(marks).length)s.records[key]=marks;else delete s.records[key];});if(ok&&itemsFor(state,key).every(t=>t.done))toast('오늘의 약속을 모두 지켰어요. 수고했어요!');return;
 }
 if(name==='restore'){await mutate(s=>{const t=s.tasks.find(t=>t.id===id);if(!t)return;const v=versionAt(t,today)||t.versions.at(-1);revise(t,{...v,from:today,active:true,date:v.repeat==='once'?today:v.date});});return;}
 if(name==='prev-day'||name==='next-day'){const next=shiftDay(selected,name==='prev-day'?-1:1);if(validDay(next)){selected=next;render();}return;}
 if(name==='go-today'){selected=today;render();return;}
 if(name==='prev-month'||name==='next-month'){const [y,m]=month.split('-').map(Number),next=dayKey(new Date(y,m-1+(name==='prev-month'?-1:1),1,12)).slice(0,7);if(validDay(next+'-01')){month=next;render();}return;}
 if(name==='open-day'){tab='today';filter='all';render();return;}
 if(name==='export')return exportBackup();if(name==='import')return $('#backup-file').click();
 if(name==='large-text')return mutate(s=>{s.settings.largeText=!s.settings.largeText;});
 if(name==='persist'){try{const persistent=await navigator.storage?.persist?.();toast(persistent?'기록의 지속 보관이 허용됐어요. 백업도 함께 해주세요.':'자동 보관 보호가 허용되지 않았어요. 파일 백업을 이용해 주세요.');}catch{toast('이 브라우저에서는 파일 백업을 이용해 주세요.');}return;}
 if(name==='update')return applyUpdate();
 if(name==='check-update'){if(!navigator.onLine){toast('업데이트 확인에는 인터넷이 필요해요.');return;}try{if(!registration){await setupWorker();}await registration?.update();toast(registration?.waiting?'새 버전이 준비됐어요.':'업데이트를 확인했어요. 새 버전이 있으면 표시됩니다.');if(tab==='settings')render();}catch{toast('업데이트를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.');}return;}
 if(name==='confirm-import'){
  if(!backupCandidate)return;const candidate=backupCandidate;
  if(!await confirmAction('백업으로 복원할까요?',`현재 기록을 선택한 파일로 교체합니다.\n할 일 ${candidate.tasks.length}개 · 체크 기록 ${Object.keys(candidate.records).length}일\n\n현재 기록도 교체 직전에 복구용 파일로 내보냅니다. 파일을 보관해 주세요.`,'기록 복원'))return;
  const ok=await mutate(s=>{downloadBackup(s,'haru-before-restore');return structuredClone(candidate);});if(ok){backupCandidate=null;selected=today;toast('백업에서 기록을 복원했어요.');}return;
 }
}
main.addEventListener('click',e=>{
 const filterButton=e.target.closest('[data-filter]');if(filterButton){filter=filterButton.dataset.filter;render();return;}
 const day=e.target.closest('[data-day]');if(day){selected=day.dataset.day;render();return;}
 const button=e.target.closest('[data-action]');if(button)Promise.resolve(action(button.dataset.action,button.dataset.id)).catch(report);
});
main.addEventListener('change',async e=>{
 if(e.target.id==='jump-date'&&validDay(e.target.value)){selected=e.target.value;render();}
 if(e.target.id==='backup-file'){
  const file=e.target.files[0];if(!file)return;try{if(file.size>10*1024*1024)throw new Error('백업 파일은 10MB 이하만 가져올 수 있어요.');backupCandidate=readBackup(await file.text());await action('confirm-import');}catch(error){toast(error.message);}finally{backupCandidate=null;if($('#backup-file'))$('#backup-file').value='';}
 }
});
for(const button of document.querySelectorAll('[data-tab]'))button.addEventListener('click',()=>{tab=button.dataset.tab;if(tab==='history'){month=selected.slice(0,7);}render();window.scrollTo({top:0});});
$('#close-dialog').addEventListener('click',()=>dialog.close());$('#archive-task').addEventListener('click',()=>archive(form.elements.id.value).catch(report));form.elements.repeat.addEventListener('change',repeatFields);
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;const title=form.elements.title.value.trim(),repeat=form.elements.repeat.value,days=[...form.querySelectorAll('[name=days]:checked')].map(el=>Number(el.value)),date=form.elements.date.value,id=form.elements.id.value;
 if(!title){$('#form-error').textContent='할 일을 적어 주세요.';return;}if(repeat==='custom'&&!days.length){$('#form-error').textContent='반복할 요일을 하나 이상 선택해 주세요.';return;}if(repeat==='once'&&(!validDay(date)||date<today)){$('#form-error').textContent='오늘 이후의 날짜를 선택해 주세요.';return;}
 const revision={from:today,title,category:form.elements.category.value,repeat,days,date:repeat==='once'?date:null,active:true};
 const ok=await mutate(s=>{if(id){const task=s.tasks.find(t=>t.id===id);if(!task)throw new Error('할 일을 찾을 수 없습니다.');revise(task,revision);}else{s.tasks.push({id:crypto.randomUUID(),versions:[revision]});}});
 if(ok){dialog.close();toast(id?'오늘부터 변경한 내용이 적용돼요.':'할 일을 추가했어요.');}
});
channel?.addEventListener('message',async()=>{try{state=await loadState();render();}catch(e){report(e);}});
function checkDate(){const next=dayKey();if(next!==today){if(selected===today)selected=next;today=next;render();}}
setInterval(checkDate,30000);
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'){checkDate();try{state=await loadState();render();}catch(e){report(e);}}});
async function refreshOfflineStatus(){try{const ready=await navigator.serviceWorker.ready;const names=await caches.keys();offlineReady=!!ready.active&&names.some(n=>n.startsWith('haru-daily-checklist-'+new URL(ready.scope).pathname+'-'));}catch{offlineReady=false;}if(tab==='settings')render();}
async function setupWorker(){
 if(!('serviceWorker' in navigator))return;
 try{registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});refreshOfflineStatus();registration.addEventListener('updatefound',()=>{const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'){refreshOfflineStatus();if(navigator.serviceWorker.controller)toast('새 버전이 준비됐어요. 설정에서 적용할 수 있어요.');}});});if(registration.waiting&&tab==='settings')render();}catch(e){console.warn('Offline setup:',e);if(tab==='settings')render();}
}
let hadController=!!navigator.serviceWorker?.controller;
navigator.serviceWorker?.addEventListener('controllerchange',()=>{if(hadController)location.reload();else{hadController=true;refreshOfflineStatus();}});
window.addEventListener('online',()=>{if(tab==='settings')render();});window.addEventListener('offline',()=>{if(tab==='settings')render();});
try{await openStore();state=await loadState();render();setupWorker();}catch(error){console.error(error);main.innerHTML=hero('기록 저장소를 열지 못했어요.','안전하게 저장할 수 있는 환경이 필요합니다.')+'<div class="section-card"><h2>다시 열어 주세요</h2><p>일반 사파리 창 또는 홈 화면에 추가한 앱에서 실행해 주세요. 기기 저장 공간이 부족하다면 공간을 확보해 주세요. 기존 사이트 데이터를 삭제하기 전에는 백업 파일이 있는지 확인해 주세요.</p><button class="button" onclick="location.reload()">다시 시도</button></div>';}

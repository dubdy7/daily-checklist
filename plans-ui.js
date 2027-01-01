import {WEEK,dayKey,validDay,revise,planVersion,planDay,planStats,periodForecast,periodEnd} from './core.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors=[['파랑','#2563eb'],['보라','#7c3aed'],['분홍','#db2777'],['주황','#c2410c'],['초록','#15803d'],['청록','#0f766e'],['하늘','#0369a1'],['회색','#475569']];
const labels={complete:'완료',missed:'미완료',pending:'오늘 할 일',future:'예정',excluded:'제외',rest:'일정 없음'};
const monthOf=key=>key.slice(0,7);
function monthShift(month,offset){const [y,m]=month.split('-').map(Number);return dayKey(new Date(y,m-1+offset,1,12)).slice(0,7);}
function calendar(month,cell,prefix){
 const [y,m]=month.split('-').map(Number),first=new Date(y,m-1,1,12),count=new Date(y,m,0,12).getDate();
 return `<div class="calendar-top"><button type="button" class="icon-button" data-plan-action="${prefix}-prev" aria-label="${prefix==='editor'?'제외 날짜':'계획 기록'} 이전 달" ${month<='2000-01'?'disabled':''}>‹</button><h2>${y}년 ${m}월</h2><button type="button" class="icon-button" data-plan-action="${prefix}-next" aria-label="${prefix==='editor'?'제외 날짜':'계획 기록'} 다음 달" ${month>='2199-12'?'disabled':''}>›</button></div><div class="calendar plan-calendar">${WEEK.map(w=>`<span class="weekday">${w}</span>`).join('')}${'<span></span>'.repeat(first.getDay())}${Array.from({length:count},(_,i)=>cell(`${month}-${String(i+1).padStart(2,'0')}`,i+1)).join('')}</div>`;
}
export function createPlans({main,getState,mutate,toast,toggle,onNavigate=()=>{},onBack=()=>false}){
 let filter='period',detailId=null,detailMonth=monthOf(dayKey()),draft=null,editorMonth=detailMonth;
 const modal=document.createElement('dialog');modal.id='plan-dialog';modal.setAttribute('aria-labelledby','plan-dialog-title');document.body.append(modal);
 modal.addEventListener('close',()=>{const notice=modal.querySelector('#toast');if(notice){document.body.append(notice);notice.classList.remove('show');}});
 function activeVersion(task){return planVersion(task);}
 function render(){
  const state=getState(),today=dayKey();
  if(detailId){const task=state.tasks.find(t=>t.id===detailId);if(task&&activeVersion(task).plan){renderDetail(task);onNavigate();return;}detailId=null;}
  const plans=state.tasks.filter(t=>{const v=activeVersion(t);return v.active&&v.plan;});
  const selected=plans.filter(t=>activeVersion(t).plan.kind===filter);
  main.innerHTML=`<div class="page-heading"><h1>계획</h1><button class="button primary" data-plan-action="add">＋ 계획 추가</button></div><div class="plan-filters" role="group" aria-label="계획 종류"><button data-plan-action="period" aria-pressed="${filter==='period'}">기간 계획 <span>${plans.filter(t=>activeVersion(t).plan.kind==='period').length}</span></button><button data-plan-action="daily" aria-pressed="${filter==='daily'}">일일 <span>${plans.filter(t=>activeVersion(t).plan.kind==='daily').length}</span></button></div><div class="plan-cards">${selected.length?selected.map(task=>{
   const v=activeVersion(task),forecast=periodForecast(task,state.records,today),p=forecast?{...v.plan,end:forecast.end}:v.plan,stats=planStats(task,state.records,today),status=planDay(task,state.records,today,today);
   return `<button class="plan-card" style="--plan-color:${p.color}" data-plan-action="detail" data-plan-id="${task.id}"><div class="plan-card-top"><span class="plan-dot"></span><strong>${esc(v.title)}</strong><span class="plan-state">${forecast?.remaining===0?'완료':p.kind==='period'&&p.end<today?'기간 종료':p.start>today?'시작 전':labels[status]}</span></div><p>${p.start.replaceAll('-','.')} ${p.end?'– '+p.end.replaceAll('-','.'):'부터 · 매일'}</p><div class="plan-progress-label"><span>${stats.done} / ${stats.total}일 완료</span><strong>${stats.percent}%</strong></div><div class="progress-track" role="progressbar" aria-label="${esc(v.title)} 진행도" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${stats.percent}"><span style="width:${stats.percent}%"></span></div>${p.kind==='daily'?'<span class="plan-card-note">오늘까지의 예정일 기준</span>':''}</button>`;
  }).join(''):`<div class="plan-empty"><h2>${filter==='period'?'기간 계획':'일일 계획'}을 만들어 보세요</h2><p>${filter==='period'?'시작일과 수행 일수를 정하고<br>달력에서 쉬는 날을 선택하세요.':'매일 하고 싶은 일을 정하고<br>날짜별로 완료를 기록하세요.'}</p><button class="button" data-plan-action="add">계획 추가</button></div>`}</div>`;
  onNavigate();
 }
 function renderDetail(task){
  const state=getState(),today=dayKey(),v=activeVersion(task),forecast=periodForecast(task,state.records,today),p=forecast?{...v.plan,end:forecast.end}:v.plan,stats=planStats(task,state.records,today);
  main.innerHTML=`<div class="plan-detail" style="--plan-color:${p.color}"><button class="text-button" data-plan-action="back">‹ 계획 목록</button><div class="page-heading plan-detail-heading"><h1><span class="plan-dot"></span>${esc(v.title)}</h1><button class="button" data-plan-action="edit" data-plan-id="${task.id}">수정</button></div><p class="plan-period">${p.kind==='daily'?'일일 · ':''}${p.start.replaceAll('-','.')} ${p.end?'– '+p.end.replaceAll('-','.'):'부터'}</p>${forecast?`<p class="plan-help">${forecast.remaining?'예상 종료일':'완료일'} ${p.end.replaceAll('-','.')} · 남은 수행 일수 ${forecast.remaining}일</p>`:''}<section class="plan-overview" aria-label="계획 진행도"><div class="plan-progress-label"><span>${p.kind==='daily'?'오늘까지의 완료율':'전체 진행도'}</span><strong>${stats.percent}%</strong></div><div class="progress-track" role="progressbar" aria-label="계획 진행도" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${stats.percent}"><span style="width:${stats.percent}%"></span></div><div class="plan-stat-grid"><div><strong>${stats.done}</strong><span>완료</span></div><div><strong>${stats.missed}</strong><span>미완료</span></div><div><strong>${stats.pending}</strong><span>오늘 남음</span></div><div><strong>${stats.future}</strong><span>예정</span></div></div><p>${p.kind==='daily'?'시작일부터 오늘까지, 제외한 날을 뺀 '+stats.total+'일 중 ':forecast?'총 '+stats.total+'일 분량 중 ':'전체 기간에서 제외한 날을 뺀 '+stats.total+'일 중 '}${stats.done}일 완료</p></section><section class="plan-records" aria-label="날짜별 계획 기록">${calendar(detailMonth,(key,n)=>{
   const status=planDay(task,state.records,key,today),canToggle=['complete','pending','missed'].includes(status)&&key<=today;
   return `<button type="button" class="calendar-day plan-day ${status} ${key===today?'is-today':''}" data-plan-action="check" data-plan-id="${task.id}" data-plan-date="${key}" aria-label="${key} ${labels[status]}" ${canToggle?`aria-pressed="${status==='complete'}"`:'disabled'}><span>${n}</span><span class="plan-day-mark" aria-hidden="true">${status==='complete'?'✓':status==='missed'?'×':status==='excluded'?'−':status==='pending'?'○':status==='future'?'·':''}</span></button>`;
  },'detail')}<div class="plan-legend"><span><i class="legend-complete"></i>완료</span><span><i class="legend-missed"></i>미완료</span><span><i class="legend-future"></i>예정</span><span><i class="legend-excluded"></i>제외</span></div><p class="plan-help">오늘과 지난 날짜를 누르면 완료 기록을 바꿀 수 있습니다.</p></section></div>`;
 }
 function open(id){
  const today=dayKey(),task=id?getState().tasks.find(t=>t.id===id):null,v=task?activeVersion(task):null,p=v?.plan;
  draft={id:id||'',title:v?.title||'',kind:p?.kind||filter,start:p?.start||today,targetDays:p?.kind==='period'?(periodForecast(task,getState().records,today)?.total??planStats(task,getState().records,today).total)||1:7,color:p?.color||colors[0][1],excluded:new Set(p?.excluded||[])};
  editorMonth=monthOf(draft.start);drawEditor();modal.showModal();modal.querySelector('[name=plan-title]').focus();
 }
 function drawEditor(){
  modal.innerHTML=`<form id="plan-form"><div class="dialog-heading"><h2 id="plan-dialog-title">${draft.id?'계획 수정':'계획 추가'}</h2><button type="button" class="icon-button" data-plan-action="close" aria-label="계획 창 닫기">×</button></div><label>계획 이름<input name="plan-title" placeholder="예: 매일 수학 2강" maxlength="160" value="${esc(draft.title)}" required autocomplete="off"></label><label>계획 종류<select name="plan-kind"><option value="period" ${draft.kind==='period'?'selected':''}>기간 계획</option><option value="daily" ${draft.kind==='daily'?'selected':''}>일일 · 매일</option></select></label><div class="plan-date-inputs"><label>시작일<input type="date" name="plan-start" min="2000-01-01" max="2199-12-31" value="${draft.start}" required></label><label id="plan-days-label" ${draft.kind==='daily'?'hidden':''}>수행 일수<input type="number" inputmode="numeric" name="plan-days" min="1" max="75000" step="1" value="${draft.targetDays}" ${draft.kind==='period'?'required':'disabled'}></label></div><fieldset class="plan-colors"><legend>계획 색상</legend><div>${colors.map(([name,color])=>`<label style="--swatch:${color}"><input type="radio" name="plan-color" value="${color}" aria-label="${name}" ${draft.color===color?'checked':''}><span aria-hidden="true"></span></label>`).join('')}<label class="custom-color-label">직접 선택<input type="color" name="plan-custom-color" aria-label="직접 색상 선택" value="${draft.color}"></label></div></fieldset><section class="plan-exclusions" aria-label="계획에서 제외할 날짜"><h2>쉬는 날 선택</h2><p>쉬는 날은 수행 일수에 포함되지 않습니다.</p><div id="exclusion-calendar"></div><p id="plan-date-summary" role="status"></p></section><p class="plan-edit-note">${draft.id?'수정은 오늘부터 적용되며, 지난 기록은 유지됩니다.':'지난 날짜부터 시작하면 지난 미완료도 기록됩니다.'}</p><p class="form-error" id="plan-form-error" role="alert"></p><div class="dialog-actions">${draft.id?'<button type="button" class="button subtle" data-plan-action="archive">보관하기</button>':'<button type="button" class="button subtle" data-plan-action="close">취소</button>'}<button class="button primary" type="submit">계획 저장</button></div></form>`;
  drawExclusions();
 }
 function readDraft(){
  if(!draft)return;
  draft.title=modal.querySelector('[name=plan-title]').value;draft.kind=modal.querySelector('[name=plan-kind]').value;draft.start=modal.querySelector('[name=plan-start]').value;draft.targetDays=Number(modal.querySelector('[name=plan-days]').value);
  draft.color=modal.querySelector('[name=plan-custom-color]').value.toLowerCase();
 }
 function drawExclusions(){
  const eligible=key=>validDay(draft.start)&&key>=draft.start;
  modal.querySelector('#exclusion-calendar').innerHTML=calendar(editorMonth,(key,n)=>`<button type="button" class="calendar-day exclusion-day ${draft.excluded.has(key)?'excluded':'included'}" data-plan-action="exclude" data-plan-date="${key}" aria-label="${key} ${draft.excluded.has(key)?'제외됨':'포함됨'}" aria-pressed="${draft.excluded.has(key)}" ${!eligible(key)?'disabled':''}>${n}</button>`,'editor');
  const end=periodEnd(draft.start,draft.targetDays,draft.excluded);
  const excluded=[...draft.excluded].filter(key=>eligible(key)&&(draft.kind==='daily'||end&&key<=end)).length;
  // Use the same forecast as the saved plan, including past misses and edits.
  let forecast;
  if(draft.kind==='period'&&end){
   const state=getState(),today=dayKey(),original=state.tasks.find(t=>t.id===draft.id);
   const revision={from:draft.id?today:(draft.start<today?draft.start:today),active:true,plan:{kind:'period',rollover:true,start:draft.start,end,targetDays:draft.targetDays,excluded:[...draft.excluded]}};
   const task=original?{...original,versions:[...original.versions]}:{id:'preview',versions:[]};
   revise(task,revision);forecast=periodForecast(task,state.records,today);
  }
  modal.querySelector('#plan-date-summary').textContent=draft.kind==='daily'?`끝나는 날짜 없음 · ${excluded}일 제외`:!end?'수행 일수를 확인해 주세요.':`${draft.targetDays}일 수행 · ${forecast?.remaining===0?'완료일':'예상 종료일'} ${(forecast?.end||end).replaceAll('-','.')}`;
  modal.querySelector('#exclusion-calendar').style.setProperty('--plan-color',draft.color);
 }
 async function save(event){
  event.preventDefault();readDraft();const error=modal.querySelector('#plan-form-error'),today=dayKey();
  if(!draft.title.trim()){error.textContent='계획 이름을 입력해 주세요.';return;}
  if(!validDay(draft.start)){error.textContent='시작일을 확인해 주세요.';return;}
  const excluded=[...draft.excluded].filter(key=>key>=draft.start).sort();
  const end=draft.kind==='period'?periodEnd(draft.start,draft.targetDays,excluded):null;
  if(draft.kind==='period'&&!end){error.textContent='수행 일수를 하루 이상 입력하고 가능한 날짜 범위인지 확인해 주세요.';return;}
  const saving={...draft},id=draft.id||crypto.randomUUID(),revision={from:draft.id?today:(draft.start<today?draft.start:today),title:draft.title.trim(),category:'daily',repeat:draft.kind==='daily'?'daily':'period',days:[],date:null,active:true,plan:{...(draft.kind==='period'?{rollover:true,targetDays:draft.targetDays}:{}),kind:draft.kind,start:draft.start,end,color:draft.color,excluded}};
  const ok=await mutate(state=>{
   if(saving.id){const task=state.tasks.find(t=>t.id===saving.id);if(!task)throw new Error('계획을 찾을 수 없습니다.');revise(task,revision);}
   else state.tasks.push({id,versions:[revision]});
  });
  if(ok){filter=saving.kind;detailId=id;detailMonth=monthOf(saving.start>today?saving.start:today);modal.close();render();toast('계획을 저장했습니다.');}
 }
 async function handle(action,button){
  const id=button.dataset.planId;
  if(action==='period'||action==='daily'){filter=action;detailId=null;render();}
  else if(action==='add'||action==='edit')open(id);
  else if(action==='close')modal.close();
  else if(action==='detail'){detailId=id;const state=getState(),task=state.tasks.find(t=>t.id===id),p=activeVersion(task).plan,end=periodForecast(task,state.records)?.end||p.end;detailMonth=monthOf(dayKey()<p.start?p.start:end&&dayKey()>end?end:dayKey());render();}
  else if(action==='back'){if(!onBack()){detailId=null;render();}}
  else if(action==='check')await toggle(id,button.dataset.planDate);
  else if(action.startsWith('detail-')){detailMonth=monthShift(detailMonth,action.endsWith('prev')?-1:1);render();}
  else if(action.startsWith('editor-')){readDraft();editorMonth=monthShift(editorMonth,action.endsWith('prev')?-1:1);drawExclusions();}
  else if(action==='exclude'){readDraft();const key=button.dataset.planDate;draft.excluded.has(key)?draft.excluded.delete(key):draft.excluded.add(key);drawExclusions();const next=modal.querySelector(`[data-plan-date="${key}"]`);next?.focus();}
  else if(action==='archive'){
   const target=draft.id;
   const ok=await mutate(state=>{const task=state.tasks.find(t=>t.id===target);if(!task)throw new Error('계획을 찾을 수 없습니다.');revise(task,{...activeVersion(task),from:dayKey(),active:false});});
   if(ok){modal.close();detailId=null;render();toast('계획을 보관했습니다. 설정에서 다시 사용할 수 있습니다.');}
  }
 }
 function click(event){const button=event.target.closest('[data-plan-action]');if(!button)return false;handle(button.dataset.planAction,button).catch(error=>toast(error.message));return true;}
 modal.addEventListener('click',click);
 modal.addEventListener('submit',event=>save(event).catch(error=>{modal.querySelector('#plan-form-error').textContent=error.message;}));
 function syncColor(event){
  if(!['plan-color','plan-custom-color'].includes(event.target.name))return;
  draft.color=event.target.value.toLowerCase();
  modal.querySelector('[name=plan-custom-color]').value=draft.color;
  for(const radio of modal.querySelectorAll('[name=plan-color]'))radio.checked=radio.value===draft.color;
  drawExclusions();
 }
 modal.addEventListener('input',event=>{syncColor(event);if(event.target.name==='plan-days'){readDraft();drawExclusions();}});
 modal.addEventListener('change',event=>{
  readDraft();
  if(event.target.name==='plan-kind'){const label=modal.querySelector('#plan-days-label');label.hidden=draft.kind==='daily';modal.querySelector('[name=plan-days]').required=draft.kind==='period';modal.querySelector('[name=plan-days]').disabled=draft.kind==='daily';}
  if(event.target.name==='plan-start'){editorMonth=monthOf(validDay(draft.start)?draft.start:dayKey());}
  syncColor(event);
  drawExclusions();
 });
 return {render,click,open,getView:()=>({filter,detailId,detailMonth}),setView:view=>{filter=view.filter;detailId=view.detailId;detailMonth=view.detailMonth;},hasOpenDialog:()=>modal.open};
}



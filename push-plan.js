import {dayKey,itemsFor,versionAt,shiftDay,occurs,periodForecast,taskOccurs} from './core.js';
// Only anonymous schedule flags and completion leave this device. No task names.
export function notificationPlan(state,key=dayKey()){
 const days=new Set(),dates=new Set();
 for(const task of state.tasks){const v=versionAt(task,key);if(!v?.active)continue;
  // Expand dated plans to the existing server's anonymous date protocol.
  // The next 1,000 days are refreshed whenever the app syncs.
  if(v.plan){const forecast=periodForecast(task,state.records,key),end=forecast?.end||v.plan.end;for(let date=key,n=0;n<1000;n++,date=shiftDay(date,1)){if(end&&date>end)break;if(taskOccurs(task,state.records,date,key,forecast))dates.add(date);}continue;}
  if(v.repeat==='daily')for(let d=0;d<7;d++)days.add(d);else if(v.repeat==='weekdays')for(let d=1;d<=5;d++)days.add(d);else if(v.repeat==='custom')for(const d of v.days)days.add(d);else if(v.repeat==='once'&&v.date>=key)dates.add(v.date);}
 const items=itemsFor(state,key,key);
 return {plan:{days:[...days].sort(),dates:[...dates].sort().slice(0,1000)},day:key,complete:items.length===0||items.every(item=>item.done)};
}
export function pushMessage(state,payload,key=dayKey()){
 if(payload?.type==='test')return '테스트 알림입니다.';
 if(!state)return '오늘 체크리스트를 확인해 주세요.';
 const items=itemsFor(state,key,key),pending=items.filter(item=>!item.done).length;
 if(!items.length)return '오늘 예정된 할 일이 없습니다.';
 return pending?`오늘 할 일 ${pending}개가 남았습니다.`:'오늘 할 일을 모두 완료했습니다.';
}

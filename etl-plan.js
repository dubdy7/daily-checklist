import {shiftDay} from './core.js';

export const ETL_START='2026-12-28';
export const ETL_EXCLUDED=['2027-01-19','2027-01-20','2027-01-21','2027-01-22','2027-02-01','2027-02-02','2027-02-03','2027-02-04'];
export const ETL_COURSES=[
 {key:'math',name:'수학',total:64,perDay:2},
 {key:'physics',name:'물리',total:10,perDay:1},
 {key:'logic',name:'논리적 사고',total:10,perDay:1},
 {key:'writing',name:'글쓰기와 말하기',total:25,perDay:1},
 {key:'english',name:'영어',total:13,perDay:1}
];
export function etlTasks(){
 return ETL_COURSES.map(course=>{
  let end=ETL_START,remaining=Math.ceil(course.total/course.perDay);
  while(true){if(!ETL_EXCLUDED.includes(end))remaining--;if(!remaining)break;end=shiftDay(end,1);}
  return {id:'etl-2027-'+course.key,versions:[{from:ETL_START,title:course.name+' · 하루 '+course.perDay+'강 (총 '+course.total+'강)',category:'study',repeat:'period',days:[],date:null,active:true,plan:{kind:'period',start:ETL_START,end,color:'#15803d',excluded:ETL_EXCLUDED.filter(key=>key<=end)}}]};
 });
}
// Stable IDs make repeated imports safe, including edited or archived plans.
export function addEtlPlan(state){
 let added=0;
 for(const task of etlTasks())if(!state.tasks.some(existing=>existing.id===task.id)){state.tasks.push(task);added++;}
 return added;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,itemsFor,shiftDay,validateState,planStats} from '../core.js';
import {etlTasks,addEtlPlan,ETL_COURSES,ETL_EXCLUDED} from '../etl-plan.js';

test('December 28 plan schedules exactly 122 lectures and skips every excluded date',()=>{
 const state=freshState();assert.equal(addEtlPlan(state),5);validateState(state);
 assert.equal(itemsFor(state,'2026-12-27').length,0);
 assert.equal(itemsFor(state,'2026-12-28').length,5);
 assert.deepEqual(etlTasks().map(t=>t.versions[0].plan.end),['2027-02-05','2027-01-06','2027-01-06','2027-01-25','2027-01-09']);
 let lectures=0;
 for(const [index,task] of state.tasks.entries()){
  const course=ETL_COURSES[index],p=task.versions[0].plan;
  const days=planStats(task,{},'2026-12-27').total;
  assert.equal(days*course.perDay,course.total);lectures+=days*course.perDay;
  for(const key of ETL_EXCLUDED)assert.equal(itemsFor(state,key).some(t=>t.id===task.id),false);
  assert.equal(itemsFor(state,shiftDay(p.end,1)).some(t=>t.id===task.id),false);
 }
 assert.equal(lectures,122);
});

test('reimport keeps personal tasks, checks, settings, edited plans and archived plans',()=>{
 const state=freshState();addEtlPlan(state);
 state.tasks.push({id:'personal',versions:[{from:'2026-12-27',title:'기존 할 일',category:'daily',repeat:'daily',days:[],date:null,active:true}]});
 state.tasks[0].versions[0].title='수정한 수학';state.tasks[1].versions[0].active=false;
 state.records['2026-12-28']={'etl-2027-math':{title:'수학 완료',category:'study'}};
 state.settings.largeText=true;
 const before=structuredClone(state);
 assert.equal(addEtlPlan(state),0);assert.deepEqual(state,before);validateState(state);
});

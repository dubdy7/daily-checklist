import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,itemsFor,periodForecast,planStats,planDay,validateState,makeBackup,readBackup,revise} from '../core.js';
import {upgradePeriodPlans} from '../migrations.js';
import {etlTasks} from '../etl-plan.js';
import {notificationPlan} from '../push-plan.js';
function setup(extra={}){const state=freshState();state.tasks=[{id:'p',versions:[{from:'2026-12-28',title:'하루 2강',category:'study',repeat:'period',days:[],date:null,active:true,plan:{kind:'period',rollover:true,start:'2026-12-28',end:'2026-12-30',excluded:[],color:'#15803d',...extra}}]}];return state;}
function done(state,key){state.records[key]={p:{title:'하루 2강',category:'study'}};}
const forecast=(state,today)=>periodForecast(state.tasks[0],state.records,today);

test('unfinished today stays open; each missed day moves completion without increasing workload',()=>{
 const s=setup();assert.equal(forecast(s,'2026-12-28').end,'2026-12-30');
 assert.equal(forecast(s,'2026-12-29').end,'2026-12-31');
 assert.equal(forecast(s,'2026-12-30').end,'2027-01-01');
 assert.equal(forecast(s,'2026-12-30').total,3);
 assert.deepEqual(planStats(s.tasks[0],s.records,'2026-12-30'),{done:0,total:3,missed:2,pending:1,future:2,percent:0});
 assert.equal(itemsFor(s,'2027-01-01','2026-12-30').length,1);
 assert.equal(itemsFor(s,'2027-01-02','2026-12-30').length,0);
});
test('late correction brings the forecast forward and removing it postpones it again',()=>{
 const s=setup();done(s,'2026-12-28');assert.equal(forecast(s,'2026-12-30').end,'2026-12-31');
 done(s,'2026-12-29');assert.equal(forecast(s,'2026-12-30').end,'2026-12-30');
 done(s,'2026-12-30');assert.equal(forecast(s,'2026-12-31').remaining,0);
 assert.equal(itemsFor(s,'2026-12-31','2026-12-31').length,0);
 delete s.records['2026-12-29'];assert.equal(forecast(s,'2026-12-31').end,'2026-12-31');
 assert.equal(itemsFor(s,'2026-12-31','2026-12-31').length,1);
});
test('extensions skip future excluded dates, even beyond the baseline end',()=>{
 const s=setup({excluded:['2026-12-31','2027-01-01']});validateState(s);
 assert.equal(forecast(s,'2026-12-29').end,'2027-01-02');
 assert.equal(planDay(s.tasks[0],s.records,'2027-01-01','2026-12-29'),'excluded');
 assert.equal(itemsFor(s,'2027-01-01','2026-12-29').length,0);
 assert.equal(itemsFor(s,'2027-01-02','2026-12-29').length,1);
});
test('misses beyond the original end remain scheduled and repeated reads never extend twice',()=>{
 const s=setup();const original=structuredClone(s);
 for(let n=0;n<5;n++)assert.equal(forecast(s,'2027-01-04').end,'2027-01-06');
 assert.equal(planDay(s.tasks[0],s.records,'2027-01-02','2027-01-04'),'missed');
 assert.deepEqual(s,original);
 assert.deepEqual(readBackup(makeBackup(s)),s);
});
test('migration upgrades existing periods and restored backups while preserving IDs, records and daily plans',()=>{
 const s=setup();delete s.tasks[0].versions[0].plan.rollover;
 s.tasks.push({id:'daily',versions:[{...s.tasks[0].versions[0],repeat:'daily',plan:{kind:'daily',start:'2026-12-28',end:null,excluded:[],color:'#15803d'}}]});
 done(s,'2026-12-28');const records=structuredClone(s.records);
 assert.equal(upgradePeriodPlans(s),true);assert.equal(upgradePeriodPlans(s),false);
 assert.equal(s.tasks[0].versions[0].plan.rollover,true);assert.equal(s.tasks[1].versions[0].plan.rollover,undefined);
 assert.deepEqual(s.records,records);validateState(s);
});
test('archiving stops extension and dated edits keep prior completion history',()=>{
 const s=setup(),task=s.tasks[0];done(s,'2026-12-28');
 revise(task,{...structuredClone(task.versions[0]),from:'2026-12-30',title:'이름 변경'});
 assert.equal(forecast(s,'2026-12-30').total,3);assert.equal(forecast(s,'2026-12-30').end,'2026-12-31');
 revise(task,{...structuredClone(task.versions.at(-1)),from:'2026-12-31',active:false});
 assert.equal(itemsFor(s,'2027-01-01','2027-01-01').length,0);
 assert.equal(planStats(task,s.records,'2027-01-01').done,1);
});
test('eTL math miss moves finish to February 6 and all courses retain later trip exclusions',()=>{
 const s=freshState();s.tasks=etlTasks();
 for(let key='2026-12-28';key<='2027-01-31';){
  if(!s.tasks[0].versions[0].plan.excluded.includes(key)&&key!=='2026-12-28')s.records[key]={[s.tasks[0].id]:{title:'수학',category:'study'}};
  const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);key=d.toISOString().slice(0,10);
 }
 assert.equal(periodForecast(s.tasks[0],s.records,'2027-02-01').end,'2027-02-06');
 for(const task of s.tasks)assert.ok(task.versions[0].plan.excluded.includes('2027-02-04'));
 const old=freshState();old.tasks=etlTasks();for(const task of old.tasks){delete task.versions[0].plan.rollover;task.versions[0].plan.excluded=task.versions[0].plan.excluded.filter(key=>key<=task.versions[0].plan.end);}
 upgradePeriodPlans(old);for(const task of old.tasks)assert.ok(task.versions[0].plan.excluded.includes('2027-02-04'));
});
test('reminder schedule follows the shifted finish and omits excluded dates',()=>{
 const s=setup({excluded:['2026-12-31']});done(s,'2026-12-28');
 const result=notificationPlan(s,'2026-12-30');
 assert.deepEqual(result.plan.dates,['2026-12-30','2027-01-01']);
});

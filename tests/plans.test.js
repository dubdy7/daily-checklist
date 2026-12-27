import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,validateState,itemsFor,revise,planDay,planStats,makeBackup,readBackup,streakFor,weekFor} from '../core.js';
import {notificationPlan,pushMessage} from '../push-plan.js';
const version=(extra={})=>({from:'2026-12-25',title:'수학 2강',category:'daily',repeat:'period',days:[],date:null,active:true,plan:{kind:'period',start:'2026-12-25',end:'2026-12-29',excluded:['2026-12-26'],color:'#7c3aed'},...extra});
function setup(v=version()){const state=freshState();state.tasks=[{id:'math',versions:[v]}];return state;}
test('period boundaries include both endpoints and remove individually excluded dates',()=>{
 const state=setup();
 for(const [key,count] of [['2026-12-24',0],['2026-12-25',1],['2026-12-26',0],['2026-12-29',1],['2026-12-30',0]])assert.equal(itemsFor(state,key).length,count);
 assert.equal(itemsFor(state,'2026-12-25')[0].plan.color,'#7c3aed');
});
test('plan progress separates completed, missed, today, future, and excluded dates',()=>{
 const state=setup();state.records['2026-12-25']={math:{title:'수학 2강',category:'daily'}};
 assert.deepEqual(planStats(state.tasks[0],state.records,'2026-12-27'),{done:1,total:4,missed:0,pending:1,future:2,percent:25});
 assert.equal(planDay(state.tasks[0],state.records,'2026-12-26','2026-12-27'),'excluded');
 assert.equal(planDay(state.tasks[0],state.records,'2026-12-24','2026-12-27'),'rest');
 assert.equal(planStats(state.tasks[0],state.records,'2026-12-30').missed,3);
});
test('daily plans have no end and their progress denominator stops at today',()=>{
 const v=version({repeat:'daily',plan:{kind:'daily',start:'2026-12-25',end:null,excluded:['2026-12-26'],color:'#15803d'}}),state=setup(v);
 assert.equal(itemsFor(state,'2028-02-29').length,1);
 assert.deepEqual(planStats(state.tasks[0],state.records,'2026-12-27'),{done:0,total:2,missed:1,pending:1,future:0,percent:0});
 assert.equal(planStats(state.tasks[0],state.records,'2026-12-24').total,0);
});
test('editing or archiving a plan preserves earlier schedules, colors, names, and records',()=>{
 const state=setup(),task=state.tasks[0];
 state.records['2026-12-25']={math:{title:'수학 2강',category:'daily'}};
 revise(task,version({from:'2026-12-27',title:'수학 1강',plan:{kind:'period',start:'2026-12-27',end:'2026-12-28',excluded:[],color:'#2563eb'}}));
 assert.equal(itemsFor(state,'2026-12-25')[0].title,'수학 2강');
 assert.equal(itemsFor(state,'2026-12-25')[0].plan.color,'#7c3aed');
 assert.equal(itemsFor(state,'2026-12-26').length,0);
 assert.equal(itemsFor(state,'2026-12-29').length,0);
 assert.equal(planStats(task,state.records,'2026-12-27').total,3);
 revise(task,{...task.versions.at(-1),from:'2026-12-28',active:false});
 assert.equal(itemsFor(state,'2026-12-28').length,0);
 assert.equal(planStats(task,state.records,'2026-12-28').done,1);
});
test('plan metadata and exclusion dates survive validation and backup round trip',()=>{
 const state=setup();const restored=readBackup(makeBackup(state));assert.deepEqual(restored.tasks,state.tasks);
 assert.equal(planStats(restored.tasks[0],restored.records,'2026-12-27').total,4);
});
test('old checklist backups retain their exact data shape',()=>{
 const state=setup(version({repeat:'daily'}));delete state.tasks[0].versions[0].plan;
 assert.deepEqual(readBackup(makeBackup(state)),state);
});
test('invalid plan periods, exclusions, colors, and type combinations are rejected',()=>{
 for(const change of [{start:'2026-02-30'},{end:'2026-12-01'},{color:'red;display:none'},{excluded:['2026-12-01']},{excluded:['2026-12-26','2026-12-26']},{kind:'daily'}]){
  const state=setup();Object.assign(state.tasks[0].versions[0].plan,change);assert.throws(()=>validateState(state));
 }
 const state=setup();delete state.tasks[0].versions[0].plan;assert.throws(()=>validateState(state));
});
test('plans participate in streaks and local notifications without excluded-day failures',()=>{
 const state=setup();state.records['2026-12-25']={math:{title:'수학 2강',category:'daily'}};
 assert.equal(streakFor(state,'2026-12-26').count,1);
 assert.equal(weekFor(state,'2026-12-27').find(d=>d.key==='2026-12-26').status,'rest');
 assert.equal(pushMessage(state,{type:'reminder'},'2026-12-26'),'오늘 예정된 할 일이 없습니다.');
});
test('notification dates honor future starts, ends and exclusions without sending names or colors',()=>{
 const state=setup();const sent=notificationPlan(state,'2026-12-25');
 assert.deepEqual(sent.plan,{days:[],dates:['2026-12-25','2026-12-27','2026-12-28','2026-12-29']});
 assert.equal(JSON.stringify(sent).includes('수학'),false);assert.equal(JSON.stringify(sent).includes('7c3aed'),false);
 const daily=setup(version({repeat:'daily',plan:{kind:'daily',start:'2026-12-25',end:null,excluded:['2026-12-26'],color:'#15803d'}}));
 assert.equal(notificationPlan(daily,'2026-12-25').plan.dates.length,999);
});

test('converting a daily plan to a past period still counts its actual historical days',()=>{
 const state=setup(version({repeat:'daily',plan:{kind:'daily',start:'2026-12-25',end:null,excluded:[],color:'#15803d'}})),task=state.tasks[0];
 state.records['2026-12-26']={math:{title:'수학 2강',category:'daily'}};
 revise(task,version({from:'2026-12-27',plan:{kind:'period',start:'2026-12-25',end:'2026-12-25',excluded:[],color:'#2563eb'}}));
 assert.deepEqual(planStats(task,state.records,'2026-12-27'),{done:1,total:2,missed:1,pending:0,future:0,percent:50});
});

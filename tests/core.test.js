import test from 'node:test';
import assert from 'node:assert/strict';
import {dayKey,parseDay,validDay,shiftDay,freshState,versionAt,occurs,itemsFor,revise,validateState,readBackup,makeBackup,streakFor,reminderFor,weekFor} from '../core.js';
const revision=(overrides={})=>({from:'2026-12-27',title:'영단어 외우기',category:'study',active:true,repeat:'daily',days:[],date:null,...overrides});
const task=()=>({id:'task-1',versions:[revision()]});
test('local calendar days handle leap years and year rollover',()=>{assert.equal(shiftDay('2026-12-31',1),'2027-01-01');assert.equal(shiftDay('2028-02-28',1),'2028-02-29');assert.equal(shiftDay('2028-03-01',-1),'2028-02-29');assert.ok(validDay('2028-02-29'));assert.ok(!validDay('2027-02-29'));assert.ok(!validDay('2026-13-01'));assert.ok(!validDay('2026-2-01'));assert.equal(dayKey(parseDay('2026-12-27')),'2026-12-27');});
test('daily, weekdays, selected weekdays, and one-off schedules',()=>{assert.ok(occurs(revision(),'2026-12-27'));assert.ok(!occurs(revision({repeat:'weekdays'}),'2026-12-27'));assert.ok(occurs(revision({repeat:'weekdays'}),'2026-12-28'));assert.ok(occurs(revision({repeat:'custom',days:[0,3]}),'2026-12-27'));assert.ok(!occurs(revision({repeat:'custom',days:[0,3]}),'2026-12-28'));assert.ok(occurs(revision({repeat:'once',date:'2027-01-01'}),'2027-01-01'));assert.ok(!occurs(revision({repeat:'once',date:'2027-01-01'}),'2027-01-02'));});
test('editing, archiving and restoring preserve historical schedule',()=>{const s=freshState(),t=task();s.tasks.push(t);revise(t,revision({from:'2026-12-29',title:'수학 공부',repeat:'weekdays'}));revise(t,revision({from:'2026-12-30',active:false}));revise(t,revision({from:'2027-01-02',title:'다시 공부'}));assert.equal(itemsFor(s,'2026-12-26').length,0);assert.equal(itemsFor(s,'2026-12-28')[0].title,'영단어 외우기');assert.equal(itemsFor(s,'2026-12-29')[0].title,'수학 공부');assert.equal(itemsFor(s,'2026-12-31').length,0);assert.equal(itemsFor(s,'2027-01-02')[0].title,'다시 공부');assert.equal(versionAt(t,'2026-12-30').active,false);});
test('completed task snapshots survive same-day schedule edits and archive',()=>{const s=freshState(),t=task();s.tasks=[t];s.records['2026-12-27']={'task-1':{title:'영단어 외우기',category:'study'}};revise(t,revision({active:false,title:'다른 이름'}));assert.equal(itemsFor(s,'2026-12-27')[0].title,'영단어 외우기');assert.equal(itemsFor(s,'2026-12-27')[0].done,true);assert.equal(itemsFor(s,'2026-12-28').length,0);});
test('same-day revision replaces rather than duplicates',()=>{const t=task();revise(t,revision({title:'새 이름'}));assert.equal(t.versions.length,1);assert.equal(t.versions[0].title,'새 이름');});
test('backup roundtrip preserves records and unicode',()=>{const s=freshState();s.tasks=[task()];s.records['2026-12-27']={'task-1':{title:'영단어 📖',category:'study'}};assert.deepEqual(readBackup(makeBackup(s)),s);});
test('rejects malformed backups, impossible dates, duplicate and unsafe IDs',()=>{assert.throws(()=>readBackup('oops'));assert.throws(()=>readBackup('{"app":"other"}'));for(const modify of [s=>s.tasks.push(task(),task()),s=>s.tasks.push({...task(),id:'__proto__'}),s=>s.tasks.push({...task(),versions:[revision({from:'2026-02-30'})]}),s=>s.tasks.push({...task(),versions:[revision({repeat:'custom'})]}),s=>s.records['2026-02-30']={},s=>s.tasks.push({...task(),versions:[revision({title:' '})]})]){const s=freshState();modify(s);assert.throws(()=>validateState(s));}});
test('script-shaped task titles are data and remain unchanged',()=>{const s=freshState();s.tasks=[{...task(),versions:[revision({title:'<img src=x onerror=alert(1)>'})]}];assert.equal(readBackup(makeBackup(s)).tasks[0].versions[0].title,'<img src=x onerror=alert(1)>');});

function mark(s,key,id='task-1'){s.records[key]??={};s.records[key][id]={title:'영단어 외우기',category:'study'};}
test('streak starts only when every task for the day is complete',()=>{const s=freshState();s.tasks=[task(),{id:'task-2',versions:[revision()]}];assert.equal(streakFor(s,'2026-12-27').count,0);mark(s,'2026-12-27');assert.equal(streakFor(s,'2026-12-27').count,0);mark(s,'2026-12-27','task-2');assert.deepEqual(streakFor(s,'2026-12-27'),{count:1,completedToday:true,pending:0,total:2});});
test('unfinished today preserves yesterday streak until midnight',()=>{const s=freshState();s.tasks=[task()];mark(s,'2026-12-27');mark(s,'2026-12-28');assert.equal(streakFor(s,'2026-12-29').count,2);assert.equal(streakFor(s,'2026-12-30').count,0);});
test('completing today adds one and unchecking removes only today',()=>{const s=freshState();s.tasks=[task()];mark(s,'2026-12-27');mark(s,'2026-12-28');mark(s,'2026-12-29');assert.equal(streakFor(s,'2026-12-29').count,3);delete s.records['2026-12-29'];assert.equal(streakFor(s,'2026-12-29').count,2);});
test('missed scheduled days break streak and a new success starts at one',()=>{const s=freshState();s.tasks=[task()];mark(s,'2026-12-27');mark(s,'2026-12-29');assert.equal(streakFor(s,'2026-12-29').count,1);});
test('days without scheduled tasks preserve streak without adding days',()=>{const s=freshState();s.tasks=[{id:'task-1',versions:[revision({from:'2026-12-25',repeat:'weekdays'})]}];mark(s,'2026-12-25');assert.equal(streakFor(s,'2026-12-27').count,1);mark(s,'2026-12-28');assert.equal(streakFor(s,'2026-12-28').count,2);});
test('historical check correction recalculates streak from saved records',()=>{const s=freshState();s.tasks=[task()];mark(s,'2026-12-27');mark(s,'2026-12-29');assert.equal(streakFor(s,'2026-12-29').count,1);mark(s,'2026-12-28');assert.equal(streakFor(s,'2026-12-29').count,3);});
test('empty state and future-only tasks never create a false success',()=>{const s=freshState();assert.equal(streakFor(s,'2026-12-27').count,0);s.tasks=[{id:'task-1',versions:[revision({repeat:'once',date:'2027-01-01'})]}];assert.equal(streakFor(s,'2026-12-27').count,0);assert.equal(streakFor(s,'2026-12-27').completedToday,false);});
test('reminder starts at 18:00 local time and stops after completion',()=>{const s=freshState();s.tasks=[task()];assert.equal(reminderFor(s,new Date(2026,11,27,17,59)).due,false);assert.equal(reminderFor(s,new Date(2026,11,27,18,0)).due,true);assert.equal(reminderFor(s,new Date(2026,11,27,23,59)).pending,1);mark(s,'2026-12-27');assert.equal(reminderFor(s,new Date(2026,11,27,18,1)).due,false);assert.equal(reminderFor(freshState(),new Date(2026,11,27,18,1)).due,false);});

test('weekly view is Monday to Sunday across year and leap boundaries',()=>{const s=freshState();const week=weekFor(s,'2026-12-31');assert.equal(week[0].key,'2026-12-28');assert.equal(week[6].key,'2027-01-03');assert.deepEqual(week.map(day=>day.label),['월','화','수','목','금','토','일']);assert.equal(weekFor(s,'2028-03-01')[1].key,'2028-02-29');});
test('weekly circles distinguish completed, missed, today, and future days',()=>{const s=freshState();s.tasks=[{id:'task-1',versions:[revision({from:'2026-12-28'})]}];mark(s,'2026-12-28');const week=weekFor(s,'2026-12-30');assert.deepEqual(week.map(day=>day.status),['complete','missed','pending','future','future','future','future']);assert.equal(week[2].isToday,true);assert.equal(week.filter(day=>day.isToday).length,1);});
test('rest days never receive success checks and weekly view does not mutate data',()=>{const s=freshState();s.tasks=[{id:'task-1',versions:[revision({from:'2026-12-25',repeat:'weekdays'})]}];mark(s,'2026-12-25');const before=JSON.stringify(s),week=weekFor(s,'2026-12-27');assert.equal(week[4].status,'complete');assert.equal(week[5].status,'rest');assert.equal(week[6].status,'rest');assert.equal(JSON.stringify(s),before);assert.ok(weekFor(freshState(),'2026-12-27').every(day=>day.status!=='complete'));});


test('history summary and previous-week statuses agree on partial, missed, excluded and pending days',async()=>{
 const {daySummary,planDay}=await import('../core.js'),s=freshState(),today='2026-12-29';
 const v=revision({from:'2026-12-25',repeat:'period',plan:{kind:'period',start:'2026-12-25',end:'2026-12-27',rollover:true,excluded:['2026-12-26'],color:'#15803d'}});
 s.tasks=[{id:'task-1',versions:[v]},{id:'second',versions:[revision({from:'2026-12-25',repeat:'once',date:'2026-12-25'})]}];
 s.records['2026-12-25']={second:{title:'다른 할 일',category:'study'}};
 const before=structuredClone(s);
 assert.equal(daySummary(s,'2026-12-25',today).status,'missed');
 assert.equal(daySummary(s,'2026-12-25',today).done,1);
 assert.equal(daySummary(s,'2026-12-25',today).total,2);
 assert.equal(daySummary(s,'2026-12-26',today).status,'rest');
 assert.equal(daySummary(s,'2026-12-27',today).status,'missed');
 assert.equal(daySummary(s,'2026-12-28',today).status,'missed');
 assert.equal(daySummary(s,today,today).status,'pending');
 assert.equal(daySummary(s,'2026-12-30',today).status,'future');
 assert.equal(planDay(s.tasks[0],s.records,'2026-12-28',today),'missed');
 const previous=weekFor(s,today,'2026-12-25');
 assert.deepEqual(previous.slice(-3).map(d=>d.status),['missed','rest','missed']);
 assert.deepEqual(s,before);
 mark(s,'2026-12-25');
 s.records['2026-12-25'].second={title:'다른 할 일',category:'study'};
 assert.equal(daySummary(s,'2026-12-25',today).status,'complete');
 assert.equal(weekFor(s,today,'2026-12-25')[4].status,'complete');
});

test('history heat levels reflect completion without marking rest, future or today as missed',async()=>{
 const {historyLevel}=await import('../core.js');
 assert.deepEqual([0,1,2,3,4,5].map(done=>historyLevel({status:done===5?'complete':'missed',done,total:5})),['zero','low','medium','high','near','full']);
 assert.equal(historyLevel({status:'rest',done:0,total:0}),'rest');
 assert.equal(historyLevel({status:'future',done:0,total:2}),'future');
 assert.equal(historyLevel({status:'pending',done:0,total:2}),'open');
 assert.equal(historyLevel({status:'pending',done:1,total:2}),'medium');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlans} from '../plans-ui.js';
import {dayKey,freshState,itemsFor,validateState} from '../core.js';

test('color editor saves presets, input-only custom picks, and the final field value',async()=>{
 const today=dayKey(),state=freshState();
 state.tasks=[{id:'color',versions:[{from:today,title:'색상 확인',category:'daily',repeat:'daily',days:[],date:null,active:true,plan:{kind:'daily',start:today,end:null,color:'#2563eb',excluded:[]}}]}];
 const listeners={},fields=new Map(),radios=['#2563eb','#15803d'].map(value=>({value,checked:false}));
 const field=selector=>{if(!fields.has(selector))fields.set(selector,{value:'',textContent:'',focus(){},style:{setProperty(){}}});return fields.get(selector);};
 const modal={open:false,setAttribute(){},addEventListener(name,fn){listeners[name]=fn;},querySelector:field,querySelectorAll(){return radios;},showModal(){this.open=true;},close(){this.open=false;}};
 const original=globalThis.document;
 globalThis.document={createElement:()=>modal,body:{append(){}}};
 try{
  const ui=createPlans({main:{innerHTML:''},getState:()=>state,mutate:async fn=>{fn(state);return true;},toast(){},toggle(){},onNavigate(){}});
  ui.open('color');
  for(const [name,value] of Object.entries({'plan-title':'색상 확인','plan-kind':'daily','plan-start':today,'plan-days':'7','plan-custom-color':'#2563eb'}))field(`[name=${name}]`).value=value;
  radios[1].checked=true;
  listeners.input({target:{name:'plan-color',value:'#15803d'}});
  assert.equal(field('[name=plan-custom-color]').value,'#15803d');
  await listeners.submit({preventDefault(){}});
  assert.equal(itemsFor(validateState(state),today,today)[0].plan.color,'#15803d');
  ui.open('color');
  field('[name=plan-custom-color]').value='#e8b427';
  listeners.input({target:{name:'plan-custom-color',value:'#e8b427'}});
  assert.ok(radios.every(r=>!r.checked));
  await listeners.submit({preventDefault(){}});
  assert.equal(itemsFor(validateState(state),today,today)[0].plan.color,'#e8b427');
  ui.open('color');
  field('[name=plan-custom-color]').value='#db2777';
  await listeners.submit({preventDefault(){}});
  assert.equal(itemsFor(validateState(state),today,today)[0].plan.color,'#db2777');
 }finally{globalThis.document=original;}
});

test('period editor stores the requested days and skips rest dates without reducing the goal',async()=>{
 const today=dayKey(),state=freshState(),listeners={},fields=new Map();
 const field=selector=>{if(!fields.has(selector))fields.set(selector,{value:'',textContent:'',focus(){},style:{setProperty(){}}});return fields.get(selector);};
 const modal={open:false,setAttribute(){},addEventListener(name,fn){listeners[name]=fn;},querySelector:field,querySelectorAll(){return [];},showModal(){this.open=true;},close(){this.open=false;}};
 const original=globalThis.document;globalThis.document={createElement:()=>modal,body:{append(){}}};
 try{
  const ui=createPlans({main:{innerHTML:''},getState:()=>state,mutate:async fn=>{fn(state);return true;},toast(){},toggle(){}});
  ui.open();assert.ok(modal.innerHTML.includes('수행 일수'));assert.ok(!modal.innerHTML.includes('name="plan-end"'));
  for(const [name,value] of Object.entries({'plan-title':'3일 공부','plan-kind':'period','plan-start':today,'plan-days':'3','plan-custom-color':'#2563eb'}))field(`[name=${name}]`).value=value;
  listeners.change({target:{name:'plan-days'}});
  listeners.click({target:{closest:()=>({dataset:{planAction:'exclude',planDate:today}})}});
  await listeners.submit({preventDefault(){}});
  const p=state.tasks[0].versions[0].plan;assert.equal(p.targetDays,3);assert.deepEqual(p.excluded,[today]);assert.equal(validateState(state).tasks[0].versions[0].plan.targetDays,3);
  assert.match(field('#plan-date-summary').textContent,/3일 수행 · 예상 종료일/);
  assert.equal(itemsFor(state,today,today).length,0);
 }finally{globalThis.document=original;}
});

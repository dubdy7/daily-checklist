import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createNavigation,isBackSwipe} from '../navigation.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
function fixture(){
 let view={tab:'today',dialogs:[]},position=0;const entries=[];
 const host=new EventTarget();host.document=new EventTarget();host.navigator={standalone:true};host.matchMedia=()=>({matches:false});
 host.history={state:null,replaceState(s){this.state=structuredClone(s);entries[position]=this.state;},pushState(s){position++;entries.splice(position);entries[position]=structuredClone(s);this.state=entries[position];},back(){this.go(-1);},go(delta){if(position+delta<0||position+delta>=entries.length)return;position+=delta;this.state=entries[position];queueMicrotask(()=>{const event=new Event('popstate');event.state=this.state;host.dispatchEvent(event);});}};
 const navigation=createNavigation({read:()=>view,restore:value=>{view=value;},host});
 return {navigation,host,get view(){return view;},set(value){view=value;navigation.sync();},get count(){return entries.length;}};
}
test('view history restores the previous tab without writing checklist data',async()=>{
 const f=fixture();f.set({tab:'plans',dialogs:[]});f.set({tab:'streak',dialogs:[]});
 assert.equal(f.navigation.back(),true);await new Promise(queueMicrotask);assert.equal(f.view.tab,'plans');
 assert.equal(f.navigation.back(),true);await new Promise(queueMicrotask);assert.equal(f.view.tab,'today');assert.equal(f.navigation.back(),false);
});
test('data-only renders do not create history and closing a dialog returns to its parent',async()=>{
 const f=fixture();f.navigation.sync();assert.equal(f.count,1);
 f.set({tab:'today',dialogs:['settings-dialog']});assert.equal(f.count,2);
 f.set({tab:'today',dialogs:[]});await new Promise(queueMicrotask);assert.deepEqual(f.view.dialogs,[]);assert.equal(f.navigation.back(),false);
});
test('edge gesture rejects vertical scrolls, short drags and wrong direction',()=>{
 assert.equal(isBackSwipe(90,12),true);assert.equal(isBackSwipe(60,0),false);assert.equal(isBackSwipe(-100,0),false);assert.equal(isBackSwipe(100,70),false);
});
test('standalone edge swipe goes back but center, vertical and cancelled gestures do not',async()=>{
 const f=fixture();f.set({tab:'plans',dialogs:[]});
 function touch(type,x,y){const e=new Event(type,{cancelable:true});const point={identifier:1,clientX:x,clientY:y};e.touches=type==='touchend'?[]:[point];e.changedTouches=[point];f.host.document.dispatchEvent(e);}
 touch('touchstart',100,100);touch('touchend',220,100);await new Promise(queueMicrotask);assert.equal(f.view.tab,'plans');
 touch('touchstart',4,100);touch('touchmove',100,200);touch('touchend',120,200);await new Promise(queueMicrotask);assert.equal(f.view.tab,'plans');
 touch('touchstart',4,100);f.host.document.dispatchEvent(new Event('touchcancel'));touch('touchend',120,100);await new Promise(queueMicrotask);assert.equal(f.view.tab,'plans');
 touch('touchstart',4,100);touch('touchmove',100,105);touch('touchend',120,105);await new Promise(queueMicrotask);assert.equal(f.view.tab,'today');
});

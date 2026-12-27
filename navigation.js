// View history contains navigation only; checklist data never lives here.
export function isBackSwipe(dx,dy){return dx>=72&&Math.abs(dy)<=48&&dx>Math.abs(dy)*2;}
export function createNavigation({read,restore,host=window}){
 const token=crypto.randomUUID(),key='checklistNavigation';
 let index=0,entries=[structuredClone(read())],applying=false,pending=false;
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const write=(replace,snapshot)=>host.history[replace?'replaceState':'pushState']({...host.history.state,[key]:{token,index,snapshot}},'');
 write(true,entries[0]);
 function back(){if(index===0||pending)return false;pending=true;host.history.back();return true;}
 function sync(){
  if(applying||pending)return;
  const snapshot=structuredClone(read()),previous=entries[index];
  if(equal(snapshot,previous))return;
  const closing=(snapshot.dialogs?.length||0)<(previous.dialogs?.length||0);
  if(closing&&index>0&&equal(snapshot,entries[index-1])){back();return;}
  // Saves can change the underlying view while an editor is open. Keep that
  // editor as one history entry and replace it with the saved detail on close.
  if(closing||(snapshot.dialogs?.length&&equal(snapshot.dialogs,previous.dialogs))){entries[index]=snapshot;write(true,snapshot);return;}
  entries=entries.slice(0,index+1);entries.push(snapshot);index++;write(false,snapshot);
 }
 host.addEventListener('popstate',event=>{
  const saved=event.state?.[key];if(saved?.token!==token){pending=false;return;}
  index=saved.index;entries[index]=saved.snapshot;applying=true;pending=false;
  try{restore(structuredClone(saved.snapshot));}finally{queueMicrotask(()=>{applying=false;});}
 });
 // Safari handles its own browser edge gesture through the history above.
 // Home-screen apps need a touch gesture because browser chrome is absent.
 let touch=null;
 const standalone=()=>host.navigator.standalone===true||host.matchMedia('(display-mode: standalone)').matches;
 host.document.addEventListener('touchstart',event=>{
  touch=null;
  if(!standalone()||index===0||pending||event.touches.length!==1)return;
  const point=event.touches[0],target=event.target;
  if(point.clientX>24||target.closest?.('input,textarea,select,[contenteditable="true"], [role="slider"]'))return;
  touch={id:point.identifier,x:point.clientX,y:point.clientY,dx:0,dy:0};
 },{passive:true});
 host.document.addEventListener('touchmove',event=>{
  if(!touch)return;
  const point=[...event.touches].find(p=>p.identifier===touch.id);
  if(event.touches.length!==1||!point){touch=null;return;}
  touch.dx=point.clientX-touch.x;touch.dy=point.clientY-touch.y;
  if(touch.dx< -8||Math.abs(touch.dy)>48){touch=null;return;}
  if(touch.dx>12&&touch.dx>Math.abs(touch.dy)*2&&event.cancelable)event.preventDefault();
 },{passive:false});
 host.document.addEventListener('touchend',event=>{
  if(!touch)return;
  const point=[...event.changedTouches].find(p=>p.identifier===touch.id),start=touch;touch=null;
  if(point&&isBackSwipe(point.clientX-start.x,point.clientY-start.y))back();
 },{passive:true});
 host.document.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
 return {sync,back};
}

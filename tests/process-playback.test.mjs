import test from 'node:test';
import {PACE} from '../src/observation-speed.js';
import assert from 'node:assert/strict';
import {initialActivities} from '../src/activity-model.js';
import {chapterState} from '../src/fieldwork-model.js';
import {bindMeasure,measureAction,measureStatus} from '../src/freeze-measure.js';
import {bindCycle,cycleAction,cycleStatus,cycleView} from '../src/greenhouse-cycle.js';

// Exercise the real click listeners and animation callbacks. Pure model tests do
// not catch missing runtime dependencies between a control and its clock.
function playbackHarness(t,prefix){
 const old={document:globalThis.document,performance:globalThis.performance,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let now=0,id=0,paints=0,html=null;const frames=new Map(),cleanups=[];
 const events=()=>{
  const listeners=new Map();
  return {
   addEventListener(name,handler,{signal}={}){const list=listeners.get(name)||new Set();list.add(handler);listeners.set(name,list);signal?.addEventListener('abort',()=>list.delete(handler),{once:true});},
   dispatchEvent(event){for(const handler of [...(listeners.get(event.type)||[])])handler(event);}
  };
 };
 const action={dataset:{[prefix+'Action']:'wait'},disabled:false,focus(){},closest(selector){return selector===`[data-${prefix}-action]`?this:null;}};
 const pause={hidden:true,closest(selector){return selector===`[data-${prefix}-pause]`?this:null;}};
 const clock={textContent:''},progress={value:0},source={textContent:''},drops={innerHTML:''};
 // Once a view is mounted, only controls that are really in its markup can be found.
 const drawn=name=>html===null||html.includes(`data-${prefix}-${name}`);
 const host={...events(),querySelector(selector){
  if(selector===`[data-${prefix}-action="wait"]`||selector===`[data-${prefix}-action],[data-action="field-finish"]`)return action;
  if(selector===`[data-${prefix}-pause]`)return drawn('pause')?pause:null;
  if(selector===`[data-${prefix}-clock]`)return drawn('clock')?clock:null;
  if(selector===`[data-${prefix}-progress]`)return drawn('progress')?progress:null;
  if(selector==='[data-cycle-source]')return source;
  if(selector==='[data-cycle-droplets]')return drops;
  return null;
 },setAttribute(){},removeAttribute(){},set innerHTML(value){html=value;paints++;action.disabled=false;pause.hidden=true;}};
 const doc={...events(),hidden:false,dialog:false,querySelector(selector){return selector==='dialog[open]'&&this.dialog?{}:null;},getElementById(){return null;}};
 globalThis.document=doc;globalThis.performance={now:()=>now};
 globalThis.requestAnimationFrame=callback=>{frames.set(++id,callback);return id;};
 globalThis.cancelAnimationFrame=frame=>frames.delete(frame);
 t.after(()=>{for(const cleanup of cleanups)cleanup();Object.assign(globalThis,old);});
 return {host,doc,action,pause,progress,frames,clock,onCleanup:cleanup=>cleanups.push(cleanup),
  mount(view){html=view;},
  click(){host.dispatchEvent({type:'click',target:action});},
  advance(milliseconds){now+=milliseconds;const queued=[...frames.values()];frames.clear();for(const callback of queued)callback(now);},
  get paints(){return paints;}
 };
}

for(const pace of [.5,1,1.5,2]){const speed=pace*PACE; // engine rate
 test(`freezing and melting advance to the next stage at ${speed}×`,t=>{
  const h=playbackHarness(t,'measure'),f=initialActivities().freeze,settings={observationPace:pace};
  measureAction(f,'measure');f.predicted=true;measureAction(f,'load');
  let renders=0;
  const cleanup=bindMeasure(h.host,()=>f,{save(){},render(){renders++;h.action.disabled=false;h.pause.hidden=true;},reduced:()=>false,settings});h.onCleanup(cleanup);
  h.click();assert.equal(h.frames.size,1,'waiting schedules an animation');
  h.advance(1000/speed);assert.equal(measureStatus(f).time,50);assert.equal(measureStatus(f).stage,'cooling');
  h.advance(1000/speed);assert.equal(measureStatus(f).stage,'frozen');assert.equal(h.frames.size,0);assert.equal(renders,1);
  measureAction(f,'take');measureAction(f,'measure-ice');measureAction(f,'rest');
  h.click();h.advance(2000/speed);
  assert.equal(measureStatus(f).stage,'melted');assert.equal(renders,2);assert.equal(h.frames.size,0);
 });

 test(`greenhouse evaporation and condensation advance at ${speed}×`,t=>{
  const h=playbackHarness(t,'cycle'),c=chapterState(10),settings={observationPace:pace};
  const commit=(step,time)=>cycleAction(c,{step,time});c.moves.cycleMissing='cold';
  h.mount(cycleView(c));const cleanup=bindCycle(h.host,()=>c,commit,()=>false,settings);h.onCleanup(cleanup);
  h.click();assert.equal(h.frames.size,1,'waiting schedules an animation');
  h.advance(2250/speed);assert.equal(cycleStatus(c).time,50);assert.equal(cycleStatus(c).stage,'evaporating');
  h.advance(2250/speed);assert.equal(cycleStatus(c).stage,'stalled');assert.equal(h.frames.size,0);assert.equal(h.paints,2,'the clock is drawn, then the result');
  commit('place-cold');
  h.click();h.advance(4500/speed);
  assert.equal(cycleStatus(c).stage,'collected');assert.equal(h.frames.size,1,'the drops run into the receiver');
  h.advance(3000);assert.equal(h.paints,4);assert.equal(h.frames.size,0);
 });
}

test('freezing resumes its saved progress, honors live speed changes, and cancels on leaving',t=>{
 const h=playbackHarness(t,'measure'),f=initialActivities().freeze,settings={observationPace:2};
 measureAction(f,'measure');f.predicted=true;measureAction(f,'load');
 const cleanup=bindMeasure(h.host,()=>f,{save(){},render(){h.action.disabled=false;h.pause.hidden=true;},reduced:()=>false,settings});h.onCleanup(cleanup);
 h.click();h.advance(125/PACE);assert.equal(f.processTime,12);
 h.doc.dispatchEvent(new Event('observation-stop'));
 assert.equal(h.frames.size,0);assert.equal(h.action.disabled,false);assert.equal(h.pause.hidden,true);
 h.advance(10000);assert.equal(f.processTime,12,'paused time is not counted');
 h.click();h.advance(125/PACE);assert.equal(f.processTime,24);
 settings.observationPace=1;h.advance(1000/PACE);assert.equal(f.processTime,74,'the new speed continues without resetting');
 cleanup();h.advance(10000);assert.equal(f.processTime,74);assert.equal(h.frames.size,0);
 h.click();assert.equal(h.frames.size,0,'old controls do nothing after navigation');
});

test('greenhouse pauses when hidden and does not retain callbacks after leaving',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10),settings={observationPace:2};
 const commit=(step,time)=>cycleAction(c,{step,time});
 h.mount(cycleView(c));const cleanup=bindCycle(h.host,()=>c,commit,()=>false,settings);h.onCleanup(cleanup);
 h.click();h.advance(450/PACE);assert.equal(cycleStatus(c).time,20);
 h.doc.hidden=true;h.doc.dispatchEvent(new Event('visibilitychange'));
 assert.equal(h.frames.size,0);h.advance(10000);assert.equal(cycleStatus(c).time,20);
 h.doc.hidden=false;h.click();h.advance(450/PACE);assert.equal(cycleStatus(c).time,40);
 cleanup();h.advance(10000);assert.equal(cycleStatus(c).time,40);assert.equal(h.frames.size,0);
 h.click();assert.equal(h.frames.size,0);
});

test('greenhouse fills the receiver after the second wait, before the comparison',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10);c.moves.cycleMissing='receiver';
 const commit=(step,time)=>cycleAction(c,{step,time});
 h.mount(cycleView(c));const cleanup=bindCycle(h.host,()=>c,commit,()=>false,{observationPace:1});h.onCleanup(cleanup);
 commit('wait',100);commit('place-receiver');assert.equal(cycleStatus(c).stage,'fixed');
 h.click();h.advance(10000);
 assert.equal(cycleStatus(c).stage,'collected');assert.equal(h.frames.size,1,'the receiver fills on screen');
 h.advance(3000);assert.equal(h.frames.size,0);
});

test('the first clock press after dragging a part works, but the click of the drag itself does not',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10);c.moves.cycleMissing='cold';cycleAction(c,{step:'wait',time:100});
 h.mount(cycleView(c));const cleanup=bindCycle(h.host,()=>c,(step,time)=>cycleAction(c,{step,time}),()=>false,{});h.onCleanup(cleanup);
 const part={dataset:{cyclePart:'cold'},classList:{add(){},remove(){}},style:{},closest(selector){return selector==='[data-cycle-part]'?this:null;}};
 h.doc.elementFromPoint=()=>({closest:()=>({dataset:{cycleDrop:'cold'}})});
 const pointer=(type,x)=>h.host.dispatchEvent({type,target:part,button:0,pointerId:1,clientX:x,clientY:0,preventDefault(){}});
 pointer('pointerdown',0);pointer('pointermove',80);pointer('pointerup',80);
 assert.equal(cycleStatus(c).stage,'fixed');
 h.click();assert.equal(cycleStatus(c).stage,'fixed');
 h.advance(400);h.click();assert.equal(cycleStatus(c).stage,'condensing');assert.equal(h.frames.size,1);
});

// A child's short drag of the container that lands nowhere gets no click; the next button tap must still count.
test('activity 3: the first tap after a short container drag works',t=>{
 const h=playbackHarness(t,'measure'),f=initialActivities().freeze;let renders=0;
 Object.assign(h.host,{querySelectorAll:()=>[],classList:{add(){},remove(){}}});
 const cleanup=bindMeasure(h.host,()=>f,{save(){},render(){renders++;},reduced:()=>true,settings:{}});h.onCleanup(cleanup);
 const item={dataset:{},classList:{add(){},remove(){}},style:{},setPointerCapture(){},closest(selector){return selector==='[data-measure-drag]'?this:null;}};
 const pointer=(type,x)=>h.host.dispatchEvent({type,target:item,button:0,pointerId:1,clientX:x,clientY:0,preventDefault(){}});
 pointer('pointerdown',100);pointer('pointermove',55);pointer('pointerup',55);
 h.advance(400);h.click();
 assert.equal(renders,1,'the measure button answered the first tap');
});

test('leaving during greenhouse wiping cancels preparation',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10);
 h.mount(cycleView(c));const cleanup=bindCycle(h.host,()=>c,(step,time)=>cycleAction(c,{step,time}),()=>false,{});
 h.action.dataset.cycleAction='prepare';h.click();cleanup();h.advance(3000);
 assert.equal(cycleStatus(c).stage,'start');assert.equal(h.frames.size,0);
});

test('only the current greenhouse time step starts its clock, once per wait',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10);c.moves.cycleMissing='receiver';
 const commit=(step,time)=>cycleAction(c,{step,time});
 h.mount(cycleView(c));h.onCleanup(bindCycle(h.host,()=>c,commit,()=>false,{}));
 const label={closest:selector=>selector==='[data-cycle-start]'?label:null};
 const press=()=>h.host.dispatchEvent({type:'click',target:label});
 for(const [text,active,next] of [['시간 보내기','evaporating','stalled'],['다시 시간 보내기','condensing','collected']]){
  const html=cycleView(c);
  assert.equal(html.match(/data-cycle-start/g)?.length,1);
  assert.ok(html.includes('data-cycle-start>'+text+'</button>'));
  press();press();assert.equal(cycleStatus(c).stage,active);assert.equal(h.frames.size,1);
  h.advance(6200);assert.equal(cycleStatus(c).stage,next);
  assert.doesNotMatch(cycleView(c),/data-cycle-start/);
  if(next==='stalled')commit('place-receiver');
 }
});

test('a new press immediately after greenhouse placement is distinct from the trailing drag click',t=>{
 const h=playbackHarness(t,'cycle'),c=chapterState(10);c.moves.cycleMissing='cold';
 const commit=(step,time)=>cycleAction(c,{step,time});
 commit('wait',100);h.mount(cycleView(c));h.onCleanup(bindCycle(h.host,()=>c,commit,()=>false,{}));
 const part={dataset:{cyclePart:'cold'},classList:{add(){},remove(){}},style:{},closest(selector){return selector==='[data-cycle-part]'?this:null;}};
 h.doc.elementFromPoint=()=>({closest:()=>({dataset:{cycleDrop:'cold'}})});
 const send=(type,x,target=part)=>h.host.dispatchEvent({type,target,button:0,pointerId:1,clientX:x,clientY:0,preventDefault(){}});
 send('pointerdown',0);send('pointermove',80);send('pointerup',80);
 h.click();assert.equal(cycleStatus(c).stage,'fixed','ignore the stray click from release');
 h.advance(75);send('pointerdown',160,h.action);send('pointerup',160,h.action);h.click();
 assert.equal(cycleStatus(c).stage,'condensing');assert.equal(h.frames.size,1);
});

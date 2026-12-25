import test from 'node:test';
import assert from 'node:assert/strict';
import {initialActivities,activityReady,heatingTrial,pipeTrial,dryTrace,dewTrial,sortCards,validateActivities} from '../src/activity-model.js';
import {state} from '../src/state.js';
import {measureAction} from '../src/freeze-measure.js';
import {activityView,handleActivity,getActivityProgress} from '../src/activities.js';

test('pouring guidance follows the next unfinished comparison and keeps the other vessel usable',()=>{
 const before=structuredClone({activities:state.activities,inquiry:state.inquiry});
 try{
  state.activities=initialActivities();
  state.activities.observe.pours=['tall'];
  state.inquiry.pours={tall:100,wide:0};state.inquiry.pourTarget='tall';
  assert.match(getActivityProgress(1).instruction,/넓은 그릇/);
  assert.match(activityView(1),/id="hold-pour" disabled/);
  state.inquiry.pourTarget='wide';
  assert.doesNotMatch(activityView(1),/id="hold-pour" disabled/);
  state.activities.observe.pours.push('wide');state.inquiry.pours.wide=100;
  assert.match(getActivityProgress(1).instruction,/물의 양을 비교/);
  state.inquiry.pourCheck='same';
  assert.match(getActivityProgress(1).instruction,/얼음도 옮겨 보기/);
  state.activities.observe.step=1;state.activities.observe.iceMoved=true;
  assert.match(getActivityProgress(1).instruction,/사라지는 물을 찾아보자/);
 }finally{Object.assign(state,before);}
});

test('pipe comparison guidance matches meaningful condition changes',()=>{
 const before=state.activities;
 try{
  state.activities=initialActivities();
  state.activities.pipe.trials=[pipeTrial(95),pipeTrial(95)];
  assert.equal(getActivityProgress(4).steps[1].done,false);
  state.activities.pipe.trials.push(pipeTrial(90));
  assert.equal(getActivityProgress(4).steps[1].done,false,'nearly full still lacks the reserved space');
  state.activities.pipe.trials.push(pipeTrial(70));
  assert.equal(getActivityProgress(4).steps[1].done,true);
 }finally{state.activities=before;}
});

test('unheated identical cups lose equal water at every observation time',()=>{
 for(let time=0;time<=100;time+=5){const t=heatingTrial(0,time);assert.equal(t.room,t.heated);assert.equal(t.boiling,false);}
 assert.equal(heatingTrial(100,0).boiling,false);
 assert.equal(heatingTrial(100,20).boiling,false);
 assert.equal(heatingTrial(100,80).boiling,true);
});
test('same drawing with less water dries first, and rewinding restores the trace',()=>{
 assert.equal(dryTrace('thin',60),0);assert.ok(dryTrace('thick',60)>0);
 assert.equal(dryTrace('thin',0),1);assert.equal(dryTrace('thick',110),0);
});
test('cold and room-temperature controls differ, with outside droplets adding mass',()=>{
 assert.equal(dewTrial(0).mass,250);assert.equal(dewTrial(80,false).drops,0);
 assert.equal(dewTrial(80,false).mass,250);assert.ok(dewTrial(80).mass>250);
 assert.equal(dewTrial(80).drops,16);
});
test('the space experiment needs a tube that ran out of room as well as one that did not',()=>{
 const a=initialActivities();a.pipe.trials=[pipeTrial(60),pipeTrial(70)];a.pipe.chosen=1;a.pipe.marked=true;
 assert.equal(activityReady(4,a),false,'two roomy tubes never showed what goes wrong');
 a.pipe.trials.push(pipeTrial(90));assert.equal(activityReady(4,a),true);
});
test('a new freeze clears the earlier mark and an unknown tube changes nothing',()=>{
 const before=state.activities;
 try{
  state.activities=initialActivities();const a=state.activities,ctx={render(){}},act=action=>assert.equal(handleActivity(`act-${action}`,ctx),true);
  a.pipe.fill=95;act('pipe-test');a.pipe.fill=70;act('pipe-test');act('pipe-mark-1');assert.equal(a.pipe.marked,true);
  act('pipe-test');assert.equal(a.pipe.marked,false);assert.equal(a.pipe.chosen,-1);
  act('pipe-mark-9');assert.equal(a.pipe.marked,false);
 }finally{state.activities=before;}
});
test('repeated pipe trials do not substitute for a meaningfully changed condition',()=>{
 const a=initialActivities();a.pipe.trials=[pipeTrial(70),pipeTrial(70)];a.pipe.chosen=1;a.pipe.marked=true;
 assert.equal(activityReady(4,a),false);a.pipe.trials.unshift(pipeTrial(95));a.pipe.chosen=2;
 assert.equal(activityReady(4,a),true);a.pipe.chosen=0;assert.equal(activityReady(4,a),false);
});
test('all untouched activities remain incomplete and state copies are independent',()=>{
 const a=initialActivities(),b=initialActivities();a.observe.pours.push('tall');assert.deepEqual(b.observe.pours,[]);
 for(let n=1;n<=8;n++)assert.equal(!!activityReady(n,b),false);
 assert.equal(validateActivities(a),true);a.draw.strokes=[[[Infinity,0]]];assert.equal(validateActivities(a),false);
});
test('malformed saved observation measurements are rejected before rendering',()=>{
 const a=initialActivities();a.dew.records=[{kind:'before'}];assert.equal(validateActivities(a),false);
 a.dew.records=[];a.freeze.records=[{kind:'ice',level:'wrong',mass:100}];assert.equal(validateActivities(a),false);
 a.freeze.records=[];a.compare.records=[{}];assert.equal(validateActivities(a),false);
});
test('first eight activities render without completion or fabricated observation evidence',()=>{
 state.activities=initialActivities();for(let n=1;n<=8;n++){const html=activityView(n);assert.ok(html.includes(`activity-${n}`));assert.equal(getActivityProgress(n).steps.length,n===8?2:3);assert.ok(getActivityProgress(n).instruction);}
 assert.ok(activityView(8).includes('act-go-7'));assert.ok(!activityView(8).includes('ix-evidence-'));
});
test('complete interaction sequence requires observations, comparisons, and transfer',()=>{
 state.activities=initialActivities();const a=state.activities,completed={},pages=[],routes=[];
 const ctx={render(){},pageDone(n){pages.push(n);},go(n){routes.push(n);},complete(n,evidence){completed[n]=evidence;}};
 const act=action=>assert.equal(handleActivity(`act-${action}`,ctx),true);
 const put=(token,to)=>{act(`pick-${token}`);act(`place-${to}`);};
 act('complete-1');assert.equal(completed[1],undefined);
 put('jug','tall');put('jug','wide');act('observe-step-1');put('ice','dish');act('observe-step-2');act('wet-cloth');a.observe.time=90;act('observe-record');act('next-1');
 assert.deepEqual(pages,[1]);assert.deepEqual(routes,[2]);
 put('card:ice','bin:gas');assert.equal(a.sort.placed.ice,undefined);
 for(const c of sortCards)put(`card:${c.id}`,`bin:${c.type}`);
 act('complete-1');assert.equal(completed[1].records.length,6);
 put('icepack','freeze-cup');assert.equal(a.freeze.phase,'water');
 put('measure-cup','scale');act('freeze-guess-66');assert.equal(a.freeze.prediction,66);
 put('warm','freeze-cup');assert.equal(a.freeze.phase,'water');
 put('icepack','freeze-cup');assert.equal(a.freeze.records.length,1,'a pack cannot stand in for a freezer process');
 for(const step of ['load','wait','take','measure-ice','rest','wait','measure-melt'])measureAction(a.freeze,step,100);
 assert.equal(activityReady(3,a),false,'compare after all measurements');measureAction(a.freeze,'compare');assert.equal(activityReady(3,a),true);
 const leaving=routes.length;act('next-3');assert.equal(routes.length,leaving,'the pipe talk comes before leaving the experiment');
 act('talk-chill');act('talk-pipe-burst');act('next-3');
 a.pipe.fill=95;act('pipe-test');assert.equal(activityReady(4,a),false);a.pipe.fill=70;act('pipe-test');assert.equal(activityReady(4,a),false,'the empty space still has to be found');
 act('pipe-mark-0');assert.equal(a.pipe.marked,false,'a popped tube has no room to point at');assert.equal(activityReady(4,a),false);
 act('pipe-mark-1');assert.equal(a.pipe.marked,true);assert.equal(a.pipe.chosen,1);assert.equal(activityReady(4,a),true);
 act('complete-2');
 assert.equal(completed[2].safeFill,70);assert.equal(completed[2].measurements.length,3);
 act('draw-example');for(const time of [0,40,90]){a.draw.time=time;act('draw-record');}
 act('draw-faster-thick');assert.equal(a.draw.faster,'');act('draw-faster-thin');put('drawing-water','drawing-air');act('next-5');
 a.compare.heat=100;a.compare.time=80;act('heat-record');assert.equal(a.compare.records.length,0);
 a.compare.heat=0;a.compare.time=40;act('heat-record');a.compare.heat=100;a.compare.time=80;act('heat-record');
 for(const site of ['surface','inside','level'])put('lens',site);put('heated-water','heat-air');act('complete-3');
 assert.equal(completed[3].trials[0].room,completed[3].trials[0].heated);assert.equal(completed[3].trials[1].boiling,true);
 act('dew-wipe-cold');act('dew-wipe-room');act('dew-seal');act('dew-record');a.dew.time=80;act('dew-record');
 assert.equal(activityReady(7,a),true);act('dew-wipe-cold');a.dew.againTime=80;act('dew-again');act('next-7');
 act('bottle-wipe');assert.equal(a.explain.bottleWiped,false,'review the cup observations before applying them');
 act('cup-summary');assert.equal(a.explain.summarySeen,false,'the summary waits for my three-slot explanation');
 a.explain.chain=['air','cold','drops'];act('cup-summary');assert.equal(a.explain.summarySeen,true);
 assert.deepEqual(getActivityProgress(8).steps.map(s=>s.done),[true,true]);
 act('complete-4');assert.ok(completed[4]);assert.equal(completed[4].transfer,'');act('bottle-wipe');a.explain.time=80;act('transfer-record');act('complete-4');
 assert.equal(completed[4].reobserved,true);assert.equal(completed[4].snapshots[1].cold.drops,16);
 assert.equal(completed[4].mass,'250.0 g → 251.6 g');assert.deepEqual(pages,[1,3,5,7]);assert.deepEqual(routes,[2,4,6,8]);
 for(let n=1;n<=8;n++){assert.equal(activityReady(n,a),true,`screen ${n}`);assert.ok(activityView(n));}
 assert.equal(validateActivities(a),true);
});


test('classifying one real example of each state is sufficient without inventing other records',()=>{
 const a=initialActivities();a.sort.placed={frost:'solid',rain:'liquid'};assert.equal(activityReady(2,a),false);a.sort.placed.laundry='gas';assert.equal(activityReady(2,a),true);assert.equal(Object.keys(a.sort.placed).length,3);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {funnelSeat,rampTilt,liveRun} from '../src/workshop-controls.js';
import {workshopView,handleWorkshop,finalView} from '../src/workshop.js';
import {state,initialState} from '../src/state.js';
import {targetParts,testCollector,defaultParts,currentTrialValid} from '../src/domain.js';
import {workshopProgress,mapEntryScreen} from '../src/journey.js';
import {newDiagnosis} from '../src/collector-model.js';

const toastBox={textContent:'',classList:{add(){},remove(){}}};
globalThis.document??={addEventListener(){},querySelector(sel){return sel==='#toast'?toastBox:null;},getElementById(){return null;}};
const ctx={render(){},go(route){this.route=route;},pageDone(){}};
const fresh=()=>{Object.assign(state,initialState());return state.lab.workshop;};
const fixes=['toggle-cold','ramp-tilt','funnel-fix'];
const finish=()=>fixes.forEach(action=>handleWorkshop(action,ctx));

test('the seat a child aims for is the model\'s working design',()=>{
 assert.deepEqual(funnelSeat(targetParts.ramp),targetParts.funnel);
 assert.equal(testCollector(targetParts,true,rampTilt).ok,true);
});
test('stage 9 starts with all the fixed parts aligned and the funnel to the side',()=>{
 const start=defaultParts();
 for(const key of ['plate','ramp','tube','bucket'])assert.deepEqual(start[key],targetParts[key]);
 assert.notDeepEqual(start.funnel,targetParts.funnel);
});
test('one tap per condition, with an immediate measured result and no separate quiz or repeat test',()=>{
 const s=fresh();
 assert.doesNotMatch(workshopView(),/data-action="(test-workshop|stop-|why-|three-device|complete-5)/);
 for(const action of fixes)assert.ok(workshopView().includes('data-action="'+action+'"'));
 handleWorkshop('toggle-cold',ctx);
 assert.deepEqual(s.trials.map(t=>t.generated),[0,100]);
 assert.equal(liveRun(s).retained,100);assert.equal(currentTrialValid(s),false);
 handleWorkshop('ramp-tilt',ctx);
 assert.equal(liveRun(s).lost,100);assert.equal(currentTrialValid(s),false);
 handleWorkshop('funnel-fix',ctx);
 assert.equal(liveRun(s).collected,100);assert.equal(currentTrialValid(s),true);
 assert.equal(s.trials.length,4);
 assert.match(workshopView(),/data-action="complete-5"/);assert.match(workshopView(),/data-action="three-device"/);
 assert.equal(workshopProgress(9).steps.every(step=>step.done),true);
});
test('finishing stage 9 records a design stage 10 can repair',()=>{
 const s=fresh();
 finish();
 handleWorkshop('complete-5',ctx);
 assert.equal(ctx.route,10);assert.deepEqual(state.evidence[5].parts,targetParts);assert.equal(state.evidence[5].result.ok,true);
 assert.ok(s.trials.length>=3);
});
test('all six orders work, including double taps and early funnel placement',()=>{
 for(const first of fixes)for(const second of fixes.filter(x=>x!==first)){
  const s=fresh(),order=[first,second,fixes.find(x=>x!==first&&x!==second)];
  for(const [i,action] of order.entries()){
   handleWorkshop(action,ctx);
   const measured=structuredClone(s);
   handleWorkshop(action,ctx);
   assert.deepEqual(s,measured,'a repeat tap must not undo a fix');
   assert.equal(currentTrialValid(s),i===2);
   assert.equal(workshopProgress(9).steps.filter(x=>x.done).length,i+1);
  }
  assert.deepEqual(s.parts,targetParts);
 }
});
test('teacher observation waits for the child at every edit',async()=>{
 const {observationStep}=await import('../src/observation-play.js');
 const {assistStep}=await import('../src/stage-assist.js');
 const {experimentMove}=await import('../src/stage-guide.js');
 const s=fresh();state.route=9;state.settings.autoObservation=true;
 for(const a of fixes){
  assert.equal(observationStep(9,state),null);assert.equal(assistStep(9,state),null);
  assert.equal(experimentMove(9,state).kind,'tap');
  handleWorkshop(a,ctx);
 }
 assert.equal(currentTrialValid(s),true);
 assert.equal(experimentMove(9,state).kind,'next');
});
test('resume an old failed trial, a pending edit, or a successful design without comparison',()=>{
 const s=fresh();
 s.cold=true;s.trials.push(testCollector(s.parts,true,0));
 handleWorkshop('ramp-tilt',ctx);
 handleWorkshop('funnel-fix',ctx);
 assert.equal(currentTrialValid(s),true);
 const t=fresh();t.cold=true;t.angle=rampTilt;
 t.trials.push(testCollector(t.parts,true,0));
 handleWorkshop('funnel-fix',ctx);
 assert.equal(t.trials.at(-2).lost,100);assert.equal(currentTrialValid(t),true);
 const u=fresh();u.cold=true;u.angle=rampTilt;u.parts=structuredClone(targetParts);
 u.trials=[testCollector(u.parts,true,rampTilt)];
 assert.equal(currentTrialValid(u),false);
 assert.match(workshopView(),/data-action="workshop-retry"/);
 handleWorkshop('workshop-retry',ctx);
 assert.equal(u.trials[0].ok,true);assert.equal(currentTrialValid(u),false);finish();assert.equal(currentTrialValid(u),true);
});
test('a misplaced funnel from an earlier drag snaps into place without losing the comparison',()=>{
 const s=fresh();s.cold=true;s.angle=rampTilt;s.parts.funnel.x=347;s.parts.funnel.y=160;
 s.trials=[testCollector(s.parts,true,rampTilt)];handleWorkshop('funnel-fix',ctx);
 assert.deepEqual(s.parts.funnel,targetParts.funnel);assert.equal(currentTrialValid(s),true);
 handleWorkshop('complete-5',ctx);assert.equal(state.evidence[5].comparison[0].design.parts.funnel.x,347);
});
test('retry changes only this design, leaving earned evidence intact',()=>{
 const s=fresh();finish();handleWorkshop('complete-5',ctx);
 state.lab.final.coreHeight=55;const evidence=structuredClone(state.evidence[5]);handleWorkshop('workshop-retry',ctx);
 assert.equal(s.cold,false);assert.equal(s.angle,0);assert.deepEqual(s.parts,defaultParts());
 assert.equal(currentTrialValid(s),false);assert.deepEqual(state.evidence[5],evidence);
 finish();handleWorkshop('complete-5',ctx);assert.equal(state.lab.final.coreHeight,55);
});
test('the moving diagram and the keyboard controls offer the same remaining choices',()=>{
 const s=fresh();
 for(const a of fixes){
  const html=workshopView();
  for(const action of fixes){
   const key='data-action="'+action+'"';
   assert.ok(html.includes('<button')&&html.includes(key));
   const activeRect=html.match(/<rect [^>]*data-action="[^"]+"[^>]*>/g)||[];
   assert.equal(activeRect.some(r=>r.includes(key)),fixes.indexOf(action)>=fixes.indexOf(a));
  }
  handleWorkshop(a,ctx);
 }
 assert.ok(liveRun(s).ok);assert.doesNotMatch(workshopView(),/data-tap/);
});
test('reduced motion shows the same result and older untested complete designs can finish',()=>{
 const s=fresh();state.settings.reduced=true;
 s.trials=[testCollector(s.parts,s.cold,s.angle)];
 Object.assign(s,{parts:structuredClone(targetParts),cold:true,angle:rampTilt});
 assert.match(workshopView(),/data-action="test-workshop"/);
 handleWorkshop('test-workshop',ctx);
 assert.equal(currentTrialValid(s),true);assert.match(workshopView(),/bench-fill/);
 assert.doesNotMatch(workshopView(),/<animate/);
});

test('core height buttons and valve controls invalidate a previous flow and respect bounds',()=>{
 fresh();
 finish();handleWorkshop('complete-5',ctx);
 finalView();
 const f=state.lab.final;
 handleWorkshop('core-lower',ctx);
 assert.equal(f.coreHeight,90,'connect and repair before adjusting the core');
 f.connected=true;f.diagnosis.resolved=true;f.tested=true;f.lever=100;
 handleWorkshop('core-lower',ctx);
 assert.equal(f.coreHeight,80);assert.equal(f.tested,false);assert.equal(f.lever,0);
 for(let i=0;i<12;i++)handleWorkshop('core-lower',ctx);
 assert.equal(f.coreHeight,25);
 for(let i=0;i<12;i++)handleWorkshop('core-raise',ctx);
 assert.equal(f.coreHeight,95);
 f.tested=true;f.lever=100;handleWorkshop('core-open-valve',ctx);
 assert.equal(f.valve,100);assert.equal(f.tested,false);assert.equal(f.lever,0);
 handleWorkshop('core-close-valve',ctx);assert.equal(f.valve,0);
});

test('choosing the cause after a successful repair unlocks the visible core connection',()=>{
 for(const fault of ['cooling','connection']){
  fresh();state.settings.sound=false;
  const design={parts:structuredClone(targetParts),cold:true,angle:20,result:testCollector(targetParts,true,20)};
  state.evidence[5]=design;
  const d=newDiagnosis(design,fault);state.lab.final.diagnosis=d;
  handleWorkshop('diagnosis-test',ctx);
  handleWorkshop('diagnose-'+(fault==='cooling'?'connection':'cooling'),ctx);
  handleWorkshop(fault==='cooling'?'core-cooling':'core-funnel',ctx);
  handleWorkshop('diagnosis-test',ctx);
  assert.equal(d.resolved,false);
  assert.match(finalView(),/class="core-connect-step"/);
  handleWorkshop('diagnose-'+fault,ctx);
  assert.equal(d.resolved,true,'the existing successful trial confirms the corrected cause');
  handleWorkshop('connect-core',ctx);
  assert.equal(state.lab.final.connected,true);
  d.working.angle=0;
  handleWorkshop('diagnose-'+fault,ctx);
  assert.equal(d.resolved,false,'a stale successful trial cannot approve a changed device');
 }
});

test('the map takes a child back to the unfinished final stage, not to stage 9 again',()=>{
 fresh();Object.assign(state,{completed:[1,2,3,4],pages:[1,2,3,4,5,6,7,8],restored:false});
 assert.equal(mapEntryScreen(5),9,'stage 9 not finished yet');
 state.completed.push(5);state.pages.push(9);
 assert.equal(mapEntryScreen(5),10,'stage 9 done, the final stage still open');
 state.restored=true;
 assert.equal(mapEntryScreen(5),9,'after the finale the island starts from stage 9');
 Object.assign(state,{completed:[1,2,3],pages:[1,2,3,4,5,6,7],restored:false});
 assert.equal(mapEntryScreen(4),8,'areas 1-4 keep their half-done stage');
 assert.equal(mapEntryScreen(3),5,'and start a finished area from its first stage');
});

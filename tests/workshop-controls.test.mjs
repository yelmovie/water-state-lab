import test from 'node:test';
import assert from 'node:assert/strict';
import {funnelSeat,rampTilt,workshopProbe,faultPart,gapMisses,liveRun} from '../src/workshop-controls.js';
import {workshopView,handleWorkshop,finalView} from '../src/workshop.js';
import {state,initialState} from '../src/state.js';
import {targetParts,testCollector,defaultParts,currentTrialValid} from '../src/domain.js';
import {workshopProgress} from '../src/journey.js';
import {newDiagnosis} from '../src/collector-model.js';

const toastBox={textContent:'',classList:{add(){},remove(){}}};
globalThis.document??={addEventListener(){},querySelector(sel){return sel==='#toast'?toastBox:null;},getElementById(){return null;}};
const ctx={render(){},go(route){this.route=route;},pageDone(){}};
const fresh=()=>{Object.assign(state,initialState());return state.lab.workshop;};
const run=s=>handleWorkshop('test-workshop',ctx);
// The child's path: tap where the water stopped, pick why, then use the fix that opened.
const fix=action=>{const p=workshopProbe(state.lab.workshop);handleWorkshop('stop-'+faultPart[p.fault],ctx);handleWorkshop('why-'+p.fault,ctx);handleWorkshop(action,ctx);};
const finish=()=>{run();fix('toggle-cold');run();fix('ramp-tilt');run();fix('funnel-fix');run();};

test('the seat a child aims for is the model\'s working design',()=>{
 assert.deepEqual(funnelSeat(targetParts.ramp),targetParts.funnel);
 assert.equal(testCollector(targetParts,true,rampTilt).ok,true);
});
test('stage 9 starts with only the ramp and funnel to fix',()=>{
 const start=defaultParts();
 for(const key of ['plate','ramp','tube','bucket'])assert.deepEqual(start[key],targetParts[key]);
 assert.notDeepEqual(start.funnel,targetParts.funnel);
});
test('each run asks where and why the water stopped before naming the reason, and three fixes finish the stage',()=>{
 const s=fresh();
 assert.doesNotMatch(workshopView(),/data-action="(toggle-cold|ramp-tilt|funnel-fix)"/,'no fix before the first run');
 run();
 assert.doesNotMatch(workshopView(),/어디서 멈췄어/,'the guide title asks it; the result line does not repeat it');assert.match(workshopView(),/data-action="stop-plate"/);
 handleWorkshop('stop-plate',ctx);assert.match(workshopView(),/data-action="why-cold"/);
 handleWorkshop('why-cold',ctx);assert.match(workshopView(),/판이 차갑지 않아서/);
 handleWorkshop('toggle-cold',ctx);run();
 handleWorkshop('stop-ramp',ctx);handleWorkshop('why-flat',ctx);
 assert.match(workshopView(),/평평해서/);assert.equal(currentTrialValid(s),false);
 handleWorkshop('ramp-tilt',ctx);run();
 handleWorkshop('stop-funnel',ctx);handleWorkshop('why-gap',ctx);
 assert.match(workshopView(),/어긋나서/);assert.equal(currentTrialValid(s),false);
 handleWorkshop('funnel-fix',ctx);run();
 assert.match(workshopView(),/아래로 흘러 물통에 모였어/);assert.equal(currentTrialValid(s),true);
 assert.equal(workshopProgress(9).steps.every(step=>step.done),true);
});
test('finishing stage 9 records a design stage 10 can repair',()=>{
 const s=fresh();
 finish();
 handleWorkshop('complete-5',ctx);
 assert.equal(ctx.route,10);assert.deepEqual(state.evidence[5].parts,targetParts);assert.equal(state.evidence[5].result.ok,true);
 assert.ok(s.trials.length>=3);
});
test('autoplay runs, finds the stop, picks why and fixes, and leaves leaving the stage to the child',async()=>{
 globalThis.document??={addEventListener(){},querySelector(){return null;},getElementById(){return null;}};
 const {observationStep}=await import('../src/observation-play.js');
 const {assistStep}=await import('../src/stage-assist.js');
 const s=fresh(),seen=[];
 for(let i=0;i<20;i++){const step=assistStep(9,state)?.action??observationStep(9,state);if(!step)break;seen.push(step);handleWorkshop(step,ctx);}
 assert.deepEqual(seen,['test-workshop','stop-plate','why-cold','toggle-cold','test-workshop','stop-ramp','why-flat','ramp-tilt','test-workshop','stop-funnel','why-gap','funnel-fix','test-workshop']);
 assert.equal(currentTrialValid(s),true);
});
test('moving a part after a good run asks for a new run',()=>{
 const s=fresh();
 finish();assert.equal(currentTrialValid(s),true);
 handleWorkshop('ramp-tilt',ctx);
 assert.equal(currentTrialValid(s),false);
});

test('fixes stay locked until a run shows where and why the water stopped',()=>{
 const s=fresh();
 handleWorkshop('toggle-cold',ctx);assert.equal(s.cold,false,'no fix before a run');
 run();handleWorkshop('toggle-cold',ctx);assert.equal(s.cold,false,'no fix before finding the stop');
 handleWorkshop('stop-ramp',ctx);assert.equal(workshopProbe(s).stop,'','a wrong place is not taken');
 handleWorkshop('stop-plate',ctx);handleWorkshop('why-flat',ctx);assert.equal(workshopProbe(s).why,'','a wrong reason is not taken');
 handleWorkshop('why-cold',ctx);handleWorkshop('ramp-tilt',ctx);assert.equal(s.angle,0,'only the fix for the found reason opens');
 handleWorkshop('toggle-cold',ctx);assert.equal(s.cold,true);
 assert.equal(liveRun(s),null,'the fix asks for a new run');
});

test('the funnel target ring waits for two leaks off a cold tilted ramp',()=>{
 const s=fresh();
 run();fix('toggle-cold');run();fix('ramp-tilt');run();
 assert.equal(gapMisses(s),1);
 handleWorkshop('stop-funnel',ctx);run();
 assert.equal(gapMisses(s),2);
});

test('the first guide on stage 9 names no part to fix',async()=>{
 const {experimentMove}=await import('../src/stage-guide.js');
 fresh();state.route=9;
 const m=experimentMove(9,state);
 assert.doesNotMatch(m.title+m.instruction,/냉각|경사판|깔때기|연결관/);
 assert.match(m.target,/test-workshop/);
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

test('the required water-path test stays outside the optional details',()=>{
 fresh();const html=workshopView(),test=html.indexOf('data-action="test-workshop"');
 assert.ok(test>0);assert.ok(test<html.indexOf('<details>'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {initialActivities} from '../src/activity-model.js';
import {initialInquiry,sanitizeInquiry} from '../src/inquiry-model.js';
import {pourAmount,pourInto,pouringKey} from '../src/scene-model.js';
import {experimentMove} from '../src/stage-guide.js';
import {guidedQuestion} from '../src/guided-flow.js';
import {state} from '../src/state.js';

// `stage` stands for the canvas stage: while it is on the page a pour is finished by the scene, not by the button.
let stage=null;
globalThis.document={querySelector:selector=>selector==='#toast'?{textContent:'',classList:{add(){},remove(){}}}:selector.includes('phaser-stage')?stage:null,getElementById:()=>null};
const {activityView,handleActivity,getActivityProgress}=await import('../src/activities.js');

const world=(change=()=>{})=>{const s={fieldwork:{active:0},settings:{adminUnlock:false},activities:initialActivities(),inquiry:initialInquiry(),lab:{workshop:{parts:{},cold:false,angle:0,trials:[]}}};change(s);return s;};
const live=fn=>{const before=structuredClone({activities:state.activities,inquiry:state.inquiry,route:state.route});try{state.activities=initialActivities();state.inquiry=initialInquiry();state.route=1;fn(state.activities.observe,state.inquiry);}finally{Object.assign(state,before);stage=null;}};
const ctx={render(){}};

test('a poured amount is not an observation until it has been watched arriving',()=>{
 const s=world(),q=s.inquiry,o=s.activities.observe;
 assert.equal(pouringKey(q,o),'');
 pourAmount(q,'tall',40);assert.equal(pouringKey(q,o),'','a partial pour is not on its way to a record');
 pourAmount(q,'tall');
 assert.equal(q.pours.tall,100);assert.deepEqual(o.pours,[]);assert.equal(pouringKey(q,o),'tall');
 assert.equal(pourInto(q,o,'tall',0),true);
 assert.deepEqual(o.pours,['tall']);assert.equal(pouringKey(q,o),'');
 pourAmount(q,'missing');assert.deepEqual(q.pours,{tall:100,wide:0});
 // An earlier save recorded the pour without its amount: nothing is on its way.
 assert.equal(pouringKey({pours:{tall:0,wide:0}},{pours:['tall','wide']}),'');
});

test('while water is on its way the guidance says so and offers no second pour',()=>{
 const s=world(x=>{x.inquiry.pours.tall=100;});
 const move=experimentMove(1,s);
 assert.equal(move.kind,'watch');assert.match(move.title,/길쭉한 그릇.*붓는 중/);
 assert.doesNotMatch(move.target,/ix-pour-next|act-observe-step-1/);
 assert.equal(guidedQuestion(1,s),null);
 pourInto(s.inquiry,s.activities.observe,'tall',0);
 assert.match(experimentMove(1,s).title,/넓은 그릇에 물 100mL/,'the next instruction arrives with the record');
 s.inquiry.pours.wide=100;
 assert.match(experimentMove(1,s).title,/넓은 그릇.*붓는 중/);assert.equal(guidedQuestion(1,s),null,'no question before the second pour has arrived');
});

test('two full vessels ask for the amounts, then lead into the unit',()=>{
 const s=world(x=>{x.activities.observe.pours=['tall','wide'];x.inquiry.pours={tall:100,wide:100};});
 const asked=guidedQuestion(1,s);
 assert.equal(asked.id,'pour-amount');assert.match(asked.prompt,/[?？]$/);
 assert.deepEqual(asked.choices.map(c=>c.action),['ix-pour-check-tall','ix-pour-check-same','ix-pour-check-wide']);
 assert.doesNotMatch(experimentMove(1,s).target,/act-observe-step-1/,'the ice waits for the comparison');
 s.inquiry.pourCheck='wide';
 assert.equal(guidedQuestion(1,s).id,'pour-amount');assert.notEqual(guidedQuestion(1,s).note,asked.note,'a wrong answer gets a hint, not the answer');
 assert.doesNotMatch(guidedQuestion(1,s).note,/같아|같은 양/);
 s.inquiry.pourCheck='same';
 assert.equal(guidedQuestion(1,s),null);
 const bridge=experimentMove(1,s);
 assert.match(bridge.target,/act-observe-step-1/);assert.equal(bridge.lesson,true,'shown as the visible lesson line, not the hidden second line');
 assert.match(bridge.title+bridge.instruction,/100mL/);assert.match(bridge.title+bridge.instruction,/높이/);
 for(const word of ['얼','녹','증발','끓','응결'])assert.match(bridge.instruction,new RegExp(word),`the bridge names ${word}`);
 s.activities.observe.step=1;assert.equal(guidedQuestion(1,s),null,'the question belongs to the pouring step only');
});

test('the comparison answer survives saving and rejects unknown values',()=>{
 assert.equal(initialInquiry().pourCheck,'');
 const raw=initialInquiry();raw.pourCheck='same';assert.equal(sanitizeInquiry(raw).pourCheck,'same');
 raw.pourCheck='everything';assert.equal(sanitizeInquiry(raw).pourCheck,'');
 const old=initialInquiry();delete old.pourCheck;old.pours.tall=100;
 const restored=sanitizeInquiry(old);assert.equal(restored.pourCheck,'');assert.equal(restored.pours.tall,100,'an earlier save keeps its record');
});

test('on the canvas stage a press starts one pour and repeats are ignored until it has arrived',()=>live((o,q)=>{
 stage={};
 assert.equal(handleActivity('ix-pour-next',ctx),true);
 assert.equal(q.pours.tall,100);assert.deepEqual(o.pours,[],'the scene records it when the water has arrived');
 const view=activityView(1);
 assert.match(view,/aria-busy="true"[^>]*data-action="ix-pour-next"|data-action="ix-pour-next"[^>]*aria-busy="true"/);
 assert.match(view,/붓는 중/);assert.match(view,/id="hold-pour" disabled/);
 assert.match(view,/<strong id="jug-remaining">200<\/strong>/,'the page does not run ahead of the water');
 assert.match(getActivityProgress(1).instruction,/붓는 중/);
 for(let i=0;i<3;i++)handleActivity('ix-pour-next',ctx);
 assert.deepEqual(q.pours,{tall:100,wide:0},'rapid presses do not pour the second vessel');assert.deepEqual(o.pours,[]);
 handleActivity('ix-pour-auto',ctx);assert.deepEqual(q.pours,{tall:100,wide:0});
 pourInto(q,o,'tall',0);
 assert.doesNotMatch(activityView(1),/aria-busy="true"/);assert.match(activityView(1),/<strong id="jug-remaining">100<\/strong>/);
 handleActivity('ix-pour-next',ctx);assert.equal(q.pours.wide,100);assert.deepEqual(o.pours,['tall']);
}));

test('without a canvas stage the button finishes the pour itself',()=>live((o,q)=>{
 handleActivity('ix-pour-next',ctx);
 assert.deepEqual(o.pours,['tall']);assert.equal(q.pours.tall,100);
 // A pour left on its way (the stage failed to open) is finished by the next press instead of blocking.
 q.pours.wide=100;
 handleActivity('ix-pour-next',ctx);
 assert.deepEqual(o.pours,['tall','wide']);
}));

test('the ice step opens only after the amounts were compared',()=>live((o,q)=>{
 o.pours=['tall','wide'];q.pours={tall:100,wide:100};
 assert.match(activityView(1),/data-action="act-observe-step-1"[^>]*disabled/);
 handleActivity('act-observe-step-1',ctx);assert.equal(o.step,0);
 handleActivity('ix-pour-check-tall',ctx);assert.equal(q.pourCheck,'tall');
 handleActivity('act-observe-step-1',ctx);assert.equal(o.step,0);
 handleActivity('ix-pour-check-same',ctx);assert.equal(q.pourCheck,'same');
 assert.doesNotMatch(activityView(1),/data-action="act-observe-step-1"[^>]*disabled/);
 assert.match(getActivityProgress(1).instruction,/얼음도 옮겨 보기/);
 handleActivity('act-observe-step-1',ctx);assert.equal(o.step,1);
}));

test('a learner who had already moved on is not asked again',()=>live((o,q)=>{
 Object.assign(o,{pours:['tall','wide'],step:1});q.pours={tall:100,wide:100};
 assert.equal(guidedQuestion(1,state),null);
 handleActivity('act-observe-step-2',ctx);assert.equal(o.step,1,'the ice still has to be moved');
 o.iceMoved=true;handleActivity('act-observe-step-2',ctx);assert.equal(o.step,2);
}));

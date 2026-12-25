import test from 'node:test';
import assert from 'node:assert/strict';
import {initialActivities} from '../src/activity-model.js';
import {initialInquiry} from '../src/inquiry-model.js';
import {chapterState} from '../src/fieldwork-model.js';
import {cycleAction,cycleStatus} from '../src/greenhouse-cycle.js';
import {experimentMove} from '../src/stage-guide.js';

// Same count as the shared text audit: letters and digits, no spaces or punctuation.
const count=s=>s.replace(/[\s\p{P}\p{S}]/gu,'').length;

test('the greenhouse status line stays one short thought per step and never answers before the observation',()=>{
 for(const missing of ['cold','receiver']){
 const c=chapterState(10),seen=[];c.moves.cycleMissing=missing;
 for(const step of ['wait','place-'+(missing==='cold'?'receiver':'cold'),'place-'+missing,'wait','compare']){
  cycleAction(c,{step,time:100});const {stage}=cycleStatus(c);
  assert.ok(count(c.message)<=(stage==='compared'?50:30),`${stage}: ${count(c.message)} letters — ${c.message}`);
  seen.push([stage,c.message]);
 }
 const c2=chapterState(10);cycleAction(c2,{step:'wait',time:40});
 assert.equal(c2.message,'','while the child is still watching, the line does not give the result away');
 const stalled=seen[0][1];assert.doesNotMatch(stalled,/냉각|차갑|받이가 없/,'the stalled line says what is seen, not what is missing');
 const sentences=seen.flatMap(([,m])=>m.split(/[.!?]\s*/).filter(Boolean));
 assert.equal(new Set(sentences).size,sentences.length,'no sentence is repeated on a later step');
 }
});

test('after the 100 mL check, the bridge says the finding once and then names the unit',()=>{
 const state={activities:initialActivities(),inquiry:initialInquiry()};
 state.activities.observe.pours=['tall','wide'];state.inquiry.pours={tall:100,wide:100};state.inquiry.pourCheck='same';
 const bridge=experimentMove(1,state);
 assert.match(bridge.title,/100mL/);assert.match(bridge.title,/높이/);
 assert.doesNotMatch(bridge.instruction,/100mL|그대로/,'the lesson line does not restate the title');
 assert.ok(count(bridge.title)+count(bridge.instruction)<=50,`${count(bridge.title)+count(bridge.instruction)} letters`);
});

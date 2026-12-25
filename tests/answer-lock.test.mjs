import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../src/state.js';
import {answerGate} from '../src/answer-lock.js';
import {guidedQuestion,guidedRoutineAction,handleGuidedAction} from '../src/guided-flow.js';
import {sortCards} from '../src/activity-model.js';
import {pipeChoices} from '../src/freeze-talk.js';
import {chapterState,transformationObserved,transformAsk} from '../src/fieldwork-model.js';
import {testCollector} from '../src/domain.js';

// The child who presses the next choice after a wrong one (아이 3) is stopped; looking again opens it; a right first answer sees nothing.
test('a wrong sort answer closes the choices until a card picture is pressed again',()=>{
 const s=initialState();s.route=2;s.inquiry.sortProof='water';
 assert.equal(answerGate('ix-sort-answer-solid',s),'lock');
 assert.equal(answerGate('ix-sort-answer-liquid',s),'block');
 assert.equal(answerGate('ix-sort-answer-gas',s),'block');
 assert.equal(answerGate('ix-sort-card-water',s),'open');
 assert.equal(answerGate('ix-sort-answer-liquid',s),'pass');
 s.inquiry.sortProof='vapor';assert.equal(answerGate('ix-sort-answer-gas',s),'pass');
});

test('answers no longer sit in the order the child presses them',()=>{
 const daily=sortCards.filter(c=>['frost','rain','laundry'].includes(c.id)).map(c=>c.type);
 assert.notDeepEqual(daily,['solid','liquid','gas']);assert.notDeepEqual(sortCards.slice(0,3).map(c=>c.type),['solid','liquid','gas']);
 assert.notEqual(pipeChoices[0].ok,true);
 const s=initialState();s.activities.draw.strokes=[[[0,0],[1,1],[2,0]]];s.inquiry.drawPrediction='thick';s.activities.draw.time=110;
 assert.notEqual(guidedQuestion(5,s).choices[0].action,'ix-draw-answer-thin');
 s.activities.draw.faster='thin';assert.notEqual(guidedQuestion(5,s).choices[0].action,'ix-draw-where-air');
 const h=initialState();Object.assign(h.activities.compare,{baseline:true,records:[{heat:100,boiling:true}],pins:['surface','inside','level']});
 assert.equal(guidedQuestion(6,h).id,'heat-destination');assert.notEqual(guidedQuestion(6,h).choices[0].action,'ix-heat-where-air');
});

// The magnifier is pressed only by playback, so the way back is the cups on screen (or the hint line's button).
test('a wrong heat answer opens again after a cup is pressed',()=>{
 const s=initialState();s.route=6;Object.assign(s.activities.compare,{baseline:true,records:[{heat:0,time:0},{heat:100,boiling:true}]});
 assert.equal(answerGate('ix-heat-where-spill',s),'lock');
 assert.equal(answerGate('ix-lens-surface',s),'pass');assert.equal(answerGate('ix-heat-where-air',s),'block');
 assert.equal(answerGate('ix-heat-cup-b',s),'open');
 assert.equal(answerGate('ix-heat-where-air',s),'pass');
});

test('activity 9 reasons stay closed after a wrong one until the water path is run again',()=>{
 const s=initialState();s.route=9;const w=s.lab.workshop;w.cold=false;w.trials.push(testCollector(w.parts,w.cold,w.angle));
 assert.equal(answerGate('stop-ramp',s),'lock');assert.equal(answerGate('stop-funnel',s),'block');assert.equal(answerGate('stop-plate',s),'block');
 assert.equal(answerGate('test-workshop',s),'open');assert.equal(answerGate('stop-plate',s),'pass');
});

const roadAt=(stage)=>{const s=initialState();s.route=2;s.fieldwork.active=2;const c=chapterState(2);c.marks=['freeze'];c.moves.freeze='before-freezer';c.moves.meltStage=stage;c.moves.meltTime='100';s.fieldwork.chapters[2]=c;return s;};
test('each change on the four-branch road asks what turned into what, and playback waits for the child',()=>{
 const s=roadAt('melted');
 assert.equal(transformAsk(s.fieldwork.chapters[2]),'melt');
 const q=guidedQuestion(2,s);assert.equal(q.id,'change-melt');assert.equal(guidedRoutineAction(2,s),null);
 const answers=['freeze','melt','evaporate','condense'].map(kind=>q.choices.findIndex(c=>c.action.endsWith('-'+kind)));
 assert.notDeepEqual(answers,[0,1,2,3]);assert.equal(new Set(answers).size,4);
 assert.equal(guidedQuestion(2,roadAt('resting')),null);
});

test('a wrong change card changes nothing and locks until the before-and-after pictures are pressed',()=>{
 const s=roadAt('melted');
 assert.equal(answerGate('guide-change-melt-condense',s),'lock');handleGuidedAction('guide-change-melt-condense',s);
 assert.equal(transformationObserved(s.fieldwork.chapters[2],'melt'),false);
 assert.equal(answerGate('guide-change-melt-melt',s),'block');
 assert.equal(answerGate('guide-change-look',s),'open');handleGuidedAction('guide-change-look',s);
 assert.equal(answerGate('guide-change-melt-melt',s),'pass');handleGuidedAction('guide-change-melt-melt',s);
 assert.equal(transformationObserved(s.fieldwork.chapters[2],'melt'),true);assert.equal(guidedQuestion(2,s),null);
});

test('a child who answers right the first time never meets a lock',()=>{
 const s=roadAt('melted');assert.equal(answerGate('guide-change-melt-melt',s),'pass');
 const t=initialState();t.route=1;t.activities.observe.pours=['tall','wide'];assert.equal(answerGate('ix-pour-check-same',t),'pass');
 const u=initialState();u.route=3;assert.equal(answerGate('act-talk-pipe-burst',u),'pass');
});

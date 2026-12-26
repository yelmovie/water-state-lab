import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../src/state.js';
import {answerGate,clearAnswerLocks,markAnswerLocks} from '../src/answer-lock.js';
import {bindCycle,cycleAction,cycleView} from '../src/greenhouse-cycle.js';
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

const roadAt=(stage)=>{const s=initialState();s.route=2;s.fieldwork.active=2;const c=chapterState(2);c.marks=['freeze','melt','evaporate'];Object.assign(c.moves,{freeze:'before-freezer',melt:'seen',evaporate:'seen',dewStage:stage,dewTime:'100'});s.fieldwork.chapters[2]=c;return s;};
test('the four-branch road asks once, at its last change, and playback waits for the child',()=>{
 const s=roadAt('again');
 assert.equal(transformAsk(s.fieldwork.chapters[2]),'condense');
 const q=guidedQuestion(2,s);assert.equal(q.id,'change-condense');assert.equal(guidedRoutineAction(2,s),null);
 assert.notEqual(q.choices.findIndex(c=>c.action.endsWith('-condense')),0);assert.equal(q.choices.length,4);
 assert.equal(guidedQuestion(2,roadAt('wet')),null);
 const t=initialState();t.route=2;t.fieldwork.active=2;const c=chapterState(2);c.moves.freezeTray='taken';c.moves.meltStage='melted';t.fieldwork.chapters[2]=c;
 assert.equal(transformAsk(c),'');assert.equal(guidedQuestion(2,t)?.id?.startsWith('change-'),undefined);
});

test('a wrong change card changes nothing and locks until the before-and-after pictures are pressed',()=>{
 const s=roadAt('again');
 assert.equal(answerGate('guide-change-condense-melt',s),'lock');handleGuidedAction('guide-change-condense-melt',s);
 assert.equal(transformationObserved(s.fieldwork.chapters[2],'condense'),false);
 assert.equal(answerGate('guide-change-condense-condense',s),'block');
 assert.equal(answerGate('guide-change-look',s),'open');handleGuidedAction('guide-change-look',s);
 assert.equal(answerGate('guide-change-condense-condense',s),'pass');handleGuidedAction('guide-change-condense-condense',s);
 assert.equal(transformationObserved(s.fieldwork.chapters[2],'condense'),true);assert.equal(guidedQuestion(2,s),null);
});

test('a child who answers right the first time never meets a lock',()=>{
 const s=roadAt('again');assert.equal(answerGate('guide-change-condense-condense',s),'pass');
 const t=initialState();t.route=1;t.activities.observe.pours=['tall','wide'];assert.equal(answerGate('ix-pour-check-same',t),'pass');
 const u=initialState();u.route=3;assert.equal(answerGate('act-talk-pipe-burst',u),'pass');
});

// 「기록 지우기」 (or switching the teacher preview) must not hand one child's lock to the next child.
test('after the records are wiped, the same activity and the greenhouse open unlocked',t=>{
 const sorting=()=>{const s=initialState();s.route=2;s.inquiry.sortProof='water';return s;};
 const stalled=()=>{const c=chapterState(10);c.moves.cycleMissing='receiver';cycleAction(c,{step:'wait',time:100});return c;};
 assert.equal(answerGate('ix-sort-answer-solid',sorting()),'lock');
 const old=globalThis.document;t.after(()=>{globalThis.document=old;});
 globalThis.document={addEventListener(){},getElementById:()=>null,querySelector:()=>null};
 const c=stalled(),on={},host={addEventListener:(type,f)=>{on[type]=f;},setAttribute(){},removeAttribute(){},querySelector:()=>null,querySelectorAll:()=>[],innerHTML:''};
 bindCycle(host,()=>c,(step,time)=>cycleAction(c,{step,time}),()=>false,{});
 const press=(selector,dataset)=>on.click({target:{closest:s=>s===selector?{dataset}:null}});
 press('[data-cycle-part]',{cyclePart:'cold'});press('[data-cycle-drop]',{cycleDrop:'cold'});
 assert.match(cycleView(stalled()),/answer-locked/,'the wrong part locked the greenhouse');
 clearAnswerLocks();
 assert.equal(answerGate('ix-sort-answer-liquid',sorting()),'pass');
 assert.doesNotMatch(cycleView(stalled()),/answer-locked/);
});

// The app repaints the answer locks after every render; the greenhouse draws its own part lock and that must survive.
test('repainting the answer locks leaves the greenhouse part lock on screen',()=>{
 const el=(classes,dataset={})=>{const c=new Set(classes);return {dataset,removed:false,attrs:{},classList:{add:(...n)=>n.forEach(x=>c.add(x)),remove:(...n)=>n.forEach(x=>c.delete(x)),contains:x=>c.has(x)},has:x=>c.has(x),setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},remove(){this.removed=true;}};};
 const part=el(['cycle-part','answer-locked'],{cyclePart:'cold'}),plate=el(['cycle-collector-art','look-again'],{cycleCollectorArt:''}),note=el(['answer-lock-note']);
 const nodes=[part,plate,note];
 const root={querySelectorAll:sel=>{const m=sel.match(/^\.([\w-]+)$/),a=sel.match(/^\[data-([\w-]+)\]$/),key=a&&a[1].replace(/-(\w)/g,(_,x)=>x.toUpperCase());return nodes.filter(e=>!e.removed&&(m?e.has(m[1]):key in e.dataset));}};
 const s=initialState();s.route=10;s.fieldwork.active=10;
 markAnswerLocks(root,s);
 assert.ok(part.has('answer-locked')&&plate.has('look-again')&&!note.removed);
});

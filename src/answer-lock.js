// A wrong answer closes the choices until the child looks again at the record the question is about (2026-12-26).
// Nothing is saved, counted or timed: a reload opens everything, and a child who answers right never sees a lock.
import {createChoiceLock} from './choice-lock.js';
import {sortCards,nextSortCard,activityReady,experimentActivities} from './activity-model.js';
import {pipeChoices} from './freeze-talk.js';
import {workshopProbe,faultPart} from './workshop-controls.js';
import {pouringKey} from './scene-model.js';
import {transformAsk} from './fieldwork-model.js';
import {clearPartLock} from './greenhouse-cycle.js';

const chainOrder=['air','cold','drops'];
const cupRecords=['ix-cup-record-wet','ix-cup-record-sealed'];
const acts=s=>experimentActivities(s.route,s);
// route, field (the four-branch road is fieldwork), picks, looks, all looks needed (null: one), wrong(action,state,final), where to look,
// see: a look action for a button in the hint line where the look itself is drawn on the canvas (keyboard, and hidden-record layouts).
const rules=[
 {id:'pour',route:1,pick:/^ix-pour-check-/,look:/^ix-pour-target-/,
  wrong:(a,s)=>{const o=acts(s).observe;return ['tall','wide'].includes(a.slice(14))&&o.pours.length>=2&&!pouringKey(s.inquiry,o);},
  hint:'두 그릇을 하나씩 눌러 숫자를 다시 읽어 봐.',see:()=>['ix-pour-target-tall','그릇 다시 보기']},
 {id:'sort',route:2,pick:/^ix-sort-(answer-|place-|check$)/,look:/^ix-sort-card-/,
  wrong:(a,s)=>{if(!/^ix-sort-(answer-|check$)/.test(a))return false;const i=s.inquiry,k=i.sortProof||nextSortCard(acts(s).sort).id,card=sortCards.find(c=>c.id===k);return !!card&&(a.startsWith('ix-sort-answer-')?a.slice(15):i.sortDraft[k])!==card.type;},
  hint:'카드 그림을 다시 눌러 모양과 흐르는 모습을 살펴봐.',see:s=>['ix-sort-card-'+(s.inquiry.sortProof||nextSortCard(acts(s).sort).id),'카드 다시 보기']},
 {id:'pipe-talk',route:3,pick:/^act-talk-pipe-/,look:/^ix-freeze-record-(soft|frozen)$/,
  wrong:(a,s)=>{const f=acts(s).freeze,c=pipeChoices.find(c=>'act-talk-pipe-'+c.id===a);return !!c&&!c.ok&&f.talk===2&&activityReady(3,acts(s));},
  hint:'얼리기 전과 얼린 뒤 봉지를 눌러 다시 봐.'},
 {id:'pipe-space',route:4,pick:/^act-pipe-mark-/,look:/^act-pipe-look$/,
  wrong:(a,s)=>{const t=acts(s).pipe.trials[Number(a.slice(14))];return !!t&&!t.safe;},
  hint:'시험관 아래 결과 글을 눌러 얼음 위 공간을 다시 봐.'},
 {id:'draw',route:5,pick:/^(ix-draw-(answer|where)-|act-draw-faster-)/,look:/^ix-draw-(view-\d+|compare)$/,
  wrong:(a,s)=>{const d=acts(s).draw;if(a.startsWith('ix-draw-where-'))return d.faster==='thin'&&a!=='ix-draw-where-air';return a.slice(a.lastIndexOf('-')+1)!=='thin'&&(a.startsWith('ix-')||d.records.length>=3);},
  hint:'물그림 기록(처음·중간·나중)을 다시 비교해 봐.',see:()=>['ix-draw-compare','그림 기록 다시 보기']},
 {id:'heat',route:6,pick:/^ix-heat-where-/,look:/^ix-heat-cup-[ab]$/,
  wrong:(a,s)=>{const c=acts(s).compare;return c.baseline&&c.records.some(r=>r.boiling)&&a!=='ix-heat-where-air';},
  hint:'A 컵과 B 컵을 눌러 물높이를 다시 봐.',see:()=>['ix-heat-cup-a','컵 다시 보기']},
 {id:'chain',route:8,pick:/^ix-chain-/,look:/^ix-cup-record-/,all:cupRecords,
  wrong:(a,s)=>{const o=experimentActivities(8,s),e=o.explain,k=a.slice(9);return chainOrder.includes(k)&&!e.chain.includes(k)&&!e.summarySeen&&activityReady(7,o)&&chainOrder[e.chain.length]!==k;},
  hint:'7장 컵 기록 두 장을 하나씩 눌러 다시 봐.'},
 {id:'workshop',route:9,pick:/^(stop|why)-/,look:/^test-workshop$/,
  wrong:(a,s)=>{const p=workshopProbe(s.lab.workshop);if(!p)return false;return a.startsWith('stop-')?!p.stop&&faultPart[p.fault]!==a.slice(5):!!p.stop&&!p.why&&p.fault!==a.slice(4);},
  hint:'「같은 시간 뒤 물길 시험」을 눌러 물방울을 다시 따라가 봐.'},
 {id:'diagnosis',route:10,pick:/^diagnose-/,look:/^diagnosis-test$/,
  wrong:(a,s,final)=>{const d=final?.progress?.diagnosis;return !!d&&a.slice(9)!==d.fault;},
  hint:'「장치 시험」을 다시 눌러 물방울이 멈추는 곳을 봐.'},
 {id:'change',route:2,field:true,pick:/^guide-change-(freeze|melt|evaporate|condense)-/,look:/^guide-change-look$/,
  wrong:(a,s)=>{const c=s.fieldwork.chapters[2],kind=c?transformAsk(c):'';return !!kind&&a.startsWith(`guide-change-${kind}-`)&&a!==`guide-change-${kind}-${kind}`;},
  hint:'처음과 나중 그림을 눌러 다시 비교해 봐.'}
];
const locks=new Map();
const lockOf=r=>{if(!locks.has(r.id))locks.set(r.id,createChoiceLock({pick:['pick'],look:['look'],all:r.all||null}));return locks.get(r.id);};
const here=(r,s)=>s.route===r.route&&(s.fieldwork.active===r.route)===!!r.field;
const ruleFor=(action,state)=>rules.find(r=>here(r,state)&&(r.pick.test(action)||r.look.test(action)));

/** Runs before an action. 'block' means do not run it (say lockHint instead); anything else means run it as usual. */
export function answerGate(action,state,final=null){
 const r=ruleFor(action,state);if(!r)return 'pass';
 const lock=lockOf(r);
 return r.pick.test(action)?lock.press('pick',{missed:r.wrong(action,state,final)}):lock.press('look',{key:action});
}
/** A lock belongs to the child who missed: 「기록 지우기」 and switching the teacher preview start with none, the greenhouse part box included. */
export function clearAnswerLocks(){locks.clear();clearPartLock();}
export const lockHint=(action,state)=>ruleFor(action,state)?.hint||'';

/** Paints the lock on whatever the screen shows now: closed choices, the record to look at again, and one line saying so. */
export function markAnswerLocks(root,state){
 if(!root)return;
 // Clears only its own marks (data-lock-mark): the greenhouse draws its part lock in its own markup, and that must survive a repaint.
 root.querySelectorAll('[data-lock-mark]').forEach(e=>{if(e.classList.contains('answer-lock-note')){e.remove();return;}e.classList.remove('answer-locked','look-again');e.removeAttribute('aria-disabled');delete e.dataset.lockMark;});
 for(const r of rules){
  const lock=locks.get(r.id);if(!lock?.locked||!here(r,state))continue;
  const all=[...root.querySelectorAll('[data-action]')],picks=all.filter(e=>r.pick.test(e.dataset.action)),todo=lock.todo();
  const looks=all.filter(e=>r.look.test(e.dataset.action)&&(!todo.length||todo.includes(e.dataset.action)));
  picks.forEach(e=>{e.classList.add('answer-locked');e.setAttribute('aria-disabled','true');e.dataset.lockMark='';});
  looks.forEach(e=>{e.classList.add('look-again');e.dataset.lockMark='';});
  const pick=picks.find(e=>e.closest('.guided-question-panel'))||picks[0],anchor=pick?.parentElement||looks[0]?.parentElement;if(!anchor)continue;
  const note=document.createElement('div');note.className='answer-lock-note';note.dataset.lockMark='';note.setAttribute('role','status');note.textContent='🔍 '+r.hint;
  const see=r.see?.(state);if(see){const b=document.createElement('button');b.type='button';b.className='answer-lock-look';b.dataset.action=see[0];b.textContent=see[1];note.append(' ',b);}
  if(pick)anchor.after(note);else anchor.before(note);
 }
}

import {createObservationClock} from './observation-speed.js';
import {btn,esc} from './ui.js';
import {playCue} from './sound.js';
import {createChoiceLock} from './choice-lock.js';
// Putting in the part that was already there closes the part box until the child looks at the plate front or the receiver again.
// Kept in memory only, like answer-lock.js.
const newPartLock=()=>createChoiceLock({pick:['place'],look:['look']});
let partLock=newPartLock();
export const clearPartLock=()=>{partLock=newPartLock();};
const lockNote='🔍 판 앞면이나 받이를 눌러 다시 살펴봐.';

// 12-25: the greenhouse starts stopped with one part missing. The learner lets time pass, sees why no water
// collects, places the missing part and lets time pass again: four hand actions in all.
// Older saves keep going: their in-between stages fold into the nearest new stage.
const legacy={evaporated:'stalled',observed:'stalled',receiving:'stalled',droplets:'collected'};
export const cycleStatus=c=>{const saved=c.moves.cycleStage;return {stage:legacy[saved]||saved||(c.done&&['evaporate','condense'].every(k=>c.marks.includes(k))?'compared':'start'),time:Number(c.moves.cycleTime)||0};};
export const cycleMissing=c=>c.moves.cycleMissing==='receiver'?'receiver':'cold';
const tasks={
 start:['멈춘 온실이야. 같은 시간을 보내 보자','wait','같은 시간 보내기'],
 evaporating:['물높이와 판 앞면을 지켜봐','wait','같은 시간 보내기'],
 stalled:['받이에 왜 물이 모이지 않았을까?'],
 fixed:['같은 시간을 다시 보내 보자','wait','같은 시간 다시 보내기'],
 condensing:['판 앞면과 받이를 지켜봐','wait','같은 시간 다시 보내기'],
 collected:['처음 물·남은 물·모인 물을 함께 보자','compare','변화의 과정 비교하기']
};
export const cycleTask=c=>tasks[cycleStatus(c).stage]?.[0]||'물의 상태 변화를 관찰해서 온실에 물을 모았어.';
const parts={cold:['냉각팩','/assets/learning/experiment-props-20261107/icepack.webp'],receiver:['받이','/assets/learning/experiment-props-20261107/catcher.webp']};
/** Water is transferred, never produced: 100 = 95 in source + 3 collected + 2 remaining in air. Unit-free model. */
export function cycleAction(c,{step,time}){
 const {stage}=cycleStatus(c),set=(next,message)=>{c.moves.cycleStage=next;c.message=message;},missing=()=>cycleMissing(c);
 if(step==='wait'&&['start','evaporating','fixed','condensing'].includes(stage)&&Number.isFinite(time)&&time>=0&&time<=100){
  if(stage==='start'){c.moves.cycleSource='process';c.moves.cycleTime='0';c.moves.cycleMissing||=Math.random()<.5?'cold':'receiver';c.moves.cycleStage='evaporating';}
  if(stage==='fixed'){c.moves.cycleTime='0';c.moves.cycleStage='condensing';}
  if(time<Number(c.moves.cycleTime||0))return;
  c.moves.cycleTime=String(time);
  if(time===100&&cycleStatus(c).stage==='evaporating'){c.marks=[...new Set([...c.marks,'evaporate'])];set('stalled',missing()==='cold'?'물은 95로 줄었는데 판 앞면은 말라 있어. 받이도 비었어.':'판 앞면에 물방울이 맺혔는데 바닥으로 떨어져 버렸어.');}
  else if(time===100)set('collected','판 앞면의 물방울이 흘러내려 받이에 3만큼 모였어. 새로 생긴 물이 아니야.');
 }
 if(step?.startsWith?.('place-')&&stage==='stalled'&&parts[step.slice(6)]){
  c.marks=[...new Set([...c.marks,'evaporate'])];
  if(step.slice(6)===missing())set('fixed',missing()==='cold'?'판 뒷면을 차갑게 했어.':'판 아래에 받이를 놓았어.');
  else c.message='그건 이미 있어. 판 앞면과 받이를 다시 살펴봐.';
 }
 if(step==='compare'&&stage==='collected'){c.marks=[...new Set([...c.marks,'condense'])];set('compared','물 → 보이지 않는 수증기 → 차가운 판의 물방울 → 받이의 물! 처음 물 중 일부를 다시 모았어. 모든 물을 모은 건 아니야.');}
}
function cycleDrops(time){
 const wet=Math.max(0,Math.min(1,time/100));
 return wet?`<image href="/assets/learning/condensation-20261108/collector-cold-wet.webp" width="1536" height="1024" opacity="${wet}"/>`:'';
}

// Reuse the photographic glass and water sprites. The liquid surface follows the model value.
function cycleGlass(amount,{source=false}={}){
 const level=source?amount*.72:amount*7,top=490-level*4.2;
 const water=level>0?`<svg x="64" y="${top}" width="222" height="${510-top}" viewBox="137 791 237 403" preserveAspectRatio="none"><image href="/assets/v2/pouring-glass.webp" width="1261" height="1247"/></svg><ellipse cx="175" cy="${top}" rx="111" ry="12" fill="#c4e7e9" fill-opacity=".75" stroke="#f5ffff" stroke-width="2"/><path d="M77 ${top+1}Q175 ${top+16} 273 ${top+1}" fill="none" stroke="#6fadb6" stroke-width="2" opacity=".7"/>`:'';
 return `<svg class="cycle-glass" viewBox="0 0 ${source?440:350} 550" role="img" aria-label="${source?'처음 물을 담은 비커':'물받이'} · 물 ${amount}"><ellipse cx="175" cy="526" rx="125" ry="16" fill="#54766b" opacity=".12"/><svg x="45" y="15" width="260" height="510" viewBox="110 15 290 585" preserveAspectRatio="none"><image href="/assets/v2/pouring-glass.webp" width="1261" height="1247"/></svg><g data-glass-water>${water}</g><path d="M71 74V485M279 76V480" stroke="#fff" stroke-width="5" opacity=".6"/>${Array.from({length:8},(_,i)=>`<path d="M85 ${105+i*48}h${i%2?17:29}" stroke="#527d80" stroke-width="2" opacity=".8"/>`).join('')}${source?'<path d="M66 187.6H321" stroke="#b84e39" stroke-width="3" stroke-dasharray="8 5"/><text x="325" y="181" fill="#a14130" font-size="27" font-family="NanumSquareNeo,sans-serif">처음</text><text x="325" y="216" fill="#a14130" font-size="27" font-family="NanumSquareNeo,sans-serif">100</text>':''}</svg>`;
}

export function cyclePlate(cold,receiver,collected,time=0,{preparing=false,collecting=false,progress=0,spill=false,zones=false}={}){
 const amount=collected?3:collecting?Math.round(progress*30)/10:0;
 const cup=cycleGlass(amount).replace('<svg class="cycle-glass"','<svg x="1160" y="790" width="420" height="350" preserveAspectRatio="none" class="cycle-glass"');
 const falling=collecting?`<g class="cycle-falling-water"><path d="M1344 741Q1362 778 1369 831" fill="none" stroke="#7caeba" stroke-width="8" opacity=".75"/><path d="M1343 740Q1361 777 1368 830" fill="none" stroke="#e5ffff" stroke-width="3"/>${Array.from({length:4},(_,i)=>{const t=(progress*5+i/4)%1;return `<ellipse cx="${1369+8*t}" cy="${830+t*(272-amount*19)}" rx="6" ry="10" fill="#b5dfe5" stroke="#f3ffff" stroke-width="2"/>`;}).join('')}<ellipse cx="1370" cy="${1102-amount*19}" rx="${20+Math.sin(progress*55)*12}" ry="6" fill="none" stroke="#f3ffff" stroke-width="3"/></g>`:'';
 const spilled=spill?`<g class="cycle-falling-water"><path d="M1344 741Q1362 800 1372 1120" fill="none" stroke="#7caeba" stroke-width="7" opacity=".7"/>${[0,1,2].map(i=>`<ellipse cx="${1366+i*3}" cy="${880+i*90}" rx="6" ry="10" fill="#b5dfe5" stroke="#f3ffff" stroke-width="2"/>`).join('')}</g>`:'';
 const drop=(key,x,y,w,h,label)=>`<g class="cycle-drop" data-cycle-drop="${key}" tabindex="0" role="button" aria-label="${label}에 놓기"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="40"/><text x="${x+w/2}" y="${y+h/2+20}" text-anchor="middle">${label}</text></g>`;
 const targets=zones?drop('cold',960,110,360,330,'판 뒷면')+drop('receiver',1170,790,400,330,'판 아래'):'';
 const cloth=preparing?`<g data-cycle-cloth transform="translate(${450+Math.sin(progress*Math.PI*3)*225} ${160+progress*480}) rotate(-14)"><svg width="420" height="270" viewBox="0 100 512 320"><image href="/assets/learning/real-cloth.webp" width="1024" height="512"/></svg></g>`:'';
 return `<svg class="cycle-plate-art" viewBox="150 0 1440 1160" role="img" aria-label="${preparing?'수건으로 앞면을 닦는':cold?'뒷면을 냉각한':'실온의 마른'} 원형 응결판${receiver?'과 물받이':''}${time?' 앞면에 새 물방울':''}"><image href="${cold?'/assets/learning/condensation-20261108/collector-cold-dry.webp':'/assets/learning/ending-collector-20261108/collector-plate-dry.webp'}" width="1536" height="1024"/><g data-cycle-droplets>${cold?cycleDrops(collecting?100*(1-progress):time):''}</g>${cloth}${receiver?cup:''}${falling}${spilled}${targets}</svg>`;
}
function cycleMarkup(c){
 const {stage,time}=cycleStatus(c),task=tasks[stage],missing=cycleMissing(c),fixed=['fixed','condensing','collected','compared'].includes(stage);
 const cold=missing!=='cold'||fixed,receiver=missing!=='receiver'||fixed,collected=['collected','compared'].includes(stage),waiting=['evaporating','condensing'].includes(stage);
 const source=stage==='start'?100:stage==='evaporating'?100-time*.05:95;
 const steps=['시간 보내기','빠진 것 찾기','다시 시간 보내기','비교'],at=['start','evaporating'].includes(stage)?0:stage==='stalled'?1:['fixed','condensing'].includes(stage)?2:stage==='collected'?3:4;
 // The highlighted time step is also a start button. Other steps never skip a task.
 const stepLabel=(label,i)=>i===at&&task?.[1]==='wait'?`<button type="button" data-cycle-start>${label}</button>`:label;
 const wet=!cold||collected?0:stage==='evaporating'?time:stage==='condensing'&&missing==='cold'?time:stage==='start'||stage==='fixed'&&missing==='cold'?0:100;
 const plate=cyclePlate(cold,receiver,collected,wet,{spill:stage==='stalled'&&!receiver,zones:stage==='stalled'});
 const label=stage==='start'?'멈춘 온실 · 판 앞면은 말라 있어':stage==='stalled'?(missing==='cold'?'판 앞면이 말라 있어':'물방울이 바닥으로 떨어졌어'):collected?'받이에 모인 물 3':wet?'판 앞면에 물방울':'판 앞면을 지켜봐';
 const locked=stage==='stalled'&&partLock.locked;
 const tray=stage==='stalled'?`${locked?`<p class="answer-lock-note" role="status">${lockNote}</p>`:''}<div class="cycle-parts" role="group" aria-label="부품 상자 · 끌거나 눌러서 놓기">${Object.entries(parts).map(([key,[name,art]])=>`<button type="button" class="cycle-part${locked?' answer-locked':''}" data-cycle-part="${key}" aria-pressed="false"${locked?' aria-disabled="true"':''}><img src="${art}" alt="" draggable="false"><span>${name}</span></button>`).join('')}</div>`:'';
 return `<div class="transform-top"><ol class="transform-progress" aria-label="온실 순환 과정">${steps.map((label,i)=>`<li class="${i<at?'is-done':''}" ${i===at?'aria-current="step"':''}><span>${i+1}</span>${stepLabel(label,i)}</li>`).join('')}</ol><button class="field-help-btn" data-action="field-help">느티의 부탁 다시 보기</button></div><div class="cycle-heading"><h2>${esc(cycleTask(c))}</h2><p>같은 온실 모형 안에서 물이 어디로 가는지 따라가 봐.</p></div><div class="cycle-scene"><article class="cycle-source-panel"><h3>처음 물</h3><div class="cycle-source-art" data-cycle-source-art>${cycleGlass(source,{source:true})}</div><b data-cycle-source>남은 물 ${Math.round(source*10)/10}</b><p>실온 · 가열하지 않음</p></article><div class="cycle-air"><b>증발</b><svg viewBox="0 0 80 24" aria-hidden="true"><path d="M4 12H72M60 3L72 12 60 21" fill="none" stroke="currentColor" stroke-width="3"/></svg><p>공기 중 눈에 보이지 않는 <strong>수증기</strong></p><svg viewBox="0 0 80 24" aria-hidden="true"><path d="M4 12H72M60 3L72 12 60 21" fill="none" stroke="currentColor" stroke-width="3"/></svg><b>응결</b></div><article class="cycle-collector-panel"><h3>판 앞면</h3><div class="cycle-collector-art${locked?' look-again':''}" data-cycle-collector-art data-tap>${plate}</div><b>${label}</b></article></div><div class="cycle-controls"><p role="status">${esc(c.message||'')}</p>${tray}${task?.[1]?`<button type="button" class="btn primary" data-cycle-action="${task[1]}">${task[2]}</button>`:stage==='compared'?btn('개념 영상 보고 도장 받기','field-finish','primary'):''}${waiting?`<label class="process-clock">과정 <b data-cycle-clock>${time}%</b><progress data-cycle-progress value="${time}" max="100" aria-label="과정 진행"></progress></label><button type="button" class="btn quiet" data-cycle-pause hidden>직접 해보기</button>`:''}</div><div class="transform-footer">${btn('앞 실험 다시 보기','field-back','quiet')}<details><summary>모형 안내</summary><p>시간과 양은 비교를 위한 가상 값이야. 수증기가 충분하고 판이 충분히 차가운 조건이야. 닫힌 모형에서 처음 물 100 중 95는 그릇에, 3은 받이에, 나머지 2는 공기 중에 남는 예를 보여 줘. 실제 응결량은 습도·표면 온도·시간에 따라 달라져. 물방울은 저절로 위로 흐르지 않아.</p></details></div>`;
}
export function cycleView(c){return `<section id="field-greenhouse" class="field-transform greenhouse" data-cycle-stage="${cycleStatus(c).stage}">${cycleMarkup(c)}</section>`;}
export function bindCycle(host,get,commit,reduced,settings){
 const life=new AbortController();let frame=0,running=false,picked='',drag=null,suppressClickUntil=0;
 const paint=()=>{picked='';host.setAttribute('data-cycle-stage',cycleStatus(get()).stage);host.innerHTML=cycleMarkup(get());const direction=document.getElementById('stage-direction');if(direction)direction.textContent=cycleTask(get());const count=document.querySelector('.stage-guide .step-count');if(count)count.textContent=['evaporate','condense'].filter(k=>get().marks.includes(k)).length+' / 2';if(!document.querySelector('dialog[open]'))host.querySelector('[data-cycle-start],[data-cycle-action],[data-cycle-part],[data-action="field-finish"]')?.focus({preventScroll:true});};
 const pause=()=>{cancelAnimationFrame(frame);running=false;host.removeAttribute('aria-busy');};
 // After the second wait the drops run down into the receiver before the comparison opens.
 const pour=()=>{
  if(reduced()){paint();return;}
  running=true;host.setAttribute('aria-busy','true');
  const start=performance.now(),status=host.querySelector('.cycle-controls [role="status"]');
  if(status)status.textContent='판 앞면의 물방울이 흘러내려 받이에 모이고 있어…';
  const tick=now=>{
   if(document.hidden||document.querySelector('dialog[open]')){pause();paint();return;}
   const progress=Math.min(1,(now-start)/2600),collector=host.querySelector('[data-cycle-collector-art]');
   if(collector)collector.innerHTML=cyclePlate(true,true,false,0,{collecting:true,progress});
   if(progress<1)frame=requestAnimationFrame(tick);else{pause();paint();}
  };
  frame=requestAnimationFrame(tick);
 };
 const place=part=>{if(partLock.locked)return;partLock.press('place',{missed:cycleStatus(get()).stage==='stalled'&&part!==cycleMissing(get())});commit('place-'+part);void playCue(cycleStatus(get()).stage==='fixed'?'drop':'error');paint();};
 document.addEventListener('observation-stop',()=>{
  if(!running)return;pause();
  paint();
 },{signal:life.signal});
 host.addEventListener('pointerdown',e=>{
  // Ignore a stray click from drag release, never the learner's next press.
  if(e.button===0)suppressClickUntil=0;
  const part=e.button===0&&!running&&!partLock.locked&&e.target.closest?.('[data-cycle-part]');if(!part)return;
  drag={id:e.pointerId,part,x:e.clientX,y:e.clientY,moved:false};part.setPointerCapture?.(e.pointerId);
 },{signal:life.signal});
 host.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<8)return;
  drag.moved=true;drag.part.classList.add('is-dragging');drag.part.style.transform=`translate(${dx}px,${dy}px)`;e.preventDefault();
 },{signal:life.signal});
 const endDrag=e=>{
  if(drag?.id!==e.pointerId)return;
  const {part,moved}=drag;drag=null;
  if(!moved)return;
  suppressClickUntil=performance.now()+350;part.classList.remove('is-dragging');part.style.transform='';
  const zone=e.type==='pointerup'&&document.elementFromPoint?.(e.clientX,e.clientY)?.closest('[data-cycle-drop]');
  if(!zone)return;
  if(zone.dataset.cycleDrop===part.dataset.cyclePart)place(part.dataset.cyclePart);
  else{void playCue('error');const status=host.querySelector('.cycle-controls [role="status"]');if(status)status.textContent='그 자리에 맞는 부품인지 다시 봐.';}
 };
 for(const type of ['pointerup','pointercancel'])host.addEventListener(type,endDrag,{signal:life.signal});
 host.addEventListener('keydown',e=>{
  if(!['Enter',' '].includes(e.key))return;
  suppressClickUntil=0;
  const zone=e.target.closest?.('[data-cycle-drop]');
  if(zone){e.preventDefault();zone.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
 },{signal:life.signal});
 host.addEventListener('click',e=>{
  if(performance.now()<suppressClickUntil)return;
  if(e.target.closest('[data-cycle-pause]')){pause();paint();return;}
  if(partLock.locked&&!running){
   if(e.target.closest('[data-cycle-collector-art]')){partLock.press('look');paint();return;}
   if(e.target.closest('[data-cycle-part]')){const status=host.querySelector('.cycle-controls [role="status"]');if(status)status.textContent=lockNote;return;}
  }
  // Press-and-place: press a part, then press where it goes.
  const part=e.target.closest('[data-cycle-part]');
  if(part&&!running){picked=picked===part.dataset.cyclePart?'':part.dataset.cyclePart;host.querySelectorAll('[data-cycle-part]').forEach(p=>{const on=p.dataset.cyclePart===picked;p.classList.toggle('is-picked',on);p.setAttribute('aria-pressed',String(on));});return;}
  const zone=e.target.closest('[data-cycle-drop]');
  if(zone&&picked&&!running){if(zone.dataset.cycleDrop===picked)place(picked);else{void playCue('error');const status=host.querySelector('.cycle-controls [role="status"]');if(status)status.textContent='그 자리에 맞는 부품인지 다시 봐.';}return;}
  const b=e.target.closest('[data-cycle-start]')?host.querySelector('[data-cycle-action="wait"]'):e.target.closest('[data-cycle-action]');
  if(!b||b.disabled||running)return;
  const step=b.dataset.cycleAction;
  if(step!=='wait'||reduced()){commit(step,step==='wait'?100:undefined);void playCue(step==='compare'?'success':'drop');if(step==='wait'&&cycleStatus(get()).stage==='collected')pour();else paint();return;}
  // The clock and the pause button are only drawn in the waiting stages, so enter one before starting.
  if(['start','fixed'].includes(cycleStatus(get()).stage)){commit('wait',0);paint();}
  running=true;host.querySelector('[data-cycle-action="wait"]').disabled=true;host.querySelector('[data-cycle-pause]').hidden=false;
  const startButton=host.querySelector('[data-cycle-start]');if(startButton)startButton.disabled=true;
  const clock=createObservationClock(settings),first=cycleStatus(get()).stage==='evaporating',from=cycleStatus(get()).time;
  const tick=now=>{if(document.hidden||document.querySelector('dialog[open]')){pause();paint();return;}const time=Math.min(100,Math.floor(from+clock(now)/45));commit('wait',time);host.querySelector('[data-cycle-clock]').textContent=time+'%';host.querySelector('[data-cycle-progress]').value=time;const source=host.querySelector('[data-cycle-source]');if(first&&cycleStatus(get()).stage==='evaporating'){source.textContent='남은 물 '+Math.round((100-time*.05)*10)/10;const glass=host.querySelector('[data-cycle-source-art]');if(glass)glass.innerHTML=cycleGlass(100-time*.05,{source:true});}const drops=host.querySelector('[data-cycle-droplets]');if(drops&&(cycleMissing(get())==='cold'?cycleStatus(get()).stage==='condensing':first))drops.innerHTML=cycleDrops(time);if(time<100)frame=requestAnimationFrame(tick);else{pause();if(cycleStatus(get()).stage==='collected')pour();else paint();}};
  frame=requestAnimationFrame(tick);
 },{signal:life.signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){pause();paint();}},{signal:life.signal});
 return ()=>{pause();life.abort();};
}

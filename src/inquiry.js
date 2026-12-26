import {paintTimeDial} from './time-dial.js';
import {observationRate} from './observation-speed.js';
import {freezeLevelText} from './freeze-talk.js';
import {playCue} from './sound.js';
import {lockDrawingPrediction,archiveDrawing,resetDrawingExperiment,drawingPredictionLabel,exampleWaterDrawing} from './drawing-records.js';
import {state,save} from './state.js';
import {cupSummarySeen,experimentActivities,sortCards,sortedTypes,nextSortCard,hiddenScenes,hiddenSceneTry,bestFreezeChallenge,dryTrace,heatingTrial,prepareHeatingComparison,activityReady} from './activity-model.js';
import {visibleDew,wipeDroplets,dewMass,addRecord} from './inquiry-model.js';
import {drawWaterStroke} from './study-materials.js';
import {btn,beaker,heatingRig,propArt,toast,modal} from './ui.js';
import {vesselGeometry,jugCapacity,jugRemaining,pourWaterHeight,pourAmount,pourInto,pouringKey} from './scene-model.js';
import {b,chosen,options,shell,status,science,sortBonus,graphDraw,drawCards,dewPicture,pourVesselGraphic,recordIllustration} from './inquiry-markup.js';
const a=()=>state.activities,q=()=>state.inquiry;
let cleanup=[],clock=null,clockTime=0,clockMax=100,speed=1;
let lastFreezePhase='water';
let timePreview=null;
export function cleanupInquiry(){if(clock){clearInterval(clock);clock=null;save();}cleanup.forEach(f=>f());cleanup=[];}
const on=(el,event,fn)=>{if(!el)return;el.addEventListener(event,fn);cleanup.push(()=>el.removeEventListener(event,fn));};
function currentTime(n){return n===1?a().observe.time:n===5?a().draw.time:n===6?a().compare.time:n===7?(a().dew.rewiped?a().dew.againTime:a().dew.time):a().explain.time;}
export function resumeObservationTime(){timePreview=null;stop();}
export function observationTime(n){return timePreview?.stage===n&&timePreview.time<currentTime(n)?timePreview.time:currentTime(n);}
function prepareTime(n){
 if(n===1&&!a().observe.clothWet)return false;
 if(n===5){if(!a().draw.strokes.some(stroke=>stroke.length>=3))return false;if(!lockDrawingPrediction(q())){toast('먼저 어느 그림이 빨리 마를지 예상해 봐.');return false;}if(!a().draw.records.length){a().draw.time=0;recordDraw();}}
 if(n===7){if(a().dew.wiped.length!==2||!a().dew.sealed)return false;if(!q().dewHypothesis){toast('물방울이 어디서 왔을지 먼저 예상해 봐.');return false;}if(!a().dew.records.length){a().dew.time=0;recordDew();}}
 if(n===8&&(!a().explain.bottleWiped||!q().transferPrediction))return false;
 return [1,5,6,7,8].includes(n);
}
export function seekInquiryTime(n,value){
 stop();if(!Number.isFinite(Number(value))||!prepareTime(n))return false;
 const time=Math.max(0,Math.min(n===5?110:100,Math.round(Number(value))));
 timePreview=time<currentTime(n)?{stage:n,time}:null;
 if(!timePreview)setTime(n,time);
 return true;
}
function setTime(n,v){if(n===5){const d=a().draw;if(d.time<60&&v>=60){d.records=d.records.filter(r=>r.band!==1);d.records.push({band:1,time:60,thin:dryTrace('thin',60),thick:dryTrace('thick',60)});}if(v>=110&&!d.records.some(r=>r.band===2))d.records.push({band:2,time:110,thin:0,thick:0});d.records.sort((a,b)=>a.band-b.band);}if(n===1)a().observe.time=v;else if(n===5)a().draw.time=v;else if(n===6)a().compare.time=v;else if(n===7){if(a().dew.rewiped)a().dew.againTime=v;else a().dew.time=v;}else a().explain.time=v;}
export function stop(){if(clock){clearInterval(clock);clock=null;save();}}
export const observationClockBusy=()=>!!clock;
function canRecordTime(n){return currentTime(n)>=(n===1?80:n===5||n===6?30:70);}
// There is no record button: arriving at a recordable moment records it. Returns true when it recorded (and rendered).
function autoRecord(n,ctx){
 if(![1,5,6,7,8].includes(n)||!canRecordTime(n)||observationTime(n)<currentTime(n))return false;
 const s=a();
 // The drawing keeps a middle and an end picture; every other stage records the end of its observation.
 if(n===5){const d=s.draw,band=d.time>=110?2:dryTrace('thin',d.time)<.85?1:-1;if(band<0||d.records.some(r=>r.band===band&&r.time===d.time))return false;}
 else if(currentTime(n)<100)return false;
 if(n===6){const t=heatingTrial(s.compare.heat,s.compare.time);if(t.time<30||!s.compare.baseline&&t.heat!==0)return false;}
 if(n===8&&(s.explain.time<70||s.explain.transfer))return false;
 if(n===1&&s.observe.records.length)return false;
 return handleInquiry('ix-record',ctx);
}
function controls(n){const t=observationTime(n),review=t<currentTime(n);return `<div class="time-controls" data-time-controls="${n}"><div class="observation-clock" aria-hidden="true" style="--clock-angle:${t*10}deg;--clock-hour:${t*.8}deg"><img src="/assets/learning/experiment-props-20261107/clock.webp" alt=""><i class="clock-hour"></i><i class="clock-minute"></i><i class="clock-pivot"></i></div><label class="time-scrubber" for="inquiry-time-${n}"><span>시간 <output data-time-output>${phase(t)}</output></span><input id="inquiry-time-${n}" data-inquiry-time="${n}" type="range" min="0" max="${n===5?110:100}" step="1" value="${t}" aria-label="관찰 시간" aria-description="뒤로 밀면 지난 모습을 볼 수 있어." aria-valuetext="${phase(t)}"><span class="time-stops"><span>처음</span><span>중간</span><span>나중</span></span></label><span id="time-description">${review?'지난 모습 보는 중 · 남긴 기록은 그대로야':''}</span></div>`;}
const phase=t=>t===0?'처음':t<70?'변화 관찰 중':'시간이 지난 뒤';
function dewShown(){const d=a().dew;return d.rewiped?visibleDew(d.time,q().dewRemoved,true).concat(visibleDew(d.againTime,[],true).filter(p=>q().dewRegion.includes(p.id))):visibleDew(d.time,q().dewRemoved,true);}
function dewCurrentHTML(){const d=a().dew,time=observationTime(7);if(!d.wiped.includes('cold'))return dewPicture(50,q().dewRemoved);if(!d.rewiped)return dewPicture(time,q().dewRemoved);const ids=visibleDew(d.time,q().dewRemoved,true).concat(visibleDew(time,[],true).filter(p=>q().dewRegion.includes(p.id))).map(p=>p.id);return dewPicture(120,Array.from({length:24},(_,i)=>i).filter(i=>!ids.includes(i)));}
// 8장: the child builds the explanation from three cards before the summary appears. A wrong card brings back their cup record.
let chainMiss=false;
const chainOrder=['air','cold','drops'],chainLabels={air:'공기 중 수증기',cold:'차가운 표면',drops:'물방울'};
// In the chain view the two cup pictures are buttons: after a wrong link, looking at both again opens the links (answer-lock.js).
function cupRecordPair(props,press=false){const pic=(key,file,alt)=>press?`<button type="button" class="record-look" data-action="ix-cup-record-${key}"><img src="${props}${file}" alt="${alt}"></button>`:`<img src="${props}${file}" alt="${alt}">`;return `<div class="cup-summary-pair"><figure>${pic('wet','cup-wet.webp','겉면에 물방울이 맺힌 차가운 컵')}<figcaption>차가운 컵 · 물방울이 맺힘</figcaption></figure><figure>${pic('sealed','cup-sealed.webp','겉면이 마른 실온 컵')}<figcaption>실온 컵 · 변화 없음</figcaption></figure></div>`;}
function explanationActivity(){
 const observations=experimentActivities(8,state),e=observations.explain,i=q();
 if(!activityReady(7,observations))return shell(8,'<div class="stage-guard"><img src="/assets/v2/rescue-reward.webp" alt="" width="200" height="183"><h3>먼저 컵 실험을 마쳐 줘</h3><p>두 컵에 물방울이 어떻게 맺히는지 살펴보자.</p></div>',btn('컵 실험으로','act-go-7','primary'));
 const props='/assets/learning/experiment-props-20261107/';
 if(!e.summarySeen&&e.chain.join(',')!==chainOrder.join(',')){
  return shell(8,`<div class="activity-stage-caption">내 설명 만들기 · 수증기는 눈에 보이지 않아</div><div class="evidence-pictures chain-board"><ol class="chain-slots" aria-label="내 설명">${['어디에서?','무엇을 만나?','어떤 모습으로?'].map((label,k)=>`<li class="${e.chain[k]?'is-filled':''}">${e.chain[k]?chainLabels[e.chain[k]]:label}</li>`).join('')}</ol></div>${chainMiss?`<figure class="chain-record"><figcaption>7장 내가 닦았던 컵 기록</figcaption>${cupRecordPair(props,true)}</figure>`:''}`,`<h3>물방울은 어떻게 생겼을까?</h3><p>카드를 끌어 왼쪽 칸부터 채워 봐. 눌러서 놓아도 돼.</p><div class="chain-cards" role="group" aria-label="설명 카드">${['drops','air','cold'].filter(k=>!e.chain.includes(k)).map(k=>btn(chainLabels[k],'ix-chain-'+k,'wide')).join('')}</div>`);
 }
 if(!e.summarySeen){
  return shell(8,`<article class="cup-summary">${cupRecordPair(props)}<div class="cup-summary-copy"><h2>차가운 컵에만 물방울이 맺혔어</h2><p>입구를 막고 두 컵을 닦은 뒤, 차가운 컵에만 물방울이 생겼어.</p><p>공기 중의 보이지 않는 수증기가 차가운 겉면에 닿아 물방울로 바뀌었어. 이걸 <strong>응결</strong>이라고 해.</p>${btn('관찰 마치기','act-cup-finish','primary')}<details class="science-detail"><summary>추가 탐구</summary>${btn('음료병에서도 확인하기','act-cup-summary')}</details></div></article>`,'');
 }
 return shell(8,`<div class="activity-stage-caption">새 사건 · 음료병 밖에도 생길까?</div><div class="activity-dew-pair bottle-observation" id="inquiry-bottles">${['cold','room'].map((k,j)=>`<div><h3>${j?'B · 실온 음료병':'A · 차가운 음료병'}</h3><div class="activity-wipe-cup" id="bottle-${k}" aria-label="${j?'실온':'차가운'} 병 겉면 닦기">${dewPicture(e.bottleWiped?(j?0:observationTime(8)):50,[],!j||!e.bottleWiped,true)}</div><p data-bottle-label="${k}">${e.bottleWiped?'시간을 움직여 두 병을 비교해 봐':'예상한 뒤 수건으로 닦아 봐'}</p></div>`).join('')}</div>${e.bottleWiped?controls(8):''}`,`<h3>새 병에서도 확인하기</h3>${i.transferPrediction?chosen('transfer-predict',({cold:'차가운 병에 생길 거야',both:'두 병 모두 생길 거야',neither:'안 생길 거야'})[i.transferPrediction],!e.bottleWiped):options([['cold','차가운 병에 생길 거야'],['both','두 병 모두 생길 거야'],['neither','안 생길 거야']],'transfer-predict',i.transferPrediction)}${e.bottleWiped?'':`<details class="essential-controls" open><summary>버튼으로 닦기</summary>${b('수건으로 두 병 닦기','bottle-start',!i.transferPrediction)}</details>`}${status(e.transfer?'새 병에서도 관찰했어!':e.bottleWiped?'시계를 톡 눌러 두 병의 변화를 비교해 봐.':'예상한 뒤 수건을 끌어 두 병을 닦아 봐.')}${btn('냉각판 받고 공방으로','act-complete-4','gold',!activityReady(8,observations))}${science('공기 중의 보이지 않는 수증기가 차가운 표면에서 물방울로 바뀌는 것을 응결이라고 해.')}`);
}
export function inquiryView(n){const s=a(),i=q();
 if(n===1){const o=s.observe;
 // Water on its way is drawn as not yet arrived, so the page never shows the finished amount ahead of the canvas.
 // The chip keeps the number the canvas last showed, so re-drawing the page mid-pour never jumps it back.
 const flying=pouringKey(i,o),seen={...i.pours,...(flying?{[flying]:0}:{})},vessel=k=>k==='tall'?'길쭉한':'넓은';
 const left=flying&&typeof document!=='undefined'&&document.getElementById?.('jug-remaining')?.textContent||Math.round(jugRemaining(seen));
 if(o.step===0)return shell(n,`<div class="activity-stage-caption">같은 양의 물 · 다른 모양의 그릇</div><div class="pour-workspace"><button data-pour-jug="true" class="pour-jug" aria-label="주전자를 그릇으로 옮기기">${propArt('jug')}<span>주전자</span></button><div class="pour-vessels">${['tall','wide'].map(k=>`<button class="pour-vessel ${k} ${i.pourTarget===k?'selected':''}" data-pour-target="${k}" data-action="ix-pour-target-${k}" aria-label="${k==='tall'?'길쭉한':'넓은'} 그릇 선택">${pourVesselGraphic(k,seen[k])}<b>${k==='tall'?'길쭉한 그릇':'넓은 그릇'}</b><span>${o.pours.includes(k)?'같은 양 담기 완료':'그릇을 골라 줘'}</span></button>`).join('')}</div></div><p class="jug-remaining">주전자에 남은 물 <strong id="jug-remaining">${left}</strong>mL / ${jugCapacity}mL</p>`,`<h3>${flying?'물을 붓는 중이야':o.pours.length===2?'두 그릇의 물을 비교해 봐':o.pours.includes(i.pourTarget)?'다른 그릇을 눌러 골라 봐':'그릇을 고르고 부어 봐'}</h3>${flying?b('붓는 중…','pour-next',false,'primary').replace('<button ','<button aria-busy="true" '):b('100mL 붓기','pour-next',o.pours.length===2,'primary')}<button class="btn" id="hold-pour" ${flying||o.pours.includes(i.pourTarget)?'disabled':''}>누르는 동안 붓기</button><p>주전자에 담긴 물을 두 그릇에 반씩 나눠 보자.</p>${status(flying?`${vessel(flying)} 그릇에 물을 붓는 중이야. 다 찰 때까지 지켜봐.`:o.pours.length===2?(i.pourCheck==='same'?'둘 다 100mL야. 그릇 모양 때문에 물높이만 달라.':'두 그릇에 담긴 물의 양은 어떨까?'):o.pours.length===1?`${o.pours.includes('tall')?'넓은':'길쭉한'} 그릇에는 주전자에 남은 물을 부어 봐.`:'100mL 붓기를 눌러. 그릇을 먼저 고르거나 주전자를 끌어도 돼.')}${btn('얼음도 옮겨 보기','act-observe-step-1','primary',o.pours.length<2||i.pourCheck!=='same')}`);
 return null;}
 if(n===2){const count=sortedTypes(s.sort).size,active=i.sortProof||nextSortCard(s.sort).id,c=sortCards.find(c=>c.id===active);return shell(n,`<div class="activity-stage-caption">내 관찰과 생활 속 물의 모습</div><div class="inquiry-cardbank">${sortCards.map(c=>`<button draggable="false" data-sort-card="${c.id}" data-action="ix-sort-card-${c.id}" class="${active===c.id?'selected':''}">${propArt(c.art)}<span>${c.name}</span>${s.sort.placed[c.id]?'<b>✓</b>':''}</button>`).join('')}</div><div class="sort-observation">${recordIllustration(c.id)}<strong>${c.name}</strong></div><div class="sort-choices">${['solid','liquid','gas'].map((v,j)=>`<button data-sort-bin="${v}" data-action="ix-sort-answer-${v}" class="${i.sortDraft[active]===v?'selected':''}">${['고체','액체','기체'][j]}</button>`).join('')}</div>`,`<h3>어떤 상태일까?</h3><p>고체·액체·기체를 하나씩 찾아봐. 다른 장면도 더 살펴볼 수 있어.</p>${b('관찰과 맞는지 확인','sort-check',!i.sortDraft[active],'primary')}${btn('첫 물길 연결','act-complete-1','gold',!activityReady(2,s))}${activityReady(2,s)?`<details class="science-detail"><summary>더 해 보고 싶다면</summary>${sortBonus(s)}</details>`:''}`);}
 if(n===5){const d=s.draw,review=i.drawMode==='record',time=review?i.drawCursor:observationTime(5);return shell(n,`<div class="activity-stage-caption">같은 바닥과 환경 · 선 굵기로 물의 양 표시</div>${review?`<p class="record-mode">지난 기록 보기 · 실험은 그대로야</p><div id="drawing-review">${graphDraw(d.strokes,time)}</div><label class="record-slider">기록 되감기<input id="record-scrub" type="range" min="0" max="110" value="${time}" step="1"></label>${b('실험으로 돌아가기','draw-live')}`:`<div class="activity-drawing-pair"><div><h3>A · 물이 적음</h3><canvas id="inquiry-draw" width="500" height="310" aria-label="물이 적은 물그림 관찰"></canvas></div><div><h3>B · 물이 많음</h3><canvas id="inquiry-draw-copy" width="500" height="310" aria-label="같은 그림의 비교판"></canvas></div></div>${d.strokes.length?controls(5):'<p class="empty-guide">A판에 그려 봐. B에는 같은 선을 따라 물을 더 묻혀 줄게.</p>'}`}${drawCards(d)}`,`<h3>${!d.strokes.length?'내 그림으로 실험해 봐':!i.drawPrediction?'어느 쪽이 먼저 마를까?':'그림의 변화를 살펴봐'}</h3>${i.drawPredictionLocked?`<p class="prediction-record">처음 예상 · ${drawingPredictionLabel(i.drawInitialPrediction)}<small>${i.drawInitialPrediction==='unrecorded'?`이전 저장의 예상 입력 · ${drawingPredictionLabel(i.drawPrediction)} (최초 시점 미확인)`:'관찰을 시작할 때 보관했어.'}</small></p>`:(i.drawPrediction?chosen('draw-predict',({thin:'A가 먼저',thick:'B가 먼저',same:'비슷할 것 같아'})[i.drawPrediction],!i.drawPredictionLocked):options([['thin','A가 먼저'],['thick','B가 먼저'],['same','비슷할 것 같아']],'draw-predict',i.drawPrediction))}${d.records.length>=3?`${d.destination==='air'?`<details class="science-detail"><summary>관찰 기록 다시 보기</summary>${b('처음·중간·나중 보기','draw-compare')}</details>`:b('관찰 기록 보기','draw-compare')}${d.faster!=='thin'?options([['thin','A가 먼저 말랐어'],['thick','B가 먼저 말랐어']],'draw-answer',i.drawReflection):''}${d.faster==='thin'&&d.destination!=='air'?`<p>줄어든 물은 어디로 갔을까?</p>${options([['ground','바닥 속으로'],['air','공기 중 수증기로'],['gone','완전히 없어졌어']],'draw-where',d.destination)}`:''}`:''}${btn('다음 · B 컵 가열하기','act-next-5','primary',!activityReady(5,s))}${science('그림을 되감는 것은 지난 기록을 보는 거야. 실제 마른 물이 되돌아오는 것은 아니야.')}`);}
 if(n===6){const h=s.compare,t=heatingTrial(h.heat,observationTime(6)),done=activityReady(6,s);return shell(n,`<div class="activity-stage-caption">같은 양의 물 · A는 그대로, B만 가열</div><div class="activity-heating-pair"><div><h3>A · 가열 안 함</h3><div data-activity-drop="surface">${heatingRig(t.room)}</div><p>물 높이 ${t.room}</p></div><div><h3>B · ${h.heat?'가열 중':'가열 안 함'}</h3><div data-activity-drop="inside">${heatingRig(t.heated,t.boiling,true,h.heat>0)}</div><p>물 높이 ${t.heated}</p><span class="activity-heater">${t.boiling?'물속에서 기포가 올라와':h.heat?'따뜻해지는 중':'가열 꺼짐'}</span></div></div>${h.heat>=55?controls(6):''}<div class="heat-observation-note">떨어져서 관찰해. 실제 가열 실험은 선생님이 다뤄.</div>`,`<h3>두 물을 함께 살펴봐</h3>${h.heat<55?b('같은 양 확인 · B 가열하기','heat-on',false,'primary'):''}${h.records.length?'<div class="heat-records">'+h.records.map(r=>'<p>✓ '+(r.heat===0?(r.time===0?'처음 · 두 컵의 물높이가 같음':'가열 없이 비교'):r.boiling?'끓는 모습 기록':'가열 중 관찰')+'</p>').join('')+'</div>':''}${!done&&h.records.some(r=>r.boiling)?`<p>두 컵에서 줄어든 물은?</p>${options([['spill','컵 밖으로 흘렀어'],['air','둘 다 수증기가 됐어'],['gone','완전히 없어졌어']],'heat-where',h.destination)}`:''}${btn('시간 관찰길 연결','act-complete-3','primary',!done)}${science('수증기는 눈에 보이지 않아. 눈에 보이는 흰 김은 작은 물방울이야. 가열 세기 숫자는 온도가 아니야.')}`);}
 if(n===7){const d=s.dew,ready=d.wiped.length===2&&d.sealed;return shell(n,`<div class="activity-stage-caption">같은 방 · 같은 용기 · 차가운 정도만 다르게</div><div class="activity-dew-pair">${['cold','room'].map((k,j)=>`<div><h3>${j?'B · 실온':'A · 차가움'}</h3><div class="activity-wipe-cup" id="wipe-${k}" aria-label="${j?'B':'A'} 표면 문질러 닦기">${j?dewPicture(d.wiped.includes(k)?0:50,i.dewRoomRemoved||[],false,false,!d.wiped.includes(k)):dewCurrentHTML()}${d.sealed?'<span class="activity-seal">입구 막음</span>':''}</div><p id="dew-label-${k}">${!d.wiped.includes(k)?'손가락으로 닦아 봐':j?'마른 표면':'같은 자리를 다시 살펴봐'}</p></div>`).join('')}</div>${ready?controls(7):''}<div class="picture-records">${d.records.map((r,k)=>`<button class="picture-record" data-action="ix-dew-view-${k}">${dewPicture(r.cold.time)}<span>${k?'나중':'처음'} · 차가운 컵</span></button>`).join('')}${d.again?'<div class="picture-record"><b>✓ 닦은 자리에 다시 생김</b></div>':''}</div>`,`<h3>물방울은 어디서 왔을까?</h3>${d.records.length?`<p>내 예상 · ${({inside:'컵 안에서',air:'공기에서',unknown:'아직 모르겠어'})[i.dewHypothesis]||'예상하지 않음'}</p>`:(i.dewHypothesis?chosen('dew-predict',({inside:'컵 안에서 나왔을 거야',air:'공기에서 왔을 거야',unknown:'아직 모르겠어'})[i.dewHypothesis],!a().dew.wiped.length):options([['inside','컵 안에서 나왔을까?'],['air','공기에서 왔을까?'],['unknown','아직 모르겠어']],'dew-predict',i.dewHypothesis))}${btn(d.sealed?'✓ 입구를 막았어':'두 컵 입구 막기','act-dew-seal','',d.sealed)}${d.records.length<2?b('컵 닦기','wipe-cups',d.wiped.length===2):`<details class="science-detail"><summary>추가 탐구 · 다시 닦아 보기</summary>${b('컵 다시 닦기','wipe-cups',d.rewiped)}</details>`}${status(!ready?'두 표면을 닦고 입구를 막아 줘.':d.records.length<2?'처음과 시간이 지난 뒤를 남겨 봐.':!d.rewiped?'차가운 컵에만 물방울이 생겼어. 관찰결과를 확인해 봐.':!d.again?'시계를 눌러 닦은 자리를 살펴봐.':'같은 자리에 물방울이 다시 생겼어.')}${btn('관찰결과 확인하기','act-next-7','primary',!activityReady(7,s))}${science('겉면을 닦아도 안의 물은 그대로야. 차가운 용기와 실온 용기를 함께 비교해. 공기 중 수증기가 충분하고 A 표면은 충분히 차가운 조건이야.')}`);}
 if(n===8)return explanationActivity();
 return null;
}
// Records a pour that has arrived. The canvas does this itself when its water gets there (pouring-scene.js); this is the page's own path.
function settlePour(k){pourInto(q(),a().observe,k,0);addRecord(q(),1,0,{kind:'pour',pours:q().pours},'같은 양을 담은 물');}
function pourPaint(){const i=q();for(const k of ['tall','wide']){const el=document.querySelector(`[data-pour-target="${k}"]`),rect=el?.querySelector('.pour-water');if(rect){const h=pourWaterHeight(i.pours[k],vesselGeometry[k].width);rect.setAttribute('y',215-h);rect.setAttribute('height',h);}}const remaining=document.getElementById('jug-remaining');if(remaining&&!document.querySelector('.phaser-stage[data-ready=true]'))remaining.textContent=Math.round(jugRemaining(i.pours));}
function recordDraw(){const d=a().draw;if(!d.strokes.some(s=>s.length>=3))return;const thin=dryTrace('thin',d.time),thick=dryTrace('thick',d.time),band=d.time===0?0:d.time>=110?2:thin<.85?1:-1;if(band<0){toast('조금 더 달라진 뒤에 남겨 봐.');return;}const record={band,time:d.time,thin,thick};const prev=d.records.findIndex(r=>r.band===band);if(prev<0)d.records.push(record);else d.records[prev]=record;d.records.sort((a,b)=>a.band-b.band);}
function recordDew(){const d=a().dew;if(d.wiped.length!==2||!d.sealed)return;if(d.rewiped){if(visibleDew(d.againTime).some(p=>q().dewRegion.includes(p.id))){d.again=true;addRecord(q(),7,d.againTime,{kind:'again',region:q().dewRegion,baseTime:d.time,visibleIds:dewShown().map(p=>p.id)},'닦은 자리에 다시 생김');}else toast('같은 자리에 물방울이 생기는지 조금 더 봐.');return;}const make=(cold)=>({time:d.time,cold,drops:cold?dewShown().length:0,mass:cold?dewMass(dewShown()):250});if(!d.records.length){if(d.time!==0)return;d.records.push({kind:'before',cold:make(true),room:make(false),sealed:true});}else if(d.records.length===1&&d.time>=70)d.records.push({kind:'after',cold:make(true),room:make(false),sealed:true});else if(d.time<70)toast('차이가 드러날 때까지 조금 더 지켜봐.');}
export function archiveDraw(){return archiveDrawing(q(),a().draw);}
export function wipe(kind,ids,ctx){const d=a().dew,i=q();if(d.wiped.includes(kind)&&(kind==='room'||d.records.length<2))return;if(kind==='room'){if(ids.length)void playCue('wipe');i.dewRoomRemoved=[...new Set([...(i.dewRoomRemoved||[]),...ids])];if(visibleDew(50,i.dewRoomRemoved).length===0&&!d.wiped.includes(kind))d.wiped.push(kind);save();ctx.render();return;}
 if(d.records.length>=2){ids=ids.filter(id=>dewShown().some(p=>p.id===id));if(!ids.length){toast('물방울이 있는 자리를 닦아 봐.');return;}void playCue('wipe');if(!d.rewiped){d.rewiped=true;d.againTime=0;i.dewRemoved=[];i.dewRegion=[];}i.dewRemoved=[...new Set([...i.dewRemoved,...ids])];i.dewRegion=[...i.dewRemoved];d.again=false;d.againTime=0;}
 else{ if(ids.length)void playCue('wipe');i.dewRemoved=[...new Set([...i.dewRemoved,...ids])];if(visibleDew(50,i.dewRemoved).length===0&&!d.wiped.includes('cold')){d.wiped.push('cold');i.dewRemoved=[];}}
 save();ctx.render();}
function wipeWithCloth(kind,ids,ctx){
 const host=document.querySelector('.scene-7 .phaser-stage[data-ready="true"]');
 const finish=()=>wipe(kind,ids,ctx);
 if(!host||host.dispatchEvent(new CustomEvent('cup-wipe',{cancelable:true,detail:{kind,finish}})))finish();
}
export function handleInquiry(action,ctx){if(!action.startsWith('ix-'))return false;const c=action.slice(3),s=a(),i=q(),n=Number(state.route);const update=()=>{save();ctx.render();};
 if(c==='play'||c==='watch'){const watching=c==='watch';if(clock){if(watching)return true;stop();update();return true;}if(!prepareTime(n))return true;timePreview=null;clockMax=n===5?110:100;clockTime=currentTime(n);const button=document.querySelector('[data-action="ix-play"]');if(clockTime>=clockMax){if(!watching)toast('손잡이를 뒤로 밀면 지난 모습도 비교할 수 있어.');return true;}if(watching&&(state.settings.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches)){setTime(n,clockMax);update();return true;}if(button)button.textContent='직접 해보기';const rate=watching?30:12*speed;let last=performance.now();clock=setInterval(()=>{const now=performance.now();if(document.hidden){stop();update();return;}clockTime=Math.min(clockMax,clockTime+(now-last)/1000*rate*observationRate(state.settings));last=now;setTime(n,Math.round(clockTime));paintLive(n);if(n===5&&clockTime<clockMax&&!a().draw.records.some(r=>r.band===1)&&canRecordTime(5)&&dryTrace('thin',a().draw.time)<.85)recordDraw();if(clockTime>=clockMax){stop();if(!autoRecord(n,ctx))update();}},80);return true;}
 stop();
 if(c==='record'&&observationTime(n)<currentTime(n)){toast('지금은 지난 모습을 보고 있어. 손잡이를 관찰한 끝까지 옮겨 줘.');return true;}
 if(!c.startsWith('lens-'))timePreview=null;
 if(c==='forward'){if(!prepareTime(n))return true;setTime(n,Math.min(n===5?110:100,currentTime(n)+25));if(autoRecord(n,ctx))return true;}
 else if(c==='speed'){speed=speed===1?3:1;}
 else if(c==='record'){if(!prepareTime(n))return true;if(!canRecordTime(n)){toast('시계를 톡 눌러 시간이 흐르는 동안 변화를 살펴봐.');return true;}if(n===5)recordDraw();else if(n===7)recordDew();else if(n===6){const t=heatingTrial(s.compare.heat,s.compare.time);if(t.time<30)toast('조금 더 관찰해 봐.');else if(!s.compare.baseline&&t.heat!==0)toast('먼저 가열을 끄고 두 물의 모습을 남겨 줘.');else{if(t.heat===0)s.compare.baseline=true;if(t.boiling)void playCue('bubble');const k=s.compare.records.findIndex(r=>r.heat===t.heat);if(k<0)s.compare.records.push(t);else s.compare.records[k]=t;}}else if(n===8&&s.explain.time>=70){s.explain.transfer=true;toast('예상과 관찰을 비교했어. 차가운 병의 겉면에 물방울이 생겼어.');}else if(n===1&&s.observe.time>=80){s.observe.records=[{kind:'cloth',time:s.observe.time,before:'젖은 자국',after:'마른 자국'}];}}
 else if(c==='heat-prepare'){prepareHeatingComparison(s.compare);}
 else if(c==='heat-on'){prepareHeatingComparison(s.compare);if(!s.compare.baseline||!s.compare.batchPrepared)return true;Object.assign(s.compare,{heat:100,time:0,pins:[],destination:''});i.lens='';}
 else if(c.startsWith('pour-target-')){i.pourTarget=c.slice(12);}
 else if(c==='pour-auto'||c==='pour-next'){
  // One pour at a time. On the canvas stage the scene records the pour when its water has arrived (pouring-scene.js);
  // with no stage on the page nothing would finish it, so the press does.
  const staged=!!document.querySelector('.scene-1 .phaser-stage'),flying=pouringKey(i,s.observe);
  if(flying&&staged)return true;
  const k=flying||(c==='pour-next'&&s.observe.pours.includes(i.pourTarget)?['tall','wide'].find(key=>!s.observe.pours.includes(key)):i.pourTarget);if(!k)return true;
  if(!flying&&!s.observe.pours.includes(k))void playCue('pour');
  pourAmount(i,k);
  if(!staged)settlePour(k);
 }
 else if(c.startsWith('chain-')){const k=c.slice(6),e=experimentActivities(8,state).explain;if(!chainOrder.includes(k)||e.chain.includes(k)||e.summarySeen||!activityReady(7,experimentActivities(8,state)))return true;if(chainOrder[e.chain.length]===k){e.chain.push(k);chainMiss=false;void playCue(e.chain.length===3?'success':'drop');}else{chainMiss=true;toast('내가 닦았던 컵 기록을 다시 봐.');void playCue('error');}}
 else if(c.startsWith('pour-check-')){const v=c.slice(11);if(!['tall','same','wide'].includes(v)||s.observe.pours.length<2||pouringKey(i,s.observe))return true;i.pourCheck=v;if(v==='same'){toast('맞아! 둘 다 100mL야.');void playCue('success');}else void playCue('error');}
 else if(c.startsWith('sort-card-')){i.hiddenProof='';i.sortProof=c.slice(10);}
 else if(c.startsWith('sort-place-')){const k=i.sortProof||nextSortCard(s.sort).id;i.sortDraft[k]=c.slice(11);}
 else if(c.startsWith('sort-answer-')||c==='sort-check'){const k=i.sortProof||nextSortCard(s.sort).id,card=sortCards.find(c=>c.id===k);if(c.startsWith('sort-answer-'))i.sortDraft[k]=c.slice(12);if(i.sortDraft[k]===card.type){s.sort.placed[k]=card.type;i.sortProof='';toast(card.proof);void playCue('success');}else{toast('관찰 카드를 다시 눌러 봐. 옮기기 전과 뒤의 모습을 보고, 고른 칸의 설명과 비교해 봐.');void playCue('error');}}
 else if(c.startsWith('hidden-card-')){if(!activityReady(2,s))return true;i.sortProof='';i.hiddenProof=c.slice(12);}
 else if(c.startsWith('hidden-place-')){const r=hiddenSceneTry(s.sort,i.hiddenProof,c.slice(13));if(!r.card||r.repeat)return true;toast(r.ok?r.card.proof:'다시 살펴봐. '+r.card.clue);if(r.ok)i.hiddenProof='';}
 else if(c==='draw-predict-change'){if(i.drawPredictionLocked)toast('처음 예상은 보관했어. 달라진 생각은 관찰 후 생각에 남겨 줘.');else i.drawPrediction='';}
 else if(c.startsWith('draw-predict-')){if(i.drawPredictionLocked){toast('처음 예상은 보관했어. 달라진 생각은 관찰 후 생각에 남겨 줘.');return true;}if(['thin','thick','same'].includes(c.slice(13)))i.drawPrediction=c.slice(13);}
 else if(c==='draw-example'){resetDrawingExperiment(i,s.draw,exampleWaterDrawing());}
 else if(c==='draw-new'){resetDrawingExperiment(i,s.draw);}
 else if(c.startsWith('draw-view-')){const r=s.draw.records[+c.slice(10)];if(r){i.drawMode='record';i.drawCursor=r.time;}}
 else if(c==='draw-live')i.drawMode='live';
 else if(c==='draw-compare'){modal('내 그림의 변화',`<div class="record-comparison">${s.draw.records.map(r=>`<figure>${graphDraw(s.draw.strokes,r.time)}<figcaption>${['처음','중간','나중'][r.band]}</figcaption></figure>`).join('')}</div>`);}
 else if(c.startsWith('draw-answer-')){i.drawReflection=c.slice(12);if(c.slice(12)==='thin'){s.draw.faster='thin';i.drawCompared=true;toast('맞아! 물이 적은 A가 먼저 말랐어.');void playCue('success');}else{s.draw.faster='';s.draw.destination='';i.drawCompared=false;toast('중간 장면의 A와 B를 다시 비교해 봐.');void playCue('error');}}
 else if(c.startsWith('draw-where-')&&s.draw.faster==='thin'){if(c==='draw-where-air'){s.draw.destination='air';toast('맞아! 물은 눈에 보이지 않는 수증기가 되어 공기 중으로 갔어.');void playCue('success');}else{toast('물은 없어지지 않아. 눈에 보이지 않는 모습으로 바뀌었을까?');void playCue('error');}}
 else if(c==='dew-predict-change'){if(!s.dew.wiped.length)i.dewHypothesis='';}
 else if(c.startsWith('dew-predict-'))i.dewHypothesis=c.slice(12);
 else if(c==='wipe-cups'){
  const ids=Array.from({length:24},(_,k)=>k);
  const finish=()=>{wipe('cold',ids,{...ctx,render(){}});wipe('room',ids,{...ctx,render(){}});update();};
  const host=document.querySelector('.scene-7 .phaser-stage[data-ready="true"]');
  if(!host||host.dispatchEvent(new CustomEvent('cup-wipe',{cancelable:true,detail:{kind:'both',finish}})))finish();
  return true;
 }
 else if(c==='wipe-cold'){wipeWithCloth('cold',Array.from({length:24},(_,k)=>k),ctx);return true;}
 else if(c==='wipe-room'){wipeWithCloth('room',Array.from({length:24},(_,k)=>k),ctx);return true;}
 else if(c==='wipe-middle'){wipeWithCloth('cold',wipeDroplets([],{x:120,y:155},50),ctx);return true;}
 else if(c.startsWith('dew-view-')){const r=s.dew.records[+c.slice(9)];if(r)modal('지난 컵 관찰',`<div class="record-pair">${dewPicture(r.cold.time)}${dewPicture(0,[],false)}</div><p>왼쪽: 차가운 컵 · 오른쪽: 실온 컵</p>`);}
 else if(c==='transfer-predict-change'){if(!s.explain.bottleWiped)i.transferPrediction='';}
 else if(c.startsWith('transfer-predict-'))i.transferPrediction=c.slice(17);
 else if(c==='bottle-start'){if(!cupSummarySeen(s.explain)||!i.transferPrediction)return true;s.explain.bottleWiped=true;s.explain.time=0;s.explain.transfer=false;void playCue('wipe');}
 else if(c.startsWith('heat-where-')&&s.compare.baseline&&s.compare.records.some(r=>r.boiling)){if(c==='heat-where-air'){s.compare.destination='air';toast('맞아! 두 컵의 물 모두 수증기가 되어 공기 중으로 갔어.',{visual:false});void playCue('success');}else{toast('흘린 물은 없고 물높이만 낮아졌어. 물이 어떤 모습으로 바뀌었을까?');void playCue('error');}}
 else if(c==='freeze-overlay'){i.freezeOverlay=!i.freezeOverlay;}
 else if(c.startsWith('cup-record-')||c.startsWith('freeze-record-')){}
 else if(c==='heat-cup-a'||c==='heat-cup-b'){const t=heatingTrial(s.compare.heat,observationTime(n));toast(c==='heat-cup-a'?`A · 가열하지 않았는데 물높이가 ${t.room}까지 낮아졌어. 흘린 물은 없어.`:`B · ${t.boiling?'물속에서 기포가 올라오고 ':''}물높이가 ${t.heated}까지 낮아졌어. 흘린 물은 없어.`);} // looking again at a record; answer-lock.js counts it
 else if(c.startsWith('lens-')){i.lens=c.slice(5);const t=heatingTrial(s.compare.heat,observationTime(n));if(!s.compare.baseline)toast('가열하지 않은 두 물을 먼저 기록해 줘.');else if(t.time>=30&&(i.lens!=='inside'||t.boiling)&&!s.compare.pins.includes(i.lens))s.compare.pins.push(i.lens);}
 else return false;update();return true;
}

export function enhanceInquiryView(n,html){const s=a(),i=q();const inject=extra=>html.replace('</div><aside class="activity-tools">',extra+'</div><aside class="activity-tools">');
 if(n===1&&s.observe.step===2){html=html.replace(/<button class="activity-button[^"]*" data-action="act-observe-record"[\s\S]*?<\/button>/,'');html=html.replace(/<label class="activity-range" for="activity-observe-time">[\s\S]*?<\/label>/,controls(1));return html;}
 if(n===3){html=inject(`<div class="freeze-snapshots">${s.freeze.records.map(r=>`<figure>${beaker(r.level,r.kind==='ice',false,[{level:60,color:'#d9483b',label:'처음 선'}])}<figcaption>${({water:'처음',ice:'얼린 뒤',melt:'녹인 뒤'})[r.kind]}<br>눈금 ${r.level} · ${r.mass}g<br>${freezeLevelText(r.level)}</figcaption></figure>`).join('')}</div>`);return html;}
 if(n===6)return html;
 return html;
}
function paintCanvas(){
 const {strokes}=a().draw,time=observationTime(5);
 for(const [id,thickness] of [['inquiry-draw','thin'],['inquiry-draw-copy','thick']]){
  const canvas=document.getElementById(id);if(!canvas)continue;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
  drawWaterStroke(ctx,strokes,{thickness,time});
 }
}
function paintLive(n){const t=observationTime(n),review=t<currentTime(n),clockFace=document.querySelector('.observation-clock');if(clockFace){clockFace.style.setProperty('--clock-angle',t*10+'deg');clockFace.style.setProperty('--clock-hour',t*.8+'deg');}const out=document.getElementById('time-description');if(out)out.textContent=review?'지난 모습 보는 중 · 남긴 기록은 그대로야':'';const slider=document.getElementById(`inquiry-time-${n}`);if(slider){slider.value=t;paintTimeDial(slider);slider.setAttribute('aria-valuetext',phase(t));slider.parentElement.querySelector('output').textContent=phase(t);}const record=document.querySelector('[data-action="ix-record"]');if(record)record.disabled=review||!canRecordTime(n);if(n===5)paintCanvas();if(n===1){const wet=document.querySelector('.activity-wet');if(wet)wet.style.opacity=dryTrace('thin',t);}if(n===7){const cup=document.querySelector('#wipe-cold');if(cup)cup.innerHTML=dewCurrentHTML()+(a().dew.sealed?'<span class="activity-seal">입구 막음</span>':'');}if(n===8){const cup=document.getElementById('bottle-cold');if(cup)cup.innerHTML=dewPicture(t,[],true,true);}if(n===6){const h=heatingTrial(a().compare.heat,t),left=document.querySelector('[data-activity-drop="surface"]'),right=document.querySelector('[data-activity-drop="inside"]');if(left)left.innerHTML=heatingRig(h.room);if(right)right.innerHTML=heatingRig(h.heated,h.boiling,true,a().compare.heat>0);for(const [el,value] of [[left,h.room],[right,h.heated]])if(el?.parentElement.querySelector('p'))el.parentElement.querySelector('p').textContent=`물 높이 ${value}`;const heater=document.querySelector('.activity-heater');if(heater)heater.textContent=h.boiling?'물속에서 기포가 올라와':h.heat?'가열 중':'가열 꺼짐';}}
function pointer(el,start,move,end){let id=null;on(el,'pointerdown',e=>{if(id!==null||e.button!==0)return;id=e.pointerId;el.setPointerCapture(id);start?.(e);});on(el,'pointermove',e=>{if(id===e.pointerId)move?.(e);});const finish=e=>{if(e.pointerId!==id)return;id=null;end?.(e);};on(el,'pointerup',finish);on(el,'pointercancel',finish);}
export function bindInquiry(n,ctx){
 const timeline=document.getElementById(`inquiry-time-${n}`);
 on(timeline,'input',()=>{seekInquiryTime(n,Number(timeline.value));paintLive(n);});
 on(timeline,'change',()=>{if(!autoRecord(n,ctx)){save();ctx.render();}});

 if(n===1&&a().observe.step===0&&pouringKey(q(),a().observe)){
  const heal=setTimeout(()=>{const k=pouringKey(q(),a().observe);if(k&&!document.querySelector('.scene-1 .phaser-stage[data-ready="true"]')){settlePour(k);save();ctx.render();}},13000);
  cleanup.push(()=>clearTimeout(heal));
 }
 if(n===1&&a().observe.step===0){let timer,holding=false,last;const finish=()=>{if(!holding)return;holding=false;clearInterval(timer);const k=q().pourTarget;if(q().pours[k]>=100){void playCue('pour');q().pours[k]=100;if(!a().observe.pours.includes(k))a().observe.pours.push(k);addRecord(q(),1,0,{kind:'pour',pours:q().pours},'같은 양의 물');}save();ctx.render();};const begin=()=>{if(holding)return;holding=true;last=performance.now();timer=setInterval(()=>{const now=performance.now(),k=q().pourTarget;q().pours[k]=Math.min(100,q().pours[k]+(now-last)/25);last=now;pourPaint();const stream=document.querySelector(`[data-pour-target="${k}"] .pour-stream`);if(stream)stream.setAttribute('opacity','.7');if(q().pours[k]>=100)finish();},40);};const hold=document.getElementById('hold-pour');pointer(hold,begin,null,finish);on(hold,'keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();begin();}});on(hold,'keyup',finish);on(hold,'blur',finish);cleanup.push(()=>{clearInterval(timer);if(holding)save();});const jug=document.querySelector('[data-pour-jug]');let origin;pointer(jug,e=>origin={x:e.clientX,y:e.clientY},e=>{jug.style.transform=`translate(${e.clientX-origin.x}px,${e.clientY-origin.y}px)`;},e=>{jug.style.transform='';jug.style.pointerEvents='none';const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-pour-target]');jug.style.pointerEvents='';if(hit){q().pourTarget=hit.dataset.pourTarget;handleInquiry('ix-pour-auto',ctx);}else{save();ctx.render();}});}
 if(n===2){document.querySelectorAll('[data-sort-card]').forEach(el=>{let start;pointer(el,e=>start={x:e.clientX,y:e.clientY},e=>{el.style.transform=`translate(${e.clientX-start.x}px,${e.clientY-start.y}px)`;el.style.zIndex='10';},e=>{el.style.pointerEvents='none';const hit=e.type==='pointerup'&&document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sort-bin]');el.style.pointerEvents='';el.style.transform='';el.style.zIndex='';if(hit){q().sortProof=el.dataset.sortCard;handleInquiry('ix-sort-answer-'+hit.dataset.sortBin,ctx);}});});}
 if(n===3){const cup=document.querySelector('#activity-predict-cup'),range=document.getElementById('activity-prediction');if(range&&cup)pointer(cup,null,e=>{const r=cup.getBoundingClientRect();const v=Math.max(50,Math.min(80,Math.round((r.bottom-e.clientY)/r.height*100)));a().freeze.prediction=v;range.value=v;range.parentElement.querySelector('output').textContent=v;},()=>{save();ctx.render();});if(cup&&a().freeze.phase!==lastFreezePhase){const end=a().freeze.phase==='ice'?65.4:60,start=lastFreezePhase==='ice'?65.4:60;lastFreezePhase=a().freeze.phase;let begun=null,frame;const draw=now=>{begun??=now;const t=state.settings.reduced?1:Math.min(1,(now-begun)/1400);cup.innerHTML=beaker(start+(end-start)*t,t===1&&a().freeze.phase==='ice',false,[{level:60,color:'#d9483b',label:'처음 선'}]);if(t<1)frame=requestAnimationFrame(draw);};frame=requestAnimationFrame(draw);cleanup.push(()=>cancelAnimationFrame(frame));}}
 if(n===5){paintCanvas();const scrub=document.getElementById('record-scrub');on(scrub,'input',()=>{q().drawCursor=+scrub.value;document.getElementById('drawing-review').innerHTML=graphDraw(a().draw.strokes,q().drawCursor);});on(scrub,'change',save);}

 if(n===8){const wiped=new Set();for(const kind of ['cold','room']){const cup=document.getElementById(`bottle-${kind}`);let last=null,distance=0;pointer(cup,e=>{distance=0;last={x:e.clientX,y:e.clientY};},e=>{if(last){distance+=Math.hypot(e.clientX-last.x,e.clientY-last.y);last={x:e.clientX,y:e.clientY};}},()=>{last=null;if(distance<30||a().explain.bottleWiped||!q().transferPrediction)return;wiped.add(kind);cup.innerHTML=dewPicture(0,[],kind==='cold',true);const label=document.querySelector(`[data-bottle-label="${kind}"]`);if(label)label.textContent='겉면을 닦았어';if(wiped.size===2)handleInquiry('ix-bottle-start',ctx);});}}
 if(n===7){for(const kind of ['cold','room']){const cup=document.getElementById(`wipe-${kind}`);let ids=[],moved=false;const touch=e=>{const svg=cup.querySelector('svg'),point=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());ids=wipeDroplets(ids,point,25);ids.forEach(id=>svg.querySelector(`[data-droplet="${id}"]`)?.setAttribute('opacity','0'));moved=true;};pointer(cup,e=>{stop();ids=[];moved=false;touch(e);},touch,()=>{if(moved)wipe(kind,ids,ctx);});}}
}
export function inquiryNotebook(){const s=a(),i=q();return `<div class="notebook-pictures">${s.draw.strokes.length&&s.draw.records.length?`<h3>내 물그림 기록</h3>${drawCards(s.draw).replace(/<button[^>]*>/g,'<div class="picture-record">').replaceAll('</button>','</div>')}`:''}${i.drawArchive.map((d,k)=>`<details><summary>이전 물그림 실험 ${k+1}</summary><p>처음 예상 · ${drawingPredictionLabel(d.prediction||'unrecorded')}</p>${d.prediction==='unrecorded'&&d.savedPrediction?`<p>이전 저장의 예상 입력 · ${drawingPredictionLabel(d.savedPrediction)} (최초 시점 미확인)</p>`:''}<p>관찰 후 생각 · ${d.reflection?drawingPredictionLabel(d.reflection):'기록 없음'}</p><p>관찰 결과 · ${d.result?.faster?drawingPredictionLabel(d.result.faster):'아직 결론 없음'}</p>${d.records.length?d.records.map(r=>graphDraw(d.strokes,r.time)).join(''):graphDraw(d.strokes,0)}</details>`).join('')}${s.dew.records.length?`<h3>컵의 전후 모습</h3><div class="record-pair">${s.dew.records.map(r=>`<figure>${dewPicture(r.cold.time)}<figcaption>${r.kind==='before'?'처음':'나중'} · 차가운 컵</figcaption></figure>`).join('')}</div>`:''}${challengeNotes(s)}</div>`;}
function challengeNotes(s){const found=hiddenScenes.filter(c=>s.sort.hidden.placed[c.id]).length,trials=s.freeze.challenge.trials,best=bestFreezeChallenge(trials);return found||best?`<h3>도전 기록</h3><p>숨은 물 찾기 ${found} / ${hiddenScenes.length}곳</p>${best?`<p>다른 양 얼음 높이 예측 · 가장 가까운 차이 ${best.error} · 도전 ${trials.length}회</p>`:''}`:'';}

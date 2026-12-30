import {currentTrialValid,testCollector} from './domain.js';
import {workshopTools,funnelPlaced,liveRun,previousTrial} from './workshop-controls.js';
import {btn,icon} from './ui.js';

// Crops of the same illustrations used by the final device. One viewBox keeps
// each moving part, its touch target and the water path together at every size.
const crops={
 plate:[38,107,452,325],ramp:[525,176,488,136],funnel:[1056,41,440,408],
 tube:[167,517,177,441],bucket:[549,520,436,426],pack:[518,84,500,348]
};
function art(key,x,y,w,h){
 const pack=key==='pack';
 return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${crops[key].join(' ')}" preserveAspectRatio="none" overflow="hidden"><image href="/assets/${pack?'learning/real-tools':'v2/workshop-atlas'}.webp" width="1536" height="${pack?512:1024}"/></svg>`;
}
function toolButton(tool,s){
 const done=tool.on(s),key=tool.key;
 const picture=key==='plate'?art('pack',2,9,58,42):key==='ramp'?`<g transform="rotate(17 32 30)">${art('ramp',2,19,60,22)}</g>`:art('funnel',5,3,54,54);
 const face=done?icon('check',28):`<svg viewBox="0 0 64 60" aria-hidden="true">${picture}</svg>`;
 return `<button type="button" class="bench-tool${done?' fixed':''}" ${done?'disabled':''} data-action="${tool.action}"><span class="tool-face">${face}</span>${done?tool.done:tool.label}</button>`;
}
function device(s,ready,reduced){
 const result=liveRun(s)??testCollector(s.parts,s.cold,s.angle);
 // Only the part just changed moves. The rest of the board stays put.
 const before=previousTrial(s.trials)?.design;
 const motion=(key,type,from,to)=>!reduced&&before&&s.selected===key&&result.signature===s.trials.at(-1)?.signature
  ?`<animateTransform attributeName="transform" type="${type}" from="${from}" to="${to}" dur=".35s" calcMode="spline" keyTimes="0;1" keySplines=".2 .65 .35 1" fill="freeze"/>`:'';
 const cold=result.generated>0,tilted=s.angle>0,joined=funnelPlaced(s)||result.ok;
 const running=cold&&tilted&&result.passed>=3;
 const x=joined?454:592,angle=tilted?10:0;
 const label=(cx,cy,name)=>`<text x="${cx}" y="${cy}" text-anchor="middle" class="device-label">${name}</text>`;
 const part=(index,svg,hit)=>{
  const t=workshopTools[index];
  return !ready&&!t.on(s)?`<g class="device-part">${svg}<rect ${hit} fill="transparent" data-action="${t.action}" data-tap/></g>`:svg;
 };
 const drop=(path,delay,seconds,sx,sy)=>`<g ${reduced?`transform="translate(${sx} ${sy})"`:''}>${reduced?'':`<animateMotion path="${path}" begin="-${delay}s" dur="${seconds}s" repeatCount="indefinite"/>`}<use href="#bench-drop"/></g>`;
 const flow=running?`<path d="M182 160 L410 200" stroke="#008cbd" stroke-width="6" stroke-linecap="round" opacity=".72"/>
  ${[0,.4,.8].map((t,i)=>drop('M182 160 L410 200',t,1.2,213+i*77,165+i*13.5)).join('')}
  ${joined?`<path d="M410 200 Q418 204 420 219 M454 267 V350" stroke="#0ea5d4" stroke-width="6" stroke-linecap="round" opacity=".72"/>
    ${drop('M410 200 Q418 204 420 219',0,.6,418,211)}
    ${drop('M454 271 V346',0,1,454,289)}${drop('M454 271 V346',.5,1,454,319)}`:
    `<path d="M410 200 Q417 205 417 237 V303" stroke="#087ca2" fill="none" stroke-width="2" stroke-dasharray="5 7"/>
     <ellipse cx="417" cy="307" rx="22" ry="5" fill="#8fe4fa" stroke="#177ea3" stroke-width="2"/>
     ${[0,.35,.7].map((t,i)=>drop('M410 200 Q417 205 417 237 V302',t,1.05,417,220+i*35)).join('')}`}`:'';
 const last=result.ok?'공기 중 수증기가 차가운 판에서 물방울이 되어 물통에 모였어.':!cold?'아직 판에 물방울이 맺히지 않았어.':result.retained?'차가운 판에 맺힌 물방울이 평평한 판에 고였어.':'판을 따라 흐른 물이 물통 밖으로 새고 있어.';
 return `<svg class="water-device" viewBox="0 0 720 400" role="img" aria-label="${last}">
  <defs>
   <linearGradient id="bench-blue" x2="0" y2="1"><stop stop-color="#75efff"/><stop offset="1" stop-color="#0288d3"/></linearGradient>
   <g id="bench-drop"><path d="M0 -8 C-1 -5 -6 -1 -6 2 a6 6 0 1 0 12 0 Q6 -1 0 -8" fill="url(#bench-blue)" stroke="#075983" stroke-width="1.3"/><ellipse cx="-2" cy="1" rx="1.3" ry="2" fill="white"/></g>
  </defs>
  <ellipse cx="454" cy="387" rx="64" ry="9" fill="#064e66" opacity=".16"/>
  ${art('bucket',404,316,100,78)}${art('tube',438,264,32,66)}
  ${label(526,301,'연결관')}${label(536,363,'물통')}
  ${result.collected?`<g class="bench-fill">${reduced?'':'<animate attributeName="opacity" from="0" to="1" dur=".8s" fill="freeze"/>'}<path d="M416 353 Q454 361 492 353 L488 375 Q454 387 420 375 Z" fill="url(#bench-blue)" opacity=".85"/><ellipse cx="454" cy="353" rx="38" ry="6" fill="#8bf1ff" stroke="#018fcd" stroke-width="2"/></g>`:''}
  ${part(2,`<g transform="translate(${x} 0)">${joined&&!funnelPlaced(before||s)?motion('funnel','translate','592 0','454 0'):''}${art('funnel',-57,204,114,76)}${label(0,189,'깔때기')}</g>`,`x="${x-65}" y="162" width="130" height="118"`)}
  ${part(0,art('plate',125,9,161,112)+label(78,67,'냉각판'),'x="26" y="4" width="270" height="116"')}
  ${cold?`<g class="bench-pack">${!before?.cold?motion('plate','translate','40 -15','0 0'):''}${art('pack',213,2,98,69)}</g>
   ${drop('M157 78 V151',.15,1.3,157,95)}${drop('M191 78 V155',.65,1.3,191,128)}${drop('M238 78 V163',.95,1.3,238,102)}`:''}
  ${part(1,`<g transform="rotate(${angle} 173 155)">${tilted&&!before?.angle?motion('ramp','rotate','0 173 155','10 173 155'):''}${art('ramp',139,138,283,40)}</g>${label(92,165,'경사판')}`,'x="43" y="123" width="375" height="83"')}
  ${result.retained?`<path d="M161 154 Q195 150 244 154 T333 154 L385 155 Q388 163 378 164 H166 Q159 163 161 154Z" fill="url(#bench-blue)" stroke="#1280a1" stroke-width="1.5"/>`:''}
  ${flow?`<g>${reduced?'':'<animate attributeName="opacity" from="0" to="1" dur=".48s" fill="freeze"/>'}${flow}</g>`:''}
 </svg>`;
}

export function waterBench(s,reduced){
 const ready=currentTrialValid(s),all=workshopTools.every(t=>t.on(s));
 const compare=all&&!ready;
 const finish=`${btn('이 장치로 출발 '+icon('arrow',26),'complete-5','gold wide')}
  <details class="tool-drawer"><summary>더 살펴보기</summary>
   ${btn('내 장치 3D로 보기','three-device','wide')}${btn('물 모으는 원리','workshop-collector','wide')}${btn('다시 만들기','workshop-retry','wide')}
  </details>`;
 const controls=ready?finish:compare?(!liveRun(s)?btn('물길 확인하기','test-workshop','primary'):btn('다시 만들기','workshop-retry','primary')):`<div class="bench-tools" role="group" aria-label="그림이나 버튼을 눌러 물길 고치기">${workshopTools.map(t=>toolButton(t,s)).join('')}</div>`;
 const still=reduced||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 return `<div class="experiment-layout workshop-layout">
  <div class="lab-stage" aria-live="polite">${device(s,ready,still)}</div>
  <aside class="control-panel bench-panel" aria-label="물길 고치기">${controls}</aside>
 </div>`;
}

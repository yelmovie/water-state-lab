import {defaultParts,testCollector} from './domain.js';

// The final device still slides horizontally on a ten-unit grid.
export function partPosition(key,x,y){
 const snap=(value,min,max)=>Math.max(min,Math.min(max,Math.round(value/10)*10));
 return {x:snap(x,60,key==='ramp'?480:650),y:snap(y,60,390)};
}
export const rampTilt=20;
export const funnelSeat=ramp=>({x:ramp.x+190,y:ramp.y+45});
export function previousTrial(trials){
 const last=trials.at(-1);
 for(let i=trials.length-2;i>=0;i--)if(trials[i].design&&trials[i].signature!==last?.signature)return trials[i];
}
export function liveRun(s){
 const last=s.trials.at(-1);
 return last&&last.signature===testCollector(s.parts,s.cold,s.angle).signature?last:null;
}
export function funnelPlaced(s){
 const seat=funnelSeat(s.parts.ramp);
 return s.parts.funnel.x===seat.x&&s.parts.funnel.y===seat.y;
}
export const workshopTools=[
 {key:'plate',action:'toggle-cold',label:'냉각팩 붙이기',done:'판이 차가워졌어',on:s=>s.cold},
 {key:'ramp',action:'ramp-tilt',label:'판 기울이기',done:'판을 기울였어',on:s=>s.angle>0},
 {key:'funnel',action:'funnel-fix',label:'깔때기 옮기기',done:'깔때기를 이었어',on:funnelPlaced}
];

// Use results from the actual device. Keep the state before the first change and any
// unsampled edit from an older save. A repeated tap never undoes a child's work.
function measure(s){
 const trial=testCollector(s.parts,s.cold,s.angle);
 if(s.trials.at(-1)?.signature!==trial.signature)s.trials.push(trial);
 if(s.trials.length>12)s.trials.splice(0,s.trials.length-12);
 return trial;
}
export function changeWorkshop(s,action){
 if(action==='test-workshop')return measure(s);
 if(action==='workshop-retry'){
  Object.assign(s,{parts:defaultParts(),cold:false,angle:0,selected:'plate'});
  return measure(s);
 }
 const tool=workshopTools.find(t=>t.action===action);
 if(!tool)return null;
 if(tool.on(s))return false;
 measure(s);
 if(tool.key==='plate')s.cold=true;
 if(tool.key==='ramp')s.angle=rampTilt;
 if(tool.key==='funnel')Object.assign(s.parts.funnel,funnelSeat(s.parts.ramp));
 s.selected=tool.key;
 return measure(s);
}

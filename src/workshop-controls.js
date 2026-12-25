import {testCollector} from './domain.js';
// Pointer and button movement share the same ten-unit model grid.
export function partPosition(key,x,y){
 const snap=(value,min,max)=>Math.max(min,Math.min(max,Math.round(value/10)*10));
 return {x:snap(x,60,key==='ramp'?480:650),y:snap(y,60,390)};
}
// Where the funnel catches water leaving a ramp tilted to rampTilt.
export const rampTilt=20;
export const funnelSeat=ramp=>({x:ramp.x+190,y:ramp.y+45});
export function previousTrial(trials){
 const last=trials.at(-1);
 for(let i=trials.length-2;i>=0;i--)if(trials[i].design&&trials[i].signature!==last?.signature)return trials[i];
}

// Chapter 9 opens a fix only after the child runs the device, taps where the water stopped and picks why.
// The answers live for the run they read: a new run asks again.
export const faultPart={cold:'plate',flat:'ramp',gap:'funnel'};
export const faultFix={cold:'toggle-cold',flat:'ramp-tilt',gap:'funnel-fix'};
// Shown in this order on purpose: faults come cold, flat, gap, so no reason sits in the same place as its turn.
export const faultReasons=[['gap','판 끝과 깔때기가 떨어져 있어'],['cold','판이 차갑지 않아'],['flat','판이 평평해']];
export const stopParts=['ramp','funnel','plate']; // the same rule for where the water stopped, out of step with the reasons too
const probe={run:null,stop:'',why:''};
export function liveRun(s){const last=s.trials.at(-1);return last&&last.signature===testCollector(s.parts,s.cold,s.angle).signature?last:null;}
export function workshopProbe(s){
 const run=liveRun(s);
 if(!run||run.ok)return null;
 if(probe.run!==run)Object.assign(probe,{run,stop:'',why:''});
 return {fault:!s.cold?'cold':s.angle<=0?'flat':'gap',stop:probe.stop,why:probe.why};
}
/** true or false for a fair answer, null when nothing is being asked. */
export function probeStop(s,part){const p=workshopProbe(s);if(!p||p.stop)return null;if(faultPart[p.fault]!==part)return false;probe.stop=part;return true;}
export function probeWhy(s,why){const p=workshopProbe(s);if(!p?.stop||p.why)return null;if(p.fault!==why)return false;probe.why=why;return true;}
// After a good run every condition may be switched to compare; before that only the fix for the found reason opens.
export function fixOpen(s,action){if(liveRun(s)?.ok)return true;const p=workshopProbe(s);return !!p?.why&&faultFix[p.why]===action;}
// The funnel's target ring is second-try help: it shows after two runs that leaked off a tilted, cold ramp.
export const gapMisses=s=>s.trials.filter(t=>!t.ok&&t.design?.cold&&t.design.angle>0).length;

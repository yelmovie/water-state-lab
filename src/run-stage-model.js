// A learning model, not a simulation of real time or scale.
// The 3D run stage only reports what happened (stood on a plate, opened the valve, reached a gate).
// drop-adventure-model.js still decides every change of form and every gate, exactly as in the 2D screen.
import {expeditions,restoreAdventure,adventureMove} from './drop-adventure-model.js';

/** Speed, jump and reach shared by every form. FORM below holds the few numbers that differ. */
export const RUN={speed:5.6,depthSpeed:4.2,accel:40,airAccel:26,gravity:26,jump:9.6,halfW:.68,height:1.1,coyote:.1,buffer:.14,substeps:5,maxDt:.05,halfZ:3,fallDepth:3.4,level:3,deviceSpan:5.6,padHalf:1.1,valveReach:1.4};
export const RUN_ACTIONS={heat:'warm',cool:'cool',valve:'space',gate:'move'};
export const RUN_PLACES=[
 {name:'샘터 물길',art:'/assets/run-stage/backdrop.webp',crop:1,stone:0xffffff,water:0xffffff},
 {name:'얼음 수로',art:'/assets/stages/winter-waterworks.webp',crop:.59,stone:0xc8daf3,water:0xaacaff},
 {name:'햇살 언덕',art:'/assets/stages/sun-courtyard.webp',crop:.45,stone:0xffe2a6,water:0xd8f1ee},
 {name:'이슬 온실',art:'/assets/stages/dew-greenhouse.webp',crop:.56,stone:0xb7dfc9,water:0xc0e4d1},
 {name:'물길 공방',art:'/assets/v2/lab-workshop.webp',crop:.58,stone:0xdbe4ed,water:0xb8dfff}
];
const FLOOR=1.2,EDGE=1e-4;
/** What each form is like on the path: water lies flat, vapour is wide and floats up slowly, ice is solid enough to float. */
export const FORM={ice:{height:1.1,gravity:RUN.gravity},water:{height:.45,gravity:RUN.gravity},vapor:{height:1.4,gravity:13.5}};
/** Between the plates and every gate stands one branch that only the form this gate needs gets through. */
export const BRANCH={
 water:{kind:'slot',name:'낮은 틈',sign:'흐르는 모습만 지나가요',stop:'틈이 너무 낮아서 지나갈 수 없어.'},
 vapor:{kind:'ledge',name:'높은 턱',sign:'떠오르는 모습만 넘어가요',stop:'턱이 너무 높아서 넘어갈 수 없어.'},
 ice:{kind:'pool',name:'물웅덩이',sign:'물 위에 뜨는 모습만 건너요',stop:'입구가 낮아서 들어갈 수 없어.',mixed:'웅덩이에 섞여 버렸어.'}
};
const WALLS=new Set(['slot','ledge','roof']);

/** Rule connection: one stage event becomes one existing adventure action, nothing more. */
export function runMove(adventure,kind){
 const before=restoreAdventure(adventure),action=RUN_ACTIONS[kind];
 if(!action)return {state:before,action:null,passed:false,blocked:false,phaseChanged:false};
 const state=adventureMove(before,action);
 return {state,action,passed:state.gate>before.gate,blocked:kind==='gate'&&!before.done&&state.gate===before.gate,phaseChanged:state.phase!==before.phase};
}

/** After three stops at one gate the companion says which plate to try. The gate itself is still judged by the model. */
export function runHint(adventure){
 const s=restoreAdventure(adventure);if(s.done)return '';
 const gate=expeditions[s.chapter].gates[s.gate],rank={ice:0,water:1,vapor:2};
 if(s.phase===gate.phase)return '지금 모습이면 지나갈 수 있어. 관문까지 달려가 봐.';
 if(rank[gate.phase]>rank[s.phase])return '주황색 열판 위에 서서 ‘열 주기’를 두 번 눌러 봐.';
 if(s.phase==='water'&&gate.space&&!s.space)return '밸브 앞에서 물을 조금 덜어 얼 자리를 남긴 다음, 파란 냉각판에서 ‘열 빼앗기’를 두 번 눌러 봐.';
 return '파란 냉각판 위에 서서 ‘열 빼앗기’를 두 번 눌러 봐.';
}

/** 3D first unless the device, a setting or the learner asks for the existing screen. Teachers start on the existing screen and may switch. */
export function adventureMode({webgl=false,reduced=false,admin=false,choice=null,failed=false}={}){
 if(!webgl||reduced||failed)return '2d';
 if(choice==='2d'||choice==='3d')return choice;
 return admin?'2d':'3d';
}

// Obstacles between gates. Each gate's branch took the place of one jump-only step or mole.
const PLAN=[
 [[],['gap']],
 [['gap'],['bridge:front']],
 [['gap','stairs'],[]],
 [[],['stepping']],
 [['gap'],['bridge:back'],[]]
];
const rise=gate=>gate.scene==='air'?RUN.level:gate.scene==='condenser'?-RUN.level:0;
const causeway=(x,y)=>({x0:x,x1:x+15,join:x+9,y});

export function buildCourse(chapter){
 const mission=expeditions[chapter],boxes=[],segments=[],moles=[],lanes=[],branches=[];
 let y=0,low=0;for(const gate of mission.gates){y+=rise(gate);low=Math.min(low,y);}
 y=-low;let x=0;
 const add=(kind,x0,x1,y0,y1,z0=-RUN.halfZ,z1=RUN.halfZ)=>boxes.push({kind,x0,x1,y0,y1,z0,z1});
 const floor=(x0,x1)=>add('floor',x0,x1,y-FLOOR,y);
 const layCauseway=link=>add('causeway',link.x0,link.x1,link.y-FLOOR,link.y);
 const entry=chapter>0?causeway(0,y):null;
 if(entry){layCauseway(entry);x=entry.x1;}
 mission.gates.forEach((gate,index)=>{
  const checkpoint={x:x+1.4,y,z:0};floor(x,x+4);x+=4;
  for(const name of PLAN[chapter][index]){
   const [type,side]=name.split(':');
   if(type==='step'){floor(x,x+7);add('step',x+2.5,x+5,y,y+.9);x+=7;}
   if(type==='gap'){floor(x,x+2.6);floor(x+5,x+7.6);x+=7.6;}
   if(type==='stairs'){floor(x,x+9.5);add('step',x+2,x+8,y,y+.9);add('step',x+4,x+6,y+.9,y+1.8);x+=9.5;}
   if(type==='bridge'){const z=side==='front'?[.6,2.8]:[-2.8,-.6];floor(x,x+2.5);add('bridge',x+2.5,x+8.5,y-.5,y,z[0],z[1]);floor(x+8.5,x+11);lanes.push({x0:x+.8,x1:x+8.8,z:(z[0]+z[1])/2});x+=11;}
   if(type==='stepping'){floor(x,x+2.5);add('stone',x+4.8,x+6.8,y-FLOOR,y,-1.8,1.8);floor(x+9.1,x+11.6);x+=11.6;}
   if(type==='mole'){floor(x,x+5);moles.push({x:x+2.5,y,range:2.1,speed:1.5,phase:moles.length*1.7+chapter});x+=5;}
  }
  const station={x:x+1,y,z:0},pads={heat:{x:x+3.4,z:-1.5},cool:{x:x+3.4,z:1.5}},valve=gate.space?{x:x+6.4,z:-2.1}:null;
  floor(x,x+9);x+=9;
  const branch={...BRANCH[gate.phase],phase:gate.phase,segment:index,x0:x,y};
  if(branch.kind==='slot'){floor(x,x+8);add('slot',x+2.8,x+5.2,y+.8,y+3.6);add('post',x+2.8,x+5.2,y,y+.8,-RUN.halfZ-.35,-RUN.halfZ);branch.mid=x+4;branch.top=y+3.6;x+=8;}
  if(branch.kind==='ledge'){floor(x,x+9);add('ledge',x+3,x+5.5,y,y+2.6);branch.mid=x+4.25;branch.top=y+2.6;x+=9;}
  if(branch.kind==='pool'){
   floor(x,x+2.5);boxes.push({kind:'pool',only:'ice',x0:x+2.5,x1:x+8.5,y0:y-FLOOR,y1:y,z0:-RUN.halfZ,z1:RUN.halfZ});floor(x+8.5,x+11);
   // A low entrance over the start of the puddle: ice and water fit under it, wide vapour does not.
   add('roof',x+2,x+4.4,y+1.25,y+3.6);add('post',x+2,x+4.4,y,y+1.25,-RUN.halfZ-.35,-RUN.halfZ);
   branch.mid=x+5.5;branch.top=y+3.6;x+=11;
  }
  branch.x1=x;branches.push(branch);
  boxes.push({kind:'gate',gate:index,x0:x,x1:x+.5,y0:-99,y1:99,z0:-RUN.halfZ,z1:RUN.halfZ});
  const next=y+rise(gate);
  segments.push({index,gate,level:y,checkpoint,station,pads,valve,branch,gateX:x,exit:{x:x+RUN.deviceSpan+1.4,y:next,z:0}});
  x+=RUN.deviceSpan;y=next;
 });
 const exit=chapter<expeditions.length-1?causeway(x+5.5,y):null;
 let length=x+9;
 floor(x,exit?.x0??length);
 if(exit){layCauseway(exit);length=exit.x1+7;add('next-bank',exit.x1,length,y-FLOOR,y);}
 return {chapter,boxes,segments,moles,lanes,branches,entry,exit,finish:{x:x+1.4,y,z:0},length,minY:Math.min(...boxes.filter(b=>b.kind!=='gate').map(b=>b.y1))};
}

export function createRunner(course,adventure){
 const s=restoreAdventure(adventure),at=s.done?course.finish:course.segments[s.gate].checkpoint;
 const x=course.entry&&!s.done&&s.gate===0&&s.steps===0&&s.mistakes===0?course.entry.join:at.x;
 return {x,y:at.y,z:at.z,vx:0,vy:0,vz:0,grounded:true,coyote:0,buffer:0,facing:1,checkpoint:{...at},armed:true,transit:null,stun:0,safe:0,time:0,falls:0,wall:null};
}

// A closed gate is a wall; the puddle holds up only ice.
const solid=(box,openGates,phase)=>box.kind==='gate'?box.gate>=openGates:!box.only||box.only===phase;
const overlaps=(r,b,tall)=>r.x+RUN.halfW>b.x0+EDGE&&r.x-RUN.halfW<b.x1-EDGE&&r.z+RUN.halfW>b.z0+EDGE&&r.z-RUN.halfW<b.z1-EDGE&&r.y+tall>b.y0+EDGE&&r.y<b.y1-EDGE;
const approach=(value,target,amount)=>value<target?Math.min(target,value+amount):Math.max(target,value-amount);
export const moleDepth=(mole,time)=>mole.range*Math.sin(time*mole.speed/mole.range+mole.phase);

/** Highest surface under a point, for the round shadow and for looking one step ahead. A form that sinks sees through the puddle. */
export function groundBelow(course,x,z,y=Infinity,phase=null){
 let top=-Infinity;
 for(const b of course.boxes)if(b.kind!=='gate'&&(!phase||!b.only||b.only===phase)&&x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1&&b.y1<=y+.05&&b.y1>top)top=b.y1;
 return top;
}

/** Where the runner stands, if it is a place with a job: a plate or the valve. */
export function runZone(course,r){
 if(!r.grounded||r.transit)return null;
 for(const seg of course.segments){
  if(Math.abs(r.y-seg.level)>.3)continue;
  for(const kind of ['heat','cool']){const p=seg.pads[kind];if(Math.abs(r.x-p.x)<=RUN.padHalf&&Math.abs(r.z-p.z)<=RUN.padHalf)return {kind,segment:seg.index};}
  if(seg.valve&&Math.hypot(r.x-seg.valve.x,r.z-seg.valve.z)<=RUN.valveReach)return {kind:'valve',segment:seg.index};
 }
 return null;
}

/** The ride through a device is a game picture of the passage the model already allowed:
 * water lies low along the channel, ice hops into the tank and out, vapour rises, drops run down the cold plate. */
export function transitPoint(seg,from,k){
 const e=k*k*(3-2*k),to=seg.exit,scene=seg.gate.scene,part=(a,b)=>Math.max(0,Math.min(1,(e-a)/(b-a))),hump=t=>Math.sin(Math.PI*t);
 const x=from.x+(to.x-from.x)*e,z=from.z+(to.z-from.z)*Math.min(1,e*3);
 let y=from.y+(to.y-from.y)*e;
 if(scene==='channel')y=from.y-.1*Math.min(1,e*6,(1-e)*6);
 if(scene==='cooling')y=e<.32?from.y-.3*part(0,.32)+1.9*hump(part(0,.32)):e<.6?from.y-.3:from.y-.3*(1-part(.6,1))+1.9*hump(part(.6,1));
 if(scene==='air')y=from.y+(to.y-from.y)*Math.min(1,e*1.7)+hump(e)*1.1;
 if(scene==='condenser'){const cup=to.y+1.3;y=e<.65?from.y+(cup-from.y)*part(.1,.65):cup+(to.y-cup)*part(.65,1)+.5*hump(part(.65,1));}
 return {x,y,z};
}
export function beginTransit(r,seg){
 r.transit={segment:seg.index,t:0,dur:{channel:1.5,cooling:2.1,air:2,condenser:2}[seg.gate.scene],from:{x:r.x,y:r.y,z:r.z}};
 r.vx=r.vy=r.vz=0;r.grounded=false;r.stun=0;
}
/** Stopped at a gate: a small hop back, no penalty. */
export function bounce(r){r.vx=-6.5;r.vy=5.5;r.vz=0;r.grounded=false;r.stun=.45;r.armed=false;}

/** One frame of running. `input` is {x,z,jump}; returns what happened so the caller can ask the model. */
export function stepRunner(r,course,adventure,input,dt){
 const events=[];dt=Math.min(RUN.maxDt,Math.max(0,Number(dt)||0));if(!dt)return events;
 r.time+=dt;
 if(r.transit){
  const seg=course.segments[r.transit.segment];r.transit.t+=dt;
  const k=Math.min(1,r.transit.t/r.transit.dur);Object.assign(r,transitPoint(seg,r.transit.from,k));
  if(k>=1){const next=course.segments[seg.index+1]?.checkpoint??course.finish;r.transit=null;Object.assign(r,next);r.checkpoint={...next};r.grounded=true;r.armed=true;events.push({type:'arrived',segment:seg.index});}
  return events;
 }
 const s=restoreAdventure(adventure),openGates=s.done?Infinity:s.gate,seg=s.done?null:course.segments[s.gate],form=FORM[s.phase]??FORM.water;
 if(input.jump)r.buffer=RUN.buffer;
 const held=r.stun>0,ix=held?0:Math.sign(input.x||0),iz=held?0:Math.sign(input.z||0);
 if(ix)r.facing=ix;
 const h=dt/RUN.substeps;let touched=null,wall=null,landed=0;
 if(r.wall!==null&&r.x<r.wall-1.5)r.wall=null;
 for(let i=0;i<RUN.substeps;i++){
  const rate=(held?.25:1)*(r.grounded?RUN.accel:RUN.airAccel)*h;
  r.vx=approach(r.vx,ix*RUN.speed,rate);r.vz=approach(r.vz,iz*RUN.depthSpeed,rate);
  r.coyote=r.grounded?RUN.coyote:r.coyote-h;r.buffer-=h;r.stun-=h;r.safe-=h;
  if(r.buffer>0&&r.coyote>0&&!held){r.vy=RUN.jump;r.grounded=false;r.coyote=0;r.buffer=0;events.push({type:'jump'});}
  r.vy=Math.max(-30,r.vy-form.gravity*h);
  r.x=Math.max(RUN.halfW,Math.min(course.length-RUN.halfW,r.x+r.vx*h));
  for(const b of course.boxes)if(solid(b,openGates,s.phase)&&overlaps(r,b,form.height)){r.x=r.vx>0?b.x0-RUN.halfW:b.x1+RUN.halfW;if(r.vx>0){if(b.kind==='gate')touched=b;if(WALLS.has(b.kind))wall=b;}r.vx=0;}
  // Vapour pressed against the high ledge floats up over it.
  if(wall?.kind==='ledge'&&s.phase==='vapor'&&r.grounded)r.buffer=RUN.buffer;
  r.z=Math.max(-RUN.halfZ+RUN.halfW,Math.min(RUN.halfZ-RUN.halfW,r.z+r.vz*h));
  for(const b of course.boxes)if(solid(b,openGates,s.phase)&&overlaps(r,b,form.height)){r.z=r.vz>0?b.z0-RUN.halfW:b.z1+RUN.halfW;r.vz=0;}
  const falling=r.vy;r.y+=r.vy*h;r.grounded=false;
  for(const b of course.boxes)if(solid(b,openGates,s.phase)&&overlaps(r,b,form.height)){if(r.vy<=0){r.y=b.y1;r.grounded=true;landed=Math.min(landed,falling);}else r.y=b.y0-form.height;r.vy=0;}
 }
 // A form that the branch does not let through is stopped once per try; vapour at the ledge is not stopped, it floats.
 if(wall&&r.wall===null&&!(wall.kind==='ledge'&&s.phase==='vapor')){r.wall=wall.x0;events.push({type:'blocked',kind:wall.kind,segment:seg?.index??-1});}
 const pool=course.boxes.find(b=>b.kind==='pool'&&b.only!==s.phase&&r.x>b.x0&&r.x<b.x1&&r.y<b.y1-1);
 if(pool){events.push({type:'fell',into:'pool',at:{x:r.x,y:pool.y1,z:r.z}});Object.assign(r,r.checkpoint,{vx:0,vy:0,vz:0,grounded:true,stun:0,armed:true,wall:null});r.falls++;return events;}
 if(landed<-4)events.push({type:'land'});
 if(r.y<course.minY-RUN.fallDepth){Object.assign(r,r.checkpoint,{vx:0,vy:0,vz:0,grounded:true,stun:0,armed:true});r.falls++;events.push({type:'fell'});return events;}
 if(seg){
  if(r.grounded&&r.x>=seg.station.x&&r.checkpoint.x<seg.station.x&&Math.abs(r.y-seg.level)<.05){r.checkpoint={...seg.station,z:r.z};events.push({type:'checkpoint',segment:seg.index});}
  if(!r.armed&&r.x<seg.gateX-RUN.halfW-1)r.armed=true;
  if(touched&&touched.gate===seg.index&&r.armed){r.armed=false;events.push({type:'gate',segment:seg.index});}
 }
 if(s.done&&course.exit&&r.armed&&r.grounded&&r.x>=course.exit.join){r.armed=false;events.push({type:'next-stage'});}
 for(const mole of course.moles){
  if(r.safe>0||Math.abs(r.y-mole.y)>1)continue;
  if(Math.abs(r.x-mole.x)<.8&&Math.abs(r.z-moleDepth(mole,r.time))<.8){r.vx=-5.5;r.vy=4.5;r.grounded=false;r.stun=.4;r.safe=1.4;events.push({type:'flinch'});}
 }
 return events;
}

import {missions} from './domain.js';
import {lineLeft} from './voice-lines.js';
import {soundUnlocked} from './sound.js';

export const MAP_VILLAINS_KEY='water-state-lab:map-villains:v1';
const sessionClears=new Set();
// Ready villains already announced with the appear sound in this tab; map re-entry stays quiet.
const announcedVillains=new Set();
export const mapVillainToken=(state,id)=>state.mapRunId+JSON.stringify(state.evidence[id]||null);
function readVillainRecord(storage,key=MAP_VILLAINS_KEY){
 try{
  const raw=JSON.parse((storage??globalThis.localStorage).getItem(key)||'{}');
  if(raw&&typeof raw==='object'&&!Array.isArray(raw))return raw;
 }catch{}
 return {};
}
/** Per island, in mission order: its villain is cleared for the current completed run. The achievement cards read this. */
export function clearedMapVillains(state,storage){
 const record=readVillainRecord(storage);
 return missions.map((mission,index)=>{
  const token=mapVillainToken(state,mission.id);
  return state.completed.includes(mission.id)&&(record[index]===token||sessionClears.has(index+':'+token));
 });
}
export const remainingMapVillains=(state,storage)=>clearedMapVillains(state,storage).filter(cleared=>!cleared).length;
export function recordMapVillainClear(index,token,storage,key=MAP_VILLAINS_KEY){
 sessionClears.add(index+':'+token);
 const record=readVillainRecord(storage,key);record[index]=token;
 try{(storage??globalThis.localStorage).setItem(key,JSON.stringify(record));return true;}catch{return false;}
}

/** Elliptical body bounds ignore transparent sprite corners at any map zoom. */
export function spritesTouch(actor,target){
 if(!actor?.width||!actor.height||!target?.width||!target.height)return false;
 const dx=actor.left+actor.width*.5-target.left-target.width*.5;
 const dy=actor.top+actor.height*.55-target.top-target.height*.55;
 const rx=actor.width*.3+target.width*.32,ry=(actor.height+target.height)*.36;
 return (dx/rx)**2+(dy/ry)**2<=1;
}

/** Combat changes the finale condition, independently of lesson access. */
// Sprite sheets: map-villain-mole.webp is 4×2 frames, bangul-combat-sheet.webp is 4×1 frames (256 px each).
// The mole faces left in every frame, so facing right is a horizontal flip.
const MOLE={idle:0,step:1,taunt:2,guard:3,lunge:4,hit:5,knocked:6,down:7};
const BANGUL={ready:0,shoot:1,relief:3};
const RANGE=24; // % of map width: how close Bangul must be for the attack button or Space key to reach a villain.
const NEAR=16; // % of map width: Bangul this close makes the villain speak.
const TAUNTS=['뭐? 과학의 힘을 모았다고?!','그 물방울 파동… 설마 나한테?','덤벼 봐라, 꼬마 물방울!'];
// Four places have their own lines: first meeting, meeting again, hit 1, hit 2, retreat. 물길 공방 keeps TAUNTS and the shared hit lines.
const PLACE_LINES={
 '물모양 샘터':['그릇이 달라도 같은 양인 걸 알아냈어? 내가 더 부은 척했는데!','다음엔 샘터를 내 목욕탕으로 만들 테다!','으악, 잠가 둔 밸브가 돌아가!','샘물이 다시 퐁퐁 솟잖아!','내 물길이이~! 샘터는 돌려줄게!'],
 '얼음 다리':['얼면 커지는 걸 알아냈어? 물통을 꽉꽉 채워 두려고 했는데!','꽁꽁 언 배관은 내 작품이었단 말이야!','아야야, 내 밸브까지 얼어붙었어!','막아 둔 얼음이 녹잖아!','으으, 발 시려! 얼음 다리는 돌려줄게!'],
 '햇살 마당':['마른 물이 어디로 갔는지 알아냈어? 내가 마셨다고 우기려 했는데!','햇볕은 내 밸브로도 못 잠그겠네!','으악, 밸브가 너무 뜨거워!','내 물그림이 벌써 다 말랐어!','흥, 햇살 마당은 돌려줄게. 난 그늘로 간다!'],
 '이슬 정원':['컵 바깥 물방울의 비밀을 풀었어? 컵이 샌다고 속이려 했는데!','닦아도 또 맺히다니, 물방울이 나보다 끈질기네!','앗, 내 밸브에도 물방울이 맺혀!','차가운 병에도 또 맺혔잖아!','쳇, 이슬 정원은 촉촉하게 놔둘게!']
};
export const placeLines=name=>PLACE_LINES[name]||null;
const SFX=['끼익!','쾅!','꽉!','뿌직!'];
// Villains wait while a dialog or an achievement card layer (reward-cards.js) is open.
const paused=()=>document.querySelector('dialog[open],.rc-layer');

export function mountMapVillains(world, options) {
 const abort=new AbortController(), timers=new Set(), nodes=[], targets=[];
 const style=document.createElement('style');style.textContent=STYLES;world.append(style);
 const status=document.createElement('span');status.className='mv-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');world.append(status);
 const stored=readVillainRecord(undefined,options.key);
 const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);fn();},ms);timers.add(id);return id;};
 const cancel=id=>{if(id){clearTimeout(id);timers.delete(id);}};
 const reducedNow=()=>options.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
 const touch=matchMedia('(pointer: coarse)').matches;
 const fighter=options.fighter;
 const tell=message=>{status.textContent=message;options.notify?.(message);};
 const pick=list=>list[Math.floor(Math.random()*list.length)];
 // Load both sheets up front so the first pose change never shows an empty frame.
 for(const src of ['/assets/v2/map-villain-mole.webp','/assets/v2/bangul-combat-sheet.webp','/assets/learning/bangul-hit-20261111/bangul-hit.webp'])if(typeof Image==='function')Object.assign(new Image(),{src});
 let fighting=null,nextHurtAt=performance.now()+900;

 const frameAt=(el,f)=>{el.style.backgroundPosition=f==null?'':`${(f%4)*100/3}% ${Math.floor(f/4)*100}%`;el.closest('.mv-target')?.classList.toggle('mv-acting',f!=null);};
 const pointPx=(x,y)=>[x/100*world.offsetWidth,y/100*world.offsetHeight];
 const distanceTo=(position,at=fighter?.at?.())=>at?Math.hypot(position.x-at.x,(position.y-at.y)*(world.offsetHeight/world.offsetWidth||1)):Infinity;
 function arrangeSpeech(){
  const visible=targets.filter(t=>t.say.classList.contains('show')&&t.b.dataset.state!=='cleared');
  const viewport=world.parentElement?.getBoundingClientRect();
  if(!viewport||!visible.length)return;
  const limit={left:Math.max(4,viewport.left+4),right:Math.min(innerWidth-4,viewport.right-4),top:Math.max(4,viewport.top+4),bottom:Math.min(innerHeight-4,viewport.bottom-4)};
  const width=limit.right-limit.left,height=limit.bottom-limit.top;
  if(width<120||height<120)return;
  const obstacles=[...document.querySelectorAll('.journey-main button,.journey-main .map-modes,.journey-main .journey-heading,.journey-shell>.topbar,.mv-creature')].filter(el=>!el.matches('.mv-target')&&!el.closest('[hidden]')&&getComputedStyle(el).visibility==='visible').map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
  const clip=(value,min,max)=>Math.max(min,Math.min(max,value));
  for(const {b,creature,say} of visible){
   const ew=say.offsetWidth,eh=say.offsetHeight;if(!ew||!eh)continue;
   const base=b.getBoundingClientRect(),anchor=creature.getBoundingClientRect(),x=anchor.left+(anchor.width-ew)/2,y=anchor.top-eh-9;
   const opts=[[x,y],[anchor.right+10,y],[anchor.left-ew-10,y],[x,anchor.bottom+10]];
   for(let row=0;row<7;row++)for(let col=0;col<7;col++)opts.push([limit.left+col*(width-ew)/6,limit.top+row*(height-eh)/6]);
   let best=null,score=Infinity;
   for(const [px,py] of opts){
    const left=clip(px,limit.left,limit.right-ew),top=clip(py,limit.top,limit.bottom-eh),right=left+ew,bottom=top+eh;
    const overlap=obstacles.reduce((sum,r)=>sum+Math.max(0,Math.min(right+4,r.right)-Math.max(left-4,r.left))*Math.max(0,Math.min(bottom+4,r.bottom)-Math.max(top-4,r.top)),0);
    const next=overlap*500+Math.hypot(left-x,top-y);
    if(next<score){score=next;best={left,top,right,bottom};}
   }
   const side=best.top+eh<anchor.top?'above':best.top>anchor.bottom?'below':'side';
   const position={top:`${Math.round(best.top-base.top)}px`,left:`${Math.round(best.left-base.left)}px`};
   if(say.style.top!==position.top)say.style.top=position.top;
   if(say.style.left!==position.left)say.style.left=position.left;
   say.dataset.placed=side;
   obstacles.push(best);
  }
 }
 const burst=(x,y,kind,count)=>{
  for(let i=0;i<count;i++){
   const p=document.createElement('span');p.className='mv-particle mv-'+kind;p.style.left=x+'px';p.style.top=y+'px';world.append(p);
   const up=kind==='steam',fall=kind==='sludge';
   const angle=(up?-Math.PI/2:fall?-Math.PI/2:0)+(Math.random()-.5)*(up?1.6:fall?2.2:Math.PI*2),dist=(up?38:26)+Math.random()*22;
   const end=fall?`translate(calc(-50% + ${Math.cos(angle)*dist}px),calc(-50% + ${18+Math.random()*10}px)) scale(.7)`:`translate(calc(-50% + ${Math.cos(angle)*dist}px),calc(-50% + ${Math.sin(angle)*dist}px)) scale(${up?1.6:.9})`;
   const keys=fall?[{transform:'translate(-50%,-50%) scale(.6)',opacity:1},{transform:`translate(calc(-50% + ${Math.cos(angle)*dist*.6}px),calc(-50% + ${Math.sin(angle)*dist*.8}px)) scale(1)`,opacity:1,offset:.45},{transform:end,opacity:0}]:[{transform:'translate(-50%,-50%) scale(.5)',opacity:1},{transform:end,opacity:0}];
   p.animate(keys,{duration:up?700:fall?650:480,easing:fall?'ease-in':'cubic-bezier(.16,1,.3,1)'}).finished.then(()=>p.remove(),()=>p.remove());
  }
 };

 const hitFighter=from=>{
  const now=performance.now();
  if(abort.signal.aborted||document.hidden||paused()||now<nextHurtAt)return;
  nextHurtAt=now+1300;
  const at=fighter?.at?.();
  fighter?.hurt?.(from);options.sound?.('thud');
  status.textContent='앗! 방울이가 두더지에 부딪혔어. 살짝 떨어져서 움직여 봐!';
  if(at&&!reducedNow()){const [x,y]=pointPx(at.x,at.y);burst(x,y-world.offsetWidth*.027,'drop',9);}
 };

 options.stages.forEach((stage,index)=>{
  if(!stage.ready)return;
  const own=placeLines(stage.name);let met=false;
  const token=stage.token||'pending';const cleared=stored[index]===token||sessionClears.has(index+':'+token);
  const b=document.createElement('button');b.type='button';b.className='mv-target';b.style.left=stage.x+'%';b.style.top=stage.y+'%';b.dataset.stage=String(index);b.dataset.state=cleared?'cleared':'ready';
  b.innerHTML='<span class="mv-murk" aria-hidden="true"><i></i><i></i><i></i></span><span class="mv-wave" aria-hidden="true"></span><span class="mv-say" aria-hidden="true"><b></b><small></small></span><span class="mv-creature" aria-hidden="true"><span class="mv-sprite"></span></span><span class="mv-label"></span><span class="mv-meter" aria-hidden="true">● ● ●</span>';
  const label=b.querySelector('.mv-label'),meter=b.querySelector('.mv-meter'),creature=b.querySelector('.mv-creature'),sprite=b.querySelector('.mv-sprite');
  const say=b.querySelector('.mv-say'),sayText=say.querySelector('b'),sayHint=say.querySelector('small');
  let hits=0,busy=false,dx=0,dy=0,facingRight=false,roamTimer=0,sayTimer=0,wasNear=false,lastSaid=-1e9;
  const hint=touch?'공격 버튼을 눌러 봐!':'공격 버튼 · 스페이스!';
  b.setAttribute('aria-label',stage.name+' 물길을 막는 밸브 두더지 · '+(cleared?'퇴치 완료':'물방울 파동으로 세 번 공격'));
  if(cleared){b.disabled=true;label.textContent='물길 정화 완료';meter.textContent='✓';}

  // Runs `next` once the bubble's spoken line has finished (+0.2 s), at most 6 s after `since`; at once when it is silent.
  // `track` keeps the bubble timer so a new line can cancel it; the clear chain keeps its own so nothing cancels the card.
  const afterLine=(next,since=performance.now(),track=true)=>{
   const left=lineLeft(say),spent=performance.now()-since;
   if(left>0&&spent<6000){const id=later(()=>afterLine(next,since,track),Math.min(left+200,6000-spent));if(track)sayTimer=id;}else next();
  };
  const face=right=>{facingRight=right;creature.style.scale=right?'-1 1':'';};
  const speak=(text,withHint=true,ms=2800)=>{
   sayText.textContent=text;sayHint.textContent=withHint?hint:'';sayHint.hidden=!withHint;
   say.classList.remove('show');void say.offsetWidth;say.classList.add('show');arrangeSpeech();lastSaid=performance.now();
   // The bubble stays while its spoken line is still playing (up to 6 s), so the voice is not cut with it.
   cancel(sayTimer);sayTimer=later(()=>afterLine(()=>say.classList.remove('show'),performance.now()-ms),ms);
  };
  const where=()=>{const offset=getComputedStyle(b).translate.match(/-?[\d.]+/g)?.map(Number)||[dx,dy];return {x:stage.x+offset[0]/(world.offsetWidth||1)*100,y:stage.y+(offset[1]||0)/(world.offsetHeight||1)*100};};
  const freeze=()=>{
   cancel(roamTimer);roamTimer=0;b.classList.remove('mv-walking','mv-crank');
   const now=getComputedStyle(b).translate.match(/-?[\d.]+/g)?.map(Number);if(now){dx=now[0];dy=now[1]||0;}
   b.style.transition='none';b.style.translate=`${dx}px ${dy}px`;
  };
  const sfx=text=>{
   const t=document.createElement('span');t.className='mv-sfx';t.textContent=text;t.setAttribute('aria-hidden','true');b.append(t);
   t.animate([{transform:'translate(-50%,0) scale(.6) rotate(-8deg)',opacity:0},{transform:'translate(-50%,-14px) scale(1.15) rotate(6deg)',opacity:1,offset:.3},{transform:'translate(-50%,-34px) scale(1) rotate(0)',opacity:0}],{duration:900,easing:'ease-out'}).finished.then(()=>t.remove(),()=>t.remove());
  };

  // Roaming: wander near the home spot, then stop and wreck the waterway.
  const roam=()=>{
   roamTimer=0;
   if(reducedNow()||busy||b.dataset.state!=='ready')return;
   if(fighting||document.hidden||paused()){roamTimer=later(roam,1000);return;}
   // 1) mischief at the current spot
   b.classList.remove('mv-walking');b.classList.add('mv-crank');
   const [hx,hy]=pointPx(stage.x,stage.y);
   later(()=>{if(b.classList.contains('mv-crank')){sfx(pick(SFX));burst(hx+dx,hy+dy+10,'sludge',5);}},300);
   later(()=>{if(b.classList.contains('mv-crank'))sfx(pick(SFX));},1100);
   roamTimer=later(()=>{
    b.classList.remove('mv-crank');
    if(fighting||document.hidden||paused()){roamTimer=later(roam,700);return;}
    // 2) walk to a new spot around home
    let nx,ny;do{const a=Math.random()*Math.PI*2;nx=Math.cos(a)*(15+Math.random()*17);ny=Math.sin(a)*(6+Math.random()*8);}while(Math.hypot(nx-dx,ny-dy)<18);
    const dur=Math.round(Math.max(430,Math.hypot(nx-dx,ny-dy)/49*1000));
    face(nx>dx);b.classList.add('mv-walking');
    b.style.transition=`translate ${dur}ms linear`;b.style.translate=`${nx}px ${ny}px`;dx=nx;dy=ny;
    roamTimer=later(()=>{b.classList.remove('mv-walking');roamTimer=later(roam,400+Math.random()*700);},dur);
   },1150+Math.random()*450);
  };
  const resume=(ms=1200)=>{if(!roamTimer)roamTimer=later(roam,ms);};

  // Speak when Bangul walks past.
  const watch=()=>{
   if(b.dataset.state==='ready'){
    const at=fighter?.at?.();
    if(at&&!busy){
     const p=where(),ratio=(world.offsetHeight/world.offsetWidth)||1,near=Math.hypot(p.x-at.x,(p.y-at.y)*ratio)<NEAR;
     if(near&&!wasNear&&performance.now()-lastSaid>6000){speak(own?own[met?1:0]:pick(TAUNTS));met=true;}
     wasNear=near;
    }
   }
   later(watch,350);
  };

  const lunge=screenDir=>reducedNow()||creature.animate([{transform:'translateX(0)'},{transform:`translateX(${screenDir*(facingRight?-1:1)*10}px)`},{transform:'translateX(0)'}],{duration:320,easing:'ease-out'});
  const shake=()=>reducedNow()||creature.animate([{transform:'translateX(0)'},{transform:'translateX(5px)'},{transform:'translateX(-4px)'},{transform:'translateX(0)'}],{duration:260});

  const attack=()=>{
   if(busy||b.dataset.state!=='ready')return;
   if(fighting||document.hidden||paused())return;
   if(distanceTo(where())>RANGE){tell(stage.name+' 밸브 두더지에게 가까이 가 보자!');return;}
   busy=true;fighting=b;b.dataset.busy='';hits++;const hit=hits,reduced=reducedNow();
   freeze();b.classList.toggle('mv-reduced',reduced);
   meter.textContent='● '.repeat(3-hit)+'○ '.repeat(hit);
   if(hit===3)b.dataset.state='leaving';
   const at=fighter?.at?.(),[hx,hy]=pointPx(stage.x,stage.y),vx=hx+dx,vy=hy+dy,impactY=vy-14,me=where();
   // Bangul and the villain turn to face each other.
   const bangulRight=!!at&&at.x>me.x;
   face(bangulRight);
   fighter?.pose?.(BANGUL.ready,bangulRight);
   const impact=()=>{
    options.sound?.(hit===3?'finish':'hit');
    frameAt(sprite,hit===1?MOLE.hit:hit===2?MOLE.knocked:MOLE.down);shake();
    b.classList.remove('mv-hit');void b.offsetWidth;b.classList.add('mv-hit');
    if(!reduced)burst(vx,impactY,'drop',7);
    // The exit line (third hit) starts 300 ms after the hit sound so the two do not land on each other.
    const line=(own?own.slice(2):['으악!','아야야, 내 밸브!','내 물길이이~!'])[hit-1];
    if(hit===3&&!reduced)later(()=>speak(line,false,1100),300);else speak(line,false,1100);
    status.textContent=stage.name+' 밸브 두더지에게 '+hit+'번째 물방울 파동!';
   };
   const shoot=()=>{
    fighter?.pose?.(BANGUL.shoot,bangulRight);options.sound?.('shoot');
    if(reduced||!at){impact();return;}
    const [bx,by]=pointPx(at.x,at.y),size=world.offsetWidth*.052,ox=bx+(bangulRight?1:-1)*size*.42,oy=by-size*.5;
    const shot=document.createElement('span');shot.className='mv-shot';shot.style.left=ox+'px';shot.style.top=oy+'px';world.append(shot);
    shot.animate([{transform:'translate(-50%,-50%) scale(.5)'},{transform:`translate(calc(-50% + ${vx-ox}px),calc(-50% + ${impactY-oy}px)) scale(1.1)`}],{duration:280,easing:'cubic-bezier(.5,0,.75,0)'}).finished.then(()=>{shot.remove();if(!abort.signal.aborted)impact();},()=>shot.remove());
   };
   const settle=()=>{frameAt(sprite,null);fighter?.pose?.(null);busy=false;fighting=null;delete b.dataset.busy;b.classList.remove('mv-hit');resume();};
   if(reduced){
    shoot();
    if(hit===3)later(()=>finish(true),100);else later(settle,120);
    return;
   }
   later(shoot,140);
   if(hit<3){
    // The villain answers back once; it never changes progress.
    later(()=>{frameAt(sprite,MOLE.lunge);lunge(bangulRight?-1:1);sfx('쾅!');},760);
    later(()=>hitFighter(me),860);
    later(settle,1150);
   }else{
    later(()=>{
     burst(vx,vy-6,'steam',6);burst(vx,vy,'drop',9);b.classList.add('mv-cleaning');options.sound?.('exit');
     creature.animate([{transform:'scale(1)',opacity:1,filter:'brightness(1)'},{transform:'scale(1.12)',opacity:.9,filter:'brightness(1.8)',offset:.25},{transform:'translateY(-14px) scale(.15)',opacity:0,filter:'brightness(2)'}],{duration:520,easing:'ease-in',fill:'forwards'});
     fighter?.pose?.(BANGUL.relief,bangulRight);
    },900);
    later(()=>finish(false),1450);
   }
  };
  const finish=reduced=>{
   const saved=options.preview||recordMapVillainClear(index,token,undefined,options.key);
   b.dataset.state='cleared';b.classList.remove('mv-hit','mv-cleaning');delete b.dataset.busy;label.textContent='물길 정화 완료';meter.textContent='✓';
   b.setAttribute('aria-label',stage.name+' 밸브 두더지 퇴치 완료');b.setAttribute('aria-disabled','true');
   status.textContent=stage.name+' 밸브 두더지가 사라지고 물길이 맑아졌어요. '+(options.preview?'시연 기록은 저장하지 않아요.':saved?'퇴치 기록을 저장했어요.':'저장하지 못했어요. 이 창에서만 유지돼요.');
   if(!reduced)options.sound?.('success');
   // The exit line finishes first; then its bubble goes and the achievement card comes (card order unchanged).
   later(()=>afterLine(()=>{say.classList.remove('show');fighter?.pose?.(null);fighting=null;options.onCleared?.(index);},performance.now(),false),reduced?0:300);
  };
  b.addEventListener('pointerdown',e=>e.stopPropagation(),{signal:abort.signal});
  b.addEventListener('keydown',e=>{if(e.repeat&&(e.key==='Enter'||e.key===' '))e.preventDefault();},{signal:abort.signal});
  b.addEventListener('click',e=>{e.stopPropagation();attack();},{signal:abort.signal});
  world.append(b);nodes.push(b);targets.push({stage,b,creature,say,attack,where});
  if(!cleared){roamTimer=later(roam,300+index*450);later(watch,600);}
 });

 // A newly attackable villain gets one quiet appear cue; returning to the map does not repeat it.
 const fresh=targets.filter(t=>t.b.dataset.state==='ready').map(t=>t.b.dataset.stage+':'+(t.stage.token||'pending')).filter(id=>!announcedVillains.has(id));
 const announce=()=>{
  if(abort.signal.aborted)return;
  // Before the first tap or key press the browser refuses sound, so the cue waits for it (leaving the map drops it).
  if(fighting||document.hidden||paused()||!soundUnlocked()){later(announce,1000);return;}
  fresh.forEach(id=>announcedVillains.add(id));options.sound?.('appear');
 };
 if(fresh.length)later(announce,700);

 const cleanup=()=>{abort.abort();timers.forEach(clearTimeout);nodes.forEach(n=>n.remove());world.querySelectorAll('.mv-shot,.mv-particle').forEach(n=>n.remove());style.remove();status.remove();fighter?.pose?.(null);};
 cleanup.checkContact=()=>{
  if(abort.signal.aborted||fighting||document.hidden||performance.now()<nextHurtAt||paused())return;
  const bounds=fighter?.bounds?.();
  if(!bounds)return;
  const target=targets.find(t=>t.b.dataset.state==='ready'&&getComputedStyle(t.b).visibility!=='hidden'&&spritesTouch(bounds,t.creature.getBoundingClientRect()));
  if(target)hitFighter(target.where());
 };
 const watchContact=()=>{cleanup.checkContact();if(!document.hidden)arrangeSpeech();later(watchContact,100);};
 later(watchContact,100);
 /** Touch button and Space key share the same reach and combat rules. */
 cleanup.canAttack=()=>{
  return Boolean(world.offsetWidth&&targets.some(t=>t.b.dataset.state==='ready'&&distanceTo(t.where())<=RANGE));
 };
 cleanup.attackNearest=()=>{
  const at=fighter?.at?.();
  if(fighting)return;
  const live=targets.filter(t=>t.b.dataset.state==='ready');
  if(!live.length)return;
  const dist=t=>distanceTo(t.where(),at);
  const near=live.reduce((a,t)=>dist(t)<dist(a)?t:a);
  if(dist(near)>RANGE){tell(near.stage.name+' 밸브 두더지 가까이 걸어가서 공격 버튼을 눌러요.');return;}
  near.attack();
 };
 return cleanup;
}

const STYLES=`
.mv-target{position:absolute;z-index:15;transform:translate(-50%,-50%);width:124px;min-height:132px;padding:4px;background:transparent;border:0;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;touch-action:manipulation;pointer-events:auto;color:#fff;font:18px/1.2 var(--font-display);isolation:isolate}
.mv-target:focus-visible{outline:4px solid #fff59b;outline-offset:4px;border-radius:15px}
.mv-creature{position:relative;display:block;width:104px;height:104px;transform-origin:50% 90%;transition:scale .15s}
.mv-sprite{position:absolute;inset:0;background:url('/assets/v2/map-villain-mole.webp') 0 0/400% 200% no-repeat;animation:mv-idle 2.4s step-end infinite,mv-bob 1.2s ease-in-out infinite;transform-origin:50% 95%;
 filter:drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 6px #7b2fbf) drop-shadow(0 5px 3px #0009)}
.mv-walking .mv-sprite{animation:mv-walk .5s step-end infinite,mv-step .25s ease-in-out infinite alternate}
.mv-crank .mv-sprite{animation:mv-crank .36s step-end infinite,mv-rattle .12s linear infinite alternate}
.mv-target.mv-acting .mv-sprite{animation:none}
.mv-murk{position:absolute;left:50%;top:84px;width:150px;height:48px;transform:translate(-50%,0);border-radius:50%;pointer-events:none;
 background:radial-gradient(ellipse at 50% 50%,#3b2149e6 0 30%,#4e3a2ccc 55%,#5b4a3a00 72%);animation:mv-murk 2.2s ease-in-out infinite;transition:opacity .5s,filter .5s}
.mv-murk i{position:absolute;bottom:40%;width:9px;height:9px;border-radius:50%;background:#6f4d7fd9;box-shadow:inset -2px -2px #2c173a;animation:mv-bubble 1.8s ease-in infinite}
.mv-murk i:nth-child(1){left:30%}.mv-murk i:nth-child(2){left:52%;animation-delay:.6s}.mv-murk i:nth-child(3){left:68%;animation-delay:1.2s}
.mv-cleaning .mv-murk{filter:hue-rotate(160deg) saturate(2) brightness(1.8);opacity:0}
.mv-target[data-state=cleared] .mv-murk{display:block;opacity:1;background:radial-gradient(ellipse,#bff4ffcc 0 30%,#6fd2f080 55%,#6fd2f000 72%);animation:none}
.mv-target[data-state=cleared] .mv-murk i{display:none}
.mv-say{position:absolute;bottom:calc(100% - 18px);left:50%;transform:translate(-50%,6px) scale(.85);min-width:190px;max-width:240px;padding:7px 12px;border:3px solid #5a2a7a;border-radius:16px;background:#fff;color:#3a1752;font:18px/1.25 var(--font-display);text-align:center;word-break:keep-all;box-shadow:0 4px 0 #3a175244;opacity:0;pointer-events:none;transition:opacity .18s,transform .22s cubic-bezier(.34,1.56,.64,1);z-index:2}
.mv-say:after{content:'';position:absolute;left:50%;top:100%;width:14px;height:14px;background:#fff;border:3px solid #5a2a7a;border-top:0;border-left:0;transform:translate(-50%,-7px) rotate(45deg)}
.mv-say b{display:block;font-weight:400}
.mv-say small{display:block;margin-top:3px;font-size:18px;color:#b2421c}
.mv-say.show{opacity:1;transform:translate(-50%,0) scale(1)}
.mv-say[data-placed]{bottom:auto;transform:none;transition:opacity .18s}
.mv-say[data-placed=below]:after{top:auto;bottom:calc(100% - 7px);transform:translateX(-50%) rotate(225deg)}
.mv-say[data-placed=side]:after{display:none}
.mv-sfx{position:absolute;left:50%;top:6px;z-index:3;font:20px/1 var(--font-display);color:#ffe066;-webkit-text-stroke:4px #4a1d63;paint-order:stroke fill;pointer-events:none;white-space:nowrap}
.mv-label{display:none;background:#236754;border:2px solid #b8f2d8;border-radius:12px;padding:3px 8px;white-space:nowrap;box-shadow:0 2px 0 #12303266}
.mv-meter{display:none;font-size:18px;letter-spacing:1px;color:#ff6b5b;-webkit-text-stroke:3px #3a1752;paint-order:stroke fill}
.mv-target[data-state=ready] .mv-meter,.mv-target[data-state=leaving] .mv-meter{display:block}
.mv-wave{position:absolute;top:44px;width:40px;height:40px;border:5px solid #9effea;border-radius:50%;opacity:0;pointer-events:none}
.mv-target[data-state=ready] .mv-wave{animation:mv-ready 1.6s ease-out infinite}
.mv-hit .mv-wave{animation:mv-burst .45s ease-out}
.mv-target[data-state=cleared]{min-height:48px;cursor:default}
.mv-target[data-state=cleared] .mv-creature,.mv-target[data-state=cleared] .mv-wave,.mv-target[data-state=cleared] .mv-say:not(.show){display:none}
.mv-target[data-state=cleared] .mv-label{display:block}
.mv-target[data-state=cleared] .mv-murk{top:2px}
.mv-shot{position:absolute;z-index:16;width:22px;height:22px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:radial-gradient(circle at 35% 30%,#fff 0 18%,#9fe7ff 30%,#2f9fd8 75%);box-shadow:0 0 10px #8fe3ff,0 0 0 3px #d9f7ff88;pointer-events:none}
.mv-particle{position:absolute;z-index:16;pointer-events:none;border-radius:50%}
.mv-drop{width:9px;height:9px;background:radial-gradient(circle at 35% 30%,#fff,#5cc4f0 60%,#2f8fc8)}
.mv-steam{width:18px;height:18px;background:radial-gradient(circle,#fffffff2 30%,#ffffff00 70%)}
.mv-sludge{width:10px;height:10px;background:radial-gradient(circle at 35% 30%,#8a6a9a,#4a2a5a 60%,#2b1736)}
.mv-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@keyframes mv-idle{0%{background-position:0 0}60%{background-position:66.667% 0}80%{background-position:0 0}90%{background-position:100% 0}}
@keyframes mv-walk{0%{background-position:33.333% 0}50%{background-position:0 0}}
@keyframes mv-crank{0%{background-position:66.667% 0}50%{background-position:0 100%}}
@keyframes mv-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes mv-step{0%{transform:translateY(0) rotate(-3deg)}100%{transform:translateY(-6px) rotate(3deg)}}
@keyframes mv-rattle{0%{transform:translate(-2px,0) rotate(-4deg)}100%{transform:translate(2px,-2px) rotate(4deg)}}
@keyframes mv-murk{0%,100%{transform:translate(-50%,0) scale(1)}50%{transform:translate(-50%,0) scale(1.08,1.15)}}
@keyframes mv-bubble{0%{transform:translateY(0) scale(.4);opacity:0}30%{opacity:1}100%{transform:translateY(-16px) scale(1);opacity:0}}
@keyframes mv-ready{0%{opacity:.7;transform:scale(.6)}100%{opacity:0;transform:scale(2)}}
@keyframes mv-burst{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(2.3)}}
.mv-reduced .mv-sprite,.mv-reduced .mv-wave,.mv-reduced .mv-murk,.mv-reduced .mv-murk i{animation:none!important}
@media(prefers-reduced-motion:reduce){.mv-sprite,.mv-wave,.mv-murk,.mv-murk i{animation:none!important}.mv-say{transition:none}}
`;

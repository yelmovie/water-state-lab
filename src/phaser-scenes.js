import {coreTransfer} from './core-transfer.js';

import {addStudyFrames,studySheets} from './study-materials.js';
import {createIceScene,createClothScene,createWaterDrawing,createDewScene} from './study-scenes.js';
import {createPouringScene,drawBeakerWater,drawVessel,waterSurfaceY} from './pouring-scene.js';
import {createFreezeScene} from './freeze-scene.js';
import {partPosition,funnelSeat,workshopProbe,fixOpen,gapMisses} from './workshop-controls.js';

import {state,save} from './state.js';
import {playCue} from './sound.js';
import {sortCards,nextSortCard,hiddenScenes,activityReady,cupSummarySeen,heatingTrial} from './activity-model.js';

import {stop as stopClock,observationTime} from './inquiry.js';
import {finalContext} from './workshop.js';
import {testCollector} from './domain.js';
import {clampValue as clamp,waterHeight,beakerShell,beakerInner,islandStops,islandTrails,pointOnRoute} from './scene-model.js';

let game=null,activeScene=null,generation=0;
// Visual continuity survives a DOM redraw; learner records remain in the state model.
const visual={lens:{x:650,y:150}};
const a=()=>state.activities,q=()=>state.inquiry;
const reduced=()=>state.settings.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
const later=fn=>queueMicrotask(fn);
// Transparent window in the generated tank frame; water keeps its original geometry.
export function cleanupPhaser(){
 generation++;
 if(game){
  // The bundled Phaser removes mouse events except wheel. Pooled canvases
  // otherwise retain the input manager, game and detached scene DOM.
  const mouse=game.input?.mouse;
  if(mouse?.target&&mouse.onMouseWheel)mouse.target.removeEventListener('wheel',mouse.onMouseWheel);
  game.destroy(true);game=null;
 }
 activeScene=null;
}
export function focusExperiment(){activeScene?.focusObjects?.();}

function makeScene(P,route,ctx,host,hidden,regions,onReady,onFailure){
 const W=route==='map'?1000:720,H=route==='map'?563:330;
 return class ResearchScene extends P.Scene {
  preload(){
   this.assetLoadFailed=false;
   this.load.on('loaderror',()=>{this.assetLoadFailed=true;});
   this.load.image('buddy','/assets/v2/buddy-poses-clean.webp');
   if(route!=='map'){
    const materials=route===1?['cloth','ice']:route===5?['painting']:route===7?['dew','tools','cloth']:route===8?['dew','tools']:[9,10].includes(route)?['tools']:[];
    for(const key of materials)this.load.image('real-'+key,'/assets/learning/'+studySheets[key].file);
    this.load.image('equipment','/assets/v2/equipment-atlas.webp');
    this.load.image('workshop','/assets/v2/workshop-atlas.webp');
    if(route===1){this.load.image('pouring-glass','/assets/v2/pouring-glass.webp');this.load.image('pouring-jug','/assets/v2/pouring-jug.webp');}
    if(route===3){this.load.image('learning-scale','/assets/learning/scale.webp');for(const key of ['ice-pop-soft','ice-pop-frozen','pipe-water','pipe-burst'])this.load.image(key,`/assets/learning/${key}.webp`);}
    if(route===2)this.load.image('water-search','/assets/stages/water-search.webp');
    if(route===8){this.load.image('drink-bottle','/assets/stages/drink-bottle.webp');this.load.image('drink-bottle-wet','/assets/learning/condensation-20261108/bottle-wet.webp');this.load.image('chain-air','/assets/learning/explain-chain-20261225/air-vapor.webp');this.load.image('chain-cold','/assets/learning/experiment-props-20261107/cup-cold.webp');this.load.image('chain-drops','/assets/learning/explain-chain-20261225/water-drop.webp');}
    if(route===5)this.load.image('drawing-board','/assets/learning/drawing-board.webp');
    if(route===6){this.load.image('hotplate','/assets/learning/heat-plate-guide.webp');this.load.image('pouring-glass','/assets/v2/pouring-glass.webp');}
    if(route===10){this.load.image('water-core','/assets/learning/water-core.webp');this.load.image('core-valve','/assets/learning/experiment-props-20261107/valve.webp');}
   }
  }
  create(){
   if(!host.isConnected)return;
   // Keep the DOM experiment visible when an image request fails. Phaser's
   // missing-texture square must never replace the learner's actual tools.
   if(this.assetLoadFailed){onFailure();return;}
   activeScene=this;
   this.input.dragDistanceThreshold=16;
   if(route!=='map')this.cameras.main.setZoom(4).centerOn(360,165);
   for(const event of ['pointerdown','pointermove','pointerup']){
    this.input.on(event,p=>{
     const point=this.cameras.main.getWorldPoint(p.x,p.y);
     p.worldX=point.x;p.worldY=point.y;
    });
   }
   for(const [name,cols,rows] of [['equipment',3,3],['buddy',4,4],['workshop',3,2]]){
    if(!this.textures.exists(name))continue;
    const texture=this.textures.get(name),source=texture.getSourceImage();
    for(let i=0;i<cols*rows;i++)texture.add(String(i),0,i%cols*source.width/cols,Math.floor(i/cols)*source.height/rows,source.width/cols,source.height/rows);
   }
   if(this.textures.exists('equipment')){const texture=this.textures.get('equipment'),source=texture.getSourceImage(),sw=source.width/3,sh=source.height/3;texture.add('beaker-shell',0,sw*.12,sh*.07,sw*.76,sh*.86);}
   addStudyFrames(this);
   hidden.forEach(el=>el.classList.add('phaser-replaced'));
   host.classList.add('ready');host.dataset.ready='true';
   const sizing=new ResizeObserver(()=>{if(host.isConnected)this.scale.setParentSize(host.clientWidth,host.clientHeight);});
   sizing.observe(host);
   // Phaser also sees window pointer events. A native dialog must own them
   // until it closes, even when a dialog button overlaps a canvas target.
   const syncModalInput=()=>{this.input.enabled=!document.querySelector('dialog[open]');};
   const modalWatcher=new MutationObserver(records=>{
    if(records.some(r=>r.target.tagName==='DIALOG'||[...r.addedNodes,...r.removedNodes].some(node=>node.nodeName==='DIALOG')))syncModalInput();
   });
   modalWatcher.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
   syncModalInput();
   const disconnectObservers=()=>{sizing.disconnect();modalWatcher.disconnect();};
   this.events.once('shutdown',disconnectObservers);
   this.events.once('destroy',disconnectObservers);
   this.g=this.add.graphics();this.dynamic=this.add.graphics().setDepth(4);this.labels=[];this.dragging=null;
   this.input.on('dragstart',(pointer,obj)=>{this.dragging=obj;obj.restoreDepth=obj.depth;obj.setDepth(20);this.home={x:obj.x,y:obj.y};stopClock();this.reactAt(obj.x,obj.y,'grab');this.buddyApproach(obj);});
   this.input.on('drag',(pointer,obj,x,y)=>{obj.x=clamp(x,35,W-35);obj.y=clamp(y,40,H-20);obj.onMove?.(pointer);});
   this.input.on('dragend',(pointer,obj)=>{this.dragging=null;obj.setDepth(obj.restoreDepth??2);
    // The system took the finger (a palm, the notification shade): Phaser reports a drop, but the learner let nothing go. Back it goes.
    if(pointer.wasCanceled){obj.setPosition(this.home.x,this.home.y);obj.onMove?.(pointer);return;}
    obj.onRelease?.(pointer);});
   this.input.on('pointerup',p=>this.finishPointer?.(p));
   this.input.on('pointerupoutside',p=>this.finishPointer?.(p));
   this.game.events.on('blur',this.blur=()=>{this.dragging=null;this.finishPointer?.();save();});
   const gameEvents=this.game.events;
   const removeBlur=()=>gameEvents.off('blur',this.blur);
   this.events.once('shutdown',removeBlur);
   this.events.once('destroy',removeBlur);
   if(route==='map')this.mapScene();
   else if(route===1)this.observeScene();
   else if(route===2)this.sortScene();
   else if(route===3)this.freezeScene();
   else if(route===5)this.drawingScene();
   else if(route===6)this.heatScene();
   else if(route===7)this.dewScene();
   else if(route===8)this.explainScene();
   else this.workshopScene();
   if(route!=='map'&&regions.length){
    const cue=this.add.graphics().setDepth(7);
    for(const [x,y,w,h,r=12] of regions){
     cue.lineStyle(9,0xfff8d5,.95).strokeRoundedRect(x-w/2,y-h/2,w,h,r);
     cue.lineStyle(4,0xe0a92e,1).strokeRoundedRect(x-w/2,y-h/2,w,h,r);
    }
    if(!reduced())this.tweens.add({targets:cue,alpha:.35,duration:650,yoyo:true,repeat:2});
   }
   if(route!=='map')this.events.emit('learner-ready');
   onReady();
  }
  text(x,y,text,size=20,color='#244c57'){const scale=Math.min(host.clientWidth/W,host.clientHeight/H);if(route!=='map')size=Math.max(size,Math.min(28,18/Math.max(.5,scale)));return this.add.text(x,y,text,{fontFamily:'NanumSquareNeo, system-ui, sans-serif',fontSize:size+'px',fontStyle:'normal',color,align:'center',stroke:color==='#fffbea'?'#34585d':'#fffaf0',strokeThickness:2,resolution:4}).setOrigin(.5).setDepth(6);}
  prop(x,y,index,size=110,type='equipment',drag=false){const obj=this.add.image(x,y,type,String(index)).setDisplaySize(size,size).setDepth(2);if(drag){obj.setInteractive({useHandCursor:true});this.input.setDraggable(obj);}return obj;}
  learningSprite(key,x,y,width,height,depth=3){return this.textures.exists(key)?this.add.image(x,y,key).setDisplaySize(width,height).setDepth(depth):null;}
  zone(x,y,w,h,handler){const z=this.add.zone(x,y,w,h).setInteractive({useHandCursor:true});z.on('pointerdown',handler);return z;}
  touchGrip(obj,radius,hitRadius){
   obj.setInteractive({useHandCursor:true,hitArea:new P.Geom.Circle(radius,radius,hitRadius),hitAreaCallback:P.Geom.Circle.Contains});
   this.input.setDraggable(obj);return obj;
  }
  action(name){if(!document.querySelector('dialog[open]'))later(()=>ctx.action(name));}
  commit(){save();later(()=>ctx.render());}
  cue(text){ctx.say?.(text);}
  reactAt(x,y,kind='good'){
   void playCue(kind==='grab'?'click':kind==='warn'?'error':'drop');
   const ring=this.add.circle(x,y,kind==='grab'?28:20,0xefffff,.08).setStrokeStyle(3,kind==='warn'?0xe3a353:0x60d7cf,.85).setDepth(24);
   if(reduced()){this.time.delayedCall(280,()=>ring.destroy());return;}
   this.tweens.add({targets:ring,scale:kind==='grab'?1.3:1.8,alpha:0,duration:380,onComplete:()=>ring.destroy()});
  }
  grip(x,y){
   const g=this.add.graphics().setDepth(8);g.fillStyle(0xffe39c).fillCircle(x,y,22);g.lineStyle(3,0x617e76).strokeCircle(x,y,22);
   for(const dx of [-6,0,6]){g.fillStyle(0x617e76).fillCircle(x+dx,y-5,1.6).fillCircle(x+dx,y+5,1.6);}return g;
  }
  createBuddy(){
   // These experiments use the Bangul guide outside the observation surface.
   if([8,10].includes(route))return;
   const seats={1:[55,312],2:[655,165],3:[80,313],5:[674,326],6:[54,318],7:[670,318],8:[47,318],9:[660,126],10:[657,120]},[x,y]=seats[route];
   this.buddyHome={x,y};this.buddyShadow=this.add.ellipse(x,y-3,43,12,0x39616b,.16).setDepth(10);
   this.buddy=this.prop(x,y,0,96,'buddy').setOrigin(.5,1).setDepth(11).setInteractive({useHandCursor:true});
   const hints={1:'도구를 잡고 옮겨 봐. 달라진 모습을 함께 찾자!',2:'그림을 아래 칸으로 옮겨 줘. 관찰한 성질이 단서야.',3:'같은 물을 얼리고 녹여 보자. 높이와 무게를 비교해!',5:'같은 그림에 물의 양만 달라. 어느 쪽이 먼저 마르는지 비교해 봐!',6:'뜨거운 컵은 만지지 않아. 떨어져서 물속 기포와 처음 물높이를 비교해 보자.',7:'수건으로 컵의 겉면을 닦아 봐. 닦은 자리에 다시 생길까?',8:'직접 모은 증거로 물방울이 온 길을 이어 줘.',9:'부품을 옮겨 물길을 만들자. 경사판 손잡이도 움직여 봐!',10:'고친 물길에서 코어까지 물을 보내 줘!'};
   this.buddyHint=hints[route];this.buddy.on('pointerdown',()=>{this.buddySpeak(this.buddyHint);this.reactAt(this.buddy.x,this.buddy.y-30);});
   if(!reduced())this.buddyIdle=this.tweens.add({targets:this.buddy,y:y-4,duration:1700,yoyo:true,repeat:-1,ease:'Sine.easeInOut'});
  }
  buddyApproach(obj){
   if(!this.buddy)return;const home=this.buddyHome,target={x:clamp(obj.x+(obj.x<360?-78:78),42,678),y:home.y};
   // The helper stays on the edge of the work surface, clear of the learner's pointer.
   this.buddyIdle?.stop();this.tweens.killTweensOf(this.buddy);const from=this.buddy.x;
   this.buddy.setFlipX(target.x<from);this.buddy.setFrame('10');
   if(reduced()){this.buddy.setPosition(target.x,target.y);this.buddyShadow.setPosition(target.x,target.y-3);this.buddy.setFrame('2');return;}
   const cursor={t:0};this.tweens.add({targets:cursor,t:1,duration:clamp(Math.abs(from-target.x)*2,180,600),onUpdate:()=>{const x=from+(target.x-from)*cursor.t;this.buddy.setPosition(x,target.y-Math.abs(Math.sin(cursor.t*Math.PI*4))*4);this.buddyShadow.setPosition(x,target.y-3);},onComplete:()=>this.buddy.setFrame('2')});
  }
  buddySpeak(message){
   if(!this.buddy||!message)return;this.speechTimer?.remove();this.speech?.destroy(true);
   const x=clamp(this.buddy.x<360?this.buddy.x+97:this.buddy.x-97,119,W-119),y=clamp(this.buddy.y-105,48,H-48);
   const bg=this.add.graphics();bg.fillStyle(0xfffdf0,.98).fillRoundedRect(-111,-35,222,70,15);bg.lineStyle(2,0x80a99b).strokeRoundedRect(-111,-35,222,70,15);
   const tail=clamp(this.buddy.x-x,-94,94);bg.fillStyle(0xfffdf0).fillTriangle(tail-6,34,tail+6,34,tail,44);
   const words=this.text(0,0,message,17);words.setStroke('#fffdf0',0).setWordWrapWidth(198,true);this.speech=this.add.container(x,y,[bg,words]).setDepth(25);
   this.buddy.setFrame('2');this.speechTimer=this.time.delayedCall(3600,()=>{this.speech?.destroy(true);this.speech=null;});
  }
  panel(x,y,w,h,color=0xfaf5e2){this.g.fillStyle(color,.85).fillRoundedRect(x,y,w,h,22);this.g.lineStyle(2,0xb3cabb,.8).strokeRoundedRect(x,y,w,h,22);}
  // One painted layer sits over the glass and under the marks, redrawn only when the water changes.
  paintWater(signature,paint){
   if(!this.waterLayer){const texture=this.textures.createCanvas('beaker-water',1440,660);this.add.image(360,165,'beaker-water').setDisplaySize(720,330).setDepth(3.5);this.waterLayer={texture};}
   const layer=this.waterLayer;if(layer.signature===signature)return;layer.signature=signature;
   const ctx=layer.texture.context;ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,720,330);paint(ctx,this.textures.get('equipment').getSourceImage());layer.texture.refresh();
  }
  cup(ctx,atlas,x,base,width,height,amount,wave=0,time=0){
   const h=waterHeight(amount,width),shell=beakerShell(x,base,width,height);
   if(h>4)drawBeakerWater(ctx,atlas,shell,{top:Math.min(base-h,beakerInner(shell).floor-2),wave,time});
  }
  update(time,delta){if(!host.isConnected)return;this.tick?.(time,Math.min(delta,50));this.tickPack?.();}
  focusObjects(){this.cameras.main.zoomTo(this.cameras.main.zoom>4?4:4.8,200);}
  mapScene(){
   // The game is drawn at twice the map size so the zoomed-in island stays sharp; camera zoom keeps map coordinates.
   this.cameras.main.setZoom(2).centerOn(500,281.5);
   islandTrails.forEach((points,i)=>{
    const complete=state.completed.includes(i+1);
    if(!complete)return;
    this.g.lineStyle(6,0x327c79,.25);
    this.g.beginPath();points.forEach(([x,y],j)=>j?this.g.lineTo(x,y):this.g.moveTo(x,y));this.g.strokePath();
    this.g.lineStyle(2,0x8edbd0,.72);
    this.g.beginPath();points.forEach(([x,y],j)=>j?this.g.lineTo(x,y):this.g.moveTo(x,y));this.g.strokePath();
    for(let j=0;j<3;j++){
     const dot=this.add.circle(...pointOnRoute(points,j/3),3,0xf9ffe9),cursor={t:0};
     if(!reduced())this.tweens.add({targets:cursor,t:1,duration:2500,delay:j*650,repeat:-1,onUpdate:()=>{const [x,y]=pointOnRoute(points,(cursor.t+j/3)%1);dot.setPosition(x,y);}});
    }
   });
   const panning=()=>{const view=host.closest('.map-viewport');return !!view&&(!!view.dataset.drag||view.classList.contains('hand-on')||performance.now()-(+view.dataset.dragEnd||0)<350);};
   this.input.on('pointerup',p=>{if(p.event?.target!==this.game.canvas||panning())return;const idx=islandStops.map(([x,y],i)=>({i,d:Math.hypot(x-p.worldX,y-p.worldY)})).sort((a,b)=>a.d-b.d)[0];if(idx.d<32)ctx.enterMission?.(idx.i+1);});
  }
  observeScene(){
   const o=a().observe;
   if(o.step===0){
    createPouringScene(this);
   }else if(o.step===1){
    createIceScene(this);
   }else createClothScene(this);
  }
  sortScene(){
   const card=q().hiddenProof?null:(sortCards.find(c=>c.id===q().sortProof)||(sortCards.some(c=>!a().sort.placed[c.id])?nextSortCard(a().sort):null));
   const bonus=activityReady(2,a()),hidden=a().sort.hidden;
   const hiddenActive=bonus&&hiddenScenes.find(c=>c.id===q().hiddenProof&&!hidden.placed[c.id]);
   const texture=this.textures.get('water-search'),photo=texture.getSourceImage();
   const width=148,height=97,caption=50;
   sortCards.forEach((c,i)=>{
    const col=i%3,row=Math.floor(i/3),x=12+col*155,y=4+row*151;
    // Include the waterfall next to the dry cloth in the right-hand photograph.
    const left=Math.round(photo.width*(col/3-(c.id==='vapor'?.032:0))),top=Math.round(photo.height*row/2);
    const frameH=Math.floor(photo.height/2*height/114);
    texture.add(c.id,0,left,top+Math.floor((photo.height/2-frameH)/2),Math.floor(photo.width/3),frameH);
    const extra=bonus&&hiddenScenes.find(s=>s.card===c.id);
    const done=!!a().sort.placed[c.id],selected=card?.id===c.id||!!extra&&extra===hiddenActive;
    this.g.fillStyle(selected?0xffe2a1:done?0xe2f0e2:0xfff9e9).fillRoundedRect(x-2,y-2,width+4,height+caption+4,18);
    this.g.lineStyle(selected?3:1,selected?0x9a6a21:0x779485).strokeRoundedRect(x-2,y-2,width+4,height+caption+4,18);
    this.add.image(x,y,'water-search',c.id).setOrigin(0).setDisplaySize(width,height);
    const labelY=y+height+caption/2;
    this.add.graphics().setDepth(5).fillStyle(0xfff9e9,.92).fillCircle(x+13,y+13,11).lineStyle(1,0x779485).strokeCircle(x+13,y+13,11);
    this.text(x+13,y+13,String(i+1),14);
    const label=this.text(x+(width-(extra?36:0))/2,labelY,`${c.label??c.name}${done?' ✓':''}`,14).setWordWrapWidth(width-(extra?38:4),true).setLineSpacing(-4);
    // Start from the helper's small-screen floor and shrink only until the caption fits its box.
    for(let size=parseFloat(label.style.fontSize);label.height>caption-2&&size>14;)label.setFontSize(--size);
    this.zone(x+width/2,y+(height+caption)/2,width,height+caption,()=>this.action('ix-sort-card-'+c.id));
    if(extra){
     const found=!!hidden.placed[extra.id],buttonX=x+width-17;
     this.g.fillStyle(found?0xc9e4cb:0xffdf90).fillRoundedRect(buttonX-16,y+height+1,32,caption-2,5);
     this.text(buttonX,labelY,found?'✓':'?',17).setFontSize(17);
     if(!found){
      const select=()=>this.action('ix-hidden-card-'+extra.id);
      this.zone(buttonX,labelY,36,caption+2,select).setDepth(7);
      this.zone(x+width*extra.spot[0],y+height*extra.spot[1],42,44,select).setDepth(7);
     }
    }
   });
   ['solid','liquid','gas'].forEach((key,i)=>{const y=65+i*84;this.panel(490,y-30,215,72);this.text(600,y-8,['고체','액체','기체'][i],23);this.text(600,y+19,`${sortCards.filter(c=>a().sort.placed[c.id]===key).length+hiddenScenes.filter(c=>hidden.placed[c.id]===key).length}개 확인`,16);const bin=this.add.rectangle(600,y+5,210,68,0xffffff,0).setInteractive({useHandCursor:true});bin.on('pointerdown',()=>this.action((hiddenActive?'ix-hidden-place-':'ix-sort-answer-')+key));});
   if(!card){const left=hiddenScenes.filter(c=>!hidden.placed[c.id]).length;this.text(243,317,!bonus?'여섯 장면의 물을 모두 찾았어!':hiddenActive?`${hiddenActive.name} · 오른쪽 상태를 눌러 봐`:left?`숨은 물 ${left}곳 · ? 표시를 눌러 찾아봐`:'숨은 물까지 모두 찾았어!',hiddenActive?18:20);return;}

  }

  freezeScene(){createFreezeScene(this,reduced);}
  drawingScene(){createWaterDrawing(this);}
  heatScene(){
   const s=a().compare,base=210,scale=.85,floor=base-4;
   const photo=this.textures.get('pouring-glass').getSourceImage();
   this.text(210,22,'A · 가열하지 않음',22);this.text(510,22,'B · 전기 가열판',22);
   for(const x of [210,510])this.panel(x-122,43,244,268);
   // Pressing a cup reads its water level again (answer-lock.js counts it as looking).
   this.zone(210,177,244,268,()=>this.action('ix-heat-cup-a'));this.zone(510,177,244,268,()=>this.action('ix-heat-cup-b'));
   const plate=this.textures.exists('hotplate')?this.add.image(510,base,'hotplate').setOrigin(.5,.2875).setDisplaySize(220,220*400/520).setName('heat-hotplate').setDepth(1):null;
   const plateGlow=this.add.graphics().setDepth(2),caption=this.text(360,320,'처음 선과 지금 물높이를 비교해 봐.',17);
   this.tick=t=>{
    const h=heatingTrial(s.heat,observationTime(6)),moving=!reduced(),wave=h.boiling&&moving?2.8:0;
    this.dynamic.clear();plateGlow.clear();
    this.paintWater([h.room,h.heated,wave&&Math.floor(t/50)].join(':'),w=>{drawVessel(w,photo,'tall',{x:210,floor:base,scale,amount:h.room,wave:.3,time:moving?t:0});drawVessel(w,photo,'tall',{x:510,floor:base,scale,amount:h.heated,wave,time:moving?t:0});});
    const initial=waterSurfaceY('tall',70,base,scale);
    for(const x of [210,510])this.dynamic.lineStyle(2,0xa78037,.85).lineBetween(x-50,initial,x+50,initial);
    if(s.heat){
     const pulse=moving?.7+Math.sin(t/250)*.12:.7;
     plateGlow.fillStyle(0xff994b,pulse*.32).fillEllipse(510,base,150,28);
     for(let i=0;i<3;i++)plateGlow.lineStyle(2.2,0xff7846,pulse).strokeEllipse(510,base,138-i*24,20-i*4);
    }else if(!plate)this.dynamic.fillStyle(0x94a5a1).fillRoundedRect(400,base-9,220,18,8);
    if(h.boiling){
     const surface=waterSurfaceY('tall',h.heated,base,scale),depth=Math.max(1,floor-surface),stamp=moving?t:1200;
     for(let i=0;i<28;i++){
      const travel=((stamp/(1050+i%5*110)+i*.137)%1),bx=472+(i*31%76)+Math.sin(travel*8+i)*2,by=floor-travel*(depth-8),r=1.2+travel*(2.2+i%4);
      this.dynamic.fillStyle(0xd8fbff,.12+travel*.13).fillCircle(bx,by,r);
      this.dynamic.lineStyle(1.2,0xc9f8ff,.45+travel*.4).strokeCircle(bx,by,r);
      this.dynamic.fillStyle(0xffffff,.85).fillCircle(bx-r*.3,by-r*.4,Math.max(.6,r*.2));
     }
     for(let i=0;i<5;i++){const life=(stamp/950+i*.21)%1;this.dynamic.lineStyle(1,0xe5ffff,(1-life)*.65).strokeEllipse(478+i*16,surface+Math.sin(stamp/200+i)*1.7,6+life*15,2+life*3);}
     caption.setText('B 물속 기포 · 두 컵 물높이를 비교해.');
    }else caption.setText(s.heat?'B만 데우는 중 · 물속을 살펴봐.':'가열하지 않아도 표면에서 증발해.');
   };
  }
  dewScene(){createDewScene(this,(kind,ids)=>ctx.wipe(kind,ids));}
  explainScene(){
   const s=a().explain;
   if(cupSummarySeen(s)){
    this.text(205,22,'차가운 음료병');this.text(510,22,'실온 음료병');this.learningSprite('drink-bottle',205,166,185,278);this.learningSprite('drink-bottle',510,166,185,278);
    const rubbed={cold:0,room:0};const last={};let starting=false; // per finger: a palm resting on the board never joins the rub stroke
    this.input.on('pointerdown',p=>{delete last[p.id];});this.finishPointer=p=>{for(const id of p?[p.id]:Object.keys(last))delete last[id];}; // no pointer: the window lost focus
    this.input.on('pointermove',p=>{if(!p.isDown||p.worldY<50||p.worldY>280||s.bottleWiped||starting){delete last[p.id];return;}if(!q().transferPrediction){this.cue('어느 병에 물방울이 생길지 예상부터 해 보자.');return;}const key=Math.abs(p.worldX-205)<95?'cold':Math.abs(p.worldX-510)<95?'room':null;const prev=last[p.id];if(key&&prev?.key===key)rubbed[key]+=Math.hypot(p.worldX-prev.x,p.worldY-prev.y);last[p.id]={key,x:p.worldX,y:p.worldY};if(rubbed.cold>85&&rubbed.room>85){starting=true;this.action('ix-bottle-start');}else if(rubbed[key]>85)this.cue('이 병은 닦았어. 다른 병도 문질러 줘.');});
    const wetBottle=this.learningSprite('drink-bottle-wet',205,166,185,278).setAlpha(0).setDepth(7);
    this.tick=()=>wetBottle.setAlpha(s.bottleWiped?Math.min(1,observationTime(8)/100):0);
    this.text(360,310,s.transfer?'차가운 병 바깥에만 물방울이 생겼어':s.bottleWiped?'시계를 톡 눌러 두 병을 비교해 봐':'예상한 뒤 두 병의 겉면을 문질러 봐',20);return;
   }
    const keys=['drops','air','cold'],labels={air:'공기 중 수증기',cold:'차가운 표면',drops:'물방울'};
    for(let i=0;i<3;i++){this.panel(30+i*235,205,190,105);this.text(125+i*235,260,s.chain[i]?labels[s.chain[i]]:['어디에서?','무엇을 만나?','어떤 모습으로?'][i],20);}
    keys.filter(k=>!s.chain.includes(k)).forEach((k,i)=>{const x=130+i*230;const obj=this.add.image(x,82,'chain-'+k).setDisplaySize(112,112).setInteractive({useHandCursor:true});
     this.input.setDraggable(obj);this.text(x,150,labels[k],19);let tapStart;obj.on('pointerdown',p=>{tapStart={x:p.worldX,y:p.worldY};});obj.on('pointerup',p=>{if(tapStart&&!p.wasCanceled&&Math.hypot(p.worldX-tapStart.x,p.worldY-tapStart.y)<12)this.action('ix-chain-'+k);tapStart=null;});obj.onRelease=()=>{const slot=clamp(Math.round((obj.x-125)/235),0,2);if(obj.y>200&&slot===s.chain.length)this.action('ix-chain-'+k);else{obj.setPosition(x,85);this.cue('왼쪽부터, 물이 어디에서 와서 어떻게 바뀌었는지 이어 봐.');}};});
    this.text(360,25,'설명 그림 · 수증기는 눈에 보이지 않아',16);return;
  }
  workshopScene(){
   const final=route===10,context=final?finalContext():null,s=final?context.progress.diagnosis.working:state.lab.workshop;
   const names=['plate','ramp','funnel','tube','bucket'];const scale=.64,offset=10;
   const result=final?context.progress.diagnosis.tests.at(-1):s.trials.at(-1);
   const valid=()=>!this.dragging&&result?.signature===testCollector(s.parts,s.cold,s.angle).signature;
   const firstBreak=result?.steps?.find(step=>!step.ok);const breakLabel=firstBreak?this.text(430,27,'붉은 표시: 처음 멈춘 곳',17,'#9a3629').setBackgroundColor('#fff1e6').setPadding(8,4).setDepth(12).setVisible(false):null,breakMark=this.add.graphics().setDepth(8.5);// above every part (≤8), under the part names (9)
   const labelPosition=(obj,key)=>key==='plate'?[obj.x,Math.max(19,obj.y-44)]:key==='ramp'?[obj.x+65,Math.max(19,obj.y-44)]:[obj.x+(obj.x>570?-68:68),obj.y];
   this.parts={};names.forEach((key,i)=>{
    const p=s.parts[key],obj=this.prop(p.x,p.y*scale+offset,i,key==='plate'?120:key==='ramp'?150:85,'workshop',key==='funnel'&&(final?context.progress.diagnosis.processVersion!==3||context.progress.diagnosis.tests.length>0:fixOpen(s,'funnel-fix')));this.parts[key]=obj;
    if(key==='funnel'||!final)obj.setInteractive({pixelPerfect:true,alphaTolerance:96,useHandCursor:true});
    obj.setDepth(s.selected===key?8:2);
    obj.on('pointerdown',()=>{if(final)return;s.selected=key;Object.entries(this.parts).forEach(([k,part])=>part.setDepth(k===key?8:2));});
    // A tap (not a drag) answers "where did the water stop?" while that is asked, and tilts the ramp once that fix is open.
    if(!final){let press=null;obj.on('pointerdown',q=>{press={x:q.worldX,y:q.worldY};});obj.on('pointerup',q=>{if(!press||q.wasCanceled||Math.hypot(q.worldX-press.x,q.worldY-press.y)>12)return;press=null;const probe=workshopProbe(s),act=probe&&!probe.stop?'stop-'+key:key==='ramp'?'ramp-tilt':'';if(act)this.action(act);});}
    const label=this.text(...labelPosition(obj,key),['냉각판','경사판','깔때기','연결관','물통'][i],17).setDepth(9);
    if(key==='ramp'){obj.setDisplaySize(211,58);obj.setOrigin(.1,.5).setAngle(Math.atan(s.angle*2/180)*180/Math.PI);}
    obj.onMove=()=>{const next=partPosition(key,obj.x,(obj.y-offset)/scale);obj.x=next.x;obj.y=final?p.y*scale+offset:next.y*scale+offset;label.setPosition(...labelPosition(obj,key));};
    obj.onRelease=()=>{p.x=obj.x;p.y=Math.round((obj.y-offset)/scale);if(!final&&key==='funnel'){const seat=funnelSeat(s.parts.ramp);if(Math.hypot(p.x-seat.x,p.y-seat.y)<90)Object.assign(p,seat);}s.selected=key;this.reactAt(obj.x,obj.y);if(final){context.progress.diagnosis.resolved=false;context.progress.tested=false;context.progress.lever=0;if(!context.preview)save();later(()=>ctx.render());}else{s.compare=false;this.commit();}};
   });
   const coldPack=this.add.image(0,0,'real-tools','1').setDisplaySize(50,68).setDepth(10).setVisible(s.cold);
   this.tickPack=()=>{const plate=this.parts.plate;coldPack.setPosition(plate.x+42,plate.y-10).setVisible(s.cold);};
   if(!final&&s.angle>0&&gapMisses(s)>=2){
    const seat=funnelSeat(s.parts.ramp),x=seat.x,y=seat.y*scale+offset;
    if(s.parts.funnel.x!==seat.x||s.parts.funnel.y!==seat.y){
     const ring=this.add.circle(x,y,44,0xffdf91,.28).setStrokeStyle(4,0xe0a92e).setDepth(1);
     this.text(x,y,'여기로!',18,'#8a5a10').setDepth(3);
     if(!reduced())this.tweens.add({targets:ring,scale:1.18,alpha:.55,duration:700,yoyo:true,repeat:2});
    }
   }
   let core,coreLabel,valve,valveText;
   if(final){
    // The core art keeps its inlet at the lower left; pipe and glow coordinates follow that image.
    const f=context.progress,coreArt=this.textures.exists('water-core');core=(coreArt?this.add.image(638,214,'water-core').setDisplaySize(84,170):this.prop(638,245,5,119,'workshop')).setDepth(6).setInteractive({useHandCursor:true});if(coreArt&&!f.tested)core.setTint(0xc4d2d6);else core.setAlpha(f.tested?1:.65);
    this.coreInlet=coreArt?{x:598,y:272}:{x:596,y:245};this.coreGlow=coreArt?{x:642,y:188,r:30}:{x:638,y:240,r:46};
    coreLabel=this.text(600,27,f.tested?'코어에 물 도착!':f.connected?'코어로 물 보내기':f.diagnosis.resolved?'코어를 눌러 연결해 봐':'먼저 장치의 고장을 고쳐 봐',17);
    let corePress=null;
    core.on('pointerdown',p=>{corePress={x:p.worldX,y:p.worldY};});
    core.on('pointerup',p=>{
     if(!corePress||p.wasCanceled||Math.hypot(p.worldX-corePress.x,p.worldY-corePress.y)>8)return;
     if(f.tested)this.action('core-activate');
     else if(!f.connected){if(f.diagnosis.resolved)this.action('connect-core');else this.cue('고장 원인을 고르고, 고친 장치를 시험해 봐.');}
     else this.cue('코어를 아래로 끌어 입구를 낮추고, 밸브를 열어 봐.');
    });
    if(f.connected&&context.progress.diagnosis.resolved&&!f.tested){
     this.input.setDraggable(core);
     core.onMove=()=>{
      core.x=638;
      f.coreHeight=clamp(Math.round((320-core.y-(coreArt?58:0))/.8),25,95);
      f.tested=false;f.lever=0;
     };
     core.onRelease=()=>{corePress=null;if(!context.preview)save();later(()=>ctx.render());};
    }
    if(f.connected){
     valve=this.textures.exists('core-valve')?this.add.image(549,270,'core-valve').setDisplaySize(49,49):this.add.circle(549,270,23,0x4c8a7d).setStrokeStyle(4,0xc2a263);
     valve.setDepth(10).setInteractive({useHandCursor:true});
     valveText=this.text(549,304,`밸브 ${f.valve}%`,15);
     valve.on('pointerup',()=>this.action(f.valve?'core-close-valve':'core-open-valve'));
    }
   }
   this.tick=t=>{
    this.dynamic.clear();const isValid=valid(),progress=1,bucket=s.parts.bucket,bx=bucket.x,by=bucket.y*scale+offset;
    if(final){
     const f=context.progress,tr=coreTransfer(f,s),delta=tr.inletY-(this.textures.exists('water-core')?272:245);
     core.setY((this.textures.exists('water-core')?214:245)+delta);this.coreInlet.y=tr.inletY;this.coreGlow.y=(this.textures.exists('water-core')?188:240)+delta;
     if(valve){valve.setPosition(549,by+13+(tr.inletY-by-13)*.55).setAngle(f.valve*2.7);valveText.setPosition(549,valve.y-36).setText(`밸브 ${f.valve}%`);}
     if(f.connected){
      const pipe=(width,color,alpha=1)=>this.dynamic.lineStyle(width,color,alpha).beginPath().moveTo(bx+28,by+13).lineTo(520,by+13).lineTo(this.coreInlet.x,tr.inletY).strokePath();
      pipe(16,0x9c8150);pipe(11,0xc5d9db);pipe(7,0x345566,.72);
      this.dynamic.lineStyle(1.5,0xd5a554,.9).lineBetween(bx-35,tr.sourceY,bx+70,tr.sourceY);
      this.dynamic.lineStyle(1.5,tr.downhill?0x368578:0xbc654a,.9).lineBetween(578,tr.inletY,615,tr.inletY);
     }
    }
    if(breakLabel)breakLabel.setVisible(isValid&&(final||!!workshopProbe(s)?.stop));
    // Connection entrances are visual model points, not auto-placement targets.
    for(const key of names){const obj=this.parts[key];this.dynamic.lineStyle(2,0x245f72,.95).strokeCircle(obj.x,obj.y,7);}
    breakMark.clear();if(isValid&&(final||!!workshopProbe(s)?.stop)){const broken=result.steps.find(step=>!step.ok);if(broken)breakMark.fillStyle(0xc44d39,.16).fillCircle(broken.point.x,broken.point.y*scale+offset,26).lineStyle(5,0xc44d39,.95).strokeCircle(broken.point.x,broken.point.y*scale+offset,26);}
    // The cold surface and the downhill end remain visible while the design is edited.
    if(s.cold){const plate=this.parts.plate;this.dynamic.lineStyle(3,0x94e4ef,.8).lineBetween(plate.x-35,plate.y+19,plate.x+35,plate.y+19);}
    if(this.dragging||!isValid)return;
    for(const [index,l] of (result.links||[]).entries()){
     if(!l.incoming)continue;const start={x:l.from.x,y:l.from.y*scale+offset},end={x:l.to.x,y:l.to.y*scale+offset};
     if(l.outgoing>0){this.dynamic.lineStyle(Math.max(2,l.outgoing/22),0x58c5dc,.5).lineBetween(start.x,start.y,end.x,end.y);for(let i=0;i<4;i++){const k=reduced()?i/4:(t/1250+i/4-index*.08)%1;if(k<0)continue;this.dynamic.fillStyle(0x64daeb,.98).fillCircle(start.x+(end.x-start.x)*k,start.y+(end.y-start.y)*k,Math.max(2,l.outgoing/28));}}
     if(l.lost>0){const split=l.outgoing?{x:(start.x+end.x)/2,y:(start.y+end.y)/2}:start;this.dynamic.lineStyle(Math.max(2,l.lost/24),0xe9a55b,.35).lineBetween(split.x,split.y,split.x+30,304);for(let i=0;i<3;i++){const k=reduced()?(i+1)/4:(t/1500+i/3)%1;this.dynamic.fillStyle(0xe6a04b,.88).fillCircle(split.x+30*k,split.y+(304-split.y)*k,3.5);}}
    }
    if(result.retained>0){const ramp=s.parts.ramp;this.dynamic.fillStyle(0x6bd8ec,.8).fillRoundedRect(ramp.x+15,ramp.y*scale+offset-3,138,8,4);}
    if(result.collected>0){const height=result.collected*.27*progress;this.dynamic.fillStyle(0x55c6df,.8).fillRoundedRect(bx-24,by+21-height,48,height,4);this.dynamic.lineStyle(2,0xc2f9ff,.9).lineBetween(bx-24,by+21-height,bx+24,by+21-height);}
    if(final&&context.progress.connected){
     const f=context.progress,tr=coreTransfer(f,s),ix=this.coreInlet.x,iy=tr.inletY;
     if(f.tested&&tr.canFlow){
      this.dynamic.lineStyle(5,0x4fcbdb,.85).beginPath().moveTo(bx+28,by+13).lineTo(520,by+13).lineTo(ix,iy).strokePath();
      for(let i=0;i<9;i++){const k=reduced()?(i+1)/10:(t/(2400-f.valve*10)+i/9)%1,x=bx+28+(ix-bx-28)*k,y=x<520?by+13:by+13+(iy-by-13)*(x-520)/(ix-520);this.dynamic.fillStyle(0xc6ffff,.95).fillCircle(x,y,2.8);}
      const {x:gx,y:gy,r:gr}=this.coreGlow;this.dynamic.fillStyle(0x9ff7ff,.2).fillCircle(gx,gy,gr+7);this.dynamic.lineStyle(3,0x8af3db,.75).strokeCircle(gx,gy,gr+3);core.setAlpha(1);core.clearTint();coreLabel.setText('물이 도착했어 · 코어 깨우기');
     }else coreLabel.setText(!tr.downhill?'코어 입구를 낮춰 봐':f.valve?'물 보내기를 눌러 봐':'밸브를 돌려 열어 봐');
    }
   };
  }
 };
}

export function mountPhaser({anchor,hidden,mode},ctx,regions=[],{ready,failed}){
 const P=window.Phaser;
 const host=document.createElement('div');host.className='phaser-stage '+(mode==='map'?'phaser-island':'');host.setAttribute('role','img');host.setAttribute('aria-label',mode==='map'?'방울이가 길을 따라 걷는 연구섬 지도':'그림 속 도구를 직접 움직이는 실험 무대');
 if(mode==='map')anchor.insertBefore(host,anchor.firstChild.nextSibling);else anchor.insertBefore(host,hidden[0]);
 if(mode!=='map'){
  const dock=anchor.querySelector('[data-time-controls]');
  if(dock){
   const board=document.createElement('div');board.className='observation-board';
   anchor.insertBefore(board,host);board.append(host,...hidden,dock);
   anchor.classList.add('has-observation-board');
  }
 }
 const token=generation,valid=()=>token===generation&&host.isConnected;
 const failedScene=()=>queueMicrotask(()=>{
  if(!valid())return;
  clearTimeout(loadLimit);
  cleanupPhaser();
  host.remove();failed();
 });
 const loadLimit=setTimeout(failedScene,12000);
 const start=()=>{
  if(!valid()){clearTimeout(loadLimit);return;}
  try{
   // Activities track 3 fingers so a palm resting on the board does not take the only pointer. The island map keeps one:
   // its tap-to-walk reads every pointerup, and the map's own pinch and pan run in the DOM.
   game=new P.Game({type:P.CANVAS,parent:host,width:mode==='map'?2000:2880,height:mode==='map'?1126:1320,transparent:true,resolution:1,scale:{mode:P.Scale.FIT,autoCenter:P.Scale.CENTER_BOTH},input:{activePointers:mode==='map'?1:3},loader:{imageLoadType:'HTMLImageElement'},audio:{noAudio:true},banner:false,fps:{target:30,forceSetTimeOut:true},scene:makeScene(P,mode,ctx,host,hidden,regions,()=>{clearTimeout(loadLimit);ready();},failedScene)});
  }catch{failedScene();}
 };
 // Canvas text is rasterised once; give the local font a short head start.
 const fontReady=document.fonts?.load('20px NanumSquareNeo').catch(()=>{});
 Promise.race([fontReady||Promise.resolve(),new Promise(resolve=>setTimeout(resolve,1500))]).then(()=>requestAnimationFrame(start));
}

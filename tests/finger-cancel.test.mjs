import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindFingerTaps} from '../src/finger-taps.js';

const stage=extra=>{const on={};return {addEventListener:(type,fn)=>(on[type]??=[]).push(fn),fire(type,event){const e={button:0,detail:1,timeStamp:0,stopped:false,preventDefault(){},stopImmediatePropagation(){this.stopped=true;},...event};for(const fn of on[type]??[])if(!e.stopped)fn(e);return e;},...extra};};

test('a palm-down tap and a slipped tap each count once, and a resting palm is not a tap',()=>{
 const win=stage({MouseEvent:class{constructor(type,init){Object.assign(this,{type},init);}}});let clicks=0;
 const button={isConnected:true,closest:css=>css===':disabled'?null:button,dispatchEvent:e=>{assert.equal(e.detail,1);clicks++;}};
 bindFingerTaps(win);
 const press=({first=true,slip=0,ms=80})=>{
  clicks=0;const finger={pointerId:2,pointerType:'touch',isPrimary:first,target:button,clientY:10};
  win.fire('pointerdown',{...finger,clientX:10,timeStamp:1000});win.fire('pointerup',{...finger,clientX:10+slip,timeStamp:1000+ms});return clicks;
 };
 assert.equal(press({}),0,'the browser sends this click itself');
 assert.equal(press({first:false}),1);
 assert.equal(press({slip:14}),1);
 assert.equal(win.fire('click',{isTrusted:true,timeStamp:1090}).stopped,true,'the browser click after the same release is dropped');
 assert.equal(win.fire('click',{isTrusted:true,timeStamp:1100}).stopped,false);
 press({first:false});assert.equal(win.fire('click',{isTrusted:true,detail:0,timeStamp:1090}).stopped,false,'Enter still works');
 assert.equal(press({slip:40}),0);
 assert.equal(press({first:false,ms:2000}),0);
});

// The handlers live inside Phaser scenes, so the shipped source is run here with stand-ins.
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const pick=(file,pattern)=>{const found=source(file).match(pattern)?.[1];assert.ok(found,file+' keeps the handler');return found;};

test('a touch taken by the system sends the dragged thing home and drops nothing',()=>{
 const body=pick('phaser-scenes.js',/this\.input\.on\('dragend',(\(pointer,obj\)=>\{[\s\S]*?\n?\s*obj\.onRelease\?\.\(pointer\);\})\);/);
 const run=wasCanceled=>{
  const log=[],obj={x:300,y:200,restoreDepth:5,setDepth(d){this.depth=d;},setPosition(x,y){this.x=x;this.y=y;},onMove(){log.push('move '+this.x);},onRelease(){log.push('drop');}};
  new Function('return '+body).call({home:{x:95,y:150},dragging:obj})({wasCanceled},obj);
  return {log,x:obj.x,depth:obj.depth};
 };
 assert.deepEqual(run(true),{log:['move 95'],x:95,depth:5});
 assert.deepEqual(run(false),{log:['drop'],x:300,depth:5});
});

test('a wipe taken by the system leaves the drops on the cup',async()=>{
 const body=pick('study-scenes.js',/scene\.finishPointer=(p=>\{if\(p&&p\.id!==finger\)[\s\S]*?\}\});\n/);
 const run=async p=>{
  const wiped=[],state=new Function('wipe','parkCloth',`let finger=2,kind='cold',ids=[3,4],wiping=null;const finish=${body};return {finish,get kind(){return kind;}};`)((k,removed)=>wiped.push([k,removed]),()=>{});
  state.finish(p);await null;await null;assert.equal(state.kind,null,'the next finger starts a new wipe');return wiped;
 };
 assert.deepEqual(await run({id:2,wasCanceled:true}),[]);
 assert.deepEqual(await run(),[],'the window lost focus');
 assert.deepEqual(await run({id:2,wasCanceled:false}),[['cold',[3,4]]]);
});

import {openCollectorConcept} from './concept-collector.js';
import {concepts} from './concept-data.js';
import {btn,buddy,esc,icon} from './ui.js';
import {holdMusic,releaseMusic,playCue} from './sound.js';

let active=null;
// Films already played in this run. A stage's finish button opens its film with once set to the run id; pressing it again
// after the film was closed with X or Esc goes straight on instead of replaying it. Replays the learner asks for still play,
// and a reset (new run id) shows every film again.
const played=new Set();
export function closeConcept(){active?.close();}
export function openCollectorLesson({reduced=false,onContinue,continueLabel='공방으로 돌아가기'}={}){
 closeConcept();
 active=openCollectorConcept({reduced,onContinue,continueLabel,onClose:()=>{active=null;},onFilm:()=>openConcept(4,{reduced,onContinue,continueLabel})});
}
export function openConcept(n,{reduced=false,onContinue,continueLabel='실험으로 돌아가기',once=''}={}){
 const clip=concepts[n];if(!clip)return;
 const key=once&&`${once}|${n}`;
 if(key&&played.has(key)&&onContinue){onContinue();return;}
 closeConcept();
 const opener=document.activeElement,d=document.createElement('dialog');
 d.className='concept-dialog concept-film';d.setAttribute('aria-labelledby','concept-title');
 // Full screen: the captions are burned into the bottom of each film (docs/concept-captions-20261118), so every control sits in the top bar.
 d.innerHTML=`<div class="concept-bar"><div class="concept-heading"><span class="eyebrow">${n}번째 발견 · ${clip.seconds}초 개념 영상</span><h2 id="concept-title">${clip.title}</h2></div><div class="concept-beats" aria-label="영상의 장면">${clip.cues.map((c,i)=>`<button data-cue="${i}" aria-label="${i+1}번째 설명 보기" aria-pressed="${i===0}">${i+1}</button>`).join('')}</div><div class="concept-actions"><button class="btn secondary" data-concept="replay">다시 보기</button>${btn('건너뛰기','','primary').replace('data-action=""',`data-concept="continue" title="${continueLabel}"`)}<button class="icon-btn" data-concept="close" aria-label="영상 닫기">${icon('close')}</button></div></div><div class="concept-body"><div class="concept-screen"><video muted playsinline preload="metadata" poster="/assets/concepts/zone-${n}.webp" aria-label="${esc(clip.title)} · 소리 없는 개념 영상"></video><img class="concept-end" src="/assets/concepts/zone-${n}.webp" alt="${esc(clip.title)} 마지막 장면" hidden><button class="btn primary concept-play" data-concept="play">영상 재생</button></div><div class="concept-caption">${buddy('point')}<p role="status" aria-live="polite">${esc(clip.cues[0].text)}</p></div><ol class="concept-transcript" hidden>${clip.cues.map(c=>`<li>${esc(c.text)}</li>`).join('')}</ol></div>`;
 document.body.append(d);const video=d.querySelector('video'),end=d.querySelector('.concept-end'),play=d.querySelector('[data-concept=play]'),caption=d.querySelector('.concept-caption p'),list=d.querySelector('.concept-transcript');
 let closed=false,failed=false,cue=-1,waiting,rolled=false;
 // While the film's own frames are on screen its burned caption is the visible one; the DOM caption stays for screen readers and the voice watcher.
 const layout=()=>d.classList.toggle('film-on',rolled&&!failed&&end.hidden);
 const showCue=i=>{if(i===cue)return;cue=i;caption.textContent=clip.cues[i].text;d.querySelectorAll('[data-cue]').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));};
 const last=clip.cues.length-1,sync=()=>showCue(Math.max(0,clip.cues.findLastIndex(c=>c.at<=video.currentTime)));
 function close(){if(closed)return;closed=true;clearTimeout(waiting);video.pause();video.removeAttribute('src');video.load();d.close();d.remove();document.removeEventListener('visibilitychange',visibility);releaseMusic('concept');if(active?.dialog===d)active=null;if(opener?.isConnected)opener.focus({preventScroll:true});}
 function fallback(){if(closed||failed)return;failed=true;if(key)played.add(key);clearTimeout(waiting);video.pause();video.removeAttribute('src');video.load();video.hidden=true;end.hidden=false;play.hidden=true;list.hidden=false;d.querySelector('.concept-beats').hidden=true;caption.textContent='영상 대신 장면별 핵심을 함께 살펴봐.';d.querySelector('[data-concept=replay]').hidden=true;d.classList.add('film-failed');layout();}
 function start(){if(closed||failed)return;clearTimeout(waiting);waiting=setTimeout(()=>{if(!closed&&video.paused&&!video.ended)play.hidden=false;},6000);end.hidden=true;layout();void video.play().then(()=>{if(!closed)play.hidden=true;clearTimeout(waiting);}).catch(()=>{if(!closed){play.hidden=false;end.hidden=false;layout();}});}
 const visibility=()=>{if(document.hidden){video.pause();play.hidden=false;}};
 d.addEventListener('cancel',e=>{e.preventDefault();close();});
 d.addEventListener('close',close,{once:true});
 d.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.cue!==undefined&&!failed){video.pause();video.currentTime=clip.cues[Number(b.dataset.cue)].at+.4;/* past the burned caption's fade-in */end.hidden=true;play.hidden=false;layout();showCue(Number(b.dataset.cue));return;}
  const a=b.dataset.concept;if(a==='close')close();if(a==='play')start();if(a==='replay'){video.currentTime=0;showCue(0);start();}if(a==='continue'){close();onContinue?.();}
 });
 video.addEventListener('timeupdate',sync);video.addEventListener('seeked',()=>{rolled=true;layout();sync();});video.addEventListener('playing',()=>{rolled=true;if(key)played.add(key);layout();});
 // The film stops on its last frame, which still shows its burned last caption.
 const advance=d.querySelector('[data-concept=continue]');
 video.addEventListener('play',()=>{advance.textContent='건너뛰기';});
 video.addEventListener('ended',()=>{advance.textContent=continueLabel;end.hidden=rolled;layout();showCue(last);play.hidden=true;d.querySelector('[data-concept=continue]').focus();});
 video.addEventListener('error',fallback);
 video.addEventListener('loadedmetadata',()=>{clearTimeout(waiting);if(onContinue||(!reduced&&!matchMedia('(prefers-reduced-motion: reduce)').matches))start();},{once:true});
 document.addEventListener('visibilitychange',visibility);active={close,dialog:d};holdMusic('concept','pause');void playCue('discover');
 video.src=`/assets/concepts/zone-${n}.mp4`;
 waiting=setTimeout(()=>{if(video.readyState<1)fallback();},6500);
 d.showModal();d.querySelector('[data-concept=continue]').focus();
}

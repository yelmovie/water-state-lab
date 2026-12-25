import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {placeLines} from '../src/map-villains.js';
import {voiceFor} from '../src/voice-lines.js';

test('four places speak their own five recorded lines; the workshop keeps the shared ones',()=>{
 const fill=JSON.parse(readFileSync(new URL('../docs/VOICE-FILL-20261118.json',import.meta.url),'utf8')).lines;
 for(const place of ['물모양 샘터','얼음 다리','햇살 마당','이슬 정원']){
  const lines=placeLines(place);assert.equal(lines.length,5,place);
  for(const text of lines){
   const src=voiceFor(text);assert.match(src,/\/mole-place-\d-\d\.mp3$/,text);
   const rec=fill.find(r=>r.text===text);assert.ok(rec,text);
   assert.equal(rec.file,'public'+src);
   assert.equal(createHash('sha256').update(readFileSync(new URL('../'+rec.file,import.meta.url))).digest('hex'),rec.sha256,text);
  }
 }
 assert.equal(placeLines('물길 공방'),null);
 assert.equal(voiceFor('덤벼 봐라, 꼬마 물방울!'),'/assets/story/voice/mole-07.mp3');
});

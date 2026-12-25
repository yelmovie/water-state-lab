import test from 'node:test';
import assert from 'node:assert/strict';
import {initialActivities} from '../src/activity-model.js';
import {measureStatus,measureAction,moveSpecimen,specimenPlace,measureView} from '../src/freeze-measure.js';

const fresh=()=>structuredClone(initialActivities().freeze);

test('the whole freeze-and-melt run goes by moving the same container, in the same saved stages',()=>{
 const f=fresh(),seen=[];
 const go=to=>{assert.ok(moveSpecimen(f,to),'move to '+to);seen.push(measureStatus(f).stage);};
 assert.equal(specimenPlace(f),'bench');
 go('scale');
 assert.equal(moveSpecimen(f,'freezer'),'','no freezing before a guess');
 f.prediction=66;f.predicted=true;
 go('freezer');measureAction(f,'wait',100);
 assert.equal(specimenPlace(f),'freezer');
 go('scale');go('bench');measureAction(f,'wait',100);go('scale');
 assert.deepEqual(seen,['measured','cooling','ice-measured','resting','melt-measured']);
 assert.deepEqual(f.records.map(r=>r.kind),['water','ice','melt']);
 assert.ok(measureAction(f,'compare'));assert.equal(measureStatus(f).stage,'compared');
});

test('a container dropped in the wrong place stays where it was',()=>{
 const f=fresh();
 assert.equal(moveSpecimen(f,'freezer'),'');assert.equal(moveSpecimen(f,'bench'),'');
 assert.equal(measureStatus(f).stage,'start');assert.equal(f.records.length,0);
});

test('the magnifier shows my guess next to the measured ice line',()=>{
 const f=fresh();
 moveSpecimen(f,'scale');f.prediction=66;f.predicted=true;
 assert.match(measureView(f),/lens-guess/);assert.doesNotMatch(measureView(f),/lens-ice/);
 moveSpecimen(f,'freezer');measureAction(f,'wait',100);moveSpecimen(f,'scale');
 const html=measureView(f);
 assert.match(html,/lens-start/);assert.match(html,/lens-guess/);assert.match(html,/lens-ice/);
 assert.match(html,/내 예상 66/);assert.match(html,/얼린 뒤 65.4/);
 assert.doesNotMatch(html,/icepack|냉각팩/,'the cold-pack shortcut stays out');
});

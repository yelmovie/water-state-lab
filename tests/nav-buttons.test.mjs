import test from 'node:test';import assert from 'node:assert/strict';
// The map route renders reward slots, which hook a click listener on document.
globalThis.document??={addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}};
const {state}=await import('../src/state.js');const {header}=await import('../src/screen-views.js');
const nav=()=>(header().match(/data-action="(home|previous|map)"/g)||[]).map(x=>x.slice(13,-1));
test('top-left nav is home, back, map everywhere except the title and the map itself',()=>{
 for(const route of [1,10,'adventure','ending']){state.route=route;assert.deepEqual(nav(),['home','previous','map'],String(route));}
 state.route='map';assert.deepEqual(nav(),['home','previous']);
 assert.doesNotMatch(header(true),/data-action="(home|previous|map)"/);
});

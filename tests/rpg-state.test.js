import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState, reduce, loadSlot, slotKey } from '../public/engine.js';
import { createRpgState, loadRpgSlot, saveRpgSlot, rpgSlotKey, pendingSlotKey, CASE_REQUIREMENTS, canAppraise } from '../public/rpg-state.js';
import { isWalkable, MAPS } from '../public/world.js';
import { addFact } from '../public/rpg-flow.js';
const data = JSON.parse(readFileSync(new URL('../station01.json', import.meta.url), 'utf8'));
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/legacy/${name}.json`, import.meta.url), 'utf8'));
const clone = value => JSON.parse(JSON.stringify(value));

class Storage {
  constructor(values={}) { this.values=new Map(Object.entries(values)); this.writes=[]; this.reads=[]; this.failKey=null; this.failReads=false; }
  getItem(key) { this.reads.push(key); if(this.failReads)throw new Error('denied'); return this.values.get(key)??null; }
  setItem(key,value) { if(key===this.failKey)throw new Error('quota exceeded'); this.writes.push(key); this.values.set(key,value); }
  removeItem(key) { this.values.delete(key); }
}
const fromFixture = name => new Storage(fixture(name).storage);
function fromBrowser(name) {
  return new Storage(Object.fromEntries(fixture(name).origins.find(origin=>origin.origin==='http://127.0.0.1:5173').localStorage.map(item=>[item.name,item.value])));
}
function v1Original(storage,id) { return JSON.parse(storage.getItem(slotKey(id))); }
function assertSafe(state) { assert.equal(isWalkable(state.position.mapId,state.position.x,state.position.y,state.appraisal.returnedIds),true); }

test('legacy fixtures were captured before migration with the original engine into isolated profiles', () => {
  const manifest=fixture('capture-manifest');
  assert.equal(manifest.beforeMigrationModule,true);
  assert.equal(manifest.files.length,7);
  assert.match(manifest.method,/Isolated CLI/);
  const actual=fixture('browser-partial');
  assert.equal(actual.origins[0].origin,'http://127.0.0.1:5173');
  const original=JSON.parse(actual.origins[0].localStorage[0].value);
  assert.deepEqual(original.work.bell.observations.bell_a,['flip']);
  assert.equal(original.work.bell.pins[0].clueId,'bare_loop');
});

test('missing storage remains empty, and each protagonist starts independently in a safe hall', () => {
  const storage=fromFixture('empty');
  for(const id of data.playerIds) {
    assert.deepEqual(loadRpgSlot(storage,data,id),{state:null,error:null,migrated:false});
    const state=createRpgState(data,id,()=>0.5);
    assert.equal(state.schemaVersion,2);
    assert.equal(state.mode,'intro');
    assert.equal(state.playerId,id);
    assert.equal(state.appraisal.playerId,id);
    assert.deepEqual(state.flags,[]);
    assert.equal(state.position.mapId,'hall');
    assertSafe(state);
  }
  assert.equal(storage.writes.length,0);
});

test('unstarted v1 migration preserves introduction and does not award exploration flags', () => {
  const storage=fromFixture('new');
  for(const id of data.playerIds) {
    const original=storage.getItem(slotKey(id));
    const loaded=loadRpgSlot(storage,data,id);
    assert.equal(loaded.migrated,true);
    assert.equal(loaded.error,null);
    assert.equal(loaded.state.mode,'intro');
    assert.deepEqual(loaded.state.flags,[]);
    assert.deepEqual(loaded.state.appraisal,JSON.parse(original));
    assert.equal(storage.getItem(slotKey(id)),original);
  }
});

test('actual Chrome v1 bell observation/pin resumes in the same appraisal, without changing original bytes', () => {
  const storage=fromBrowser('browser-partial');
  const original=storage.getItem(slotKey('kiri'));
  const result=loadRpgSlot(storage,data,'kiri');
  assert.equal(result.migrated,true);
  assert.equal(result.state.mode,'desk');
  assert.deepEqual(result.state.appraisal,JSON.parse(original));
  assert.equal(canAppraise(result.state),true);
  assert.equal(storage.getItem(slotKey('kiri')),original);
  assert.equal(storage.getItem(rpgSlotKey('asa')),null);
  assert.equal(storage.writes.some(key=>key.startsWith('moon-station:v1:')),false);
  assertSafe(result.state);
});

test('partial glove migration preserves candidate order, cuff, pin, placement and undo exactly', () => {
  const storage=fromFixture('partial-glove');
  const original=v1Original(storage,'kiri');
  const asaOriginal=storage.getItem(slotKey('asa'));
  const result=loadRpgSlot(storage,data,'kiri');
  assert.equal(result.state.mode,'desk');
  assert.deepEqual(result.state.appraisal,original);
  assert.deepEqual(result.state.appraisal.work.glove.pins,[{itemId:'glove_a',clueId:'palm_mend',subjectId:'glove_a'}]);
  assert.equal(result.state.position.mapId,'waiting-room');
  assert.equal(canAppraise(result.state),true);
  assert.equal(result.state.flags.includes('bell-collected'),true);
  assert.equal(result.state.flags.includes('depart-stamp'),false);
  assert.equal(storage.getItem(slotKey('asa')),asaOriginal);
  assertSafe(result.state);
});

test('partial timetable keeps exact row comparison and opens only needed exploration prerequisites', () => {
  const storage=fromFixture('partial-timetable');
  const original=v1Original(storage,'asa');
  const loaded=loadRpgSlot(storage,data,'asa');
  assert.deepEqual(loaded.state.appraisal,original);
  assert.equal(loaded.state.mode,'desk');
  assert.equal(loaded.state.position.mapId,'platform');
  assert.equal(canAppraise(loaded.state),true);
  assert.deepEqual(loaded.state.appraisal.work.timetable.rowObservations.table_b.down_2,['compare_depart']);
  assert.equal(loaded.state.appraisal.returnedIds.length,2);
  assertSafe(loaded.state);
});

test('completed v1 slots can roam while both appraisals and all postcard rewards remain unchanged', () => {
  const storage=fromFixture('complete');
  for(const id of data.playerIds) {
    const original=v1Original(storage,id);
    const loaded=loadRpgSlot(storage,data,id);
    assert.equal(loaded.state.mode,'field');
    assert.deepEqual(loaded.state.appraisal,original);
    assert.equal(loaded.state.appraisal.postcardStage,3);
    assert.equal(loaded.state.appraisal.destinationIds.length,3);
    assert.equal(canAppraise(loaded.state),false);
    assertSafe(loaded.state);
  }
});

test('actual browser capture keeps Kiri partial independent from Asa completed', () => {
  const storage=fromBrowser('browser-complete');
  const kiriOriginal=storage.getItem(slotKey('kiri')),asaOriginal=storage.getItem(slotKey('asa'));
  const asa=loadRpgSlot(storage,data,'asa').state;
  assert.equal(asa.mode,'field');
  assert.equal(asa.appraisal.postcardStage,3);
  assert.equal(storage.getItem(rpgSlotKey('kiri')),null);
  const kiri=loadRpgSlot(storage,data,'kiri').state;
  assert.equal(kiri.mode,'desk');
  assert.equal(kiri.appraisal.postcardStage,0);
  assert.equal(storage.getItem(slotKey('kiri')),kiriOriginal);
  assert.equal(storage.getItem(slotKey('asa')),asaOriginal);
});

test('migration is idempotent and never replays return rewards', () => {
  const storage=fromFixture('complete');
  const first=loadRpgSlot(storage,data,'kiri');
  const encoded=storage.getItem(rpgSlotKey('kiri'));
  const writes=storage.writes.length;
  for(let i=0;i<5;i++) {
    const loaded=loadRpgSlot(storage,data,'kiri');
    assert.equal(loaded.migrated,false);
    assert.deepEqual(loaded.state,first.state);
  }
  assert.equal(storage.getItem(rpgSlotKey('kiri')),encoded);
  assert.equal(storage.writes.length,writes);
});

test('valid v2 takes precedence even when a newer-looking legacy snapshot remains', () => {
  const storage=fromFixture('partial-glove');
  const initial=loadRpgSlot(storage,data,'kiri').state;
  initial.flags.push('courier-talk');
  initial.mode='field';
  saveRpgSlot(storage,initial);
  storage.values.set(slotKey('kiri'),fixture('complete').storage[slotKey('kiri')]);
  const loaded=loadRpgSlot(storage,data,'kiri');
  assert.equal(loaded.migrated,false);
  assert.equal(loaded.state.appraisal.returnedIds.length,1);
  assert.equal(loaded.state.flags.includes('courier-talk'),true);
});

test('corrupt or unknown legacy is reported without creating a v2 or touching the other person', () => {
  for(const name of ['corrupt','unknown']) {
    const storage=fromFixture(name), before=new Map(storage.values);
    const result=loadRpgSlot(storage,data,'kiri');
    assert.equal(result.state,null);
    assert.equal(typeof result.error,'string');
    assert.equal(result.migrated,false);
    assert.deepEqual(storage.values,before);
    assert.equal(storage.writes.length,0);
  }
});

test('corrupt or unknown v2 does not silently fall back to legacy or overwrite either slot', () => {
  for(const corrupt of ['broken',JSON.stringify({schemaVersion:999,playerId:'kiri'}),JSON.stringify({schemaVersion:2,playerId:'asa',revision:1,appraisal:{}})]) {
    const storage=fromFixture('complete');
    storage.values.set(rpgSlotKey('kiri'),corrupt);
    const before=new Map(storage.values);
    const loaded=loadRpgSlot(storage,data,'kiri');
    assert.equal(loaded.state,null);
    assert.equal(typeof loaded.error,'string');
    assert.deepEqual(storage.values,before);
    assert.equal(saveRpgSlot(storage,createRpgState(data,'kiri')).ok,false);
    assert.deepEqual(storage.values,before);
  }
});

for(const failure of ['temporary','commit']) {
  test(`migration ${failure} write failure preserves v1 and offers an in-memory resume and retry`, () => {
    const storage=fromFixture('partial-glove');
    const original=storage.getItem(slotKey('kiri')),other=storage.getItem(slotKey('asa'));
    storage.failKey=failure==='temporary'?pendingSlotKey('kiri'):rpgSlotKey('kiri');
    const first=loadRpgSlot(storage,data,'kiri');
    assert.equal(first.migrated,false);
    assert.equal(first.state.mode,'desk');
    assert.deepEqual(first.state.appraisal,JSON.parse(original));
    assert.equal(typeof first.error,'string');
    assert.equal(storage.getItem(rpgSlotKey('kiri')),null);
    assert.equal(storage.getItem(slotKey('kiri')),original);
    assert.equal(storage.getItem(slotKey('asa')),other);
    storage.failKey=null;
    const retried=loadRpgSlot(storage,data,'kiri');
    assert.equal(retried.migrated,true);
    assert.equal(retried.error,null);
    assert.equal(retried.state.appraisal.postcardStage,1);
    assert.equal(storage.getItem(slotKey('kiri')),original);
  });
}

test('temporary read-back corruption blocks commit and preserves original data', () => {
  const storage=fromFixture('complete');
  const originalGet=storage.getItem.bind(storage);
  storage.getItem=key=>key===pendingSlotKey('kiri')?'corrupted-stage':originalGet(key);
  const before=storage.getItem(slotKey('kiri'));
  const loaded=loadRpgSlot(storage,data,'kiri');
  assert.equal(loaded.migrated,false);
  assert.equal(typeof loaded.error,'string');
  assert.equal(storage.getItem(rpgSlotKey('kiri')),null);
  assert.equal(storage.getItem(slotKey('kiri')),before);
});

test('unavailable storage reports failure without throwing away the playable memory state', () => {
  const storage=new Storage();storage.failReads=true;
  const loaded=loadRpgSlot(storage,data,'kiri');
  assert.equal(loaded.state,null);
  assert.equal(typeof loaded.error,'string');
  const state=createRpgState(data,'kiri');
  assert.equal(saveRpgSlot(storage,state).ok,false);
  assert.equal(state.revision,0);
  assert.equal(state.writeId,null);
});

test('each successful save advances revision only after final commit and preserves the other slot', () => {
  const storage=new Storage();
  const kiri=createRpgState(data,'kiri'),asa=createRpgState(data,'asa');
  assert.equal(saveRpgSlot(storage,asa).ok,true);
  const other=storage.getItem(rpgSlotKey('asa'));
  assert.equal(saveRpgSlot(storage,kiri).ok,true);
  assert.equal(kiri.revision,1);
  assert.equal(typeof kiri.writeId,'string');
  const before=storage.getItem(rpgSlotKey('kiri'));
  storage.failKey=rpgSlotKey('kiri');
  kiri.flags.push('chiyo-talk');
  assert.equal(saveRpgSlot(storage,kiri).ok,false);
  assert.equal(kiri.revision,1);
  assert.equal(storage.getItem(rpgSlotKey('kiri')),before);
  assert.equal(storage.getItem(rpgSlotKey('asa')),other);
  storage.failKey=null;
  assert.equal(saveRpgSlot(storage,kiri).ok,true);
  assert.equal(kiri.revision,2);
});

test('another tab’s save is detected and a stale snapshot cannot overwrite it', () => {
  const storage=new Storage(),state=createRpgState(data,'kiri');
  saveRpgSlot(storage,state);
  const tabA=loadRpgSlot(storage,data,'kiri').state,tabB=loadRpgSlot(storage,data,'kiri').state;
  tabA.flags.push('window-seen');
  assert.equal(saveRpgSlot(storage,tabA).ok,true);
  const saved=storage.getItem(rpgSlotKey('kiri'));
  tabB.flags.push('chiyo-talk');
  const conflict=saveRpgSlot(storage,tabB);
  assert.equal(conflict.ok,false);
  assert.equal(conflict.conflict,true);
  assert.equal(storage.getItem(rpgSlotKey('kiri')),saved);
  assert.deepEqual(loadRpgSlot(storage,data,'kiri').state.flags,['window-seen']);
});

test('a concurrent change during staging is detected before commit', () => {
  const storage=new Storage(),state=createRpgState(data,'kiri');
  saveRpgSlot(storage,state);
  const next=clone(state);next.flags.push('chiyo-talk');next.revision+=1;next.writeId='another-tab';
  const originalSet=storage.setItem.bind(storage);
  storage.setItem=(key,value)=>{originalSet(key,value);if(key===pendingSlotKey('kiri'))storage.values.set(rpgSlotKey('kiri'),JSON.stringify(next));};
  assert.equal(saveRpgSlot(storage,state).conflict,true);
  assert.equal(JSON.parse(storage.getItem(rpgSlotKey('kiri'))).writeId,'another-tab');
});

test('explicitly confirmed restart may replace invalid v2 while leaving v1 and the other protagonist intact', () => {
  for(const malformed of ['broken',JSON.stringify({schemaVersion:2,playerId:'kiri',revision:7,appraisal:{}}),
    JSON.stringify({...createRpgState(data,'kiri'),revision:4,appraisal:{...createState(data,'kiri'),returnedIds:['glove']}})]) {
    const storage=fromFixture('complete');
    const original=storage.getItem(slotKey('kiri')),other=storage.getItem(slotKey('asa'));
    storage.values.set(rpgSlotKey('kiri'),malformed);
    const state=createRpgState(data,'kiri');
    assert.equal(saveRpgSlot(storage,state).ok,false);
    assert.equal(saveRpgSlot(storage,state,{replaceInvalid:true}).ok,true);
    assert.equal(loadRpgSlot(storage,data,'kiri').state.mode,'intro');
    assert.equal(storage.getItem(slotKey('kiri')),original);
    assert.equal(storage.getItem(slotKey('asa')),other);
  }
});

test('invalid coordinates and removed maps resume on a safe floor; valid position and direction persist', () => {
  const storage=fromFixture('partial-glove');
  let state=loadRpgSlot(storage,data,'kiri').state;
  const good=clone(state.position);
  assert.deepEqual(loadRpgSlot(storage,data,'kiri').state.position,good);
  for(const position of [{mapId:'removed-map',x:-100,y:99999,direction:'sideways'},{mapId:'hall',x:0,y:0,direction:'left'},{mapId:'platform',x:'NaN',y:null,direction:'up'}]) {
    state.position=position;
    assert.equal(saveRpgSlot(storage,state).ok,true);
    state=loadRpgSlot(storage,data,'kiri').state;
    assertSafe(state);
    assert.equal(['up','down','left','right'].includes(state.position.direction),true);
    assert.equal(Number.isFinite(state.position.x),true);
    assert.equal(Number.isFinite(state.position.y),true);
  }
});

test('v2 loader sanitizes forged observations through the original appraisal validator', () => {
  const storage=fromFixture('partial-glove');
  const state=loadRpgSlot(storage,data,'kiri').state;
  state.appraisal.work.glove.observations.glove_a=[];
  state.appraisal.work.glove.pins.push({itemId:'glove_b',clueId:'back_mend',subjectId:'glove_b'});
  state.flags.push('not-a-real-event','bell-collected');
  saveRpgSlot(storage,state);
  const loaded=loadRpgSlot(storage,data,'kiri').state;
  assert.deepEqual(loaded.appraisal.work.glove.pins,[]);
  assert.equal(loaded.flags.includes('not-a-real-event'),false);
  assert.equal(loaded.flags.filter(flag=>flag==='bell-collected').length,1);
  assert.equal(loaded.appraisal.postcardStage,1);
});

test('new exploration cannot appraise until physical observation and protagonist route prerequisites exist', () => {
  const state=createRpgState(data,'kiri');
  assert.equal(canAppraise(state,'bell'),false);
  state.flags.push('chiyo-talk','window-seen','bell-route');
  assert.equal(canAppraise(state,'bell'),false);
  state.flags.push('bell-collected');
  assert.equal(canAppraise(state,'bell'),true);
  for(const id of ['glove','timetable']) {
    assert.equal(canAppraise(state,id),false);
    state.flags.push(...CASE_REQUIREMENTS[id].slice(0,-1));
    assert.equal(canAppraise(state,id),false);
    state.flags.push(CASE_REQUIREMENTS[id].at(-1));
    assert.equal(canAppraise(state,id),true);
  }
  state.appraisal.returnedIds=['bell'];
  assert.equal(canAppraise(state,'bell'),false);
});

test('poststamp reaction remains resumable and migration itself never stamps again', () => {
  const storage=fromBrowser('browser-partial');
  const original=loadSlot(storage,data,'kiri').state;
  let returned=reduce(data,original,{type:'place',itemId:'bell_a'});
  returned=reduce(data,returned,{type:'stamp'});
  assert.equal(returned.scene,'returned');
  storage.values.set(slotKey('kiri'),JSON.stringify(returned));
  const loaded=loadRpgSlot(storage,data,'kiri');
  assert.equal(loaded.state.mode,'returned');
  assert.deepEqual(loaded.state.appraisal,returned);
  assert.equal(loaded.state.appraisal.returnedIds.length,1);
});

const rainFlags=['rain-fumi-talk','rain-nono-talk','rain-yoshi-talk','rain-low','rain-high','rain-level'];
test('six rain-station exploration facts save independently without changing completed first-station rewards', () => {
  const storage=fromFixture('complete');
  const originals=Object.fromEntries(data.playerIds.map(id=>[id,storage.getItem(slotKey(id))]));
  let kiri=loadRpgSlot(storage,data,'kiri').state;
  let asa=loadRpgSlot(storage,data,'asa').state;
  const kiriAppraisal=clone(kiri.appraisal),asaAppraisal=clone(asa.appraisal);
  const untouchedAsa=storage.getItem(rpgSlotKey('asa'));
  for(const flag of rainFlags){addFact(kiri,flag);addFact(kiri,flag);}
  assert.equal(saveRpgSlot(storage,kiri).ok,true);
  kiri=loadRpgSlot(storage,data,'kiri').state;
  assert.deepEqual(kiri.flags.filter(flag=>flag.startsWith('rain-')),rainFlags);
  assert.deepEqual(kiri.appraisal,kiriAppraisal);
  assert.equal(storage.getItem(rpgSlotKey('asa')),untouchedAsa);
  assert.deepEqual(asa.flags.filter(flag=>flag.startsWith('rain-')),[]);
  addFact(asa,'rain-fumi-talk');addFact(asa,'rain-low');
  assert.equal(saveRpgSlot(storage,asa).ok,true);
  asa=loadRpgSlot(storage,data,'asa').state;
  assert.deepEqual(asa.flags.filter(flag=>flag.startsWith('rain-')),['rain-fumi-talk','rain-low']);
  assert.deepEqual(asa.appraisal,asaAppraisal);
  assert.deepEqual(loadRpgSlot(storage,data,'kiri').state.flags.filter(flag=>flag.startsWith('rain-')),rainFlags);
  for(const id of data.playerIds)assert.equal(storage.getItem(slotKey(id)),originals[id]);
});

test('completed duty cards resume in rain-street and can return repeatedly without replaying first-station rewards', () => {
  assert.ok(MAPS['rain-street'],'the second station preview defines a real safe floor');
  const storage=fromFixture('complete');
  for(const id of data.playerIds) {
    let state=loadRpgSlot(storage,data,id).state;
    const original=storage.getItem(slotKey(id)),appraisal=clone(state.appraisal);
    for(const flag of rainFlags)addFact(state,flag);
    for(let round=0;round<3;round++) {
      for(const mapId of ['rain-street','platform','hall']) {
        state.position={mapId,...MAPS[mapId].spawn};
        state.mode='field';
        assert.equal(saveRpgSlot(storage,state).ok,true);
        state=loadRpgSlot(storage,data,id).state;
        assert.equal(state.position.mapId,mapId);
        assert.equal(state.mode,'field');
        assertSafe(state);
        assert.deepEqual(state.appraisal,appraisal);
        assert.equal(state.appraisal.returnedIds.length,3);
        assert.equal(state.appraisal.destinationIds.length,3);
        assert.equal(state.appraisal.postcardStage,3);
        assert.deepEqual(state.flags.filter(flag=>flag.startsWith('rain-')),rainFlags);
      }
    }
    assert.equal(storage.getItem(slotKey(id)),original);
  }
});

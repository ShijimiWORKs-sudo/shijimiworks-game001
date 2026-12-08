import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState, reduce, evaluate, loadSlot, saveSlot, slotKey } from '../public/engine.js';

const data = JSON.parse(readFileSync(new URL('../station01.json', import.meta.url), 'utf8'));
const step = (state, action) => reduce(data, state, action);
const clone = state => JSON.parse(JSON.stringify(state));
const entryFor = state => data.cases.find(entry => entry.id === state.caseId);
const workFor = state => state.work[state.caseId];
const observe = (state, itemId, actionId, subjectId) => step(state, { type: 'observe', itemId, actionId, subjectId });
const pin = (state, itemId, clueId, subjectId = itemId) => step(state, { type: 'pin', itemId, clueId, subjectId });
const select = (state, itemId) => step(state, { type: 'select', itemId });
const place = (state, itemId) => step(state, { type: 'place', itemId });
function begin(player = 'kiri') {
  return step(step(createState(data, player, () => 0), { type: 'scene', scene: 'envelope' }), { type: 'open', caseId: 'bell' });
}
function prepared(state) {
  const entry = entryFor(state);
  const solution = entry.solution;
  state = select(state, solution.itemId);
  for (const operation of entry.actions) state = observe(state, solution.itemId, operation.id, solution.subjectId);
  return place(state, solution.itemId);
}
function solved(state) {
  const solution = entryFor(state).solution;
  state = prepared(state);
  for (const clueId of solution.clueIds) state = pin(state, solution.itemId, clueId, solution.subjectId);
  assert.equal(evaluate(data, state).ok, true);
  return step(state, { type: 'stamp' });
}
function toCase(id, player = 'kiri') {
  let state = begin(player);
  while (state.caseId !== id) {
    state = solved(state);
    state = step(state, { type: 'scene', scene: 'postcard' });
    state = step(state, { type: 'next' });
    state = step(state, { type: 'open', caseId: state.caseId });
  }
  return state;
}
class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
}

test('data contract: each case requires exactly 1 / 2 / 2 distinct evidence points', () => {
  assert.deepEqual(data.cases.map(entry => entry.evidenceCount), [1, 2, 2]);
  for (const entry of data.cases) assert.equal(new Set(entry.solution.clueIds).size, entry.evidenceCount);
});

for (const player of data.playerIds) {
  test(`${player}: introduction, all three appraisals, postcard and notebook complete once`, () => {
    let state = createState(data, player, () => 0);
    assert.equal(state.scene, 'intro');
    state = step(state, { type: 'scene', scene: 'envelope' });
    assert.equal(state.scene, 'envelope');
    state = step(state, { type: 'open', caseId: 'bell' });
    for (const [index, id] of data.station.caseOrder.entries()) {
      assert.equal(state.caseId, id);
      state = solved(state);
      assert.equal(state.scene, 'returned');
      assert.equal(state.postcardStage, index + 1);
      assert.equal(state.destinationIds.length, index + 1);
      const completed = clone(state);
      state = step(state, { type: 'stamp' });
      assert.deepEqual(state, completed, 'repeated return never adds another reward');
      state = step(state, { type: 'scene', scene: 'postcard' });
      if (index < data.station.caseOrder.length - 1) {
        const prior = state;
        state = step(state, { type: 'next' });
        assert.equal(state.scene, 'envelope', 'player must open the next envelope');
        assert.equal(state.returnedIds.length, prior.returnedIds.length);
        assert.strictEqual(step(state, { type: 'next' }), state, 'double next cannot skip an envelope');
        state = step(state, { type: 'open', caseId: state.caseId });
      }
    }
    const completed = clone(state);
    for (let i = 0; i < 3; i++) {
      state = step(state, { type: 'scene', scene: 'notebook' });
      state = step(state, { type: 'scene', scene: 'postcard' });
      state = step(state, { type: 'next' });
    }
    assert.deepEqual(state, completed, 're-viewing postcard does not change progress');
    assert.deepEqual(state.returnedIds, data.station.caseOrder);
    assert.deepEqual(state.destinationIds, data.destinations.map(destination => destination.id));
    assert.deepEqual(state.viewIds, data.postcard.views.map(view => view.id));
    const storage = new MemoryStorage();
    saveSlot(storage, state);
    assert.deepEqual(loadSlot(storage, data, player).state, state);
  });
}

test('opening later cases and forged scene changes cannot skip progression', () => {
  const state = begin();
  assert.strictEqual(step(state, { type: 'open', caseId: 'timetable' }), state);
  assert.strictEqual(step(state, { type: 'scene', scene: 'returned' }), state);
  assert.strictEqual(step(state, { type: 'scene', scene: 'postcard' }), state);
  assert.strictEqual(step(state, { type: 'stamp' }), state);
  const hacked = { ...state, caseId: 'glove' };
  assert.equal(evaluate(data, hacked).ok, false);
});

test('unobserved bell evidence and another item’s evidence cannot be pinned', () => {
  const state = select(begin(), 'bell_a');
  assert.strictEqual(pin(state, 'bell_a', 'bare_loop'), state);
  assert.strictEqual(observe(state, 'bell_b', 'flip'), state);
  assert.strictEqual(pin(state, 'bell_b', 'metal_tongue'), state);
});

test('glove overlay requires cuff to be pulled, and overlay evidence requires both actions', () => {
  let state = select(toCase('glove'), 'glove_a');
  assert.strictEqual(observe(state, 'glove_a', 'overlay_drawing'), state);
  assert.strictEqual(pin(state, 'glove_a', 'matching_gap'), state);
  state = observe(state, 'glove_a', 'pull_cuff');
  state = pin(state, 'glove_a', 'palm_mend');
  assert.equal(workFor(state).pins.length, 1);
  assert.strictEqual(pin(state, 'glove_a', 'matching_gap'), state);
  state = place(state, 'glove_a');
  assert.equal(evaluate(data, state).ok, false, 'one observation does not satisfy two-evidence case');
  state = observe(state, 'glove_a', 'overlay_drawing');
  state = pin(state, 'glove_a', 'matching_gap');
  assert.equal(evaluate(data, state).ok, true);
});

test('timetable needs to be unfolded and comparisons are bound to a particular row', () => {
  let state = select(toCase('timetable'), 'table_a');
  assert.strictEqual(observe(state, 'table_a', 'compare_depart', 'up_1'), state);
  assert.strictEqual(pin(state, 'table_a', 'depart_stamp', 'up_1'), state);
  state = observe(state, 'table_a', 'unfold');
  assert.strictEqual(observe(state, 'table_a', 'compare_depart'), state);
  assert.strictEqual(observe(state, 'table_a', 'compare_depart', 'down_2'), state);
  state = observe(state, 'table_a', 'compare_depart', 'up_1');
  assert.strictEqual(pin(state, 'table_a', 'depart_stamp', 'up_2'), state);
  state = pin(state, 'table_a', 'depart_stamp', 'up_1');
  assert.equal(workFor(state).pins[0].subjectId, 'up_1');
});

test('every case requires a separate tentative placement before stamping', () => {
  for (const entry of data.cases) {
    let state = prepared(toCase(entry.id));
    for (const clue of entry.solution.clueIds) state = pin(state, entry.solution.itemId, clue, entry.solution.subjectId);
    state = step(state, { type: 'unplace' });
    assert.equal(evaluate(data, state).ok, false);
    assert.strictEqual(step(state, { type: 'stamp' }), state);
    state = place(state, entry.solution.itemId);
    assert.equal(evaluate(data, state).ok, true);
  }
});

test('repeated pins toggle; duplicate evidence cannot meet the count even in tampered state', () => {
  let state = prepared(toCase('glove'));
  state = pin(state, 'glove_a', 'palm_mend');
  const withOne = clone(state);
  state = pin(state, 'glove_a', 'palm_mend');
  assert.equal(workFor(state).pins.length, 0);
  const forged = clone(withOne);
  forged.work.glove.pins.push({ ...forged.work.glove.pins[0] });
  assert.equal(evaluate(data, forged).ok, false);
});

test('evaluation rejects injected unobserved, foreign-item and wrong-subject evidence', () => {
  const state = prepared(toCase('glove'));
  for (const pins of [
    [{ itemId: 'glove_b', clueId: 'back_mend', subjectId: 'glove_b' }, { itemId: 'glove_a', clueId: 'matching_gap', subjectId: 'glove_a' }],
    [{ itemId: 'glove_a', clueId: 'palm_mend', subjectId: 'glove_b' }, { itemId: 'glove_a', clueId: 'matching_gap', subjectId: 'glove_a' }],
  ]) {
    const forged = clone(state);
    forged.work.glove.pins = pins;
    assert.equal(evaluate(data, forged).ok, false);
  }
  const unobserved = clone(state);
  unobserved.work.glove.observations.glove_a = [];
  unobserved.work.glove.pins = data.cases[1].solution.clueIds.map(clueId => ({ itemId: 'glove_a', clueId, subjectId: 'glove_a' }));
  assert.equal(evaluate(data, unobserved).ok, false);
});

test('wrong bell highlights the silent field and preserves work for a retry', () => {
  let state = select(begin(), 'bell_b');
  state = observe(state, 'bell_b', 'flip');
  state = place(state, 'bell_b');
  state = pin(state, 'bell_b', 'metal_tongue');
  const before = clone(state);
  assert.deepEqual(evaluate(data, state).errors.map(error => error.fieldId), ['silent']);
  assert.strictEqual(step(state, { type: 'stamp' }), state);
  assert.deepEqual(state, before);
  state = solved(select(state, 'bell_a'));
  assert.deepEqual(state.returnedIds, ['bell']);
});

test('wrong glove gives separate palm/back and stitch mismatch feedback', () => {
  let state = select(toCase('glove'), 'glove_b');
  state = observe(state, 'glove_b', 'pull_cuff');
  state = observe(state, 'glove_b', 'overlay_drawing');
  state = place(state, 'glove_b');
  state = pin(state, 'glove_b', 'back_mend');
  state = pin(state, 'glove_b', 'unbroken_stitch');
  assert.deepEqual(evaluate(data, state).errors.map(error => error.fieldId), ['palm', 'pattern']);
  assert.strictEqual(step(state, { type: 'stamp' }), state);
});

function tableWithPins(itemId, departureRow, arrivalRow) {
  let state = select(toCase('timetable'), itemId);
  state = observe(state, itemId, 'unfold');
  state = observe(state, itemId, 'compare_depart', departureRow);
  state = observe(state, itemId, 'compare_arrive', arrivalRow);
  state = place(state, itemId);
  state = pin(state, itemId, 'depart_stamp', departureRow);
  return pin(state, itemId, 'arrival_note', arrivalRow);
}

test('5:40 to 6:07 retains departure evidence and highlights only arrival conflict', () => {
  const state = tableWithPins('table_b', 'down_2', 'down_2');
  const result = evaluate(data, state);
  assert.equal(result.ok, false);
  assert.deepEqual(result.errors.map(error => error.fieldId), ['meeting']);
  assert.match(result.errors[0].text, /6:07/);
  assert.strictEqual(step(state, { type: 'stamp' }), state);
  assert.equal(workFor(state).pins.length, 2);
  assert.equal(workFor(state).pins[0].clueId, 'depart_stamp');
});

test('5:26 to 5:53 highlights departure conflict only', () => {
  const result = evaluate(data, tableWithPins('table_b', 'down_1', 'down_1'));
  assert.deepEqual(result.errors.map(error => error.fieldId), ['departure']);
});

test('6:05 to 6:20 highlights both conflicting time fields', () => {
  const result = evaluate(data, tableWithPins('table_a', 'up_2', 'up_2'));
  assert.deepEqual(result.errors.map(error => error.fieldId), ['departure', 'meeting']);
});

test('departure and arrival taken from separate rows cannot form a valid train', () => {
  const state = tableWithPins('table_b', 'down_2', 'down_1');
  assert.deepEqual(evaluate(data, state).errors, [data.cases[2].feedback.mixedRows]);
  assert.strictEqual(step(state, { type: 'stamp' }), state);
});

test('selecting another candidate drops stale pins and placement but keeps prior observations', () => {
  let state = prepared(begin());
  state = pin(state, 'bell_a', 'bare_loop');
  state = select(state, 'bell_b');
  assert.deepEqual(workFor(state).pins, []);
  assert.equal(workFor(state).placedItemId, null);
  assert.deepEqual(workFor(state).observations.bell_a, ['flip']);
  assert.equal(evaluate(data, state).ok, false);
  assert.strictEqual(step(state, { type: 'undo' }), state, 'undo cannot restore another candidate’s evidence');
});

test('undo affects placement and pin operations while preserving accepted observations', () => {
  let state = prepared(toCase('glove'));
  state = pin(state, 'glove_a', 'palm_mend');
  state = pin(state, 'glove_a', 'matching_gap');
  state = step(state, { type: 'undo' });
  assert.deepEqual(workFor(state).pins.map(evidence => evidence.clueId), ['palm_mend']);
  state = step(state, { type: 'undo' });
  assert.equal(workFor(state).pins.length, 0);
  state = step(state, { type: 'undo' });
  assert.equal(workFor(state).placedItemId, null);
  assert.deepEqual(workFor(state).observations.glove_a, ['pull_cuff', 'overlay_drawing']);
});

test('step hints are free, capped and survive saving', () => {
  let state = begin();
  for (let i = 0; i < 10; i++) state = step(state, { type: 'hint' });
  assert.equal(workFor(state).hintLevel, data.cases[0].hints.length);
  const storage = new MemoryStorage();
  saveSlot(storage, state);
  assert.equal(workFor(loadSlot(storage, data, 'kiri').state).hintLevel, 2);
});

test('mid-glove resume retains cuff, overlay, selected item, placement, pins, order and undo', () => {
  let state = select(toCase('glove'), 'glove_a');
  state = observe(state, 'glove_a', 'pull_cuff');
  state = pin(state, 'glove_a', 'palm_mend');
  state = place(state, 'glove_a');
  const storage = new MemoryStorage();
  assert.equal(saveSlot(storage, state).ok, true);
  let loaded = loadSlot(storage, data, 'kiri').state;
  assert.deepEqual(loaded, state);
  loaded = observe(loaded, 'glove_a', 'overlay_drawing');
  loaded = pin(loaded, 'glove_a', 'matching_gap');
  assert.equal(evaluate(data, loaded).ok, true);
  saveSlot(storage, loaded);
  assert.deepEqual(loadSlot(storage, data, 'kiri').state, loaded);
});

test('time comparisons preserve row identity after a reload', () => {
  const state = tableWithPins('table_b', 'down_2', 'down_1');
  const storage = new MemoryStorage();
  saveSlot(storage, state);
  const loaded = loadSlot(storage, data, 'kiri').state;
  assert.deepEqual(loaded, state);
  assert.equal(evaluate(data, loaded).errors[0].text, data.cases[2].feedback.mixedRows.text);
});

test('candidate ordering varies by initial shuffle and is stable on resume', () => {
  const left = createState(data, 'kiri', () => 0);
  const right = createState(data, 'kiri', () => 0.999);
  assert.notDeepEqual(left.work.bell.order, right.work.bell.order);
  const storage = new MemoryStorage();
  saveSlot(storage, left);
  assert.deepEqual(loadSlot(storage, data, 'kiri').state.work.bell.order, left.work.bell.order);
});

test('two independent protagonist slots do not overwrite each other on new game or resume', () => {
  const storage = new MemoryStorage();
  const kiri = toCase('glove');
  saveSlot(storage, kiri);
  const kiriSerialized = storage.getItem(slotKey('kiri'));
  const asa = solved(begin('asa'));
  saveSlot(storage, asa);
  assert.equal(storage.getItem(slotKey('kiri')), kiriSerialized);
  assert.deepEqual(loadSlot(storage, data, 'kiri').state, kiri);
  assert.deepEqual(loadSlot(storage, data, 'asa').state, asa);
  saveSlot(storage, createState(data, 'asa'));
  assert.equal(storage.getItem(slotKey('kiri')), kiriSerialized);
});

test('missing slot returns null without creating or modifying data', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(loadSlot(storage, data, 'kiri'), { state: null, error: null });
  assert.equal(storage.values.size, 0);
});

test('corrupt, unknown-version and wrong-player saves are reported without touching either slot', () => {
  const storage = new MemoryStorage();
  const asa = begin('asa');
  saveSlot(storage, asa);
  const safe = storage.getItem(slotKey('asa'));
  for (const value of ['not json', JSON.stringify({ schemaVersion: 999 }), JSON.stringify({ ...begin(), playerId: 'asa' }), JSON.stringify({ ...begin(), returnedIds: ['glove'] })]) {
    storage.setItem(slotKey('kiri'), value);
    const loaded = loadSlot(storage, data, 'kiri');
    assert.equal(loaded.state, null);
    assert.equal(typeof loaded.error, 'string');
    assert.equal(storage.getItem(slotKey('kiri')), value);
    assert.equal(storage.getItem(slotKey('asa')), safe);
  }
});

test('unavailable storage and write failures return visible error text and keep in-memory play usable', () => {
  const state = begin();
  const storage = { getItem() { throw new Error('disabled'); }, setItem() { throw new Error('quota'); } };
  assert.equal(loadSlot(storage, data, 'kiri').state, null);
  assert.equal(typeof loadSlot(storage, data, 'kiri').error, 'string');
  const saved = saveSlot(storage, state);
  assert.equal(saved.ok, false);
  assert.match(saved.error, /途中保存/);
  assert.equal(solved(state).postcardStage, 1);
});

test('load strips impossible evidence and dependent operations while deriving rewards once', () => {
  const storage = new MemoryStorage();
  const state = toCase('glove');
  state.work.glove.selectedItemId = 'glove_a';
  state.work.glove.placedItemId = 'glove_a';
  state.work.glove.observations.glove_a = ['overlay_drawing'];
  state.work.glove.pins = [{ itemId: 'glove_a', clueId: 'matching_gap', subjectId: 'glove_a' }];
  state.destinationIds = ['madobe', 'madobe', 'asaichi'];
  state.viewIds = ['window', 'window'];
  state.postcardStage = 99;
  saveSlot(storage, state);
  const loaded = loadSlot(storage, data, 'kiri').state;
  assert.deepEqual(loaded.work.glove.observations, {});
  assert.deepEqual(loaded.work.glove.pins, []);
  assert.deepEqual(loaded.destinationIds, ['madobe']);
  assert.deepEqual(loaded.viewIds, ['window']);
  assert.equal(loaded.postcardStage, 1);
});

test('successful stamping does not mutate a previous state snapshot', () => {
  let state = prepared(begin());
  state = pin(state, 'bell_a', 'bare_loop');
  const before = clone(state);
  const after = step(state, { type: 'stamp' });
  assert.deepEqual(state, before);
  assert.equal(after.returnedIds.length, 1);
  assert.equal(state.returnedIds.length, 0);
});

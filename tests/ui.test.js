// Lightweight event/render integration tests. This is not a browser, DOM, layout,
// touch, accessibility-tree or visual test; those require actual browser review.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createState, reduce, slotKey } from '../public/engine.js';
import { rpgSlotKey } from '../public/rpg-state.js';

const data = JSON.parse(await readFile(new URL('../station01.json', import.meta.url), 'utf8'));
const partialGlove = JSON.parse(await readFile(new URL('./fixtures/legacy/partial-glove.json', import.meta.url), 'utf8'));
let moduleSerial = 0;

function memoryStorage({ failWrites = false, seed = {} } = {}) {
  const records = new Map(Object.entries(seed));
  return {
    getItem: key => records.get(key) ?? null,
    setItem(key, value) {
      if (failWrites) throw new Error('保存領域を使用できません');
      records.set(key, String(value));
    },
    removeItem: key => records.delete(key),
    rpgSnapshot: id => JSON.parse(records.get(rpgSlotKey(id)) || 'null'),
    snapshot: id => JSON.parse(records.get(rpgSlotKey(id)) || 'null')?.appraisal ?? null
  };
}

async function boot(t, storage = memoryStorage()) {
  const previous = new Map(['document', 'window', 'localStorage', 'fetch', 'Image'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const listeners = new Map();
  const root = { innerHTML: '', addEventListener: (name, fn) => listeners.set(name, fn) };
  const live = { textContent: '' };
  const documentStub = {
    activeElement: null,
    body: { classList: { toggle() {} } },
    querySelector: selector => selector === '#app' ? root : selector === '#announcer' ? live : null,
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener() {},
    elementFromPoint: () => null
  };
  Object.assign(globalThis, {
    document: documentStub,
    window: { scrollTo() {} },
    Image: class {
      set src(value) { this._src = value; queueMicrotask(() => this.onload?.()); }
      get src() { return this._src; }
      decode() { return Promise.resolve(); }
    },
    localStorage: storage,
    fetch: async url => {
      assert.equal(url, '/data/station01.json');
      return { ok: true, json: async () => structuredClone(data) };
    }
  });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
  t.after(close);
  await import(`../public/app.js?integration=${++moduleSerial}`);
  assert.match(root.innerHTML, /今夜、駅を歩くのは/);
  assert.doesNotMatch(root.innerHTML, /駅の灯りをともせませんでした/);

  function controls() {
    return [...root.innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(match => {
      const attributes = match[1];
      const dataset = Object.fromEntries([...attributes.matchAll(/data-([a-z-]+)="([^"]*)"/g)].map(m => [m[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase()), m[2]]));
      return { dataset, disabled: /(?:^|\s)disabled(?:\s|=|$)/.test(attributes), attributes, text: match[2] };
    });
  }
  function click(cmd, fields = {}) {
    const element = controls().find(button => button.dataset.cmd === cmd && Object.entries(fields).every(([key, value]) => button.dataset[key] === value));
    assert.ok(element, `Rendered control missing: ${cmd} ${JSON.stringify(fields)}`);
    assert.equal(element.disabled, false, `Rendered control disabled: ${cmd}`);
    element.closest = selector => selector === '[data-cmd]' ? element : null;
    listeners.get('click')({ target: element });
  }
  function drag(kind, fields = {}, { dx = 0, dy = -60, drop = null } = {}) {
    const element = controls().find(button => button.dataset.drag === kind && Object.entries(fields).every(([key, value]) => button.dataset[key] === value));
    assert.ok(element, `Rendered drag handle missing: ${kind} ${JSON.stringify(fields)}`);
    assert.equal(element.disabled, false);
    element.closest = selector => selector === '[data-drag]' ? element : null;
    element.classList = { add() {}, remove() {} };
    element.setPointerCapture = () => {};
    const target = drop ? { dataset: { drop }, classList: { add() {}, remove() {} } } : null;
    documentStub.elementFromPoint = () => target ? { closest: () => target } : null;
    listeners.get('pointerdown')({ target: element, button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    const moved = { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 };
    listeners.get('pointermove')(moved);
    listeners.get('pointerup')(moved);
  }
  return { root, live, storage, click, drag, controls, close };
}

function start(h, playerId, { resume = false } = {}) {
  h.click('choose', { player: playerId });
  h.click('start');
  if (!resume) {
    assert.match(h.root.innerHTML, new RegExp(`${data.protagonists[playerId].name}の、最初の一晩`));
    h.click('begin');
  }
}

// Generate a legitimate old-version appraisal using its public reducer. These
// fixtures exercise the promised migration path, never new-game field gates.
function legacyAtDesk(playerId, caseId) {
  let legacy = createState(data, playerId, () => .25);
  legacy = reduce(data, legacy, { type: 'scene', scene: 'envelope' });
  for (const entry of data.cases) {
    legacy = reduce(data, legacy, { type: 'open', caseId: entry.id });
    if (entry.id === caseId) return legacy;
    const { itemId, subjectId, clueIds } = entry.solution;
    legacy = reduce(data, legacy, { type: 'select', itemId });
    for (const action of entry.actions) legacy = reduce(data, legacy, { type: 'observe', itemId, actionId: action.id, subjectId });
    for (const clueId of clueIds) legacy = reduce(data, legacy, { type: 'pin', itemId, clueId, subjectId });
    legacy = reduce(data, legacy, { type: 'place', itemId });
    legacy = reduce(data, legacy, { type: 'stamp' });
    legacy = reduce(data, legacy, { type: 'next' });
  }
  throw new Error(`No legacy case ${caseId}`);
}

function legacyStorage(playerId, caseId, options = {}) {
  return memoryStorage({ ...options, seed: { [slotKey(playerId)]: JSON.stringify(legacyAtDesk(playerId, caseId)) } });
}

function solve(h, entry, { tryMissing = false } = {}) {
  const { itemId, subjectId, clueIds } = entry.solution;
  h.click('select', { item: itemId });
  if (tryMissing) {
    h.click('place');
    h.click('stamp');
    assert.match(h.root.innerHTML, /まだ印を押す手がかりがありません/);
    assert.doesNotMatch(h.root.innerHTML, /class="returned-seal"/);
  }
  if (entry.rowPins) {
    h.click('observe', { action: 'unfold' });
    for (const kind of ['depart', 'arrive']) {
      h.click('source', { kind });
      h.click('compare-cell', { item: itemId, row: subjectId, kind });
    }
  } else {
    for (const action of entry.actions) h.click('observe', { action: action.id });
  }
  for (const clueId of clueIds) h.click('pin', { item: itemId, clueId, subject: subjectId });
  h.click('place');
  h.click('stamp');
  assert.match(h.root.innerHTML, /class="returned-seal"/);
  const actor = data.playerIds.find(id => h.storage.snapshot(id)?.scene === 'returned');
  assert.ok(actor);
  assert.ok(h.root.innerHTML.includes(entry.pov[actor].returned));
  h.click('postcard');
}

test('UI結合（軽量スタブ）: 新規の両主人公は導入後に探索へ入り、鑑定を自動で開かない', async t => {
  const h = await boot(t);
  assert.ok(h.controls().find(b => b.dataset.cmd === 'start').disabled);
  for (const playerId of data.playerIds) {
    start(h, playerId);
    assert.match(h.root.innerHTML, /<canvas id="world"/);
    assert.match(h.root.innerHTML, /周辺の人・物へ歩く/);
    assert.doesNotMatch(h.root.innerHTML, /data-cmd="stamp"/);
    assert.equal(h.storage.rpgSnapshot(playerId).mode, 'field');
    assert.deepEqual(h.storage.rpgSnapshot(playerId).flags, []);
    assert.deepEqual(h.storage.snapshot(playerId).returnedIds, []);
    h.click('title');
  }
});

test('UI結合（軽量スタブ）: 両主人公の正規v1鑑定を移行し各3件の返却・葉書を保つ', async t => {
  for (const playerId of data.playerIds) {
    for (const [index, entry] of data.cases.entries()) {
      const storage = legacyStorage(playerId, entry.id);
      const original = storage.getItem(slotKey(playerId));
      const h = await boot(t, storage);
      start(h, playerId, { resume: true });
      assert.equal(storage.rpgSnapshot(playerId).schemaVersion, 2);
      assert.equal(storage.rpgSnapshot(playerId).mode, 'desk');
      if (index === 0) {
        assert.doesNotMatch(h.root.innerHTML, /data-clue="bare_loop"/);
        assert.doesNotMatch(h.root.innerHTML, /輪から下がるものはない/);
      }
      solve(h, entry, { tryMissing: index === 0 });
      const saved = h.storage.snapshot(playerId);
      assert.equal(saved.returnedIds.length, index + 1);
      assert.equal(saved.destinationIds.length, index + 1);
      assert.equal(saved.postcardStage, index + 1);
      assert.equal(saved.scene, 'postcard');
      assert.equal(storage.getItem(slotKey(playerId)), original);
      if (index === 2) assert.match(h.root.innerHTML, /complete-caption">完成/);
      h.click('notebook');
      assert.match(h.root.innerHTML, /今夜の返却簿/);
      h.click('back');
      h.click('title');
      assert.equal(storage.snapshot(playerId).returnedIds.length, index + 1);
      h.close();
    }
  }
});

test('UI結合（軽量スタブ）: 手袋の途中再開と主人公別保存、再鑑賞で進捗不変', async t => {
  const h = await boot(t, memoryStorage({ seed: partialGlove.storage }));
  start(h, 'kiri', { resume: true });
  const glove = data.cases[1];
  const kiriBefore = h.storage.snapshot('kiri');
  h.click('title');
  start(h, 'asa', { resume: true });
  assert.deepEqual(h.storage.snapshot('kiri'), kiriBefore);
  const storage = h.storage;
  h.close();
  const resumed = await boot(t, storage);
  resumed.click('choose', { player: 'kiri' }); resumed.click('start');
  assert.match(resumed.root.innerHTML, /左手の手袋/);
  assert.match(resumed.root.innerHTML, /掌側の繕い · 留めた/);
  assert.deepEqual(storage.snapshot('kiri').work.glove.order, kiriBefore.work.glove.order);
  assert.equal(storage.snapshot('kiri').work.glove.placedItemId, glove.solution.itemId);
  resumed.click('notebook'); resumed.click('back');
  assert.deepEqual(storage.snapshot('kiri').returnedIds, ['bell']);
  assert.equal(storage.snapshot('kiri').postcardStage, 1);
  resumed.click('overlay-source'); resumed.click('anchor');
  resumed.click('pin', { item: glove.solution.itemId, clueId: glove.solution.clueIds[1], subject: glove.solution.subjectId });
  resumed.click('stamp');
  assert.equal(storage.snapshot('kiri').returnedIds.length, 2);
  assert.equal(storage.snapshot('asa').returnedIds.length, 0);
});

test('UI結合（軽量スタブ）: 移行保存不可でも元v1を保ち、主人公切替後もRAM鑑定を続ける', async t => {
  const storage = legacyStorage('kiri', 'bell', { failWrites: true });
  const original = storage.getItem(slotKey('kiri'));
  const h = await boot(t, storage);
  start(h, 'kiri', { resume: true });
  h.click('select', { item: data.cases[0].solution.itemId });
  h.click('observe', { action: 'flip' });
  assert.match(h.root.innerHTML, /保存/);
  h.click('title');
  start(h, 'asa');
  h.click('title');
  h.click('choose', { player: 'kiri' }); h.click('start');
  assert.match(h.root.innerHTML, /輪から下がるものはない/);
  assert.match(h.root.innerHTML, /内側の輪/);
  assert.doesNotMatch(h.root.innerHTML, /キリの、最初の一晩/);
  assert.equal(storage.getItem(slotKey('kiri')), original);
});

test('UI結合（軽量スタブ）: 品のドラッグ仮置き・裏返し・袖引き・薄紙重ねのイベントを状態へ渡す', async t => {
  // Coordinate hit testing is supplied by this stub. Actual drag ergonomics,
  // pointer capture and touch scrolling remain browser/device test items.
  const bell = data.cases[0], glove = data.cases[1];
  const first = await boot(t, legacyStorage('kiri', 'bell'));
  start(first, 'kiri', { resume: true });
  first.drag('item', { item: bell.solution.itemId }, { drop: 'report' });
  assert.equal(first.storage.snapshot('kiri').work.bell.placedItemId, bell.solution.itemId);
  first.drag('observe', { action: 'flip' }, { dy: -60 });
  assert.deepEqual(first.storage.snapshot('kiri').work.bell.observations[bell.solution.itemId], ['flip']);
  first.close();

  const second = await boot(t, legacyStorage('kiri', 'glove'));
  start(second, 'kiri', { resume: true });
  second.click('select', { item: glove.solution.itemId });
  second.drag('observe', { action: 'pull_cuff' }, { dy: 60 });
  assert.deepEqual(second.storage.snapshot('kiri').work.glove.observations[glove.solution.itemId], ['pull_cuff']);
  second.drag('overlay', {}, { drop: 'inspection' });
  assert.deepEqual(second.storage.snapshot('kiri').work.glove.observations[glove.solution.itemId], ['pull_cuff', 'overlay_drawing']);
});

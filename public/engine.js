/** Pure appraisal rules. All case facts, answers and case feedback come from station01.json. */
export const SCHEMA_VERSION = 1;
export const slotKey = playerId => `moon-station:v1:${playerId}`;
const copy = value => JSON.parse(JSON.stringify(value));
const unique = values => [...new Set(values)];
const findCase = (data, id) => data.cases.find(entry => entry.id === id);
const itemIn = (entry, id) => entry.items.find(item => item.id === id);
const nextCaseId = (data, state) => data.station.caseOrder.find(id => !state.returnedIds.includes(id));
const pinKey = pin => `${pin.itemId}/${pin.clueId}/${pin.subjectId}`;
const comparison = id => id === 'compare_depart' || id === 'compare_arrive';
const list = value => Array.isArray(value) ? value : [];

function newWork(entry, rng) {
  const order = entry.items.map(item => item.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(rng() * (i + 1))));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { order, selectedItemId: null, placedItemId: null, observations: {}, rowObservations: {}, pins: [], hintLevel: 0, undo: [] };
}

export function createState(data, playerId, rng = Math.random) {
  if (!data.playerIds.includes(playerId)) throw new Error('Unknown player');
  return {
    schemaVersion: SCHEMA_VERSION, playerId, scene: 'intro',
    caseId: data.station.caseOrder[0],
    work: Object.fromEntries(data.cases.map(entry => [entry.id, newWork(entry, rng)])),
    returnedIds: [], destinationIds: [], viewIds: [], postcardStage: 0,
  };
}

function hasObservation(work, itemId, actionId, subjectId) {
  return comparison(actionId)
    ? (work.rowObservations[itemId]?.[subjectId] || []).includes(actionId)
    : (work.observations[itemId] || []).includes(actionId);
}

function pinAllowed(entry, work, pin) {
  const item = itemIn(entry, pin.itemId);
  if (!item || pin.itemId !== work.selectedItemId) return false;
  const row = item.rowsAfterUnfold?.find(candidate => candidate.id === pin.subjectId);
  const definition = (entry.rowPins || item.pins || []).find(candidate => candidate.id === pin.clueId);
  if (!definition || (entry.rowPins ? !row : pin.subjectId !== item.id)) return false;
  return definition.after.every(actionId => hasObservation(work, item.id, actionId, pin.subjectId));
}

function snapshot(work) {
  return { selectedItemId: work.selectedItemId, placedItemId: work.placedItemId, pins: copy(work.pins) };
}

function remember(work) {
  work.undo = [...work.undo.slice(-19), snapshot(work)];
}

function rewards(data, state) {
  const completed = data.station.caseOrder.filter(id => state.returnedIds.includes(id));
  state.returnedIds = completed;
  state.destinationIds = unique(completed.map(id => findCase(data, id).reward.destinationId));
  state.viewIds = unique(completed.map(id => findCase(data, id).reward.viewId));
  state.postcardStage = state.viewIds.length;
}

function missing(entry, text = entry.feedback.missing) {
  return { ok: false, errors: [{ fieldId: null, text }] };
}

/** Evaluation never mutates observations or pins, including on an incorrect return. */
export function evaluate(data, state) {
  const entry = findCase(data, state.caseId);
  const work = state.work[entry?.id];
  if (!entry || !work || state.scene !== 'desk' || nextCaseId(data, state) !== entry.id) {
    return { ok: false, errors: [{ fieldId: null, text: 'いま開いている届出を調べてください。' }] };
  }
  if (!work.placedItemId) return missing(entry, '返す品を選び、届出に仮置きしてください。');
  if (work.selectedItemId !== work.placedItemId) return missing(entry);
  const pins = list(work.pins);
  if (pins.some(pin => pin.itemId !== work.placedItemId || !pinAllowed(entry, work, pin))) return missing(entry);
  if (new Set(pins.map(pinKey)).size !== pins.length) return missing(entry);
  if (pins.length !== entry.evidenceCount || new Set(pins.map(pin => pin.clueId)).size !== entry.evidenceCount) return missing(entry);
  const item = itemIn(entry, work.placedItemId);
  if (entry.rowPins) {
    if (new Set(pins.map(pin => pin.subjectId)).size !== 1) return { ok: false, errors: [copy(entry.feedback.mixedRows)] };
    const row = item.rowsAfterUnfold.find(candidate => candidate.id === pins[0].subjectId);
    const errors = [];
    if (row.depart !== entry.checks.departureEquals) errors.push(copy(entry.feedback.wrongDeparture));
    if (minutes(row.arrive) > minutes(entry.checks.arrivalAtOrBefore)) {
      errors.push({ ...entry.feedback.lateArrival, text: entry.feedback.lateArrival.text.replace('{arrive}', row.arrive.replace(/^0/, '')) });
    }
    if (errors.length) return { ok: false, errors };
  }
  const solution = entry.solution;
  const matches = work.placedItemId === solution.itemId && pins.every(pin => pin.subjectId === solution.subjectId)
    && solution.clueIds.length === pins.length && solution.clueIds.every(id => pins.some(pin => pin.clueId === id));
  if (matches) return { ok: true, errors: [] };
  const feedback = entry.feedback.wrong;
  if (Array.isArray(feedback)) {
    const errors = feedback.filter(error => !error.appliesTo || pins.some(pin => error.appliesTo.includes(pin.clueId))).map(copy);
    return errors.length ? { ok: false, errors } : missing(entry);
  }
  return feedback ? { ok: false, errors: [copy(feedback)] } : missing(entry);
}

function minutes(time) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

/** A rejected action returns the original reference. Accepted actions return a new state. */
export function reduce(data, state, action) {
  const entry = findCase(data, state.caseId);
  const current = state.work[entry?.id];
  if (!entry || !current || !action) return state;
  if (action.type === 'scene') {
    const allowed = action.scene === 'notebook'
      || (action.scene === 'envelope' && !!nextCaseId(data, state) && state.caseId === nextCaseId(data, state))
      || (action.scene === 'postcard' && state.viewIds.length > 0)
      || (action.scene === 'desk' && state.caseId === nextCaseId(data, state) && state.scene !== 'intro')
      || (action.scene === 'intro' && state.returnedIds.length === 0);
    if (!allowed || action.scene === state.scene) return state;
    return { ...state, scene: action.scene };
  }
  if (action.type === 'open') {
    const id = action.caseId || state.caseId;
    if (id !== nextCaseId(data, state) || state.scene !== 'envelope') return state;
    return { ...state, caseId: id, scene: 'desk' };
  }
  if (action.type === 'next') {
    if (!['returned', 'postcard', 'notebook'].includes(state.scene)) return state;
    const id = nextCaseId(data, state);
    if (!id) return state.scene === 'postcard' ? state : { ...state, scene: 'postcard' };
    // The first return opens only the next envelope, never another appraisal automatically.
    if (!state.returnedIds.includes(state.caseId)) return state;
    return { ...state, caseId: id, scene: 'envelope' };
  }
  if (state.scene !== 'desk' || nextCaseId(data, state) !== entry.id) return state;
  if (action.type === 'stamp') {
    if (!evaluate(data, state).ok || state.returnedIds.includes(entry.id)) return state;
    const updated = copy(state);
    updated.returnedIds.push(entry.id);
    updated.scene = 'returned';
    updated.work[entry.id].undo = [];
    rewards(data, updated);
    return updated;
  }
  const updated = copy(state);
  const work = updated.work[entry.id];
  const item = itemIn(entry, action.itemId);
  switch (action.type) {
    case 'select':
      if (!item || item.id === work.selectedItemId) return state;
      work.selectedItemId = item.id;
      work.pins = [];
      if (work.placedItemId !== item.id) work.placedItemId = null;
      work.undo = [];
      break;
    case 'observe': {
      if (!item || item.id !== work.selectedItemId) return state;
      const operation = entry.actions.find(candidate => candidate.id === action.actionId);
      if (!operation || !(operation.requires || []).every(id => hasObservation(work, item.id, id, action.subjectId))) return state;
      if (comparison(operation.id)) {
        if (!item.rowsAfterUnfold?.some(row => row.id === action.subjectId)) return state;
        const rows = work.rowObservations[item.id] ||= {};
        const observed = rows[action.subjectId] ||= [];
        if (observed.includes(operation.id)) return state;
        observed.push(operation.id);
      } else {
        const observed = work.observations[item.id] ||= [];
        if (observed.includes(operation.id)) return state;
        observed.push(operation.id);
      }
      break;
    }
    case 'place':
      if (!item || item.id !== work.selectedItemId || work.placedItemId === item.id) return state;
      remember(work);
      work.placedItemId = item.id;
      break;
    case 'unplace':
      if (!work.placedItemId) return state;
      remember(work);
      work.placedItemId = null;
      break;
    case 'pin': {
      const pin = { itemId: action.itemId, clueId: action.clueId, subjectId: action.subjectId };
      if (!pinAllowed(entry, work, pin)) return state;
      remember(work);
      const exists = work.pins.some(previous => pinKey(previous) === pinKey(pin));
      // A field can point to one row at a time; different fields may intentionally disagree.
      work.pins = work.pins.filter(previous => previous.clueId !== pin.clueId);
      if (!exists) work.pins.push(pin);
      break;
    }
    case 'undo': {
      const previous = work.undo.pop();
      if (!previous || previous.selectedItemId !== work.selectedItemId) return state;
      work.placedItemId = previous.placedItemId;
      work.pins = previous.pins.filter(pin => pinAllowed(entry, work, pin));
      break;
    }
    case 'hint':
      if (work.hintLevel >= entry.hints.length) return state;
      work.hintLevel += 1;
      break;
    default: return state;
  }
  return updated;
}

function cleanWork(entry, raw, fallback) {
  const validOrder = Array.isArray(raw?.order) && raw.order.length === entry.items.length
    && new Set(raw.order).size === entry.items.length && raw.order.every(id => itemIn(entry, id));
  const work = { ...fallback, order: validOrder ? [...raw.order] : fallback.order };
  if (!raw || typeof raw !== 'object') return work;
  work.selectedItemId = itemIn(entry, raw.selectedItemId) ? raw.selectedItemId : null;
  work.placedItemId = raw.placedItemId === work.selectedItemId ? work.selectedItemId : null;
  work.hintLevel = Number.isInteger(raw.hintLevel) ? Math.min(entry.hints.length, Math.max(0, raw.hintLevel)) : 0;
  for (const item of entry.items) {
    // Observe in the declared action order so forged dependent operations cannot bypass prerequisites.
    for (const action of entry.actions.filter(candidate => !comparison(candidate.id))) {
      if (list(raw.observations?.[item.id]).includes(action.id)
          && (action.requires || []).every(id => hasObservation(work, item.id, id))) {
        (work.observations[item.id] ||= []).push(action.id);
      }
    }
    for (const row of item.rowsAfterUnfold || []) {
      for (const action of entry.actions.filter(candidate => comparison(candidate.id))) {
        if (list(raw.rowObservations?.[item.id]?.[row.id]).includes(action.id)
            && (action.requires || []).every(id => hasObservation(work, item.id, id, row.id))) {
          const rows = work.rowObservations[item.id] ||= {};
          (rows[row.id] ||= []).push(action.id);
        }
      }
    }
  }
  const seen = new Set();
  work.pins = list(raw.pins).filter(pin => {
    if (!pin || typeof pin !== 'object' || !pinAllowed(entry, work, pin) || seen.has(pin.clueId)) return false;
    seen.add(pin.clueId);
    return true;
  }).map(pin => ({ itemId: pin.itemId, clueId: pin.clueId, subjectId: pin.subjectId }));
  work.undo = list(raw.undo).slice(-20).filter(previous => previous && previous.selectedItemId === work.selectedItemId).map(previous => ({
    selectedItemId: work.selectedItemId,
    placedItemId: previous.placedItemId === work.selectedItemId ? work.selectedItemId : null,
    pins: list(previous.pins).filter(pin => pin && pinAllowed(entry, work, pin)).filter((pin, index, pins) => pins.findIndex(other => other.clueId === pin.clueId) === index),
  }));
  return work;
}

/** Read only the requested slot. A malformed slot is never overwritten here. */
export function loadSlot(storage, data, playerId) {
  let raw;
  try {
    const value = storage.getItem(slotKey(playerId));
    if (value === null) return { state: null, error: null };
    raw = JSON.parse(value);
  } catch {
    return { state: null, error: 'この勤務札を読み込めませんでした。保存内容は変更していません。' };
  }
  if (!raw || raw.schemaVersion !== SCHEMA_VERSION) {
    return { state: null, error: 'この勤務札は対応していない保存形式です。保存内容は変更していません。' };
  }
  if (raw.playerId !== playerId || !data.playerIds.includes(playerId) || !raw.work || !Array.isArray(raw.returnedIds)) {
    return { state: null, error: 'この勤務札のデータが壊れています。保存内容は変更していません。' };
  }
  const prefix = data.station.caseOrder.slice(0, raw.returnedIds.length);
  if (raw.returnedIds.length > data.station.caseOrder.length || raw.returnedIds.some((id, index) => id !== prefix[index])) {
    return { state: null, error: '返却簿の順序を読み取れませんでした。保存内容は変更していません。' };
  }
  const state = createState(data, playerId, () => 0.999);
  state.returnedIds = [...raw.returnedIds];
  rewards(data, state);
  for (const entry of data.cases) state.work[entry.id] = cleanWork(entry, raw.work[entry.id], state.work[entry.id]);
  const next = nextCaseId(data, state);
  const lastReturned = state.returnedIds.at(-1);
  state.caseId = raw.caseId === next || raw.caseId === lastReturned ? raw.caseId : (next || data.station.caseOrder.at(-1));
  const validScenes = ['intro', 'envelope', 'desk', 'returned', 'postcard', 'notebook'];
  state.scene = validScenes.includes(raw.scene) ? raw.scene : 'envelope';
  if (['returned', 'postcard'].includes(state.scene) && !lastReturned) state.scene = 'envelope';
  if (state.scene === 'returned') state.caseId = lastReturned;
  if (['desk', 'envelope', 'intro'].includes(state.scene)) {
    if (!next) state.scene = 'postcard';
    else state.caseId = next;
  }
  if (state.scene === 'intro' && state.returnedIds.length) state.scene = 'envelope';
  return { state, error: null };
}

export function saveSlot(storage, state) {
  try {
    storage.setItem(slotKey(state.playerId), JSON.stringify(state));
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: '途中保存ができませんでした。このまま遊べますが、閉じると今回の操作が残らないことがあります。もう一人の勤務札は変更していません。' };
  }
}

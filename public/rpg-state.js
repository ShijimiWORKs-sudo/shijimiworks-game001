import { createState, loadSlot, slotKey } from './engine.js';
import { sanitizePosition } from './world.js';
import { REQUIREMENTS, NOTES, canAppraise } from './rpg-flow.js';

export const RPG_SCHEMA_VERSION = 2;
export const rpgSlotKey = playerId => `moon-station:rpg:v2:${playerId}`;
export const pendingSlotKey = playerId => `${rpgSlotKey(playerId)}:pending`;
const clone = value => JSON.parse(JSON.stringify(value));
const modes = ['intro', 'field', 'desk', 'returned', 'postcard'];
const allFlags = Object.keys(NOTES);
export const CASE_FLAGS = Object.freeze({
  bell: Object.freeze(['chiyo-talk', 'window-seen', 'bell-route', 'bell-collected']),
  glove: Object.freeze(['haru-talk', 'window-seam', 'worktable-drawing', 'glove-route']),
  timetable: Object.freeze(['courier-talk', 'depart-stamp', 'platform-board', 'arrival-note', 'time-route']),
});
export const CASE_REQUIREMENTS = REQUIREMENTS;
export {canAppraise};
const spawnFor = caseId => caseId === 'glove'
  ? {mapId:'waiting-room', x:220, y:690, direction:'right'}
  : caseId === 'timetable' ? {mapId:'platform', x:780, y:855, direction:'up'}
    : {mapId:'hall', x:790, y:682, direction:'down'};

export function createRpgState(data, playerId, rng = Math.random) {
  return {
    schemaVersion:RPG_SCHEMA_VERSION, playerId, revision:0, writeId:null,
    appraisal:createState(data, playerId, rng),
    position:sanitizePosition(spawnFor('bell'), []), flags:[], mode:'intro',
  };
}

// Reuse the v1 validator through an isolated read-only adapter. This never reads
// or rewrites a user's v1 key while validating a v2 appraisal snapshot.
function validateAppraisal(data, playerId, raw) {
  return loadSlot({getItem:() => JSON.stringify(raw)}, data, playerId);
}
function sanitizeRpg(data, playerId, raw) {
  if (!raw || raw.schemaVersion !== RPG_SCHEMA_VERSION) {
    return {state:null,error:'この勤務札は対応していない新版の保存形式です。元の記録は変更していません。'};
  }
  if (raw.playerId !== playerId || !Number.isSafeInteger(raw.revision) || raw.revision < 0 || !raw.appraisal) {
    return {state:null,error:'新版の勤務札を読み取れませんでした。元の記録は変更していません。'};
  }
  const valid = validateAppraisal(data, playerId, raw.appraisal);
  if (!valid.state) return {state:null,error:valid.error};
  const appraisal = valid.state;
  let mode = modes.includes(raw.mode) ? raw.mode : 'field';
  if (mode === 'desk' && appraisal.scene !== 'desk') mode = 'field';
  if (mode === 'returned' && appraisal.scene !== 'returned') mode = 'field';
  if (mode === 'postcard' && appraisal.postcardStage === 0) mode = 'field';
  if (mode === 'intro' && appraisal.scene !== 'intro') mode = 'field';
  return {state:{
    schemaVersion:RPG_SCHEMA_VERSION,playerId,revision:raw.revision,
    writeId:typeof raw.writeId === 'string' ? raw.writeId : null,
    appraisal,
    position:sanitizePosition(raw.position || spawnFor(appraisal.caseId), appraisal.returnedIds),
    flags:[...new Set((Array.isArray(raw.flags) ? raw.flags : []).filter(flag => allFlags.includes(flag)))],
    mode,
  },error:null};
}

function migrateLegacy(data, appraisal) {
  const flags = new Set();
  // Existing appraisals already acquired their material in the previous game.
  // Give only completed cases and the currently opened appraisal their flags.
  for (const caseId of appraisal.returnedIds) for (const flag of CASE_FLAGS[caseId] || []) flags.add(flag);
  if (appraisal.scene === 'desk') for (const flag of CASE_FLAGS[appraisal.caseId] || []) flags.add(flag);
  const complete = appraisal.returnedIds.length === data.station.caseOrder.length;
  const mode = complete ? 'field' : modes.includes(appraisal.scene) ? appraisal.scene : 'field';
  return {
    schemaVersion:RPG_SCHEMA_VERSION,playerId:appraisal.playerId,revision:0,writeId:null,
    appraisal:clone(appraisal),
    position:sanitizePosition(spawnFor(complete ? 'bell' : appraisal.caseId), appraisal.returnedIds),
    flags:[...flags], mode,
  };
}

/** Valid v2 always wins. Legacy keys are read-only, including on migration failure. */
export function loadRpgSlot(storage, data, playerId) {
  if (!data.playerIds.includes(playerId)) return {state:null,error:'勤務札の持ち主を確認できません。',migrated:false};
  let encoded;
  try { encoded = storage.getItem(rpgSlotKey(playerId)); }
  catch { return {state:null,error:'保存領域を読み込めません。この画面では新しい一晩を遊べます。',migrated:false}; }
  if (encoded !== null) {
    let raw;
    try { raw = JSON.parse(encoded); }
    catch { return {state:null,error:'新版の勤務札が壊れているため読み込めません。元の記録は変更していません。',migrated:false}; }
    return {...sanitizeRpg(data, playerId, raw),migrated:false};
  }
  const legacy = loadSlot(storage, data, playerId);
  if (!legacy.state) return {...legacy,migrated:false};
  const state = migrateLegacy(data, legacy.state);
  const saved = saveRpgSlot(storage, state);
  return {state,error:saved.ok ? null : `旧版の記録は読み込めましたが、移行を保存できませんでした。${saved.error}`,migrated:saved.ok};
}

function storageFailure(error = '') {
  return {ok:false,error:error || '途中保存ができませんでした。元の記録は残っています。このまま遊べますが、閉じる前に保存を再試行してください。',conflict:false};
}
function conflict() {
  return {ok:false,error:'別の画面でこの勤務札が更新されています。古い状態では上書きせず、タイトルから記録を読み直してください。',conflict:true};
}
function currentVersion(encoded) {
  if (encoded === null) return null;
  try { return JSON.parse(encoded); } catch { return undefined; }
}
function hasStoredStructure(current, state) {
  if (!current || current.schemaVersion !== RPG_SCHEMA_VERSION || current.playerId !== state.playerId
      || !Number.isSafeInteger(current.revision) || current.revision < 0) return false;
  const appraisal = current.appraisal;
  if (!appraisal || appraisal.schemaVersion !== 1 || appraisal.playerId !== state.playerId
      || !appraisal.work || !Array.isArray(appraisal.returnedIds)) return false;
  // The v1 progression is a prefix of the current game's declared work order.
  const order = Object.keys(state.appraisal.work);
  return appraisal.returnedIds.length <= order.length
    && appraisal.returnedIds.every((id, index) => id === order[index]);
}

/**
 * Stage -> exact read-back -> concurrency check -> one final write. The source
 * v1 key is never touched. revision/writeId are updated only after commit.
 * replaceInvalid is reserved for an explicitly confirmed restart by the user.
 */
export function saveRpgSlot(storage, state, {replaceInvalid=false} = {}) {
  if (!state || state.schemaVersion !== RPG_SCHEMA_VERSION || !['kiri','asa'].includes(state.playerId)) return storageFailure('保存する勤務札の形式が一致しません。');
  const key = rpgSlotKey(state.playerId), temporary = pendingSlotKey(state.playerId);
  let previous;
  try {
    previous = storage.getItem(key);
    const current = currentVersion(previous);
    if (previous !== null && !hasStoredStructure(current, state)) {
      if (!replaceInvalid) return storageFailure('未知または壊れた新版の勤務札があるため、自動で上書きしません。対象の主人公で「遊び直す」を選ぶと作り直せます。');
    } else if (current) {
      if (current.revision !== state.revision || (current.writeId ?? null) !== (state.writeId ?? null)) return conflict();
    } else if (state.revision !== 0 && !replaceInvalid) return conflict();
    const candidate = clone(state);
    candidate.revision = Math.max(0, state.revision) + 1;
    candidate.writeId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const encoded = JSON.stringify(candidate);
    storage.setItem(temporary, encoded);
    const roundTrip = storage.getItem(temporary);
    if (roundTrip !== encoded) return storageFailure('移行用の一時保存を読み戻せませんでした。元の記録を保っています。');
    const verified = JSON.parse(roundTrip);
    if (verified.schemaVersion !== RPG_SCHEMA_VERSION || verified.playerId !== state.playerId || verified.revision !== candidate.revision) return storageFailure();
    // Another tab may have committed while the temporary record was written.
    if (storage.getItem(key) !== previous) return conflict();
    storage.setItem(key, encoded);
    if (storage.getItem(key) !== encoded) return conflict();
    state.revision = candidate.revision;
    state.writeId = candidate.writeId;
    try { storage.removeItem?.(temporary); } catch { /* A committed save is valid even if temporary cleanup is blocked. */ }
    return {ok:true,error:null,conflict:false};
  } catch { return storageFailure(); }
}

// Re-export solely for migration diagnostics; no v2 save operation writes this key.
export {slotKey as legacySlotKey};

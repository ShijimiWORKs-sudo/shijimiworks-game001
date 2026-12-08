// Field art only. Conversation portraits continue to use assets/village/atlas.js.
export const WORLD_UNITS_PER_LOGICAL_PIXEL = 5;
let atlasPromise;
export const fieldStepDuration = actor => actor.stepSeconds || .14;

export async function loadFieldCast(ids, loadImage) {
  atlasPromise ||= fetch('/assets/field-cast/atlas.json').then(async response => {
    if (!response.ok) throw Error('人物アトラスを読み込めません: /assets/field-cast/atlas.json');
    return response.json();
  }).catch(error => { atlasPromise = null; throw error; });
  const data = await atlasPromise;
  const actors = {}, images = {};
  await Promise.all([...new Set(ids)].map(async id => {
    const actor = data.actors[id];
    if (!actor) throw Error('フィールド人物が未登録です: ' + id);
    actors[id] = actor;
    images[actor.file] = await loadImage(actor.file);
  }));
  return {atlas: actors, images};
}

export function selectFieldFrame(actor, state = {}) {
  const {direction = 'down', moving = false, phase = 0, time = 0,
    reducedMotion = false, active = false, resolved = []} = state;
  const actions = actor.actions || {};
  const permitted = frames => {
    // A seated body stays oriented with its bench. A sheet with only one
    // angle describes that chair, not a restriction on who can approach it.
    const directional = new Set((frames || []).map(f => f.direction).filter(Boolean)).size > 1;
    return (frames || []).filter(f => (!directional || !f.direction || f.direction === direction)
      && (f.requires || []).every(id => resolved.includes(id)));
  };
  const poseAt = (frames, interval = 700) => {
    const allowed = permitted(frames);
    return allowed.length ? allowed[reducedMotion ? 0 : Math.floor(time / interval) % allowed.length] : null;
  };
  let frames;
  if (actor.base.sit) {
    if (actor.id === 'chiyo' && resolved.includes('bell')) frames = actions['bell-after-return'];
    else if (active && actions.response) frames = [...actions.response, ...(actions['raise-hand'] || [])];
    else if (active) frames = actions['raise-hand'] || actions['basket-adjust'] || actions['bird-inspect'];
    else frames = actions['basket-adjust'] || actions['bird-inspect'];
    return poseAt(frames, actor.id === 'chiyo' && resolved.includes('bell') ? 420 : 900) || actor.base.sit;
  }
  if (active && !moving) { const response = poseAt(actions.response); if (response) return response; }
  frames = actor.walk?.[direction];
  if (frames?.length) {
    const index = moving && !reducedMotion ? [1, 2, 3, 2][Math.floor(phase / fieldStepDuration(actor)) % 4] : 0;
    return frames[index] || frames[0];
  }
  return actor.base.stand || actor.base.step;
}

// Furniture registration is a visual offset, never a change to interaction,
// collision, patrol or saved feet. Chiyo's hip rests on y≈510 of the long bench.
export function fieldVisualPosition(id, mapId, x, y) {
  if (mapId === 'waiting-room' && id === 'chiyo') return {x, y: y - 48};
  if (mapId === 'village' && id === 'eda') return {x, y: y + 20};
  if (mapId === 'village' && id === 'burt') return {x, y: y + 25};
  return {x, y};
}

export function fieldSpriteGeometry(frame, x, y, camera, dpr = 1) {
  const zoom = Math.max(1, Math.round(WORLD_UNITS_PER_LOGICAL_PIXEL * camera.scale * dpr));
  const footX = Math.round((x - camera.x) * camera.scale * dpr);
  const footY = Math.round((y - camera.y) * camera.scale * dpr);
  return {x: footX - frame.px * zoom, y: footY - frame.py * zoom,
    width: frame.w * zoom, height: frame.h * zoom, footX, footY, zoom};
}

export function drawFieldActor(ctx, cast, id, state, camera, dpr = 1) {
  const actor = cast.atlas[id];
  if (!actor) throw Error('フィールド人物が未登録です: ' + id);
  const frame = selectFieldFrame(actor, state), image = cast.images[actor.file];
  if (!frame) throw Error('フィールド人物の姿勢がありません: ' + id);
  if (!image?.complete || !image.naturalWidth) throw Error('フィールド画像を描画できません: ' + actor.file);
  const foot = fieldVisualPosition(id, state.mapId, state.x, state.y);
  const geometry = fieldSpriteGeometry(frame, foot.x, foot.y, camera, dpr);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Supplied/exported sheets have no ground shadow. Draw one soft contact
  // shadow for standing feet; furniture already carries seated shadows.
  if (!actor.base.sit) {
    ctx.fillStyle = '#15242b40';
    ctx.beginPath();
    ctx.ellipse(geometry.footX, geometry.footY - camera.scale * dpr * 2,
      camera.scale * dpr * 23, camera.scale * dpr * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h,
    geometry.x, geometry.y, geometry.width, geometry.height);
  ctx.restore();
  return {id, pose: frame.pose || frame.key.split('.').at(-1), frameKey: frame.key,
    sourceFile: actor.file, logicalSize: frame.logicalSize, geometry};
}

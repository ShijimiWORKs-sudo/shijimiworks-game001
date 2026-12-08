import { MAPS, targetsFor, WORLD_WIDTH, WORLD_HEIGHT } from './world.js';
import { ATLAS, NPC_ATLAS } from './assets/rpg/atlas.js';
import { RAIN_NPC_ATLAS } from './assets/rpg/rain-atlas.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const decodedImages = new Map();
const source = file => `/assets/rpg/${file}.png`;

function loadImage(file) {
  const url = source(file);
  if (!decodedImages.has(url)) {
    const pending = new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = async () => {
        try {
          await image.decode();
          if (!image.naturalWidth || !image.naturalHeight) throw new Error('画像の寸法がありません');
          resolve(image);
        } catch { reject(new Error(`画像を復号できません: ${url}`)); }
      };
      image.onerror = () => reject(new Error(`画像を読み込めません: ${url}`));
      image.src = url;
    }).catch(error => { decodedImages.delete(url); throw error; });
    decodedImages.set(url, pending);
  }
  return decodedImages.get(url);
}

export async function loadWorldImages(mapId, playerId) {
  const map = MAPS[mapId];
  if (!map) throw new Error(`背景が定義されていません: ${mapId}`);
  if (!ATLAS[playerId]) throw new Error(`歩行画像が定義されていません: ${playerId}`);
  const rain = mapId === 'rain-street';
  const needed = new Set([map.file,`${playerId}-walk`,rain?'rain-residents':'npc-before',rain?'rain-residents':'npc-field'].map(source));
  // The current field keeps its decoded images; old districts and the other
  // protagonist are no longer retained by this module after a transition.
  for(const url of decodedImages.keys())if(!needed.has(url))decodedImages.delete(url);
  const [background, player, npcBefore, npcAfter] = await Promise.all([
    loadImage(map.file), loadImage(`${playerId}-walk`),
    loadImage(rain ? 'rain-residents' : 'npc-before'), loadImage(rain ? 'rain-residents' : 'npc-field')
  ]);
  return { ready: true, mapId, playerId, background, player, npcBefore, npcAfter, npcAtlas: rain ? RAIN_NPC_ATLAS : NPC_ATLAS };
}

function cssSize(canvas) {
  const rect = canvas.getBoundingClientRect();
  return { width: Math.max(1, rect.width || canvas.clientWidth || 1), height: Math.max(1, rect.height || canvas.clientHeight || 1) };
}

/** Camera values are in world pixels, except scale (CSS pixels / world pixel). */
export function cameraFor(canvas, position) {
  const size = cssSize(canvas);
  const targetWidth = size.width < 720 ? 650 : WORLD_WIDTH;
  const scale = Math.max(size.width / targetWidth, size.height / WORLD_HEIGHT);
  const width = size.width / scale, height = size.height / scale;
  return {
    x: clamp(position.x - width / 2, 0, Math.max(0, WORLD_WIDTH - width)),
    y: clamp(position.y - height * .62, 0, Math.max(0, WORLD_HEIGHT - height)),
    width, height, scale
  };
}

function shadow(ctx, x, y, width) {
  ctx.fillStyle = 'rgba(9, 18, 23, .26)';
  ctx.beginPath(); ctx.ellipse(x, y - 1, width, 7, 0, 0, Math.PI * 2); ctx.fill();
}

function sprite(ctx, image, frame, x, y, height, referenceHeight = frame.h) {
  const scale = height / referenceHeight;
  ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h,
    x - frame.px * scale, y - frame.py * scale, frame.w * scale, frame.h * scale);
}

function board(ctx, returnedIds) {
  const labels = [['bell', '窓辺'], ['glove', '糸町'], ['timetable', '朝市']];
  ctx.save();
  ctx.fillStyle = '#49351f';
  ctx.font = '600 17px "Yu Mincho", "Hiragino Mincho ProN", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let row = 0; row < labels.length; row++) {
    if (!returnedIds.includes(labels[row][0])) continue;
    // These coordinates follow the blank cream flaps in the supplied hall art.
    const y = 196 + row * 36;
    for (const [column, character] of [...labels[row][1]].entries()) ctx.fillText(character, 1082 + column * 21, y);
    ctx.fillText('行', 1167, y);
  }
  ctx.restore();
}

function foreground(ctx, background, item, position) {
  if (!item.polygon?.length) return;
  ctx.save();
  ctx.beginPath(); item.polygon.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
  // Fade only the foreground piece close to the player, leaving its geometry intact.
  const xs = item.polygon.map(p => p[0]), ys = item.polygon.map(p => p[1]);
  const near = position.x > Math.min(...xs) - 45 && position.x < Math.max(...xs) + 45
    && position.y > Math.min(...ys) && position.y < item.baseY;
  ctx.globalAlpha = near ? .48 : 1;
  ctx.drawImage(background, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.restore();
}

export function renderWorld(canvas, { position, playerId, returnedIds = [], moving = false, walkTime = 0, images, reducedMotion = false, nearby = null }) {
  if (!images?.ready || images.mapId !== position.mapId || images.playerId !== playerId) return false;
  if (![images.background, images.player, images.npcBefore, images.npcAfter].every(image => image?.complete && image.naturalWidth > 0)) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const size = cssSize(canvas), ratio = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
  const width = Math.round(size.width * ratio), height = Math.round(size.height * ratio);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const camera = cameraFor(canvas, position);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(ratio * camera.scale, 0, 0, ratio * camera.scale, -camera.x * ratio * camera.scale, -camera.y * ratio * camera.scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(images.background, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  if (position.mapId === 'hall') board(ctx, returnedIds);

  const characters = targetsFor(position.mapId, returnedIds).filter(target => target.npc).map(target => ({ ...target, player: false }));
  characters.push({ ...position, player: true });
  characters.push(...(MAPS[position.mapId].foreground || []).map(piece => ({ ...piece, y: piece.baseY, layer: 'foreground' })));
  characters.sort((a, b) => a.y - b.y || Number(!!a.player) - Number(!!b.player));
  for (const character of characters) {
    if (character.layer === 'foreground') {
      foreground(ctx, images.background, character, position);
    } else if (character.player) {
      const frames = ATLAS[playerId][position.direction] || ATLAS[playerId].down;
      const frame = frames[moving && !reducedMotion ? [1, 0, 1, 2][Math.floor(walkTime / 130) % 4] : 1];
      shadow(ctx, position.x, position.y, 25);
      sprite(ctx, images.player, frame, position.x, position.y, 170, ATLAS[playerId].down[1].h);
    } else {
      const frame = (images.npcAtlas || NPC_ATLAS)[character.npc];
      if (!frame) continue;
      const caseId = { chiyo: 'bell', haru: 'glove', courier: 'timetable' }[character.npc];
      shadow(ctx, character.x, character.y, 24);
      const npcHeight = { chiyo: 170, haru: 190, courier: 190, fumi: 190, yoshi: 205, nono: 180 }[character.npc] || 190;
      sprite(ctx, returnedIds.includes(caseId) ? images.npcAfter : images.npcBefore, frame, character.x, character.y, npcHeight);
    }
  }
  if (nearby) {
    ctx.save(); ctx.strokeStyle = '#eed6a1'; ctx.lineWidth = 2 / camera.scale;
    ctx.beginPath(); ctx.ellipse(nearby.x, nearby.y + 4, 26, 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  return true;
}

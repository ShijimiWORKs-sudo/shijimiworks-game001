import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NPC_ATLAS} from '../public/assets/village/atlas.js';

test('portrait crops use the source PNG’s natural pixel dimensions', () => {
  const residents = ['eda', 'burt', 'nell', 'colin', 'may'];
  for (const id of residents) {
    assert.equal(NPC_ATLAS[id].portrait.file, '/assets/village/cast/ambient.png', id);
  }
  for (const [id, sprite] of Object.entries(NPC_ATLAS)) {
    const crop = sprite.portrait;
    if (!crop || typeof crop !== 'object') continue;
    const source = crop.file || sprite.portraitFile || sprite.file;
    const png = readFileSync(new URL('../public' + source, import.meta.url));
    const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    assert.equal(crop.imageWidth || sprite.imageWidth || 1536, width, id + ' width');
    assert.equal(crop.imageHeight || sprite.imageHeight || 1024, height, id + ' height');
    assert.ok(crop.w > 0 && crop.h > 0 && crop.x >= 0 && crop.y >= 0 &&
      crop.x + crop.w <= width && crop.y + crop.h <= height, id + ' crop');
  }
});

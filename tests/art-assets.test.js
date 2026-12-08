import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ATLAS as MOON_ATLAS,NPC_ATLAS as MOON_NPC} from '../public/assets/rpg/atlas.js';
import {RAIN_NPC_ATLAS} from '../public/assets/rpg/rain-atlas.js';
const root=new URL('../public/assets/rpg/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',root),'utf8').replace(/^\uFEFF/,''));
test('配信原画10点は制作manifestの寸法とSHA256に一致する',()=>{
 assert.equal(manifest.images.length,10);
 for(const image of manifest.images){const bytes=readFileSync(new URL(image.file,root));assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);assert.equal(createHash('sha256').update(bytes).digest('hex'),image.sha256,image.file);}
});
test('両主人公4方向それぞれに異なる3コマと足元の基点がある',()=>{
 for(const player of ['kiri','asa'])for(const dir of ['up','down','left','right']){
  const frames=MOON_ATLAS[player][dir];assert.equal(frames.length,3);assert.equal(new Set(frames.map(f=>`${f.x},${f.y}`)).size,3);
  for(const f of frames){assert.ok(f.x>=0&&f.y>=0&&f.x+f.w<=1024&&f.y+f.h<=1536);assert.ok(f.px>=0&&f.px<f.w&&f.py>=0&&f.py<f.h);}
 }
});
test('返却前後NPCの共通切り出しは画像内に収まる',()=>{
 for(const id of ['chiyo','haru','courier']){const f=MOON_NPC[id];assert.ok(f.x>=0&&f.y>=0&&f.x+f.w<=1536&&f.y+f.h<=1024);assert.ok(f.px<f.w&&f.py<f.h);}
});
test('雨駅の専用原画と3住人の実測切り出しを検証する',()=>{
 const rain=JSON.parse(readFileSync(new URL('rain-manifest.json',root),'utf8'));
 for(const image of rain.images){const bytes=readFileSync(new URL(image.file,root));assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);assert.equal(createHash('sha256').update(bytes).digest('hex'),image.sha256);}
 for(const id of ['fumi','yoshi','nono']){const f=RAIN_NPC_ATLAS[id];assert.ok(f.x>=0&&f.y>=0&&f.x+f.w<=1536&&f.y+f.h<=1024);assert.ok(f.px>0&&f.px<f.w&&f.py<f.h);}
});

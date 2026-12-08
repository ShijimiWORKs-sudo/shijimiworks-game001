// Historical capture: run only against the pre-RPG appraisal build.
// Its preserved outputs are evidence/baseline; use browser-qa.mjs for this build.
// Isolated Chrome context; never opens or modifies the user's Chrome profile.
import { chromium } from '../.qa/node_modules/playwright/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const dir = resolve('evidence/baseline');
await mkdir(dir, {recursive:true});
const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context = await browser.newContext({viewport:{width:1365,height:900}});
const page = await context.newPage();
await page.goto('http://127.0.0.1:5173/');
await page.locator('#character-kiri').waitFor();
await page.screenshot({path:resolve(dir,'title.png'),fullPage:true});
await page.locator('#character-kiri').click();
await page.locator('[data-cmd=start]').click();
await page.locator('[data-cmd=begin]').click();
await page.locator('[data-cmd=open]').click();
await page.locator('[data-cmd=select][data-item=bell_a]').click();
await page.locator('[data-cmd=observe][data-action=flip]').first().click();
await page.locator('#pin-bell_a-bare_loop').click();
await page.screenshot({path:resolve(dir,'appraisal.png'),fullPage:true});
await writeFile(resolve(dir,'legacy-browser-partial.json'),JSON.stringify(await context.storageState(),null,2));
// Capture an actually rendered old complete postcard in this isolated context.
await page.evaluate(async()=>{
 const e=await import('/engine.js'),d=await (await fetch('/data/station01.json')).json();
 let s=e.createState(d,'asa',()=>0);
 s=e.reduce(d,s,{type:'scene',scene:'envelope'});
 for(const c of d.cases){
  s=e.reduce(d,s,{type:'open',caseId:c.id});
  const z=c.solution;
  s=e.reduce(d,s,{type:'select',itemId:z.itemId});
  for(const a of c.actions)s=e.reduce(d,s,{type:'observe',itemId:z.itemId,actionId:a.id,subjectId:z.subjectId});
  s=e.reduce(d,s,{type:'place',itemId:z.itemId});
  for(const clueId of z.clueIds)s=e.reduce(d,s,{type:'pin',itemId:z.itemId,clueId,subjectId:z.subjectId});
  s=e.reduce(d,s,{type:'stamp'});s=e.reduce(d,s,{type:'scene',scene:'postcard'});s=e.reduce(d,s,{type:'next'});
 }
 e.saveSlot(localStorage,s);
});
await page.reload();await page.locator('#character-asa').click();await page.locator('[data-cmd=start]').click();
await page.screenshot({path:resolve(dir,'postcard.png'),fullPage:true});
await writeFile(resolve(dir,'legacy-browser-complete.json'),JSON.stringify(await context.storageState(),null,2));
await page.goto(pathToFileURL(resolve('rpg-redesign/WALK_PREVIEW.html')).href);
await page.waitForTimeout(1200);
await page.keyboard.down('ArrowRight');await page.waitForTimeout(700);await page.keyboard.up('ArrowRight');
await page.screenshot({path:resolve(dir,'walk-preview.png'),fullPage:true});
await context.close();await browser.close();
console.log('旧版3画面・旧保存2例・独立歩行プレビューを隔離Chromeで保存しました。');

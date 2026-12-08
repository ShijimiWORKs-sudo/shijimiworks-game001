import { chromium } from '../.qa/node_modules/playwright/index.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const out=resolve('evidence/walk');await mkdir(out,{recursive:true});
const storageState=JSON.parse(await readFile('evidence/baseline/legacy-browser-complete.json','utf8'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try{
 const context=await browser.newContext({storageState,viewport:{width:1365,height:960}});
 const page=await context.newPage();await page.goto('http://127.0.0.1:5173/');
 await page.locator('#character-asa').click();await page.locator('[data-cmd=start]').click();await page.locator('#world').waitFor();await page.waitForTimeout(1000);await page.locator('#world').focus();
 const frames=[];const start=Date.now();
 for(let cycle=0;cycle<3;cycle++)for(const key of ['ArrowLeft','ArrowUp','ArrowRight','ArrowDown']){
  await page.keyboard.down(key);
  for(let phase=0;phase<2;phase++){
   await page.waitForTimeout(375);const file=`frame-${String(frames.length).padStart(2,'0')}.jpg`;
   await page.locator('.field-stage').screenshot({path:resolve(out,file),type:'jpeg',quality:85});frames.push({file,key,elapsedMs:Date.now()-start});
  }
  await page.keyboard.up(key);
 }
 await page.waitForTimeout(300);await page.locator('.field-stage').screenshot({path:resolve(out,'stopped.jpg'),type:'jpeg',quality:85});
 await writeFile(resolve(out,'frames.json'),JSON.stringify({date:'2026-12-08',browser:await browser.version(),description:'通常ゲーム入口、隔離Chrome、旧完走アサの保存移行後。方向キーで四方向の歩行、解放で停止。画像生成ではなく実ブラウザー連続キャプチャ。',frames},null,2));
 await writeFile(resolve(out,'index.html'),`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>アサの歩行記録</title><style>body{background:#142633;color:#efe4ce;max-width:1100px;margin:20px auto;font-family:sans-serif}img{width:100%}button{padding:12px}p{line-height:1.8}</style><h1>向かい窓駅・実ゲームの歩行記録</h1><p>方向キーで四方向に歩き、手を離して停止。隔離Chromeの連続画面。<span id="time"></span></p><button id="play">再生／停止</button><img id="frame" src="frame-00.jpg" alt="アサが実ゲームの改札ホールを歩く連続記録"><script>const frames=${JSON.stringify(frames)};let n=0,playing=true;document.querySelector('#play').onclick=()=>playing=!playing;setInterval(()=>{if(!playing)return;const f=frames[n++%frames.length];document.querySelector('#frame').src=f.file;document.querySelector('#time').textContent=(f.elapsedMs/1000).toFixed(1)+'秒 / '+f.key;},450);</script>`);
 console.log(`歩行${frames.length}フレーム、実記録${(frames.at(-1).elapsedMs/1000).toFixed(1)}秒。${out}`);await context.close();
}finally{await browser.close();}

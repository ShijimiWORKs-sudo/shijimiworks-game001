import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
await mkdir('evidence/visual',{recursive:true});
try{
 const storageState=JSON.parse(await readFile('evidence/baseline/legacy-browser-complete.json','utf8'));
 const context=await browser.newContext({storageState,viewport:{width:1365,height:960}}),page=await context.newPage();
 await page.goto('http://127.0.0.1:5173/');await page.locator('#character-asa').click();await page.locator('[data-cmd=start]').click();
 await page.locator('.travel-assist').evaluate(el=>el.open=true);await page.locator('[data-target=to-platform]').click();await page.waitForFunction(()=>document.querySelector('#world')?.dataset.map==='platform');await page.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true');
 async function floor(x,y){
  const point=await page.evaluate(async({x,y})=>{const {cameraFor}=await import('/world-renderer.js');const c=document.querySelector('#world'),p={x:+c.dataset.x,y:+c.dataset.y};const camera=cameraFor(c,p);return {x:(x-camera.x)*camera.scale,y:(y-camera.y)*camera.scale};},{x,y});
  await page.locator('#world').click({position:point});await page.waitForFunction(({x,y})=>{const c=document.querySelector('#world');return Math.hypot(+c.dataset.x-x,+c.dataset.y-y)<4;},{x,y},{timeout:15000});await page.waitForTimeout(150);
 }
 await floor(699,550);await page.screenshot({path:'evidence/visual/column-behind.png',fullPage:true});
 await floor(699,650);await page.screenshot({path:'evidence/visual/column-front.png',fullPage:true});
 await page.locator('#world').focus();
 await page.evaluate(()=>{window.__qaFrames=[];window.__qaLast=0;window.__qaSampling=true;function frame(t){if(!window.__qaSampling)return;if(window.__qaLast)window.__qaFrames.push(t-window.__qaLast);window.__qaLast=t;requestAnimationFrame(frame);}requestAnimationFrame(frame);});
 for(let i=0;i<6;i++){const key=i%2?'ArrowLeft':'ArrowRight';await page.keyboard.down(key);await page.waitForTimeout(5000);await page.keyboard.up(key);}
 const fps=await page.evaluate(()=>{window.__qaSampling=false;const f=window.__qaFrames.slice().sort((a,b)=>a-b);return {samples:f.length,medianMs:f[Math.floor(f.length*.5)],p95Ms:f[Math.floor(f.length*.95)]};});
 await context.close();
 const failure=await browser.newContext();await failure.route('**/kiri-walk.png',route=>route.abort());const p=await failure.newPage();await p.goto('http://127.0.0.1:5173/');await p.locator('#character-kiri').click();await p.locator('[data-cmd=start]').click();await p.locator('[data-cmd=begin]').click();await p.locator('#asset-status[role=alert]').waitFor();assert.match(await p.locator('#asset-status').innerText(),/kiri-walk\.png/);assert.notEqual(await p.locator('#world').getAttribute('data-ready'),'true');await p.screenshot({path:'evidence/visual/missing-asset.png',fullPage:true});await failure.close();
 await writeFile('evidence/visual/results.json',JSON.stringify({browser:await browser.version(),environment:'Windows Chrome headless, 1365x960 CSS px, 30 seconds of arrow-key movement. RAF interval, not iPhone device performance.',fps,occlusion:'actual pointer path to both sides of platform pillar',missingAsset:'kiri-walk.png named in alert, no incomplete image drawing'},null,2));console.log(fps);
}finally{await browser.close();}

import { chromium } from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];await mkdir('evidence/touch',{recursive:true});
try{
 for(const width of [320,390,430]){
  const context=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});const page=await context.newPage();
  await page.goto('http://127.0.0.1:5173/');await page.locator('#character-kiri').tap();await page.locator('[data-cmd=start]').tap();await page.locator('[data-cmd=begin]').tap();await page.waitForTimeout(700);
  await page.locator('#joystick').scrollIntoViewIfNeeded();const rect=await page.locator('#joystick').boundingBox();const p={x:rect.x+rect.width/2-28,y:rect.y+rect.height/2,id:1};
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:rpg:v2:kiri')).position);
  const before=await saved();const cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await page.waitForTimeout(600);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(150);
  const after=await saved();assert.ok(after.x<before.x-30);await page.waitForTimeout(250);assert.deepEqual(await saved(),after);
  await page.screenshot({path:`evidence/touch/touch-${width}.png`,fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // A cancelled touch also releases the tracked pointer.
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,x:p.x+50}]});await page.waitForTimeout(200);await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForTimeout(100);const cancelled=await saved();await page.waitForTimeout(300);assert.deepEqual(await saved(),cancelled);
  results.push({width,input:'Chrome CDP touch, joystick press/release/cancel',passed:true});await context.close();
 }
 await writeFile('evidence/touch/results.json',JSON.stringify({browser:await browser.version(),results,notTested:['iPhone physical hardware','Safari','VoiceOver','multi-touch on iOS']},null,2));console.log(results);
}finally{await browser.close();}

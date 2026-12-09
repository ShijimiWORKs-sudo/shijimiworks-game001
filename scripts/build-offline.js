// Release-kit command, backed by the same canonical builder as build:offline.
import {buildOffline} from './build-offline.mjs';

buildOffline().then(result=>{
 console.log(`ゲームを開く.html を現行本編から生成しました（${result.modules.length} modules、${result.jsonFiles.length} JSON、${result.bytes} bytes）。`);
}).catch(error=>{console.error('直接起動版を生成できませんでした: '+error.message);process.exitCode=1;});

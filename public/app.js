import { reduce, evaluate } from './engine.js';
import { objectArt, overlayArt } from './art.js';
import { portrait, stationScene, postcardArt, npcPortrait, preloadPortraits } from './raster-art.js';
import { createRpgState, loadRpgSlot, saveRpgSlot } from './rpg-state.js';
import { MAPS, targetsFor } from './world.js';
import { mountWorld } from './field-controller.js';
import { canAppraise, objective, addFact, hasFact, routeClue, NOTES } from './rpg-flow.js';

const root = document.querySelector('#app');
const live = document.querySelector('#announcer');
const storage = { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
let data, state, rpg, world;
const ui = { screen: 'title', player: null, slots: {}, sessionSlots: {}, errors: [], message: '', saveError: '', pending: null, dialog: null, motion: false };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byId = id => data.cases.find(c => c.id === id);
const current = () => byId(state.caseId);
const work = () => state.work[state.caseId];
const itemName = (c, w, id) => `${w.order.indexOf(id) === 0 ? '左' : '右'}の${c.items.find(i => i.id === id)?.label ?? '品'}`;
const observed = (w, itemId, action) => w.observations[itemId]?.includes(action);
const pinSelected = (w, itemId, clueId, subjectId) => w.pins.some(p => p.itemId === itemId && p.clueId === clueId && p.subjectId === subjectId);
const announce = text => { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 30); };

function refreshSlots() {
  for (const id of data.playerIds) ui.slots[id] = ui.sessionSlots[id] ? { state: ui.sessionSlots[id], error: null } : loadRpgSlot(storage, data, id);
}
function persist() {
  // Keep this tab playable, including title/character changes, even if storage is unavailable.
  rpg.appraisal = state;
  const result = saveRpgSlot(storage, rpg, {replaceInvalid:!!ui.replaceInvalid});
  if(result.ok)ui.replaceInvalid=false;
  ui.sessionSlots[state.playerId] = structuredClone(rpg);
  ui.saveError = result.ok ? '' : result.error || 'このブラウザーに保存できません。画面を閉じるまでは遊び続けられます。';
}
function dispatch(action, { top = false, say = '' } = {}) {
  state = reduce(data, state, action);
  if (['desk','returned','postcard','intro'].includes(state.scene)) rpg.mode = state.scene;
  persist();
  render();
  if (say) announce(say);
  if (top) { window.scrollTo({ top: 0, behavior: 'instant' }); document.querySelector('main h2')?.focus({ preventScroll: true }); }
}
function header() {
  return `<header class="masthead"><div class="brand"><span class="moon-mark" aria-hidden="true"></span>ShijimiWORKS<small>小さなものから、物語を。</small></div><nav aria-label="メニュー">${ui.screen !== 'title' ? '<button data-cmd="title">タイトル</button><button data-cmd="notebook">手帳</button>' : '<button data-cmd="about">作品について</button>'}<button data-cmd="settings" aria-label="動きの設定">設定</button></nav></header>`;
}
function titleScreen() {
  return `<main><section class="title-hero"><div class="title-copy"><div class="eyebrow">月の駅・遺失物窓口 ／ 第一夜</div><h1>忘れ物は、<br>月の駅で</h1><p>終電のあと、忘れ物たちが目を覚ます。<br>小さな手がかりを、誰かの朝へ。</p></div><div class="hero-art" aria-hidden="true">${stationScene()}</div><span class="edition">向かい窓駅の一晩</span></section><section class="selection" aria-label="主人公選択"><div class="section-label"><span>01</span>今夜、駅を歩くのは</div><div class="characters">${data.playerIds.map(id => { const p = data.protagonists[id], slot = ui.slots[id]; return `<button class="character" id="character-${id}" data-cmd="choose" data-player="${id}" aria-pressed="${ui.player === id}"><div class="portrait" aria-hidden="true">${portrait(id)}</div><div class="character-copy"><span class="role">${esc(p.role)}</span><strong>${esc(p.name)}</strong><span class="description">${esc(p.selectionLine)}</span><span class="save-label">${slot.error ? '保存された記録を確認してください' : slot.state ? `つづきあり · 返却 ${slot.state.appraisal.returnedIds.length} / 3` : '新しい一晩をはじめる'}</span></div></button>`; }).join('')}</div><div class="selection-action"><button class="primary" data-cmd="start" ${!ui.player ? 'disabled' : ''}>${ui.player ? `${esc(data.protagonists[ui.player].name)}で${ui.slots[ui.player].state ? 'つづける' : '始める'}` : '勤務札を選んでください'}</button>${ui.player && ui.slots[ui.player].state ? `<button class="text-button" data-cmd="restart">${esc(data.protagonists[ui.player].name)}の一晩を遊び直す</button>` : ''}</div><p class="choose-note">手がかりは同じ。朝の見え方は、ふたりそれぞれ。</p>${ui.player && ui.slots[ui.player].error ? `<div class="save-error" role="alert">${esc(ui.slots[ui.player].error)}<br>新しく始める場合は、この勤務札だけを作り直します。</div>` : ''}</section></main>`;
}
function sidebar() {
  const p = data.protagonists[state.playerId];
  return `<aside class="sidebar" aria-label="今夜の記録"><div class="duty"><div class="portrait" aria-hidden="true">${portrait(state.playerId)}</div><p><span class="eyebrow">今夜の勤務札</span><br><strong>${esc(p.name)}</strong> <span>${esc(p.role)}</span></p></div><div><p class="side-label">戻ってきた行先</p><div class="destination-board">${data.destinations.map((d, n) => `<div class="destination-row ${state.destinationIds.includes(d.id) ? '' : 'locked'}"><small>0${n + 1}</small><span>${state.destinationIds.includes(d.id) ? esc(d.label) : '― ―'}</span><small>${state.destinationIds.includes(d.id) ? '復元' : '未着'}</small></div>`).join('')}</div></div><div><p class="side-label">朝の絵葉書 · ${state.postcardStage} / 3</p><div class="mini-postcard" aria-hidden="true">${postcardArt(state.postcardStage)}</div><button class="text-button" data-cmd="notebook">手帳をひらく ↗</button></div><p class="save-status">${ui.saveError ? '保存できていません。上のお知らせをご確認ください。' : 'この端末に、ひと手ずつ記録しています。'}<br>音を出さずに、最後まで遊べます。</p></aside>`;
}
function chapterHeading(c) {
  const number = data.station.caseOrder.indexOf(c.id) + 1;
  return `<div class="chapter-heading"><div><div class="eyebrow">第一駅 · ${esc(data.station.name)} ／ 遺失物窓口</div><h2 tabindex="-1">${esc(c.title)}</h2></div><span class="case-no">0${number}</span></div>`;
}
function request(c, w) {
  const selected = w.selectedItemId;
  return `<details class="request" open><summary>遺失届 ／ ${esc(c.claimant.name)}　<small>タップで折り畳む</small></summary><blockquote>「${esc(c.claim)}」</blockquote><p class="claimant">${esc(c.claimant.role)} · ${esc(c.claimant.name)}</p><div class="request-fields">${c.requestFields.map(f => `<div class="request-field ${ui.errors.some(e => e.fieldId === f.id) ? 'error' : ''}" id="field-${f.id}">${esc(f.label)}</div>`).join('')}</div>${c.routeNote ? `<p class="route-note">${esc(c.routeNote)}</p>` : ''}</details><button id="report-target" class="report-target ${w.placedItemId ? 'has-item' : ''}" data-cmd="place" data-drop="report" ${!selected ? 'disabled' : ''}>${w.placedItemId ? `仮置き中：${esc(itemName(c, w, w.placedItemId))}　／ 置き直せます` : selected ? `選んだ${esc(itemName(c, w, selected))}を届出に仮置き` : '品を選んでから、ここをタップして仮置き'}</button>`;
}
function candidates(c, w) {
  return `<div class="candidates" aria-label="調べる品を選ぶ">${w.order.map((id, n) => { const item = c.items.find(i => i.id === id); return `<button id="item-${id}" class="candidate ${w.selectedItemId === id ? 'selected' : ''}" data-cmd="select" data-item="${id}" data-drag="item" aria-pressed="${w.selectedItemId === id}" aria-label="${esc(itemName(c, w, id))}を手に取る。${esc(item.frontAlt)}"><span class="side">${n ? '右' : '左'}</span><div aria-hidden="true">${objectArt(c, item, [])}</div><span class="candidate-label">${esc(item.label)}</span><small>${w.selectedItemId === id ? '手に取っています' : 'タップして手に取る'}</small></button>`; }).join('')}</div>`;
}
function availablePins(c, w, item) {
  if (c.rowPins) return (item.rowsAfterUnfold || []).flatMap(row => c.rowPins.filter(pin => pin.after.every(action => observed(w, item.id, action) || w.rowObservations[item.id]?.[row.id]?.includes(action))).map(pin => ({ ...pin, subjectId: row.id, text: `${row.service} ${pin.id === 'depart_stamp' ? row.depart + ' 発' : row.arrive + ' 着'}を物証にする` })));
  return item.pins.filter(pin => pin.after.every(action => observed(w, item.id, action))).map(pin => ({ ...pin, subjectId: item.id, text: pin.label }));
}
function tableView(c, w, item) {
  return `<div class="table-paper"><div class="table-direction">${esc(item.directionAfterUnfold)} ／ 冬の時刻表</div><table class="timetable"><thead><tr><th scope="col">便</th><th scope="col">始発駅 発</th><th scope="col">窓辺駅 着</th></tr></thead><tbody>${item.rowsAfterUnfold.map(row => `<tr><th scope="row">${esc(row.service)}<br><small>${esc(row.origin)}</small></th>${['depart', 'arrive'].map(kind => { const comparison = `compare_${kind}`, checked = w.rowObservations[item.id]?.[row.id]?.includes(comparison); return `<td><button id="time-${row.id}-${kind}" class="time-cell" data-cmd="compare-cell" data-drop="time" data-item="${item.id}" data-row="${row.id}" data-kind="${kind}" aria-pressed="${!!checked}" aria-label="${esc(row.service)}の${kind === 'depart' ? '発車' : '到着'}時刻 ${esc(row[kind])}">${esc(row[kind])}</button><small>${checked ? '照合した欄' : '未照合'}</small></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function inspection(c, w) {
  const item = c.items.find(i => i.id === w.selectedItemId);
  if (!item) return '<div class="inspection"><div class="inspection-placeholder"><div><span class="small-moon" aria-hidden="true">☾</span>どちらかの品を、手に取ってみる。</div></div></div>';
  const obs = w.observations[item.id] || [];
  const physical = c.actions.filter(a => !a.id.startsWith('compare_') && a.id !== 'overlay_drawing');
  const available = availablePins(c, w, item);
  const canOverlay = c.overlay && observed(w, item.id, 'pull_cuff');
  return `<section class="inspection" id="inspection" aria-label="手に取った品の拡大図" data-drop="inspection"><div class="inspection-label">観察窓 ／ ${esc(itemName(c, w, item.id))}</div>${c.rowPins && observed(w, item.id, 'unfold') ? tableView(c, w, item) : `<div class="object-drawing">${objectArt(c, item, obs, { large: true })}</div>`}<div class="physical-controls">${physical.map(a => `<button id="observe-${a.id}" data-cmd="observe" data-action="${a.id}" ${a.requires?.some(r => !obs.includes(r)) ? 'disabled' : ''}>${obs.includes(a.id) ? '✓ ' : ''}${esc(a.tap || a.label)}</button>`).join('')}${canOverlay ? `<button id="overlay-button" data-cmd="observe" data-action="overlay_drawing">${obs.includes('overlay_drawing') ? '✓ ' : ''}透明な届出図を重ねる</button>` : ''}${ui.pending === 'overlay' && canOverlay ? '<button class="red" data-cmd="anchor">親指の付け根に合わせる</button>' : ''}${physical.filter(a => !obs.includes(a.id)).map(a => `<button class="gesture-handle" data-drag="observe" data-action="${a.id}" aria-label="${esc(a.label)}。押すか、${esc(a.gesture)}" data-cmd="observe">↕ ${esc(a.gesture)} <span aria-hidden="true">──</span></button>`).join('')}</div></section>${c.overlay ? `<button class="diagram-source" id="overlay-source" data-cmd="overlay-source" data-drag="overlay" aria-pressed="${ui.pending === 'overlay'}" ${!canOverlay ? 'disabled' : ''}><span aria-hidden="true">${overlayArt()}</span><span>${esc(c.overlay.label)}<br><small>${ui.pending === 'overlay' ? '拡大窓の「親指の付け根に合わせる」を押す' : '薄紙を選んで、親指の付け根へ重ねる'}</small></span></button>` : ''}${c.rowPins && observed(w, item.id, 'unfold') ? `<div class="comparison-sources"><button id="source-depart" data-cmd="source" data-drag="compare" data-kind="depart" aria-pressed="${ui.pending === 'depart'}">乗車印<strong>${esc(c.checks.departureEquals)} 発</strong>選ぶ → 便の発車欄</button><button id="source-arrive" data-cmd="source" data-drag="compare" data-kind="arrive" aria-pressed="${ui.pending === 'arrive'}">手帳 · 窓辺駅ホーム<strong>${esc(c.checks.arrivalAtOrBefore)} まで</strong>選ぶ → 便の到着欄</button></div>${ui.pending === 'depart' || ui.pending === 'arrive' ? `<p class="compare-prompt">同じ紙の、調べたい便の${ui.pending === 'depart' ? '発車' : '到着'}時刻を押してください。</p>` : ''}` : ''}${obs.length ? `<div class="observation-note">${obs.filter(a => item.after[a]).map(a => `<div>${esc(item.after[a])}</div>`).join('')}<div class="micro-note">${esc(data.protagonists[state.playerId].observation)}</div></div>` : ''}${available.length ? `<div class="clue-buttons" aria-label="観察済みの箇所を物証にする">${available.map(pin => { const selected = pinSelected(w, item.id, pin.id, pin.subjectId); return `<button id="pin-${pin.subjectId}-${pin.id}" class="clue-button" data-cmd="pin" data-item="${item.id}" data-clue-id="${pin.id}" data-subject="${pin.subjectId}" aria-pressed="${selected}"><span class="pin-icon" aria-hidden="true">${selected ? '●' : '○'}</span>${esc(pin.text)}${selected ? ' · 留めた' : ''}</button>`; }).join('')}</div>` : ''}`;
}
function evidenceTray(c, w) {
  return `<section class="evidence-tray" aria-label="返却前の確認"><div class="tray-title"><span>届出に添える物証</span><span>${w.pins.length} / ${c.evidenceCount} 点</span></div>${w.pins.length ? `<ul class="evidence-list">${w.pins.map(p => { const item = c.items.find(i => i.id === p.itemId); const clue = (item?.pins || c.rowPins || []).find(cl => cl.id === p.clueId); const row = item?.rowsAfterUnfold?.find(r => r.id === p.subjectId); return `<li>${esc(clue?.label)}${row ? ` · ${esc(row.service)}` : ''}</li>`; }).join('')}</ul>` : '<p class="empty-evidence">調べた箇所を指して、ここに留めます。</p>'}<div class="stamp-row"><div class="desk-tools"><button id="undo" data-cmd="undo" ${!w.undo.length ? 'disabled' : ''}>↶ ひと手戻す</button><button id="hint" data-cmd="hint">ヒント ${w.hintLevel} / ${c.hints.length}</button>${w.placedItemId ? '<button data-cmd="unplace">仮置きを戻す</button>' : ''}</div><button id="stamp" class="stamp" data-cmd="stamp" aria-label="返却印を押して鑑定を確定する">返却印</button></div>${ui.errors.length || ui.message ? `<div class="feedback" role="status">${ui.errors.map(e => `<p>${esc(e.text)}</p>`).join('')}${ui.message ? `<p>${esc(ui.message)}</p>` : ''}</div>` : ''}${w.hintLevel ? `<div class="hint">${c.hints.slice(0, w.hintLevel).map((h, n) => `<p>${n + 1}. ${esc(h)}</p>`).join('')}</div>` : ''}<p class="micro-note">仮置きと物証は、印を押すまで何度でも選び直せます。</p></section>`;
}
function deskScreen() {
  const c = current(), w = work();
  return `<main class="game-layout"><article class="desk paper"><button class="field-return" data-cmd="field">駅に戻る · 鑑定の途中も保存</button>${chapterHeading(c)}${request(c, w)}<p class="observation-pov">${esc(c.pov[state.playerId].enter)}</p>${candidates(c, w)}${inspection(c, w)}${evidenceTray(c, w)}</article>${sidebar()}</main>`;
}
function storyScreen() {
  const p = data.protagonists[state.playerId], c = current();
  if (state.scene === 'intro') return `<main class="story-panel paper center"><div class="eyebrow">${esc(data.station.name)} ／ 終電のあと</div><div class="intro-portrait" aria-hidden="true">${portrait(state.playerId)}</div><h2 tabindex="-1">${esc(p.name)}の、最初の一晩。</h2><p class="story-copy">${esc(p.intro)}</p><button class="primary" data-cmd="begin">駅の床に立つ</button></main>`;
  if (state.scene === 'envelope') return `<main class="story-panel paper center"><div class="eyebrow">第一駅 ／ ${esc(data.station.name)}</div><h2 tabindex="-1">届出が、ひとつ。</h2><div class="envelope"><div class="seal" aria-hidden="true">届</div><p>遺失届　第 ${String(data.station.caseOrder.indexOf(c.id) + 1).padStart(2, '0')} 号</p><p>受付　終電後</p><span class="night-dots" aria-hidden="true">· · ·</span></div><button class="primary" data-cmd="open">届出をひらく</button><p class="micro-note" style="margin-top:16px">品物を調べ、見つけた手がかりを添えて返します。</p></main>`;
  if (state.scene === 'returned') return `<main class="story-panel paper center"><div class="eyebrow">第 ${data.station.caseOrder.indexOf(c.id) + 1} 件 ／ ${esc(c.title)}</div><div style="margin-top:24px"><span class="returned-seal">返却済</span></div><h2 tabindex="-1">${esc(c.claimant.name)}の手へ。</h2><p class="story-copy">${esc(c.pov[state.playerId].returned)}</p><p class="return-quote">${esc(c.closing)}</p><p class="reward-line">発車案内に「${esc(data.destinations.find(d => d.id === c.reward.destinationId).label)}」が戻りました。</p><div class="return-portrait">${npcPortrait({bell:"chiyo",glove:"haru",timetable:"courier"}[c.id],true)}</div><div class="button-row"><button class="primary" data-cmd="field">駅に戻る</button><button data-cmd="postcard">朝の絵葉書をひらく</button></div></main>`;
  return postcardScreen(false);
}
function postcardScreen(notebook) {
  const count = state.postcardStage;
  return `<main class="story-panel postcard-panel paper"><div class="postcard-heading"><div><div class="eyebrow">${notebook ? `${esc(data.protagonists[state.playerId].name)}の手帳` : '今夜の一枚'} ／ 向かい窓駅</div><h2 tabindex="-1">${esc(data.postcard.title)}</h2></div><span class="complete-caption">${count === 3 ? '完成' : `${count} / 3`}</span></div><div class="postcard-print ${notebook ? '' : 'revealing'}" role="img" aria-label="${count === 3 ? '完成した朝の絵葉書。' : 'まだ閉じた区画のある絵葉書。'}${esc(data.postcard.views.filter(v => state.viewIds.includes(v.id)).map(v => v.revealedAlt).join(' '))}">${postcardArt(count)}</div><div class="postcard-captions">${data.postcard.views.map((view, n) => state.viewIds.includes(view.id) ? `<div class="postcard-caption"><small>0${n + 1} ／ ${['窓', '繕いものをする手', 'ホーム'][n]}</small>${esc(view.caption)}<details><summary>絵の情景を読む</summary>${esc(view.revealedAlt)}</details></div>` : `<div class="postcard-caption locked"><small>0${n + 1} ／ まだ届いていない朝</small>次の返却を待つ、白い紙。</div>`).join('')}</div>${count === 3 ? `<p class="ending">${esc(data.protagonists[state.playerId].ending)}</p><p class="reward-line">戻った行先　${data.destinations.filter(d => state.destinationIds.includes(d.id)).map(d => esc(d.label)).join(' ／ ')}</p>` : ''}${notebook ? `<section class="exploration-notes"><h3>いまの目的</h3><p>${esc(objective(rpg))}</p><details><summary>現地で確かめたこと</summary><ul>${rpg.flags.filter(f=>NOTES[f]).map(f=>`<li>${esc(NOTES[f])}</li>`).join("")}</ul></details></section><section class="notebook-records"><h3>今夜の返却簿</h3>${state.returnedIds.length ? data.cases.filter(c => state.returnedIds.includes(c.id)).map(c => `<details><summary>${esc(c.title)} · ${esc(c.claimant.name)} ／ 返却済</summary><p>${esc(c.pov[state.playerId].returned)}</p><p>${esc(c.closing)}</p></details>`).join('') : '<p>まだ、返却の記録はありません。</p>'}</section><div class="button-row"><button class="primary" data-cmd="back">直前の場面にもどる</button><button data-cmd="title">タイトルへ</button></div>` : `<div class="button-row">${count < 3 ? '<button class="primary" data-cmd="next">駅に戻る</button>' : '<button class="primary" data-cmd="notebook">手帳にしまう</button>'}<button data-cmd="field">駅を歩く</button><button data-cmd="title">タイトルへ</button></div>`}</main>`;
}
function dialog() {
  if (!ui.dialog) return '';
  let title, content;
  if (ui.dialog === 'about') { title = '作品について'; content = '<p>忘れ物は、月の駅で<br>制作：ShijimiWORKS</p><p>終電後の駅を歩き、見聞きした手掛かりを持ち帰り、忘れ物を持ち主へ返す探索の物語です。</p><p>全6駅18件＋終章を予定。<br>この版では、第1駅の3件と、第2駅の橋の探索までを試遊できます。</p><p>時間制限・手数制限はありません。ヒントはいつでも無料で読めます。セーブはこの端末・ブラウザーに保存されます。</p>'; }
  else if (ui.dialog === 'settings') { title = '窓口の設定'; content = `<button data-cmd="motion" aria-pressed="${ui.motion}">動きを減らす：${ui.motion ? '入' : '切'}</button><p class="micro-note" style="margin-top:18px">端末の「視差効果を減らす」設定にも対応します。すべての手がかりは、音を出さずに読み取れます。</p><p>操作：品を選ぶ → 届出をタップで仮置き。品を届出へドラッグしても置けます。拡大窓のボタンか取っ手で観察し、物証を留めてから返却印を押します。</p><p>駅では WASD・矢印で歩き、Enter / Spaceで近くを調べます。タッチは左のスティックと右の調査ボタン。画面下の移動支援も同じ道を歩きます。会話と鑑定では歩行が止まり、Tabで操作を選べます。Escで閉じます。</p>`; }
  else { title = `${data.protagonists[ui.player].name}の一晩を遊び直す`; content = `<p>${esc(data.protagonists[ui.player].name)}の勤務札だけを、最初の夜に戻します。もう一人の記録はそのまま残ります。</p><button class="red" data-cmd="reset-confirm">${esc(data.protagonists[ui.player].name)}で新しく始める</button>`; }
  return `<div class="dialog-backdrop"><section class="dialog paper" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><h2 id="dialog-title">${esc(title)}</h2>${content}<div class="button-row"><button data-cmd="close-dialog">閉じる</button></div></section></div>`;
}
function render() {
  world?.destroy(); world = null;
  const focusId = document.activeElement?.id;
  const folded = document.querySelector('.request')?.open === false;
  document.body.classList.toggle('reduce-motion', ui.motion);
  let body = ui.screen === 'title' ? titleScreen() : ui.screen === 'notebook' ? postcardScreen(true) : rpg.mode === 'field' ? fieldScreen() : rpg.mode === 'desk' ? deskScreen() : storyScreen();
  root.innerHTML = `<div class="shell">${header()}${ui.saveError ? `<div class="save-error" role="alert">${esc(ui.saveError)}<br><button data-cmd="reload-record">保存された記録を読み直す</button><small>未保存の操作より、保存済みの勤務札を優先して開き直します。</small></div>` : ''}${body}<footer class="footer"><span>ShijimiWORKS © 2026</span><span>忘れ物は、月の駅で ／ 探索RPG版</span></footer></div>${dialog()}${ui.screen==='game'&&rpg?.mode==='field'?talkScreen():''}`;
  // Stable identifiers keep keyboard focus through small updates and modal closure.
  document.querySelectorAll('[data-cmd]').forEach((el, index) => { if (!el.id) el.id = `control-${el.dataset.cmd}-${index}`; });
  if (state && ui.screen === 'game' && state.scene === 'desk') {
    const c = current(), w = work();
    const tray = document.querySelector('.evidence-tray');
    if (tray) tray.insertAdjacentHTML('afterbegin', `<button id="tray-place" class="report-target ${w.placedItemId ? 'has-item' : ''}" data-cmd="place" data-drop="report" ${!w.selectedItemId ? 'disabled' : ''}>${w.placedItemId ? `仮置き中：${esc(itemName(c, w, w.placedItemId))}` : '選んだ品を届出に仮置きする'}</button>`);
  }
  if (state && ui.screen === 'game' && state.scene === 'desk') {
    document.querySelectorAll('.object-drawing [data-clue]').forEach(el => {
      el.id = `art-pin-${el.dataset.subject}-${el.dataset.clue}`;
      el.setAttribute('aria-pressed', String(pinSelected(work(), work().selectedItemId, el.dataset.clue, el.dataset.subject)));
    });
  }
  if (folded && document.querySelector('.request')) document.querySelector('.request').open = !ui.errors.every(error => !error.fieldId);
  if (ui.dialog) { document.querySelector('.shell')?.setAttribute('inert', ''); document.querySelector('.dialog button')?.focus({ preventScroll: true }); }
  else if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  if(ui.screen==='game' && rpg?.mode==='field') startField();
}
function fieldScreen() {
 const map=MAPS[rpg.position.mapId];
 const rain=rpg.position.mapId==='rain-street';
 const destinations=data.destinations.filter(d=>state.destinationIds.includes(d.id)).map(d=>d.label);
 return `<main class="field-page"><div class="field-heading"><div><span class="eyebrow">${rain?"第二駅 ／ 雨どい通り駅":"第一駅 ／ "+esc(data.station.name)}</span><h2>${esc(map.name)}</h2></div><span class="field-count">${rain?"序盤の探索":"返却 "+state.returnedIds.length+" / 3"}</span></div><p class="field-objective" id="field-objective">${esc(objective(rpg))}</p><div class="field-stage"><canvas id="world" tabindex="0" aria-label="${esc(map.name)}。方向キーまたはWASDで歩く。Enterで近くを調べる。下の移動支援も使えます。"></canvas><div id="asset-status" class="asset-status" role="status">駅の絵を読み込んでいます…</div><div class="field-board" aria-label="発車案内">${destinations.length?destinations.map(x=>`<span>${esc(x)}</span>`).join(''):'行先を待っています'}</div></div><div class="field-controls"><div id="joystick" class="joystick" role="group" aria-label="仮想スティック。中央から進みたい方向へ指を動かす"><span class="stick-knob"></span></div><div class="field-action"><span id="nearby-label" role="status">目印や人の近くへ</span><button id="field-interact" class="primary" data-cmd="interact" disabled>話す・調べる</button><small>WASD / 矢印　Enter / Space</small></div></div><details class="travel-assist"><summary>周辺の人・物へ歩く ／ キーボード・タッチ移動支援</summary><p>対象を選ぶと、通れる道を歩いて近くで止まります。そのあと「話す・調べる」。</p><div class="target-list">${targetsFor(rpg.position.mapId,state.returnedIds).map(t=>`<button data-cmd="walk-to" data-target="${t.id}">${esc(t.name)}へ</button>`).join('')}</div></details>${rain?'<p class="chapter-note">第2駅は橋の探索まで遊べます。傘・折尺・配達帳の鑑定は制作中です。駅へ戻る道は手前の左岸にあります。</p>':state.returnedIds.length===3?'<p class="chapter-note">向かい窓駅の一晩が明けました。一番ホーム右の乗車口から、雨どい通り駅の序盤へ出発できます。</p>':''}</main>`;
}
function talkScreen() {
 if(!ui.talk)return '';
 const talk=ui.talk;
 const cards=[{id:'windows',name:state.playerId==='kiri'?'二つの窓の届出控え':'向かい合う窓の絵',flag:'window-seen'},{id:'hand',name:state.playerId==='kiri'?'左手と薄紙の照合記録':'左手と針穴の絵',flag:'worktable-drawing'},{id:'parcel',name:state.playerId==='kiri'?'乗車印と配達先の控え':'小包と乗車印の絵',flag:'platform-board'}];
 return `<div class="talk-backdrop"><section class="talk-panel paper" role="dialog" aria-modal="true" aria-labelledby="talk-name">${talk.npc?`<div class="talk-portrait">${npcPortrait(talk.npc)}</div>`:''}<div class="talk-content"><span class="eyebrow">${state.playerId==='kiri'?'返却簿に残す':'見たものを、絵にする'}</span><h2 id="talk-name">${esc(talk.name)}</h2><p class="story-copy">${esc(talk.text)}</p>${talk.npc==={bell:'chiyo',glove:'haru',timetable:'courier'}[state.caseId]&&!state.returnedIds.includes(state.caseId)&&!talk.result?`<p class="route-label">${state.playerId==='kiri'?'照会する控えを選ぶ':'観察して描いた絵を見せる'}</p><div class="route-cards">${cards.filter(c=>hasFact(rpg,c.flag)).map(c=>`<button data-cmd="route" data-card="${c.id}">${esc(c.name)}</button>`).join('')||'<p>まだ見せられる観察がありません。現地の目印を調べましょう。</p>'}</div>`:''}<button class="primary" data-cmd="close-talk">駅に戻る</button></div></section></div>`;
}
function startField() {
 const canvas=document.querySelector('#world'); if(!canvas)return;
 world=mountWorld(canvas,{playerId:state.playerId,position:rpg.position,returnedIds:state.returnedIds,paused:!!(ui.talk||ui.dialog),reducedMotion:ui.motion,
  onMove:position=>{rpg.position=position;persist();},
  onDoor:position=>{rpg.position=position;persist();render();announce(`${MAPS[position.mapId].name}に着きました。`);},
  onNearby:target=>{const b=document.querySelector('#field-interact'),l=document.querySelector('#nearby-label');if(b){b.disabled=!target;b.textContent=target?`${target.name} ${target.type==='npc'?'と話す':'を調べる'}`:'話す・調べる';}if(l)l.textContent=target?target.name:'目印や人の近くへ';},
  onDecisionStart:key=>{ui.blockDecision=key;},onInteract:interactTarget,onReady:()=>{const el=document.querySelector('#asset-status');if(el)el.textContent='';},onError:error=>{const el=document.querySelector('#asset-status');if(el){el.textContent=error.message;el.setAttribute('role','alert');}}
 });
 const stick=document.querySelector('#joystick');let pointer=null;
 const move=e=>{const rect=stick.getBoundingClientRect(),x=(e.clientX-rect.left-rect.width/2)/40,y=(e.clientY-rect.top-rect.height/2)/40;world?.setJoystick(x,y);const k=stick.querySelector('.stick-knob'),s=Math.max(1,Math.hypot(x,y));k.style.transform=`translate(${x/s*28}px,${y/s*28}px)`;};
 stick.addEventListener('pointerdown',e=>{if(pointer!==null||ui.talk||ui.dialog)return;pointer=e.pointerId;stick.setPointerCapture(pointer);move(e);});
 stick.addEventListener('pointermove',e=>{if(e.pointerId===pointer)move(e);});
 const stop=e=>{if(e.pointerId!==pointer)return;pointer=null;world?.setJoystick(0,0);stick.querySelector('.stick-knob').style.transform='';};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,stop);
 if(ui.talk){document.querySelector('.shell')?.setAttribute('inert','');document.querySelector('.talk-panel button')?.focus({preventScroll:true});}
}
function returnToField() {
 if(!rpg)return;
 if(['returned','postcard'].includes(state.scene)&&state.returnedIds.length<3)state=reduce(data,state,{type:'next'});
 rpg.mode='field';ui.screen='game';ui.talk=null;ui.errors=[];ui.pending=null;persist();render();window.scrollTo(0,0);document.querySelector('#world')?.focus({preventScroll:true});
}
function showTalk(name,text,npc=null) {ui.talk={name,text,npc};persist();render();announce(text);}
function openAppraisal() {
 if(!canAppraise(rpg))return showTalk('まだ、現地に手掛かりがある',objective(rpg));
 state=reduce(data,state,{type:'open',caseId:state.caseId});rpg.mode='desk';ui.errors=[];ui.pending=null;persist();render();window.scrollTo(0,0);
}
function interactTarget(t) {
 if(ui.talk||ui.dialog||rpg.mode!=='field')return;
 const done=state.returnedIds;
 if(t.id==='journey-rain'){
  if(done.length!==3)return showTalk('朝の列車','この駅の三つの忘れ物を返すと、朝の列車に乗れます。');
  world?.destroy();world=null;rpg.position={mapId:'rain-street',x:230,y:900,direction:'up'};return returnToField();
 }
 if(t.id==='rain-exit'){world?.destroy();world=null;rpg.position={mapId:'platform',x:1310,y:850,direction:'left'};return returnToField();}
 if(t.id==='rain-fumi'){addFact(rpg,'rain-fumi-talk');return showTalk('フミ','「低い橋は、増水の朝には通れないんです」。見回り係は手前の札を指した。「なくした傘の持ち手も、何年も橋の柵に掛けていました」。まず二つの橋の道を確かめよう。','fumi');}
 if(t.id==='rain-nono'){addFact(rpg,'rain-nono-talk');return showTalk('ノノ','「増水の日も、川番さんに朝ごはんを届けました」。ノノは川向こうの小屋を指し、パンの籠を抱え直す。低い橋の札と、歩いて通れる道を結び付けよう。','nono');}
 if(t.id==='rain-yoshi'){addFact(rpg,'rain-yoshi-talk');return showTalk('ヨシ','「毎朝、この柱に水位を写すんです」。ヨシは柱と低い橋を順に示す。ここへ届いたパンの受取印は四時半。どの道から届いたのだろう。','yoshi');}
 if(t.id==='rain-low'){addFact(rpg,'rain-low');return showTalk('低い橋の通行止め札','「午前4時から5時まで 通行止め」。過去の増水の朝に使った札が残っている。橋の入口には柵。川を渡るなら、上流の高い石橋へ回ろう。');}
 if(t.id==='rain-high'){addFact(rpg,'rain-high');return showTalk('高い石橋','足元の石畳は、増水した川面より高い。左にパン屋、右に川番小屋。低い橋を使わずに、二つの岸を行き来できる。'+(state.playerId==='kiri'?'キリは配達経路の控えに道を記した。':'アサは両岸をつなぐ橋を絵札に描いた。'));}
 if(t.id==='rain-level'){addFact(rpg,'rain-level');return showTalk('川番小屋の水位印','柱に増水した朝の線が残る。低い橋の閉鎖は四時から五時、パンの受取りは四時半。歩いてきた高い橋なら、その時刻にも小屋へ届けられる。記録は手帳に残した。');}
 if(t.id==='chiyo'){
  if(done.includes('bell'))return showTalk('チヨ',data.cases[0].closing,'chiyo');
  addFact(rpg,'chiyo-talk');return showTalk('チヨ',data.cases[0].claim+' 窓辺から向かいの家が見えるでしょう。','chiyo');
 }
 if(t.id==='haru'){
  if(!done.includes('bell'))return showTalk('ハル','窓辺のチヨが、何かを探している。ハルは長椅子の向こうへ視線を向けた。','haru');
  if(done.includes('glove'))return showTalk('ハル',data.cases[1].closing,'haru');
  addFact(rpg,'haru-talk');return showTalk('ハル',data.cases[1].claim+' 窓の明かりと針仕事台の薄紙を見てください。','haru');
 }
 if(t.id==='courier'){
  if(!done.includes('glove'))return showTalk('配達員','東待合室のお客さんを先にお願いします。配達員は古い手帳を閉じ、小包を抱え直した。','courier');
  if(done.includes('timetable'))return showTalk('配達員',data.cases[2].closing,'courier');
  addFact(rpg,'courier-talk');return showTalk('配達員',data.cases[2].claim+' 連絡路に発車印の控え、左の時計の下に昔の掲示があります。','courier');
 }
 if(t.id==='window'){
  addFact(rpg,'window-seen');
  if(hasFact(rpg,'haru-talk')){addFact(rpg,'window-seam');return showTalk('窓の光','長椅子の右端まで回り込んだ。窓から差す光に手をかざすと、掌と親指の向きが分かる。縫い目の位置を写し、針仕事台の薄紙と見比べよう。');}
  return showTalk('向かい合う窓','この足場からだけ、二軒の窓が一つの枠に収まる。窓枠に小さな擦り傷。'+(state.playerId==='kiri'?'キリは届出控えの窓の位置に印を付けた。':'アサは向かい合う窓を絵札に描いた。')+' チヨに見せてみよう。');
 }
 if(t.id==='shelf'){
  if(done.includes('bell'))return showTalk('預かり棚','鈴のあった欄に、チヨの受取印が残っている。');
  if(!hasFact(rpg,'bell-route'))return showTalk('預かり棚','受付日と房の特徴がまだ分からない。チヨに現地の窓を確かめてもらおう。');
  addFact(rpg,'bell-collected');return showTalk('預かり棚','同じ受付日、同じ房の鈴が二つ。見た目だけでは分からない。左の受付机で、手に取って裏返そう。');
 }
 if(t.id==='desk')return state.caseId==='bell' ? openAppraisal() : showTalk('受付机',state.returnedIds.length===3?'返却簿には三つの受取印。朝の葉書は手帳から見返せます。':state.caseId==='glove'?'手袋は東待合室の針仕事台で、窓の光と薄紙を合わせて調べられます。':'冬の時刻表は一番ホーム、左の柱時計の下の掲示板で調べられます。');
 if(t.id==='worktable'){
  if(!hasFact(rpg,'haru-talk'))return showTalk('針仕事台','窓辺に薄紙が置いてある。まず持ち主のハルに話を聞こう。');
  if(canAppraise(rpg,'glove')&&state.caseId==='glove')return openAppraisal();
  addFact(rpg,'worktable-drawing');return showTalk('薄紙の図','親指の付け根に基点がある。針穴を薄紙へ写した。窓の光で確かめた手の向きと合わせて、ハルに見せよう。');
 }
 if(t.id==='depart-stamp'){
  if(!hasFact(rpg,'courier-talk'))return showTalk('発車印の控え','配達に使った控えが綴じてある。持ち主はホームの配達員。');
  addFact(rpg,'depart-stamp');return showTalk('乗車印の控え',NOTES['depart-stamp']);
 }
 if(t.id==='timetable'){
  if(!hasFact(rpg,'courier-talk'))return showTalk('時刻掲示','昔の冬の時刻表。いまの柱時計の時刻とは別の記録。配達員に話を聞こう。');
  if(canAppraise(rpg,'timetable')&&state.caseId==='timetable')return openAppraisal();
  addFact(rpg,'platform-board');return showTalk('冬の掲示',NOTES['platform-board']+' 配達員に乗車印と行先を確かめよう。');
 }
 if(t.id==='board')return showTalk('発車案内',data.destinations.filter(d=>state.destinationIds.includes(d.id)).map(d=>d.label).join(' ／ ')||'行先の文字はまだ眠っている。品物が持ち主へ戻るたび、一行ずつ灯る。');
}
function start(reset = false) {
  if (!ui.player) return;
  if (!reset && ui.slots[ui.player].error && !ui.slots[ui.player].state) { ui.dialog = 'restart'; render(); return; }
  rpg = !reset && ui.slots[ui.player].state ? structuredClone(ui.slots[ui.player].state) : createRpgState(data, ui.player);
  if (reset && ui.slots[ui.player].state) {rpg.revision = ui.slots[ui.player].state.revision;rpg.writeId=ui.slots[ui.player].state.writeId;}
  ui.replaceInvalid=reset;
  state = rpg.appraisal;
  ui.screen = 'game'; ui.dialog = null; ui.talk = null; ui.errors = []; ui.message = ''; ui.pending = null;
  persist(); render(); window.scrollTo(0, 0); document.querySelector('main h2')?.focus({ preventScroll: true });
}
function perform(cmd, element) {
  const d = element.dataset;
  if(cmd==='reload-record'){location.reload();return;}
  if (cmd==='walk-to') { world?.walkTo(d.target); return; }
  if (cmd==='interact') { world?.interact(); return; }
  if (cmd==='close-talk') { ui.talk=null; render(); document.querySelector('#world')?.focus({preventScroll:true}); return; }
  if (cmd==='route') { const result=routeClue(rpg,ui.talk.npc,d.card);ui.talk.text=result.text;ui.talk.result=true;persist();render();return; }
  if (cmd==='field') { return returnToField(); }
  if (cmd === 'choose') { ui.player = d.player; render(); return; }
  if (cmd === 'start') return start();
  if (cmd === 'reset-confirm') return start(true);
  if (['about', 'settings', 'restart'].includes(cmd)) { ui.dialog = cmd; render(); return; }
  if (cmd === 'close-dialog') { ui.dialog = null; render(); document.getElementById(ui.dialogTrigger)?.focus({ preventScroll: true }); return; }
  if (cmd === 'motion') { ui.motion = !ui.motion; try { storage.setItem('moon-station:motion', JSON.stringify(ui.motion)); } catch { ui.saveError = '設定を保存できません。この画面では設定が反映されています。'; } render(); return; }
  if (cmd === 'title') { world?.destroy(); world = null; refreshSlots(); ui.screen = 'title'; ui.pending = null; ui.errors = []; ui.message = ''; render(); window.scrollTo(0, 0); return; }
  if (!state) return;
  if (cmd === 'notebook') { ui.screen = 'notebook'; render(); window.scrollTo(0, 0); document.querySelector('main h2')?.focus({ preventScroll: true }); return; }
  if (cmd === 'back') { ui.screen = 'game'; render(); window.scrollTo(0, 0); document.querySelector('main h2')?.focus({ preventScroll: true }); return; }
  if (cmd === 'begin') { state=reduce(data,state,{type:'scene',scene:'envelope'});return returnToField(); }
  if (cmd === 'open') return dispatch({ type: 'open', caseId: state.caseId }, { top: true });
  if (cmd === 'postcard') return dispatch({ type: 'scene', scene: 'postcard' }, { top: true });
  if (cmd === 'next') return returnToField();
  if (state.scene !== 'desk') return;
  const w = work(), c = current(), itemId = w.selectedItemId;
  if (cmd === 'stamp') { const result = evaluate(data, state); ui.errors = result.errors || []; ui.message = ''; if (result.ok) { ui.pending = null; dispatch({ type: 'stamp' }, { top: true, say: '品物を返却しました。朝の絵葉書がひとつ開きました。' }); } else { render(); announce(ui.errors.map(e => e.text).join(' ')); document.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'instant' }); } return; }
  ui.errors = []; ui.message = '';
  if (cmd === 'select') { ui.pending = null; return dispatch({ type: 'select', itemId: d.item }, { say: `${itemName(c, w, d.item)}を手に取りました。` }); }
  if (cmd === 'place') { if (itemId) dispatch({ type: 'place', itemId }, { say: '届出に仮置きしました。返却印はまだ押されていません。' }); return; }
  if (cmd === 'unplace' || cmd === 'undo' || cmd === 'hint') return dispatch({ type: cmd }, { say: cmd === 'hint' ? c.hints[Math.min(w.hintLevel, c.hints.length - 1)] : cmd === 'undo' ? '仮置き・物証をひと手戻しました。' : '仮置きした品を戻しました。' });
  if (cmd === 'observe' || cmd === 'anchor') { const actionId = cmd === 'anchor' ? 'overlay_drawing' : d.action; ui.pending = null; return dispatch({ type: 'observe', itemId, actionId }, { say: c.items.find(i => i.id === itemId)?.after[actionId] || '品を調べました。' }); }
  if (cmd === 'pin') return dispatch({ type: 'pin', itemId: d.item || itemId, clueId: d.clueId || d.clue, subjectId: d.subject }, { say: '物証のピンを更新しました。' });
  if (cmd === 'overlay-source') { ui.pending = 'overlay'; render(); announce('拡大窓の親指の付け根に合わせるボタンを押してください。'); return; }
  if (cmd === 'source') { ui.pending = d.kind; render(); announce(`調べたい便の${d.kind === 'depart' ? '発車' : '到着'}時刻を押してください。`); return; }
  if (cmd === 'compare-cell') {
    if (ui.pending !== d.kind) { ui.message = `${d.kind === 'depart' ? '乗車印' : '手帳'}を先に選び、もう一度この時刻を押すと照合できます。`; render(); announce(ui.message); return; }
    ui.pending = null;
    dispatch({ type: 'observe', itemId: d.item, actionId: `compare_${d.kind}`, subjectId: d.row }, { say: 'この便の欄を照合しました。物証にする場合は、下のボタンで留めてください。' });
  }
}

let suppressClickUntil = 0;
root.addEventListener('click', event => {
  if (Date.now() < suppressClickUntil) return;
  const command = event.target.closest('[data-cmd]');
  if (command && !command.disabled) { if (['settings', 'about', 'restart'].includes(command.dataset.cmd)) ui.dialogTrigger = command.id; perform(command.dataset.cmd, command); }
  else { const clue = event.target.closest('[data-clue]'); if (clue) perform('pin', clue); }
});
root.addEventListener('keydown', event => {
  const clue = event.target.closest('[data-clue]');
  if (clue && ['Enter', ' '].includes(event.key)) { event.preventDefault(); perform('pin', clue); }
});
document.addEventListener('keydown', event => {
  if((event.key==='Enter'||event.key===' ')&&(ui.blockDecision||(event.repeat&&(ui.talk||ui.dialog)))){event.preventDefault();event.stopPropagation();return;}
  if(ui.talk){
    if(event.key==='Escape'&&!event.repeat){event.preventDefault();ui.talk=null;render();document.querySelector('#world')?.focus({preventScroll:true});return;}
    if(event.key==='Tab'){const buttons=[...document.querySelectorAll('.talk-panel button')],first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
    return;
  }
  if(!ui.dialog&&event.key==='Escape'&&!event.repeat&&ui.screen==='game'&&rpg?.mode==='desk'){event.preventDefault();returnToField();return;}
  if (!ui.dialog) return;
  if (event.key === 'Escape') { ui.dialog = null; render(); document.getElementById(ui.dialogTrigger)?.focus({ preventScroll: true }); }
  if (event.key === 'Tab') { const focusable = [...document.querySelectorAll('.dialog button')]; const first = focusable[0], last = focusable.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }
});
document.addEventListener('keyup',event=>{if(ui.blockDecision===event.key.toLowerCase()){event.preventDefault();ui.blockDecision=null;}});
window.addEventListener?.('blur',()=>{ui.blockDecision=null;});
let drag = null;
root.addEventListener('pointerdown', event => {
  const handle = event.target.closest('[data-drag]');
  if (!handle || handle.disabled || event.button !== 0) return;
  drag = { handle, kind: handle.dataset.drag, x: event.clientX, y: event.clientY, active: false, pointerId: event.pointerId };
  handle.setPointerCapture(event.pointerId);
});
root.addEventListener('pointermove', event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 12) { drag.active = true; drag.handle.classList.add('dragging'); }
  if (!drag.active) return;
  document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop]');
  if (target) target.classList.add('drop-hover');
});
root.addEventListener('pointerup', event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const info = drag; drag = null;
  info.handle.classList.remove('dragging');
  document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
  if (!info.active || !state || state.scene !== 'desk') return;
  suppressClickUntil = Date.now() + 250;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop]');
  ui.errors = []; ui.message = '';
  if (info.kind === 'item' && target?.dataset.drop === 'report') { ui.pending = null; state = reduce(data, state, { type: 'select', itemId: info.handle.dataset.item }); dispatch({ type: 'place', itemId: info.handle.dataset.item }, { say: '品を届出に仮置きしました。' }); document.getElementById(`item-${info.handle.dataset.item}`)?.focus({ preventScroll: true }); }
  if (info.kind === 'compare' && target?.dataset.drop === 'time' && target.dataset.kind === info.handle.dataset.kind) { ui.pending = null; dispatch({ type: 'observe', itemId: target.dataset.item, actionId: `compare_${target.dataset.kind}`, subjectId: target.dataset.row }, { say: 'この便の時刻と照合しました。下の物証ボタンで留められます。' }); }
  if (info.kind === 'overlay' && target?.dataset.drop === 'inspection') { ui.pending = null; dispatch({ type: 'observe', itemId: work().selectedItemId, actionId: 'overlay_drawing' }, { say: '親指の付け根に透明な図を重ねました。' }); }
  if (info.kind === 'observe') { const id = info.handle.dataset.action; const dx = event.clientX - info.x, dy = event.clientY - info.y; if (id === 'flip' && dy < -18 || id === 'pull_cuff' && dy > 18 || id === 'unfold' && Math.abs(dx) > 18) dispatch({ type: 'observe', itemId: work().selectedItemId, actionId: id }, { say: current().items.find(i => i.id === work().selectedItemId).after[id] }); }
});
root.addEventListener('pointercancel', () => { drag?.handle.classList.remove('dragging'); drag = null; document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover')); });

try {
  const response = await fetch('/data/station01.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  data = await response.json();
  await preloadPortraits();
  try { ui.motion = JSON.parse(storage.getItem('moon-station:motion') || 'false') === true; } catch { /* Save failures are displayed by the slot loader or the next write. */ }
  refreshSlots(); render();
} catch (error) {
  root.innerHTML = `<main class="loading"><h1>駅の灯りをともせませんでした。</h1><p>開発サーバーを起動し直して、このページを再読み込みしてください。</p><p>${esc(error.message)}</p><button onclick="location.reload()">再読み込み</button></main>`;
  console.error(error);
}

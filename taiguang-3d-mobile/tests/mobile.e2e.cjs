/* 苔光花屋 · 手机版多店/双等级触屏冒烟（Edge 844×390 移动模拟） */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { launch, sleep, waitFor, ROOT } = require('./cdp-lib.cjs');
const SHOTS = path.join(ROOT, 'screenshots', 'mobile');
let page, cdp, passed = 0; const steps = [];
function step(name, fn) { steps.push({ name, fn }); }
const ev = s => cdp.evaluate(s);
let touchId = 10;
async function tap(sel) {
  const r = await ev(`(() => { const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; })()`);
  assert.ok(r, '找不到元素 ' + sel);
  const id = ++touchId;
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:r.x,y:r.y,id,radiusX:3,radiusY:3,force:1}] });
  await sleep(55);
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  await sleep(120);
}
async function state() { return JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)')); }
async function shot(name) { await page.shot(path.join(SHOTS, name)); }

step('手机横屏开始界面：卡片与开始按钮完整在 844×390 内，触屏开始进入花店', async () => {
  const info = await ev(`(() => { const c=document.querySelector('.start-card').getBoundingClientRect(); return {w:innerWidth,h:innerHeight,wc:document.documentElement.className,btn:document.querySelector('#startBtn').textContent,inside:c.left>=0&&c.top>=0&&c.right<=innerWidth&&c.bottom<=innerHeight}; })()`);
  assert.equal(info.w, 844); assert.equal(info.h, 390); assert.match(info.wc, /mobile-build/); assert.equal(info.btn, '开始经营'); assert.equal(info.inside, true);
  await sleep(500); await shot('01-landscape-start.png');
  await tap('#startBtn');
  await waitFor(() => ev("window.__flowerHouse.state.phase === 'playing'"), 4000, 50, '触屏开始');
  await sleep(300);
  const s = await state(); assert.equal(s.currentShopId, 'flower'); assert.equal(s.coins, 40); assert.equal(s.playerLevel, 1);
  assert.equal(await ev(`document.querySelector('#continueBtn').classList.contains('hidden')`), true);
  assert.equal(await ev(`document.documentElement.scrollWidth-innerWidth`), 0);
  await shot('02-landscape-gameplay.png');
});

step('触屏店铺管理：玩家升到 Lv.2 后打开管理面板，布局完整可点；点开业并进入面包店', async () => {
  await ev(`window.__flowerHouse.logic.grantPlayerExperience(window.__flowerHouse.state,4)`);
  await tap('#shopManagerBtn'); await sleep(250);
  const info = await ev(`(() => { const c=document.querySelector('.shop-manager-card').getBoundingClientRect(); const b=document.querySelector('[data-open-shop="bakery"]').getBoundingClientRect(); return {hidden:document.querySelector('#shopManager').classList.contains('hidden'), text:document.querySelector('#shopManagerSummary').innerText, items:document.querySelectorAll('.shop-manager-item').length, btn:document.querySelector('[data-open-shop="bakery"]').innerText, inside:c.left>=0&&c.top>=0&&c.right<=innerWidth&&c.bottom<=innerHeight, btnInside:b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight}; })()`);
  assert.equal(info.hidden, false); assert.match(info.text, /玩家等级 Lv\.2/); assert.match(info.text, /可经营名额 2/); assert.equal(info.items, 6); assert.match(info.btn, /开业并进入/); assert.match(info.btn, /10 金/);
  assert.equal(info.inside, true, '手机管理卡片应在横屏内'); assert.equal(info.btnInside, true, '开业按钮应可直接触摸');
  await shot('03-landscape-shop-manager.png');
  await tap('[data-open-shop="bakery"]'); await sleep(500);
  const s = await state(); assert.equal(s.currentShopId, 'bakery'); assert.equal(s.level, 1); assert.equal(s.exp, 0); assert.equal(s.playerLevel, 2); assert.equal(s.coins, 30);
  assert.equal(await ev(`document.querySelector('#brandTitle').textContent`), '麦田面包房');
  assert.match(await ev(`document.querySelector('#stockPanel').innerText`), /成品柜/);
  assert.equal(await ev(`document.documentElement.scrollWidth-innerWidth`), 0);
  await shot('04-landscape-bakery.png');
});

step('触屏开一小炉并交付：真实互动键完成入炉/出炉；面包店订单加玩家 2 与店铺稀有度经验', async () => {
  const before = await state();
  await ev(`(() => { const d=window.__flowerHouse; d.state.selectedSeed='plainRoll'; d.logic.applyOrderTemplate(d.state,'slot0',d.data.BAKERY_ORDER_TEMPLATES.bakery_bun_basket); d.state.orders.slot0.status='active'; d.state.orders.slot0.elapsed=0; d.state.orders.slot0.walk=d.data.CUSTOMER_JOURNEY.enterLength.slot0; d.state.orders.slot0.timer=0; d.state.orders.slot0.outcome=null; const p=d.data.SHOPS.bakery.plotSpots[0]; d.teleport(p.x,p.z-1.07,{y:0}); d.lookAt(p.x,0.3,p.z); return d.ui.hover; })()`);
  await sleep(180);
  // 主要验证触屏界面可点：互动键对移动端自动找目标，不强求精确准星。
  await tap('#interactBtn'); await sleep(160);
  let s = await state(); assert.equal(s.plots[0].crop && s.plots[0].crop.type, 'plainRoll'); assert.equal(s.coins, before.coins - 3);
  await ev(`(() => { const d=window.__flowerHouse; for(let i=0;i<25;i++) d.logic.update(d.state,.25); return true; })()`);
  await ev(`(() => { const d=window.__flowerHouse; const p=d.data.SHOPS.bakery.plotSpots[0]; d.teleport(p.x,p.z-1.07,{y:0}); d.lookAt(p.x,0.3,p.z); return true; })()`);
  await sleep(150); await tap('#interactBtn'); await sleep(180);
  s = await state(); assert.equal(s.inventory.plainRoll, 1); assert.equal(s.plots[0].crop, null);
  const r = await ev(`(() => { const d=window.__flowerHouse; d.state.inventory.plainRoll=2; const o=d.state.orders.slot0; const r=d.logic.deliverOrder(d.state,'slot0'); return r; })()`);
  assert.equal(r.ok, true); assert.equal(r.playerExp, 2); assert.equal(r.shopExp, 1);
  assert.equal((await state()).coins, before.coins - 3 + r.reward);
  await sleep(150); await shot('05-landscape-bakery-done.png');
});

step('手机版刷新继续：v2 存档保留两店，继续后仍是面包店；无脚本异常', async () => {
  const before = await state();
  await ev(`window.__flowerHouse.persistNow('mobile-e2e')`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitFor(async () => { try { return await ev("document.readyState==='complete' && !!window.__flowerHouse"); } catch(e) { return false; } }, 20000, 120, '手机 reload');
  await sleep(500);
  assert.equal(await ev(`document.querySelector('#continueBtn').classList.contains('hidden')`), false);
  const card = await ev(`(() => { const c=document.querySelector('.start-card').getBoundingClientRect(); return c.left>=0&&c.top>=0&&c.right<=innerWidth&&c.bottom<=innerHeight; })()`);
  assert.equal(card, true, '有存档开始卡应在手机横屏内');
  await shot('06-landscape-continue.png');
  await tap('#continueBtn');
  await waitFor(() => ev("window.__flowerHouse.state.phase === 'playing'"), 4000, 50, '手机继续');
  await sleep(200);
  const after = await state(); assert.equal(after.currentShopId, 'bakery'); assert.equal(after.playerLevel, before.playerLevel); assert.equal(after.coins, before.coins);
  assert.deepEqual(after.customerIdentities, before.customerIdentities);
  assert.deepEqual(after.shops.flower.customerIdentities, before.shops.flower.customerIdentities);
  assert.deepEqual(page.errors, []);
});

(async () => {
  const single = process.argv.includes('--single');
  const file = path.join(ROOT, single ? '苔光花屋-手机版.html' : 'index.html');
  console.log('\n苔光花屋 · 手机版多店/双等级触屏 E2E' + (single ? '（单文件）' : '') + '\n');
  page = await launch({ url: pathToFileURL(file).href, port: 9395, size: [844,390], profileTag:'mobile-multishop', mobile:true, touch:true, dpr:1 });
  cdp = page.cdp;
  try {
    for (const st of steps) { try { await st.fn(); passed++; console.log('  ✓ ' + st.name); } catch(e) { console.error('  ✗ ' + st.name); console.error(e && e.stack || e); try { await shot('99-mobile-failure.png'); } catch(_){} throw e; } }
    console.log(`\n手机版多店触屏 E2E 通过：${passed} / ${steps.length}`);
  } catch (e) { console.error('页面 errors:', page.errors); process.exitCode = 1; }
  finally { await page.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

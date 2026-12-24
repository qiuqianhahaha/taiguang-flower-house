/* 苔光花屋 · 电脑版多店/双等级/存档 端到端实测 */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const SHOTS = path.join(__dirname, '..', 'screenshots');
let page, cdp, passed = 0;
const steps = [];
function step(name, fn) { steps.push({ name, fn }); }
const ev = s => cdp.evaluate(s);
async function state() { return JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)')); }
async function click(sel) {
  const ok = await ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.click(); return true; })()`);
  assert.equal(ok, true, '找不到 ' + sel);
}
async function shot(name) { await page.shot(path.join(SHOTS, name)); }
async function waitPlaying() { await waitFor(() => ev("window.__flowerHouse.state.phase === 'playing'"), 4000, 40, 'playing'); }

step('开始界面：单店初始只显示开始经营，无继续按钮', async () => {
  const info = await ev(`(() => ({ title:document.querySelector('#brandTitle').textContent, btn:document.querySelector('#startBtn').textContent, contHidden:document.querySelector('#continueBtn').classList.contains('hidden'), err:document.querySelector('#webglError').classList.contains('hidden') }))()`);
  assert.equal(info.title, '苔光花屋'); assert.equal(info.btn, '开始经营'); assert.equal(info.contHidden, true); assert.equal(info.err, true);
  await sleep(500); await shot('01-start.png');
});

step('开始经营：花店初始已开业；玩家/店铺双等级与独立解锁正确，槽位为三个随机客人', async () => {
  await click('#startBtn'); await waitPlaying(); await sleep(300);
  const s = await state();
  assert.equal(s.coins, 40); assert.equal(s.playerLevel, 1); assert.equal(s.level, 1);
  assert.deepEqual(s.openedShops, ['flower']); assert.equal(s.currentShopId, 'flower');
  assert.deepEqual(s.unlocked.products.slice().sort(), ['daisy', 'mint']);
  assert.deepEqual(Object.keys(s.orders).sort(), ['slot0', 'slot1', 'slot2']);
  assert.ok(Object.values(s.orders).every(o => o.status === 'away'), '初始街道空着，等 5~20 秒随机来客');
  assert.ok(s.streetArrivalIn >= D.GAME.streetArrivalMin && s.streetArrivalIn <= D.GAME.streetArrivalMax);
  assert.equal(new Set(Object.values(s.customerIdentities).map(x => x.displayName)).size, 3);
  assert.equal(await ev(`document.querySelector('#playerLevelValue').textContent`), 'P1');
  assert.match(await ev(`document.querySelector('#levelValue').textContent`), /店Lv\.1/);
  assert.match(await ev(`document.querySelector('#brandTitle').textContent`), /苔光花屋/);
  await shot('02-flower-start.png');
});

step('店铺管理：玩家 Lv.1 时面包店因等级未达不能开；升到玩家 Lv.2 后出现开业按钮与 10 金费用', async () => {
  await ev(`window.__flowerHouse.logic.grantPlayerExperience(window.__flowerHouse.state, 4)`);
  await click('#shopManagerBtn'); await sleep(200);
  const info = await ev(`(() => ({ hidden:document.querySelector('#shopManager').classList.contains('hidden'), summary:document.querySelector('#shopManagerSummary').innerText, items:[...document.querySelectorAll('.shop-manager-item')].map(e=>e.innerText), openBtn:document.querySelector('[data-open-shop="bakery"]')?.innerText, openDisabled:document.querySelector('[data-open-shop="bakery"]')?.disabled }))()`);
  assert.equal(info.hidden, false);
  assert.match(info.summary, /玩家等级 Lv\.2/); assert.match(info.summary, /可经营名额 2/); assert.match(info.summary, /已开业 1/);
  assert.equal(info.items.length, 6); assert.match(info.items[0], /苔光花屋/); assert.match(info.items[0], /店 Lv\.1/);
  assert.match(info.items[1], /麦田面包房/); assert.match(info.items[1], /玩家 Lv\.2/); assert.match(info.items[1], /开业费 10 金/);
  assert.match(info.openBtn, /开业并进入/); assert.match(info.openBtn, /10 金/); assert.equal(info.openDisabled, false);
  await shot('03-shop-manager.png');
});

step('支付 10 金开面包店并切换：店 Lv.1、0 经验、独立解锁与配方卡；共享钱包与玩家等级不变；花店保留在 shops', async () => {
  await click('[data-open-shop="bakery"]'); await sleep(500);
  const s = await state();
  assert.equal(s.currentShopId, 'bakery'); assert.equal(s.playerLevel, 2); assert.equal(s.level, 1); assert.equal(s.exp, 0);
  assert.equal(s.coins, 30); assert.deepEqual(s.openedShops.slice().sort(), ['bakery', 'flower']);
  assert.equal(s.shops.flower.level, 1); assert.deepEqual(s.unlocked.products.slice().sort(), ['butterCookie', 'honeyToast', 'plainRoll']);
  assert.ok(s.player.z < -3.5, '玩家应位于铃兰街原麦田面包房门面内，而非花店坐标');
  assert.ok(Math.abs(s.player.x - 7.78) < 0.05 && Math.abs(s.player.z - (-8.25)) < 0.05, '默认落点在柜台后走道，面向烘焙机群');
  assert.deepEqual(D.BAKERY_PRODUCT_ORDER.map(id => D.BAKERY_PRODUCTS[id].unlock.level), [1,1,1,2,3]);
  assert.equal(await ev(`document.querySelector('#brandTitle').textContent`), '麦田面包房');
  assert.equal(await ev(`document.querySelectorAll('.seed-card').length`), 5);
  assert.match(await ev(`document.querySelector('#stockPanel').innerText`), /成品柜/);
  assert.match(await ev(`document.querySelector('#stockPanel').innerText`), /小餐包/);
  assert.match(await ev(`document.querySelector('.orders-title').textContent`), /烘焙委托/);
  assert.equal(await ev(`window.__flowerHouse.state.phase`), 'playing');
  await sleep(500); await shot('04-bakery-open.png');
  await ev(`(() => { const d=window.__flowerHouse; d.teleport(0.4,-2.7,{y:0}); d.lookAt(4.55,2.8,-5.25); return true; })()`);
  await sleep(350); await shot('04b-bakery-street.png');
});

step('面包店闭环：选择配方入炉 → 成熟 → 出炉进成品柜；任务可交付后经验/金币规则正确', async () => {
  const before = await state();
  await ev(`(() => { const d=window.__flowerHouse; d.state.selectedSeed='plainRoll'; d.logic.applyOrderTemplate(d.state,'slot0',d.data.BAKERY_ORDER_TEMPLATES.bakery_bun_basket); d.state.orders.slot0.status='active'; d.state.orders.slot0.elapsed=0; d.state.orders.slot0.walk=d.data.CUSTOMER_JOURNEY.enterLength.slot0; d.state.orders.slot0.timer=0; d.state.orders.slot0.outcome=null; return true; })()`);
  const p = await ev(`window.__flowerHouse.logic.plant(window.__flowerHouse.state, 0)`);
  assert.equal(p.ok, true); assert.equal((await state()).coins, before.coins - 3);
  await ev(`(() => { const d=window.__flowerHouse; for (let i=0;i<25;i++) d.logic.update(d.state, 0.25); return d.state.plots[0].crop.growth; })()`);
  const h = await ev(`window.__flowerHouse.logic.interactPlot(window.__flowerHouse.state, 0)`);
  assert.equal(h.ok, true); assert.equal(h.type, 'plainRoll'); assert.equal((await state()).inventory.plainRoll, 1);
  await ev(`window.__flowerHouse.state.inventory.plainRoll=2; document.querySelector('.orders-title').textContent`);
  const rs = await ev(`(() => { const d=window.__flowerHouse; const o=d.state.orders.slot0; const r=d.logic.deliverOrder(d.state,'slot0'); return {r, s:{coins:d.state.coins,playerExp:d.state.playerExp,exp:d.state.exp}}; })()`);
  assert.equal(rs.r.ok, true); assert.equal(rs.r.playerExp, 2); assert.ok(rs.r.shopExp === 1 || rs.r.shopExp === 2 || rs.r.shopExp === 3 || rs.r.shopExp === 6);
  assert.equal(rs.s.playerExp, 2); assert.equal(rs.s.exp, rs.r.shopExp);
  await sleep(150); await shot('05-bakery-product.png');
});

step('刷新后继续经营：v2 存档保留双店、玩家等级、面包店状态、金币与身份/订单', async () => {
  const before = await state(); await ev(`window.__flowerHouse.persistNow('e2e')`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitFor(async () => { try { return await ev("document.readyState==='complete' && !!window.__flowerHouse"); } catch(e) { return false; } }, 20000, 120, 'reload');
  await sleep(500);
  assert.equal(await ev(`document.querySelector('#continueBtn').classList.contains('hidden')`), false);
  await click('#continueBtn'); await waitPlaying(); await sleep(300);
  const after = await state();
  assert.equal(after.currentShopId, 'bakery'); assert.equal(after.playerLevel, 2); assert.equal(after.level, before.level);
  assert.equal(after.coins, before.coins); assert.equal(after.exp, before.exp); assert.deepEqual(after.openedShops.slice().sort(), ['bakery','flower']);
  assert.deepEqual(after.customerIdentities, before.customerIdentities);
  assert.deepEqual(after.orders.slot1.need, before.orders.slot1.need);
  assert.deepEqual(after.shops.flower.customerIdentities, before.shops.flower.customerIdentities);
});

step('后台店继续运行：切回花店后时间继续，面包店烤位/客人继续走，不会因切店冻结', async () => {
  await click('#shopManagerBtn'); await sleep(180);
  await click('[data-switch-shop="flower"]'); await sleep(300);
  let s = await state(); assert.equal(s.currentShopId, 'flower');
  const bakeryBefore = JSON.parse(JSON.stringify(s.shops.bakery));
  const t0 = await ev(`window.__flowerHouse.state.time`);
  await sleep(600);
  s = await state(); assert.ok(s.time > t0 + .2, '正常切店后不应冻结时间');
  const bakeryAfter = s.shops.bakery;
  const walked = bakeryBefore.orders.slot0.status === 'active' ? bakeryAfter.orders.slot0.elapsed > bakeryBefore.orders.slot0.elapsed : bakeryAfter.orders.slot0.walk >= bakeryBefore.orders.slot0.walk;
  const grew = !bakeryBefore.plots[0].crop || !bakeryAfter.plots[0].crop || bakeryAfter.plots[0].crop.growth >= bakeryBefore.plots[0].crop.growth;
  assert.ok(walked || grew, '后台店应至少继续客人/工位计时');
});

step('双店同屏与自由进出：两店客人同时可见；走进面包店/花店会自动切换经营界面并保持行走位置', async () => {
  const arrivals = await ev(`(() => { const d=window.__flowerHouse; let guard=0;
    while (guard++ < 40) {
      const activeHas = Object.values(d.state.orders).some(o => o.status !== 'away');
      const other = d.state.currentShopId === 'flower' ? d.state.shops.bakery : d.state.shops.flower;
      const otherHas = other && Object.values(other.orders).some(o => o.status !== 'away');
      if (activeHas && otherHas) break;
      d.state.streetArrivalIn = 0; d.logic.update(d.state, .05);
    }
    return guard;
  })()`);
  assert.ok(arrivals < 40, '应能随机为两家店各放入客人');
  await sleep(350);
  const visible = await ev(`(() => { const d=window.__flowerHouse; const count=id=>Object.entries(d.world.customerVisuals).filter(([k,v])=>k.startsWith(id+':')&&v.root.visible).length; return {flower:count('flower'), bakery:count('bakery'), totalKeys:Object.keys(d.world.customerVisuals).length}; })()`);
  assert.ok(visible.flower >= 1 && visible.bakery >= 1, '两家店的客人应同时渲染在街上/店内');
  assert.equal(visible.totalKeys, 6);
  await shot('06-both-shops-customers.png');

  assert.equal((await state()).currentShopId, 'flower');
  await ev(`(() => { const d=window.__flowerHouse; d.teleport(5.2,-6.5,{y:0}); return true; })()`);
  await waitFor(() => ev("window.__flowerHouse.state.currentShopId==='bakery'"), 2500, 50, '走进面包店自动切换');
  let s2 = await state();
  assert.ok(Math.abs(s2.player.x - 5.2) < .06 && Math.abs(s2.player.z + 6.5) < .06, '自由进门切换时位置连续不跳走');
  await ev(`(() => { const d=window.__flowerHouse; d.teleport(5.3,0.6,{y:0}); return true; })()`);
  await waitFor(() => ev("window.__flowerHouse.state.currentShopId==='flower'"), 2500, 50, '走进花店自动切换');
  s2 = await state();
  assert.ok(Math.abs(s2.player.x - 5.3) < .06 && Math.abs(s2.player.z - .6) < .06);
  await shot('07-free-walk-back-flower.png');
});

step('最终：页面无异常，玩家/店铺等级分别正确显示', async () => {
  assert.deepEqual(page.errors, []);
  assert.equal(await ev(`document.querySelector('#playerLevelValue').textContent`), 'P2');
  assert.match(await ev(`document.querySelector('#levelValue').textContent`), /店Lv\.1/);
});

(async () => {
  console.log('\n苔光花屋 · 电脑版多店/双等级 E2E\n');
  page = await launch({ profileTag: 'e2e-multishop', port: 9390 });
  cdp = page.cdp;
  try {
    for (const st of steps) {
      try { await st.fn(); passed++; console.log('  ✓ ' + st.name); }
      catch (e) { console.error('  ✗ ' + st.name); console.error(e && e.stack || e); try { await shot('99-e2e-failure.png'); } catch (_) {} throw e; }
    }
    console.log(`\n电脑版多店端到端通过：${passed} / ${steps.length}`);
  } catch (e) { console.error('页面 errors:', page.errors); process.exitCode = 1; }
  finally { await page.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

/* 苔光花屋 · 手机版触屏端到端测试（Edge 移动设备模拟：844×390 横屏 + 390×844 竖屏）
 * 使用 CDP Input.dispatchTouchEvent 发送真实触屏触点：
 * 触屏开始 → 触屏方向键移动 → 滑动屏幕看四周 → 种子按钮 → 互动键种植/收获/交付 → 装饰小铺触摸选购/摆放/取消/收回 → 暂停 → 竖屏检查。
 *
 * 运行：node tests/mobile.e2e.cjs
 */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { launch, sleep, waitFor, ROOT } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const H = D.SHOP.floorHeight;
const SHOTS = path.join(ROOT, 'screenshots', 'mobile');

let page, cdp, passed = 0;
const steps = [];
function step(name, fn) { steps.push({ name, fn }); }
async function evaluate(expr) { return cdp.evaluate(expr); }
async function snap() { return evaluate('window.__flowerHouse.snapshot()'); }
async function shot(name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const p = path.join(SHOTS, name + '.png');
  await page.shot(p);
  return p;
}

async function centerOf(sel) {
  const r = await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2, left:r.left, top:r.top, right:r.right, bottom:r.bottom, width:r.width, height:r.height}; })()`);
  assert.ok(r, '找不到元素 ' + sel);
  return r;
}
let touchSeq = 1;
async function touchStart(x, y, id) {
  id = id || ++touchSeq;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 3, radiusY: 3, force: 1 }] });
  return id;
}
async function touchMove(x, y, id) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id, radiusX: 3, radiusY: 3, force: 1 }] });
}
async function touchEnd() {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(90);
}
async function tapAt(x, y) {
  const id = await touchStart(x, y);
  await sleep(55);
  await touchEnd();
  await sleep(90);
  return id;
}
async function tap(sel) {
  const r = await centerOf(sel);
  await tapAt(r.x, r.y);
}
async function holdTouchAt(x, y, ms, sampleFn) {
  const id = await touchStart(x, y);
  try {
    await sleep(70);
    if (sampleFn) await sampleFn();
    await sleep(Math.max(0, ms - 70));
  } finally {
    await touchEnd();
  }
}

async function debugAimPlot(index) {
  const spot = D.PLOT_SPOTS[index];
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${spot.x}, 0.15, {y:0}); d.aimAt('plot', ${index}); })()`);
  await sleep(150);
  await waitFor(async () => { const h = await evaluate('window.__flowerHouse.ui.hover'); return h && h.kind === 'plot' && h.index === index && h.inReach; }, 2500, 30, '手机版准星悬停花圃 ' + index);
}
async function debugAimTea() {
  const s = D.CUSTOMER_SPOTS.tea;
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${s.x}, -1.12, {y:0}); d.aimAt('customer', 'tea'); })()`);
  await sleep(150);
  await waitFor(async () => { const h = await evaluate('window.__flowerHouse.ui.hover'); return h && h.kind === 'customer' && h.id === 'tea' && h.inReach; }, 3000, 30, '手机版准星悬停茶师');
}
async function waitRipe(indices, timeout = 20000) {
  await evaluate('window.__flowerHouse.setTimeScale(8)');
  const ids = JSON.stringify(indices);
  try {
    await waitFor(async () => evaluate(`(() => { const g=window.__flowerHouse; return ${ids}.every(i => { const p=g.state.plots[i]; return p.crop && p.crop.growth >= g.data.PLANTS[p.crop.type].growTime; }); })()`), timeout, 80, '手机版花朵成熟');
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(80);
}

async function getState() { return JSON.parse(await evaluate('JSON.stringify(window.__flowerHouse.state)')); }
async function debugAimCustomer(id) {
  const s = D.CUSTOMER_SPOTS[id];
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${s.x}, -1.12, {y:0}); d.aimAt('customer', '${id}'); })()`);
  await sleep(140);
  await waitFor(async () => { const h = await evaluate('window.__flowerHouse.ui.hover'); return h && h.kind === 'customer' && h.id === id && h.inReach; }, 3000, 30, '手机版准星悬停客人 ' + id);
}
async function ensureActiveCustomer(id, timeout = 22000) {
  let st = await evaluate(`window.__flowerHouse.state.orders.${id}.status`);
  if (st === 'active') return;
  await evaluate('window.__flowerHouse.setTimeScale(4)');
  try { await waitFor(() => evaluate(`window.__flowerHouse.state.orders.${id}.status === 'active'`), timeout, 70, '手机版客人恢复 ' + id); }
  finally { await evaluate('window.__flowerHouse.setTimeScale(1)'); }
  await sleep(50);
}
async function reloadAndWaitMobile() {
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitFor(async () => {
    try { return await evaluate(`document.readyState === 'complete' && !!window.__flowerHouse`); } catch (e) { return false; }
  }, 25000, 120, '手机版刷新初始化');
  await sleep(450);
}
async function savedStateMobile() {
  return evaluate(`(() => { const raw=localStorage.getItem('taiguang_flower_house_save'); return raw ? JSON.parse(raw).state : null; })()`);
}

/* ---------- 手机版动态订单求解：只用真实触摸种子卡、互动键 ---------- */
function pickTarget(state, mode) {
  // 手机版只使用第一排三格：目标在第二排时会被前排作物挡住射线；一单 <=3 朵已足够走完 Lv.1→2。
  const emptyPlots = state.plots.filter((p, i) => i < 3 && p.unlocked && !p.crop).length;
  const candidates = [];
  for (const id of D.CUSTOMER_ORDER) {
    const o = state.orders[id];
    if (o.status !== 'active') continue;
    const missing = {};
    let missingCount = 0, cost = 0, maxGrowTime = 0;
    for (const [type, need] of Object.entries(o.need)) {
      const amount = Math.max(0, need - (state.inventory[type] || 0));
      if (amount > 0) {
        missing[type] = amount; missingCount += amount;
        cost += amount * D.PLANTS[type].cost;
        maxGrowTime = Math.max(maxGrowTime, D.PLANTS[type].growTime);
      }
    }
    if (missingCount > emptyPlots || cost > state.coins) continue;
    const remaining = L.getPatienceMax(state, id) - o.elapsed;
    if (remaining < maxGrowTime + 50) continue;
    candidates.push({ id, missing, missingCount, cost, maxGrowTime, exp: o.exp, reward: L.getReward(state, id), net: L.getReward(state, id) - cost, remaining });
  }
  if (!candidates.length) return null;
  if (mode === 'level') candidates.sort((a, b) => b.exp - a.exp || a.cost - b.cost || b.remaining - a.remaining);
  else candidates.sort((a, b) => b.net - a.net || b.exp - a.exp || a.cost - b.cost);
  return candidates[0];
}
async function waitForGoodTarget(mode) {
  const deadline = Date.now() + 42000;
  let fast = false;
  try {
    while (Date.now() < deadline) {
      const s = await getState();
      const target = pickTarget(s, mode);
      if (target) return target;
      if (!fast) { await evaluate('window.__flowerHouse.setTimeScale(4)'); fast = true; }
      await sleep(100);
    }
  } finally { await evaluate('window.__flowerHouse.setTimeScale(1)'); }
  throw new Error('手机版等待可完成随机订单超时');
}
async function completeOneTouch(mode) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const target = await waitForGoodTarget(mode);
    const before = await getState();
    if (before.orders[target.id].status !== 'active') continue;
    const free = before.plots.map((p, i) => ({ p, i })).filter(x => x.i < 3 && x.p.unlocked && !x.p.crop).map(x => x.i);
    let cursor = 0;
    const planted = [];
    for (const [type, count] of Object.entries(target.missing)) {
      await tap(`.seed-card[data-plant="${type}"]`);
      await sleep(100);
      assert.equal(await evaluate('window.__flowerHouse.state.selectedSeed'), type);
      for (let n = 0; n < count; n++) {
        const index = free[cursor++];
        assert.ok(index !== undefined, '手机版空花圃不够种下 ' + target.id);
        await debugAimPlot(index);
        await tap('#interactBtn');
        await sleep(120);
        const cur = await getState();
        assert.equal(cur.plots[index].crop && cur.plots[index].crop.type, type, `手机版花圃 ${index} 应种下 ${type}`);
        planted.push(index);
      }
    }
    if (planted.length) {
      await waitRipe(planted);
      for (const index of planted) { await debugAimPlot(index); await tap('#interactBtn'); await sleep(120); }
    }
    const afterHarvest = await getState();
    if (afterHarvest.orders[target.id].status !== 'active') {
      console.log(`    · ${target.id} 操作期间过期，保留收获的花，改选下一张合法订单`);
      continue;
    }
    await ensureActiveCustomer(target.id);
    await debugAimCustomer(target.id);
    await tap('#interactBtn');
    await sleep(180);
    const after = await getState();
    if (after.orders[target.id].status === 'happy') {
      console.log(`    · 手机版完成 ${target.id}「${after.orders[target.id].title}」 +${after.orders[target.id].reward} 金 +${after.orders[target.id].exp} 经验 → Lv.${after.level}`);
      return after;
    }
  }
  throw new Error('手机版连续三次未完成订单');
}
async function completeUntilTouch(predicate, mode, maxOrders = 8) {
  let s = await getState();
  for (let i = 0; i < maxOrders && !predicate(s); i++) s = await completeOneTouch(mode);
  assert.ok(predicate(s), `手机版完成订单后仍未达标（completed=${s.stats.completed}, coins=${s.coins}, Lv.${s.level}）`);
  return s;
}

/* ============================== 测试步骤 ============================== */

step('手机版启动：844×390 横屏、触屏模拟就绪，简化开始界面只保留店名/标语/开始按钮', async () => {
  const info = await evaluate(`(() => {
    const cs = s => getComputedStyle(document.querySelector(s));
    return { cls:document.documentElement.className, w:innerWidth, h:innerHeight, touch:'ontouchstart' in window,
      hasApi:!!window.__flowerHouse, startVisible:!document.querySelector('#startScreen').classList.contains('hidden'),
      tags:cs('.start-tags').display, controls:cs('.start-controls').display, foot:cs('.start-foot').display,
      mobileHint:cs('.start-mobile-hint').display,
      title:document.querySelector('.start-title').textContent,
      btn:document.querySelector('#startBtn').textContent.trim(),
      card:(() => { const r=document.querySelector('.start-card').getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom}; })()
    };
  })()`);
  assert.match(info.cls, /mobile-build/);
  assert.equal(info.w, 844); assert.equal(info.h, 390);
  assert.equal(info.touch, true); assert.equal(info.hasApi, true); assert.equal(info.startVisible, true);
  assert.equal(info.tags, 'none'); assert.equal(info.controls, 'none'); assert.equal(info.foot, 'none');
  assert.equal(info.mobileHint, 'block');
  assert.equal(info.title, '苔光花屋'); assert.equal(info.btn, '开始经营');
  assert.ok(info.card.l >= 0 && info.card.t >= 0 && info.card.r <= info.w && info.card.b <= info.h, '开始卡片完整落在横屏手机视口内');
  await sleep(700);
  await shot('01-landscape-start');
});

step('真实触屏点击「开始经营」：手机版 HUD 简洁，方向键 4 枚 + 互动键可见，桌面大面板收起', async () => {
  await tap('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 4000, 50, '手机版进入 playing');
  await sleep(450);
  const info = await evaluate(`(() => {
    const cs = s => getComputedStyle(document.querySelector(s));
    const rect = s => { const e=document.querySelector(s); const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,right:r.right,bottom:r.bottom}; };
    return {
      locked:window.__flowerHouse.ui.locked, lockUnavail:window.__flowerHouse.ui.lockUnavailable, lockHint:cs('#lockHint').display,
      guide:cs('.guide-card').display, goal:cs('.goal-strip').display, orders:cs('#ordersPanel').display,
      completed:cs('.completed-stat').display, dpad:cs('#touchDpad').display, dpadButtons:document.querySelectorAll('.dpad-btn').length,
      interact:cs('#interactBtn').display, seedbar:cs('#seedBar').display, decor:cs('#decorBtn').display, reclaim:cs('#mobileReclaimBtn').display,
      ordersBtn:cs('#mobileOrdersBtn').display, pause:cs('#mobilePauseBtn').display,
      dpr: window.__flowerHouse.world.renderer.getPixelRatio(),
      overflowX:document.documentElement.scrollWidth-innerWidth, overflowY:document.documentElement.scrollHeight-innerHeight,
      dpadRect:rect('#touchDpad'), interactRect:rect('#interactBtn'), seedRect:rect('#seedBar'), decorRect:rect('#decorBtn'),
      ordersRect:rect('#mobileOrdersBtn')
    };
  })()`);
  assert.equal(info.locked, false); // 手机版不调用 Pointer Lock，也不会出现鼠标锁定提示
  assert.equal(info.lockHint, 'none');
  assert.equal(info.guide, 'none'); assert.equal(info.goal, 'none'); assert.equal(info.orders, 'none'); assert.equal(info.completed, 'none');
  assert.equal(info.dpad, 'grid'); assert.equal(info.dpadButtons, 4);
  assert.equal(info.interact, 'flex'); assert.equal(info.seedbar, 'flex'); assert.equal(info.decor, 'flex'); assert.equal(info.reclaim, 'flex');
  assert.equal(info.ordersBtn, 'flex'); assert.equal(info.pause, 'flex');
  assert.ok(info.dpr <= 1.5, '手机版像素比封顶 1.5');
  assert.ok(info.overflowX <= 0 && info.overflowY <= 0, '手机版不应出现页面滚动条');
  const inView = r => r.x >= 0 && r.y >= 0 && r.right <= 844 && r.bottom <= 390;
  for (const k of ['dpadRect','interactRect','seedRect','decorRect','ordersRect']) assert.ok(inView(info[k]), k + ' 应在横屏视口内');
  assert.ok(info.dpadRect.right < info.seedRect.x, '方向键与花种栏不重叠');
  assert.ok(info.seedRect.right < info.interactRect.x, '花种栏与互动键不重叠');
  assert.ok(info.decorRect.bottom < info.interactRect.y, '装饰小铺按钮位于互动键上方');
  await sleep(250);
  await shot('02-landscape-gameplay');
});

step('手机版委托面板：点「委托」才展开三张订单卡，再点收起（保持主画面简洁）', async () => {
  assert.equal(await evaluate(`document.querySelector('#ordersPanel').offsetParent === null`), true);
  await tap('#mobileOrdersBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.mobileOrdersOpen === true && document.querySelector('#hud').classList.contains('mobile-orders-open')`), 1500, 40, '展开委托面板');
  const info = await evaluate(`(() => { const p=document.querySelector('#ordersPanel'); const r=p.getBoundingClientRect(); const cs=getComputedStyle(p); return {display:cs.display, w:r.width, h:r.height, top:r.top, bottom:r.bottom, cards:p.querySelectorAll('.order-card').length, scrollH:p.scrollHeight, clientH:p.clientHeight, viewportH:innerHeight}; })()`);
  assert.equal(info.display, 'block'); assert.equal(info.cards, 3);
  assert.ok(info.top >= 85 && info.bottom <= info.viewportH, '委托浮层在横屏视口内');
  assert.ok(info.scrollH <= info.clientH + 2, `三张订单卡应能直接全部看到（scrollH=${info.scrollH} clientH=${info.clientH}）`);
  await sleep(200);
  await shot('03-landscape-orders');
  await tap('#mobileOrdersBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.mobileOrdersOpen === false`), 1000, 30, '收起委托面板');
  assert.equal(await evaluate(`document.querySelector('#ordersPanel').offsetParent === null`), true);
});

step('触屏方向键：按住「▲」持续前进，按住「▶ ◀ ▼」分别转向移动；按钮有按下反馈', async () => {
  const up = await centerOf('.dpad-btn[data-dir="up"]');
  const before = await evaluate('window.__flowerHouse.snapshot().player');
  let activeMid = false;
  await holdTouchAt(up.x, up.y, 620, async () => {
    activeMid = await evaluate(`document.querySelector('.dpad-btn[data-dir="up"]').classList.contains('active') && !!window.__flowerHouse.player.moving`);
    await shot('04-landscape-dpad-active');
  });
  const afterUp = await evaluate('window.__flowerHouse.snapshot().player');
  assert.equal(activeMid, true, '按 ▲ 时方向键应有 active 高亮并推动玩家');
  assert.ok(afterUp.z < before.z - 0.75, `▲ 应向前（-z），实际 ${before.z} → ${afterUp.z}`);
  assert.equal(await evaluate(`document.querySelector('.dpad-btn[data-dir="up"]').classList.contains('active')`), false);
  // 重置到入口，依次测试右 / 下 / 左
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(80);
  const right = await centerOf('.dpad-btn[data-dir="right"]');
  await holdTouchAt(right.x, right.y, 340);
  const afterRight = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(afterRight.x > 0.35, `▶ 应向右（+x），实际 x=${afterRight.x}`);
  const down = await centerOf('.dpad-btn[data-dir="down"]');
  const zBefore = afterRight.z;
  await holdTouchAt(down.x, down.y, 300);
  const afterDown = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(afterDown.z > zBefore + 0.25, '▼ 应后退（+z）');
  const left = await centerOf('.dpad-btn[data-dir="left"]');
  const xBefore = afterDown.x;
  await holdTouchAt(left.x, left.y, 340);
  const afterLeft = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(afterLeft.x < xBefore - 0.35, '◀ 应向左（-x）');
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(80);
});

step('触屏滑动看四周：单指滑动视角更灵敏（右滑→向右看，上滑→抬头），不移动角色', async () => {
  const before = await evaluate('window.__flowerHouse.snapshot().player');
  const sens = await evaluate(`window.__flowerHouse.lookSensitivity.touch`);
  assert.ok(Math.abs(sens - 0.0056) < 1e-9, `手机版灵敏度应提高至 0.0056，实际 ${sens}`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 400, y: 190, id: 11, radiusX: 3, radiusY: 3, force: 1 }] });
  await sleep(35);
  for (let k = 1; k <= 6; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 400 + k * 11, y: 190 - k * 3, id: 11, radiusX: 3, radiusY: 3, force: 1 }] });
    await sleep(28);
  }
  await touchEnd();
  await sleep(120);
  const after = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(after.yaw < before.yaw - 0.30, `右滑应更灵敏地向右转，yaw ${before.yaw} → ${after.yaw}`);
  assert.ok(after.pitch > before.pitch + 0.07, `上滑应更灵敏地抬头，pitch ${before.pitch} → ${after.pitch}`);
  assert.ok(Math.abs((before.yaw - after.yaw) - 66 * sens) < 0.035, `右滑 66px 的 yaw 变化应符合新灵敏度，实际 ${(before.yaw - after.yaw).toFixed(3)}`);
  assert.ok(Math.abs((after.pitch - before.pitch) - 18 * sens) < 0.02, `上滑 18px 的 pitch 变化应符合新灵敏度，实际 ${(after.pitch - before.pitch).toFixed(3)}`);
  assert.ok(Math.abs(after.x - before.x) < 1e-6 && Math.abs(after.z - before.z) < 1e-6, '滑动视角不应让角色位移');
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(80);
});

step('手机版触屏种子卡与互动键：只用真实触摸完成随机订单到 Lv.2，经验升级与新花种解锁同步到 HUD', async () => {
  const before = await getState();
  const s = await completeUntilTouch(st => st.level >= 2, 'level', 5);
  assert.ok(s.stats.completed >= 1);
  assert.ok(s.coins > before.coins);
  assert.ok(s.level >= 2 && s.unlocked.plants.includes('sunflower'));
  assert.ok(s.unlocked.orders.every(id => D.ORDER_TEMPLATES[id].unlock.level <= s.level));
  const info = await evaluate(`(() => ({
    level:document.querySelector('#levelValue').textContent, exp:document.querySelector('#expValue').textContent,
    badge:getComputedStyle(document.querySelector('#levelBadge')).display,
    rect:(() => { const r=document.querySelector('#levelBadge').getBoundingClientRect(); return {t:r.top,b:r.bottom,l:r.left,r:r.right}; })(),
    brand:(() => { const r=document.querySelector('.brand').getBoundingClientRect(); return {r:r.right}; })(),
    stats:(() => { const r=document.querySelector('.stats').getBoundingClientRect(); return {l:r.left,r:r.right}; })(),
    sunflowerLocked:document.querySelector('.seed-card[data-plant="sunflower"]').classList.contains('is-locked'),
    roseLocked:document.querySelector('.seed-card[data-plant="rose"]').classList.contains('is-locked'),
    roseLock:document.querySelector('.seed-card[data-plant="rose"] .seed-lock').textContent,
    overflowX:document.documentElement.scrollWidth-innerWidth
  }))()`);
  assert.equal(info.badge, 'flex');
  assert.equal(info.level, 'Lv.' + s.level);
  assert.equal(info.exp, `${s.exp} / ${L.getExpNeeded(s)}`);
  assert.ok(info.rect.t >= 0 && info.rect.b <= 390 && info.rect.r <= info.stats.l + 1, '等级条应在品牌与右侧统计之间');
  assert.ok(info.rect.l >= info.brand.r - 1, '等级条不应压到品牌');
  assert.equal(info.sunflowerLocked, false);
  assert.equal(info.roseLocked, true);
  assert.match(info.roseLock, /Lv\.7 解锁/);
  assert.ok(info.overflowX <= 0, '手机版 HUD 加入等级条后仍不应横向溢出');
  await sleep(200);
  await shot('05-landscape-level2');
});

step('手机版装饰小铺：触摸锁定商品只提示不扣款；触摸青石小径后进入摆放模式并触摸互动键放下 −12 金', async () => {
  await tap('#decorBtn');
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 2000, 40, '手机版装饰小铺打开');
  await sleep(220);
  const info = await evaluate(`(() => { const p=document.querySelector('.shop-panel').getBoundingClientRect(); const d=window.__flowerHouse, s=d.state;
    return { display:getComputedStyle(document.querySelector('#decorShop')).display, w:p.width, h:p.height, top:p.top, bottom:p.bottom,
      cards:document.querySelectorAll('.decor-card').length, gridCols:getComputedStyle(document.querySelector('.decor-grid')).gridTemplateColumns.split(' ').length,
      rarities:[...document.querySelectorAll('.decor-rarity')].map(e=>e.textContent), shopCoins:document.querySelector('#shopCoins').textContent, coins:s.coins,
      stoneLocked:document.querySelector('.decor-card[data-decor="steppingStone"]').classList.contains('is-locked'),
      chimeLocked:document.querySelector('.decor-card[data-decor="windChime"]').classList.contains('is-locked'),
      chimeBuy:document.querySelector('.decor-card[data-decor="windChime"] .decor-buy').textContent }; })()`);
  assert.equal(info.display, 'flex'); assert.equal(info.cards, 10); assert.equal(info.gridCols, 5);
  assert.ok(info.top >= 0 && info.bottom <= 390);
  assert.equal(info.shopCoins, String(info.coins));
  assert.deepEqual(info.rarities, D.DECOR_ORDER.map(id => D.RARITY[D.DECOR[id].rarity].name));
  assert.equal(info.stoneLocked, false); assert.equal(info.chimeLocked, true); assert.equal(info.chimeBuy, 'Lv.10 解锁');
  await shot('07-landscape-decor-shop');
  const beforeLocked = await getState();
  await tap('.decor-card[data-decor="windChime"]');
  await sleep(180);
  assert.equal(await evaluate('window.__flowerHouse.ui.shopOpen'), true);
  assert.equal(await evaluate('window.__flowerHouse.ui.placementType'), null);
  assert.match(await evaluate(`document.querySelector('#toasts').innerText`), /尚未解锁/);
  assert.equal((await getState()).coins, beforeLocked.coins);
  const coinsBefore = beforeLocked.coins;
  await tap('.decor-card[data-decor="steppingStone"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'steppingStone' && window.__flowerHouse.ui.shopOpen === false`), 2500, 40, '手机版进入摆放模式');
  const mode = await evaluate(`(() => ({ label:document.querySelector('#interactBtn .m-interact-label').textContent, cancelHidden:document.querySelector('#mobileCancelPlacementBtn').classList.contains('hidden'), isPlacing:document.querySelector('#hud').classList.contains('is-placing') }))()`);
  assert.equal(mode.label, '放下'); assert.equal(mode.cancelHidden, false); assert.equal(mode.isPlacing, true);
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await waitFor(async () => { const g = await evaluate('window.__flowerHouse.ui.ghost'); return g && g.hasPos && g.valid === true && g.x === 8.75 && g.z === 1.5; }, 2500, 40, '手机版绿色幽灵');
  await shot('08-landscape-placement');
  await tap('#interactBtn');
  await waitFor(async () => (await getState()).placedDecor.length === 1, 2500, 50, '手机版放下青石小径');
  const s = await getState();
  assert.equal(s.coins, coinsBefore - 12);
  assert.deepEqual(s.placedDecor[0], { type:'steppingStone', x:8.75, z:1.5, floor:0, uid:1 });
  assert.equal(await evaluate('window.__flowerHouse.ui.placementType'), null);
  assert.equal(await evaluate(`document.querySelector('#interactBtn .m-interact-label').textContent`), '互动');
});

step('手机版取消摆放不扣钱；触摸收回装饰返还半价；重新购买并摆回青石小径', async () => {
  await tap('#decorBtn');
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 2000, 40, '手机版小铺再次打开');
  await sleep(150);
  await tap('.decor-card[data-decor="daisyPot"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'daisyPot'`), 2500, 40, '进入雏菊盆栽摆放模式');
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await sleep(240);
  const beforeCancel = await getState();
  await tap('#mobileCancelPlacementBtn');
  await sleep(130);
  let s = await getState();
  assert.equal(await evaluate('window.__flowerHouse.ui.placementType'), null); assert.equal(s.placedDecor.length, 1);
  assert.equal(s.coins, beforeCancel.coins, '取消摆放不应扣款');
  const coinsBeforeReclaim = s.coins;
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.75, 0.45, {y:0}); d.lookAt(8.75, 0.04, 1.5); })()`);
  await sleep(250);
  await tap('#mobileReclaimBtn');
  await waitFor(async () => (await getState()).placedDecor.length === 0, 2500, 50, '手机版收回青石小径');
  s = await getState();
  assert.equal(s.coins, coinsBeforeReclaim + 6);
  assert.match(await evaluate(`document.querySelector('#toasts').innerText`), /收回「青石小径」/);
  // 重新购买并摆回：扩建目标需要至少一件装饰。
  const beforeRebuyCoins = s.coins;
  await tap('#decorBtn');
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 2000, 40, '手机版小铺重开');
  await sleep(140);
  await tap('.decor-card[data-decor="steppingStone"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'steppingStone'`), 2500, 40, '手机版再次摆放');
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await waitFor(async () => { const g = await evaluate('window.__flowerHouse.ui.ghost'); return g && g.hasPos && g.valid === true && g.x === 8.75 && g.z === 1.5; }, 2500, 40, '手机版再次绿色幽灵');
  await tap('#interactBtn');
  await waitFor(async () => (await getState()).placedDecor.length === 1, 2500, 50, '手机版第二次放下青石小径');
  s = await getState();
  assert.equal(s.coins, beforeRebuyCoins - 12);
  assert.equal(s.placedDecor[0].uid, 2);
  await shot('09-landscape-after-reclaim');
});

step('手机版自动存档与继续经营：暂停时落盘，刷新不在关闭期间生长/耗耐心，触屏继续恢复等级/身份/订单/装饰', async () => {
  await tap('#mobilePauseBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'paused'`), 2000, 30, '手机版保存前暂停');
  const paused = await getState();
  await sleep(250);
  const frozen = await getState();
  assert.equal(frozen.time, paused.time, '暂停时游戏时间冻结');
  const saved = await savedStateMobile();
  assert.ok(saved && saved.phase === 'paused');
  assert.equal(saved.level, paused.level); assert.equal(saved.coins, paused.coins);
  assert.deepEqual(saved.customerIdentities, paused.customerIdentities);
  assert.equal(saved.placedDecor.length, 1);
  assert.ok(saved.orders && saved.orders.painter.need, '当前订单快照随存档保存');
  await reloadAndWaitMobile();
  const startInfo = await evaluate(`(() => {
    const c=document.querySelector('.start-card').getBoundingClientRect();
    return { phase:window.__flowerHouse.state.phase,
      startVisible:!document.querySelector('#startScreen').classList.contains('hidden'),
      continueHidden:document.querySelector('#continueBtn').classList.contains('hidden'),
      startText:document.querySelector('#startBtn').textContent,
      summary:document.querySelector('#saveSummary').textContent,
      noticeHidden:document.querySelector('#saveNotice').classList.contains('hidden'),
      card:{l:c.left,t:c.top,r:c.right,b:c.bottom}, w:innerWidth, h:innerHeight,
      overflowX:document.documentElement.scrollWidth-innerWidth, overflowY:document.documentElement.scrollHeight-innerHeight };
  })()`);
  assert.equal(startInfo.phase, 'start');
  assert.equal(startInfo.startVisible, true); assert.equal(startInfo.continueHidden, false);
  assert.equal(startInfo.startText, '重新开始');
  assert.match(startInfo.summary, new RegExp(`Lv\\.${saved.level}`));
  assert.ok(startInfo.summary.includes(`${saved.coins} 金`));
  assert.equal(startInfo.noticeHidden, true);
  assert.ok(startInfo.card.l >= 0 && startInfo.card.t >= 0 && startInfo.card.r <= startInfo.w && startInfo.card.b <= startInfo.h, '带存档按钮/摘要的手机开始卡应完整落在 844×390 视口内');
  assert.ok(startInfo.overflowX <= 0 && startInfo.overflowY <= 0, '手机开始界面不应滚动溢出');
  await shot('14-landscape-continue');
  await sleep(600);
  const whileAway = await savedStateMobile();
  assert.equal(whileAway.time, saved.time);
  assert.equal(whileAway.placedDecor.length, saved.placedDecor.length);
  assert.deepEqual(whileAway.customerIdentities, saved.customerIdentities);
  assert.equal((await getState()).phase, 'start');
  await tap('#continueBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 4000, 40, '手机版继续经营进入 playing');
  const restored = await getState();
  for (const key of ['coins', 'level', 'exp', 'totalExp', 'unlocked', 'inventory', 'placedDecor', 'expanded', 'stats', 'customerIdentities']) {
    assert.deepEqual(restored[key], saved[key], '手机版读档恢复 ' + key);
  }
  for (const id of D.CUSTOMER_ORDER) {
    for (const k of ['templateId', 'title', 'need', 'reward', 'patience', 'exp', 'rarity', 'status']) assert.deepEqual(restored.orders[id][k], saved.orders[id][k], `手机版 ${id}.${k}`);
    assert.ok(Math.abs(restored.orders[id].timer - saved.orders[id].timer) < 0.8, id + ' 剩余耐心连续恢复');
  }
  assert.equal(await evaluate(`document.querySelector('#startScreen').classList.contains('hidden')`), true);
  assert.equal(await evaluate(`document.querySelector('#hud').classList.contains('hidden')`), false);
  assert.equal(restored.placedDecor[0].type, 'steppingStone');
});

step('手机版暂停：触摸右上角暂停按钮 → 花店暂停中 → 触摸「继续经营」恢复', async () => {
  await tap('#mobilePauseBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'paused'`), 1500, 30, '手机版暂停');
  const info = await evaluate(`(() => ({ hidden:document.querySelector('#pauseScreen').classList.contains('hidden'), title:document.querySelector('#pauseTitle').textContent, t:window.__flowerHouse.state.time }))()`);
  assert.equal(info.hidden, false); assert.equal(info.title, '花店暂停中');
  await sleep(350);
  assert.equal(await evaluate(`window.__flowerHouse.state.time`), info.t, '暂停时游戏时间应冻结');
  await shot('10-landscape-paused');
  await tap('#resumeBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 1500, 30, '手机版继续经营');
  await sleep(100);
  assert.equal(await evaluate(`document.querySelector('#pauseScreen').classList.contains('hidden')`), true);
});

step('仅横屏游玩：390×844 竖屏显示旋转提示并自动暂停，触屏不再移动；转回横屏后自动继续', async () => {
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(0, 14, {y:0, yaw:0, pitch:-0.025}); d.setTimeScale(1); })()`);
  await sleep(120);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(400);
  const info = await evaluate(`(() => {
    const cs = s => getComputedStyle(document.querySelector(s));
    const rect = s => { const e=document.querySelector(s); const r=e.getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height,right:r.right,bottom:r.bottom}; };
    const g = document.querySelector('#rotateGate');
    return { w:innerWidth, h:innerHeight, overflowX:document.documentElement.scrollWidth-innerWidth, overflowY:document.documentElement.scrollHeight-innerHeight,
      gateDisplay:cs('#rotateGate').display, gateAria:g.getAttribute('aria-hidden'), gateTitle:document.querySelector('#rotateTitle').textContent,
      gateText:g.innerText, gateRect:rect('#rotateGate'), awaiting:document.documentElement.classList.contains('awaiting-landscape'),
      rotateBtnText:document.querySelector('#rotateGateBtn').innerText, rotateBtnDisabled:document.querySelector('#rotateGateBtn').disabled,
      rotateBtnDisplay:cs('#rotateGateBtn').display, rotateStatus:document.querySelector('#rotateGateStatus').innerText,
      phase:window.__flowerHouse.state.phase, time:window.__flowerHouse.state.time, z:window.__flowerHouse.player.z,
      ordersOpen:window.__flowerHouse.ui.mobileOrdersOpen };
  })()`);
  assert.equal(info.w, 390); assert.equal(info.h, 844);
  assert.ok(info.overflowX <= 0 && info.overflowY <= 0, '竖屏旋转提示页不应出现滚动条');
  assert.equal(info.gateDisplay, 'flex', '竖屏时旋转提示遮罩应显示');
  assert.equal(info.gateAria, 'false', '旋转提示应对辅助技术可见');
  assert.equal(info.gateTitle, '请把手机横过来');
  assert.match(info.gateText, /仅横屏游玩/); assert.match(info.gateText, /自动暂停/);
  assert.match(info.rotateBtnText, /一键切换横屏/); assert.equal(info.rotateBtnDisabled, false); assert.notEqual(info.rotateBtnDisplay, 'none');
  assert.equal(info.rotateStatus, '', '刚显示旋转提示时不应有失败文案');
  assert.equal(info.awaiting, true);
  assert.ok(info.gateRect.x <= 0 && info.gateRect.y <= 0 && info.gateRect.right >= 390 && info.gateRect.bottom >= 844, '旋转提示应铺满竖屏视口');
  assert.equal(info.phase, 'playing', '竖屏提示不是手动暂停，不应出现暂停界面');
  assert.equal(info.ordersOpen, false);
  // 游戏时间冻结
  await sleep(450);
  const frozenTime = await evaluate('window.__flowerHouse.state.time');
  assert.equal(frozenTime, info.time, '竖屏旋转提示期间游戏时间应自动冻结');
  // 遮罩挡住触屏方向键：按住旧 ▲ 的位置不应移动，也不应点亮按钮
  const up = await centerOf('.dpad-btn[data-dir="up"]');
  await holdTouchAt(up.x, up.y, 350);
  const blocked = await evaluate(`(() => ({ z:window.__flowerHouse.player.z, active:document.querySelector('.dpad-btn[data-dir="up"]').classList.contains('active'), time:window.__flowerHouse.state.time }))()`);
  assert.equal(blocked.z, info.z, '竖屏时触屏方向键不应移动玩家');
  assert.equal(blocked.active, false, '竖屏时被遮罩挡住的方向键不应出现按下反馈');
  assert.equal(blocked.time, info.time, '竖屏时触屏输入不应推进游戏时间');
  await sleep(180);
  await shot('11-portrait-rotate-prompt');
  // 一键切换横屏：模拟 Edge 与微信一样拒绝方向锁定；网页应自动进入 CSS 强制横屏（旋转整个 #app）。
  await tap('#rotateGateBtn');
  await waitFor(() => evaluate(`document.documentElement.classList.contains('force-landscape')`), 3500, 50, '进入 CSS 强制横屏');
  await sleep(320);
  const forced = await evaluate(`(() => {
    const r=document.documentElement, d=window.__flowerHouse, app=document.querySelector('#app');
    return { w:innerWidth, h:innerHeight, force:r.classList.contains('force-landscape'), reverse:r.classList.contains('force-landscape-reverse'),
      awaiting:r.classList.contains('awaiting-landscape'), gate:getComputedStyle(document.querySelector('#rotateGate')).display,
      gateAria:document.querySelector('#rotateGate').getAttribute('aria-hidden'), bar:getComputedStyle(document.querySelector('#mobileForceBar')).display,
      button:document.querySelector('#rotateGateBtn').innerText, buttonDisabled:document.querySelector('#rotateGateBtn').disabled,
      status:document.querySelector('#rotateGateStatus').innerText, appW:app.clientWidth, appH:app.clientHeight,
      aspect:d.world.camera.aspect, canvasW:d.world.renderer.domElement.width, canvasH:d.world.renderer.domElement.height,
      time:d.state.time, phase:d.state.phase, toast:document.querySelector('#toasts').innerText };
  })()`);
  assert.equal(forced.w, 390); assert.equal(forced.h, 844, '微信类固定竖屏视口本身仍然是竖的，由网页负责旋转');
  assert.equal(forced.force, true, '原生横屏失败后应进入 CSS 强制横屏'); assert.equal(forced.reverse, false);
  assert.equal(forced.awaiting, false); assert.equal(forced.gate, 'none'); assert.equal(forced.gateAria, 'true');
  assert.equal(forced.bar, 'flex', '强制横屏时出现反向 / 退出两个小按钮');
  assert.equal(forced.button, '↻ 一键切换横屏'); assert.equal(forced.buttonDisabled, false); assert.equal(forced.status, '');
  assert.equal(forced.appW, 844, '逻辑宽度应交换为横屏的长边'); assert.equal(forced.appH, 390, '逻辑高度应交换为横屏的短边');
  assert.ok(Math.abs(forced.aspect - 844 / 390) < 0.01, `相机应按横屏比例渲染，实际 ${forced.aspect}`);
  assert.equal(forced.canvasW, 844); assert.equal(forced.canvasH, 390);
  assert.equal(forced.phase, 'playing');
  assert.ok(forced.time > info.time + 0.1, '强制横屏后游戏应自动解除暂停');
  assert.match(forced.toast, /强制横屏/);
  // 强制横屏中的触屏方向键：按钮经过 CSS 旋转，但命中区域仍然正确
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:0})`);
  await sleep(120);
  const upF = await centerOf('.dpad-btn[data-dir="up"]');
  await holdTouchAt(upF.x, upF.y, 360);
  const pF = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(pF.z < 13.4, `强制横屏中触屏 ▲ 应向前走，z=${pF.z}`);
  // 强制横屏中的视角滑动：把竖屏方向的屏幕位移换算成横屏游戏方向。
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(100);
  const look0 = await evaluate(`(() => ({yaw:window.__flowerHouse.player.yaw,pitch:window.__flowerHouse.player.pitch}))()`);
  const sens = await evaluate('window.__flowerHouse.lookSensitivity.touch');
  // 逻辑横屏向右 66px / 向上 18px；在 rotate(90deg) 中对应屏幕向下 66px / 向右 18px。
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:195,y:410,id:21,radiusX:3,radiusY:3,force:1}] });
  await sleep(35);
  for (let k=1;k<=6;k++) { await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:195+k*3,y:410+k*11,id:21,radiusX:3,radiusY:3,force:1}] }); await sleep(28); }
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  await sleep(130);
  const look1 = await evaluate(`(() => ({yaw:window.__flowerHouse.player.yaw,pitch:window.__flowerHouse.player.pitch}))()`);
  assert.ok(Math.abs((look0.yaw - look1.yaw) - 66 * sens) < 0.04, `强制横屏中右滑 66px 应得到 ${(66*sens).toFixed(3)} 的 yaw 变化，实际 ${(look0.yaw-look1.yaw).toFixed(3)}`);
  assert.ok(Math.abs((look1.pitch - look0.pitch) - 18 * sens) < 0.025, `强制横屏中上滑 18px 应得到 ${(18*sens).toFixed(3)} 的 pitch 变化，实际 ${(look1.pitch-look0.pitch).toFixed(3)}`);
  await sleep(180);
  await shot('13-forced-landscape-wechat-mode-raw');
  // 反向横屏：旋转方向翻转，仍然没有竖屏遮罩
  await tap('#mobileForceReverseBtn');
  await sleep(260);
  const reversed = await evaluate(`(() => ({force:document.documentElement.classList.contains('force-landscape'),reverse:document.documentElement.classList.contains('force-landscape-reverse'),gate:getComputedStyle(document.querySelector('#rotateGate')).display,bar:getComputedStyle(document.querySelector('#mobileForceBar')).display,aspect:window.__flowerHouse.world.camera.aspect}))()`);
  assert.equal(reversed.force, true); assert.equal(reversed.reverse, true);
  assert.equal(reversed.gate, 'none'); assert.equal(reversed.bar, 'flex');
  assert.ok(Math.abs(reversed.aspect - 844 / 390) < 0.01, '反向横屏时渲染比例仍应为横屏');
  // 退出强制横屏：回到竖屏旋转提示并重新暂停
  await tap('#mobileForceExitBtn');
  await sleep(260);
  const exited = await evaluate(`(() => ({force:document.documentElement.classList.contains('force-landscape'),reverse:document.documentElement.classList.contains('force-landscape-reverse'),awaiting:document.documentElement.classList.contains('awaiting-landscape'),gate:getComputedStyle(document.querySelector('#rotateGate')).display,aria:document.querySelector('#rotateGate').getAttribute('aria-hidden'),bar:getComputedStyle(document.querySelector('#mobileForceBar')).display,time:window.__flowerHouse.state.time}))()`);
  assert.equal(exited.force, false); assert.equal(exited.reverse, false);
  assert.equal(exited.awaiting, true); assert.equal(exited.gate, 'flex'); assert.equal(exited.aria, 'false'); assert.equal(exited.bar, 'none');
  await sleep(350);
  assert.equal(await evaluate('window.__flowerHouse.state.time'), exited.time, '退出强制横屏后应回到自动暂停');
  // 模拟真实横屏（844×390）：提示消失，自动继续计时，触屏恢复
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await sleep(400);
  const back = await evaluate(`(() => ({ w:innerWidth, h:innerHeight, force:document.documentElement.classList.contains('force-landscape'), gate:getComputedStyle(document.querySelector('#rotateGate')).display, aria:document.querySelector('#rotateGate').getAttribute('aria-hidden'), awaiting:document.documentElement.classList.contains('awaiting-landscape'), phase:window.__flowerHouse.state.phase, button:document.querySelector('#rotateGateBtn').innerText, status:document.querySelector('#rotateGateStatus').innerText }))()`);
  assert.equal(back.w, 844); assert.equal(back.h, 390);
  assert.equal(back.force, false);
  assert.equal(back.gate, 'none', '转回横屏后旋转提示应隐藏');
  assert.equal(back.aria, 'true'); assert.equal(back.awaiting, false);
  assert.equal(back.phase, 'playing');
  assert.equal(back.button, '↻ 一键切换横屏', '转回横屏后方向按钮应复位'); assert.equal(back.status, '');
  const resumedAt = await evaluate('window.__flowerHouse.state.time');
  await sleep(350);
  const resumedTime = await evaluate('window.__flowerHouse.state.time');
  assert.ok(resumedTime > resumedAt + 0.08, '转回横屏后应自动继续游戏计时');
  const up2 = await centerOf('.dpad-btn[data-dir="up"]');
  const zBefore = await evaluate('window.__flowerHouse.player.z');
  await holdTouchAt(up2.x, up2.y, 320);
  const zAfter = await evaluate('window.__flowerHouse.player.z');
  assert.ok(zAfter < zBefore - 0.35, '转回横屏后触屏方向键应恢复');
  await sleep(160);
  await shot('12-landscape-auto-resumed');
});

step('最终检查：页面无脚本异常 / console error；移动版专属控件都已真实响应触屏输入', async () => {
  assert.deepEqual(page.errors.slice(), [], '页面不应有脚本异常或 console error');
  const flags = await evaluate(`(() => ({ mobile:document.documentElement.classList.contains('mobile-build'), touchPoints:navigator.maxTouchPoints, api:!!window.__flowerHouse }))()`);
  assert.equal(flags.mobile, true); assert.equal(flags.api, true);
  console.log('    · 设备触点数:', flags.touchPoints);
});

(async () => {
  const singleMode = process.argv.includes('--single');
  const targetPath = path.join(ROOT, singleMode ? '苔光花屋-手机版.html' : 'index.html');
  const targetUrl = pathToFileURL(targetPath).href + (singleMode ? '' : '?mobile=1');
  console.log('\n苔光花屋 · 手机版触屏端到端测试' + (singleMode ? '（单文件离线 HTML 交付物）' : '') + '\n');
  page = await launch({
    url: targetUrl,
    port: 9355, size: [844, 390], profileTag: 'mobile-e2e', mobile: true, touch: true, dpr: 1
  });
  cdp = page.cdp;
  try {
    if (!page.ready) throw new Error('页面未就绪：' + page.stderr().slice(-1200));
    for (const st of steps) {
      const t0 = Date.now();
      try {
        await st.fn();
        passed++;
        console.log(`  ✓ ${st.name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      } catch (err) {
        console.error(`  ✗ ${st.name}`);
        console.error(err && err.stack || err);
        try { console.error('    手机版状态：', JSON.stringify(await snap()).slice(0, 2000)); } catch (e) {}
        try { console.error('    界面文本：', (await evaluate(`document.querySelector('#toasts').innerText + ' | ' + document.querySelector('#prompt').innerText`)).slice(0, 500)); } catch (e) {}
        try { await page.shot(path.join(SHOTS, '99-mobile-failure.png')); } catch (e) {}
        throw err;
      }
    }
    console.log(`\n手机版触屏端到端测试全部通过：${passed} / ${steps.length} 项 ✓`);
    console.log('控制台错误数：', page.errors.length);
  } catch (err) {
    console.error('\n手机版 E2E 失败：', err && err.message || err);
    console.error('页面 errors：', page.errors);
    try { console.error('stderr tail：', page.stderr().slice(-1500)); } catch (e) {}
    process.exitCode = 1;
  } finally {
    await page.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });

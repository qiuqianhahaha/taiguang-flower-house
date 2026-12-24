/* 苔光花屋 · 浏览器端到端实测（随机订单 / 等级解锁 / 自动存档 / 第一人称）
 * 真实 CDP 鼠标/键盘事件 + 随机订单动态规划（每次从当前合法订单里选一张完成）：
 * 开始 → 移动/视角 → 随机订单交付升级 → 锁定/解锁 UI → 买装饰 → 暂停自动保存
 * → 刷新继续 → 经营到可扩建 → 扩建/上楼 → 重新开始二次确认 → 坏档回退 → 调试状态不落盘。
 *
 * 运行：node tests/e2e.cjs
 */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const SHOTS = path.join(__dirname, '..', 'screenshots');
const H = D.SHOP.floorHeight;

let page, cdp, passed = 0;
const steps = [];
function step(name, fn) { steps.push({ name, fn }); }
async function evaluate(expression) { return cdp.evaluate(expression); }
async function getSnapshot() { return evaluate('window.__flowerHouse.snapshot()'); }
async function getState() { return JSON.parse(await evaluate('JSON.stringify(window.__flowerHouse.state)')); }
function savedStateInPage() { return evaluate(`(() => { const raw=localStorage.getItem('taiguang_flower_house_save'); return raw ? JSON.parse(raw).state : null; })()`); }

async function waitForHoverPlot(index, timeout = 3000) {
  await waitFor(async () => {
    const h = await evaluate('window.__flowerHouse.ui.hover');
    return h && h.kind === 'plot' && h.index === index && h.inReach;
  }, timeout, 30, `准星悬停在花圃 #${index}`);
}
async function waitForHoverCustomer(id, timeout = 3000) {
  await waitFor(async () => {
    const h = await evaluate('window.__flowerHouse.ui.hover');
    return h && h.kind === 'customer' && h.id === id && h.inReach;
  }, timeout, 30, `准星悬停在客人 ${id}`);
}
async function waitForHoverExpand(timeout = 3000) {
  await waitFor(async () => {
    const h = await evaluate('window.__flowerHouse.ui.hover');
    return h && h.kind === 'expand' && h.inReach;
  }, timeout, 30, '准星悬停在扩建告示牌');
}

async function standAtPlot(index) {
  const spot = D.PLOT_SPOTS[index];
  if (spot.floor === 1) {
    await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${spot.x}, -1.15, {y:${H}}); d.aimAt('plot', ${index}); })()`);
  } else {
    await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${spot.x}, 0.15, {y:0}); d.aimAt('plot', ${index}); })()`);
  }
  await sleep(120);
  await waitForHoverPlot(index);
}
async function pressKey(code, key, vk, hold = 45) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(hold);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(70);
}
async function selectSeedByKey(type) {
  const index = D.PLANT_ORDER.indexOf(type);
  assert.ok(index >= 0, '未知花种 ' + type);
  await pressKey('Digit' + (index + 1), String(index + 1), 48 + index + 1);
  const selected = await evaluate('window.__flowerHouse.state.selectedSeed');
  assert.equal(selected, type);
}
async function harvestByKey(index) {
  await standAtPlot(index);
  await pressKey('KeyE', 'e', 69);
  await sleep(100);
}
async function waitRipe(indices, timeout = 26000) {
  if (!indices.length) return;
  await evaluate('window.__flowerHouse.setTimeScale(8)');
  const ids = JSON.stringify(indices);
  try {
    await waitFor(async () => evaluate(`(() => { const g=window.__flowerHouse; return ${ids}.every(i => { const p=g.state.plots[i]; return p.crop && p.crop.growth >= g.data.PLANTS[p.crop.type].growTime; }); })()`), timeout, 80, '花朵成熟 ' + ids);
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(60);
}
async function ensureOrderActive(id, timeout = 22000) {
  let o = await evaluate(`window.__flowerHouse.state.orders.${id}.status`);
  if (o === 'active') return;
  await evaluate('window.__flowerHouse.setTimeScale(4)');
  try {
    await waitFor(async () => (await evaluate(`window.__flowerHouse.state.orders.${id}.status`)) === 'active', timeout, 60, '订单恢复 ' + id);
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(40);
}
async function standAtCustomer(id) {
  const s = D.CUSTOMER_SPOTS[id];
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${s.x}, -1.12, {y:0}); d.aimAt('customer', '${id}'); })()`);
  await sleep(130);
  await waitForHoverCustomer(id);
}
async function deliverByKey(id) {
  await ensureOrderActive(id);
  await standAtCustomer(id);
  await pressKey('KeyE', 'e', 69);
  await sleep(150);
}
async function mouseClickAt(x, y, button = 'left') {
  const buttons = button === 'right' ? 2 : 1;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1 });
  await sleep(55);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
  await sleep(100);
}
async function clickSelector(sel) {
  const r = await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return null; el.scrollIntoView({block:'center'}); const r=el.getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height}; })()`);
  assert.ok(r, '找不到元素 ' + sel);
  await mouseClickAt(r.x, r.y, 'left');
}
async function clickCenter(button = 'left') {
  const r = await evaluate(`(() => { const r=document.querySelector('#scene').getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2}; })()`);
  await mouseClickAt(r.x, r.y, button);
}
async function shot(name) {
  const p = path.join(SHOTS, name);
  await page.shot(p);
  return p;
}
async function reloadAndWait() {
  await cdp.send('Page.reload', { ignoreCache: true });
  await waitFor(async () => {
    try { return await evaluate(`document.readyState === 'complete' && !!window.__flowerHouse`); } catch (e) { return false; }
  }, 25000, 120, '刷新后的游戏初始化');
  await sleep(450);
}

/* ---------- 动态订单求解器：只用真实数字键/E/左键，随当前随机订单走 ---------- */
function pickTarget(state, mode) {
  // 只用第一排三格：第二排会被前排作物的射线挡住；一单最多三朵已经足够覆盖当前测试的升级/经营需求。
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
        missing[type] = amount;
        missingCount += amount;
        cost += amount * D.PLANTS[type].cost;
        maxGrowTime = Math.max(maxGrowTime, D.PLANTS[type].growTime);
      }
    }
    if (missingCount > emptyPlots) continue;
    if (cost > state.coins) continue;
    // 用当前装饰加成后的耐心上限；预留 50 秒处理种植/收获/交付。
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
      await sleep(90);
    }
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  throw new Error('等待可完成的随机订单超时（mode=' + mode + '）');
}

async function completeOne(mode = 'coins') {
  for (let attempt = 0; attempt < 3; attempt++) {
    const target = await waitForGoodTarget(mode);
    const before = await getState();
    if (before.orders[target.id].status !== 'active') continue;
    const free = before.plots.map((p, i) => ({ p, i })).filter(x => x.i < 3 && x.p.unlocked && !x.p.crop).map(x => x.i);
    let cursor = 0;
    const planted = [];
    for (const [type, count] of Object.entries(target.missing)) {
      await selectSeedByKey(type);
      for (let n = 0; n < count; n++) {
        const index = free[cursor++];
        assert.ok(index !== undefined, '空花圃不够种下订单 ' + target.id);
        await standAtPlot(index);
        await pressKey('KeyE', 'e', 69);
        await sleep(90);
        const cur = await getState();
        assert.equal(cur.plots[index].crop && cur.plots[index].crop.type, type, `花圃 ${index} 应种下 ${type}`);
        planted.push(index);
      }
    }
    if (planted.length) {
      await waitRipe(planted);
      for (const index of planted) await harvestByKey(index);
    }
    const afterHarvest = await getState();
    if (afterHarvest.orders[target.id].status !== 'active') {
      console.log(`    · ${target.id} 在操作期间过期，保留已收获的花，改选下一张合法订单`);
      continue;
    }
    await deliverByKey(target.id);
    const after = await getState();
    if (after.orders[target.id].status === 'happy') {
      console.log(`    · 完成 ${target.id}「${after.orders[target.id].title}」 需 ${JSON.stringify(after.orders[target.id].need)} +${after.orders[target.id].reward} 金 +${after.orders[target.id].exp} 经验 → Lv.${after.level}`);
      return after;
    }
  }
  throw new Error('连续三次尝试都未完成订单');
}

async function completeUntil(predicate, mode, maxOrders = 8) {
  let s = await getState();
  for (let i = 0; i < maxOrders && !predicate(s); i++) {
    s = await completeOne(mode);
  }
  assert.ok(predicate(s), `完成订单后仍未满足目标（completed=${s.stats.completed}, coins=${s.coins}, Lv.${s.level}）`);
  return s;
}

/* ============================== 测试步骤 ============================== */

step('开始界面（无存档）：只有开始经营，无继续按钮；完整 3D 场景就绪', async () => {
  const info = await evaluate(`(() => ({
    buttons:[...document.querySelectorAll('#startScreen button')].filter(b=>b.offsetParent!==null).map(b=>b.textContent.trim()),
    continueHidden:document.querySelector('#continueBtn').classList.contains('hidden'),
    startVisible:!document.querySelector('#startScreen').classList.contains('hidden'),
    errorHidden:document.querySelector('#webglError').classList.contains('hidden'),
    hasApi:!!window.__flowerHouse, title:document.title,
    cards:document.querySelectorAll('.seed-card').length,
    orders:document.querySelectorAll('.order-card').length,
    decors:document.querySelectorAll('.decor-card').length,
    save:localStorage.getItem('taiguang_flower_house_save')
  }))()`);
  assert.equal(info.hasApi, true);
  assert.equal(info.errorHidden, true);
  assert.equal(info.startVisible, true);
  assert.deepEqual(info.buttons, ['开始经营']);
  assert.equal(info.continueHidden, true);
  assert.equal(info.save, null);
  assert.equal(info.cards, 5); assert.equal(info.orders, 3); assert.equal(info.decors, 10);
  assert.match(info.title, /苔光花屋/);
  await sleep(1050);
  await shot('01-start.png');
});

step('真实点击开始经营：Lv.1 / 40 金 / 6 格花圃；三位客人各有随机姓名、配色与合法订单，订单卡同步', async () => {
  await clickSelector('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 4000, 60, '进入 playing');
  await sleep(500);
  const info = await evaluate(`(() => ({
    hudHidden:document.querySelector('#hud').classList.contains('hidden'),
    startHidden:document.querySelector('#startScreen').classList.contains('hidden'),
    coin:document.querySelector('#coinValue').textContent,
    completed:document.querySelector('#completedValue').textContent,
    plots:document.querySelector('#plotsValue').textContent,
    level:document.querySelector('#levelValue').textContent,
    exp:document.querySelector('#expValue').textContent,
    selected:[...document.querySelectorAll('.seed-card.selected')].map(e=>e.dataset.plant),
    lockedSeeds:[...document.querySelectorAll('.seed-card.is-locked')].map(e=>e.dataset.plant),
    lockedSeedTexts:[...document.querySelectorAll('.seed-card.is-locked .seed-lock')].map(e=>e.textContent),
    orderNames:[...document.querySelectorAll('.order-name-text')].map(e=>e.textContent),
    orderTitles:[...document.querySelectorAll('.order-title-text')].map(e=>e.textContent),
    orderRarities:[...document.querySelectorAll('.order-rarity')].map(e=>e.textContent),
    overflow:document.documentElement.scrollWidth - innerWidth
  }))()`);
  assert.equal(info.hudHidden, false); assert.equal(info.startHidden, true);
  assert.equal(info.coin, '40'); assert.equal(info.completed, '0'); assert.equal(info.plots, '6 / 9');
  assert.equal(info.level, 'Lv.1'); assert.equal(info.exp, '0 / 4');
  assert.deepEqual(info.selected, ['daisy']);
  assert.deepEqual(info.lockedSeeds, ['sunflower', 'tulip', 'rose']);
  assert.ok(info.lockedSeedTexts.every(t => /Lv\.\d+ 解锁/.test(t)), '未解锁花种必须写明等级条件');
  assert.ok(info.overflow <= 0);
  const s = await getState();
  assert.equal(s.coins, 40); assert.equal(s.level, 1); assert.equal(s.exp, 0);
  assert.equal(s.plots.filter(p => p.unlocked).length, 6);
  for (const id of D.CUSTOMER_ORDER) {
    assert.equal(s.orders[id].status, 'coming');
    assert.equal(s.orders[id].elapsed, 0);
    const identity = s.customerIdentities[id];
    assert.ok(identity.displayName && D.CUSTOMER_SURNAMES.includes(identity.surname) && D.CUSTOMER_GIVEN_NAMES.includes(identity.givenName));
    assert.ok(Object.keys(s.orders[id].need).every(t => D.PLANTS[t].unlock.level === 1));
    assert.ok(s.orders[id].exp === Object.entries(s.orders[id].need).reduce((n, [t, q]) => n + q * D.RARITY[D.PLANTS[t].rarity].exp, 0));
    const vis = await evaluate(`(() => { const w=window.__flowerHouse.world; const v=w.customerVisuals[${JSON.stringify(id)}]; return {paletteId:v.root.userData.paletteId, palette:v.root.userData.palette, identityKey:v.identityKey, labelColor:!!v.label.material.map}; })()`);
    assert.equal(vis.paletteId, identity.paletteId);
    assert.deepEqual(vis.palette, identity.palette);
    assert.ok(vis.identityKey.includes(identity.displayName) && vis.identityKey.includes(identity.paletteId));
    const cssVar = await evaluate(`getComputedStyle(document.querySelector('.order-card[data-customer="${id}"]')).getPropertyValue('--accent').trim()`);
    assert.equal(cssVar, identity.palette.topDark);
  }
  assert.deepEqual(info.orderNames, Object.values(s.customerIdentities).map(x => x.displayName));
  assert.deepEqual(info.orderTitles, D.CUSTOMER_ORDER.map(id => '「' + s.orders[id].title + '」'));
  assert.deepEqual(info.orderRarities, D.CUSTOMER_ORDER.map(id => D.RARITY[s.orders[id].rarity].name));
  assert.equal(new Set(info.orderNames).size, 3, '同屏三位客人不应重名');
  assert.equal(new Set(Object.values(s.customerIdentities).map(x => x.paletteId)).size, 3, '同屏三位客人配色尽量不重复');
  const saveVersion = await evaluate(`JSON.parse(localStorage.getItem('taiguang_flower_house_save')).version`);
  assert.equal(saveVersion, 1, '开始后应立刻写入版本化存档');
  await shot('02-game-start.png');
});

step('真实键盘移动与鼠标视角：WASD 生效、街道边界阻挡、灵敏度 0.0031', async () => {
  const p0 = await getState().then(s => s.player);
  await pressKey('KeyW', 'w', 87, 480);
  let p1 = await evaluate('window.__flowerHouse.player');
  assert.ok(p1.z < p0.z - 0.6, `W 应向 -z 走，实际 z ${p0.z} → ${p1.z}`);
  await pressKey('KeyD', 'd', 68, 320);
  let p2 = await evaluate('window.__flowerHouse.player');
  assert.ok(p2.x > p1.x + 0.35);
  await pressKey('KeyS', 's', 83, 250);
  let p3 = await evaluate('window.__flowerHouse.player');
  assert.ok(p3.z > p2.z + 0.3);
  await pressKey('KeyA', 'a', 65, 320);
  let p4 = await evaluate('window.__flowerHouse.player');
  assert.ok(p4.x < p3.x - 0.3);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68 });
  try {
    await waitFor(async () => (await evaluate('window.__flowerHouse.player.x')) >= 3.89, 4000, 40, '走到街道右边界');
    await sleep(500);
    assert.ok((await evaluate('window.__flowerHouse.player.x')) <= 3.91);
  } finally {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68 });
    await sleep(70);
  }
  const mode = await evaluate(`(() => { const d=window.__flowerHouse; return {locked:d.ui.locked, unavailable:d.ui.lockUnavailable, yaw:d.player.yaw, pitch:d.player.pitch}; })()`);
  const sens = await evaluate('window.__flowerHouse.lookSensitivity.desktop');
  assert.ok(Math.abs(sens - 0.0031) < 1e-9);
  if (!mode.locked) {
    assert.equal(mode.unavailable, true);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 360, button: 'none', buttons: 0 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(35);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 352, button: 'left', buttons: 1 });
    await sleep(35);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 760, y: 346, button: 'left', buttons: 1 });
    await sleep(35);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 760, y: 346, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(150);
    const after = await evaluate(`(() => { const d=window.__flowerHouse; return {yaw:d.player.yaw, pitch:d.player.pitch, dragging:d.ui.dragging}; })()`);
    assert.ok(after.yaw < mode.yaw - 0.15);
    assert.ok(after.pitch > mode.pitch + 0.01);
    assert.ok(Math.abs((mode.yaw - after.yaw) - 120 * sens) < 0.035);
    assert.ok(Math.abs((after.pitch - mode.pitch) - 14 * sens) < 0.015);
    assert.equal(after.dragging, false);
  }
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
});

step('行走镜头平稳：按住 W 采样相机，垂直起伏约 ±5mm，无左右晃动', async () => {
  await evaluate(`(() => {
    const d = window.__flowerHouse;
    d.teleport(0, 14, { y: 0, yaw: 0, pitch: 0 });
    window.__camSamples = [];
    window.__camOn = true;
    function sample() {
      if (!window.__camOn) return;
      const g = window.__flowerHouse;
      if (g.player.moving) window.__camSamples.push([g.world.camera.position.y - g.player.y - g.data.WORLD.eyeHeight, g.player.x, g.world.camera.position.x, g.player.walkPhase]);
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  })()`);
  await pressKey('KeyW', 'w', 87, 950);
  await sleep(140);
  const result = await evaluate(`(() => {
    window.__camOn = false;
    const s = window.__camSamples || [];
    const off = s.map(v => v[0]);
    return { n:s.length, maxAbs:off.length?Math.max(...off.map(Math.abs)):999, range:off.length?Math.max(...off)-Math.min(...off):999,
      maxSide:s.length?Math.max(...s.map(v=>Math.abs(v[1]-v[2]))):999, phaseSpan:s.length?Math.max(...s.map(v=>v[3]))-Math.min(...s.map(v=>v[3])):0, z:window.__flowerHouse.player.z };
  })()`);
  assert.ok(result.n > 10); assert.ok(result.phaseSpan > 4); assert.ok(result.z < 13.0);
  assert.ok(result.maxAbs <= 0.0061, `起伏 ${(result.maxAbs * 1000).toFixed(2)}mm`);
  assert.ok(result.range <= 0.0115, `范围 ${(result.range * 1000).toFixed(2)}mm`);
  assert.ok(result.maxSide < 1e-6);
  console.log(`    · 行走镜头：起伏最大 ${(result.maxAbs * 1000).toFixed(2)} mm，采样 ${result.n} 帧`);
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
});

step('真实种植/收获并完成随机订单到 Lv.2：金币/经验只结算一次，新花种与新模板自动永久解锁', async () => {
  const before = await getState();
  const s = await completeUntil(st => st.level >= 2, 'level', 5);
  assert.ok(s.stats.completed >= 1);
  assert.ok(s.coins > before.coins, '有效订单应增加金币');
  assert.ok(s.unlocked.plants.includes('sunflower'), 'Lv.2 应解锁向日葵');
  assert.ok(s.unlocked.decor.includes('fence'), 'Lv.2 应解锁木栅栏');
  assert.ok(s.unlocked.orders.every(id => D.ORDER_TEMPLATES[id].unlock.level <= s.level));
  assert.ok(Object.values(s.orders).every(o => Object.keys(o.need).every(t => s.unlocked.plants.includes(t))));
  assert.equal(s.totalExp, D.LEVEL_THRESHOLDS.slice(0, s.level - 1).reduce((a, n) => a + n, 0) + s.exp);
  const ui = await evaluate(`(() => ({
    level:document.querySelector('#levelValue').textContent, exp:document.querySelector('#expValue').textContent,
    sunflowerLocked:document.querySelector('.seed-card[data-plant="sunflower"]').classList.contains('is-locked'),
    roseLocked:document.querySelector('.seed-card[data-plant="rose"]').classList.contains('is-locked'),
    roseLock:document.querySelector('.seed-card[data-plant="rose"] .seed-lock').textContent,
    toasts:document.querySelector('#toasts').innerText
  }))()`);
  assert.equal(ui.level, 'Lv.' + s.level);
  assert.equal(ui.exp, `${s.exp} / ${L.getExpNeeded(s)}`);
  assert.equal(ui.sunflowerLocked, false);
  assert.equal(ui.roseLocked, true);
  assert.match(ui.roseLock, /Lv\.7 解锁/);
  assert.match(ui.toasts, /升到 Lv\.2|解锁/);
  await sleep(180);
  await shot('03-level-unlocked.png');
});

step('装饰小铺真实点击：显示稀有度与锁定条件；点锁定装饰不生效；买下并摆放青石小径 −12 金', async () => {
  await pressKey('KeyB', 'b', 66);
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 1800, 40, '装饰小铺打开');
  await sleep(220);
  const info = await evaluate(`(() => { const d=window.__flowerHouse; const s=d.state;
    return { cards:document.querySelectorAll('.decor-card').length, names:[...document.querySelectorAll('.decor-name')].map(e=>e.textContent),
      rarities:[...document.querySelectorAll('.decor-rarity')].map(e=>e.textContent),
      stoneLocked:document.querySelector('.decor-card[data-decor="steppingStone"]').classList.contains('is-locked'),
      chimeLocked:document.querySelector('.decor-card[data-decor="windChime"]').classList.contains('is-locked'),
      chimeBuy:document.querySelector('.decor-card[data-decor="windChime"] .decor-buy').textContent,
      stoolLocked:document.querySelector('.decor-card[data-decor="stool"]').classList.contains('is-locked'),
      shopCoins:document.querySelector('#shopCoins').textContent, coins:s.coins, level:s.level, title:document.querySelector('#decorShopTitle').textContent, time:s.time, shopOpen:d.ui.shopOpen }; })()`);
  assert.equal(info.cards, 10); assert.equal(info.title, '装饰小铺'); assert.equal(info.shopOpen, true);
  assert.deepEqual(info.names, ['雏菊盆栽','青石小径','木栅栏','小木凳','蜜源花丛','浇水壶架','稻草人','萤火灯','鸟浴盆','风铃']);
  assert.deepEqual(info.rarities, D.DECOR_ORDER.map(id => D.RARITY[D.DECOR[id].rarity].name));
  assert.equal(info.stoneLocked, false);
  assert.equal(info.chimeLocked, true); assert.equal(info.chimeBuy, 'Lv.10 解锁');
  assert.equal(info.stoolLocked, info.level < 3);
  assert.equal(info.shopCoins, String(info.coins));
  await sleep(250);
  assert.equal(await evaluate('window.__flowerHouse.state.time'), info.time, '打开小铺时游戏时间冻结');
  await shot('05-decor-shop.png');
  const beforeTry = await getState();
  await clickSelector('.decor-card[data-decor="windChime"]');
  await sleep(180);
  assert.equal(await evaluate('window.__flowerHouse.ui.shopOpen'), true, '锁定装饰不能进入摆放');
  assert.equal(await evaluate('window.__flowerHouse.ui.placementType'), null);
  assert.match(await evaluate(`document.querySelector('#toasts').innerText`), /尚未解锁/);
  assert.equal((await getState()).coins, beforeTry.coins);
  await clickSelector('.decor-card[data-decor="steppingStone"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'steppingStone' && window.__flowerHouse.ui.shopOpen === false`), 2000, 40, '进入摆放模式');
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(6.64, 0.15, {y:0}); d.lookAt(6.64, 0.012, 2.28); })()`);
  await waitFor(async () => { const g = await evaluate('window.__flowerHouse.ui.ghost'); return g && g.hasPos && g.valid === false; }, 2500, 40, '红色非法预览');
  const badGhost = await evaluate(`(() => ({ ghost:window.__flowerHouse.ui.ghost, cross:document.querySelector('#crosshair').className, prompt:document.querySelector('#prompt').innerText }))()`);
  assert.equal(badGhost.ghost.valid, false);
  assert.match(badGhost.cross, /bad/); assert.match(badGhost.prompt, /摆放「青石小径」/);
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await waitFor(async () => { const g = await evaluate('window.__flowerHouse.ui.ghost'); return g && g.hasPos && g.x === 8.75 && g.z === 1.5 && g.valid === true; }, 2500, 40, '绿色幽灵预览');
  assert.match(await evaluate(`document.querySelector('#prompt').innerText`), /摆放「青石小径」/);
  await sleep(100); await shot('06-placement-preview.png');
  const coinsBefore = (await getState()).coins;
  await clickCenter('left');
  await waitFor(async () => (await getState()).placedDecor.length === 1, 2500, 50, '装饰放下');
  const placed = await getState();
  assert.deepEqual(placed.placedDecor[0], { type: 'steppingStone', x: 8.75, z: 1.5, floor: 0, uid: 1 });
  assert.equal(placed.coins, coinsBefore - 12);
  assert.equal(placed.stats.decorBought, 1);
  assert.equal(await evaluate(`document.querySelector('#goalDecor').classList.contains('done')`), true);
  await sleep(240); await shot('07-decor-placed.png');
});

step('暂停并自动保存：在途作物与当前订单一起落盘；刷新后继续经营恢复等级/金币/身份/订单/生长/位置', async () => {
  await selectSeedByKey('daisy');
  await standAtPlot(0);
  await pressKey('KeyE', 'e', 69);
  await sleep(1200);
  assert.ok((await getState()).plots[0].crop.growth > 0.8, '应有一朵正在生长的雏菊');
  await pressKey('Escape', 'Escape', 27);
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'paused'`), 1500, 30, '进入暂停');
  const pauseInfo = await evaluate(`(() => ({hidden:document.querySelector('#pauseScreen').classList.contains('hidden'), title:document.querySelector('#pauseTitle').textContent, resume:document.querySelector('#resumeBtn').textContent}))()`);
  assert.equal(pauseInfo.hidden, false); assert.equal(pauseInfo.title, '花店暂停中'); assert.equal(pauseInfo.resume, '继续经营');
  const frozen0 = await getState();
  await sleep(420);
  const frozen1 = await getState();
  assert.equal(frozen1.time, frozen0.time); assert.equal(frozen1.plots[0].crop.growth, frozen0.plots[0].crop.growth);
  assert.equal(frozen1.orders.painter.elapsed, frozen0.orders.painter.elapsed);
  await shot('12-paused.png');
  const saved = await evaluate(`window.__flowerHouse.persistNow('e2e-checkpoint')`);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const savedState = await savedStateInPage();
  assert.equal(savedState.level, frozen0.level); assert.equal(savedState.coins, frozen0.coins);
  assert.equal(savedState.plots[0].crop.type, 'daisy');
  assert.ok(savedState.customerIdentities.painter.displayName);
  await reloadAndWait();
  const startInfo = await evaluate(`(() => ({ phase:window.__flowerHouse.state.phase,
    continueHidden:document.querySelector('#continueBtn').classList.contains('hidden'),
    startText:document.querySelector('#startBtn').textContent,
    summary:document.querySelector('#saveSummary').textContent,
    noticeHidden:document.querySelector('#saveNotice').classList.contains('hidden'),
    startVisible:!document.querySelector('#startScreen').classList.contains('hidden'),
    focused:document.activeElement.id }))()`);
  assert.equal(startInfo.phase, 'start');
  assert.equal(startInfo.startVisible, true);
  assert.equal(startInfo.continueHidden, false);
  assert.equal(startInfo.startText, '重新开始');
  assert.equal(startInfo.noticeHidden, true);
  assert.match(startInfo.summary, new RegExp(`Lv\\.${savedState.level}`));
  assert.ok(startInfo.summary.includes(`${savedState.coins} 金`));
  assert.equal(startInfo.focused, 'continueBtn');
  await shot('11-continue-start.png');
  // 留在开始界面一段时间：存档与内存状态都不应因现实时间增长而补算。
  await sleep(650);
  const whileAway = await savedStateInPage();
  assert.equal(whileAway.time, savedState.time);
  assert.equal(whileAway.plots[0].crop.growth, savedState.plots[0].crop.growth);
  assert.equal(whileAway.orders.painter.timer, savedState.orders.painter.timer);
  assert.equal((await getState()).phase, 'start');
  // 在同一个页面脚本里点继续并立即取状态：确保比较的是“刚读档”的瞬间，
  // 不给 rAF 机会把恰好到点的 away→coming 新来访先跑掉（那属于正常的读档后新刷新）。
  const afterContinue = await evaluate(`(() => { document.querySelector('#continueBtn').click(); const d=window.__flowerHouse;
    return { state:JSON.parse(JSON.stringify(d.state)), startHidden:document.querySelector('#startScreen').classList.contains('hidden'), hudHidden:document.querySelector('#hud').classList.contains('hidden') }; })()`);
  const restored = afterContinue.state;
  assert.equal(restored.phase, 'playing');
  assert.equal(afterContinue.startHidden, true); assert.equal(afterContinue.hudHidden, false);
  for (const key of ['coins', 'level', 'exp', 'totalExp', 'unlocked', 'inventory', 'placedDecor', 'expanded', 'stats', 'customerIdentities']) {
    assert.deepEqual(restored[key], savedState[key], '读档恢复 ' + key);
  }
  for (const id of D.CUSTOMER_ORDER) {
    const a = restored.orders[id], b = savedState.orders[id];
    for (const k of ['templateId', 'title', 'need', 'reward', 'patience', 'exp', 'rarity', 'status', 'outcome']) assert.deepEqual(a[k], b[k], `${id}.${k}`);
    assert.ok(Math.abs(a.timer - b.timer) < 0.5, `${id} 剩余耐心应连续恢复`);
    assert.ok(Math.abs(a.elapsed - b.elapsed) < 0.5);
  }
  assert.equal(restored.plots[0].crop.type, 'daisy');
  assert.ok(Math.abs(restored.plots[0].crop.growth - savedState.plots[0].crop.growth) < 0.5, '生长进度从存档继续');
  assert.ok(Math.abs(restored.player.x - savedState.player.x) < 0.05);
  assert.ok(Math.abs(restored.player.z - savedState.player.z) < 0.05);
  // 恢复后作物继续生长，收掉这朵雏菊腾出花圃。
  await waitRipe([0]);
  await harvestByKey(0);
  assert.equal((await getState()).plots[0].crop, null);
});

step('继续经营赚够扩建资金：动态完成当前随机合法订单（最高净收益优先），金币涨到 120 以上', async () => {
  const s = await completeUntil(st => st.coins >= 120, 'coins', 10);
  assert.ok(s.coins >= 120);
  assert.ok(s.level >= 2);
  assert.ok(s.stats.completed >= 2);
  assert.ok(Object.keys(D.ORDER_TEMPLATES).length === 27);
  assert.ok(Object.values(s.orders).every(o => Object.keys(o.need).every(t => s.unlocked.plants.includes(t))));
});

step('按 E 花 120 金扩建二层阳光花房；围栏收起、九格花圃开放、目标完成', async () => {
  const before = await getState();
  assert.equal(before.expanded, false);
  assert.equal(L.getExpandState(before).ok, true);
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.65, 0.45, {y:0}); d.aimAt('expand'); })()`);
  await sleep(180);
  await waitForHoverExpand();
  const prompt = await evaluate(`document.querySelector('#prompt').innerText`);
  assert.match(prompt, /扩建二层阳光花房/); assert.match(prompt, /120 金/);
  await shot('08-expand-ready.png');
  await pressKey('KeyE', 'e', 69);
  await waitFor(() => evaluate('window.__flowerHouse.state.expanded === true'), 2000, 50, '扩建完成');
  await sleep(400);
  const after = await getState();
  assert.equal(after.coins, before.coins - 120);
  assert.equal(after.plots.filter(p => p.unlocked).length, 9);
  const ui = await evaluate(`(() => ({ plots:document.querySelector('#plotsValue').textContent,
    decorDone:document.querySelector('#goalDecor').classList.contains('done'), expandDone:document.querySelector('#goalExpand').classList.contains('done'),
    topComplete:document.querySelector('#topGoal').classList.contains('complete'), guide:document.querySelector('#guideMain').textContent,
    gateVisible:window.__flowerHouse.world.gateGroup.visible, upperVisible:window.__flowerHouse.world.plotVisuals[6].root.visible, energy:window.__flowerHouse.world.bursts.length }))()`);
  assert.equal(ui.plots, '9 / 9'); assert.equal(ui.decorDone, true); assert.equal(ui.expandDone, true);
  assert.equal(ui.topComplete, true); assert.equal(ui.guide, '花店目标达成！'); assert.equal(ui.gateVisible, false); assert.equal(ui.upperVisible, true);
  assert.ok(ui.energy > 0); await sleep(150); await shot('09-expanded.png');
});

step('沿楼梯真实上二楼并在新花圃种植/收获；暂停后 Esc 恢复经营', async () => {
  await evaluate(`window.__flowerHouse.teleport(10.9, 2.5, {y:0, yaw:0, pitch:0})`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  try { await waitFor(async () => (await evaluate('window.__flowerHouse.player.y')) > H - 0.02, 9000, 30, '沿楼梯爬到二层'); }
  finally { await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 }); await sleep(80); }
  let p = await evaluate('window.__flowerHouse.player');
  assert.ok(Math.abs(p.y - H) < 0.03, `脚底高度应为 ${H}，实际 ${p.y}`); assert.ok(p.z < -2.0);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyA', key: 'a', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65 });
  try { await waitFor(async () => (await evaluate('window.__flowerHouse.player.x')) < 9.2, 5000, 30, '走进二层花房'); }
  finally { await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyA', key: 'a', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65 }); await sleep(80); }
  p = await evaluate('window.__flowerHouse.player');
  assert.ok(p.x < 9.2 && Math.abs(p.y - H) < 0.03);
  const s = await getState();
  const type = s.unlocked.plants.includes('sunflower') ? 'sunflower' : 'daisy';
  const coinsBefore = s.coins;
  await selectSeedByKey(type);
  await standAtPlot(6);
  assert.match(await evaluate(`document.querySelector('#prompt').innerText`), new RegExp('种下 ' + D.PLANTS[type].name));
  await pressKey('KeyE', 'e', 69); await sleep(110);
  const planted = await getState();
  assert.equal(planted.plots[6].crop.type, type);
  assert.equal(planted.coins, coinsBefore - D.PLANTS[type].cost);
  await waitRipe([6]);
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(6.77, -1.2, {y:${H}}); d.lookAt(6.77, ${H + 0.6}, 0.55); })()`);
  await sleep(250); await shot('10-upper-garden.png');
  await harvestByKey(6);
  const harvested = await getState();
  assert.equal(harvested.plots[6].crop, null);
  assert.ok(harvested.inventory[type] >= 1);
  // Esc 暂停/恢复（时间冻结在保存步骤验证过，这里再验恢复路径）
  await pressKey('Escape', 'Escape', 27);
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'paused'`), 1500, 30, '暂停');
  await pressKey('Escape', 'Escape', 27);
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 1500, 30, '恢复经营');
});

step('重新开始需要二次确认：第一次只提示，不改存档/状态；第二次确认后清除存档回到 Lv.1、40 金', async () => {
  await evaluate(`window.__flowerHouse.persistNow('before-restart-test')`);
  const before = await savedStateInPage();
  assert.ok(before.level >= 2 && before.coins !== 40);
  await reloadAndWait();
  assert.equal(await evaluate(`document.querySelector('#startBtn').textContent`), '重新开始');
  // 刷新时 pagehide/beforeunload 会再保存一次最新进度；以刷新后的正式存档作为“点击前”的基线。
  const beforeRaw = await evaluate(`localStorage.getItem('taiguang_flower_house_save')`);
  await clickSelector('#startBtn');
  await sleep(180);
  const confirm = await evaluate(`(() => ({ phase:window.__flowerHouse.state.phase,
    startText:document.querySelector('#startBtn').textContent,
    notice:document.querySelector('#saveNotice').textContent,
    noticeHidden:document.querySelector('#saveNotice').classList.contains('hidden'),
    raw:localStorage.getItem('taiguang_flower_house_save') }))()`);
  assert.equal(confirm.phase, 'start');
  assert.match(confirm.startText, /确认重新开始/);
  assert.match(confirm.notice, /清除当前存档/);
  assert.equal(confirm.noticeHidden, false);
  assert.equal(confirm.raw, beforeRaw, '第一次点击绝不能清除或改动正式存档');
  await shot('13-restart-confirm.png');
  await clickSelector('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 2000, 50, '确认重新开始后进入新游戏');
  await sleep(260);
  const fresh = await getState();
  assert.equal(fresh.level, 1); assert.equal(fresh.exp, 0); assert.equal(fresh.totalExp, 0);
  assert.equal(fresh.coins, 40); assert.equal(fresh.stats.completed, 0);
  assert.deepEqual(fresh.unlocked.plants.slice().sort(), ['daisy', 'mint']);
  assert.equal(fresh.placedDecor.length, 0); assert.equal(fresh.expanded, false);
  assert.equal(fresh.customerIdentities.painter.visitNo, 1);
  assert.equal(fresh.plots.filter(p => p.crop).length, 0);
  const disk = await savedStateInPage();
  assert.equal(disk.level, 1); assert.equal(disk.coins, 40); assert.equal(disk.stats.completed, 0);
});

step('展示截图用的调试状态不写入正式存档：关闭持久化后改金币/等级/模拟时间，localStorage 完全不变', async () => {
  const beforeRaw = await evaluate(`localStorage.getItem('taiguang_flower_house_save')`);
  const before = await getState();
  const disabled = await evaluate(`window.__flowerHouse.setPersistenceEnabled(false)`);
  assert.equal(disabled, false);
  await evaluate(`(() => { const d=window.__flowerHouse, s=d.state; s.coins=123456; s.level=10; s.exp=0; s.totalExp=166; d.logic.syncUnlocks(s,false); d.simulate(3); return d.persistNow('debug-state-must-not-write'); })()`);
  const afterRaw = await evaluate(`localStorage.getItem('taiguang_flower_house_save')`);
  assert.equal(afterRaw, beforeRaw, '调试状态绝不能污染正式自动存档');
  assert.notEqual((await getState()).coins, before.coins, '内存中的调试状态确实改了');
  assert.equal(JSON.parse(afterRaw).state.coins, before.coins);
  await reloadAndWait();
  const still = await evaluate(`(() => ({ continueHidden:document.querySelector('#continueBtn').classList.contains('hidden'), summary:document.querySelector('#saveSummary').textContent, raw:JSON.parse(localStorage.getItem('taiguang_flower_house_save')).state }))()`);
  assert.equal(still.continueHidden, false);
  assert.equal(still.raw.coins, before.coins);
  assert.equal(still.raw.level, 1);
});

step('坏档与旧版本：刷新不白屏不报错，隐藏继续按钮并显示提示；开始经营可安全回退到新游戏', async () => {
  await evaluate(`localStorage.setItem('taiguang_flower_house_save', '{"version":1,"state":{"level":99}}')`);
  await reloadAndWait();
  let info = await evaluate(`(() => ({hasApi:!!window.__flowerHouse, phase:window.__flowerHouse.state.phase, contHidden:document.querySelector('#continueBtn').classList.contains('hidden'), startText:document.querySelector('#startBtn').textContent, notice:document.querySelector('#saveNotice').textContent, noticeHidden:document.querySelector('#saveNotice').classList.contains('hidden'), startVisible:!document.querySelector('#startScreen').classList.contains('hidden')}))()`);
  assert.equal(info.hasApi, true); assert.equal(info.phase, 'start'); assert.equal(info.contHidden, true);
  assert.equal(info.startText, '开始经营'); assert.equal(info.noticeHidden, false); assert.match(info.notice, /存档已损坏/);
  assert.equal(info.startVisible, true);
  await clickSelector('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 2500, 40, '坏档回退后开始新游戏');
  assert.equal((await getState()).coins, 40);
  const validAfterCorrupt = await evaluate(`localStorage.getItem('taiguang_flower_house_save')`);
  const p = JSON.parse(validAfterCorrupt); p.version = 0;
  // 当前页面还在 playing：先关持久化，避免刷新时 beforeunload/pagehide 又把旧版本覆盖回 v1。
  await evaluate(`window.__flowerHouse.setPersistenceEnabled(false); localStorage.setItem('taiguang_flower_house_save', ${JSON.stringify(JSON.stringify(p))})`);
  await reloadAndWait();
  info = await evaluate(`(() => ({hasApi:!!window.__flowerHouse, phase:window.__flowerHouse.state.phase, contHidden:document.querySelector('#continueBtn').classList.contains('hidden'), startText:document.querySelector('#startBtn').textContent, notice:document.querySelector('#saveNotice').textContent, noticeHidden:document.querySelector('#saveNotice').classList.contains('hidden')}))()`);
  assert.equal(info.hasApi, true); assert.equal(info.phase, 'start'); assert.equal(info.contHidden, true);
  assert.equal(info.startText, '开始经营'); assert.equal(info.noticeHidden, false); assert.match(info.notice, /版本不兼容/);
  await clickSelector('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 2500, 40, '旧档回退后开始新游戏');
  const fresh = await getState();
  assert.equal(fresh.coins, 40); assert.equal(fresh.level, 1);
});

step('最终检查：无脚本异常/控制台错误；存档版本、随机状态与核心系统可用', async () => {
  assert.deepEqual(page.errors, [], '页面不应出现脚本异常或 console error');
  const s = await getState();
  assert.equal(s.phase, 'playing'); assert.equal(s.coins, 40); assert.equal(s.level, 1);
  assert.equal(s.orders.painter.status, 'coming');
  assert.ok(s.customerIdentities.painter.displayName);
  assert.equal(s.assistant.hired, false);
  const version = await evaluate(`JSON.parse(localStorage.getItem('taiguang_flower_house_save')).version`);
  assert.equal(version, 1);
  console.log('    · 结束状态：Lv.' + s.level + ' / ' + s.coins + ' 金 / 花种 ' + s.unlocked.plants.join(','));
});

(async () => {
  console.log('\n苔光花屋 · 电脑端浏览器端到端测试（随机订单 / 解锁 / 存档）\n');
  page = await launch({ profileTag: 'e2e-new', port: 9350 });
  cdp = page.cdp;
  try {
    if (!page.ready) throw new Error('页面未就绪：' + page.stderr().slice(-1500));
    for (const st of steps) {
      const t0 = Date.now();
      try {
        await st.fn(); passed++;
        console.log(`  ✓ ${st.name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      } catch (err) {
        console.error(`  ✗ ${st.name}`); console.error(err && err.stack || err);
        try { console.error('    页面状态：', JSON.stringify(await getState()).slice(0, 2600)); } catch (e) {}
        try { console.error('    界面文本：', (await evaluate(`document.querySelector('#toasts').innerText + ' | ' + document.querySelector('#prompt').innerText`)).slice(0, 800)); } catch (e) {}
        try { await page.shot(path.join(SHOTS, '99-e2e-failure.png')); } catch (e) {}
        throw err;
      }
    }
    console.log(`\n浏览器端到端测试全部通过：${passed} / ${steps.length} 项 ✓`);
    console.log('控制台错误数：', page.errors.length);
  } catch (err) {
    console.error('\nE2E 失败：', err && err.message || err);
    console.error('页面 errors：', page.errors);
    try { console.error('stderr tail：', page.stderr().slice(-1200)); } catch (e) {}
    process.exitCode = 1;
  } finally { await page.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });

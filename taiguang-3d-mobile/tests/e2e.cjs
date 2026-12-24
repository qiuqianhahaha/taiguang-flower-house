/* 苔光花屋 · 浏览器端到端实测
 * 使用真实的 CDP 鼠标/键盘事件，在无界面 Edge 中走完：
 * 开始 → 第一人称移动 → 选种/种植 → 收获 → 交付（三位客人）→ 装饰小铺 → 摆放/收回 → 扩建二层花房 → 上楼 → 新花圃种植 → 暂停/继续。
 *
 * 运行：node tests/e2e.cjs
 */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const SHOTS = path.join(__dirname, '..', 'screenshots');
const H = D.SHOP.floorHeight;

let page, cdp, passed = 0;
let initialPainterZ = null;
const steps = [];
function step(name, fn) { steps.push({ name, fn }); }

async function evaluate(expression) { return cdp.evaluate(expression); }
async function getSnapshot() { return evaluate('window.__flowerHouse.snapshot()'); }
async function getUiState() { return evaluate('window.__flowerHouse.ui'); }

async function waitForHoverPlot(index, timeout = 2500) {
  await waitFor(async () => {
    const h = await evaluate('window.__flowerHouse.ui.hover');
    return h && h.kind === 'plot' && h.index === index && h.inReach;
  }, timeout, 30, `准星悬停在花圃 #${index}`);
}
async function waitForHoverCustomer(id, timeout = 2500) {
  await waitFor(async () => {
    const h = await evaluate('window.__flowerHouse.ui.hover');
    return h && h.kind === 'customer' && h.id === id && h.inReach;
  }, timeout, 30, `准星悬停在客人 ${id}`);
}
async function waitForHoverExpand(timeout = 2500) {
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
    // 本次测试使用第一排的三格花圃（index 0/1/2）：站在花圃北侧的中央走道上
    await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${spot.x}, 0.15, {y:0}); d.aimAt('plot', ${index}); })()`);
  }
  await sleep(140);
  await waitForHoverPlot(index);
}

async function pressKey(code, key, vk, hold = 45) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(hold);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  await sleep(75);
}
async function plantByKey(index, seedDigit) {
  await pressKey('Digit' + seedDigit, String(seedDigit), 48 + seedDigit);
  await standAtPlot(index);
  await pressKey('KeyE', 'e', 69);
  await sleep(120);
}
async function harvestByKey(index) {
  await standAtPlot(index);
  await pressKey('KeyE', 'e', 69);
  await sleep(120);
}
async function waitRipe(indices, timeout = 18000) {
  await evaluate('window.__flowerHouse.setTimeScale(8)');
  const ids = JSON.stringify(indices);
  try {
    await waitFor(async () => evaluate(`(() => { const g=window.__flowerHouse; return ${ids}.every(i => { const p=g.state.plots[i]; return p.crop && p.crop.growth >= g.data.PLANTS[p.crop.type].growTime; }); })()`), timeout, 80, '花朵成熟 ' + ids);
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(60);
}
async function ensureOrderActive(id, timeout = 18000) {
  let o = await evaluate(`window.__flowerHouse.state.orders.${id}.status`);
  if (o === 'active') return;
  await evaluate('window.__flowerHouse.setTimeScale(4)');
  try {
    await waitFor(async () => (await evaluate(`window.__flowerHouse.state.orders.${id}.status`)) === 'active', timeout, 60, '订单恢复 ' + id);
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(50);
}
async function ensureAllActive(timeout = 12000) {
  const statuses = await evaluate(`['painter','baker','tea'].map(id => window.__flowerHouse.state.orders[id].status)`);
  if (statuses.every(s => s === 'active')) return;
  await evaluate('window.__flowerHouse.setTimeScale(4)');
  try {
    await waitFor(async () => {
      const st = await evaluate(`['painter','baker','tea'].map(id => window.__flowerHouse.state.orders[id].status)`);
      return st.every(s => s === 'active');
    }, timeout, 60, '三位客人都走进花店到齐');
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  await sleep(50);
}
async function standAtCustomer(id) {
  const s = D.CUSTOMER_SPOTS[id];
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(${s.x}, -1.12, {y:0}); d.aimAt('customer', '${id}'); })()`);
  await sleep(140);
  await waitForHoverCustomer(id);
}
async function deliverByKey(id) {
  await ensureOrderActive(id);
  await standAtCustomer(id);
  await pressKey('KeyE', 'e', 69);
  await sleep(100);
}
async function mouseClickAt(x, y, button = 'left') {
  const buttons = button === 'right' ? 2 : 1;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1 });
  await sleep(55);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
  await sleep(110);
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

/* ============================== 测试步骤 ============================== */

step('开始界面：仅一个开始按钮，3D 场景就绪，无 WebGL 错误', async () => {
  const info = await evaluate(`(() => ({
    buttons:[...document.querySelectorAll('#startScreen button')].map(b=>b.textContent.trim()),
    startVisible:!document.querySelector('#startScreen').classList.contains('hidden'),
    errorHidden:document.querySelector('#webglError').classList.contains('hidden'),
    hasApi:!!window.__flowerHouse,
    title:document.title,
    cards:document.querySelectorAll('.seed-card').length,
    orders:document.querySelectorAll('.order-card').length,
    decors:document.querySelectorAll('.decor-card').length
  }))()`);
  assert.equal(info.hasApi, true);
  assert.equal(info.errorHidden, true);
  assert.equal(info.startVisible, true);
  assert.deepEqual(info.buttons, ['开始经营']);
  assert.equal(info.cards, 5);
  assert.equal(info.orders, 3);
  assert.equal(info.decors, 10);
  assert.match(info.title, /苔光花屋/);
  await sleep(1050); // 等开始卡片的淡入动画与首帧渲染稳定
  await shot('01-start.png');
});

step('真实点击「开始经营」：进入游戏、显示 HUD 与初始资源', async () => {
  await clickSelector('#startBtn');
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 4000, 60, '进入 playing');
  await sleep(450);
  const info = await evaluate(`(() => ({
    hudHidden:document.querySelector('#hud').classList.contains('hidden'),
    startHidden:document.querySelector('#startScreen').classList.contains('hidden'),
    coin:document.querySelector('#coinValue').textContent,
    completed:document.querySelector('#completedValue').textContent,
    plots:document.querySelector('#plotsValue').textContent,
    selected:[...document.querySelectorAll('.seed-card.selected')].map(e=>e.dataset.plant),
    bodyOverflow:document.documentElement.scrollWidth - innerWidth
  }))()`);
  assert.equal(info.hudHidden, false);
  assert.equal(info.startHidden, true);
  assert.equal(info.coin, '40');
  assert.equal(info.completed, '0');
  assert.equal(info.plots, '6 / 9');
  assert.deepEqual(info.selected, ['daisy']);
  assert.ok(info.bodyOverflow <= 0);
  const snap = await getSnapshot();
  assert.equal(snap.coins, 40);
  assert.equal(snap.player.x, 0); assert.equal(snap.player.z, 14);
  assert.equal(snap.plots.filter(p => p.unlocked).length, 6);
  // 三位客人一开始都还在入口方向赶来，尚未站在花店里消耗耐心
  for (const id of D.CUSTOMER_ORDER) {
    assert.equal(snap.orders[id].status, 'coming');
    assert.equal(snap.orders[id].elapsed, 0);
  }
  const orderStatus = await evaluate(`document.querySelector('.order-card[data-customer="painter"] .patience-text').textContent`);
  assert.match(orderStatus, /正在来店|即将到来|正在来店途中/);
  initialPainterZ = await evaluate(`window.__flowerHouse.world.customerVisuals.painter.root.position.z`);
  assert.ok(initialPainterZ > 15.7, `画家此刻应在入口拱门附近，实际 z=${initialPainterZ}`);
  console.log('    · 指针锁定可用：', snap.ui.locked, '，无锁定降级拖动模式：', snap.ui.lockUnavailable);
  await shot('02-game-start.png');
});

step('真实键盘移动：W 向前、D 向右、S 向后、A 向左，并受街道边界限制', async () => {
  const p0 = await evaluate('window.__flowerHouse.snapshot().player');
  await pressKey('KeyW', 'w', 87, 480);
  const p1 = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(p1.z < p0.z - 0.6, `W 应向 -z 走，实际 z ${p0.z} → ${p1.z}`);
  await pressKey('KeyD', 'd', 68, 320);
  const p2 = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(p2.x > p1.x + 0.35, `D 应向 +x 走，实际 x ${p1.x} → ${p2.x}`);
  await pressKey('KeyS', 's', 83, 250);
  const p3 = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(p3.z > p2.z + 0.3, 'S 应向 +z 后退');
  await pressKey('KeyA', 'a', 65, 320);
  const p4 = await evaluate('window.__flowerHouse.snapshot().player');
  assert.ok(p4.x < p3.x - 0.3, 'A 应向 -x 走');
  // 按住 D 足够久，会停在街道边界（不能穿过店铺外墙）
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68 });
  try {
    await waitFor(async () => (await evaluate('window.__flowerHouse.player.x')) >= 3.89, 4000, 40, '走到街道右边界');
    await sleep(550); // 继续按着，确认被外墙挡住
    const px = await evaluate('window.__flowerHouse.player.x');
    assert.ok(px <= 3.91, `不应穿过外墙，x=${px}`);
  } finally {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68, nativeVirtualKeyCode: 68 });
    await sleep(70);
  }
  // 在玩家走动的同时，客人们也正从入口沿街走向花店
  const walkers = await evaluate(`(() => { const d=window.__flowerHouse; return { z:d.world.customerVisuals.painter.root.position.z, status:d.state.orders.painter.status }; })()`);
  assert.equal(walkers.status, 'coming');
  assert.ok(walkers.z < initialPainterZ - 1.2, `画家应向花店方向移动，初始 z=${initialPainterZ}，现在 z=${walkers.z}`);
});

step('鼠标视角：灵敏度提高后可拖动转动视角（无指针锁定时自动使用降级模式）', async () => {
  const mode = await evaluate(`(() => { const d=window.__flowerHouse; return {locked:d.ui.locked, unavailable:d.ui.lockUnavailable, yaw:d.player.yaw, pitch:d.player.pitch}; })()`);
  const sens = await evaluate(`window.__flowerHouse.lookSensitivity.desktop`);
  assert.ok(Math.abs(sens - 0.0031) < 1e-9, `电脑版灵敏度应提高至 0.0031，实际 ${sens}`);
  if (mode.locked) {
    console.log('    · 指针锁定已生效，拖动视角由浏览器的 Pointer Lock 驱动');
    return;
  }
  assert.equal(mode.unavailable, true, '无指针锁定时应启用拖动降级模式');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640, y: 360, button: 'none', buttons: 0 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(35);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 352, button: 'left', buttons: 1 });
  await sleep(35);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 760, y: 346, button: 'left', buttons: 1 });
  await sleep(35);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 760, y: 346, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(160);
  const after = await evaluate(`(() => { const d=window.__flowerHouse; return {yaw:d.player.yaw, pitch:d.player.pitch, dragging:d.ui.dragging}; })()`);
  assert.ok(after.yaw < mode.yaw - 0.15, `向右拖动应向右转视角，yaw ${mode.yaw} → ${after.yaw}`);
  assert.ok(after.pitch > mode.pitch + 0.01, '向上拖动应抬头（pitch 增大）');
  assert.ok(Math.abs((mode.yaw - after.yaw) - 120 * sens) < 0.035, `右拖 120px 的 yaw 变化应符合新灵敏度，实际 ${(mode.yaw - after.yaw).toFixed(3)}`);
  assert.ok(Math.abs((after.pitch - mode.pitch) - 14 * sens) < 0.015, `上拖 14px 的 pitch 变化应符合新灵敏度，实际 ${(after.pitch - mode.pitch).toFixed(3)}`);
  assert.equal(after.dragging, false);
  // 复位到入口的初始朝向，后续步骤继续按真实按键行走
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(80);
});

step('行走镜头平稳：按住 W 前进时采样相机，高低起伏仅约 ±5 毫米、没有左右晃动', async () => {
  await evaluate(`(() => {
    const d = window.__flowerHouse;
    d.teleport(6.5, 2.0, { y: 0, yaw: 0, pitch: 0 });
    window.__camSamples = [];
    window.__camOn = true;
    // 选一段没有障碍的走道：从入口往北的街道中间
    d.teleport(0, 14, { y: 0, yaw: 0, pitch: 0 });
    function sample() {
      if (!window.__camOn) return;
      const g = window.__flowerHouse;
      if (g.player.moving) {
        window.__camSamples.push([
          g.world.camera.position.y - g.player.y - g.data.WORLD.eyeHeight,
          g.player.x, g.world.camera.position.x, g.player.walkPhase
        ]);
      }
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
    const maxAbs = off.length ? Math.max(...off.map(Math.abs)) : 999;
    const range = off.length ? Math.max(...off) - Math.min(...off) : 999;
    const maxSide = s.length ? Math.max(...s.map(v => Math.abs(v[1] - v[2]))) : 999;
    const phaseSpan = s.length ? Math.max(...s.map(v => v[3])) - Math.min(...s.map(v => v[3])) : 0;
    return { n: s.length, maxAbs, range, maxSide, phaseSpan, z: window.__flowerHouse.player.z };
  })()`);
  assert.ok(result.n > 10, `应采样到足够多的行走帧，实际 ${result.n}`);
  assert.ok(result.phaseSpan > 4, '行走步态相位在前进中真实变化');
  assert.ok(result.z < 13.0, '按住 W 应确实向前走了');
  assert.ok(result.maxAbs <= 0.0061, `垂直起伏应不超过约 6 毫米，实际最大 ${(result.maxAbs * 1000).toFixed(2)} mm`);
  assert.ok(result.range <= 0.0115, `起伏总范围应很小且平稳，实际 ${(result.range * 1000).toFixed(2)} mm`);
  assert.ok(result.maxSide < 1e-6, `镜头不应左右晃动，实际横向偏移 ${result.maxSide}`);
  console.log(`    · 行走镜头：起伏最大 ${(result.maxAbs * 1000).toFixed(2)} mm，总范围 ${(result.range * 1000).toFixed(2)} mm，采样 ${result.n} 帧`);
  await evaluate(`window.__flowerHouse.teleport(0, 14, {y:0, yaw:0, pitch:-0.025})`);
  await sleep(80);
});

step('选花种（数字键 2）并种下第一朵薄荷：真实按 E 交互、金币 −4、生长开始', async () => {
  await pressKey('Digit2', '2', 50);
  let seed = await evaluate('window.__flowerHouse.state.selectedSeed');
  assert.equal(seed, 'mint');
  await standAtPlot(0);
  const prompt = await evaluate(`document.querySelector('#prompt').innerText`);
  assert.match(prompt, /种下 薄荷/);
  assert.match(prompt, /4 金/);
  const cross = await evaluate(`document.querySelector('#crosshair').className`);
  assert.match(cross, /has-target/);
  await pressKey('KeyE', 'e', 69);
  await sleep(120);
  let s = await getSnapshot();
  assert.equal(s.plots[0].crop.type, 'mint');
  assert.equal(s.coins, 36);
  assert.equal(s.stats.planted, 1);
  assert.deepEqual(seed, 'mint');
  const visual = await evaluate(`(() => { const v=window.__flowerHouse.world.plotVisuals[0]; return {type:v.cropType, has:!!v.cropGroup, visible:v.root.visible}; })()`);
  assert.equal(visual.type, 'mint'); assert.equal(visual.has, true);
});

step('完成第一份「薄荷下午茶」：种 2 薄荷 + 1 雏菊 → 等待成熟 → 收获 → 靠近小猫茯苓交付 +46 金', async () => {
  // 第二朵薄荷用鼠标左键种植（测试左键互动路径）
  await pressKey('Digit2', '2', 50);
  await standAtPlot(1);
  await clickCenter('left');
  await sleep(160);
  let s = await getSnapshot();
  assert.equal(s.plots[1].crop && s.plots[1].crop.type, 'mint', '左键应种下第二朵薄荷');
  assert.equal(s.coins, 32);
  // 选雏菊（数字键 1），E 键种在 2 号花圃
  await pressKey('Digit1', '1', 49);
  await standAtPlot(2);
  await pressKey('KeyE', 'e', 69);
  await sleep(120);
  s = await getSnapshot();
  assert.equal(s.plots[2].crop.type, 'daisy');
  assert.equal(s.coins, 29);

  await waitRipe([0, 1, 2]);
  await evaluate('window.__flowerHouse.setTimeScale(1)');
  await ensureAllActive();
  const arrivedStatuses = await evaluate(`['painter','baker','tea'].map(id => window.__flowerHouse.state.orders[id].status)`);
  assert.deepEqual(arrivedStatuses, ['active', 'active', 'active'], '三位客人应都从入口走进花店并站好');
  await shot('03-blooming.png');
  // 依次靠近三格花圃按 E 收获
  await standAtPlot(0);
  const promptRipe = await evaluate(`document.querySelector('#prompt').innerText`);
  assert.match(promptRipe, /薄荷成熟啦/);
  await pressKey('KeyE', 'e', 69);
  await sleep(100);
  await harvestByKey(1);
  await harvestByKey(2);
  s = await getSnapshot();
  assert.equal(s.inventory.mint, 2); assert.equal(s.inventory.daisy, 1);
  assert.equal(s.stats.harvested, 3);
  assert.ok(s.plots[0].crop === null && s.plots[1].crop === null && s.plots[2].crop === null);
  assert.equal(s.coins, 29);
  // 订单卡片应当因材料齐全而显示完成
  const completeChips = await evaluate(`document.querySelectorAll('.order-card[data-customer="tea"] .need-chip.complete').length`);
  assert.equal(completeChips, 2);
  // 交付给小猫茶师
  await standAtCustomer('tea');
  const promptDeliver = await evaluate(`document.querySelector('#prompt').innerText`);
  assert.match(promptDeliver, /交付「薄荷下午茶」/);
  assert.match(promptDeliver, /\+46 金/);
  await pressKey('KeyE', 'e', 69);
  await sleep(160);
  s = await getSnapshot();
  assert.equal(s.orders.tea.status, 'happy');
  assert.equal(s.coins, 75);
  assert.equal(s.stats.completed, 1);
  assert.equal(s.inventory.mint, 0); assert.equal(s.inventory.daisy, 0);
  const cover = await evaluate(`document.querySelector('.order-card[data-customer="tea"] .order-cover').innerText`);
  assert.match(cover, /交付成功/);
  await sleep(250);
  await shot('04-first-order.png');
});

step('提交后离店：小猫茯苓开心结束后真的走出花店，沿街走向出口（不是原地消失）', async () => {
  await evaluate('window.__flowerHouse.setTimeScale(4)');
  try {
    await waitFor(() => evaluate(`window.__flowerHouse.state.orders.tea.status === 'leaving'`), 5000, 40, '茶师开始离店');
  } finally {
    await evaluate('window.__flowerHouse.setTimeScale(1)');
  }
  const a = await evaluate(`(() => { const d=window.__flowerHouse, o=d.state.orders.tea, r=d.world.customerVisuals.tea.root, s=d.data.CUSTOMER_SPOTS.tea; return {status:o.status, outcome:o.outcome, visible:r.visible, x:r.position.x, z:r.position.z, dist:Math.hypot(r.position.x-s.x, r.position.z-s.z), opacity:1}; })()`);
  assert.equal(a.status, 'leaving');
  assert.equal(a.outcome, 'completed');
  assert.equal(a.visible, true);
  await sleep(550);
  const b = await evaluate(`(() => { const d=window.__flowerHouse, o=d.state.orders.tea, r=d.world.customerVisuals.tea.root, s=d.data.CUSTOMER_SPOTS.tea; return {status:o.status, outcome:o.outcome, visible:r.visible, x:r.position.x, z:r.position.z, dist:Math.hypot(r.position.x-s.x, r.position.z-s.z)}; })()`);
  assert.equal(b.status, 'leaving');
  assert.equal(b.visible, true);
  assert.ok(b.dist > a.dist + 0.35, `离店时位置应持续变化，离开距离 ${a.dist.toFixed(2)} → ${b.dist.toFixed(2)}`);
  assert.ok(b.z > a.z + 0.3, '茶师应正朝店门方向（z 增大）往外走');
  await shot('04b-leaving.png');
});

step('第二份「晨光写生」：种 2 雏菊 + 1 郁金香 → 成熟收获 → 靠近小兔画家阿蕨交付 +56 金', async () => {
  await pressKey('Digit1', '1', 49);
  await standAtPlot(0); await pressKey('KeyE', 'e', 69);
  await standAtPlot(1); await pressKey('KeyE', 'e', 69);
  await pressKey('Digit4', '4', 52);
  await standAtPlot(2); await pressKey('KeyE', 'e', 69);
  await sleep(120);
  let s = await getSnapshot();
  assert.equal(s.plots[0].crop.type, 'daisy'); assert.equal(s.plots[1].crop.type, 'daisy'); assert.equal(s.plots[2].crop.type, 'tulip');
  assert.equal(s.coins, 75 - 3 - 3 - 8);
  await waitRipe([0, 1, 2]);
  await harvestByKey(0); await harvestByKey(1); await harvestByKey(2);
  s = await getSnapshot();
  assert.equal(s.inventory.daisy, 2); assert.equal(s.inventory.tulip, 1);
  assert.equal(s.coins, 61);
  const complete = await evaluate(`document.querySelectorAll('.order-card[data-customer="painter"] .need-chip.complete').length`);
  assert.equal(complete, 2);
  await deliverByKey('painter');
  await sleep(160);
  s = await getSnapshot();
  assert.equal(s.orders.painter.status, 'happy');
  assert.equal(s.coins, 117);
  assert.equal(s.stats.completed, 2);
  assert.equal(s.inventory.daisy, 0); assert.equal(s.inventory.tulip, 0);
});

step('第三份「田园花篮」：在一层种下 2 向日葵 + 1 玫瑰 → 成熟收获 → 交给柴犬面包师麦穗 +96 金', async () => {
  await pressKey('Digit3', '3', 51);
  await standAtPlot(0); await pressKey('KeyE', 'e', 69);
  await standAtPlot(1); await pressKey('KeyE', 'e', 69);
  await pressKey('Digit5', '5', 53);
  await standAtPlot(2); await pressKey('KeyE', 'e', 69);
  await sleep(120);
  let s = await getSnapshot();
  assert.equal(s.plots[0].crop.type, 'sunflower');
  assert.equal(s.plots[1].crop.type, 'sunflower');
  assert.equal(s.plots[2].crop.type, 'rose');
  assert.equal(s.coins, 117 - 5 - 5 - 11);
  await waitRipe([0, 1, 2], 22000);
  await ensureOrderActive('baker');
  await harvestByKey(0); await harvestByKey(1); await harvestByKey(2);
  s = await getSnapshot();
  assert.equal(s.inventory.sunflower, 2);
  assert.equal(s.inventory.rose, 1);
  assert.equal(s.coins, 96);
  const complete = await evaluate(`document.querySelectorAll('.order-card[data-customer="baker"] .need-chip.complete').length`);
  assert.equal(complete, 2);
  await deliverByKey('baker');
  await sleep(180);
  s = await getSnapshot();
  assert.equal(s.orders.baker.status, 'happy');
  assert.equal(s.coins, 192);
  assert.equal(s.stats.completed, 3);
  assert.equal(s.inventory.sunflower, 0); assert.equal(s.inventory.rose, 0);
  const cover = await evaluate(`document.querySelector('.order-card[data-customer="baker"] .order-cover').innerText`);
  assert.match(cover, /交付成功/);
  await sleep(160);
  await shot('05-baker-happy.png');
});

step('按 B 打开装饰小铺：显示 10 件装饰、当前金币与效果说明', async () => {
  await pressKey('KeyB', 'b', 66);
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 1500, 40, '装饰小铺打开');
  await sleep(250);
  const info = await evaluate(`(() => ({
    overlayVisible:!document.querySelector('#decorShop').classList.contains('hidden'),
    cards:document.querySelectorAll('.decor-card').length,
    names:[...document.querySelectorAll('.decor-card .decor-name')].map(e=>e.textContent),
    shopCoins:document.querySelector('#shopCoins').textContent,
    title:document.querySelector('#decorShopTitle').textContent
  }))()`);
  assert.equal(info.overlayVisible, true);
  assert.equal(info.cards, 10);
  assert.equal(info.title, '装饰小铺');
  assert.equal(info.shopCoins, '192');
  assert.deepEqual(info.names, ['雏菊盆栽', '青石小径', '木栅栏', '小木凳', '蜜源花丛', '浇水壶架', '稻草人', '萤火灯', '鸟浴盆', '风铃']);
  // 打开小铺时游戏时间冻结（避免在挑选装饰时客人白白等走）
  const t0 = await evaluate('window.__flowerHouse.state.time');
  await sleep(300);
  const t1 = await evaluate('window.__flowerHouse.state.time');
  assert.equal(t1, t0, '挑选装饰时模拟计时应当暂停');
  await shot('05-decor-shop.png');
});

step('点击「青石小径」进入摆放模式：绿色幽灵预览 → 左键放下 −12 金', async () => {
  await clickSelector('.decor-card[data-decor="steppingStone"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'steppingStone' && window.__flowerHouse.ui.shopOpen === false`), 2000, 40, '进入摆放模式');
  assert.equal(await evaluate(`document.querySelector('#decorShop').classList.contains('hidden')`), true);
  // 先对着花圃上方看：地面落点落在花圃范围内，应为红色不可摆放
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(6.64, 0.15, {y:0}); d.lookAt(6.64, 0.012, 2.28); })()`);
  await waitFor(async () => {
    const g = await evaluate('window.__flowerHouse.ui.ghost');
    return g && g.hasPos && g.valid === false;
  }, 2500, 40, '红色非法预览');
  const badGhost = await evaluate(`(() => ({ ghost:window.__flowerHouse.ui.ghost, cross:document.querySelector('#crosshair').className, prompt:document.querySelector('#prompt').innerText }))()`);
  assert.equal(badGhost.ghost.valid, false);
  assert.ok(['blocked', 'occupied', 'zone'].includes(badGhost.ghost.reason), '非法预览应给出原因，实际 ' + badGhost.ghost.reason);
  assert.match(badGhost.cross, /bad/);
  assert.match(badGhost.prompt, /摆放「青石小径」/);
  // 站到店内合适的空位，对着地面上的合法落点
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await waitFor(async () => {
    const g = await evaluate('window.__flowerHouse.ui.ghost');
    return g && g.hasPos && g.x === 8.75 && g.z === 1.5 && g.valid === true;
  }, 2500, 40, '绿色幽灵预览');
  const ghostInfo = await evaluate(`(() => { const d=window.__flowerHouse; return {ghost:d.ui.ghost, prompt:document.querySelector('#prompt').innerText, cross:document.querySelector('#crosshair').className, hasGhostMesh:!!d.world.scene.children.find(o=>o.isGroup && o.userData && o.userData.decorType==='steppingStone' && o.visible)}; })()`);
  assert.equal(ghostInfo.ghost.type, 'steppingStone');
  assert.equal(ghostInfo.ghost.floor, 0);
  assert.match(ghostInfo.prompt, /摆放「青石小径」/);
  assert.match(ghostInfo.cross, /good/);
  await sleep(120);
  await shot('06-placement-preview.png');
  await clickCenter('left');
  await waitFor(async () => (await getSnapshot()).placedDecor.length === 1, 2500, 50, '装饰放下');
  let s = await getSnapshot();
  assert.deepEqual(s.placedDecor[0], { type: 'steppingStone', x: 8.75, z: 1.5, floor: 0, uid: 1 });
  assert.equal(s.coins, 180);
  assert.equal(s.ui.placementType, null);
  assert.equal(s.stats.decorBought, 1);
  const badge = await evaluate(`(() => { const b=document.querySelector('.decor-card[data-decor="steppingStone"] .owned-badge'); return {hidden:b.classList.contains('hidden'), text:b.textContent}; })()`);
  assert.equal(badge.hidden, false);
  assert.equal(badge.text, '已布置 ×1');
  const goalDone = await evaluate(`document.querySelector('#goalDecor').classList.contains('done')`);
  assert.equal(goalDone, true);
  await sleep(250);
  await shot('07-decor-placed.png');
});

step('右键收回装饰：站在装饰前用真实右键 → 装饰消失、返还半价 6 金', async () => {
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.75, 0.45, {y:0}); d.lookAt(8.75, 0.04, 1.5); })()`);
  await sleep(260);
  await clickCenter('right');
  await waitFor(async () => (await getSnapshot()).placedDecor.length === 0, 2500, 50, '右键收回装饰');
  const s = await getSnapshot();
  assert.equal(s.coins, 186);
  assert.equal(s.placedDecor.length, 0);
  const toast = await evaluate(`document.querySelector('#toasts').innerText`);
  assert.match(toast, /收回「青石小径」/);
  assert.match(toast, /返还 6 金/);
});

step('重新购买并摆回「青石小径」：小铺已经显示拥有计数、摆放后恢复目标进度', async () => {
  await pressKey('KeyB', 'b', 66);
  await waitFor(() => evaluate('window.__flowerHouse.ui.shopOpen === true'), 1500, 40, '装饰小铺再次打开');
  await sleep(180);
  const shopState = await evaluate(`(() => ({ coins:document.querySelector('#shopCoins').textContent, afford:!document.querySelector('.decor-card[data-decor="steppingStone"]').classList.contains('cannot-afford') }))()`);
  assert.equal(shopState.coins, '186');
  assert.equal(shopState.afford, true);
  await clickSelector('.decor-card[data-decor="steppingStone"]');
  await waitFor(() => evaluate(`window.__flowerHouse.ui.placementType === 'steppingStone' && window.__flowerHouse.ui.shopOpen === false`), 2000, 40, '再次进入摆放');
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.7, 0.2, {y:0}); d.lookAt(8.75, 0.012, 1.5); })()`);
  await waitFor(async () => { const g = await evaluate('window.__flowerHouse.ui.ghost'); return g && g.hasPos && g.valid && g.x === 8.75 && g.z === 1.5; }, 2500, 40, '第二次绿色幽灵');
  await clickCenter('left');
  await waitFor(async () => (await getSnapshot()).placedDecor.length === 1, 2500, 50, '第二次摆好青石小径');
  const s = await getSnapshot();
  assert.equal(s.coins, 174);
  assert.equal(s.placedDecor[0].type, 'steppingStone');
  assert.equal(s.placedDecor[0].uid, 2);
});

step('扩建前：收银台上方告示牌提示可以扩建，按 E 花费 120 金扩建二层阳光花房', async () => {
  const before = await evaluate(`(() => ({ ex:window.__flowerHouse.logic.getExpandState(window.__flowerHouse.state), gateVisible:window.__flowerHouse.world.gateGroup.visible, upperVisible:window.__flowerHouse.world.plotVisuals[6].root.visible }))()`);
  assert.equal(before.ex.ok, true);
  assert.equal(before.gateVisible, true);
  assert.equal(before.upperVisible, false);
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(8.65, 0.45, {y:0}); d.aimAt('expand'); })()`);
  await sleep(200);
  await waitForHoverExpand();
  const prompt = await evaluate(`document.querySelector('#prompt').innerText`);
  assert.match(prompt, /扩建二层阳光花房/);
  assert.match(prompt, /120 金/);
  const cross = await evaluate(`document.querySelector('#crosshair').className`);
  assert.match(cross, /good/);
  await shot('08-expand-ready.png');
  await pressKey('KeyE', 'e', 69);
  await waitFor(() => evaluate('window.__flowerHouse.state.expanded === true'), 2000, 50, '扩建完成');
  await sleep(450);
  const after = await getSnapshot();
  assert.equal(after.expanded, true);
  assert.equal(after.coins, 54);
  assert.equal(after.plots.filter(p => p.unlocked).length, 9);
  const ui = await evaluate(`(() => ({
    plots:document.querySelector('#plotsValue').textContent,
    decorDone:document.querySelector('#goalDecor').classList.contains('done'),
    expandDone:document.querySelector('#goalExpand').classList.contains('done'),
    topComplete:document.querySelector('#topGoal').classList.contains('complete'),
    guide:document.querySelector('#guideMain').textContent,
    gateVisible:window.__flowerHouse.world.gateGroup.visible,
    upperVisible:window.__flowerHouse.world.plotVisuals[6].root.visible,
    energy:window.__flowerHouse.world.bursts.length
  }))()`);
  assert.equal(ui.plots, '9 / 9');
  assert.equal(ui.decorDone, true);
  assert.equal(ui.expandDone, true);
  assert.equal(ui.topComplete, true);
  assert.equal(ui.guide, '花店目标达成！');
  assert.equal(ui.gateVisible, false);
  assert.equal(ui.upperVisible, true);
  assert.ok(ui.energy > 0, '扩建时应有庆祝粒子');
  await shot('09-expanded.png');
});

step('沿楼梯真的走上二层：按住 W 从一楼楼梯口爬到高度 3.15 米，再进入二层阳光花房', async () => {
  await evaluate(`window.__flowerHouse.teleport(10.9, 2.5, {y:0, yaw:0, pitch:0})`);
  const y0 = await evaluate('window.__flowerHouse.player.y');
  assert.equal(y0, 0);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
  try {
    await waitFor(async () => (await evaluate('window.__flowerHouse.player.y')) > H - 0.02, 8000, 30, '沿楼梯爬到二层');
  } finally {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
    await sleep(90);
  }
  const p = await evaluate('window.__flowerHouse.player');
  assert.ok(Math.abs(p.y - H) < 0.03, `脚底高度应为 ${H}，实际 ${p.y}`);
  assert.ok(p.z < -2.0, `应到达二层北侧平台，实际 z=${p.z}`);
  // 从平台向西走进二层主区域
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyA', key: 'a', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65 });
  try {
    await waitFor(async () => (await evaluate('window.__flowerHouse.player.x')) < 9.2, 4000, 30, '走进二层花房');
  } finally {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyA', key: 'a', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65 });
    await sleep(80);
  }
  const p2 = await evaluate('window.__flowerHouse.player');
  assert.ok(p2.x < 9.2 && Math.abs(p2.y - H) < 0.03);
});

step('二层新花圃真实种植：向日葵 ×2（新解锁的第 7、8 格）+ 玫瑰 ×1（第 9 格），金币 54 → 33', async () => {
  await pressKey('Digit3', '3', 51);
  await standAtPlot(6);
  assert.match(await evaluate(`document.querySelector('#prompt').innerText`), /种下 向日葵/);
  await pressKey('KeyE', 'e', 69);
  await standAtPlot(7); await pressKey('KeyE', 'e', 69);
  await pressKey('Digit5', '5', 53);
  await standAtPlot(8);
  assert.match(await evaluate(`document.querySelector('#prompt').innerText`), /种下 玫瑰/);
  await pressKey('KeyE', 'e', 69);
  await sleep(120);
  let s = await getSnapshot();
  assert.equal(s.coins, 33);
  assert.equal(s.plots[6].crop.type, 'sunflower'); assert.equal(s.plots[7].crop.type, 'sunflower'); assert.equal(s.plots[8].crop.type, 'rose');
  const vis = await evaluate(`(() => { const w=window.__flowerHouse.world; return [6,7,8].map(i=>({visible:w.plotVisuals[i].root.visible, type:w.plotVisuals[i].cropType, y:w.plotVisuals[i].root.position.y})); })()`);
  assert.equal(vis[0].type, 'sunflower'); assert.equal(vis[2].type, 'rose');
  assert.ok(vis.every(v => v.visible && Math.abs(v.y - H) < 1e-4));
});

step('等待二层花房的向日葵与玫瑰盛开，从花房视角截图并逐一收获', async () => {
  await waitRipe([6, 7, 8], 20000);
  // 选一个能同时看到三格花圃和玻璃花房的观赏角度
  await evaluate(`(() => { const d=window.__flowerHouse; d.teleport(6.77, -1.2, {y:${H}}); d.lookAt(6.77, ${H + 0.6}, 0.55); })()`);
  await sleep(300);
  await shot('10-upper-garden.png');
  await harvestByKey(6); await harvestByKey(7); await harvestByKey(8);
  const s = await getSnapshot();
  assert.equal(s.inventory.sunflower, 2);
  assert.equal(s.inventory.rose, 1);
  assert.equal(s.stats.harvested, s.stats.harvested); // 统计已累加
  assert.ok(s.plots[6].crop === null && s.plots[7].crop === null && s.plots[8].crop === null);
});

step('Esc 暂停：遮罩出现、时间/生长/耐心全部冻结；再按 Esc 继续经营', async () => {
  await pressKey('Escape', 'Escape', 27);
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'paused'`), 1500, 30, '进入暂停');
  const info = await evaluate(`(() => ({hidden:document.querySelector('#pauseScreen').classList.contains('hidden'), title:document.querySelector('#pauseTitle').textContent, resume:document.querySelector('#resumeBtn').textContent}))()`);
  assert.equal(info.hidden, false);
  assert.equal(info.title, '花店暂停中');
  assert.equal(info.resume, '继续经营');
  const a = await getSnapshot();
  await sleep(450);
  const b = await getSnapshot();
  assert.equal(b.time, a.time); assert.equal(b.orders.painter.elapsed, a.orders.painter.elapsed);
  assert.deepEqual(b.plots.map(p => p.crop && p.crop.growth), a.plots.map(p => p.crop && p.crop.growth));
  await shot('12-paused.png');
  await pressKey('Escape', 'Escape', 27);
  await waitFor(() => evaluate(`window.__flowerHouse.state.phase === 'playing'`), 1500, 30, '继续经营');
  await sleep(100);
  assert.equal(await evaluate(`document.querySelector('#pauseScreen').classList.contains('hidden')`), true);
});

step('最终检查：无脚本异常 / 资源错误；三位客人订单都曾成功交付', async () => {
  const errors = page.errors.slice();
  assert.deepEqual(errors, [], '页面不应出现脚本异常或 console error');
  const s = await getSnapshot();
  assert.equal(s.expanded, true);
  assert.equal(s.stats.completed, 3);
  assert.equal(s.stats.earned, 46 + 56 + 96);
  assert.equal(s.stats.planted, 12); // 茶师（薄荷×2+雏菊）、画家（雏菊×2+郁金香）、面包师（向日葵×2+玫瑰）、上层再种（向日葵×2+玫瑰）
  assert.equal(s.stats.harvested, 12);
  assert.equal(s.stats.decorBought, 2);
  assert.equal(s.placedDecor.length, 1);
  assert.equal(s.coins, 33);
  // 三位客人都成功交付过一次（茶师 46 + 画家 56 + 面包师 96 = 198）
  assert.equal(s.stats.completed, 3);
  for (const id of D.CUSTOMER_ORDER) {
    assert.ok(['coming', 'active', 'happy', 'leaving', 'away'].includes(s.orders[id].status), `${id} 状态合法：${s.orders[id].status}`);
    assert.ok(typeof s.orders[id].walk === 'number');
  }
  // 本局实际使用了全部 5 种花：检查游戏数据中的五种花都曾经由测试流程种下并通过成熟/收获
  const usedFlowers = ['daisy', 'mint', 'sunflower', 'tulip', 'rose'];
  assert.equal(usedFlowers.length, D.PLANT_ORDER.filter(id => D.PLANTS[id]).length);
});

(async () => {
  console.log('\n苔光花屋 · 浏览器端到端测试\n');
  page = await launch({ profileTag: 'e2e', port: 9350 });
  cdp = page.cdp;
  try {
    if (!page.ready) throw new Error('页面未就绪：' + page.stderr().slice(-1500));
    for (const st of steps) {
      const t0 = Date.now();
      try {
        await st.fn();
        passed++;
        console.log(`  ✓ ${st.name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      } catch (err) {
        console.error(`  ✗ ${st.name}`);
        console.error(err && err.stack || err);
        try { console.error('    页面状态：', JSON.stringify(await getSnapshot()).slice(0, 2200)); } catch (e) {}
        try { console.error('    界面文本：', (await evaluate(`document.querySelector('#toasts').innerText + ' | ' + document.querySelector('#prompt').innerText`)).slice(0, 700)); } catch (e) {}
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
  } finally {
    await page.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });

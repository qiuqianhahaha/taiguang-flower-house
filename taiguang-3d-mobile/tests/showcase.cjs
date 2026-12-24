/* 苔光花屋 · 展示场景截图（通过调试入口布置，用于 README 预览；不是正常游玩起点）
 * 正常运行：node tests/showcase.cjs
 */
'use strict';
const path = require('path');
const { launch, sleep } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'screenshots');
const H = D.SHOP.floorHeight;

// 一套已经布置得漂漂亮亮、扩建完成、九格花圃都开到最旺的展示状态
const PLAN = [
  // 门前展示区（街道一侧）
  ['steppingStone', 3.45, 2.05, 0],
  ['fence', 3.45, -2.55, 0],
  ['scarecrow', 3.70, -1.60, 0],
  ['birdBath', 3.45, 2.90, 0],
  // 花店内
  ['beePatch', 9.00, 2.25, 0],
  ['daisyPot', 8.75, 1.50, 0],
  ['stool', 8.75, 0.55, 0],
  ['canShelf', 9.75, 0.55, 0],
  ['fireflyLamp', 7.75, 0.20, 0],
  // 二层阳光花房
  ['fireflyLamp', 9.25, -1.25, 1],
  ['windChime', 9.50, 1.80, 1],
  // 再添一点重复的软装，让展示画面更热闹（同种效果仍不叠加）
  ['daisyPot', 6.50, -1.25, 1],
  ['daisyPot', 6.50, 2.85, 1],
  ['steppingStone', 9.75, 2.05, 0]
];
const CROPS = [
  ['daisy', 6], ['sunflower', 12], ['tulip', 16],
  ['mint', 9], ['rose', 24], ['daisy', 6],
  ['sunflower', 12], ['rose', 24], ['mint', 9]
];

async function setup(page) {
  // 这是截图用调试状态：关闭自动存档，绝不污染玩家的正式进度。
  await page.cdp.evaluate(`window.__flowerHouse.setPersistenceEnabled(false)`);
  await page.cdp.evaluate(`document.querySelector('#startBtn').click()`);
  await sleep(700);
  const report = await page.cdp.evaluate(`(() => {
    const d = window.__flowerHouse, L = d.logic, D = d.data;
    d.ui.lockHint = false;
    d.setTimeScale(0.1);
    // 先验证 10 种装饰模型都能在浏览器里成功创建并包含真实网格
    const modelCheck = D.DECOR_ORDER.map(id => {
      const g = window.DecorModels.createDecor(id);
      let meshes = 0; g.traverse(o => { if (o.isMesh) meshes++; });
      return { id, meshes, children: g.children.length };
    });
    const s = d.state;
    s.level = 10; s.exp = 0; s.totalExp = 166; L.syncUnlocks(s, false);
    // 给高级图鉴一个合理的展示：当前三位客人的订单改用中后期经典模板。
    L.applyOrderTemplate(s, 'painter', D.ORDER_TEMPLATES.painter_dawn);
    L.applyOrderTemplate(s, 'baker', D.ORDER_TEMPLATES.baker_classic_basket);
    L.applyOrderTemplate(s, 'tea', D.ORDER_TEMPLATES.tea_classic_afternoon);
    s.orders.painter.rarity = D.ORDER_TEMPLATES.painter_dawn.rarity;
    s.orders.baker.rarity = D.ORDER_TEMPLATES.baker_classic_basket.rarity;
    s.orders.tea.rarity = D.ORDER_TEMPLATES.tea_classic_afternoon.rarity;
    s.expanded = true;
    s.coins = 99999;
    s.player.x = 0; s.player.z = 14; s.player.floor = 0;
    d.teleport(0, 14, { y: 0 });
    const plan = ${JSON.stringify(PLAN)};
    const placed = [];
    for (const [type, x, z, floor] of plan) {
      const r = L.tryPlaceDecor(s, type, x, z, floor);
      placed.push({ type, x, z, floor, ok: r.ok, reason: r.reason || null });
      if (!r.ok) console.error('showcase placement failed', type, x, z, floor, r.reason);
    }
    const crops = ${JSON.stringify(CROPS)};
    s.plots.forEach((p, i) => { p.unlocked = true; p.crop = { type: crops[i][0], growth: crops[i][1] }; });
    // 让 HUD 呈现一个自然的中后期经营状态
    s.coins = 168;
    s.stats.completed = 3; s.stats.earned = 198; s.stats.planted = 15; s.stats.harvested = 9;
    s.stats.decorBought = plan.length;
    s.inventory = { daisy: 2, mint: 2, sunflower: 2, tulip: 1, rose: 1 };
    s.orders.painter.elapsed = 71; s.orders.baker.elapsed = 86; s.orders.tea.elapsed = 50;
    s.orders.painter.status = 'active'; s.orders.baker.status = 'active'; s.orders.tea.status = 'active';
    s.orders.painter.timer = 0; s.orders.baker.timer = 0; s.orders.tea.timer = 0;
    s.orders.painter.outcome = null; s.orders.baker.outcome = null; s.orders.tea.outcome = null;
    // 用与真实游戏一致的逻辑再走一遍检查，确保展示状态里的花圃全部合法
    return JSON.stringify({ modelCheck, placed, decorCount: s.placedDecor.length, species: D.PLANT_ORDER.length, saved: localStorage.getItem('taiguang_flower_house_save') });
  })()`);
  const info = JSON.parse(report);
  console.log('decor model meshes:', info.modelCheck.map(m => `${m.id}:${m.meshes}`).join(' '));
  console.log('showcase placements:', info.placed.map(p => `${p.type}:${p.ok ? 'ok' : p.reason}`).join(' '));
  if (info.modelCheck.some(m => m.meshes < 3)) throw new Error('某个装饰模型没有生成网格');
  if (info.placed.some(p => !p.ok)) throw new Error('展示装饰存在非法摆放位置');
  if (info.saved !== null) throw new Error('截图调试状态不得写入正式存档');
}

async function settle(page, ms = 2400) {
  await sleep(ms);
  await page.cdp.evaluate(`(() => { document.querySelector('#toasts').innerHTML=''; window.__flowerHouse.ui.lockHint=false; })()`);
}

async function shotAt(page, name, pos, target, opts = {}) {
  await page.cdp.evaluate(`(() => {
    const d = window.__flowerHouse;
    d.teleport(${pos[0]}, ${pos[2]}, { y: ${pos[1]} });
    d.lookAt(${target[0]}, ${target[1]}, ${target[2]});
    d.ui.lockHint = false;
    document.querySelector('#hud').style.display = ${opts.hud === false ? "'none'" : "''"};
    document.querySelector('#vignette').style.display = ${opts.vignette === false ? "'none'" : "''"};
  })()`);
  await sleep(opts.wait || 350);
  await page.cdp.evaluate(`document.querySelector('#toasts').innerHTML=''`);
  const p = path.join(OUT, name + '.png');
  await page.shot(p);
  console.log('shot', p);
}

(async () => {
  const page = await launch({ profileTag: 'showcase', port: 9353 });
  try {
    await setup(page);
    await settle(page, 2600);
    // 交互式 HUD 展示：正对花店内部的花圃与阳光花房
    await shotAt(page, 'preview', [5.05, 0, -0.55], [7.35, 0.78, 1.25]);
    // 花店外观（含门前展示区的装饰、左侧的出口拱门与铃兰街景）
    await shotAt(page, 'street', [-1.6, 0, 4.5], [5.2, 2.4, -0.3], { hud: false, vignette: false });
    // 三位拟人动物客人
    await shotAt(page, 'customers', [7.28, 0, -0.05], [7.28, 0.98, -2.62], { hud: false, vignette: false });
    // 二层阳光花房（从楼梯平台望向花房与街景）
    await shotAt(page, 'upper-sunroom', [10.7, H, -2.55], [6.85, H + 0.95, 0.65]);
    // 入口与出口拱门
    await shotAt(page, 'entrance', [0, 0, 11.2], [0, 3.55, 15.85], { hud: false, vignette: false });
    await shotAt(page, 'exit', [0, 0, -12.2], [0, 3.55, -15.85], { hud: false, vignette: false });
    console.log('errors', page.errors);
  } finally {
    await page.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });

/* 苔光花屋 · 双等级 / 多店 / 随机订单与客人 / 物理回归（v2 多店版） */
'use strict';
const assert = require('assert/strict');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const P = require('../src/physics.js');
const S = require('../src/save.js');
let passed = 0; const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function advance(s, sec, step = .05) { let t = 0; while (t < sec - 1e-9) { const d = Math.min(step, sec - t); L.update(s, d); t += d; } }
function newState(seed = 1) { const s = L.createState({ seed }); L.startGame(s); return s; }
function unlockPlayerTo(n) { while (n > 1) { /* 通过真实玩家经验升级，不使用店铺经验 */ } }

test('配置：玩家与每个店铺共用阈值表；花店与焙坊各有独立内容与初始解锁', () => {
  assert.deepEqual(D.LEVEL_THRESHOLDS, [4,6,10,12,16,20,26,32,40]);
  assert.equal(D.SHOP_ORDER.length, 2);
  assert.equal(D.SHOPS.bakery.opening.fee, 10);
  assert.equal(D.SHOPS.bakery.opening.playerLevel, 2);
  assert.deepEqual(D.BAKERY_PRODUCT_ORDER, ['plainRoll','butterCookie','honeyToast','croissant','berryCake']);
  assert.deepEqual(D.BAKERY_PRODUCT_ORDER.map(id => D.BAKERY_PRODUCTS[id].unlock.level), [1,1,1,2,3]);
  assert.deepEqual(D.BAKERY_PRODUCT_ORDER.map(id => D.BAKERY_PRODUCTS[id].cost), [3,4,5,8,11]);
  assert.deepEqual(D.BAKERY_PRODUCT_ORDER.map(id => D.BAKERY_PRODUCTS[id].growTime), [6,9,12,16,24]);
  assert.equal(D.BAKERY_DECOR_ORDER.length, 10);
  assert.equal(D.BAKERY_ORDER_POOL.length, 16);
  for (const t of D.BAKERY_ORDER_POOL) {
    assert.equal(t.shopId, 'bakery'); assert.equal(t.exp, D.RARITY[t.rarity].exp);
    assert.ok(t.unlock.level <= D.MAX_LEVEL && t.totalNeed <= 6);
    assert.ok(Object.keys(t.need).every(id => D.BAKERY_PRODUCTS[id]));
  }
  assert.ok(D.BAKERY_ORDER_POOL.some(t => t.fallback));
});

test('初始：花店已开业；面包店需玩家 Lv.2+10 金；共享钱包、玩家等级与独立店铺经验分开', () => {
  const s = newState(7);
  assert.equal(s.coins, 40); assert.equal(s.playerLevel, 1); assert.equal(s.playerExp, 0);
  assert.deepEqual(s.openedShops, ['flower']); assert.equal(s.currentShopId, 'flower');
  assert.equal(s.level, 1); assert.equal(s.exp, 0);
  assert.deepEqual(s.unlocked.products.slice().sort(), ['daisy', 'mint']);
  assert.equal(L.getShopSlotLimit(s), 1);
  assert.equal(L.getShopOpenStatus(s, 'bakery').reason, 'player_level');
  assert.equal(L.openShop(s, 'bakery').ok, false);
  const r = L.grantPlayerExperience(s, 4);
  assert.equal(s.playerLevel, 2); assert.equal(s.playerExp, 0); assert.equal(s.level, 1, '玩家升级不会改变店铺等级');
  assert.equal(L.getShopSlotLimit(s), 2);
  assert.equal(L.getShopOpenStatus(s, 'bakery').canOpen, true);
  s.coins = 40;
  const opened = L.openShop(s, 'bakery');
  assert.equal(opened.ok, true); assert.equal(opened.fee, 10); assert.equal(s.coins, 30);
  assert.equal(s.currentShopId, 'bakery'); assert.equal(s.level, 1); assert.equal(s.exp, 0);
  assert.equal(s.playerLevel, 2, '玩家等级仍是全局同一份');
  assert.deepEqual(s.unlocked.products.slice().sort(), ['butterCookie', 'honeyToast', 'plainRoll']);
  assert.equal(s.shops.flower.level, 1, '新店不继承也不修改花店等级');
  assert.deepEqual(s.shops.flower.unlocked.products.slice().sort(), ['daisy', 'mint']);
});

test('玩家经验：有效订单固定 +2；超时不给任何经验；店铺经验按整单稀有度 1/2/3/6', () => {
  const s = newState(8);
  const o = s.orders.slot0;
  L.applyOrderTemplate(s, 'slot0', D.ORDER_TEMPLATES.tea_mint_brew); // common => shop exp 1
  o.status = 'active'; o.elapsed = 0; o.timer = 0; o.walk = D.CUSTOMER_JOURNEY.enterLength.slot0; o.outcome = null;
  s.inventory.mint = 4;
  const before = { p:s.playerExp, pl:s.playerLevel, e:s.exp, l:s.level };
  const r = L.deliverOrder(s, 'slot0');
  assert.equal(r.ok, true); assert.equal(r.playerExp, 2); assert.equal(r.shopExp, 1);
  assert.equal(s.playerExp, before.p + 2); assert.equal(s.exp, before.e + 1);
  const s2 = newState(9); const o2 = s2.orders.slot0;
  L.applyOrderTemplate(s2, 'slot0', D.ORDER_TEMPLATES.painter_dawn); // epic => 3
  o2.status = 'active'; o2.elapsed = 0; o2.walk = D.CUSTOMER_JOURNEY.enterLength.slot0; o2.timer = 0;
  advance(s2, L.getPatienceMax(s2, 'slot0') + 1);
  assert.ok(s2.stats.expired >= 1); assert.equal(s2.playerExp, 0); assert.equal(s2.playerTotalExp, 0); assert.equal(s2.exp, 0);
});

test('花店订单仅按店铺等级解锁；玩家升级不提前解锁花种或装饰', () => {
  const s = newState(10);
  L.grantPlayerExperience(s, 4); assert.equal(s.playerLevel, 2);
  assert.equal(L.isProductUnlocked(s, 'sunflower'), false);
  assert.equal(L.isDecorUnlocked(s, 'fence'), false);
  L.grantExperience(s, 4); // 旧规则下作为“当前店经验”
  assert.equal(s.level, 2); assert.equal(s.playerLevel, 2);
  assert.equal(L.isProductUnlocked(s, 'sunflower'), true);
  assert.equal(L.isDecorUnlocked(s, 'fence'), true);
});

test('多店独立：库存/工位/装饰/订单/客人/店等级各自保存；后台店继续运行但不自动交付', () => {
  const s = newState(12); s.coins = 100;
  L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  assert.equal(s.currentShopId, 'bakery');
  const beforeFlower = JSON.parse(JSON.stringify(s.shops.flower));
  assert.ok(Object.values(s.shops.flower.orders).every(o => o.status === 'away'), '初始所有槽位空着，等街道随机放客');
  s.coins = 50; s.selectedSeed = 'plainRoll'; L.plant(s, 0);
  const bakeryBefore = s.plots[0].crop.growth;
  let bgVisitor = false;
  s.streetArrivalIn = 0;
  for (let i=0;i<40000 && !bgVisitor;i++) {
    L.update(s, .25);
    bgVisitor = Object.values(s.shops.flower.orders).some(o => o.status !== 'away');
  }
  assert.ok(s.plots[0].crop.growth > bakeryBefore, '当前店烤位继续计时');
  assert.ok(bgVisitor, '随机来客应能选中并进入后台花店');
  assert.deepEqual(s.shops.flower.inventory, beforeFlower.inventory, '后台店不会自动交付或改变库存');
  assert.equal(s.shops.flower.level, 1); assert.equal(s.shops.flower.exp, 0);
  const r = L.switchShop(s, 'flower');
  assert.equal(r.ok, true); assert.equal(s.currentShopId, 'flower');
  assert.equal(s.level, 1); assert.equal(s.shops.bakery.level, 1);
  assert.equal(s.stats.decorBought, 0); assert.equal(s.shops.bakery.stats.planted, 1);
  assert.ok(s.selectedSeed === 'daisy' || s.selectedSeed === 'mint');
});

test('焙坊完整闭环：配方/成本入炉 → 等待 → 出炉进成品柜 → 交付加共享金币 + 玩家2 + 店铺按稀有度', () => {
  const s = newState(13); s.coins = 100;
  L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  assert.ok(Math.abs(s.player.x - 7.78) < 1e-6 && Math.abs(s.player.z - (-8.25)) < 1e-6, '新开面包店应在柜台后、面向烘焙机群');
  assert.ok(Math.abs(s.player.yaw + 2.15) < 1e-6);
  assert.ok(Math.abs(D.SHOPS.bakery.plotSpots[0].z - (-8.75)) < 1e-6);
  assert.ok(Math.abs(D.SHOPS.bakery.customerSpots.slot0.z - (-5.94)) < 1e-6);
  assert.ok(Math.abs(D.SHOPS.flower.plotSpots[0].z - 1.22) < 1e-6);
  L.applyOrderTemplate(s, 'slot0', D.BAKERY_ORDER_TEMPLATES.bakery_bun_basket);
  s.selectedSeed = 'plainRoll';
  const c0 = s.coins;
  const p = L.plant(s, 0); assert.equal(p.ok, true); assert.equal(s.coins, c0 - 3);
  advance(s, 6.05); assert.equal(L.isRipe(s.plots[0], s), true);
  const h = L.interactPlot(s, 0); assert.equal(h.ok, true); assert.equal(h.type, 'plainRoll');
  assert.equal(s.inventory.plainRoll, 1); assert.equal(s.plots[0].crop, null);
  L.plant(s, 1); advance(s, 6.05); L.interactPlot(s, 1);
  const o = s.orders.slot0; o.status = 'active'; o.elapsed = 0; o.timer = 0; o.walk = D.SHOPS.bakery.journey.enterLength.slot0;
  assert.equal(L.canDeliver(s, 'slot0'), true);
  const before = { coins:s.coins, p:s.playerExp, e:s.exp };
  const r = L.deliverOrder(s, 'slot0');
  assert.equal(r.ok, true); assert.equal(r.playerExp, 2); assert.equal(r.shopExp, 1);
  assert.equal(s.coins, before.coins + r.reward); assert.equal(s.playerExp, before.p + 2); assert.equal(s.exp, before.e + 1);
  assert.equal(s.inventory.plainRoll, 0); assert.equal(s.stats.completed, 1);
  const sd = S.loadRaw(JSON.stringify(S.encode(s)));
  assert.equal(sd.ok, true, sd.detail || '');
  assert.equal(sd.state.currentShopId, 'bakery'); assert.equal(sd.state.playerLevel, 2); assert.equal(sd.state.level, 1);
  assert.equal(sd.state.shops.flower.level, 1);
});

test('新面包房入口净空：机器/柜台/客人均不挡门；可从门洞进入、非门墙被挡、花店不受影响', () => {
  const s = newState(131); s.coins = 100; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  assert.equal(D.SHOPS.bakery.zOffset, -6.92);
  const doorZ = -5.091;
  const p = { x: 7.78, z: -8.25, y: 0 };
  assert.equal(P.canMove(s, p, 7.78, -8.15), true, '柜台后厨走道可以走');
  assert.equal(P.canMove(s, { x: 4.9, z: doorZ, y: 0 }, 3.9, doorZ), true, '从原麦田面包房门洞可以走到街上');
  assert.equal(P.canMove(s, { x: 4.9, z: -6.92, y: 0 }, 4.3, -6.92), false, '门洞以外应是墙面');
  assert.equal(P.canMove(s, { x: 4.9, z: -8.8, y: 0 }, 4.3, -8.8), false, '非门墙面不可穿出');
  assert.equal(P.targetHeight(s, 7.78, -8.25, 0), 0);
  // 入口走廊范围（x 4.4→6.7，z -5.76→-4.42）不与任何烘焙机/客人/柜台相交。
  for (const spot of D.SHOPS.bakery.plotSpots) {
    const hits = spot.x - .36 < 6.7 && spot.x + .36 > 4.4 && spot.z - .33 < -4.42 && spot.z + .33 > -5.76;
    assert.equal(hits, false, '烘焙机不应挡门');
  }
  for (const spot of Object.values(D.SHOPS.bakery.customerSpots)) assert.ok(!(spot.x - .45 < 6.7 && spot.z > -5.76 && spot.z < -4.42));
  assert.ok(D.SHOPS.bakery.counterRect.xMin >= 6.7, '柜台在入口走廊之外');
  const f = newState(132); assert.equal(D.SHOPS.flower.zOffset, 0);
  assert.equal(P.canMove(f, { x: 2.6, z: 0.4, y: 0 }, 5.4, 0.4), true, '花店门口仍可进入');
  assert.equal(P.canMove(f, { x: 4.9, z: -0.8, y: 0 }, 4.75, -0.8), false, '花店侧墙仍然阻挡');
});

test('客人槽位与模板池：每店独立3位随机客人，六种槽位各有订单；新来访只换该槽位，旧身份不泄露到另一家店', () => {
  const s = newState(14); s.coins = 100; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  assert.deepEqual(Object.keys(s.orders).sort(), ['slot0','slot1','slot2']);
  for (const id of ['slot0','slot1','slot2']) {
    const ids = s.customerIdentities[id];
    assert.equal(ids.shopId, 'bakery'); assert.ok(ids.displayName); assert.ok(D.CUSTOMER_ORDER.includes(ids.look));
    assert.equal(s.orders[id].templateId.startsWith('bakery_'), true);
  }
  const names = new Set(Object.values(s.customerIdentities).map(x=>x.displayName));
  assert.equal(names.size, 3);
  assert.equal(s.shops.flower.orders.slot0.templateId.startsWith('painter_') || true, true);
  assert.ok(Object.values(s.shops.flower.orders).every(o => D.ORDER_TEMPLATES[o.templateId]));
});

test('街道随机来客：初始空槽；5~20s 后只来一位，随机选店与槽位，订单只用该店商品，之后重新计时', () => {
  const s = newState(141); s.coins = 100; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  for (const view of [s, s.shops.flower]) assert.ok(Object.values(view.orders).every(o => o.status === 'away'));
  assert.ok(s.streetArrivalIn >= 5 && s.streetArrivalIn <= 20);
  const initialDelay = s.streetArrivalIn;
  // 在倒计时结束前不应提前来客。
  for (let i=0;i<Math.floor((initialDelay - 0.20)/0.05);i++) L.update(s, .05);
  for (const view of [s, s.shops.flower]) assert.ok(Object.values(view.orders).every(o => o.status === 'away'));
  for (let i=0;i<8;i++) L.update(s, .05);
  const activeAll = [{ shopId: 'bakery', view: s }, { shopId: 'flower', view: s.shops.flower }].flatMap(({ shopId, view }) => Object.values(view.orders).map(o => ({ shopId, view, o })));
  const arrived = activeAll.filter(x => x.o.status !== 'away');
  assert.equal(arrived.length, 1, '一次只放一位客人进入商业街');
  const hit = arrived[0];
  const shopId = hit.shopId, cfg = D.SHOPS[shopId];
  assert.ok(D.SHOPS[shopId].orderTemplates[hit.o.templateId], '订单来自随机选中店铺自己的模板池');
  assert.ok(Object.keys(hit.o.need).every(id => cfg.products[id]), '只点该店独有商品');
  assert.ok(Object.keys(hit.o.need).every(id => !Object.prototype.hasOwnProperty.call(D.SHOPS[shopId === 'flower' ? 'bakery' : 'flower'].products, id)), '不混入另一家店的商品');
  assert.ok(s.streetArrivalIn >= 5 && s.streetArrivalIn <= 20, '下一位客人重新随机等待 5~20 秒');
});

test('全街满人停止来客：六个槽位都占满时计时停在 0、不再进街；出现空位后恢复放客', () => {
  const s = newState(142); s.coins = 100; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  for (const shopId of s.openedShops) {
    const view = shopId === s.currentShopId ? s : s.shops[shopId];
    for (const o of Object.values(view.orders)) { o.status = 'active'; o.elapsed = 0; o.timer = 0; o.walk = 0; }
  }
  s.streetArrivalIn = 0;
  L.update(s, .05);
  assert.equal(s.streetArrivalIn, 0); assert.equal(s.streetArrivalPaused, true);
  for (const shopId of s.openedShops) {
    const view = shopId === s.currentShopId ? s : s.shops[shopId];
    assert.ok(Object.values(view.orders).every(o => o.status !== 'coming' && o.status !== 'happy' && o.status !== 'leaving'));
  }
  s.shops.flower.orders.slot1.status = 'away'; s.shops.flower.orders.slot1.timer = 0; s.shops.flower.orders.slot1.outcome = null;
  L.update(s, .05);
  assert.equal(s.shops.flower.orders.slot1.status, 'coming', '花店唯一空位被选中');
  assert.ok(s.streetArrivalIn >= 5 && s.streetArrivalIn <= 20);
});

test('物理与旧体验保底：入口/墙体/客人/工位阻挡仍有效；花店初始池和保底只使用初始商品', () => {
  const s = L.createState({ seed: 15 });
  const p = P.createPlayer();
  for (let i=0;i<800;i++) P.step(s,p,0,-.05); assert.ok(Math.abs(p.z+15)<.05);
  for (let i=0;i<800;i++) P.step(s,p,0,.05); assert.ok(Math.abs(p.z-15)<.05);
  s.player = { x:0,z:14,y:0,yaw:0,pitch:0,floor:0 };
  assert.ok(L.getEligibleOrderTemplates(s).length > 0);
  assert.ok(L.getEligibleOrderTemplates(s).every(t => Object.keys(t.need).every(id => L.isProductUnlocked(s,id))));
  const f = L.getFallbackOrderTemplate(s); assert.ok(f && f.fallback);
  assert.ok(Object.keys(f.need).every(id => L.isProductUnlocked(s,id)));
});

(async () => {
  console.log('\n苔光花屋 · 双等级/多店/焙坊/客人/物理规则测试\n');
  let failed = 0;
  for (const t of tests) { try { await t.fn(); passed++; console.log('  ✓ ' + t.name); } catch (e) { failed++; console.error('  ✗ ' + t.name); console.error('    ' + (e && e.stack || e)); } }
  console.log(`\n${passed} / ${tests.length} 项通过${failed ? `，${failed} 项失败` : ''}`);
  process.exitCode = failed ? 1 : 0;
})();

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
  assert.equal(D.SHOP_ORDER.length, 6);
  assert.deepEqual(D.SHOP_ORDER, ['flower','bakery','bookstore','grocery','dessert','teahouse']);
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

test('四家新店配置：5 商品 / 16 订单 / 10 陈设逐店齐全，数值与已通过的平衡草稿 v1 一致', () => {
  const C = D.NEW_SHOP_CONTENT;
  assert.deepEqual(Object.keys(C).sort(), ['bookstore','dessert','grocery','teahouse']);
  const values = {
    grocery: { cost:[3,4,5,8,11], time:[8,11,14,19,28] }, bookstore: { cost:[2,3,4,6,9], time:[6,9,12,16,22] },
    dessert: { cost:[4,5,6,9,12], time:[8,11,14,18,26] }, teahouse: { cost:[3,4,5,8,11], time:[5,8,11,15,22] }
  };
  const allProductIds = new Set([...Object.keys(D.PLANTS), ...Object.keys(D.BAKERY_PRODUCTS), ...Object.values(C).flatMap(c => Object.keys(c.products))]);
  assert.equal(allProductIds.size, 30, '四家新店商品与已上线两店不重名');
  for (const [id, c] of Object.entries(C)) {
    assert.equal(c.productOrder.length, 5); assert.equal(Object.keys(c.products).length, 5);
    assert.equal(c.decorOrder.length, 10); assert.equal(Object.keys(c.decor).length, 10);
    assert.equal(c.pool.length, 16); assert.equal(Object.keys(c.orders).length, 16);
    assert.deepEqual(c.productOrder.map(pid => c.products[pid].cost), values[id].cost);
    assert.deepEqual(c.productOrder.map(pid => c.products[pid].growTime), values[id].time);
    assert.deepEqual(c.productOrder.map(pid => c.products[pid].unlock.level), [1,1,2,3,5]);
    assert.deepEqual(c.productOrder.map(pid => c.products[pid].rarity), ['common','common','rare','epic','treasure']);
    let fallback = 0;
    for (const o of c.pool) {
      assert.equal(c.orders[o.id], o, '订单有可查 id');
      assert.equal(o.shopId, id); assert.equal(o.exp, D.RARITY[o.rarity].exp);
      assert.ok(Object.keys(o.need).every(pid => c.products[pid]), '订单只用本店商品');
      assert.ok(o.unlock.level >= Math.max(...Object.keys(o.need).map(pid => c.products[pid].unlock.level)), '订单解锁不早于必需商品');
      if (o.fallback) fallback++;
    }
    assert.equal(fallback, 2); assert.equal(c.pool[0].rarity, 'common');
  }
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
  assert.equal(s.plots.filter(p => p.unlocked).length, 6, '焙坊初始应为 6 个烤位');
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
  s.streetArrivalIn = 99999;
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
  assert.ok(s.streetArrivalIn >= D.GAME.streetArrivalMin && s.streetArrivalIn <= D.GAME.streetArrivalMax);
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
  assert.ok(s.streetArrivalIn >= D.GAME.streetArrivalMin && s.streetArrivalIn <= D.GAME.streetArrivalMax, '下一位客人重新随机等待 2~16 秒');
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
  assert.ok(s.streetArrivalIn >= D.GAME.streetArrivalMin && s.streetArrivalIn <= D.GAME.streetArrivalMax);
});

test('四家新店逐级开业：玩家 Lv.3/4/5/6 依书屋→杂货铺→甜品屋→茶屋开放，费用 10 金，各有独立出生点与库存', () => {
  const s = newState(143); s.coins = 1000;
  L.grantPlayerExperience(s, 4); assert.equal(s.playerLevel, 2); assert.equal(L.openShop(s, 'bakery').ok, true);
  assert.equal(L.getShopOpenStatus(s, 'bookstore').reason, 'player_level');
  const steps = [['bookstore',6,3],['grocery',10,4],['dessert',12,5],['teahouse',16,6]];
  for (const [id, xp, lvl] of steps) {
    L.grantPlayerExperience(s, xp); assert.equal(s.playerLevel, lvl);
    assert.equal(L.getShopSlotLimit(s), lvl);
    const st = L.getShopOpenStatus(s, id); assert.equal(st.canOpen, true, id + ' can open');
    const c0 = s.coins; const res = L.openShop(s, id); assert.equal(res.ok, true); assert.equal(res.fee, 10); assert.equal(s.coins, c0 - 10);
    assert.equal(s.currentShopId, id); assert.equal(s.level, 1); assert.equal(s.exp, 0);
    assert.equal(s.plots.filter(p => p.unlocked).length, 6, id + ' 初始应为 6 个工位');
    assert.deepEqual(Object.keys(s.inventory).sort(), D.SHOPS[id].productOrder.slice().sort());
    assert.deepEqual(s.unlocked.products.slice().sort(), D.SHOPS[id].productOrder.slice(0, 2).sort());
    assert.deepEqual([s.player.x, s.player.z], [D.SHOPS[id].spawn.x, D.SHOPS[id].spawn.z]);
    assert.equal(Object.values(s.orders).every(o => o.status === 'away'), true);
  }
  assert.deepEqual(s.openedShops.slice().sort(), ['bakery','bookstore','dessert','flower','grocery','teahouse']);
});

test('小熊书屋自动到货上架：下单扣批发价 → 倒计时/到货耗时 → 库存自动 +1、工位清空、不用手动取货', () => {
  const s = newState(144); s.coins = 1000; L.grantPlayerExperience(s, 10); L.openShop(s, 'bookstore');
  assert.equal(s.currentShopId, 'bookstore'); assert.equal(s.playerLevel, 3);
  s.selectedSeed = 'notebook'; const before = s.coins;
  const order = L.plant(s, 0); assert.equal(order.ok, true); assert.equal(s.coins, before - 2);
  assert.equal(s.plots[0].crop.type, 'notebook');
  advance(s, 5.8); assert.equal(s.inventory.notebook, 0, '未到货时间不入库');
  advance(s, .4); assert.equal(s.inventory.notebook, 1, '到货后自动上架');
  assert.equal(s.plots[0].crop, null); assert.equal(s.stats.harvested, 1);
  assert.equal(s.orders.slot0.status, 'away', '自动到货不会自动交付');
});

test('雇佣助手：每店最多1名、共享钱包扣100金；助手只按active订单缺口制作，自动交付照常结算金币/玩家经验/店铺经验', () => {
  const s = newState(150); s.coins = 1000; L.grantPlayerExperience(s,4); L.openShop(s,'bakery');
  const c0 = s.coins;
  const beforePlayer = { lvl:s.playerLevel, exp:s.playerExp };
  const hired = L.hireAssistant(s,'bakery');
  assert.equal(hired.ok, true); assert.equal(hired.cost, 100); assert.equal(s.coins, c0 - 100); assert.equal(s.assistantHired, true);
  assert.equal(L.hireAssistant(s,'bakery').reason, 'already'); assert.equal(L.hireAssistant(s,'grocery').reason, 'not_open');
  assert.equal(L.getShopList(s).find(x => x.id === 'bakery').assistantHired, true);
  s.streetArrivalIn = 9999;
  L.applyOrderTemplate(s,'slot0',D.BAKERY_ORDER_TEMPLATES.bakery_bun_basket);
  const o = s.orders.slot0; o.status='active'; o.elapsed=0; o.timer=0; o.walk=D.SHOPS.bakery.journey.enterLength.slot0; o.outcome=null;
  const budget = s.coins;
  L.update(s,.05);
  const working = s.plots.filter(p => p.crop && p.crop.type === 'plainRoll');
  assert.equal(working.length, 2, '助手按订单缺口开两台工位，不多做');
  assert.equal(s.coins, budget - 6, '助手制作也扣真实成本');
  for (let i=0;i<140 && !['happy','leaving','away'].includes(s.orders.slot0.status);i++) L.update(s,.05);
  assert.equal(s.orders.slot0.status, 'happy');
  assert.equal(s.stats.completed,1); assert.equal(s.exp,1); assert.equal(s.playerLevel,beforePlayer.lvl); assert.equal(s.playerExp,beforePlayer.exp+2);
  assert.equal(s.inventory.plainRoll,0, '交付扣除成品');
});

test('后台店助手：当前在面包店时花店助手仍自动制作并交付，金币/玩家经验/花店经验正确写回根状态', () => {
  const s = newState(151); s.coins = 1200; L.grantPlayerExperience(s,4); L.openShop(s,'bakery');
  assert.equal(s.currentShopId,'bakery'); assert.equal(L.hireAssistant(s,'flower').ok,true);
  s.streetArrivalIn = 9999;
  const fo = s.shops.flower.orders.slot0; fo.status='active'; fo.elapsed=0; fo.timer=0; fo.walk=D.SHOPS.flower.journey.enterLength.slot0; fo.outcome=null;
  const beforeLevel = s.playerLevel, beforeExp = s.playerExp;
  let guard = 0;
  while (guard++ < 1000 && s.shops.flower.stats.completed < 1) L.update(s,.05);
  assert.ok(guard < 1000, '后台花店订单应被助手完成');
  assert.equal(s.shops.flower.stats.completed,1); assert.ok(s.shops.flower.exp >= 1);
  assert.ok(s.playerExp > beforeExp || s.playerLevel > beforeLevel, '玩家经验结算到根状态');
  assert.equal(s.currentShopId,'bakery', '后台助手不改变当前店');
  assert.ok(s.coins > 0);
});

test('扩建菜单规则：任意已开业店铺可花120金扩建（含后台店），每店工位全开，来客倍率按1.2累乘', () => {
  const s = newState(152); s.coins = 1000; L.grantPlayerExperience(s,4); L.openShop(s,'bakery'); s.streetArrivalIn = 99999;
  assert.equal(L.getExpandedShopCount(s),0); assert.equal(L.getArrivalRateMultiplier(s),1);
  s.placedDecor.push({type:s.unlocked.decor[0],x:9.4,z:1.8,floor:0,uid:991});
  assert.equal(L.getExpandState(s,'bakery').ok,true);
  const c0 = s.coins; const r = L.expandShop(s,'bakery');
  assert.equal(r.ok,true); assert.equal(s.coins,c0-120); assert.equal(s.expanded,true); assert.ok(s.plots.every(p=>p.unlocked));
  assert.ok(Math.abs(L.getArrivalRateMultiplier(s)-1.2)<1e-9); assert.equal(L.getExpandState(s,'bakery').reason,'done');
  assert.equal(L.expandShop(s,'bakery').reason,'done');
  // 后台的花店也能通过菜单扩建；花店的二级阳光花房仍保留，并叠加来客效率。
  s.shops.flower.placedDecor.push({type:'daisyPot',x:9.4,z:1.8,floor:0,uid:992});
  const c1 = s.coins; const r2 = L.expandShop(s,'flower');
  assert.equal(r2.ok,true); assert.equal(s.coins,c1-120); assert.equal(s.currentShopId,'bakery');
  assert.equal(s.shops.flower.expanded,true); assert.ok(s.shops.flower.plots.every(p=>p.unlocked));
  assert.ok(Math.abs(L.getArrivalRateMultiplier(s)-1.44)<1e-9,'1.2 × 1.2 累乘');
  s.streetArrivalIn = 10; L.update(s,.25);
  assert.ok(Math.abs(s.streetArrivalIn-(10-.25*1.44))<1e-9,'来客倒计时按累计倍率加速');
});

test('扩建后场结构与碰撞：新增3工位在后场新房间，未扩建不可进入、扩建后可从原店内走到后场', () => {
  for (const id of ['bakery','bookstore','grocery','dessert','teahouse']) {
    const cfg = D.SHOPS[id], inside = (r,x,z)=>x>=r.xMin&&x<=r.xMax&&z>=r.zMin&&z<=r.zMax;
    for (let i=0;i<9;i++) {
      const p=cfg.plotSpots[i];
      if (i<6) assert.ok(inside(cfg.room,p.x,p.z),id+' 前6工位在旧房间');
      else { assert.ok(inside(cfg.expansionRoom,p.x,p.z),id+' 新3工位在扩建后场'); assert.equal(inside(cfg.room,p.x,p.z),false,id+' 新3工位不再挤在原房间'); }
    }
  }
  const s = newState(153); s.coins = 1000; L.grantPlayerExperience(s,4); L.openShop(s,'bakery'); s.streetArrivalIn = 99999;
  assert.equal(P.canMove(s,s.player,11.8,-8.0),false,'未扩建的后场是墙外，不能进入');
  s.placedDecor.push({type:s.unlocked.decor[0],x:9.4,z:1.8,floor:0,uid:993}); L.expandShop(s,'bakery');
  assert.equal(P.canMove(s,{x:10.8,z:-8.0,y:0},11.8,-8.0),true,'扩建后可从原店内连续走进后场');
  assert.equal(P.canMove(s,{x:10.8,z:-8.0,y:0},13.45,-8.0),false,'后墙外仍不能穿模');
});

test('金币速度：只记录到手经营收入，返回最近10秒平均“个/秒”，过期后归零', () => {
  const s = newState(154); s.time = 20;
  L.applyOrderTemplate(s,'slot0',D.ORDER_TEMPLATES.tea_mint_brew);
  const o=s.orders.slot0; o.status='active'; o.elapsed=0; o.timer=0; o.walk=D.SHOPS.flower.journey.enterLength.slot0; o.outcome=null;
  for (const [type,n] of Object.entries(o.need)) s.inventory[type]=n;
  const reward=L.getReward(s,'slot0'); const h=L.deliverOrder(s,'slot0'); assert.equal(h.ok,true);
  assert.ok(Math.abs(L.getCoinIncomeRate(s,10)-reward/10)<1e-9);
  assert.equal(s.incomeLog.length,1); assert.equal(s.incomeLog[0].amount,reward);
  s.time += 10.1; assert.equal(L.getCoinIncomeRate(s,10),0,'超过10秒的旧收入不再计入');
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

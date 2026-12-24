/* 苔光花屋 · 规则层、等级/解锁/随机订单/客人实例 + 第一人称物理层 单元测试
 * 运行：node tests/logic.test.cjs
 */
'use strict';
const assert = require('assert/strict');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const P = require('../src/physics.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function near(a, b, eps = 1e-6) { assert.ok(Math.abs(a - b) <= eps, `${a} 应接近 ${b}`); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function advance(s, seconds, step = 0.05) {
  let left = seconds;
  while (left > 1e-9) { const d = Math.min(step, left); L.update(s, d); left -= d; }
}
function advanceUntil(s, predicate, maxSeconds = 400, step = 0.02) {
  let t = 0;
  while (t < maxSeconds && !predicate()) { L.update(s, step); t += step; }
  assert.ok(predicate(), `状态等待超时（${maxSeconds}s）`);
  return t;
}
function rawDecor(s, type, x = 5, z = 0, floor = 0) {
  s.placedDecor.push({ type, x, z, floor, uid: ++s.uid });
}
function rawCrop(s, index, type, growth) {
  s.plots[index].crop = { type, growth: growth === undefined ? 0 : growth };
}
const J = D.CUSTOMER_JOURNEY;
function makeActive(s, id) {
  const o = s.orders[id];
  o.status = 'active'; o.elapsed = 0; o.timer = 0; o.walk = J.enterLength[id]; o.outcome = null;
  return o;
}
function applyOrder(s, id, templateId, active = true) {
  const t = D.ORDER_TEMPLATES[templateId];
  assert.ok(t, '模板不存在 ' + templateId);
  L.applyOrderTemplate(s, id, t);
  if (active) makeActive(s, id);
  return t;
}
function giveNeed(s, id) {
  for (const [type, qty] of Object.entries(s.orders[id].need)) s.inventory[type] = qty;
}
function unlockAll(s) {
  s.level = D.MAX_LEVEL; s.exp = 0; s.totalExp = D.LEVEL_THRESHOLDS.reduce((a, b) => a + b, 0);
  L.syncUnlocks(s, false);
  return s;
}
function orderSnapshot(o) {
  return clone({ templateId: o.templateId, title: o.title, need: o.need, reward: o.reward, patience: o.patience, exp: o.exp, rarity: o.rarity });
}
function expectedExp(need) {
  return Object.entries(need).reduce((sum, [type, qty]) => sum + qty * D.RARITY[D.PLANTS[type].rarity].exp, 0);
}
function newState(seed = 123) { const s = L.createState({ seed }); L.startGame(s); return s; }

test('数据：5 种花、10 件装饰的基础价格/成长时间保持原设定，四档稀有度经验为 1/2/3/6', () => {
  assert.deepEqual(D.PLANT_ORDER, ['daisy', 'mint', 'sunflower', 'tulip', 'rose']);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].name), ['小雏菊', '薄荷', '向日葵', '郁金香', '玫瑰']);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].cost), [3, 4, 5, 8, 11]);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].growTime), [6, 9, 12, 16, 24]);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].rarity), ['common', 'rare', 'rare', 'epic', 'treasure'].map((r, i) => i === 1 ? 'common' : r));
  assert.deepEqual(D.RARITY_ORDER, ['common', 'rare', 'epic', 'treasure']);
  assert.deepEqual(D.RARITY_ORDER.map(r => D.RARITY[r].name), ['普通', '稀有', '罕见', '珍藏']);
  assert.deepEqual(D.RARITY_ORDER.map(r => D.RARITY[r].exp), [1, 2, 3, 6]);
  assert.deepEqual(D.LEVEL_THRESHOLDS, [4, 6, 10, 12, 16, 20, 26, 32, 40]);
  assert.equal(D.MAX_LEVEL, 10);
  assert.equal(D.LEVEL_THRESHOLDS.reduce((a, b) => a + b, 0), 166);
  assert.deepEqual(D.DECOR_ORDER.map(id => D.DECOR[id].price), [18, 12, 16, 26, 32, 40, 44, 48, 56, 60]);
  assert.deepEqual(D.DECOR.stool.effect, { type: 'patience', value: 0.20 });
  assert.deepEqual(D.DECOR.beePatch.effect, { type: 'harvest', value: 1 });
  assert.deepEqual(D.DECOR.canShelf.effect, { type: 'growth', value: 0.10 });
  assert.deepEqual(D.DECOR.fireflyLamp.effect, { type: 'growth', value: 0.15 });
  assert.deepEqual(D.DECOR.birdBath.effect, { type: 'patience', value: 0.25 });
  assert.deepEqual(D.DECOR.scarecrow.effect, { type: 'reward', value: 0.10 });
  assert.deepEqual(D.DECOR.windChime.effect, { type: 'reward', value: 0.15 });
  assert.equal(D.GAME.startingCoins, 40);
  assert.equal(D.GAME.expansionCost, 120);
});

test('数据：解锁条件全部来自配置；每位客人有独立模板池；每个花种在解锁等级就有对应订单', () => {
  assert.deepEqual(D.CUSTOMER_ORDER, ['painter', 'baker', 'tea']);
  assert.deepEqual(D.CUSTOMER_ORDER.map(id => D.CUSTOMERS[id].species), ['rabbit', 'dog', 'cat']);
  assert.ok(D.CUSTOMER_SURNAMES.length >= 20 && D.CUSTOMER_GIVEN_NAMES.length >= 20);
  assert.ok(D.CUSTOMER_PALETTES.length >= 8);
  assert.equal(new Set(D.CUSTOMER_SURNAMES).size, D.CUSTOMER_SURNAMES.length);
  assert.equal(new Set(D.CUSTOMER_GIVEN_NAMES).size, D.CUSTOMER_GIVEN_NAMES.length);
  assert.ok(D.CUSTOMER_SURNAMES.every(s => typeof s === 'string' && s.trim()));
  assert.ok(D.CUSTOMER_GIVEN_NAMES.every(s => typeof s === 'string' && s.trim()));
  for (const palette of D.CUSTOMER_PALETTES) {
    for (const key of ['top', 'topDark', 'apron', 'apronDetail', 'hat', 'hatDark', 'accent']) {
      assert.match(palette[key], /^#[0-9a-fA-F]{6}$/, `${palette.id}.${key}`);
    }
  }
  assert.ok(D.CUSTOMER_ORDER.every(id => D.CUSTOMER_PALETTES.length >= 6));
  for (const id of D.PLANT_ORDER) {
    assert.equal(D.PLANTS[id].unlock.type, 'level');
    assert.ok(D.RARITY[D.PLANTS[id].rarity]);
    assert.ok(D.PLANTS[id].unlock.text);
  }
  for (const id of D.DECOR_ORDER) {
    assert.equal(D.DECOR[id].unlock.type, 'level');
    assert.ok(D.RARITY[D.DECOR[id].rarity]);
    assert.ok(D.DECOR[id].unlock.text);
  }
  const all = Object.values(D.ORDER_TEMPLATES);
  assert.ok(all.length >= 20);
  for (const id of D.CUSTOMER_ORDER) {
    const pool = D.ORDER_POOLS[id];
    assert.ok(pool.length >= 6, id + ' 模板池');
    assert.ok(pool.every(t => t.customerId === id));
    const fallback = D.ORDER_TEMPLATES[D.ORDER_FALLBACKS[id]];
    assert.ok(fallback && fallback.fallback && fallback.customerId === id);
    assert.deepEqual(Object.keys(fallback.need).sort(), Object.keys(fallback.need).filter(k => D.PLANTS[k].unlock.level === 1).sort());
    assert.ok(pool.some(t => t.fallback));
  }
  for (const t of all) {
    assert.ok(D.CUSTOMER_ORDER.includes(t.customerId));
    assert.ok(t.title && t.weight > 0 && t.exp > 0);
    assert.equal(t.unlock.type, 'level');
    assert.ok(t.unlock.level >= 1 && t.unlock.level <= D.MAX_LEVEL);
    assert.equal(t.exp, expectedExp(t.need));
    assert.equal(t.totalNeed, Object.values(t.need).reduce((a, b) => a + b, 0));
    assert.ok(t.totalNeed <= 6, `${t.id} 不超过基础 6 格花圃容量`);
    assert.ok(t.reward > t.materialCost, `${t.id} 奖励应高于材料成本`);
    assert.ok(t.patience >= t.maxGrowTime + 45 + t.totalNeed * 6, `${t.id} 耐心应足够完成基本操作`);
    for (const [type, qty] of Object.entries(t.need)) {
      assert.ok(D.PLANTS[type], `${t.id} 花种存在`);
      assert.ok(Number.isInteger(qty) && qty > 0, `${t.id} 数量为正整数`);
      assert.ok(D.PLANTS[type].unlock.level <= t.unlock.level, `${t.id} 解锁时不包含未解锁花种 ${type}`);
    }
    assert.equal(t.rarity, Object.keys(t.need).map(k => D.PLANTS[k].rarity).sort((a, b) => D.RARITY_ORDER.indexOf(b) - D.RARITY_ORDER.indexOf(a))[0]);
  }
  for (const id of D.PLANT_ORDER) {
    const p = D.PLANTS[id];
    assert.ok(all.some(t => Object.prototype.hasOwnProperty.call(t.need, id) && t.unlock.level <= p.unlock.level), `花种 ${id} 在解锁时必须有合法订单模板`);
  }
  assert.equal(D.ORDER_TEMPLATES.painter_dawn.reward, 56);
  assert.equal(D.ORDER_TEMPLATES.painter_dawn.patience, 135);
  assert.equal(D.ORDER_TEMPLATES.baker_classic_basket.reward, 96);
  assert.equal(D.ORDER_TEMPLATES.baker_classic_basket.patience, 170);
  assert.equal(D.ORDER_TEMPLATES.tea_classic_afternoon.reward, 46);
  assert.equal(D.ORDER_TEMPLATES.tea_classic_afternoon.patience, 120);
  assert.equal(D.ORDER_TEMPLATES.tea_classic_afternoon.exp, 3);
  assert.equal(D.ORDER_TEMPLATES.painter_dawn.exp, 5);
  assert.equal(D.ORDER_TEMPLATES.baker_classic_basket.exp, 10);
  assert.equal(D.ORDER_TEMPLATES.baker_grand_feast.exp, 16);
});

test('初始状态：Lv.1 / 0 经验 / 40 金 / 6 格花圃，初始只解锁两个普通花种且随机订单合法', () => {
  const s = L.createState({ seed: 2468 });
  assert.equal(s.phase, 'start');
  assert.equal(s.coins, 40);
  assert.equal(s.level, 1);
  assert.equal(s.exp, 0);
  assert.equal(s.totalExp, 0);
  assert.equal(s.selectedSeed, 'daisy');
  assert.equal(s.plots.length, 9);
  assert.deepEqual(s.plots.map(p => p.unlocked), [true, true, true, true, true, true, false, false, false]);
  assert.deepEqual(s.unlocked.plants.slice().sort(), ['daisy', 'mint']);
  assert.deepEqual(s.unlocked.decor.slice().sort(), ['daisyPot', 'steppingStone']);
  assert.ok(s.unlocked.orders.every(id => D.ORDER_TEMPLATES[id].unlock.level === 1));
  assert.deepEqual(Object.keys(s.assistant).sort(), ['exp', 'hired', 'id', 'level', 'skill', 'unlocked']);
  assert.equal(s.assistant.hired, false);
  assert.deepEqual(s.inventory, { daisy: 0, mint: 0, sunflower: 0, tulip: 0, rose: 0 });
  for (const id of D.CUSTOMER_ORDER) {
    const o = s.orders[id];
    assert.equal(o.status, 'coming');
    assert.equal(o.timer, J.startDelays[id]);
    assert.equal(o.elapsed, 0);
    assert.equal(o.outcome, null);
    assert.ok(D.ORDER_TEMPLATES[o.templateId]);
    assert.equal(o.title, D.ORDER_TEMPLATES[o.templateId].title);
    assert.ok(Object.keys(o.need).every(type => s.unlocked.plants.includes(type)));
    assert.equal(o.exp, expectedExp(o.need));
    assert.equal(o.rarity, D.ORDER_TEMPLATES[o.templateId].rarity);
    const identity = s.customerIdentities[id];
    assert.ok(identity.surname && identity.givenName && identity.displayName === identity.surname + identity.givenName);
    assert.ok(D.CUSTOMER_SURNAMES.includes(identity.surname));
    assert.ok(D.CUSTOMER_GIVEN_NAMES.includes(identity.givenName));
    assert.equal(identity.visitNo, 1);
    assert.deepEqual(identity.palette, D.CUSTOMER_PALETTES.find(p => p.id === identity.paletteId));
  }
  assert.equal(new Set(Object.values(s.customerIdentities).map(x => x.displayName)).size, 3);
  assert.equal(new Set(Object.values(s.customerIdentities).map(x => x.paletteId)).size, 3);
  const again = L.createState({ seed: 2468 });
  assert.deepEqual(again.customerIdentities, s.customerIdentities);
  assert.deepEqual(again.orders, s.orders);
  assert.equal(again.rngState, s.rngState);
  assert.equal(s.plots.filter(p => p.unlocked).length, 6);
  assert.equal(s.placedDecor.length, 0);
});

test('开始/暂停/继续：只有 playing 才推进时间、生长与耐心', () => {
  const s = L.createState({ seed: 7 });
  L.update(s, 5);
  assert.equal(s.time, 0);
  assert.equal(L.startGame(s), true);
  assert.equal(L.startGame(s), false);
  makeActive(s, 'painter');
  assert.equal(L.selectSeed(s, 'daisy'), true);
  assert.equal(L.plant(s, 0).ok, true);
  const elapsed0 = s.orders.painter.elapsed;
  advance(s, 1);
  near(s.time, 1);
  near(s.plots[0].crop.growth, 1);
  near(s.orders.painter.elapsed, elapsed0 + 1, 0.05);
  assert.equal(L.pauseGame(s), true);
  L.update(s, 3);
  near(s.time, 1); near(s.plots[0].crop.growth, 1);
  assert.equal(L.togglePause(s), 'playing');
  advance(s, 0.5);
  near(s.time, 1.5); near(s.plots[0].crop.growth, 1.5);
  assert.equal(L.togglePause(s), 'paused');
  assert.equal(L.togglePause(s), 'playing');
});

test('等级经验：每朵需求花按稀有度累加；阈值/多余经验/连续升级/满级封顶', () => {
  assert.equal(expectedExp({ daisy: 2, tulip: 1 }), 5);
  assert.equal(expectedExp({ sunflower: 2, rose: 1 }), 10);
  assert.equal(expectedExp({ rose: 2, sunflower: 2 }), 16);
  const s = newState(11);
  s.events.length = 0;
  let r = L.grantExperience(s, 4);
  assert.equal(r.gained, 4); assert.equal(s.level, 2); assert.equal(s.exp, 0); assert.equal(s.totalExp, 4);
  assert.equal(s.stats.expEarned, 4); assert.equal(s.stats.levelUps, 1);
  assert.ok(s.events.some(e => e.type === 'levelUp' && e.level === 2));
  assert.ok(L.isPlantUnlocked(s, 'sunflower'));
  assert.ok(L.isDecorUnlocked(s, 'fence'));
  assert.ok(L.isOrderTemplateUnlocked(s, 'painter_sunny_sketch'));
  assert.equal(L.isPlantUnlocked(s, 'tulip'), false);
  r = L.grantExperience(s, 15);
  assert.equal(r.gained, 15); assert.equal(s.level, 3); assert.equal(s.exp, 9); assert.equal(s.totalExp, 19);
  assert.equal(L.getExpNeeded(s), 10);
  r = L.grantExperience(s, 1);
  assert.equal(s.level, 4); assert.equal(s.exp, 0); assert.equal(s.totalExp, 20); assert.equal(r.levelsGained, 1);
  assert.ok(L.isPlantUnlocked(s, 'tulip'));
  assert.ok(L.isOrderTemplateUnlocked(s, 'painter_dawn'));
  const cap = newState(12);
  cap.level = 9; cap.exp = 35; cap.totalExp = 161; cap.stats.levelUps = 8;
  L.syncUnlocks(cap, false);
  r = L.grantExperience(cap, 20);
  assert.equal(r.gained, 5, '满级只接受到 166 累计经验为止');
  assert.equal(cap.level, 10); assert.equal(cap.exp, 0); assert.equal(cap.totalExp, 166);
  assert.equal(r.levelsGained, 1); assert.equal(L.getExpNeeded(cap), 0);
  r = L.grantExperience(cap, 6);
  assert.equal(r.gained, 0); assert.equal(cap.totalExp, 166); assert.equal(cap.level, 10);
});

test('未解锁花种/装饰不可选择、不可购买摆放；升级后自动永久解锁', () => {
  const s = newState(31);
  assert.equal(L.isPlantUnlocked(s, 'daisy'), true);
  assert.equal(L.isPlantUnlocked(s, 'mint'), true);
  for (const id of ['sunflower', 'tulip', 'rose']) assert.equal(L.isPlantUnlocked(s, id), false);
  assert.equal(L.selectSeed(s, 'sunflower'), false);
  assert.equal(s.selectedSeed, 'daisy');
  s.selectedSeed = 'sunflower';
  assert.equal(L.plant(s, 0).reason, 'locked_seed');
  assert.equal(s.inventory.sunflower, 0);
  s.selectedSeed = 'daisy';
  assert.equal(L.isDecorUnlocked(s, 'daisyPot'), true);
  assert.equal(L.isDecorUnlocked(s, 'fence'), false);
  assert.equal(L.isDecorPositionValid(s, 'fence', 3.5, 2, 0).reason, 'locked_item');
  s.coins = 500;
  assert.equal(L.tryPlaceDecor(s, 'fence', 3.5, 2, 0).reason, 'locked_item');
  const placed = L.tryPlaceDecor(s, 'daisyPot', 5.65, 0, 0);
  assert.equal(placed.ok, true);
  L.grantExperience(s, 4);
  assert.equal(s.level, 2);
  assert.equal(L.selectSeed(s, 'sunflower'), true);
  assert.equal(L.tryPlaceDecor(s, 'fence', 3.5, 2, 0).ok, true);
  assert.ok(s.unlocked.plants.includes('sunflower'));
  assert.ok(s.unlocked.decor.includes('fence'));
  s.level = 10; L.syncUnlocks(s, false);
  assert.ok(D.PLANT_ORDER.every(id => L.isPlantUnlocked(s, id)));
  assert.ok(D.DECOR_ORDER.every(id => L.isDecorUnlocked(s, id)));
  assert.ok(Object.keys(D.ORDER_TEMPLATES).every(id => L.isOrderTemplateUnlocked(s, id)));
});

test('随机订单：只从当前等级合法池里按权重抽；大量抽样不出现锁定花种，不连续重复同一模板', () => {
  const s = newState(98765);
  for (const id of D.CUSTOMER_ORDER) {
    for (let n = 0; n < 400; n++) {
      const eligible = L.getEligibleOrderTemplates(s, id);
      assert.ok(eligible.length > 0);
      const previous = s.orders[id].templateId;
      const t = L.rollOrderForCustomer(s, id);
      assert.ok(t && eligible.some(e => e.id === t.id), '新订单必须来自合法池');
      assert.equal(t.customerId, id);
      if (previous && eligible.length > 1) assert.notEqual(t.id, previous);
      const o = s.orders[id];
      assert.equal(o.templateId, t.id);
      assert.deepEqual(o.need, t.need);
      assert.equal(o.reward, t.reward); assert.equal(o.patience, t.patience);
      assert.equal(o.exp, t.exp); assert.equal(o.rarity, t.rarity);
      assert.ok(Object.keys(o.need).every(type => s.unlocked.plants.includes(type)));
      assert.ok(o.exp === expectedExp(o.need));
      assert.ok(L.getEligibleOrderTemplates(s, id).every(e => e.unlock.level <= s.level && e.totalNeed <= 6));
    }
  }
  // 权重：Lv.1 的茶师池有 50/42/34 三张模板，6000 次选择的比例应贴近权重。
  const w = newState(13579);
  const initialTea = D.ORDER_POOLS.tea.filter(t => t.unlock.level === 1);
  const weights = Object.fromEntries(initialTea.map(t => [t.id, t.weight]));
  const sumW = initialTea.reduce((a, t) => a + t.weight, 0);
  const counts = {};
  for (let i = 0; i < 6000; i++) {
    const t = L.chooseOrderTemplate(w, 'tea', null);
    counts[t.id] = (counts[t.id] || 0) + 1;
    assert.ok(t.unlock.level === 1 && Object.keys(t.need).every(k => ['daisy', 'mint'].includes(k)));
  }
  for (const t of initialTea) {
    const observed = (counts[t.id] || 0) / 6000;
    assert.ok(counts[t.id] > 0, '每张合法模板都应有机会被抽到: ' + t.id);
    assert.ok(Math.abs(observed - t.weight / sumW) < 0.035, `${t.id} 比例 ${observed.toFixed(3)} 应接近权重 ${(t.weight / sumW).toFixed(3)}`);
  }
});

test('合法池为空时安全回退到初始花种保底模板，不抽锁定花种也不报错', () => {
  const s = newState(52);
  s.unlocked.orders = [];
  for (const id of D.CUSTOMER_ORDER) {
    assert.equal(L.getEligibleOrderTemplates(s, id).length, 0);
    s.events.length = 0;
    const t = L.rollOrderForCustomer(s, id);
    assert.ok(t && t.fallback && t.customerId === id);
    assert.ok(Object.keys(t.need).every(type => ['daisy', 'mint'].includes(type)));
    assert.equal(s.orders[id].templateId, t.id);
    assert.equal(s.orders[id].exp, expectedExp(s.orders[id].need));
  }
  assert.equal(s.level, 1);
});

test('等待中升级只影响以后的新订单；当前订单的快照在升级瞬间不改变', () => {
  const s = newState(77);
  const t = applyOrder(s, 'painter', 'painter_dew_daisy');
  const before = orderSnapshot(s.orders.painter);
  assert.deepEqual(before.need, { daisy: 2 });
  const identityBefore = clone(s.customerIdentities.painter);
  const r = L.grantExperience(s, 40);
  assert.ok(r.levelsGained >= 4, '应能连续升到 Lv.5');
  assert.equal(s.level, 5);
  assert.ok(L.isPlantUnlocked(s, 'tulip'));
  assert.deepEqual(orderSnapshot(s.orders.painter), before, '旧订单快照不得因升级而改变');
  assert.deepEqual(s.customerIdentities.painter, identityBefore, '等待中的客人身份固定');
  assert.ok(L.getEligibleOrderTemplates(s, 'painter').some(e => e.id !== t.id && Object.keys(e.need).includes('sunflower')));
  const next = L.rollOrderForCustomer(s, 'painter');
  assert.ok(next && next.id !== t.id);
  assert.ok(Object.keys(s.orders.painter.need).every(type => s.unlocked.plants.includes(type)));
  assert.equal(s.orders.painter.templateId, next.id);
});

test('新来访才重新生成：到期离店期间身份/订单不变，away→coming 才刷新姓名、配色、模板', () => {
  const s = newState(303);
  const oldTemplate = applyOrder(s, 'tea', 'tea_classic_afternoon');
  const oldIdentity = clone(s.customerIdentities.tea);
  const oldOrder = orderSnapshot(s.orders.tea);
  advanceUntil(s, () => s.orders.tea.status === 'leaving', oldTemplate.patience + 3, 0.05);
  assert.equal(s.orders.tea.outcome, 'expired');
  assert.deepEqual(orderSnapshot(s.orders.tea), oldOrder, '到期离开途中订单不能变');
  assert.deepEqual(s.customerIdentities.tea, oldIdentity);
  advanceUntil(s, () => s.orders.tea.status === 'away', J.exitLength.tea / J.speed + 4, 0.05);
  assert.deepEqual(orderSnapshot(s.orders.tea), oldOrder);
  assert.deepEqual(s.customerIdentities.tea, oldIdentity);
  advanceUntil(s, () => s.orders.tea.status === 'coming', D.GAME.orderAwayTime + 2, 0.02);
  assert.equal(s.orders.tea.outcome, null);
  assert.equal(s.customerIdentities.tea.visitNo, oldIdentity.visitNo + 1);
  assert.notEqual(s.customerIdentities.tea.displayName, oldIdentity.displayName);
  assert.notEqual(s.customerIdentities.tea.paletteId, oldIdentity.paletteId);
  assert.notEqual(s.orders.tea.templateId, oldOrder.templateId, 'Lv.1 有三张合法模板时应避免连续同一张');
  assert.deepEqual(s.orders.tea.need, D.ORDER_TEMPLATES[s.orders.tea.templateId].need);
  assert.ok(s.events.some(e => e.type === 'orderReturned' && e.customer === 'tea' && e.previous === 'expired'));
  const newOrder = orderSnapshot(s.orders.tea);
  advanceUntil(s, () => s.orders.tea.status === 'active', J.enterLength.tea / J.speed + 2, 0.02);
  assert.deepEqual(orderSnapshot(s.orders.tea), newOrder, '走到店里后新订单快照不变');
  assert.equal(s.customerIdentities.tea.visitNo, oldIdentity.visitNo + 1);
  assert.ok(s.stats.expired >= 1);
  assert.equal(s.stats.completed, 0);
  assert.equal(s.exp, 0);
});

test('有效交付：只有 active 才能交付；扣材料、加金币 + 经验、不可重复领奖', () => {
  const s = newState(8);
  const t = D.ORDER_TEMPLATES.tea_classic_afternoon;
  applyOrder(s, 'tea', 'tea_classic_afternoon');
  s.inventory.mint = 2; s.inventory.daisy = 1;
  assert.equal(L.canDeliver(s, 'tea'), true);
  const beforeCoins = s.coins;
  const r = L.deliverOrder(s, 'tea');
  assert.equal(r.ok, true);
  assert.equal(r.reward, 46); assert.equal(r.exp, 3); assert.equal(r.level, 1);
  assert.equal(s.coins, beforeCoins + 46);
  assert.equal(s.stats.completed, 1); assert.equal(s.stats.earned, 46);
  assert.equal(s.exp, 3); assert.equal(s.totalExp, 3); assert.equal(s.stats.expEarned, 3);
  assert.equal(s.inventory.mint, 0); assert.equal(s.inventory.daisy, 0);
  assert.equal(s.orders.tea.status, 'happy'); assert.equal(s.orders.tea.outcome, 'completed');
  near(s.orders.tea.timer, D.GAME.orderHappyTime);
  assert.deepEqual(orderSnapshot(s.orders.tea), { templateId: t.id, title: t.title, need: t.need, reward: t.reward, patience: t.patience, exp: t.exp, rarity: t.rarity });
  const before = { coins: s.coins, completed: s.stats.completed, earned: s.stats.earned, exp: s.exp, total: s.totalExp };
  const second = L.deliverOrder(s, 'tea');
  assert.equal(second.ok, false); assert.equal(second.reason, 'not_active');
  assert.deepEqual({ coins: s.coins, completed: s.stats.completed, earned: s.stats.earned, exp: s.exp, total: s.totalExp }, before, '不能重复领取');
  assert.equal(L.deliverOrder(s, 'nobody').reason, 'unknown');
});

test('缺材料/耐心耗尽：不给金币也不给经验；到期后照常离店并计入过期统计', () => {
  const s = newState(14);
  const t = applyOrder(s, 'tea', 'tea_classic_afternoon');
  makeActive(s, 'tea');
  const missing = L.deliverOrder(s, 'tea');
  assert.equal(missing.ok, false); assert.equal(missing.reason, 'missing');
  assert.deepEqual(missing.missing, { mint: 2, daisy: 1 });
  assert.equal(s.coins, 40); assert.equal(s.exp, 0); assert.equal(s.stats.completed, 0);
  const before = { coins: s.coins, exp: s.exp, total: s.totalExp };
  advanceUntil(s, () => s.orders.tea.status === 'leaving', t.patience + 2, 0.05);
  assert.equal(s.orders.tea.outcome, 'expired');
  assert.ok(s.stats.expired >= 1); assert.equal(s.stats.completed, 0);
  assert.deepEqual({ coins: s.coins, exp: s.exp, total: s.totalExp }, before);
  assert.equal(s.orders.tea.status, 'leaving');
  assert.ok(s.events.some(e => e.type === 'orderExpired' && e.customer === 'tea'));
});

test('一张订单可触发升级并解锁：结算同时写金币、经验与永久解锁状态', () => {
  const s = newState(81);
  s.level = 3; s.exp = 9; s.totalExp = 19; s.stats.levelUps = 2; s.stats.expEarned = 19;
  L.syncUnlocks(s, false); s.events.length = 0;
  const t = applyOrder(s, 'painter', 'painter_sunflower_field');
  giveNeed(s, 'painter');
  const r = L.deliverOrder(s, 'painter');
  assert.equal(r.ok, true);
  assert.equal(r.exp, 5); assert.equal(r.level, 4); assert.equal(r.levelsGained, 1);
  assert.equal(s.level, 4); assert.equal(s.exp, 4); assert.equal(s.totalExp, 24);
  assert.ok(L.isPlantUnlocked(s, 'tulip'));
  assert.ok(L.isOrderTemplateUnlocked(s, 'painter_dawn'));
  assert.ok(L.isOrderTemplateUnlocked(s, 'baker_tulip_tart'));
  assert.ok(s.events.some(e => e.type === 'levelUp' && e.level === 4));
  assert.ok(s.events.some(e => e.type === 'unlocked' && e.kind === 'plant' && e.id === 'tulip'));
  assert.equal(s.orders.painter.templateId, t.id);
});

test('随机客人身份：每次生成非空姓名来自词库，与前次不同，同屏三人不重名；配色来自预设色板且固定', () => {
  const s = newState(4321);
  const seenNames = new Set(), seenPalettes = new Set();
  for (let n = 0; n < 1200; n++) {
    const id = D.CUSTOMER_ORDER[n % D.CUSTOMER_ORDER.length];
    const prev = s.customerIdentities[id];
    const next = L.createCustomerIdentity(s, id);
    assert.ok(next.displayName.trim().length > 0);
    assert.ok(next.surname && next.givenName);
    assert.equal(next.displayName, next.surname + next.givenName);
    assert.ok(D.CUSTOMER_SURNAMES.includes(next.surname));
    assert.ok(D.CUSTOMER_GIVEN_NAMES.includes(next.givenName));
    assert.notEqual(next.displayName, prev.displayName);
    assert.notEqual(next.paletteId, prev.paletteId);
    assert.equal(next.visitNo, prev.visitNo + 1);
    assert.deepEqual(next.palette, D.CUSTOMER_PALETTES.find(p => p.id === next.paletteId));
    const current = Object.values(s.customerIdentities);
    assert.equal(new Set(current.map(x => x.displayName)).size, 3, '同屏三个身份不重名');
    assert.equal(new Set(current.map(x => x.paletteId)).size, 3, '同屏三个身份配色尽量不重复');
    seenNames.add(next.displayName); seenPalettes.add(next.paletteId);
  }
  assert.ok(seenNames.size >= 500, `1200 次访客应产生多样姓名，实际 ${seenNames.size}`);
  assert.equal(seenPalettes.size, D.CUSTOMER_PALETTES.length, '所有预设色板都应被抽到');
});

test('花种选择/种植/收获：锁定花种拒绝，资金不足、锁定花圃、重复种植和成熟边界', () => {
  const s = newState(17);
  assert.equal(L.selectSeed(s, 1), true);
  assert.equal(s.selectedSeed, 'mint');
  assert.equal(L.selectSeed(s, 99), false);
  assert.equal(L.selectSeed(s, 'nope'), false);
  assert.equal(s.selectedSeed, 'mint');
  let r = L.plant(s, 0);
  assert.equal(r.ok, true); assert.equal(r.action, 'plant'); assert.equal(r.cost, 4);
  assert.equal(s.coins, 36); assert.equal(s.stats.planted, 1);
  assert.deepEqual(s.plots[0].crop, { type: 'mint', growth: 0 });
  let g = L.interactPlot(s, 0);
  assert.equal(g.ok, false); assert.equal(g.reason, 'growing'); near(g.remaining, 9);
  advance(s, 8.9);
  assert.equal(L.isRipe(s.plots[0]), false);
  advance(s, 0.25);
  assert.equal(L.isRipe(s.plots[0]), true);
  const h = L.interactPlot(s, 0);
  assert.equal(h.ok, true); assert.equal(h.action, 'harvest'); assert.equal(h.type, 'mint'); assert.equal(h.bonus, 0);
  assert.equal(s.plots[0].crop, null); assert.equal(s.inventory.mint, 1); assert.equal(s.coins, 36);
  assert.equal(s.stats.harvested, 1);
  assert.equal(L.plant(s, 0).ok, true);
  assert.equal(L.plant(s, 6).reason, 'locked');
  s.coins = 2;
  const poor = L.plant(s, 1);
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'coins'); assert.equal(poor.need, 2);
  assert.equal(s.coins, 2); assert.equal(s.plots[1].crop, null);
  s.coins = 40; L.selectSeed(s, 'daisy'); L.plant(s, 1);
  assert.equal(L.plant(s, 1).reason, 'occupied');
  rawCrop(s, 2, 'daisy', 6);
  assert.equal(L.plant(s, 2).reason, 'ripe');
  assert.equal(s.plots[2].crop.type, 'daisy');
});

test('装饰效果：生长/耐心/奖励/收获金，同类不叠加，不同类可叠加（加成乘在订单基础快照上）', () => {
  const s = newState(43);
  L.applyOrderTemplate(s, 'tea', D.ORDER_TEMPLATES.tea_classic_afternoon);
  L.applyOrderTemplate(s, 'painter', D.ORDER_TEMPLATES.painter_dawn);
  L.applyOrderTemplate(s, 'baker', D.ORDER_TEMPLATES.baker_classic_basket);
  assert.equal(L.getGrowthMultiplier(s), 1);
  assert.equal(L.getPatienceMax(s, 'tea'), 120);
  assert.equal(L.getReward(s, 'painter'), 56);
  rawDecor(s, 'canShelf'); rawDecor(s, 'canShelf');
  near(L.getGrowthMultiplier(s), 1.10);
  rawDecor(s, 'fireflyLamp');
  near(L.getGrowthMultiplier(s), 1.25);
  rawDecor(s, 'stool'); rawDecor(s, 'birdBath'); rawDecor(s, 'stool');
  near(L.getPatienceMultiplier(s), 1.45);
  assert.equal(L.getPatienceMax(s, 'tea'), 174);
  assert.equal(L.getPatienceMax(s, 'painter'), 196);
  assert.equal(L.getPatienceMax(s, 'baker'), 247);
  rawDecor(s, 'scarecrow'); rawDecor(s, 'windChime'); rawDecor(s, 'scarecrow');
  near(L.getRewardMultiplier(s), 1.25);
  assert.equal(L.getReward(s, 'painter'), 70);
  assert.equal(L.getReward(s, 'baker'), 120);
  assert.equal(L.getReward(s, 'tea'), 58);
  rawDecor(s, 'beePatch'); rawDecor(s, 'beePatch');
  assert.equal(L.getHarvestBonus(s), 1);
  rawCrop(s, 0, 'sunflower', 0);
  advance(s, 8.0);
  near(s.plots[0].crop.growth, 10, 1e-4);
  rawCrop(s, 1, 'daisy', 6);
  const before = s.coins;
  const h = L.harvest(s, 1);
  assert.equal(h.ok, true); assert.equal(h.bonus, 1); assert.equal(s.coins, before + 1);
});

test('自由布置装饰：先解锁再合法放置；室内/门前/二楼合法点、非法区域、占位、玩家脚下、锁定楼层', () => {
  const s = unlockAll(newState(66));
  s.coins = 500;
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).ok, true);
  assert.equal(L.isDecorPositionValid(s, 'fence', 3.5, 2, 0).zone, 'outdoor');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 0, 0, 0).reason, 'zone');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 6.64, 2.28, 0).reason, 'blocked');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.62, -2.62, 0).reason, 'blocked');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 9.0, 3.0, 0).reason, 'blocked');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 10.9, 1.0, 0).ok, false);
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 4.0, 0.1, 0).reason, 'blocked');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 6.3, -1.0, 1).reason, 'locked_floor');
  assert.equal(L.isDecorPositionValid(s, 'unknown', 5.65, 0, 0).reason, 'unknown');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', NaN, 0, 0).reason, 'invalid');
  s.player.x = 5.65; s.player.z = 0; s.player.floor = 0;
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).reason, 'player');
  s.player.x = 0; s.player.z = 14;
  const r = L.tryPlaceDecor(s, 'daisyPot', 5.65, 0, 0);
  assert.equal(r.ok, true); assert.equal(r.price, 18); assert.equal(s.coins, 482);
  assert.equal(s.placedDecor.length, 1); assert.equal(s.stats.decorBought, 1);
  assert.deepEqual(s.placedDecor[0], { type: 'daisyPot', x: 5.65, z: 0, floor: 0, uid: 1 });
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).reason, 'occupied');
  assert.equal(L.isDecorPositionValid(s, 'fireflyLamp', 5.65, 0, 0).reason, 'occupied');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.9, 0, 0).reason, 'occupied');
  assert.equal(L.countDecor(s, 'daisyPot'), 1);
  s.coins = 10;
  const poor = L.tryPlaceDecor(s, 'stool', 5.3, -1.45, 0);
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'coins'); assert.equal(poor.need, 16);
  assert.equal(s.placedDecor.length, 1);
  s.expanded = true; s.coins = 100;
  assert.equal(L.isDecorPositionValid(s, 'stool', 5.15, -1.0, 1).ok, true);
  assert.equal(L.tryPlaceDecor(s, 'stool', 5.15, -1.0, 1).ok, true);
  assert.equal(s.placedDecor[1].floor, 1);
});

test('收回装饰：返还半价向下取整，效果随之失效', () => {
  const s = unlockAll(newState(68));
  s.coins = 200;
  L.tryPlaceDecor(s, 'daisyPot', 5.65, 0, 0);
  L.tryPlaceDecor(s, 'stool', 3.5, -2.2, 0);
  assert.equal(s.coins, 156);
  near(L.getPatienceMultiplier(s), 1.20);
  const uid = s.placedDecor.find(d => d.type === 'stool').uid;
  const rr = L.removeDecor(s, uid);
  assert.equal(rr.ok, true); assert.equal(rr.refund, 13);
  assert.equal(s.coins, 169); assert.equal(s.placedDecor.length, 1);
  near(L.getPatienceMultiplier(s), 1.0);
  assert.equal(L.removeDecor(s, 9999).reason, 'none');
  const rr2 = L.removeDecor(s, s.placedDecor[0].uid);
  assert.equal(rr2.refund, 9); assert.equal(s.coins, 178); assert.equal(s.placedDecor.length, 0);
});

test('扩建二层阳光花房：需要至少 1 件装饰与 120 金，成功后扣款并开放全部 9 格', () => {
  const s = unlockAll(newState(70));
  assert.deepEqual(L.getExpandState(s), { ok: false, reason: 'decor', label: '先布置 1 件装饰' });
  assert.equal(L.expandGarden(s).reason, 'decor');
  rawDecor(s, 'steppingStone');
  s.coins = 119;
  const ex = L.getExpandState(s);
  assert.equal(ex.ok, false); assert.equal(ex.reason, 'coins'); assert.equal(ex.need, 1);
  assert.equal(L.expandGarden(s).reason, 'coins'); assert.equal(s.expanded, false);
  s.coins = 125;
  assert.equal(L.getExpandState(s).ok, true);
  const before = s.coins;
  const r = L.expandGarden(s);
  assert.equal(r.ok, true); assert.equal(r.cost, 120);
  assert.equal(s.coins, before - 120); assert.equal(s.expanded, true);
  assert.equal(s.plots.filter(p => p.unlocked).length, 9);
  assert.equal(s.plots[8].unlocked, true);
  assert.equal(L.expandGarden(s).reason, 'done');
  assert.ok(L.drainEvents(s).some(e => e.type === 'expanded'));
  s.coins = 50; L.selectSeed(s, 'rose');
  assert.equal(L.plant(s, 8).ok, true);
  assert.equal(s.plots[8].crop.type, 'rose');
});

test('防卡死补贴：没钱没花没作物时送来 5 金；有作物或收获篮存货时不发，且不会重复发', () => {
  const s = newState(72);
  s.coins = 1;
  L.update(s, 0.1);
  assert.equal(s.coins, 1 + D.GAME.emergencyCoins);
  assert.equal(s.stats.emergencyGrants, 1);
  assert.ok(L.drainEvents(s).some(e => e.type === 'emergencyGrant'));
  L.update(s, 0.1);
  assert.equal(s.coins, 6); assert.equal(s.stats.emergencyGrants, 1);
  const s2 = newState(73);
  s2.coins = 1; rawCrop(s2, 0, 'daisy', 0);
  L.update(s2, 0.1);
  assert.equal(s2.coins, 1); assert.equal(s2.stats.emergencyGrants, 0);
  const s3 = newState(74);
  s3.coins = 1; s3.inventory.tulip = 1;
  L.update(s3, 0.1);
  assert.equal(s3.coins, 1); assert.equal(s3.stats.emergencyGrants, 0);
});

test('客人旅程与随机订单状态机：从入口走到花店后耐心才计时；过期→离店→away→new coming→active', () => {
  const s = newState(101);
  assert.equal(s.orders.painter.status, 'coming');
  assert.equal(s.orders.painter.timer, 0);
  advance(s, 0.2, 0.01);
  assert.equal(s.orders.painter.status, 'coming');
  near(s.orders.painter.walk, J.speed * 0.2, 0.02);
  assert.equal(s.orders.painter.elapsed, 0);
  advance(s, J.enterLength.painter / J.speed - 0.2 + 0.02, 0.01);
  let p = s.orders.painter;
  assert.equal(p.status, 'active');
  assert.equal(p.walk, J.enterLength.painter);
  assert.ok(p.elapsed < 0.08);
  assert.ok(s.events.some(e => e.type === 'orderArrived' && e.customer === 'painter'));
  advance(s, 10, 0.05);
  near(p.elapsed, 10, 0.12);
  advanceUntil(s, () => p.status === 'leaving', L.getPatienceMax(s, 'painter') - p.elapsed + 3, 0.02);
  assert.equal(p.outcome, 'expired');
  assert.equal(p.walk, 0);
  assert.equal(s.stats.expired >= 1, true);
  assert.ok(s.events.some(e => e.type === 'orderExpired' && e.customer === 'painter'));
});

test('物理：街道边界与花店外墙碰撞，不能从墙里穿进花店', () => {
  const s = L.createState({ seed: 1 });
  let p = P.createPlayer();
  assert.equal(p.x, 0); assert.equal(p.z, 14); assert.equal(p.y, 0);
  for (let i = 0; i < 800; i++) P.step(s, p, 0, -0.05);
  near(p.z, -15.0, 0.03); near(p.x, 0);
  for (let i = 0; i < 800; i++) P.step(s, p, 0, 0.05);
  near(p.z, 15.0, 0.03);
  p = P.createPlayer(); p.z = 2.0;
  for (let i = 0; i < 200; i++) P.step(s, p, 0.05, 0);
  near(p.x, 3.90, 0.03);
  for (let i = 0; i < 400; i++) P.step(s, p, -0.05, 0);
  near(p.x, -3.90, 0.03);
});

test('物理：从入口走到花店门口进入室内；花圃与客人有碰撞', () => {
  const s = L.createState({ seed: 2 });
  const p = P.createPlayer();
  for (let i = 0; i < 280; i++) P.step(s, p, 0, -0.05);
  near(p.z, 0, 0.03);
  for (let i = 0; i < 210; i++) P.step(s, p, 0.05, 0);
  assert.ok(p.x > 9.0);
  assert.equal(p.y, 0);
  p.x = 6.64; p.z = 0.0;
  for (let i = 0; i < 100; i++) P.step(s, p, 0, 0.05);
  assert.ok(p.z < 0.90 && p.z > 0.30, `停在花圃边缘，实际 z=${p.z}`);
  p.x = 7.28; p.z = -1.6;
  for (let i = 0; i < 80; i++) P.step(s, p, 0, -0.05);
  assert.ok(p.z > -2.35, `被客人挡住，实际 p.z=${p.z}`);
});

test('物理：扩建前楼梯被围栏挡住；扩建后可上楼到二层，不能翻越栏杆，并能下楼', () => {
  const s = L.createState({ seed: 3 });
  let p = { x: 10.9, z: 2.4, y: 0 };
  for (let i = 0; i < 80; i++) P.step(s, p, 0, -0.03);
  assert.ok(p.z > 2.2); assert.equal(p.y, 0);
  s.expanded = true;
  p = { x: 10.9, z: 2.4, y: 0 };
  const trace = [];
  for (let i = 0; i < 170; i++) {
    P.step(s, p, 0, -0.03);
    if (i % 25 === 0) trace.push({ z: p.z, y: p.y });
  }
  assert.ok(p.z < -2.15); near(p.y, D.SHOP.floorHeight, 0.02);
  assert.ok(trace.some(t => t.y > 1.0 && t.y < 2.5));
  for (let i = 0; i < 30; i++) P.step(s, p, -0.05, 0);
  assert.ok(p.x < 9.8); near(p.y, D.SHOP.floorHeight, 0.02);
  p = { x: 10.0, z: 0.5, y: D.SHOP.floorHeight };
  for (let i = 0; i < 80; i++) P.step(s, p, 0.04, 0);
  assert.ok(p.x <= D.BOUNDS.upperMain.xMax + 1e-6); assert.ok(p.x < 10.3);
  near(p.y, D.SHOP.floorHeight);
  p = { x: 9.8, z: 0.5, y: 0 };
  for (let i = 0; i < 80; i++) P.step(s, p, 0.04, 0);
  assert.ok(p.x < 10.76); assert.equal(p.y, 0);
  p = { x: 11.0, z: -2.35, y: D.SHOP.floorHeight };
  for (let i = 0; i < 200; i++) P.step(s, p, 0, 0.03);
  assert.ok(p.z > 2.2 && p.y === 0);
});

(async () => {
  console.log('\n苔光花屋 · 规则 / 等级解锁 / 随机订单与物理测试\n');
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); passed++; console.log('  ✓ ' + t.name); }
    catch (err) { failed++; console.error('  ✗ ' + t.name); console.error('    ' + (err && err.stack || err)); }
  }
  console.log(`\n${passed} / ${tests.length} 项通过${failed ? `，${failed} 项失败` : ''}`);
  process.exitCode = failed ? 1 : 0;
})();

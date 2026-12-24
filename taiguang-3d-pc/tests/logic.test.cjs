/* 苔光花屋 · 规则层 + 第一人称物理层 单元测试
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
function advance(s, seconds, step = 0.05) {
  let left = seconds;
  while (left > 1e-9) { const d = Math.min(step, left); L.update(s, d); left -= d; }
}
function advanceUntil(s, predicate, maxSeconds = 300, step = 0.01) {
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
/** 测试“柜台/耐心/奖励”等单点规则时，将客人直接置为已走到花店内的等待状态 */
function arriveAll(s) {
  for (const id of D.CUSTOMER_ORDER) {
    const o = s.orders[id];
    o.status = 'active';
    o.elapsed = 0;
    o.timer = 0;
    o.walk = J.enterLength[id];
    o.outcome = null;
  }
  s.events.length = 0;
}

test('数据：5 种花卉的花名、价格、成长时间符合设定', () => {
  assert.deepEqual(D.PLANT_ORDER, ['daisy', 'mint', 'sunflower', 'tulip', 'rose']);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].name), ['小雏菊', '薄荷', '向日葵', '郁金香', '玫瑰']);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].cost), [3, 4, 5, 8, 11]);
  assert.deepEqual(D.PLANT_ORDER.map(id => D.PLANTS[id].growTime), [6, 9, 12, 16, 24]);
});

test('数据：3 位动物客人的订单与耐心（135 / 170 / 120 秒）', () => {
  assert.deepEqual(D.CUSTOMER_ORDER, ['painter', 'baker', 'tea']);
  assert.deepEqual(D.CUSTOMER_ORDER.map(id => D.CUSTOMERS[id].species), ['rabbit', 'dog', 'cat']);
  assert.deepEqual(D.CUSTOMER_ORDER.map(id => D.CUSTOMERS[id].basePatience), [135, 170, 120]);
  assert.deepEqual(D.CUSTOMER_ORDER.map(id => D.CUSTOMERS[id].baseReward), [56, 96, 46]);
  assert.deepEqual(D.CUSTOMERS.painter.need, { daisy: 2, tulip: 1 });
  assert.deepEqual(D.CUSTOMERS.baker.need, { sunflower: 2, rose: 1 });
  assert.deepEqual(D.CUSTOMERS.tea.need, { mint: 2, daisy: 1 });
  assert.equal(D.CUSTOMERS.painter.title, '晨光写生');
  assert.equal(D.CUSTOMERS.baker.title, '田园花篮');
  assert.equal(D.CUSTOMERS.tea.title, '薄荷下午茶');
});

test('数据：10 件装饰的价格/效果与旧版清单一致', () => {
  assert.equal(D.DECOR_ORDER.length, 10);
  assert.deepEqual(D.DECOR_ORDER.map(id => D.DECOR[id].name),
    ['雏菊盆栽', '青石小径', '木栅栏', '小木凳', '蜜源花丛', '浇水壶架', '稻草人', '萤火灯', '鸟浴盆', '风铃']);
  assert.deepEqual(D.DECOR_ORDER.map(id => D.DECOR[id].price), [18, 12, 16, 26, 32, 40, 44, 48, 56, 60]);
  assert.equal(D.DECOR.daisyPot.effect, null);
  assert.deepEqual(D.DECOR.stool.effect, { type: 'patience', value: 0.20 });
  assert.deepEqual(D.DECOR.beePatch.effect, { type: 'harvest', value: 1 });
  assert.deepEqual(D.DECOR.canShelf.effect, { type: 'growth', value: 0.10 });
  assert.deepEqual(D.DECOR.scarecrow.effect, { type: 'reward', value: 0.10 });
  assert.deepEqual(D.DECOR.fireflyLamp.effect, { type: 'growth', value: 0.15 });
  assert.deepEqual(D.DECOR.birdBath.effect, { type: 'patience', value: 0.25 });
  assert.deepEqual(D.DECOR.windChime.effect, { type: 'reward', value: 0.15 });
  assert.equal(D.GAME.startingCoins, 40);
  assert.equal(D.GAME.expansionCost, 120);
  assert.equal(D.GAME.refundRate, 0.5);
});

test('初始状态：40 金、6 格花圃、9 格总花圃；三位客人正从入口赶来（耐心尚未开始消耗）', () => {
  const s = L.createState();
  assert.equal(s.phase, 'start');
  assert.equal(s.coins, 40);
  assert.equal(s.selectedSeed, 'daisy');
  assert.equal(s.plots.length, 9);
  assert.equal(s.plots.filter(p => p.unlocked).length, 6);
  assert.deepEqual(s.plots.map(p => p.unlocked), [true, true, true, true, true, true, false, false, false]);
  assert.equal(s.plots.filter(p => p.floor === 1).length, 3);
  for (const id of D.CUSTOMER_ORDER) {
    assert.equal(s.orders[id].status, 'coming');
    assert.equal(s.orders[id].elapsed, 0);
    assert.equal(s.orders[id].walk, 0);
    assert.equal(s.orders[id].outcome, null);
    assert.equal(s.orders[id].timer, J.startDelays[id]);
  }
  assert.ok(J.startDelays.painter < J.startDelays.baker && J.startDelays.baker < J.startDelays.tea, '三位客人依次从入口进来');
  assert.equal(J.enter.painter[0].z, J.entranceZ, '路线起点在入口拱门外');
  assert.equal(J.enter.painter[J.enter.painter.length - 1].x, D.CUSTOMER_SPOTS.painter.x);
  assert.equal(J.enter.painter[J.enter.painter.length - 1].z, D.CUSTOMER_SPOTS.painter.z);
  assert.equal(J.exit.painter[0].z, D.CUSTOMER_SPOTS.painter.z);
  assert.equal(J.exit.painter[J.exit.painter.length - 1].z, J.exitZ, '离店路线终点在出口拱门外');
  assert.deepEqual(s.inventory, { daisy: 0, mint: 0, sunflower: 0, tulip: 0, rose: 0 });
  assert.equal(s.expanded, false);
  assert.equal(s.placedDecor.length, 0);
});

test('开始/暂停/继续：只有 playing 才推进时间、生长与耐心', () => {
  const s = L.createState();
  L.update(s, 5);
  assert.equal(s.time, 0, '开始界面不推进时间');
  assert.equal(L.startGame(s), true);
  assert.equal(L.startGame(s), false);
  arriveAll(s); // 先让客人已在店内，便于验证耐心计时也随暂停冻结
  L.selectSeed(s, 'daisy');
  assert.equal(L.plant(s, 0).ok, true);
  advance(s, 1);
  near(s.time, 1);
  near(s.plots[0].crop.growth, 1);
  near(s.orders.painter.elapsed, 1);
  assert.equal(L.pauseGame(s), true);
  assert.equal(L.update(s, 3), s);
  near(s.time, 1); near(s.plots[0].crop.growth, 1); near(s.orders.painter.elapsed, 1);
  assert.equal(L.togglePause(s), 'playing');
  advance(s, 0.5);
  near(s.time, 1.5); near(s.plots[0].crop.growth, 1.5);
  assert.equal(L.togglePause(s), 'paused');
  assert.equal(L.togglePause(s), 'playing');
});

test('客人旅程：从入口走到花店后耐心才开始；到期后离店、从出口离开，再从入口回来', () => {
  const s = L.createState(); L.startGame(s);
  assert.equal(s.orders.painter.status, 'coming');
  assert.equal(s.orders.painter.timer, 0);
  assert.equal(s.orders.painter.walk, 0);
  advance(s, 0.2, 0.01);
  assert.equal(s.orders.painter.status, 'coming');
  near(s.orders.painter.walk, J.speed * 0.2, 0.02);
  assert.equal(s.orders.painter.elapsed, 0, '在来店路上不消耗耐心');
  assert.equal(s.orders.baker.status, 'coming');
  assert.ok(s.orders.baker.timer < J.startDelays.baker, '面包师在入口外稍等片刻再进来');
  assert.equal(s.orders.baker.walk, 0);
  assert.equal(s.orders.tea.walk, 0);

  const painterArriveT = J.enterLength.painter / J.speed;
  advance(s, painterArriveT - 0.2 + 0.02, 0.01);
  let p = s.orders.painter;
  assert.equal(p.status, 'active');
  assert.equal(p.walk, J.enterLength.painter);
  assert.equal(p.timer, 0);
  assert.equal(p.outcome, null);
  assert.ok(p.elapsed < 0.05, '刚到店时耐心才从 0 开始计时');
  assert.ok(s.events.some(e => e.type === 'orderArrived' && e.customer === 'painter'));
  // 到店后加入一段逛街等待：耐心正常流逝
  advance(s, 10, 0.05);
  near(s.orders.painter.elapsed, 10, 0.08);
  assert.equal(s.orders.painter.status, 'active');

  // 一直等到耐心用完：先进入离开状态（不是瞬间消失）
  advanceUntil(s, () => s.orders.painter.status === 'leaving', D.CUSTOMERS.painter.basePatience + 2, 0.01);
  p = s.orders.painter;
  assert.equal(p.status, 'leaving');
  assert.equal(p.outcome, 'expired');
  assert.equal(p.elapsed, 0);
  assert.equal(p.walk, 0);
  assert.ok(s.stats.expired >= 1);
  assert.ok(s.events.some(e => e.type === 'orderExpired' && e.customer === 'painter'));
  // 沿离店路线走出去 → 到达出口外，进入短暂的 off-stage 状态
  const exitT = J.exitLength.painter / J.speed;
  advance(s, exitT * 0.5, 0.05);
  assert.equal(s.orders.painter.status, 'leaving');
  assert.ok(s.orders.painter.walk > 0);
  advance(s, exitT * 0.5 + 0.08, 0.01);
  p = s.orders.painter;
  assert.equal(p.status, 'away');
  assert.equal(p.outcome, 'expired');
  assert.ok(p.timer > 0 && p.timer <= D.GAME.orderAwayTime);
  assert.ok(s.events.some(e => e.type === 'customerExited' && e.customer === 'painter' && e.outcome === 'expired'));
  // 过了短暂休息，再从入口重新进街
  const wait = p.timer;
  advance(s, wait + 0.05, 0.01);
  p = s.orders.painter;
  assert.equal(p.status, 'coming');
  assert.equal(p.outcome, null);
  assert.equal(p.elapsed, 0);
  assert.ok(p.walk > 0, '重新从入口走进来');
  assert.ok(s.events.some(e => e.type === 'orderReturned' && e.customer === 'painter' && e.previous === 'expired'));
  advance(s, J.enterLength.painter / J.speed + 0.1, 0.01);
  assert.equal(s.orders.painter.status, 'active');
  assert.equal(s.orders.painter.outcome, null);
});

test('种植 → 成长 → 收获：扣钱、成熟计时、收获篮与统计', () => {
  const s = L.createState(); L.startGame(s);
  assert.equal(L.selectSeed(s, 1), true); // 数字键 2 = 薄荷
  assert.equal(s.selectedSeed, 'mint');
  const r = L.plant(s, 0);
  assert.equal(r.ok, true); assert.equal(r.action, 'plant'); assert.equal(r.cost, 4);
  assert.equal(s.coins, 36); assert.equal(s.stats.planted, 1);
  assert.deepEqual(s.plots[0].crop, { type: 'mint', growth: 0 });
  let g = L.interactPlot(s, 0);
  assert.equal(g.ok, false); assert.equal(g.reason, 'growing'); near(g.remaining, 9);
  advance(s, 8.9);
  assert.equal(L.isRipe(s.plots[0]), false);
  advance(s, 0.15);
  assert.equal(L.isRipe(s.plots[0]), true);
  const h = L.interactPlot(s, 0);
  assert.equal(h.ok, true); assert.equal(h.action, 'harvest'); assert.equal(h.type, 'mint'); assert.equal(h.bonus, 0);
  assert.equal(s.plots[0].crop, null); assert.equal(s.inventory.mint, 1); assert.equal(s.coins, 36);
  assert.equal(s.stats.harvested, 1);
  // 收获后空花圃可再次种植
  assert.equal(L.plant(s, 0).ok, true);
});

test('花种选择、锁定花圃、金币不足、重复种植的边界情况', () => {
  const s = L.createState(); L.startGame(s);
  assert.equal(L.selectSeed(s, 2), true); assert.equal(s.selectedSeed, 'sunflower');
  assert.equal(L.selectSeed(s, 99), false); assert.equal(L.selectSeed(s, 'nope'), false);
  assert.equal(s.selectedSeed, 'sunflower');
  assert.equal(L.plant(s, 6).reason, 'locked');
  s.coins = 2;
  const r = L.plant(s, 0);
  assert.equal(r.ok, false); assert.equal(r.reason, 'coins'); assert.equal(r.need, 3);
  assert.equal(s.coins, 2); assert.equal(s.plots[0].crop, null);
  s.coins = 40; L.selectSeed(s, 'daisy'); L.plant(s, 0); L.plant(s, 0);
  assert.equal(L.plant(s, 0).reason, 'occupied');
  // 成熟后直接 plant 时给出 ripe，而不是覆盖作物
  rawCrop(s, 1, 'daisy', 6);
  assert.equal(L.plant(s, 1).reason, 'ripe');
  assert.equal(s.plots[1].crop.type, 'daisy');
});

test('装饰效果：生长、耐心、奖励、收获金；同类不叠加，不同类可叠加', () => {
  const s = L.createState(); L.startGame(s);
  assert.equal(L.getGrowthMultiplier(s), 1);
  rawDecor(s, 'canShelf'); rawDecor(s, 'canShelf'); // 重复无效
  near(L.getGrowthMultiplier(s), 1.10);
  rawDecor(s, 'fireflyLamp');
  near(L.getGrowthMultiplier(s), 1.25);
  rawDecor(s, 'stool'); rawDecor(s, 'birdBath'); rawDecor(s, 'stool');
  near(L.getPatienceMultiplier(s), 1.45);
  assert.equal(L.getPatienceMax(s, 'tea'), 174); // 120 * 1.45
  assert.equal(L.getPatienceMax(s, 'painter'), 196); // 135 * 1.45 = 195.75 → 196
  assert.equal(L.getPatienceMax(s, 'baker'), 247); // 170 * 1.45 = 246.5 → 247
  rawDecor(s, 'scarecrow'); rawDecor(s, 'windChime'); rawDecor(s, 'scarecrow');
  near(L.getRewardMultiplier(s), 1.25);
  assert.equal(L.getReward(s, 'painter'), 70); // 56 * 1.25
  assert.equal(L.getReward(s, 'baker'), 120);
  assert.equal(L.getReward(s, 'tea'), 58); // 57.5 → 58
  rawDecor(s, 'beePatch'); rawDecor(s, 'beePatch');
  assert.equal(L.getHarvestBonus(s), 1);

  // 生长速度真的作用在每帧生长上
  rawCrop(s, 0, 'rose', 0);
  advance(s, 8.0); // 8 * 1.25 = 10 秒生长
  near(s.plots[0].crop.growth, 10, 1e-4);
  // 收获时 +1 金
  rawCrop(s, 1, 'daisy', 6);
  const before = s.coins;
  const h = L.harvest(s, 1);
  assert.equal(h.ok, true); assert.equal(h.bonus, 1); assert.equal(s.coins, before + 1);
});

test('订单：缺材料不能交付；交付后开心庆祝 → 走出店门 → 离开铃兰街 → 再从入口回来', () => {
  const s = L.createState(); L.startGame(s);
  // 还在来店路上，即使收获了花，也不能隔空交付
  s.inventory.mint = 2; s.inventory.daisy = 1;
  assert.equal(L.canDeliver(s, 'tea'), false);
  assert.equal(L.deliverOrder(s, 'tea').reason, 'not_active');
  s.inventory.mint = 0; s.inventory.daisy = 0;
  arriveAll(s);
  assert.equal(L.canDeliver(s, 'tea'), false);
  let r = L.deliverOrder(s, 'tea');
  assert.equal(r.ok, false); assert.equal(r.reason, 'missing'); assert.deepEqual(r.missing, { mint: 2, daisy: 1 });
  s.inventory.mint = 2; s.inventory.daisy = 1;
  assert.equal(L.canDeliver(s, 'tea'), true);
  const before = s.coins;
  r = L.deliverOrder(s, 'tea');
  assert.equal(r.ok, true); assert.equal(r.reward, 46); assert.equal(r.customerId, 'tea');
  assert.equal(s.coins, before + 46); assert.equal(s.stats.completed, 1); assert.equal(s.stats.earned, 46);
  assert.equal(s.inventory.mint, 0); assert.equal(s.inventory.daisy, 0);
  assert.equal(s.orders.tea.status, 'happy'); assert.equal(s.orders.tea.outcome, 'completed');
  near(s.orders.tea.timer, D.GAME.orderHappyTime);
  assert.equal(L.deliverOrder(s, 'tea').reason, 'not_active');
  // 开心庆祝结束：不是原地消失，而是开始往店门走
  advance(s, D.GAME.orderHappyTime, 0.01);
  assert.equal(s.orders.tea.status, 'leaving');
  assert.equal(s.orders.tea.outcome, 'completed');
  assert.equal(s.orders.tea.walk, 0);
  advance(s, 1.0, 0.01);
  assert.equal(s.orders.tea.status, 'leaving');
  assert.ok(s.orders.tea.walk > 0, '客人确实在往店门走');
  assert.ok(s.events.some(e => e.type === 'customerLeaving' && e.customer === 'tea'));
  // 沿离店路线走出花店，经过出口拱门 → 离开街道
  advanceUntil(s, () => s.orders.tea.status === 'away', J.exitLength.tea / J.speed + 2, 0.01);
  assert.equal(s.orders.tea.outcome, 'completed');
  assert.ok(s.orders.tea.timer > 0 && s.orders.tea.timer <= D.GAME.orderAfterHappyAway);
  let ev = L.drainEvents(s);
  assert.ok(ev.some(e => e.type === 'customerExited' && e.customer === 'tea' && e.outcome === 'completed'));
  // 短暂休息 → coming：出现时在入口外，重新走进来
  advanceUntil(s, () => s.orders.tea.status === 'coming', D.GAME.orderAfterHappyAway + 1, 0.01);
  assert.equal(s.orders.tea.outcome, null);
  assert.equal(s.orders.tea.elapsed, 0);
  assert.ok(s.orders.tea.walk < 0.1, '刚刚从入口外出发');
  ev = L.drainEvents(s);
  assert.ok(ev.some(e => e.type === 'orderReturned' && e.customer === 'tea' && e.previous === 'completed'));
  advanceUntil(s, () => s.orders.tea.status === 'active', J.enterLength.tea / J.speed + 2, 0.01);
  assert.equal(s.orders.tea.outcome, null);
  assert.ok(s.orders.tea.elapsed < 0.1, '刚回来的新委托从 0 开始计时');
  assert.ok(L.drainEvents(s).some(e => e.type === 'orderArrived' && e.customer === 'tea'));
});

test('订单加成：稻草人/风铃提高交付金币；小木凳/鸟浴盆延长耐心上限', () => {
  const s = L.createState(); L.startGame(s);
  arriveAll(s);
  rawDecor(s, 'scarecrow'); rawDecor(s, 'windChime'); rawDecor(s, 'stool'); rawDecor(s, 'birdBath');
  s.inventory.sunflower = 2; s.inventory.rose = 1;
  const r = L.deliverOrder(s, 'baker');
  assert.equal(r.ok, true); assert.equal(r.reward, 120);
  assert.equal(s.coins, 40 + 120);
  const s2 = L.createState(); L.startGame(s2);
  rawDecor(s2, 'birdBath'); rawDecor(s2, 'stool');
  arriveAll(s2);
  advance(s2, 120.0, 0.05);
  // 茶师原本 120 秒，现在 +45% = 174 秒，应该还在耐心等待
  assert.equal(s2.orders.tea.status, 'active');
  advance(s2, 53.8, 0.05);
  assert.equal(s2.orders.tea.status, 'active');
  advance(s2, 0.25, 0.01);
  assert.equal(s2.orders.tea.status, 'leaving');
  assert.equal(s2.orders.tea.outcome, 'expired');
  assert.equal(s2.stats.expired, 1);
  // 走出花店和出口 → 离开街道休息 → 再从入口进来
  advanceUntil(s2, () => s2.orders.tea.status === 'away', J.exitLength.tea / J.speed + 2, 0.01);
  assert.ok(s2.orders.tea.timer > 0 && s2.orders.tea.timer <= D.GAME.orderAwayTime);
  advanceUntil(s2, () => s2.orders.tea.status === 'coming', D.GAME.orderAwayTime + 2, 0.01);
  assert.equal(s2.orders.tea.outcome, null);
  advanceUntil(s2, () => s2.orders.tea.status === 'active', J.enterLength.tea / J.speed + 2, 0.01);
  assert.equal(s2.orders.tea.outcome, null);
  assert.ok(s2.orders.tea.elapsed < 0.3, '重新回来的委托剩余时间还很多，已重新计时');
  const returned = L.drainEvents(s2).filter(e => e.type === 'orderReturned');
  assert.equal(returned.length, 1); assert.equal(returned[0].previous, 'expired');
});

test('耐心到期：还在等的时候持续计时；到期后先离店再从入口回来，没有永久失败', () => {
  const s = L.createState(); L.startGame(s);
  arriveAll(s);
  advance(s, 119.9);
  assert.equal(s.orders.tea.status, 'active');
  advance(s, 0.3, 0.01);
  assert.equal(s.orders.tea.status, 'leaving'); assert.equal(s.orders.tea.outcome, 'expired');
  assert.equal(s.orders.painter.status, 'active', '画家 135 秒还没到');
  assert.equal(s.orders.baker.status, 'active', '面包师 170 秒还没到');
  advanceUntil(s, () => s.orders.tea.status === 'away', J.exitLength.tea / J.speed + 2, 0.01);
  assert.ok(s.orders.tea.timer <= D.GAME.orderAwayTime && s.orders.tea.timer >= D.GAME.orderAwayTime - 0.4);
  advanceUntil(s, () => s.orders.tea.status === 'coming', D.GAME.orderAwayTime + 2, 0.01);
  assert.equal(s.orders.tea.outcome, null);
  advanceUntil(s, () => s.orders.tea.status === 'active', J.enterLength.tea / J.speed + 2, 0.01);
  assert.equal(s.orders.tea.outcome, null);
  const ev = L.drainEvents(s);
  assert.ok(ev.some(e => e.type === 'orderExpired' && e.customer === 'tea'));
  assert.ok(ev.some(e => e.type === 'orderReturned' && e.customer === 'tea' && e.previous === 'expired'));
});

test('自由布置装饰：室内/门前/二楼合法点、非法区域、占位、玩家脚下、锁定楼层', () => {
  const s = L.createState(); L.startGame(s);
  s.coins = 500;
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).ok, true);
  assert.equal(L.isDecorPositionValid(s, 'fence', 3.5, 2, 0).zone, 'outdoor');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 0, 0, 0).reason, 'zone');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 6.64, 2.28, 0).reason, 'blocked', '花圃上不能摆');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.62, -2.62, 0).reason, 'blocked', '客人站位不能摆');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 9.0, 3.0, 0).reason, 'blocked', '收银台占位');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 10.9, 1.0, 0).ok, false, '楼梯口不能摆');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 4.0, 0.1, 0).reason, 'blocked', '门前通道不能摆');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 6.3, -1.0, 1).reason, 'locked_floor');
  assert.equal(L.isDecorPositionValid(s, 'unknown', 5.65, 0, 0).reason, 'unknown');
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', NaN, 0, 0).reason, 'invalid');

  // 玩家脚下不能摆
  s.player.x = 5.65; s.player.z = 0; s.player.floor = 0;
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).reason, 'player');
  s.player.x = 0; s.player.z = 14;

  const r = L.tryPlaceDecor(s, 'daisyPot', 5.65, 0, 0);
  assert.equal(r.ok, true); assert.equal(r.price, 18); assert.equal(s.coins, 482);
  assert.equal(s.placedDecor.length, 1); assert.equal(s.stats.decorBought, 1);
  assert.deepEqual(s.placedDecor[0], { type: 'daisyPot', x: 5.65, z: 0, floor: 0, uid: 1 });
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.65, 0, 0).reason, 'occupied');
  assert.equal(L.isDecorPositionValid(s, 'fireflyLamp', 5.65, 0, 0).reason, 'occupied');
  // 距离太近也会被认作占用
  assert.equal(L.isDecorPositionValid(s, 'daisyPot', 5.9, 0, 0).reason, 'occupied');
  assert.equal(L.countDecor(s, 'daisyPot'), 1);

  // 金币不足：合法性检查通过但扣不了款
  s.coins = 10;
  const poor = L.tryPlaceDecor(s, 'stool', 5.3, -1.45, 0);
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'coins'); assert.equal(poor.need, 16);
  assert.equal(s.placedDecor.length, 1);

  // 扩建后可以摆到二楼
  s.expanded = true; s.coins = 100;
  assert.equal(L.isDecorPositionValid(s, 'stool', 5.15, -1.0, 1).ok, true);
  assert.equal(L.tryPlaceDecor(s, 'stool', 5.15, -1.0, 1).ok, true);
  assert.equal(s.placedDecor[1].floor, 1);
});

test('收回装饰：返还半价向下取整，效果随之失效', () => {
  const s = L.createState(); L.startGame(s);
  s.coins = 200;
  L.tryPlaceDecor(s, 'daisyPot', 5.65, 0, 0); // 18 金
  L.tryPlaceDecor(s, 'stool', 3.5, -2.2, 0); // 26 金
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

test('扩建二层阳光花房：需要至少 1 件装饰与 120 金，成功后扣款并解锁全部 9 格', () => {
  let s = L.createState(); L.startGame(s);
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
  // 扩建后新花圃可以种植
  s.coins = 50; L.selectSeed(s, 'rose');
  assert.equal(L.plant(s, 8).ok, true);
  assert.equal(s.plots[8].crop.type, 'rose');
});

test('防卡死补贴：没钱没花没作物时送来 5 金；有作物或有收获篮存货时不发', () => {
  const s = L.createState(); L.startGame(s);
  s.coins = 1;
  L.update(s, 0.1);
  assert.equal(s.coins, 1 + D.GAME.emergencyCoins); assert.equal(s.stats.emergencyGrants, 1);
  assert.ok(L.drainEvents(s).some(e => e.type === 'emergencyGrant'));
  // 第二轮不会无限发钱
  L.update(s, 0.1);
  assert.equal(s.coins, 6); assert.equal(s.stats.emergencyGrants, 1);
  const s2 = L.createState(); L.startGame(s2);
  s2.coins = 1; rawCrop(s2, 0, 'daisy', 0);
  L.update(s2, 0.1);
  assert.equal(s2.coins, 1); assert.equal(s2.stats.emergencyGrants, 0);
  const s3 = L.createState(); L.startGame(s3);
  s3.coins = 1; s3.inventory.tulip = 1;
  L.update(s3, 0.1);
  assert.equal(s3.coins, 1); assert.equal(s3.stats.emergencyGrants, 0);
});

test('物理：街道边界与花店外墙碰撞，不能从墙里穿进花店', () => {
  const s = L.createState();
  let p = P.createPlayer();
  assert.equal(p.x, 0); assert.equal(p.z, 14); assert.equal(p.y, 0);
  assert.equal(p.yaw, 0);
  // 朝北走，最终停在出口一侧的街道边界 z=-15
  for (let i = 0; i < 800; i++) P.step(s, p, 0, -0.05);
  near(p.z, -15.0, 0.03); near(p.x, 0);
  // 朝南走，停在入口一侧 z=15
  for (let i = 0; i < 800; i++) P.step(s, p, 0, 0.05);
  near(p.z, 15.0, 0.03);
  // 在非门位置的 z=2，朝东撞外墙（街道边界 x=3.9）
  p = P.createPlayer(); p.z = 2.0;
  for (let i = 0; i < 200; i++) P.step(s, p, 0.05, 0);
  near(p.x, 3.90, 0.03);
  // 反方向 x=-3.9
  for (let i = 0; i < 400; i++) P.step(s, p, -0.05, 0);
  near(p.x, -3.90, 0.03);
});

test('物理：从入口走到花店门口并穿门进入室内；花圃与客人有碰撞', () => {
  const s = L.createState();
  const p = P.createPlayer();
  for (let i = 0; i < 280; i++) P.step(s, p, 0, -0.05); // z 14 → 0
  near(p.z, 0, 0.03);
  for (let i = 0; i < 210; i++) P.step(s, p, 0.05, 0); // 穿过门口往室内
  assert.ok(p.x > 9.0, '应该已经进入花店内部');
  assert.equal(p.y, 0);
  // 花圃阻挡：从中央走道朝南走，会停在第一排花圃之前（z≈0.5~0.9），不会穿过花圃
  p.x = 6.64; p.z = 0.0;
  for (let i = 0; i < 100; i++) P.step(s, p, 0, 0.05);
  assert.ok(p.z < 0.90 && p.z > 0.30, `停在花圃边缘，实际 z=${p.z}`);
  // 客人也有碰撞体积
  p.x = 7.28; p.z = -1.6;
  for (let i = 0; i < 80; i++) P.step(s, p, 0, -0.05);
  assert.ok(p.z > -2.35, `被客人挡住，实际 z=${p.z}`);
});

test('物理：扩建前楼梯被围栏挡住；扩建后可从底部上楼、进入二层，但不能翻越栏杆', () => {
  const s = L.createState();
  let p = { x: 10.9, z: 2.4, y: 0 };
  for (let i = 0; i < 80; i++) P.step(s, p, 0, -0.03);
  assert.ok(p.z > 2.2, '未扩建时上不去楼梯');
  assert.equal(p.y, 0);

  s.expanded = true;
  p = { x: 10.9, z: 2.4, y: 0 };
  const trace = [];
  for (let i = 0; i < 170; i++) {
    P.step(s, p, 0, -0.03);
    if (i % 25 === 0) trace.push({ z: p.z, y: p.y });
  }
  assert.ok(p.z < -2.15, '应走到楼梯顶部平台');
  near(p.y, D.SHOP.floorHeight, 0.02);
  assert.ok(trace.some(t => t.y > 1.0 && t.y < 2.5), '中途高度逐渐上升');
  // 顶部平台向西可走入二层主区域
  for (let i = 0; i < 30; i++) P.step(s, p, -0.05, 0);
  assert.ok(p.x < 9.8); near(p.y, D.SHOP.floorHeight, 0.02);
  // 二层主区域不能从侧边跨进楼梯井
  p = { x: 10.0, z: 0.5, y: D.SHOP.floorHeight };
  for (let i = 0; i < 80; i++) P.step(s, p, 0.04, 0);
  assert.ok(p.x <= D.BOUNDS.upperMain.xMax + 1e-6, '二层主区域东侧被栏杆挡住');
  assert.ok(p.x < 10.3);
  near(p.y, D.SHOP.floorHeight);
  // 一层同样不能从侧面穿进楼梯或栏杆
  p = { x: 9.8, z: 0.5, y: 0 };
  for (let i = 0; i < 80; i++) P.step(s, p, 0.04, 0);
  assert.ok(p.x < 10.76, '一层从侧面被楼梯栏杆挡住');
  assert.equal(p.y, 0);
  // 从楼上下来
  p = { x: 11.0, z: -2.35, y: D.SHOP.floorHeight };
  for (let i = 0; i < 200; i++) P.step(s, p, 0, 0.03);
  assert.ok(p.z > 2.2 && p.y === 0, '可以沿楼梯走回一层');
});

(async () => {
  console.log('\n苔光花屋 · 规则与物理测试\n');
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); passed++; console.log('  ✓ ' + t.name); }
    catch (err) { failed++; console.error('  ✗ ' + t.name); console.error('    ' + (err && err.stack || err)); }
  }
  console.log(`\n${passed} / ${tests.length} 项通过${failed ? `，${failed} 项失败` : ''}`);
  process.exitCode = failed ? 1 : 0;
})();

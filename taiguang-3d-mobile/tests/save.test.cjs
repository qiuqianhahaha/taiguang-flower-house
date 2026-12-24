/* 苔光花屋 · 版本化存档 / 读档 / 容错单元测试
 * 运行：node tests/save.test.cjs
 */
'use strict';
const assert = require('assert/strict');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const S = require('../src/save.js');

let passed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function advance(s, seconds, step = 0.05) {
  let left = seconds;
  while (left > 1e-9) { const d = Math.min(step, left); L.update(s, d); left -= d; }
}
function newState(seed = 246) { const s = L.createState({ seed }); L.startGame(s); return s; }
class MemoryStorage {
  constructor() { this.map = new Map(); this.fail = false; }
  getItem(k) { if (this.fail) throw new Error('storage read denied'); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { if (this.fail) throw new Error('storage write denied'); this.map.set(String(k), String(v)); }
  removeItem(k) { if (this.fail) throw new Error('storage remove denied'); this.map.delete(k); }
}
function richState() {
  const s = newState(2025);
  // 先升到 Lv.4（20 累计经验），解锁向日葵、郁金香以及若干装饰和订单模板。
  L.grantExperience(s, 20);
  s.coins = 300;
  assert.equal(L.selectSeed(s, 'tulip'), true);
  assert.equal(L.plant(s, 0).ok, true);
  advance(s, 4.25);
  assert.equal(L.tryPlaceDecor(s, 'fence', 3.5, 2, 0).ok, true);
  // 用一张当前等级合法的经典画家订单实际交付一次（金币、经验、happy 状态）。
  L.applyOrderTemplate(s, 'painter', D.ORDER_TEMPLATES.painter_dawn);
  const po = s.orders.painter;
  po.status = 'active'; po.elapsed = 0; po.timer = 0; po.outcome = null; po.walk = D.CUSTOMER_JOURNEY.enterLength.painter;
  s.inventory.daisy = 2; s.inventory.tulip = 1;
  const delivered = L.deliverOrder(s, 'painter');
  assert.equal(delivered.ok, true);
  advance(s, 0.61);
  // 预留助手字段可以随存档携带（当前没有助手玩法入口）。
  s.assistant = { id: 'assistant-placeholder', hired: true, unlocked: true, level: 2, exp: 7, skill: 'watering' };
  // 混入一些只属于运行时的事件，它们不应被写进存档。
  s.events.push({ type: 'debug-only-event' });
  return s;
}

test('存档包：带版本号/保存时间/完整状态，事件与临时 UI 不进入存档', () => {
  const s = richState();
  const payload = S.encode(s);
  assert.equal(payload.version, S.SAVE_VERSION);
  assert.equal(payload.version, 1);
  assert.ok(Number.isFinite(payload.savedAt) && payload.savedAt > 0);
  assert.equal(typeof payload.state, 'object');
  assert.equal('events' in payload.state, false);
  assert.equal('ui' in payload.state, false);
  for (const key of ['level', 'exp', 'totalExp', 'unlocked', 'customerIdentities', 'orders', 'assistant', 'rngState', 'plots', 'inventory', 'placedDecor', 'stats', 'player']) {
    assert.ok(key in payload.state, '存档应包含 ' + key);
  }
  assert.deepEqual(payload.state.assistant, s.assistant);
  assert.ok(payload.state.level >= 4 && payload.state.unlocked.plants.includes('tulip'));
  assert.ok(payload.state.unlocked.decor.includes('fence'));
  assert.ok(payload.state.customerIdentities.painter.displayName);
});

test('完整 roundtrip：金币/背包/花圃生长/装饰/订单剩余耐心/等级经验/永久解锁/当前身份与配色逐项一致', () => {
  const s = richState();
  const raw = JSON.stringify(S.encode(s));
  const loaded = S.loadRaw(raw);
  assert.equal(loaded.ok, true, loaded.detail || '');
  const r = loaded.state;
  assert.deepEqual(S.serializeState(r), S.serializeState(s));
  assert.equal(r.phase, 'playing');
  assert.equal(r.coins, s.coins);
  assert.deepEqual(r.inventory, s.inventory);
  assert.deepEqual(r.plots, s.plots);
  assert.deepEqual(r.placedDecor, s.placedDecor);
  assert.equal(r.expanded, s.expanded);
  assert.deepEqual(r.stats, s.stats);
  assert.deepEqual(r.unlocked, s.unlocked);
  assert.equal(r.level, s.level);
  assert.equal(r.exp, s.exp);
  assert.equal(r.totalExp, s.totalExp);
  assert.deepEqual(r.customerIdentities, s.customerIdentities);
  assert.deepEqual(r.orders, s.orders);
  assert.equal(r.orders.painter.status, 'happy');
  assert.ok(r.orders.painter.timer > 0);
  assert.ok(r.plots[0].crop && r.plots[0].crop.growth > 4);
  assert.deepEqual(r.assistant, s.assistant);
  assert.equal(r.rngState, s.rngState);
  assert.equal(Object.values(r.customerIdentities).some(x => x.displayName === '阿蕨'), false, '每局是随机实例身份');
});

test('本地存储：saveLocal / loadLocal / inspectLocal / clearLocal 使用同一个版本化 key', () => {
  const store = new MemoryStorage();
  const s = richState();
  assert.equal(store.getItem(S.STORAGE_KEY), null);
  const wr = S.saveLocal(store, s);
  assert.equal(wr.ok, true);
  assert.equal(wr.version, S.SAVE_VERSION);
  assert.ok(store.getItem(S.STORAGE_KEY).includes('"version":1'));
  const rd = S.loadLocal(store);
  assert.equal(rd.ok, true);
  assert.equal(S.inspectLocal(store).ok, true);
  assert.deepEqual(S.serializeState(rd.state), S.serializeState(s));
  S.clearLocal(store);
  assert.equal(S.loadLocal(store).reason, 'missing');
});

test('关闭期间不结算：保存后等一段时间再读，时间/生长/剩余耐心/订单/身份保持原样', async () => {
  const s = richState();
  const raw = JSON.stringify(S.encode(s));
  // 让订单处于等待中并消耗了一部分耐心，再保存。
  advance(s, 1.2);
  const saved = JSON.parse(JSON.stringify(S.encode(s)));
  await new Promise(resolve => setTimeout(resolve, 35));
  const loaded = S.loadRaw(JSON.stringify(saved));
  assert.equal(loaded.ok, true);
  const r = loaded.state;
  assert.equal(r.time, s.time);
  assert.equal(r.plots[0].crop.growth, s.plots[0].crop.growth);
  assert.deepEqual(r.orders, s.orders);
  assert.ok(r.orders.painter.timer < saved.state.orders.painter.timer + 1e-9);
  assert.deepEqual(r.customerIdentities, s.customerIdentities);
  // 读档不会自己调用 update；继续计时必须靠主循环恢复后的真实 dt。
  const before = { time: r.time, growth: r.plots[0].crop.growth, timer: r.orders.painter.timer };
  assert.deepEqual({ time: r.time, growth: r.plots[0].crop.growth, timer: r.orders.painter.timer }, before);
});

test('恢复后随机数流也从存档继续，不会因刷新改掉下一位来客或订单', () => {
  const s = richState();
  const loaded = S.loadRaw(JSON.stringify(S.encode(s)));
  assert.equal(loaded.ok, true);
  const r = loaded.state;
  const a = [L.nextRandom(s), L.nextRandom(s), L.nextRandom(s)];
  const b = [L.nextRandom(r), L.nextRandom(r), L.nextRandom(r)];
  assert.deepEqual(b, a);
  assert.deepEqual(r.customerIdentities, s.customerIdentities);
  assert.deepEqual(r.orders, s.orders);
});

test('永久解锁与助手状态不会在刷新后丢失（即使没有触发新的升级事件）', () => {
  const s = richState();
  const unlocks = clone(s.unlocked);
  const assistant = clone(s.assistant);
  const loaded = S.loadRaw(JSON.stringify(S.encode(s)));
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state.unlocked, unlocks);
  assert.deepEqual(loaded.state.assistant, assistant);
  assert.ok(L.isPlantUnlocked(loaded.state, 'tulip'));
  assert.ok(L.isDecorUnlocked(loaded.state, 'fence'));
  assert.ok(L.isOrderTemplateUnlocked(loaded.state, 'painter_dawn'));
});

test('不会重复领金币/经验：交付后存档再读仍为 happy，重复交付返回 not_active 且数值不变', () => {
  const s = richState();
  const loaded = S.loadRaw(JSON.stringify(S.encode(s)));
  assert.equal(loaded.ok, true);
  const r = loaded.state;
  assert.equal(r.orders.painter.status, 'happy');
  const before = { coins: r.coins, exp: r.exp, total: r.totalExp, completed: r.stats.completed };
  const again = L.deliverOrder(r, 'painter');
  assert.equal(again.ok, false); assert.equal(again.reason, 'not_active');
  assert.deepEqual({ coins: r.coins, exp: r.exp, total: r.totalExp, completed: r.stats.completed }, before);
  const reloaded = S.loadRaw(JSON.stringify(S.encode(r)));
  assert.equal(reloaded.ok, true);
  assert.deepEqual({ coins: reloaded.state.coins, exp: reloaded.state.exp, total: reloaded.state.totalExp, completed: reloaded.state.stats.completed }, before);
});

test('保存于交付前，读档后仍只可领取一次：第二次交付/再次读档都不会再发奖励', () => {
  const s = newState(31);
  L.applyOrderTemplate(s, 'tea', D.ORDER_TEMPLATES.tea_classic_afternoon);
  const o = s.orders.tea;
  o.status = 'active'; o.elapsed = 0; o.timer = 0; o.walk = D.CUSTOMER_JOURNEY.enterLength.tea; o.outcome = null;
  s.inventory.mint = 2; s.inventory.daisy = 1;
  const savedBefore = JSON.stringify(S.encode(s));
  const loaded = S.loadRaw(savedBefore);
  assert.equal(loaded.ok, true);
  const r = loaded.state;
  assert.equal(r.orders.tea.status, 'active');
  const before = { coins: r.coins, exp: r.exp, completed: r.stats.completed };
  const d1 = L.deliverOrder(r, 'tea');
  assert.equal(d1.ok, true); assert.equal(d1.reward, 46); assert.equal(d1.exp, 3);
  assert.equal(r.coins, before.coins + 46);
  assert.equal(r.exp, before.exp + 3);
  const rawAfter = JSON.stringify(S.encode(r));
  const againLoaded = S.loadRaw(rawAfter);
  assert.equal(againLoaded.ok, true);
  const beforeAgain = { coins: againLoaded.state.coins, exp: againLoaded.state.exp, completed: againLoaded.state.stats.completed };
  assert.equal(beforeAgain.coins, before.coins + 46);
  const d2 = L.deliverOrder(againLoaded.state, 'tea');
  assert.equal(d2.ok, false);
  assert.deepEqual({ coins: againLoaded.state.coins, exp: againLoaded.state.exp, completed: againLoaded.state.stats.completed }, beforeAgain);
});

test('升级/解锁后的状态 roundtrip：当前订单仍保留旧快照，永久解锁状态已写入', () => {
  const s = newState(75);
  const t = D.ORDER_TEMPLATES.painter_dew_daisy;
  L.applyOrderTemplate(s, 'painter', t);
  const snapshotBefore = clone(s.orders.painter);
  L.grantExperience(s, 40);
  assert.equal(s.orders.painter.templateId, snapshotBefore.templateId);
  assert.deepEqual(s.orders.painter.need, snapshotBefore.need);
  assert.ok(s.level >= 5);
  const loaded = S.loadRaw(JSON.stringify(S.encode(s)));
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.level, s.level);
  assert.equal(loaded.state.exp, s.exp);
  assert.equal(loaded.state.totalExp, s.totalExp);
  assert.deepEqual(loaded.state.unlocked, s.unlocked);
  assert.deepEqual(loaded.state.orders.painter.need, snapshotBefore.need, '旧订单不能在读档时被升级改写');
  assert.ok(loaded.state.unlocked.plants.includes('tulip'));
  assert.ok(loaded.state.unlocked.orders.includes('painter_dawn'));
});

test('空档/缺字段/未来版本/旧版本/损坏 JSON/关键字段类型错误都安全回退，不抛异常', () => {
  for (const raw of [null, '', '{oops', '[]', 'null', JSON.stringify({}), JSON.stringify({ version: 1 })]) {
    const r = S.loadRaw(raw);
    assert.equal(r.ok, false, String(raw));
    assert.ok(['missing', 'invalid', 'outdated'].includes(r.reason));
    assert.equal(typeof r.message, 'string');
  }
  const raw = JSON.stringify(S.encode(newState(9)));
  for (const version of [0, 2, 999, '1', null]) {
    const p = JSON.parse(raw); p.version = version;
    const r = S.loadRaw(JSON.stringify(p));
    assert.equal(r.ok, false); assert.equal(r.reason, 'outdated');
    assert.match(r.message, /版本/);
  }
  assert.equal(S.loadRaw(raw).ok, true, '对照：未破坏的当前版本必须可读');
});

test('坏档的嵌套校验：等级/经验/订单快照/身份/解锁数组/助手/随机数/玩家位置被拒绝', () => {
  const base = S.encode(richState());
  const cases = [
    ['level-zero', s => { s.level = 0; }],
    ['level-too-high', s => { s.level = 99; }],
    ['exp-not-number', s => { s.exp = '3'; }],
    ['total-exp-inconsistent', s => { s.totalExp += 1; }],
    ['plot-crop-locked', s => { s.plots[8].crop = { type: 'daisy', growth: 2 }; }],
    ['inventory-negative', s => { s.inventory.daisy = -1; }],
    ['unlocked-unknown', s => { s.unlocked.plants.push('unknown'); }],
    ['decor-not-array', s => { s.placedDecor = 'oops'; }],
    ['order-status-bad', s => { s.orders.tea.status = 'sleeping'; }],
    ['order-time-nan', s => { s.orders.baker.timer = 'NaN'; }],
    ['order-template-bad', s => { s.orders.tea.templateId = 'not-a-template'; }],
    ['order-need-tampered', s => { s.orders.tea.need = { rose: 99 }; }],
    ['order-reward-tampered', s => { s.orders.tea.reward = 99999; }],
    ['identity-missing', s => { delete s.customerIdentities.tea; }],
    ['identity-empty-name', s => { s.customerIdentities.painter.displayName = ''; s.customerIdentities.painter.surname = ''; }],
    ['identity-bad-color', s => { s.customerIdentities.baker.palette.top = 'red'; }],
    ['identity-visit-zero', s => { s.customerIdentities.baker.visitNo = 0; }],
    ['assistant-missing', s => { delete s.assistant; }],
    ['rng-negative', s => { s.rngState = -1; }],
    ['player-outside', s => { s.player.x = 9999; }],
    ['stats-negative', s => { s.stats.earned = -3; }],
    ['selected-seed-not-string', s => { s.selectedSeed = 12; }]
  ];
  for (const [name, mutate] of cases) {
    const p = clone(base); mutate(p.state);
    const r = S.loadRaw(JSON.stringify(p));
    assert.equal(r.ok, false, name + ' 应该被判定为坏档');
    assert.equal(r.reason, 'invalid', name);
    assert.ok(r.message.length > 0, name);
  }
});

test('存储被禁用/抛出异常/配额失败：读写返回 storage 失败且不把异常抛给游戏', () => {
  const s = richState();
  const bad = new MemoryStorage(); bad.fail = true;
  const w = S.saveLocal(bad, s);
  assert.equal(w.ok, false); assert.equal(w.reason, 'storage'); assert.match(w.message, /本地存储/);
  const r = S.loadLocal(bad);
  assert.equal(r.ok, false); assert.equal(r.reason, 'storage');
  const empty = { getItem() { return null; }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(S.saveLocal(empty, s).reason, 'storage');
  const noStorage = S.loadRaw(null);
  assert.equal(noStorage.ok, false); assert.equal(noStorage.reason, 'missing');
});

test('存档版本变化有明确入口：旧版本不尝试错误迁移、不自动覆盖、不白屏（load 只返回失败结果）', () => {
  const store = new MemoryStorage();
  const oldRaw = JSON.stringify({ version: 0, savedAt: 1, state: {} });
  store.setItem(S.STORAGE_KEY, oldRaw);
  const res = S.loadLocal(store);
  assert.equal(res.ok, false); assert.equal(res.reason, 'outdated');
  assert.equal(store.getItem(S.STORAGE_KEY), oldRaw, '只读检查不会清掉旧档');
  assert.equal(S.SAVE_VERSION, 1);
  assert.match(res.message, /旧存档/);
});

test('真实状态可重复写入：save -> load -> 再 save 的序列化结果稳定', () => {
  const s = richState();
  const store = new MemoryStorage();
  assert.equal(S.saveLocal(store, s).ok, true);
  const first = S.loadLocal(store);
  assert.equal(first.ok, true);
  assert.equal(S.saveLocal(store, first.state).ok, true);
  const second = S.loadLocal(store);
  assert.equal(second.ok, true);
  assert.deepEqual(S.serializeState(second.state), S.serializeState(first.state));
  assert.deepEqual(second.state.orders, first.state.orders);
});

(async () => {
  console.log('\n苔光花屋 · 版本化本地存档测试\n');
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); passed++; console.log('  ✓ ' + t.name); }
    catch (err) { failed++; console.error('  ✗ ' + t.name); console.error('    ' + (err && err.stack || err)); }
  }
  console.log(`\n${passed} / ${tests.length} 项通过${failed ? `，${failed} 项失败` : ''}`);
  process.exitCode = failed ? 1 : 0;
})();

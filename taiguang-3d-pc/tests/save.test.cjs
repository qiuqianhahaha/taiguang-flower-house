/* 苔光花屋 · v2 多店存档 / v1 迁移 / 坏档容错 */
'use strict';
const assert = require('assert/strict');
const D = require('../src/data.js');
const L = require('../src/logic.js');
const S = require('../src/save.js');
const tests = []; let passed = 0;
function test(name, fn) { tests.push({ name, fn }); }
function fresh(seed = 20) { const s = L.createState({ seed }); L.startGame(s); return s; }
function clone(v) { return JSON.parse(JSON.stringify(v)); }
class Store { constructor() { this.map = new Map(); } getItem(k) { return this.map.has(k) ? this.map.get(k) : null; } setItem(k,v) { this.map.set(k, String(v)); } removeItem(k) { this.map.delete(k); } }

test('v2 包：版本号 2，顶层含共享钱包/玩家双经验/当前店/已开业店/独立 shops 与当前店状态', () => {
  const s = fresh(); s.coins = 100; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  const p = S.encode(s);
  assert.equal(p.version, 2);
  assert.equal(p.state.playerLevel, 2); assert.equal(p.state.playerTotalExp, 4);
  assert.equal(p.state.currentShopId, 'bakery'); assert.deepEqual(p.state.openedShops, ['flower', 'bakery']);
  assert.equal(p.state.level, 1); assert.ok(p.state.shops.flower);
  assert.equal(p.state.shops.flower.unlocked.products.includes('daisy'), true);
  assert.equal('events' in p.state, false);
  assert.equal('assistant' in p.state, false);
});

test('完整 roundtrip：花/焙坊的独立等级经验、库存、工位、陈设、订单、身份、共享钱包全部保留', () => {
  const s = fresh(21); s.coins = 80; L.grantPlayerExperience(s, 4); L.openShop(s, 'bakery');
  s.selectedSeed = 'plainRoll'; assert.equal(L.plant(s, 0).ok, true);
  for (let i=0;i<130;i++) L.update(s, .05);
  const raw = JSON.stringify(S.encode(s));
  const r = S.loadRaw(raw); assert.equal(r.ok, true, r.detail || '');
  assert.deepEqual(S.serializeState(r.state), S.serializeState(s));
  assert.equal(r.state.currentShopId, 'bakery'); assert.equal(r.state.playerLevel, 2);
  assert.equal(r.state.shops.flower.orders.slot0.templateId, s.shops.flower.orders.slot0.templateId);
  assert.deepEqual(r.state.shops.flower.customerIdentities, s.shops.flower.customerIdentities);
  assert.equal(r.state.plots[0].crop.type, 'plainRoll'); assert.equal(r.state.shops.flower.level, 1);
});

test('本地 key：saveLocal / loadLocal / clearLocal；存储异常安全回退', () => {
  const st = new Store(), s = fresh(22);
  assert.equal(S.saveLocal(st, s).ok, true);
  assert.equal(S.loadLocal(st).ok, true);
  assert.ok(st.getItem(S.STORAGE_KEY).includes('"version":2'));
  S.clearLocal(st); assert.equal(S.loadLocal(st).reason, 'missing');
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  assert.equal(S.saveLocal(bad, s).reason, 'storage'); assert.equal(S.loadLocal(bad).reason, 'storage');
});

test('防重复奖励/关服不推进：交付后存档再读仍为 happy；等待现实时间不改变 growth/timer', async () => {
  const s = fresh(23); const o = s.orders.slot0;
  L.applyOrderTemplate(s, 'slot0', D.ORDER_TEMPLATES.tea_mint_brew);
  o.status='active'; o.elapsed=0; o.timer=0; o.walk=D.CUSTOMER_JOURNEY.enterLength.slot0; s.inventory.mint=4;
  const r = L.deliverOrder(s, 'slot0'); assert.equal(r.ok, true);
  const raw = JSON.stringify(S.encode(s));
  await new Promise(x => setTimeout(x, 35));
  const ld = S.loadRaw(raw); assert.equal(ld.ok, true);
  const before = { coins:ld.state.coins, playerExp:ld.state.playerExp, exp:ld.state.exp, completed:ld.state.stats.completed };
  const again = L.deliverOrder(ld.state, 'slot0'); assert.equal(again.ok, false);
  assert.deepEqual({ coins:ld.state.coins, playerExp:ld.state.playerExp, exp:ld.state.exp, completed:ld.state.stats.completed }, before);
  assert.deepEqual(ld.state.plots.map(p=>p.crop), s.plots.map(p=>p.crop));
});

test('坏 JSON / 旧异版本 / 缺字段 / 嵌套损坏都返回失败结果、不抛异常', () => {
  for (const raw of [null, '', '{oops', 'null', JSON.stringify({}), JSON.stringify({version:2,state:{}})]) {
    const r = S.loadRaw(raw); assert.equal(r.ok, false); assert.equal(typeof r.message, 'string');
  }
  const p = S.encode(fresh(24)); p.version = 999; assert.equal(S.loadRaw(JSON.stringify(p)).reason, 'outdated');
  const base = S.encode(fresh(25));
  const bads = [
    q => { q.state.playerLevel = 99; }, q => { q.state.coins = -1; },
    q => { q.state.orders.slot0.templateId = 'missing'; }, q => { q.state.customerIdentities.slot0.displayName = ''; },
    q => { q.state.unlocked.products.push('unknown'); }, q => { q.state.shops.rogue = {}; }
  ];
  for (const mut of bads) { const q = clone(base); mut(q); const r = S.loadRaw(JSON.stringify(q)); assert.equal(r.ok, false); assert.equal(r.reason, 'invalid'); }
});

test('v1 → v2 迁移：旧单店玩家/花店等级与解锁保留，旧三位客人映射到新槽位，炼坊仍不开业', () => {
  const s = fresh(26); s.level = 2; s.exp = 1; s.totalExp = 5; L.syncUnlocks(s, false);
  const keys = { painter: 'slot0', baker: 'slot1', tea: 'slot2' };
  const v1 = {
    phase:s.phase, time:s.time, coins:77, selectedSeed:'mint', inventory:s.inventory, plots:s.plots,
    orders:{}, placedDecor:s.placedDecor, uid:s.uid, expanded:false, player:s.player, stats:s.stats,
    level:2, exp:1, totalExp:5, unlocked:{plants:s.unlocked.products, decor:s.unlocked.decor, orders:s.unlocked.orders},
    customerIdentities:{}, rngState:s.rngState
  };
  for (const oldId of ['painter','baker','tea']) { const slot = keys[oldId]; const o = s.orders[slot]; v1.orders[oldId] = {...o, exp:99}; v1.customerIdentities[oldId] = {...s.customerIdentities[slot], look:oldId, visitNo:1}; delete v1.customerIdentities[oldId].shopId; delete v1.customerIdentities[oldId].slotId; }
  const r = S.loadRaw(JSON.stringify({ version:1, savedAt:1, state:v1 }));
  assert.equal(r.ok, true, r.detail || ''); assert.equal(r.migratedFrom, 1);
  assert.equal(r.state.playerLevel, 2); assert.equal(r.state.level, 2); assert.equal(r.state.coins, 77);
  assert.deepEqual(r.state.openedShops, ['flower']);
  assert.equal(r.state.orders.slot0.exp, D.RARITY[r.state.orders.slot0.rarity].exp);
  assert.deepEqual(Object.keys(r.state.customerIdentities).sort(), ['slot0','slot1','slot2']);
});

(async () => {
  console.log('\n苔光花屋 · 多店存档 v2 与 v1 迁移测试\n');
  let failed = 0;
  for (const t of tests) { try { await t.fn(); passed++; console.log('  ✓ ' + t.name); } catch(e) { failed++; console.error('  ✗ ' + t.name); console.error('    ' + (e && e.stack || e)); } }
  console.log(`\n${passed} / ${tests.length} 项通过${failed ? `，${failed} 项失败` : ''}`); process.exitCode = failed ? 1 : 0;
})();

/* 苔光花屋 · 版本化本地存档（浏览器 localStorage；Node 里也可单独测试）
 * v2：共享钱包/玩家等级 + 多店铺独立状态；只保存玩家正式进度。
 */
(function (root) {
  'use strict';
  const Data = root.GameData || (typeof require === 'function' ? require('./data.js') : null);
  const Logic = root.GameLogic || (typeof require === 'function' ? require('./logic.js') : null);
  if (!Data || !Logic) throw new Error('存档模块需要 GameData 与 GameLogic');
  const {
    GAME, WORLD, SHOPS, SHOP_ORDER, CUSTOMER_SLOT_IDS, CUSTOMER_ORDER, RARITY, RARITY_ORDER,
    MAX_LEVEL, LEVEL_THRESHOLDS, CUSTOMER_PALETTES
  } = Data;

  const SAVE_VERSION = 2;
  const STORAGE_KEY = 'taiguang_flower_house_save';
  const STATUSES = ['coming', 'active', 'happy', 'leaving', 'away'];
  const OUTCOMES = [null, 'completed', 'expired'];
  const STAT_KEYS = ['completed','expired','planted','harvested','earned','decorBought','emergencyGrants','expEarned','levelUps'];
  const SHOP_FIELDS = ['level','exp','totalExp','unlocked','inventory','plots','orders','placedDecor','uid','expanded','selectedSeed','stats','customerIdentities','player','assistantHired'];
  const MESSAGES = {
    missing: '还没有存档',
    invalid: '存档已损坏，无法读取。已为你准备好新游戏。',
    outdated: '存档版本不兼容，已忽略旧存档并准备好新游戏。',
    storage: '浏览器本地存储暂不可用；仍然可以游玩，但关闭后无法恢复进度。'
  };
  function fail(reason, detail) { return { ok: false, reason, message: MESSAGES[reason] || '存档无法读取', detail: detail || '' }; }
  function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isNonNegNumber(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0; }
  function isNonNegInt(v) { return Number.isInteger(v) && v >= 0; }
  function validColor(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function failIf(cond, detail) { if (cond) { const e = new Error(detail); e.saveInvalid = true; throw e; } }
  function expectedTotal(level, exp) { return LEVEL_THRESHOLDS.slice(0, level - 1).reduce((s, n) => s + n, 0) + exp; }

  function serializeState(state) {
    const out = {
      phase: state.phase, time: state.time, coins: state.coins,
      playerLevel: state.playerLevel, playerExp: state.playerExp, playerTotalExp: state.playerTotalExp,
      currentShopId: state.currentShopId, openedShops: state.openedShops.slice(), shops: clone(state.shops || {}),
      streetArrivalIn: state.streetArrivalIn, streetArrivalPaused: !!state.streetArrivalPaused,
      rngState: state.rngState
    };
    for (const f of SHOP_FIELDS) out[f] = state[f];
    return clone(out);
  }
  function encode(state) { return { version: SAVE_VERSION, savedAt: Date.now(), state: serializeState(state) }; }

  function validatePlayer(snap) {
    if (!Number.isFinite(snap.player.x) || !Number.isFinite(snap.player.z) || !isNonNegNumber(snap.player.y)) throw new Error('player position');
    if (snap.player.x < -6 || snap.player.x > 15 || snap.player.z < -20 || snap.player.z > 22 || snap.player.y > 7) throw new Error('player out of world');
    if (!Number.isFinite(snap.player.yaw) || !Number.isFinite(snap.player.pitch)) throw new Error('player view');
    if (snap.player.floor !== 0 && snap.player.floor !== 1) throw new Error('player floor');
  }
  function validateShop(snap, shopId) {
    const cfg = SHOPS[shopId];
    failIf(!cfg, 'shop kind ' + shopId);
    failIf(!Number.isInteger(snap.level) || snap.level < 1 || snap.level > MAX_LEVEL, shopId + ' level');
    failIf(!isNonNegNumber(snap.exp) || !isNonNegInt(snap.totalExp), shopId + ' exp');
    failIf(snap.level >= MAX_LEVEL && snap.exp !== 0, shopId + ' exp at max');
    failIf(snap.totalExp !== expectedTotal(snap.level, snap.exp), shopId + ' totalExp');
    failIf(!isObject(snap.unlocked), shopId + ' unlocked');
    const pools = { products: cfg.products, decor: cfg.decor, orders: cfg.orderTemplates };
    for (const kind of ['products','decor','orders']) {
      const arr = snap.unlocked[kind];
      failIf(!Array.isArray(arr) || arr.some(id => !pools[kind][id]), shopId + ' unlocked ' + kind);
    }
    failIf(!isObject(snap.inventory), shopId + ' inventory');
    for (const id of cfg.productOrder) failIf(!isNonNegInt(snap.inventory[id]), shopId + ' inventory ' + id);
    failIf(!Array.isArray(snap.plots) || snap.plots.length !== cfg.plotSpots.length, shopId + ' plots');
    for (let i = 0; i < cfg.plotSpots.length; i++) {
      const p = snap.plots[i], spot = cfg.plotSpots[i];
      failIf(!isObject(p) || p.index !== i || p.floor !== spot.floor || typeof p.unlocked !== 'boolean', shopId + ' plot ' + i);
      if (p.crop !== null) {
        failIf(!isObject(p.crop) || !cfg.products[p.crop.type] || !isNonNegNumber(p.crop.growth), shopId + ' crop ' + i);
        failIf(p.crop.growth > cfg.products[p.crop.type].growTime + 0.01, shopId + ' crop growth ' + i);
      }
      failIf(!p.unlocked && p.crop !== null, shopId + ' crop in locked plot ' + i);
    }
    failIf(!Array.isArray(snap.placedDecor), shopId + ' placedDecor');
    const uids = new Set();
    for (const item of snap.placedDecor) {
      failIf(!isObject(item) || !cfg.decor[item.type] || !Number.isFinite(item.x) || !Number.isFinite(item.z), shopId + ' decor');
      failIf(!Number.isInteger(item.uid) || item.uid <= 0 || uids.has(item.uid), shopId + ' decor uid');
      failIf(item.floor !== 0 && item.floor !== 1, shopId + ' decor floor');
      failIf(item.floor === 1 && !snap.expanded, shopId + ' upper decor before expansion');
      uids.add(item.uid);
    }
    failIf(!isNonNegInt(snap.uid) || snap.uid < Math.max(0, ...uids), shopId + ' uid');
    failIf(typeof snap.expanded !== 'boolean', shopId + ' expanded');
    failIf(!cfg.products[snap.selectedSeed], shopId + ' selectedSeed');
    failIf(!isObject(snap.stats), shopId + ' stats');
    for (const k of STAT_KEYS) failIf(!isNonNegInt(snap.stats[k]), shopId + ' stats ' + k);
    failIf(snap.assistantHired != null && typeof snap.assistantHired !== 'boolean', shopId + ' assistantHired');
    failIf(!isObject(snap.orders), shopId + ' orders');
    for (const slotId of CUSTOMER_SLOT_IDS) {
      const o = snap.orders[slotId];
      failIf(!isObject(o) || !STATUSES.includes(o.status), shopId + ' order status ' + slotId);
      failIf(!isNonNegNumber(o.elapsed) || !isNonNegNumber(o.timer) || !isNonNegNumber(o.walk), shopId + ' order timer ' + slotId);
      failIf(!OUTCOMES.includes(o.outcome), shopId + ' order outcome ' + slotId);
      const def = cfg.orderTemplates[o.templateId];
      failIf(!def, shopId + ' order template ' + slotId);
      failIf(o.title !== def.title || o.reward !== def.reward || o.patience !== def.patience || o.exp !== def.exp || o.rarity !== def.rarity, shopId + ' order snapshot fields ' + slotId);
      failIf(o.playerExp !== GAME.playerOrderExp, shopId + ' playerExp ' + slotId);
      failIf(!isObject(o.need), shopId + ' order need ' + slotId);
      const keys = Object.keys(def.need);
      failIf(Object.keys(o.need).length !== keys.length || keys.some(k => o.need[k] !== def.need[k]), shopId + ' order need snapshot ' + slotId);
      failIf(!RARITY_ORDER.includes(o.rarity), shopId + ' order rarity ' + slotId);
      failIf(o.exp !== RARITY[o.rarity].exp, shopId + ' order exp rule ' + slotId);
    }
    failIf(!isObject(snap.customerIdentities), shopId + ' customerIdentities');
    for (const slotId of CUSTOMER_SLOT_IDS) {
      const identity = snap.customerIdentities[slotId];
      failIf(!isObject(identity), shopId + ' identity ' + slotId);
      failIf(typeof identity.surname !== 'string' || !identity.surname.trim() || typeof identity.givenName !== 'string' || !identity.givenName.trim(), shopId + ' identity name parts ' + slotId);
      failIf(typeof identity.displayName !== 'string' || identity.displayName !== identity.surname + identity.givenName, shopId + ' identity displayName ' + slotId);
      failIf(typeof identity.paletteId !== 'string' || !identity.paletteId, shopId + ' identity paletteId ' + slotId);
      failIf(!isObject(identity.palette), shopId + ' identity palette ' + slotId);
      for (const c of ['top','topDark','apron','apronDetail','hat','hatDark','accent']) failIf(!validColor(identity.palette[c]), shopId + ' palette color ' + slotId + ' ' + c);
      failIf(!isNonNegInt(identity.visitNo) || identity.visitNo < 1, shopId + ' identity visitNo ' + slotId);
      failIf(!CUSTOMER_ORDER.includes(identity.look), shopId + ' identity look ' + slotId);
      failIf(identity.shopId !== shopId, shopId + ' identity shopId ' + slotId);
      failIf(identity.slotId !== slotId, shopId + ' identity slotId ' + slotId);
    }
    validatePlayer(snap);
  }

  /** 校验并恢复 v2（共享钱包/玩家等级 + 当前店根字段 + shops 里其他已开店的独立快照）。 */
  function restoreSnapshot(snap) {
    failIf(!isObject(snap), 'state');
    failIf(snap.phase !== 'playing' && snap.phase !== 'paused', 'phase');
    failIf(!isNonNegNumber(snap.time), 'time');
    failIf(!isNonNegNumber(snap.coins), 'coins');
    failIf(!Number.isInteger(snap.playerLevel) || snap.playerLevel < 1 || snap.playerLevel > MAX_LEVEL, 'playerLevel');
    failIf(!isNonNegNumber(snap.playerExp) || !isNonNegInt(snap.playerTotalExp), 'playerExp');
    failIf(snap.playerLevel >= MAX_LEVEL && snap.playerExp !== 0, 'playerExp at max');
    failIf(snap.playerTotalExp !== expectedTotal(snap.playerLevel, snap.playerExp), 'playerTotalExp inconsistent');
    failIf(!SHOP_ORDER.includes(snap.currentShopId), 'currentShopId');
    failIf(!Array.isArray(snap.openedShops) || new Set(snap.openedShops).size !== snap.openedShops.length, 'openedShops');
    failIf(snap.openedShops.some(id => !SHOPS[id]) || !snap.openedShops.includes(snap.currentShopId), 'openedShops ids');
    failIf(!snap.openedShops.includes('flower'), 'openedShops must include flower');
    failIf(snap.openedShops.length > Math.min(snap.playerLevel, SHOP_ORDER.length), 'openedShops exceeds slots');
    failIf(!isObject(snap.shops), 'shops');
    const inactiveIds = snap.openedShops.filter(id => id !== snap.currentShopId);
    failIf(Object.keys(snap.shops).length !== inactiveIds.length || inactiveIds.some(id => !snap.shops[id]), 'shops must match inactive opened shops');
    for (const id of inactiveIds) validateShop(snap.shops[id], id);
    validateShop(snap, snap.currentShopId);
    failIf(typeof snap.rngState !== 'number' || !Number.isInteger(snap.rngState) || snap.rngState < 0 || snap.rngState > 0xffffffff, 'rngState');
    failIf(snap.streetArrivalIn != null && (!Number.isFinite(snap.streetArrivalIn) || snap.streetArrivalIn < 0), 'streetArrivalIn');
    const restored = Logic.createState({ seed: snap.rngState });
    // 覆盖当前店字段（暂不清空 shops；克隆所有输入，避免污染已校验快照）。
    for (const f of SHOP_FIELDS) restored[f] = clone(snap[f]);
    restored.phase = snap.phase; restored.time = snap.time; restored.coins = snap.coins;
    restored.playerLevel = snap.playerLevel; restored.playerExp = snap.playerExp; restored.playerTotalExp = snap.playerTotalExp;
    restored.currentShopId = snap.currentShopId; restored.openedShops = snap.openedShops.slice();
    restored.shops = clone(snap.shops || {}); restored.rngState = snap.rngState; restored.events = [];
    restored.assistantHired = !!snap.assistantHired;
    for (const id of Object.keys(restored.shops)) restored.shops[id].assistantHired = !!restored.shops[id].assistantHired;
    restored.streetArrivalIn = Number.isFinite(snap.streetArrivalIn) ? snap.streetArrivalIn : GAME.streetArrivalMin;
    restored.streetArrivalPaused = !!snap.streetArrivalPaused;
    Logic.syncUnlocks(restored, false);
    if (!Logic.isProductUnlocked(restored, restored.selectedSeed)) {
      const cfg = Logic.getShopConfig(restored);
      restored.selectedSeed = cfg.productOrder.find(id => Logic.isProductUnlocked(restored, id)) || cfg.productOrder[0];
    }
    return { ok: true, state: restored, savedAt: null };
  }

  /** v1 → v2：旧版只有一家花店且等级兼作解锁；迁移时把旧进度同时保留给玩家与花店，面包店仍为未开业。 */
  function migrateV1(old) {
    if (!isObject(old) || old.currentShopId) return null;
    const state = Logic.createState({ seed: old.rngState });
    state.phase = old.phase === 'paused' ? 'paused' : 'playing';
    state.time = old.time; state.coins = old.coins;
    state.playerLevel = old.level; state.playerExp = old.exp; state.playerTotalExp = old.totalExp;
    state.currentShopId = 'flower'; state.openedShops = ['flower']; state.shops = {};
    state.level = old.level; state.exp = old.exp; state.totalExp = old.totalExp;
    state.unlocked = { products: clone(old.unlocked.plants || []), decor: clone(old.unlocked.decor || []), orders: clone(old.unlocked.orders || []) };
    state.inventory = clone(old.inventory); state.plots = clone(old.plots); state.placedDecor = clone(old.placedDecor);
    state.uid = old.uid; state.expanded = old.expanded; state.selectedSeed = old.selectedSeed; state.stats = clone(old.stats); state.player = clone(old.player);
    state.rngState = old.rngState; state.events = [];
    const map = { painter: 'slot0', baker: 'slot1', tea: 'slot2' };
    state.orders = {}; state.customerIdentities = {};
    for (const oldId of ['painter','baker','tea']) {
      const slotId = map[oldId], o = old.orders[oldId], identity = old.customerIdentities[oldId];
      state.orders[slotId] = {
        status:o.status, elapsed:o.elapsed, timer:o.timer, outcome:o.outcome, walk:o.walk,
        templateId:o.templateId, title:o.title, need:clone(o.need), reward:o.reward, patience:o.patience,
        rarity:o.rarity, exp:RARITY[o.rarity] ? RARITY[o.rarity].exp : 1, playerExp:GAME.playerOrderExp
      };
      state.customerIdentities[slotId] = Object.assign({}, clone(identity), { customerId:slotId, slotId, shopId:'flower', look:oldId });
    }
    return serializeState(state);
  }

  function loadRaw(raw) {
    if (raw == null || raw === '') return fail('missing');
    let parsed;
    try { parsed = JSON.parse(raw); } catch (err) { return fail('invalid', 'json'); }
    if (!isObject(parsed)) return fail('invalid', 'not object');
    try {
      if (parsed.version === 1) {
        const migrated = migrateV1(parsed.state);
        const result = restoreSnapshot(migrated);
        result.savedAt = Number.isFinite(parsed.savedAt) ? parsed.savedAt : null;
        result.migratedFrom = 1;
        return result;
      }
      if (parsed.version !== SAVE_VERSION) return fail('outdated', 'version ' + parsed.version);
      const result = restoreSnapshot(parsed.state);
      result.savedAt = Number.isFinite(parsed.savedAt) ? parsed.savedAt : null;
      return result;
    } catch (err) { return fail('invalid', err && err.message || String(err)); }
  }

  function getStorage(storage) { if (storage) return storage; try { return root.localStorage; } catch (err) { return null; } }
  function loadLocal(storage) {
    const st = getStorage(storage);
    if (!st) return fail('storage');
    try { return loadRaw(st.getItem(STORAGE_KEY)); } catch (err) { return fail('storage', err && err.message || String(err)); }
  }
  function saveLocal(storage, state) {
    const st = getStorage(storage);
    if (!st) return fail('storage');
    try { const payload = encode(state); st.setItem(STORAGE_KEY, JSON.stringify(payload)); return { ok:true, savedAt:payload.savedAt, version:SAVE_VERSION }; }
    catch (err) { return fail('storage', err && err.message || String(err)); }
  }
  function clearLocal(storage) { const st = getStorage(storage); if (!st) return; try { st.removeItem(STORAGE_KEY); } catch (err) {} }

  const Save = {
    SAVE_VERSION, STORAGE_KEY, MESSAGES, serializeState, encode, restoreSnapshot, migrateV1, loadRaw, loadLocal, saveLocal, clearLocal,
    inspectLocal(storage) { return loadLocal(storage); }
  };
  root.GameSave = Save;
  if (typeof module !== 'undefined' && module.exports) module.exports = Save;
})(typeof window !== 'undefined' ? window : globalThis);

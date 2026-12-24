/* 苔光花屋 · 版本化本地存档（浏览器 localStorage；Node 里也可单独测试）
 * 只保存玩家正式进度；events / 悬停 / 摆放幽灵 / 展示截图状态都不进入存档。
 */
(function (root) {
  'use strict';
  const Data = root.GameData || (typeof require === 'function' ? require('./data.js') : null);
  const Logic = root.GameLogic || (typeof require === 'function' ? require('./logic.js') : null);
  if (!Data || !Logic) throw new Error('存档模块需要 GameData 与 GameLogic');
  const {
    PLANTS, PLANT_ORDER, CUSTOMERS, CUSTOMER_ORDER, DECOR, DECOR_ORDER,
    PLOT_SPOTS, CUSTOMER_JOURNEY, GAME, ORDER_TEMPLATES, MAX_LEVEL, LEVEL_THRESHOLDS,
    WORLD, RARITY_ORDER
  } = Data;

  const SAVE_VERSION = 1; // v1：等级/经验/永久解锁/随机客人身份/随机订单与助手占位字段
  const STORAGE_KEY = 'taiguang_flower_house_save';
  const STATUSES = ['coming', 'active', 'happy', 'leaving', 'away'];
  const OUTCOMES = [null, 'completed', 'expired'];
  const STAT_KEYS = [
    'completed', 'expired', 'planted', 'harvested', 'earned', 'decorBought',
    'emergencyGrants', 'expEarned', 'levelUps'
  ];
  const MESSAGES = {
    missing: '还没有存档',
    invalid: '存档已损坏，无法读取。已为你准备好新游戏。',
    outdated: '存档版本不兼容，已忽略旧存档并准备好新游戏。',
    storage: '浏览器本地存储暂不可用；仍然可以游玩，但关闭后无法恢复进度。'
  };
  function fail(reason, detail) { return { ok: false, reason, message: MESSAGES[reason] || '存档无法读取', detail: detail || '' }; }
  function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isNonNegNumber(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0; }
  function isPositiveInt(v) { return Number.isInteger(v) && v > 0; }
  function isNonNegInt(v) { return Number.isInteger(v) && v >= 0; }
  function validColor(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function failIf(cond, detail) { if (cond) { const e = new Error(detail); e.saveInvalid = true; throw e; } }

  function serializeState(state) {
    return clone({
      phase: state.phase,
      time: state.time,
      coins: state.coins,
      selectedSeed: state.selectedSeed,
      inventory: state.inventory,
      plots: state.plots,
      orders: state.orders,
      placedDecor: state.placedDecor,
      uid: state.uid,
      expanded: state.expanded,
      player: state.player,
      stats: state.stats,
      level: state.level,
      exp: state.exp,
      totalExp: state.totalExp,
      unlocked: state.unlocked,
      customerIdentities: state.customerIdentities,
      assistant: state.assistant,
      rngState: state.rngState
    });
  }

  function encode(state) {
    return { version: SAVE_VERSION, savedAt: Date.now(), state: serializeState(state) };
  }

  /** 把已校验过的快照合并进基础状态；任何异常都会抛出 saveInvalid，由上层回退到新游戏。 */
  function restoreSnapshot(snap) {
    failIf(!isObject(snap), 'state');
    failIf(snap.phase !== 'playing' && snap.phase !== 'paused', 'phase');
    failIf(!isNonNegNumber(snap.time), 'time');
    failIf(!isNonNegNumber(snap.coins), 'coins');
    failIf(!Number.isInteger(snap.level) || snap.level < 1 || snap.level > MAX_LEVEL, 'level');
    failIf(!isNonNegNumber(snap.exp) || !isNonNegInt(snap.totalExp), 'exp');
    failIf(snap.level >= MAX_LEVEL && snap.exp !== 0, 'exp at max level');
    const expectedTotalExp = LEVEL_THRESHOLDS.slice(0, snap.level - 1).reduce((s, n) => s + n, 0) + snap.exp;
    failIf(snap.totalExp !== expectedTotalExp, 'totalExp inconsistent');

    failIf(!Array.isArray(snap.plots) || snap.plots.length !== PLOT_SPOTS.length, 'plots length');
    for (let i = 0; i < PLOT_SPOTS.length; i++) {
      const p = snap.plots[i], spot = PLOT_SPOTS[i];
      failIf(!isObject(p) || p.index !== i || p.floor !== spot.floor || typeof p.unlocked !== 'boolean', 'plot ' + i);
      if (p.crop !== null) {
        failIf(!isObject(p.crop) || !PLANTS[p.crop.type] || !isNonNegNumber(p.crop.growth), 'crop ' + i);
        failIf(p.crop.growth > PLANTS[p.crop.type].growTime + 0.01, 'crop growth ' + i);
      }
      failIf(!p.unlocked && p.crop !== null, 'crop in locked plot ' + i);
    }

    failIf(!isObject(snap.inventory), 'inventory');
    for (const id of PLANT_ORDER) failIf(!isNonNegInt(snap.inventory[id]), 'inventory ' + id);

    failIf(!isObject(snap.unlocked), 'unlocked');
    for (const [kind, ids, pool] of [
      ['plants', PLANT_ORDER, PLANTS], ['decor', DECOR_ORDER, DECOR], ['orders', Object.keys(ORDER_TEMPLATES), ORDER_TEMPLATES]
    ]) {
      const arr = snap.unlocked[kind];
      failIf(!Array.isArray(arr) || arr.some(id => !pool[id]), 'unlocked ' + kind);
    }

    failIf(!Array.isArray(snap.placedDecor), 'placedDecor');
    const uids = new Set();
    for (const item of snap.placedDecor) {
      failIf(!isObject(item) || !DECOR[item.type] || !Number.isFinite(item.x) || !Number.isFinite(item.z), 'decor');
      failIf(!Number.isInteger(item.uid) || item.uid <= 0 || uids.has(item.uid), 'decor uid');
      failIf(item.floor !== 0 && item.floor !== 1, 'decor floor');
      failIf(item.floor === 1 && !snap.expanded, 'upper decor before expansion');
      uids.add(item.uid);
    }
    failIf(!isNonNegInt(snap.uid) || snap.uid < Math.max(0, ...uids), 'uid');
    failIf(typeof snap.expanded !== 'boolean', 'expanded');

    failIf(!isObject(snap.player), 'player');
    failIf(!Number.isFinite(snap.player.x) || !Number.isFinite(snap.player.z) || !isNonNegNumber(snap.player.y), 'player position');
    failIf(snap.player.x < -6 || snap.player.x > 15 || snap.player.z < -20 || snap.player.z > 22 || snap.player.y > 7, 'player out of world');
    failIf(!Number.isFinite(snap.player.yaw) || !Number.isFinite(snap.player.pitch), 'player view');
    failIf(snap.player.floor !== 0 && snap.player.floor !== 1, 'player floor');

    failIf(!isObject(snap.stats), 'stats');
    for (const k of STAT_KEYS) failIf(!isNonNegInt(snap.stats[k]), 'stats ' + k);

    failIf(!isObject(snap.orders), 'orders');
    for (const id of CUSTOMER_ORDER) {
      const o = snap.orders[id];
      failIf(!isObject(o) || !STATUSES.includes(o.status), 'order status ' + id);
      failIf(!isNonNegNumber(o.elapsed) || !isNonNegNumber(o.timer) || !isNonNegNumber(o.walk), 'order timer ' + id);
      failIf(!OUTCOMES.includes(o.outcome), 'order outcome ' + id);
      const def = ORDER_TEMPLATES[o.templateId];
      failIf(!def || def.customerId !== id, 'order template ' + id);
      failIf(o.title !== def.title || o.reward !== def.reward || o.patience !== def.patience || o.exp !== def.exp || o.rarity !== def.rarity, 'order snapshot fields ' + id);
      failIf(!isObject(o.need), 'order need ' + id);
      const keys = Object.keys(def.need);
      failIf(Object.keys(o.need).length !== keys.length || keys.some(k => o.need[k] !== def.need[k]), 'order need snapshot ' + id);
      failIf(!RARITY_ORDER.includes(o.rarity), 'order rarity ' + id);
    }

    failIf(!isObject(snap.customerIdentities), 'customerIdentities');
    for (const id of CUSTOMER_ORDER) {
      const identity = snap.customerIdentities[id];
      failIf(!isObject(identity), 'identity ' + id);
      failIf(typeof identity.surname !== 'string' || !identity.surname.trim() || typeof identity.givenName !== 'string' || !identity.givenName.trim(), 'identity name parts ' + id);
      failIf(typeof identity.displayName !== 'string' || identity.displayName !== identity.surname + identity.givenName, 'identity displayName ' + id);
      failIf(typeof identity.paletteId !== 'string' || !identity.paletteId, 'identity paletteId ' + id);
      failIf(!isObject(identity.palette), 'identity palette ' + id);
      for (const c of ['top', 'topDark', 'apron', 'apronDetail', 'hat', 'hatDark', 'accent']) failIf(!validColor(identity.palette[c]), 'palette color ' + id + ' ' + c);
      failIf(!isNonNegInt(identity.visitNo) || identity.visitNo < 1, 'identity visitNo ' + id);
    }

    failIf(!isObject(snap.assistant), 'assistant');
    failIf(typeof snap.assistant.hired !== 'boolean' || typeof snap.assistant.unlocked !== 'boolean', 'assistant flags');
    failIf(!isNonNegInt(snap.assistant.level) || !isNonNegNumber(snap.assistant.exp), 'assistant progression');
    failIf(typeof snap.rngState !== 'number' || !Number.isInteger(snap.rngState) || snap.rngState < 0 || snap.rngState > 0xffffffff, 'rngState');

    let restored;
    try {
      restored = Logic.createState({ seed: snap.rngState });
      // 覆盖全部玩家进度；events 始终是新的空数组。
      const fields = [
        'phase', 'time', 'coins', 'inventory', 'plots', 'orders', 'placedDecor', 'uid', 'expanded',
        'player', 'stats', 'level', 'exp', 'totalExp', 'unlocked', 'customerIdentities', 'assistant', 'rngState'
      ];
      for (const key of fields) restored[key] = clone(snap[key]);
      restored.selectedSeed = snap.selectedSeed;
      restored.events = [];
      Logic.syncUnlocks(restored, false);
      failIf(!PLANTS[restored.selectedSeed], 'selectedSeed');
      if (!Logic.isPlantUnlocked(restored, restored.selectedSeed)) {
        restored.selectedSeed = PLANT_ORDER.find(id => Logic.isPlantUnlocked(restored, id)) || PLANT_ORDER[0];
      }
      // 若配置补充了当前等级已达成但存档没有的项目，永久解锁状态补齐（不写回玩家事件）。
      for (const kind of ['plants', 'decor', 'orders']) {
        if (!snap.unlocked[kind].every(id => restored.unlocked[kind].includes(id))) throw new Error('unlocked not persisted');
      }
      return { ok: true, state: restored, savedAt: null };
    } catch (err) {
      if (err && err.saveInvalid) throw err;
      const e = new Error('restore failed: ' + (err && err.message || err)); e.saveInvalid = true; throw e;
    }
  }

  function loadRaw(raw) {
    if (raw == null || raw === '') return fail('missing');
    let parsed;
    try { parsed = JSON.parse(raw); } catch (err) { return fail('invalid', 'json'); }
    if (!isObject(parsed)) return fail('invalid', 'not object');
    if (parsed.version !== SAVE_VERSION) return fail('outdated', 'version ' + parsed.version);
    try {
      const result = restoreSnapshot(parsed.state);
      result.savedAt = Number.isFinite(parsed.savedAt) ? parsed.savedAt : null;
      return result;
    } catch (err) {
      return fail('invalid', err && err.message || String(err));
    }
  }

  function getStorage(storage) {
    if (storage) return storage;
    try { return root.localStorage; } catch (err) { return null; }
  }
  function loadLocal(storage) {
    const st = getStorage(storage);
    if (!st) return fail('storage');
    try { return loadRaw(st.getItem(STORAGE_KEY)); }
    catch (err) { return fail('storage', err && err.message || String(err)); }
  }
  function saveLocal(storage, state) {
    const st = getStorage(storage);
    if (!st) return fail('storage');
    try {
      const payload = encode(state);
      st.setItem(STORAGE_KEY, JSON.stringify(payload));
      return { ok: true, savedAt: payload.savedAt, version: SAVE_VERSION };
    } catch (err) { return fail('storage', err && err.message || String(err)); }
  }
  function clearLocal(storage) {
    const st = getStorage(storage);
    if (!st) return;
    try { st.removeItem(STORAGE_KEY); } catch (err) {}
  }

  const Save = {
    SAVE_VERSION, STORAGE_KEY, MESSAGES,
    serializeState, encode, restoreSnapshot, loadRaw, loadLocal, saveLocal, clearLocal,
    // 方便 UI 读取：只识别到“有效存档”才返回 ok
    inspectLocal(storage) { return loadLocal(storage); }
  };
  root.GameSave = Save;
  if (typeof module !== 'undefined' && module.exports) module.exports = Save;
})(typeof window !== 'undefined' ? window : globalThis);

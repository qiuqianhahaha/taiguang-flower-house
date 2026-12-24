/* 苔光花屋 · 游戏规则（不依赖 DOM / Three.js，可在 Node 中单独测试） */
(function (root) {
  'use strict';

  const Data = root.GameData || (typeof require === 'function' ? require('./data.js') : null);
  if (!Data) throw new Error('GameData 未加载');
  const {
    PLANTS, PLANT_ORDER, CUSTOMERS, CUSTOMER_ORDER, DECOR, DECOR_ORDER,
    LAYOUT, GAME, PLOT_SPOTS, CUSTOMER_SPOTS, INTERACTION, WORLD, CUSTOMER_JOURNEY,
    LEVEL_THRESHOLDS, MAX_LEVEL, RARITY, ORDER_POOLS, ORDER_TEMPLATES, ORDER_FALLBACKS,
    CUSTOMER_SURNAMES, CUSTOMER_GIVEN_NAMES, CUSTOMER_PALETTES,
    SHOPS, SHOP_ORDER, CUSTOMER_SLOT_IDS
  } = Data;

  const ORDER_INDEX = CUSTOMER_SLOT_IDS;
  const EPS = 1e-9;

  function getShopConfig(state, shopId) {
    return SHOPS[shopId || state.currentShopId] || SHOPS.flower;
  }
  function shopProducts(state) { return getShopConfig(state).products; }
  function shopProductOrder(state) { return getShopConfig(state).productOrder; }
  function shopDecor(state) { return getShopConfig(state).decor; }
  function shopDecorOrder(state) { return getShopConfig(state).decorOrder; }
  function shopOrderPool(state) { return getShopConfig(state).orderPool; }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round3(v) { return Math.round(v * 1000) / 1000; }

  function circleIntersectsRect(cx, cz, r, rect) {
    const nx = Math.max(rect.xMin, Math.min(cx, rect.xMax));
    const nz = Math.max(rect.zMin, Math.min(cz, rect.zMax));
    const dx = cx - nx, dz = cz - nz;
    return dx * dx + dz * dz < r * r - EPS;
  }
  function circleIntersectsCircle(ax, az, ar, bx, bz, br) {
    const dx = ax - bx, dz = az - bz;
    const rr = ar + br;
    return dx * dx + dz * dz < rr * rr - EPS;
  }

  /* ------------------------------------------------------------------ *
   *  可存档的随机数 / 等级 / 解锁 / 客人实例 / 订单模板
   * ------------------------------------------------------------------ */
  function nextRandom(state) {
    // mulberry32：随机状态是一个 32 位整数，随存档一起保存。
    let t = state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function conditionMet(state, condition) {
    if (!condition) return true;
    if (condition.type === 'level') return state.level >= condition.level;
    return false;
  }

  const UNLOCK_KIND = { product: 'products', decor: 'decor', order: 'orders' };
  function isProductUnlocked(state, id) { return state.unlocked.products.includes(id); }
  function isPlantUnlocked(state, id) { return isProductUnlocked(state, id); }
  function isDecorUnlocked(state, id) { return state.unlocked.decor.includes(id); }
  function isOrderTemplateUnlocked(state, id) { return state.unlocked.orders.includes(id); }

  /** 根据等级与配置的解锁条件，把新达到条件的物品加入永久解锁集合。 */
  function syncUnlocks(state, announce) {
    const add = (kind, id, def) => {
      const key = UNLOCK_KIND[kind];
      if (state.unlocked[key].includes(id)) return false;
      state.unlocked[key].push(id);
      if (announce) state.events.push({
        type: 'unlocked', kind, id, shopId: state.currentShopId,
        name: def.name || def.title || id,
        condition: def.unlock ? def.unlock.text : ''
      });
      return true;
    };
    const content = getShopConfig(state);
    for (const id of content.productOrder) if (conditionMet(state, content.products[id].unlock)) add('product', id, content.products[id]);
    for (const id of content.decorOrder) if (conditionMet(state, content.decor[id].unlock)) add('decor', id, content.decor[id]);
    for (const id of Object.keys(content.orderTemplates)) if (conditionMet(state, content.orderTemplates[id].unlock)) add('order', id, content.orderTemplates[id]);
  }

  function getExpNeeded(state) {
    if (state.level >= MAX_LEVEL) return 0;
    return LEVEL_THRESHOLDS[state.level - 1];
  }
  function getPlayerExpNeeded(state) {
    if (state.playerLevel >= MAX_LEVEL) return 0;
    return LEVEL_THRESHOLDS[state.playerLevel - 1];
  }
  function getShopSlotLimit(state) {
    return Math.min(state.playerLevel, SHOP_ORDER.length);
  }
  function getTotalExpToMax() {
    return LEVEL_THRESHOLDS.reduce((sum, n) => sum + n, 0);
  }

  /** 完成有效订单给经验；多余经验保留到下一级，满级后不再增长。 */
  function grantExperience(state, amount) {
    let remaining = Math.max(0, Math.floor(Number(amount) || 0));
    let gained = 0;
    let levelsGained = 0;
    while (remaining > 0 && state.level < MAX_LEVEL) {
      const need = LEVEL_THRESHOLDS[state.level - 1];
      const take = Math.min(remaining, need - state.exp);
      state.exp += take;
      state.totalExp += take;
      gained += take;
      remaining -= take;
      if (state.exp >= need) {
        state.exp -= need;
        state.level++;
        levelsGained++;
        state.stats.levelUps++;
        state.events.push({ type: 'levelUp', level: state.level });
      }
    }
    if (state.level >= MAX_LEVEL) state.exp = 0;
    if (gained > 0) {
      state.stats.expEarned += gained;
      syncUnlocks(state, true);
    }
    return { gained, levelsGained, level: state.level, exp: state.exp, totalExp: state.totalExp, nextExp: getExpNeeded(state) };
  }
  /** 玩家经验全局唯一：以后只由有效订单结算，每单固定 +2；与店铺等级/解锁无关。 */
  function grantPlayerExperience(state, amount) {
    let remaining = Math.max(0, Math.floor(Number(amount) || 0));
    let gained = 0, levelsGained = 0;
    while (remaining > 0 && state.playerLevel < MAX_LEVEL) {
      const need = LEVEL_THRESHOLDS[state.playerLevel - 1];
      const take = Math.min(remaining, need - state.playerExp);
      state.playerExp += take;
      state.playerTotalExp += take;
      gained += take;
      remaining -= take;
      if (state.playerExp >= need) {
        state.playerExp -= need;
        state.playerLevel++;
        levelsGained++;
        state.events.push({ type: 'playerLevelUp', level: state.playerLevel });
      }
    }
    if (state.playerLevel >= MAX_LEVEL) state.playerExp = 0;
    return { gained, levelsGained, level: state.playerLevel, exp: state.playerExp, totalExp: state.playerTotalExp, nextExp: getPlayerExpNeeded(state) };
  }

  function pickWeighted(list, roll) {
    let total = 0;
    for (const item of list) total += item.weight;
    let r = roll * total;
    for (const item of list) {
      r -= item.weight;
      if (r < 0) return item;
    }
    return list[list.length - 1];
  }

  function getUnlockedPlotCount(state) {
    let n = 0;
    for (const plot of state.plots) if (plot.unlocked) n++;
    return n;
  }

  /** 当前店铺等级下合法且可完成的模板（等级 / 永久解锁 / 所需商品 / 当前工位容量）。 */
  function getEligibleOrderTemplates(state) {
    const content = getShopConfig(state);
    const pool = content.orderPool || [];
    const capacity = getUnlockedPlotCount(state);
    return pool.filter(t => {
      if (!conditionMet(state, t.unlock) || !isOrderTemplateUnlocked(state, t.id)) return false;
      if (t.totalNeed > capacity) return false;
      return Object.keys(t.need).every(type => content.products[type] && isProductUnlocked(state, type));
    });
  }

  function getFallbackOrderTemplate(state) {
    const content = getShopConfig(state);
    const pool = content.orderPool || [];
    const usable = t => t && Object.keys(t.need).every(type => content.products[type] && isProductUnlocked(state, type));
    return pool.find(t => t.fallback && usable(t) && t.totalNeed <= getUnlockedPlotCount(state))
      || pool.find(t => usable(t) && t.totalNeed <= getUnlockedPlotCount(state)) || null;
  }

  function chooseOrderTemplate(state, excludeId) {
    let eligible = getEligibleOrderTemplates(state);
    if (!eligible.length) {
      // 合法池为空时只退回本店配置的初期保底模板；永远不抽未解锁商品。
      const fallback = getFallbackOrderTemplate(state);
      if (fallback) eligible = [fallback];
    }
    if (!eligible.length) return null;
    if (excludeId && eligible.length > 1) {
      const alternatives = eligible.filter(t => t.id !== excludeId);
      if (alternatives.length) eligible = alternatives;
    }
    return pickWeighted(eligible, nextRandom(state));
  }

  function applyOrderTemplate(state, customerId, template) {
    if (!template) return null;
    const order = state.orders[customerId];
    if (!order) return null;
    // 把本次来访的订单整张拍成快照；等级变化、解锁新花或提升装饰都不会改写它。
    order.templateId = template.id;
    order.title = template.title;
    order.need = Object.assign({}, template.need);
    order.reward = template.reward;           // 基础奖励（仍会乘当前装饰加成）
    order.patience = template.patience;       // 基础耐心（仍会乘当前装饰加成）
    order.rarity = template.rarity;
    order.exp = template.exp;
    return template;
  }

  function rollOrderForCustomer(state, slotId) {
    if (!state.orders[slotId]) return null;
    const previousId = state.orders[slotId].templateId || null;
    const template = chooseOrderTemplate(state, previousId);
    return applyOrderTemplate(state, slotId, template);
  }

  function clonePalette(palette) {
    return Object.assign({}, palette);
  }

  /** 汇总所有已开业店铺（含当前临时视图）的在场/来访身份，用于跨店避免同时重名。 */
  function getAllCurrentIdentities(state) {
    const root = state._root || state;
    const out = [], seen = new Set();
    const addMap = map => {
      if (!map || seen.has(map)) return;
      seen.add(map);
      for (const slotId of CUSTOMER_SLOT_IDS) if (map[slotId]) out.push(map[slotId]);
    };
    for (const shopId of SHOP_ORDER) {
      if (shopId === state.currentShopId) addMap(state.customerIdentities);
      else if (root.shops[shopId]) addMap(root.shops[shopId].customerIdentities);
    }
    if (root !== state) addMap(root.customerIdentities);
    return out;
  }

  /** 每次新来访调用：随机姓氏 + 名字、外观原型和三块协调配色；同一实例在下次来访前固定。 */
  function createCustomerIdentity(state, customerId) {
    const previous = state.customerIdentities[customerId] || null;
    const others = getAllCurrentIdentities(state).filter(x => !(x.shopId === state.currentShopId && x.customerId === customerId));
    const usedNames = new Set();
    for (const identity of others) usedNames.add(identity.displayName);
    if (previous) usedNames.add(previous.displayName);
    let surname = '', givenName = '', displayName = '';
    for (let tries = 0; tries < 200; tries++) {
      surname = CUSTOMER_SURNAMES[Math.floor(nextRandom(state) * CUSTOMER_SURNAMES.length)] || '';
      givenName = CUSTOMER_GIVEN_NAMES[Math.floor(nextRandom(state) * CUSTOMER_GIVEN_NAMES.length)] || '';
      displayName = (surname + givenName).trim();
      if (displayName && !usedNames.has(displayName)) break;
    }
    if (!displayName) {
      // 库存词条异常少时的安全兜底：仍然非空，并尽量不是重名。
      surname = (CUSTOMER_SURNAMES[0] || '苔');
      givenName = (CUSTOMER_GIVEN_NAMES[0] || '团子');
      displayName = surname + givenName;
    }
    const otherPaletteIds = new Set(others.map(x => x.paletteId));
    const otherLooks = others.map(x => x.look);
    let choices = CUSTOMER_PALETTES.filter(p => !otherPaletteIds.has(p.id) && (!previous || p.id !== previous.paletteId));
    if (!choices.length) choices = CUSTOMER_PALETTES.filter(p => !previous || p.id !== previous.paletteId);
    if (!choices.length) choices = CUSTOMER_PALETTES.slice();
    const palette = choices[Math.floor(nextRandom(state) * choices.length)];
    let lookChoices = CUSTOMER_ORDER.filter(x => !otherLooks.includes(x));
    if (!lookChoices.length) lookChoices = CUSTOMER_ORDER.slice();
    const look = lookChoices[Math.floor(nextRandom(state) * lookChoices.length)];
    const identity = {
      customerId,
      slotId: customerId,
      shopId: state.currentShopId,
      surname,
      givenName,
      displayName,
      paletteId: palette.id,
      palette: clonePalette(palette),
      look,
      visitNo: (previous && previous.visitNo ? previous.visitNo : 0) + 1
    };
    state.customerIdentities[customerId] = identity;
    return identity;
  }

  /** 单个店铺的独立运行字段；共享的金币/玩家经验不在这里。 */
  const SHOP_RUNTIME_FIELDS = [
    'level', 'exp', 'totalExp', 'unlocked', 'inventory', 'plots', 'orders',
    'placedDecor', 'uid', 'expanded', 'selectedSeed', 'stats', 'customerIdentities', 'player', 'assistantHired'
  ];

  function makeShopData(kind) {
    const cfg = SHOPS[kind];
    const inventory = {};
    for (const id of cfg.productOrder) inventory[id] = 0;
    const plots = cfg.plotSpots.map(spot => ({
      index: spot.index, floor: spot.floor,
      unlocked: spot.index < 6,
      crop: null
    }));
    const orders = {};
    for (const id of CUSTOMER_SLOT_IDS) orders[id] = null;
    return {
      level: 1, exp: 0, totalExp: 0,
      assistantHired: false,
      unlocked: { products: [], decor: [], orders: [] },
      selectedSeed: cfg.productOrder[0],
      inventory, plots, orders, placedDecor: [], uid: 0, expanded: false,
      stats: {
        completed: 0, expired: 0, planted: 0, harvested: 0,
        earned: 0, decorBought: 0, emergencyGrants: 0, expEarned: 0, levelUps: 0
      },
      customerIdentities: {},
      // 面包店开业后直接把玩家放进营业区；花店仍从铃兰街入口出发。
      player: cfg.spawn ? Object.assign({}, cfg.spawn) : kind === 'bakery'
        ? { x: 7.78, z: -8.25, y: 0, yaw: -2.15, pitch: -0.04, floor: 0 }
        : { x: WORLD.spawn.x, z: WORLD.spawn.z, y: 0, yaw: WORLD.spawn.yaw, pitch: WORLD.spawn.pitch, floor: 0 }
    };
  }

  function extractShopState(source) {
    const out = {};
    for (const field of SHOP_RUNTIME_FIELDS) out[field] = source[field];
    return out;
  }

  function assignShopState(target, shopData) {
    for (const field of SHOP_RUNTIME_FIELDS) target[field] = shopData[field];
  }

  function initShopVisitors(state) {
    const cfg = getShopConfig(state);
    for (const id of ORDER_INDEX) {
      createCustomerIdentity(state, id);
      state.orders[id] = {
        status: 'away', elapsed: 0, timer: 0,
        outcome: null, walk: 0,
        templateId: null, title: '', need: {}, reward: 0, patience: 0,
        rarity: 'common', exp: 0, playerExp: GAME.playerOrderExp
      };
      rollOrderForCustomer(state, id);
    }
  }

  function createBaseState(options) {
    const opts = typeof options === 'number' ? { seed: options } : (options || {});
    const seed = Number.isFinite(opts.seed)
      ? (opts.seed >>> 0)
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    const state = {
      phase: 'start', time: 0,
      coins: GAME.startingCoins,
      playerLevel: 1, playerExp: 0, playerTotalExp: 0,
      currentShopId: 'flower',
      openedShops: ['flower'],
      shops: {},
      streetArrivalIn: null,
      player: { x: WORLD.spawn.x, z: WORLD.spawn.z, y: 0, yaw: WORLD.spawn.yaw, pitch: WORLD.spawn.pitch, floor: 0 },
      rngState: seed,
      incomeLog: [],
      events: []
    };
    assignShopState(state, makeShopData('flower'));
    return state;
  }

  /** 记录经营收入（只记正向到手金币，不把采购/扩建支出算成负收入），供“近10秒 个/秒”UI 使用。 */
  function recordIncome(state, amount) {
    if (!(amount > 0)) return;
    const root = state._root || state;
    if (!Array.isArray(root.incomeLog)) root.incomeLog = [];
    root.incomeLog.push({ t: Number.isFinite(root.time) ? root.time : 0, amount });
    const cutoff = (Number.isFinite(root.time) ? root.time : 0) - 30;
    while (root.incomeLog.length && root.incomeLog[0].t < cutoff) root.incomeLog.shift();
  }

  function getCoinIncomeRate(state, windowSec) {
    const span = windowSec == null ? 10 : windowSec;
    const log = Array.isArray(state.incomeLog) ? state.incomeLog : [];
    const now = Number.isFinite(state.time) ? state.time : 0;
    let sum = 0;
    for (const entry of log) if (entry.t > now - span) sum += entry.amount;
    return sum / Math.max(1, Math.min(span, now));
  }

  /* ------------------------------------------------------------------ *
   *  状态
   * ------------------------------------------------------------------ */
  function createState(options) {
    const state = createBaseState(options);
    syncUnlocks(state, false);
    initShopVisitors(state);
    state.streetArrivalIn = rollStreetArrivalDelay(state);
    return state;
  }

  /** 新店第一次开业时创建独立运行时：Lv.1 / 0 经验，不继承其他店等级。 */
  function createFreshShopRuntime(root, kind) {
    const view = Object.assign({}, root, makeShopData(kind), {
      currentShopId: kind, _root: root, events: []
    });
    view.rngState = root.rngState;
    syncUnlocks(view, false);
    initShopVisitors(view);
    root.rngState = view.rngState;
    return extractShopState(view);
  }

  function getOpenedShopCount(state) { return state.openedShops.length; }

  function getShopOpenStatus(state, shopId) {
    const cfg = SHOPS[shopId];
    if (!cfg) return { ok: false, reason: 'unknown' };
    const opened = state.openedShops.includes(shopId);
    const info = {
      id: shopId, opened,
      requiredPlayerLevel: cfg.opening.playerLevel,
      fee: cfg.opening.fee,
      playerLevel: state.playerLevel,
      openedCount: state.openedShops.length,
      slotLimit: getShopSlotLimit(state),
      canOpen: false, reason: null
    };
    if (opened) { info.reason = 'already_open'; return info; }
    if (state.playerLevel < cfg.opening.playerLevel) { info.reason = 'player_level'; info.needPlayerLevel = cfg.opening.playerLevel - state.playerLevel; return info; }
    if (state.openedShops.length >= getShopSlotLimit(state)) { info.reason = 'no_slot'; return info; }
    if (state.coins < cfg.opening.fee) { info.reason = 'coins'; info.need = cfg.opening.fee - state.coins; return info; }
    info.canOpen = true; info.reason = 'ok';
    return info;
  }

  /** 正常切换已开业店铺：不冻结时间；后台店铺继续模拟。 */
  function switchShop(state, targetId) {
    if (!SHOPS[targetId]) return { ok: false, reason: 'unknown' };
    if (targetId === state.currentShopId) return { ok: true, already: true, shopId: targetId };
    if (!state.openedShops.includes(targetId)) return { ok: false, reason: 'not_open' };
    if (!state.shops[targetId]) return { ok: false, reason: 'missing_state' };
    state.shops[state.currentShopId] = extractShopState(state);
    const next = state.shops[targetId];
    delete state.shops[targetId];
    assignShopState(state, next);
    state.currentShopId = targetId;
    state.events.push({ type: 'shopSwitched', shopId: targetId });
    return { ok: true, shopId: targetId };
  }

  /** 取得名额后仍要支付开业费；花店初始已开业，面包店初始锁定。 */
  function openShop(state, shopId) {
    const cfg = SHOPS[shopId];
    if (!cfg) return { ok: false, reason: 'unknown' };
    const status = getShopOpenStatus(state, shopId);
    if (!status.canOpen) return Object.assign({ ok: false }, status);
    state.coins -= cfg.opening.fee;
    state.shops[shopId] = createFreshShopRuntime(state, shopId);
    state.openedShops.push(shopId);
    state.events.push({ type: 'shopOpened', shopId, fee: cfg.opening.fee });
    const switched = switchShop(state, shopId);
    return { ok: true, shopId, fee: cfg.opening.fee, level: 1, switched: switched.ok };
  }

  function getShopList(state) {
    return SHOP_ORDER.map(id => {
      const cfg = SHOPS[id];
      const opened = state.openedShops.includes(id);
      const data = id === state.currentShopId ? state : state.shops[id];
      return {
        id, name: cfg.name, emoji: cfg.emoji, opened,
        level: opened && data ? data.level : 1,
        isCurrent: id === state.currentShopId,
        assistantHired: opened && data ? !!data.assistantHired : false,
        assistantCost: GAME.assistantCost,
        opening: cfg.opening,
        status: getShopOpenStatus(state, id)
      };
    });
  }

  function startGame(state) {
    if (state.phase !== 'start') return false;
    state.phase = 'playing';
    state.events.push({ type: 'started' });
    return true;
  }
  function pauseGame(state) {
    if (state.phase !== 'playing') return false;
    state.phase = 'paused';
    return true;
  }
  function resumeGame(state) {
    if (state.phase !== 'paused') return false;
    state.phase = 'playing';
    return true;
  }
  function togglePause(state) {
    if (state.phase === 'playing') { pauseGame(state); return 'paused'; }
    if (state.phase === 'paused') { resumeGame(state); return 'playing'; }
    return null;
  }
  function drainEvents(state) {
    const out = state.events.slice();
    state.events.length = 0;
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  装饰效果（同种装饰只生效一次）
   * ------------------------------------------------------------------ */
  function effectTotal(state, type) {
    let total = 0;
    const seen = new Set();
    const decorDefs = shopDecor(state);
    for (const item of state.placedDecor) {
      const def = decorDefs[item.type];
      if (!def || !def.effect || def.effect.type !== type || seen.has(item.type)) continue;
      seen.add(item.type);
      total += def.effect.value;
    }
    return total;
  }
  function hasDecor(state, type) { return state.placedDecor.some(d => d.type === type); }
  function getGrowthMultiplier(state) { return 1 + effectTotal(state, 'growth'); }
  function getPatienceMultiplier(state) { return 1 + effectTotal(state, 'patience'); }
  function getRewardMultiplier(state) { return 1 + effectTotal(state, 'reward'); }
  function getHarvestBonus(state) { return Math.round(effectTotal(state, 'harvest')); }

  function getReward(state, customerId) {
    const o = state.orders[customerId];
    if (!o || !Number.isFinite(o.reward)) return 0;
    return Math.round(o.reward * getRewardMultiplier(state));
  }
  function getPatienceMax(state, customerId) {
    const o = state.orders[customerId];
    if (!o || !Number.isFinite(o.patience)) return 0;
    return Math.round(o.patience * getPatienceMultiplier(state));
  }
  function getOrderRemaining(state, customerId) {
    const o = state.orders[customerId];
    if (!o || o.status !== 'active') return 0;
    return Math.max(0, getPatienceMax(state, customerId) - o.elapsed);
  }

  /* ------------------------------------------------------------------ *
   *  花种与花圃
   * ------------------------------------------------------------------ */
  function selectSeed(state, typeOrIndex) {
    let type = typeOrIndex;
    if (typeof typeOrIndex === 'number') type = shopProductOrder(state)[typeOrIndex];
    if (!shopProducts(state)[type]) return false;
    if (!isProductUnlocked(state, type)) return false;
    state.selectedSeed = type;
    return true;
  }

  function getPlotProgress(plot, state) {
    if (!plot.crop) return 0;
    const def = (state ? shopProducts(state) : PLANTS)[plot.crop.type];
    return clamp(plot.crop.growth / def.growTime, 0, 1);
  }
  function isRipe(plot, state) {
    return !!(plot.crop && plot.crop.growth >= (state ? shopProducts(state) : PLANTS)[plot.crop.type].growTime);
  }

  function plant(state, index) {
    const plot = state.plots[index];
    if (!plot) return { ok: false, reason: 'no_plot' };
    if (!plot.unlocked) return { ok: false, reason: 'locked' };
    if (plot.crop) return { ok: false, reason: isRipe(plot, state) ? 'ripe' : 'occupied' };
    const def = shopProducts(state)[state.selectedSeed];
    if (!def) return { ok: false, reason: 'no_seed' };
    if (!isProductUnlocked(state, def.id)) return { ok: false, reason: 'locked_seed' };
    if (state.coins < def.cost) return { ok: false, reason: 'coins', need: def.cost - state.coins };
    state.coins -= def.cost;
    plot.crop = { type: def.id, growth: 0 };
    state.stats.planted++;
    return { ok: true, action: 'plant', type: def.id, cost: def.cost, index };
  }

  function harvest(state, index) {
    const plot = state.plots[index];
    if (!plot) return { ok: false, reason: 'no_plot' };
    if (!plot.crop) return { ok: false, reason: 'empty' };
    if (!isRipe(plot, state)) return { ok: false, reason: 'growing' };
    const type = plot.crop.type;
    const bonus = getHarvestBonus(state);
    plot.crop = null;
    state.inventory[type]++;
    state.coins += bonus;
    recordIncome(state, bonus);
    state.stats.harvested++;
    state.stats.earned += bonus;
    return { ok: true, action: 'harvest', type, bonus, index };
  }

  function interactPlot(state, index) {
    const plot = state.plots[index];
    if (!plot) return { ok: false, reason: 'no_plot' };
    if (!plot.unlocked) return { ok: false, reason: 'locked' };
    if (!plot.crop) return plant(state, index);
    if (isRipe(plot, state)) return harvest(state, index);
    return {
      ok: false, reason: 'growing',
      remaining: Math.max(0, shopProducts(state)[plot.crop.type].growTime - plot.crop.growth)
    };
  }

  /* ------------------------------------------------------------------ *
   *  客人订单
   * ------------------------------------------------------------------ */
  function getMissing(state, customerId) {
    const order = state.orders[customerId];
    if (!order || !order.need) return {};
    const need = order.need;
    const missing = {};
    for (const type of Object.keys(need)) {
      const lack = need[type] - state.inventory[type];
      if (lack > 0) missing[type] = lack;
    }
    return missing;
  }
  function canDeliver(state, customerId) {
    if (!state.orders[customerId] || state.orders[customerId].status !== 'active') return false;
    return Object.keys(getMissing(state, customerId)).length === 0;
  }

  function deliverOrder(state, customerId) {
    const o = state.orders[customerId];
    if (!o) return { ok: false, reason: 'unknown' };
    if (o.status !== 'active') return { ok: false, reason: 'not_active' };
    const missing = getMissing(state, customerId);
    if (Object.keys(missing).length) return { ok: false, reason: 'missing', missing };
    for (const type of Object.keys(o.need)) state.inventory[type] -= o.need[type];
    const reward = getReward(state, customerId);
    state.coins += reward;
    recordIncome(state, reward);
    state.stats.completed++;
    state.stats.earned += reward;
    const expResult = grantExperience(state, o.exp);
    const playerResult = grantPlayerExperience(state, GAME.playerOrderExp);
    o.status = 'happy';
    o.timer = GAME.orderHappyTime;
    o.elapsed = 0;
    o.outcome = 'completed';
    o.walk = 0;
    return {
      ok: true, action: 'deliver', reward, customerId,
      templateId: o.templateId, title: o.title,
      expRequested: o.exp, exp: expResult.gained,
      shopExp: expResult.gained, level: expResult.level, levelsGained: expResult.levelsGained, nextExp: expResult.nextExp,
      playerExp: playerResult.gained, playerLevel: playerResult.level, playerLevelsGained: playerResult.levelsGained,
      playerNextExp: playerResult.nextExp
    };
  }

  /* ------------------------------------------------------------------ *
   *  自由布置装饰（3D 世界坐标，0.5 米粒度左右自由摆放）
   * ------------------------------------------------------------------ */
  function buildDecorBlockers() {
    const floor0 = [];
    const floor1 = [];
    for (const spot of PLOT_SPOTS) {
      const rect = {
        xMin: spot.x - 0.40, xMax: spot.x + 0.40,
        zMin: spot.z - 0.40, zMax: spot.z + 0.40
      };
      if (spot.floor === 0) floor0.push({ type: 'rect', ...rect });
      else floor1.push({ type: 'rect', ...rect });
    }
    // 一层：收银台、楼梯与栏杆、门口通道、三位客人的站位
    const c = LAYOUT.counter;
    floor0.push({ type: 'rect', xMin: c.xMin - 0.04, xMax: c.xMax + 0.04, zMin: c.zMin - 0.04, zMax: c.zMax + 0.04 });
    floor0.push({ type: 'rect', ...LAYOUT.stairsCollider });
    floor0.push({ type: 'rect', xMin: 4.68, xMax: 5.42, zMin: -1.06, zMax: 1.06 });
    floor0.push({ type: 'rect', xMin: 2.60, xMax: 4.50, zMin: -LAYOUT.decor.doorClearZ, zMax: LAYOUT.decor.doorClearZ });
    for (const id of ORDER_INDEX) {
      const s = CUSTOMER_SPOTS[id];
      floor0.push({ type: 'circle', x: s.x, z: s.z, r: INTERACTION.customerRadius + 0.08 });
    }
    // 二层：为上下楼留出净空
    const uc = LAYOUT.decor.upperClear;
    floor1.push({ type: 'rect', ...uc });
    return { 0: floor0, 1: floor1 };
  }
  const DECOR_BLOCKERS = buildDecorBlockers();

  function insideZone(zone, x, z, r) {
    return x - r >= zone.xMin - EPS && x + r <= zone.xMax + EPS &&
           z - r >= zone.zMin - EPS && z + r <= zone.zMax + EPS;
  }

  function decorZoneName(floor, x, z, r) {
    const d = LAYOUT.decor;
    if (floor === 1) return insideZone(d.upper, x, z, r) ? 'upper' : null;
    if (insideZone(d.indoor, x, z, r)) return 'indoor';
    if (insideZone(d.outdoor, x, z, r)) return 'outdoor';
    return null;
  }

  /** 判断某位置（花盆中心的 x,z、所在楼层 0/1）能否摆下装饰。 */
  function isDecorPositionValid(state, typeId, x, z, floor) {
    const def = shopDecor(state)[typeId];
    if (!def) return { ok: false, reason: 'unknown' };
    if (!isDecorUnlocked(state, typeId)) return { ok: false, reason: 'locked_item' };
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'invalid' };
    floor = floor === 1 ? 1 : 0;
    if (floor === 1 && !state.expanded) return { ok: false, reason: 'locked_floor' };
    const r = def.radius;
    if (getShopConfig(state).kind !== 'flower') {
      if (floor === 1) return { ok: false, reason: 'locked_floor' };
      const cfg = getShopConfig(state);
      const room = { xMin: cfg.room.xMin + 0.06, xMax: cfg.room.xMax - 0.06, zMin: cfg.room.zMin + 0.08, zMax: cfg.room.zMax - 0.08 };
      let inRoom = insideZone(room, x, z, r);
      if (!inRoom && state.expanded && cfg.expansionRoom) {
        const ext = cfg.expansionRoom;
        inRoom = insideZone({ xMin: ext.xMin + 0.06, xMax: ext.xMax - 0.06, zMin: ext.zMin + 0.08, zMax: ext.zMax - 0.08 }, x, z, r);
      }
      if (!inRoom) return { ok: false, reason: 'zone' };
      // 入口净空区：任何陈设都不允许挡住从街边进门的走廊（西侧店镜像）。
      const doorClear = cfg.side === 1
        ? { xMin: 3.40, xMax: 6.65, zMin: cfg.doorZ - 0.67, zMax: cfg.doorZ + 0.67 }
        : { xMin: -6.65, xMax: -3.40, zMin: cfg.doorZ - 0.67, zMax: cfg.doorZ + 0.67 };
      if (circleIntersectsRect(x, z, r, doorClear)) return { ok: false, reason: 'blocked' };
      if (circleIntersectsRect(x, z, r, cfg.counterRect)) return { ok: false, reason: 'blocked' };
      for (const spot of cfg.plotSpots) {
        if (circleIntersectsRect(x, z, r, { xMin: spot.x - 0.36, xMax: spot.x + 0.36, zMin: spot.z - 0.33, zMax: spot.z + 0.33 })) return { ok: false, reason: 'blocked' };
      }
      for (const s of Object.values(cfg.customerSpots)) {
        if (circleIntersectsCircle(x, z, r, s.x, s.z, INTERACTION.customerRadius + 0.08)) return { ok: false, reason: 'blocked' };
      }
      for (const item of state.placedDecor) {
        if ((item.floor === 1 ? 1 : 0) !== 0) continue;
        const other = shopDecor(state)[item.type]; if (!other) continue;
        if (circleIntersectsCircle(x, z, r, item.x, item.z, other.radius + 0.04)) return { ok: false, reason: 'occupied' };
      }
      const p = state.player;
      if (p && circleIntersectsCircle(x, z, r, p.x, p.z, WORLD.playerRadius + 0.06)) return { ok: false, reason: 'player' };
      return { ok: true, zone: 'indoor' };
    }
    // 陈设按世界坐标存储；布局/障碍表按花店原点建立，校验前换算到店铺局部坐标。
    const zOff = getShopConfig(state).zOffset || 0;
    z -= zOff;

    if (!decorZoneName(floor, x, z, r)) return { ok: false, reason: 'zone' };

    for (const b of DECOR_BLOCKERS[floor]) {
      if (b.type === 'rect') {
        if (circleIntersectsRect(x, z, r, b)) return { ok: false, reason: 'blocked' };
      } else if (circleIntersectsCircle(x, z, r, b.x, b.z, b.r)) {
        return { ok: false, reason: 'blocked' };
      }
    }

    for (const item of state.placedDecor) {
      const itemFloor = item.floor === 1 ? 1 : 0;
      if (itemFloor !== floor) continue;
      const other = shopDecor(state)[item.type];
      if (!other) continue;
      if (circleIntersectsCircle(x, z, r, item.x, item.z - zOff, other.radius + 0.04)) {
        return { ok: false, reason: 'occupied' };
      }
    }

    const p = state.player;
    if (p && (p.floor === 1 ? 1 : 0) === floor) {
      if (circleIntersectsCircle(x, z, r, p.x, p.z - zOff, WORLD.playerRadius + 0.06)) {
        return { ok: false, reason: 'player' };
      }
    }
    return { ok: true, zone: decorZoneName(floor, x, z, r) };
  }

  function tryPlaceDecor(state, typeId, x, z, floor) {
    const def = shopDecor(state)[typeId];
    if (!def) return { ok: false, reason: 'unknown' };
    floor = floor === 1 ? 1 : 0;
    const valid = isDecorPositionValid(state, typeId, x, z, floor);
    if (!valid.ok) return valid;
    if (state.coins < def.price) return { ok: false, reason: 'coins', need: def.price - state.coins };
    state.coins -= def.price;
    state.stats.decorBought++;
    const item = { type: typeId, x: round3(x), z: round3(z), floor, uid: ++state.uid };
    state.placedDecor.push(item);
    return { ok: true, item, price: def.price };
  }

  function removeDecor(state, uid) {
    for (let i = state.placedDecor.length - 1; i >= 0; i--) {
      const item = state.placedDecor[i];
      if (item.uid !== uid) continue;
      const def = shopDecor(state)[item.type];
      const refund = Math.floor(def.price * GAME.refundRate);
      state.placedDecor.splice(i, 1);
      state.coins += refund;
      return { ok: true, type: item.type, refund, uid };
    }
    return { ok: false, reason: 'none' };
  }

  function countDecor(state, typeId) {
    let n = 0;
    for (const item of state.placedDecor) if (item.type === typeId) n++;
    return n;
  }

  /* ------------------------------------------------------------------ *
   *  扩建二层阳光花房
   * ------------------------------------------------------------------ */
  function getExpandState(state, shopId) {
    if (shopId && shopId !== state.currentShopId) {
      if (!state.openedShops.includes(shopId) || !state.shops[shopId]) return { ok:false, reason:'not_open', label:'尚未开业' };
      state = makeShopView(state, shopId);
    }
    const cfg = getShopConfig(state), station = cfg.labels.station;
    if (state.expanded) return { ok: false, reason: 'done', label: `已扩建 · 9 / 9 ${station}` };
    if (state.placedDecor.length < 1) {
      return { ok: false, reason: 'decor', label: '先布置 1 件装饰' };
    }
    if (state.coins < GAME.expansionCost) {
      return {
        ok: false, reason: 'coins', label: '金币不足',
        need: GAME.expansionCost - state.coins
      };
    }
    const title = cfg.kind === 'flower' ? '扩建二层阳光花房' : `向后扩建${cfg.name}`;
    return { ok: true, label: `${title} · ${GAME.expansionCost} 金`, station };
  }

  function expandGarden(state) {
    if (state.expanded) return { ok: false, reason: 'done' };
    if (state.placedDecor.length < 1) return { ok: false, reason: 'decor' };
    if (state.coins < GAME.expansionCost) {
      return { ok: false, reason: 'coins', need: GAME.expansionCost - state.coins };
    }
    state.coins -= GAME.expansionCost;
    state.expanded = true;
    for (const plot of state.plots) plot.unlocked = true;
    state.events.push({ type: 'expanded', shopId: state.currentShopId });
    return { ok: true, cost: GAME.expansionCost };
  }

  /** 菜单扩建入口：可扩建任意已开业店铺（包括后台店），写回共享金币与该店运行状态。 */
  function expandShop(root, shopId) {
    shopId = shopId || root.currentShopId;
    if (!SHOPS[shopId]) return { ok:false, reason:'unknown' };
    if (!root.openedShops.includes(shopId)) return { ok:false, reason:'not_open' };
    if (shopId === root.currentShopId) return expandGarden(root);
    const view = makeShopView(root, shopId);
    if (!view) return { ok:false, reason:'not_open' };
    const res = expandGarden(view);
    if (res.ok) {
      for (const field of SHOP_RUNTIME_FIELDS) root.shops[shopId][field] = view[field];
      root.coins = view.coins; root.playerLevel = view.playerLevel; root.playerExp = view.playerExp; root.playerTotalExp = view.playerTotalExp;
      root.rngState = view.rngState;
    }
    return res;
  }

  function getExpandedShopCount(root) {
    let count = 0;
    for (const id of root.openedShops) {
      const data = id === root.currentShopId ? root : root.shops[id];
      if (data && data.expanded) count++;
    }
    return count;
  }

  /** 每扩建一家店，来客推进速度就再乘 1.2（各店累乘，封顶 6 家）。 */
  function getArrivalRateMultiplier(root) {
    const boost = GAME.expandedShopArrivalBoost == null ? 1.2 : GAME.expandedShopArrivalBoost;
    return Math.pow(boost, getExpandedShopCount(root));
  }

  /* ------------------------------------------------------------------ *
   *  每帧更新（只在 playing 时推进）
   * ------------------------------------------------------------------ */
  /** 推进一家店的独立世界。外部根 state 为当前店；后台店通过共享字段+独立快照的视图调用同一段代码。 */
  function updateSingleShop(state, dt, isActive) {
    const cfg = getShopConfig(state);
    const products = cfg.products;
    const journey = cfg.journey;
    const shopId = state.currentShopId;
    const speed = getGrowthMultiplier(state);

    for (const plot of state.plots) {
      if (!plot.unlocked || !plot.crop || plot.crop.type == null) continue;
      const def = products[plot.crop.type];
      if (!def) continue;
      if (plot.crop.growth < def.growTime) {
        plot.crop.growth = Math.min(def.growTime, plot.crop.growth + dt * speed);
      }
      // 小熊书屋：出版社送货完成即自动入库并按类别自动上架（库存即时可售），不需要再点取货。
      if (cfg.kind === 'bookstore' && plot.crop.growth >= def.growTime) {
        const bookId = plot.crop.type;
        const bonus = getHarvestBonus(state);
        state.inventory[bookId] += 1;
        state.stats.harvested++;
        state.coins += bonus;
        recordIncome(state, bonus);
        state.events.push({ type:'bookArrived', customer:null, bookId, bonus, shopId });
        plot.crop = null;
      }
    }

    for (const id of ORDER_INDEX) {
      const o = state.orders[id];
      if (!o) continue;
      if (o.status === 'coming') {
        if (o.timer > 0) {
          o.timer -= dt;
          if (o.timer <= 0) {
            o.timer = 0;
            state.events.push({ type: 'customerEntered', customer: id, shopId });
          }
          continue;
        }
        o.walk += journey.speed * dt;
        if (o.walk >= journey.enterLength[id]) {
          o.walk = journey.enterLength[id];
          o.status = 'active'; o.elapsed = 0; o.timer = 0; o.outcome = null;
          state.events.push({ type: 'orderArrived', customer: id, shopId });
        }
      } else if (o.status === 'active') {
        o.elapsed += dt;
        if (o.elapsed >= getPatienceMax(state, id)) {
          o.elapsed = 0; o.status = 'leaving'; o.walk = 0; o.timer = 0; o.outcome = 'expired';
          state.stats.expired++;
          state.events.push({ type: 'orderExpired', customer: id, shopId });
        }
      } else if (o.status === 'happy') {
        o.timer -= dt;
        if (o.timer <= 0) {
          o.timer = 0; o.status = 'leaving'; o.walk = 0; o.outcome = 'completed';
          state.events.push({ type: 'customerLeaving', customer: id, outcome: 'completed', shopId });
        }
      } else if (o.status === 'leaving') {
        o.walk += journey.speed * dt;
        if (o.walk >= journey.exitLength[id]) {
          o.walk = journey.exitLength[id];
          o.status = 'away';
          o.timer = o.outcome === 'completed' ? GAME.orderAfterHappyAway : GAME.orderAwayTime;
          state.events.push({ type: 'customerExited', customer: id, outcome: o.outcome, shopId });
        }
      } // away 槽位等待街道统一随机放客，不再由单店自己定时刷新。
    }

    // 应急补贴只对玩家正在经营、且全店都没有资源时触发，避免后台店凭空生钱。
    if (isActive) {
      const owned = cfg.productOrder.filter(id => isProductUnlocked(state, id));
      const cheapest = owned.length ? Math.min(...owned.map(id => products[id].cost)) : 0;
      if (state.coins < cheapest) {
        const hasWork = state.plots.some(p => p.crop && p.crop.type != null);
        const hasStock = cfg.productOrder.some(id => state.inventory[id] > 0);
        if (!hasWork && !hasStock) {
          state.coins += GAME.emergencyCoins;
          state.stats.emergencyGrants++;
          state.events.push({ type: 'emergencyGrant', amount: GAME.emergencyCoins, shopId });
        }
      }
    }
  }

  /** 雇佣一名本店助手：每家店最多 1 名，从共享钱包扣费，永久为该店后台/前台自动经营。 */
  function hireAssistant(state, shopId) {
    shopId = shopId || state.currentShopId;
    if (!SHOPS[shopId]) return { ok:false, reason:'unknown' };
    if (!state.openedShops.includes(shopId)) return { ok:false, reason:'not_open' };
    const data = shopId === state.currentShopId ? state : state.shops[shopId];
    if (!data) return { ok:false, reason:'missing_state' };
    if (data.assistantHired) return { ok:false, reason:'already' };
    const cost = GAME.assistantCost;
    if (state.coins < cost) return { ok:false, reason:'coins', need:cost - state.coins, cost };
    state.coins -= cost;
    data.assistantHired = true;
    state.events.push({ type:'assistantHired', shopId, cost });
    return { ok:true, shopId, cost, assistantHired:true };
  }

  /** 助手：只依据当前已到店 active 订单 → 自动收割/到货 → 交付已备齐订单 → 合并缺口开始下一份制作。 */
  function runAssistant(state) {
    if (!state.assistantHired) return;
    const cfg = getShopConfig(state), shopId = state.currentShopId;
    // 先收走已经完成的工位；书屋的自动到货已在 growth 循环中入库。
    for (let i = 0; i < state.plots.length; i++) {
      const plot = state.plots[i];
      if (plot && plot.crop && isRipe(plot, state)) harvest(state, i);
    }
    // 优先提交最接近耐心耗尽的订单。
    const activeIds = ORDER_INDEX.filter(id => state.orders[id] && state.orders[id].status === 'active');
    activeIds.sort((a,b) => (getPatienceMax(state,a)-state.orders[a].elapsed) - (getPatienceMax(state,b)-state.orders[b].elapsed));
    for (const id of activeIds) {
      if (!canDeliver(state, id)) continue;
      const res = deliverOrder(state, id);
      if (res.ok) state.events.push({ type:'assistantDelivered', customer:id, shopId, title:res.title, reward:res.reward, playerExp:res.playerExp, shopExp:res.shopExp, level:res.level, playerLevel:res.playerLevel });
    }
    // 再按当前仍 active 的所有订单汇总缺口；库存与在制工位都抵扣，避免重复制作。
    const live = ORDER_INDEX.filter(id => state.orders[id] && state.orders[id].status === 'active');
    const demand = {};
    const urgency = {};
    for (const id of live) {
      const o = state.orders[id], remain = getPatienceMax(state,id) - o.elapsed;
      for (const type of Object.keys(o.need)) {
        demand[type] = (demand[type] || 0) + o.need[type];
        urgency[type] = Math.min(urgency[type] == null ? Infinity : urgency[type], remain);
      }
    }
    const pending = {};
    for (const p of state.plots) if (p.crop) pending[p.crop.type] = (pending[p.crop.type] || 0) + 1;
    const types = cfg.productOrder.filter(type => demand[type] && (demand[type] - state.inventory[type] - (pending[type] || 0) > 0));
    types.sort((a,b) => urgency[a] - urgency[b]);
    for (const type of types) {
      let shortfall = demand[type] - state.inventory[type] - (pending[type] || 0);
      const def = cfg.products[type];
      const originalSelected = state.selectedSeed;
      state.selectedSeed = type;
      while (shortfall > 0) {
        const slot = state.plots.find(p => p.unlocked && !p.crop);
        if (!slot || state.coins < def.cost) break;
        const beforeCoins = state.coins;
        const res = plant(state, slot.index);
        if (!res.ok) break;
        state.events.push({ type:'assistantStarted', shopId, product:type, station:slot.index, cost:beforeCoins - state.coins });
        shortfall--;
      }
      state.selectedSeed = originalSelected;
    }
  }

  function makeShopView(root, shopId) {
    const data = root.shops[shopId];
    if (!data) return null;
    return Object.assign({}, root, data, { currentShopId: shopId, _root: root });
  }

  function rollStreetArrivalDelay(root) {
    const min = GAME.streetArrivalMin == null ? 5 : GAME.streetArrivalMin;
    const max = GAME.streetArrivalMax == null ? 20 : GAME.streetArrivalMax;
    return min + nextRandom(root) * (max - min);
  }

  /** 街道级统一来客：基础 2~16 秒；每扩建一家店，倒计时推进速度按 1.2 连乘。 */
  function updateStreetArrivals(root, dt) {
    if (typeof root.streetArrivalIn !== 'number' || !Number.isFinite(root.streetArrivalIn)) root.streetArrivalIn = rollStreetArrivalDelay(root);
    root.streetArrivalIn -= dt * getArrivalRateMultiplier(root);
    if (root.streetArrivalIn > 0) { root.streetArrivalPaused = false; return; }

    const options = [];
    for (const shopId of root.openedShops) {
      const view = shopId === root.currentShopId ? root : makeShopView(root, shopId);
      if (!view) continue;
      const free = ORDER_INDEX.filter(id => view.orders[id] && view.orders[id].status === 'away');
      if (free.length) options.push({ shopId, free });
    }
    if (!options.length) {
      // 全街所有店三个槽位都满：计时停在 0，不再放新客进街；有位置后才恢复。
      root.streetArrivalIn = 0;
      root.streetArrivalPaused = true;
      return;
    }
    root.streetArrivalPaused = false;
    const choice = options[Math.floor(nextRandom(root) * options.length)];
    const view = choice.shopId === root.currentShopId ? root : makeShopView(root, choice.shopId);
    const slotId = choice.free[Math.floor(nextRandom(root) * choice.free.length)];
    const o = view.orders[slotId];
    o.status = 'coming'; o.timer = 0; o.walk = 0; o.elapsed = 0; o.outcome = null;
    createCustomerIdentity(view, slotId);
    rollOrderForCustomer(view, slotId);
    root.events.push({ type: 'orderReturned', customer: slotId, previous: null, templateId: o.templateId, title: o.title, shopId: choice.shopId, streetArrival: true });
    if (view !== root) root.rngState = view.rngState;
    root.streetArrivalIn = rollStreetArrivalDelay(root);
  }

  /** 全部已开业店铺继续运行；当前店直接推进根状态，非当前店用独立视图推进并保留各自随机流。 */
  function update(state, dt) {
    if (state.phase !== 'playing') return state;
    if (!(dt > 0)) return state;
    if (dt > 0.25) dt = 0.25;
    state.time += dt;
    updateSingleShop(state, dt, true);
    runAssistant(state);
    for (const id of state.openedShops) {
      if (id === state.currentShopId) continue;
      const view = makeShopView(state, id);
      if (!view) continue;
      updateSingleShop(view, dt, false);
      runAssistant(view);
      // 后台助手可能完成交付/升级：把店铺状态与共享金币/玩家等级经验都写回根状态。
      for (const field of SHOP_RUNTIME_FIELDS) state.shops[id][field] = view[field];
      state.coins = view.coins; state.playerLevel = view.playerLevel; state.playerExp = view.playerExp; state.playerTotalExp = view.playerTotalExp;
      state.rngState = view.rngState;
    }
    updateStreetArrivals(state, dt);
    return state;
  }

  const Logic = {
    createState, startGame, pauseGame, resumeGame, togglePause, drainEvents,
    nextRandom, conditionMet, syncUnlocks, isProductUnlocked, isPlantUnlocked, isDecorUnlocked, isOrderTemplateUnlocked,
    getExpNeeded, getPlayerExpNeeded, getShopSlotLimit, grantExperience, grantPlayerExperience, getUnlockedPlotCount,
    getShopConfig, getShopOpenStatus, getShopList, getOpenedShopCount, switchShop, openShop, hireAssistant,
    getEligibleOrderTemplates, getFallbackOrderTemplate, chooseOrderTemplate, applyOrderTemplate, rollOrderForCustomer,
    createCustomerIdentity,
    getPlotProgress, isRipe,
    effectTotal, hasDecor, getGrowthMultiplier, getPatienceMultiplier, getRewardMultiplier,
    getHarvestBonus, getReward, getPatienceMax, getOrderRemaining,
    selectSeed, plant, harvest, interactPlot,
    getMissing, canDeliver, deliverOrder,
    isDecorPositionValid, tryPlaceDecor, removeDecor, countDecor,
    getExpandState, expandGarden, expandShop, getExpandedShopCount, getArrivalRateMultiplier, getCoinIncomeRate,
    update,
    ORDER_INDEX,
    _internal: { circleIntersectsRect, circleIntersectsCircle, DECOR_BLOCKERS }
  };

  root.GameLogic = Logic;
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
})(typeof window !== 'undefined' ? window : globalThis);

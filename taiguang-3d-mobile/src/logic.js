/* 苔光花屋 · 游戏规则（不依赖 DOM / Three.js，可在 Node 中单独测试） */
(function (root) {
  'use strict';

  const Data = root.GameData || (typeof require === 'function' ? require('./data.js') : null);
  if (!Data) throw new Error('GameData 未加载');
  const {
    PLANTS, PLANT_ORDER, CUSTOMERS, CUSTOMER_ORDER, DECOR, DECOR_ORDER,
    LAYOUT, GAME, PLOT_SPOTS, CUSTOMER_SPOTS, INTERACTION, WORLD, CUSTOMER_JOURNEY
  } = Data;

  const ORDER_INDEX = CUSTOMER_ORDER;
  const EPS = 1e-9;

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
   *  状态
   * ------------------------------------------------------------------ */
  function createState() {
    const inventory = {};
    for (const id of PLANT_ORDER) inventory[id] = 0;

    const plots = PLOT_SPOTS.map(spot => ({
      index: spot.index,
      floor: spot.floor,
      unlocked: spot.floor === 0,
      crop: null
    }));

    const orders = {};
    for (const id of ORDER_INDEX) {
      // 客人从铃兰街入口进来、走到花店、进店站定后才开始计算耐心。
      orders[id] = {
        status: 'coming',
        elapsed: 0,
        timer: CUSTOMER_JOURNEY.startDelays[id] || 0,
        outcome: null,
        walk: 0
      };
    }

    return {
      phase: 'start',
      time: 0,
      coins: GAME.startingCoins,
      selectedSeed: PLANT_ORDER[0],
      inventory,
      plots,
      orders,
      placedDecor: [],
      uid: 0,
      expanded: false,
      // 仅用于装饰摆放与“不要摆在玩家脚下”的校验，主程序每帧同步
      player: { x: WORLD.spawn.x, z: WORLD.spawn.z, floor: 0 },
      stats: {
        completed: 0, expired: 0, planted: 0, harvested: 0,
        earned: 0, decorBought: 0, emergencyGrants: 0
      },
      events: []
    };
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
    for (const item of state.placedDecor) {
      const def = DECOR[item.type];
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
    return Math.round(CUSTOMERS[customerId].baseReward * getRewardMultiplier(state));
  }
  function getPatienceMax(state, customerId) {
    return Math.round(CUSTOMERS[customerId].basePatience * getPatienceMultiplier(state));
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
    if (typeof typeOrIndex === 'number') type = PLANT_ORDER[typeOrIndex];
    if (!PLANTS[type]) return false;
    state.selectedSeed = type;
    return true;
  }

  function getPlotProgress(plot) {
    if (!plot.crop) return 0;
    const def = PLANTS[plot.crop.type];
    return clamp(plot.crop.growth / def.growTime, 0, 1);
  }
  function isRipe(plot) {
    return !!(plot.crop && plot.crop.growth >= PLANTS[plot.crop.type].growTime);
  }

  function plant(state, index) {
    const plot = state.plots[index];
    if (!plot) return { ok: false, reason: 'no_plot' };
    if (!plot.unlocked) return { ok: false, reason: 'locked' };
    if (plot.crop) return { ok: false, reason: isRipe(plot) ? 'ripe' : 'occupied' };
    const def = PLANTS[state.selectedSeed];
    if (!def) return { ok: false, reason: 'no_seed' };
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
    if (!isRipe(plot)) return { ok: false, reason: 'growing' };
    const type = plot.crop.type;
    const bonus = getHarvestBonus(state);
    plot.crop = null;
    state.inventory[type]++;
    state.coins += bonus;
    state.stats.harvested++;
    state.stats.earned += bonus;
    return { ok: true, action: 'harvest', type, bonus, index };
  }

  function interactPlot(state, index) {
    const plot = state.plots[index];
    if (!plot) return { ok: false, reason: 'no_plot' };
    if (!plot.unlocked) return { ok: false, reason: 'locked' };
    if (!plot.crop) return plant(state, index);
    if (isRipe(plot)) return harvest(state, index);
    return {
      ok: false, reason: 'growing',
      remaining: Math.max(0, PLANTS[plot.crop.type].growTime - plot.crop.growth)
    };
  }

  /* ------------------------------------------------------------------ *
   *  客人订单
   * ------------------------------------------------------------------ */
  function getMissing(state, customerId) {
    const need = CUSTOMERS[customerId].need;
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
    const def = CUSTOMERS[customerId];
    if (!o || !def) return { ok: false, reason: 'unknown' };
    if (o.status !== 'active') return { ok: false, reason: 'not_active' };
    const missing = getMissing(state, customerId);
    if (Object.keys(missing).length) return { ok: false, reason: 'missing', missing };
    for (const type of Object.keys(def.need)) state.inventory[type] -= def.need[type];
    const reward = getReward(state, customerId);
    state.coins += reward;
    state.stats.completed++;
    state.stats.earned += reward;
    o.status = 'happy';
    o.timer = GAME.orderHappyTime;
    o.elapsed = 0;
    o.outcome = 'completed';
    o.walk = 0;
    return { ok: true, action: 'deliver', reward, customerId };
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
    const def = DECOR[typeId];
    if (!def) return { ok: false, reason: 'unknown' };
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'invalid' };
    floor = floor === 1 ? 1 : 0;
    if (floor === 1 && !state.expanded) return { ok: false, reason: 'locked_floor' };
    const r = def.radius;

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
      const other = DECOR[item.type];
      if (!other) continue;
      if (circleIntersectsCircle(x, z, r, item.x, item.z, other.radius + 0.04)) {
        return { ok: false, reason: 'occupied' };
      }
    }

    const p = state.player;
    if (p && (p.floor === 1 ? 1 : 0) === floor) {
      if (circleIntersectsCircle(x, z, r, p.x, p.z, WORLD.playerRadius + 0.06)) {
        return { ok: false, reason: 'player' };
      }
    }
    return { ok: true, zone: decorZoneName(floor, x, z, r) };
  }

  function tryPlaceDecor(state, typeId, x, z, floor) {
    const def = DECOR[typeId];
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
      const def = DECOR[item.type];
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
  function getExpandState(state) {
    if (state.expanded) return { ok: false, reason: 'done', label: '已扩建 · 9 / 9 花圃' };
    if (state.placedDecor.length < 1) {
      return { ok: false, reason: 'decor', label: '先布置 1 件装饰' };
    }
    if (state.coins < GAME.expansionCost) {
      return {
        ok: false, reason: 'coins', label: '金币不足',
        need: GAME.expansionCost - state.coins
      };
    }
    return { ok: true, label: `扩建二层阳光花房 · ${GAME.expansionCost} 金` };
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
    state.events.push({ type: 'expanded' });
    return { ok: true, cost: GAME.expansionCost };
  }

  /* ------------------------------------------------------------------ *
   *  每帧更新（只在 playing 时推进）
   * ------------------------------------------------------------------ */
  function update(state, dt) {
    if (state.phase !== 'playing') return state;
    if (!(dt > 0)) return state;
    if (dt > 0.25) dt = 0.25; // 防止后台恢复/卡顿时一帧跨过太多时间

    state.time += dt;
    const speed = getGrowthMultiplier(state);

    for (const plot of state.plots) {
      if (!plot.unlocked || !plot.crop || plot.crop.type == null) continue;
      const def = PLANTS[plot.crop.type];
      if (plot.crop.growth < def.growTime) {
        plot.crop.growth = Math.min(def.growTime, plot.crop.growth + dt * speed);
      }
    }

    for (const id of ORDER_INDEX) {
      const o = state.orders[id];
      const j = CUSTOMER_JOURNEY;
      if (o.status === 'coming') {
        // 先在入口外等一小会儿（三位客人依次进街），然后从入口走进来
        if (o.timer > 0) {
          o.timer -= dt;
          if (o.timer <= 0) {
            o.timer = 0;
            state.events.push({ type: 'customerEntered', customer: id });
          }
          continue;
        }
        o.walk += j.speed * dt;
        if (o.walk >= j.enterLength[id]) {
          o.walk = j.enterLength[id];
          o.status = 'active';
          o.elapsed = 0;
          o.timer = 0;
          o.outcome = null;
          state.events.push({ type: 'orderArrived', customer: id });
        }
      } else if (o.status === 'active') {
        o.elapsed += dt;
        if (o.elapsed >= getPatienceMax(state, id)) {
          o.elapsed = 0;
          o.status = 'leaving';
          o.walk = 0;
          o.timer = 0;
          o.outcome = 'expired';
          state.stats.expired++;
          state.events.push({ type: 'orderExpired', customer: id });
        }
      } else if (o.status === 'happy') {
        // 交付成功后的开心庆祝；之后会走出花店、沿街离开
        o.timer -= dt;
        if (o.timer <= 0) {
          o.timer = 0;
          o.status = 'leaving';
          o.walk = 0;
          o.outcome = 'completed';
          state.events.push({ type: 'customerLeaving', customer: id, outcome: 'completed' });
        }
      } else if (o.status === 'leaving') {
        // 从自己的等候位置走出花店，再走到街道出口
        o.walk += j.speed * dt;
        if (o.walk >= j.exitLength[id]) {
          o.walk = j.exitLength[id];
          o.status = 'away';
          o.timer = o.outcome === 'completed' ? GAME.orderAfterHappyAway : GAME.orderAwayTime;
          state.events.push({ type: 'customerExited', customer: id, outcome: o.outcome });
        }
      } else if (o.status === 'away') {
        // 已离开铃兰街，稍后会再次从入口走进来送新的委托
        o.timer -= dt;
        if (o.timer <= 0) {
          const previous = o.outcome;
          o.status = 'coming';
          o.timer = 0;
          o.walk = 0;
          o.elapsed = 0;
          o.outcome = null;
          state.events.push({ type: 'orderReturned', customer: id, previous });
        }
      }
    }

    // 防卡死：没有金币买种子、篮子里没有花、花圃里也没有正在长的花时，街坊送来应急零钱。
    const cheapest = Math.min(...PLANT_ORDER.map(id => PLANTS[id].cost));
    if (state.coins < cheapest) {
      const hasCrop = state.plots.some(p => p.crop && p.crop.type != null);
      const hasProduce = PLANT_ORDER.some(id => state.inventory[id] > 0);
      if (!hasCrop && !hasProduce) {
        state.coins += GAME.emergencyCoins;
        state.stats.emergencyGrants++;
        state.events.push({ type: 'emergencyGrant', amount: GAME.emergencyCoins });
      }
    }
    return state;
  }

  const Logic = {
    createState, startGame, pauseGame, resumeGame, togglePause, drainEvents,
    getPlotProgress, isRipe,
    effectTotal, hasDecor, getGrowthMultiplier, getPatienceMultiplier, getRewardMultiplier,
    getHarvestBonus, getReward, getPatienceMax, getOrderRemaining,
    selectSeed, plant, harvest, interactPlot,
    getMissing, canDeliver, deliverOrder,
    isDecorPositionValid, tryPlaceDecor, removeDecor, countDecor,
    getExpandState, expandGarden,
    update,
    ORDER_INDEX,
    _internal: { circleIntersectsRect, circleIntersectsCircle, DECOR_BLOCKERS }
  };

  root.GameLogic = Logic;
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
})(typeof window !== 'undefined' ? window : globalThis);

/* 苔光花屋 · 第一人称行走的纯规则层（不依赖 DOM / Three.js）
 * 负责：街道/花店/楼梯/二层的可行走范围、与花圃/客人/收银台的碰撞、楼梯高度。
 */
(function (root) {
  'use strict';

  const Data = root.GameData || (typeof require === 'function' ? require('./data.js') : null);
  if (!Data) throw new Error('GameData 未加载');
  const { WORLD, SHOP, BOUNDS, LAYOUT, PLOT_SPOTS, CUSTOMER_SPOTS, INTERACTION, PLOT_SIZE } = Data;

  const R = WORLD.playerRadius;
  const H = SHOP.floorHeight;
  const STAIR = SHOP.stair;
  const EPS = 1e-9;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function inRect(b, x, z) {
    return x >= b.xMin - EPS && x <= b.xMax + EPS && z >= b.zMin - EPS && z <= b.zMax + EPS;
  }
  function circleIntersectsRect(cx, cz, r, b) {
    const nx = Math.max(b.xMin, Math.min(cx, b.xMax));
    const nz = Math.max(b.zMin, Math.min(cz, b.zMax));
    const dx = cx - nx, dz = cz - nz;
    return dx * dx + dz * dz < r * r - EPS;
  }

  const halfW = PLOT_SIZE.width / 2;
  const halfD = PLOT_SIZE.depth / 2;

  const GROUND_RECTS = [];
  const UPPER_RECTS = [];
  for (const spot of PLOT_SPOTS) {
    const rect = {
      xMin: spot.x - halfW, xMax: spot.x + halfW,
      zMin: spot.z - halfD, zMax: spot.z + halfD
    };
    if (spot.floor === 0) GROUND_RECTS.push(rect);
    else UPPER_RECTS.push(rect);
  }
  GROUND_RECTS.push({ ...LAYOUT.counter });
  const GROUND_CIRCLES = Object.values(CUSTOMER_SPOTS).map(s => ({
    x: s.x, z: s.z, r: INTERACTION.customerRadius
  }));

  function isStreet(x, z) { return inRect(BOUNDS.street, x, z); }
  function isDoor(x, z) { return inRect(BOUNDS.door, x, z); }
  function isGroundRoom(x, z) { return inRect(BOUNDS.ground, x, z); }
  function isGroundRegion(x, z) { return isStreet(x, z) || isDoor(x, z) || isGroundRoom(x, z); }
  function isUpperMain(x, z) { return inRect(BOUNDS.upperMain, x, z); }
  function isUpperLanding(x, z) { return inRect(BOUNDS.upperLanding, x, z); }
  function isUpperCenter(x, z) { return isUpperMain(x, z) || isUpperLanding(x, z); }
  function isStairWalk(state, x, z) { return !!state.expanded && inRect(BOUNDS.stairWalk, x, z); }

  function stairHeight(state, z) {
    if (!state.expanded) return 0;
    const t = clamp((STAIR.zBottom - z) / (STAIR.zBottom - STAIR.zTop), 0, 1);
    return H * t;
  }

  function hitsGroundBlockers(state, x, z) {
    for (const rect of GROUND_RECTS) if (circleIntersectsRect(x, z, R, rect)) return true;
    for (const c of GROUND_CIRCLES) {
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < (R + c.r) * (R + c.r) - EPS) return true;
    }
    // 未扩建时楼梯整个是不可进入的杂物区；扩建后侧面由栏杆挡住，只能从底部/顶部上下。
    if (!state.expanded) {
      if (circleIntersectsRect(x, z, R, LAYOUT.stairsCollider)) return true;
    } else if (circleIntersectsRect(x, z, R, LAYOUT.railCollider)) {
      return true;
    }
    return false;
  }

  function hitsUpperBlockers(x, z) {
    for (const rect of UPPER_RECTS) if (circleIntersectsRect(x, z, R, rect)) return true;
    return false;
  }

  function configuredGroundAllowed(shopId, nx, nz, expanded) {
    // 烘焙店与四家新店都使用各自配置的房间/门洞/工位/柜台/客人站位碰撞。
    const cfg = Data.SHOPS[shopId];
    if (!cfg) return false;
    const inRoom = inRect(cfg.room, nx, nz) || (!!expanded && !!cfg.expansionRoom && inRect(cfg.expansionRoom, nx, nz));
    if (!(isStreet(nx, nz) || inRect(cfg.doorRect, nx, nz) || inRoom)) return false;
    for (const spot of cfg.plotSpots) {
      if (circleIntersectsRect(nx, nz, R, { xMin: spot.x - 0.36, xMax: spot.x + 0.36, zMin: spot.z - 0.33, zMax: spot.z + 0.33 })) return false;
    }
    const c = cfg.counterRect;
    if (circleIntersectsRect(nx, nz, R, { xMin: c.xMin - 0.03, xMax: c.xMax + 0.03, zMin: c.zMin - 0.03, zMax: c.zMax + 0.03 })) return false;
    for (const s of Object.values(cfg.customerSpots)) {
      const dx = nx - s.x, dz = nz - s.z;
      if (dx * dx + dz * dz < (R + INTERACTION.customerRadius) * (R + INTERACTION.customerRadius) - EPS) return false;
    }
    return true;
  }

  function flowerGroundAllowed(state, nx, nz) {
    if (!(isStreet(nx, nz) || isDoor(nx, nz) || isGroundRoom(nx, nz))) return false;
    const flowerState = state.currentShopId === 'flower' ? state : { expanded: !!(state.shops && state.shops.flower && state.shops.flower.expanded) };
    return !hitsGroundBlockers(flowerState, nx, nz);
  }

  /** 从当前位置移动到 (nx,nz) 是否允许（按当前脚底高度判断所在层）。 */
  function canMove(state, p, nx, nz) {
    const opened = state && state.openedShops ? state.openedShops : [];
    if ((p.y || 0) < 0.45 && opened.length > 1 && state.currentShopId !== 'flower') {
      for (const shopId of opened) {
        const sd = shopId === state.currentShopId ? state : (state.shops && state.shops[shopId]);
        if (shopId === 'flower' ? flowerGroundAllowed(state, nx, nz) : configuredGroundAllowed(shopId, nx, nz, !!(sd && sd.expanded))) return true;
      }
      return false;
    }
    if ((p.y || 0) < 0.45 && opened.length > 1 && state.currentShopId === 'flower') {
      // 花店内仍走下方原楼梯/花圃规则；街上可走进任何已开业的新店/面包店。
      for (const shopId of opened) {
        if (shopId === 'flower') continue;
        const sd = shopId === state.currentShopId ? state : (state.shops && state.shops[shopId]);
        if (configuredGroundAllowed(shopId, nx, nz, !!(sd && sd.expanded))) return true;
      }
    }
    if ((p.y || 0) >= 0.45 && state.currentShopId !== 'flower') return false;
    if (state && state.currentShopId && state.currentShopId !== 'flower' && state.currentShopId !== 'bakery' && opened.length <= 1) {
      return configuredGroundAllowed(state.currentShopId, nx, nz, !!state.expanded);
    }
    const curY = p.y || 0;
    const curStair = isStairWalk(state, p.x, p.z);
    const nextStair = isStairWalk(state, nx, nz);

    if (nextStair) {
      if (curStair) return true;
      if (curY >= 0.45) return true; // 从二层平台走进楼梯口
      // 从一层只能从楼梯底端（南侧）踏入
      return p.z > STAIR.zBottom + 0.02 && nz < p.z - 0.0001;
    }

    if (curY >= 0.45) {
      // 二层/楼梯上方：只能在二层可站立区域，且不能穿过二层花圃
      if (!isUpperCenter(nx, nz)) return false;
      if (hitsUpperBlockers(nx, nz)) return false;
      return true;
    }

    // 一层 / 街道
    if (!isGroundRegion(nx, nz)) return false;
    if (hitsGroundBlockers(state, nx, nz)) return false;
    return true;
  }

  function targetHeight(state, x, z, curY) {
    if (state && state.currentShopId && state.currentShopId !== 'flower') return 0;
    if (isStairWalk(state, x, z)) return stairHeight(state, z);
    if ((curY || 0) >= 0.45) return H;
    return 0;
  }

  /**
   * 以 (dx,dz) 的位移移动一帧（dx/dz 已含速度与 dt，单位米）。
   * 采用分轴碰撞，成功返回 true 并更新 p.x,p.z,p.y。
   */
  function step(state, p, dx, dz) {
    let moved = false;
    if (dx !== 0) {
      const nx = p.x + dx;
      if (canMove(state, p, nx, p.z)) { p.x = nx; moved = true; }
    }
    if (dz !== 0) {
      const nz = p.z + dz;
      if (canMove(state, p, p.x, nz)) { p.z = nz; moved = true; }
    }
    p.y = targetHeight(state, p.x, p.z, p.y);
    return moved;
  }

  /** 依据 yaw + 输入得到世界位移。yaw 与 Three 的 rotation.y 一致：yaw=0 看向 -z。 */
  function displacement(yaw, forward, strafe, speed, dt) {
    let len = Math.hypot(forward, strafe);
    if (len < 1e-6) return { dx: 0, dz: 0 };
    const f = forward / len, s = strafe / len;
    // forward = (-sin(yaw), -cos(yaw))；right = (cos(yaw), -sin(yaw))
    const dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) * speed * dt;
    const dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) * speed * dt;
    return { dx, dz };
  }

  function createPlayer() {
    return {
      x: WORLD.spawn.x, z: WORLD.spawn.z, y: 0,
      yaw: WORLD.spawn.yaw, pitch: WORLD.spawn.pitch,
      walkPhase: 0, bob: 0
    };
  }

  const Physics = {
    createPlayer, step, canMove, displacement, targetHeight,
    isStreet, isDoor, isGroundRoom, isGroundRegion, isUpperCenter,
    isStairWalk, stairHeight, hitsGroundBlockers, hitsUpperBlockers,
    R, H, STAIR
  };

  root.GamePhysics = Physics;
  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
})(typeof window !== 'undefined' ? window : globalThis);

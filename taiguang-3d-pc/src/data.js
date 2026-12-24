/* 苔光花屋 · 静态数据 / 世界坐标 / 平衡数值
 * 传统脚本（非 ES Module），可直接双击 index.html 离线运行；Node 中也可 require。
 * 这一版的设定经用户确认（见 README「已确认的设定」）。
 */
(function (root) {
  'use strict';

  const GAME = {
    title: '苔光花屋',
    streetName: '铃兰街',
    shopName: '苔光花屋',
    startingCoins: 40,
    expansionCost: 120,
    orderAwayTime: 4.5,
    orderHappyTime: 1.9,
    orderAfterHappyAway: 1.3,
    emergencyCoins: 5,
    refundRate: 0.5
  };

  /* ---------------------------- 5 种花 ---------------------------- */
  const PLANT_ORDER = ['daisy', 'mint', 'sunflower', 'tulip', 'rose'];
  const PLANTS = {
    daisy: {
      id: 'daisy', name: '小雏菊', cost: 3, growTime: 6, emoji: '🌼',
      color: '#fff6dc', accent: '#ffd15c', stem: '#7bbf73',
      desc: '圆乎乎的小雏菊，新手也能轻松养好'
    },
    mint: {
      id: 'mint', name: '薄荷', cost: 4, growTime: 9, emoji: '🌿',
      color: '#8bd6a5', accent: '#c7b2ff', stem: '#5baf7e',
      desc: '清凉的香气，茶师茯苓的挚爱'
    },
    sunflower: {
      id: 'sunflower', name: '向日葵', cost: 5, growTime: 12, emoji: '🌻',
      color: '#ffd54f', accent: '#8d5a3c', stem: '#6cb35f',
      desc: '金灿灿的大花盘，像把太阳搬进花房'
    },
    tulip: {
      id: 'tulip', name: '郁金香', cost: 8, growTime: 16, emoji: '🌷',
      color: '#ff9ab5', accent: '#ff6f91', stem: '#72b86c',
      desc: '娇艳的杯状花，画家的灵感来源'
    },
    rose: {
      id: 'rose', name: '玫瑰', cost: 11, growTime: 24, emoji: '🌹',
      color: '#ff7796', accent: '#d94d77', stem: '#5ba56a',
      desc: '层层叠叠的玫瑰，要耐心等它慢慢盛开'
    }
  };

  /* --------------------------- 3 位客人 --------------------------- */
  const CUSTOMER_ORDER = ['painter', 'baker', 'tea'];
  const CUSTOMERS = {
    painter: {
      id: 'painter', name: '阿蕨', role: '小兔画家', species: 'rabbit', emoji: '🐰',
      title: '晨光写生', need: { daisy: 2, tulip: 1 },
      baseReward: 56, basePatience: 135,
      color: '#8ed8cf', accent: '#ffd9a0',
      quote: '想把铃兰街的晨光，画进带着花香的水彩里。'
    },
    baker: {
      id: 'baker', name: '麦穗', role: '柴犬面包师', species: 'dog', emoji: '🐶',
      title: '田园花篮', need: { sunflower: 2, rose: 1 },
      baseReward: 96, basePatience: 170,
      color: '#ffd18a', accent: '#e8a35e',
      quote: '刚出炉的田园面包，想配一篮暖洋洋的花。'
    },
    tea: {
      id: 'tea', name: '茯苓', role: '小猫茶师', species: 'cat', emoji: '🐱',
      title: '薄荷下午茶', need: { mint: 2, daisy: 1 },
      baseReward: 46, basePatience: 120,
      color: '#b8e3c7', accent: '#8dbb9c',
      quote: '一壶薄荷茶，再配一朵小雏菊，就是完美的下午。'
    }
  };

  /* ------------------------ 10 件可摆放装饰 ------------------------ */
  const DECOR_ORDER = [
    'daisyPot', 'steppingStone', 'fence', 'stool', 'beePatch',
    'canShelf', 'scarecrow', 'fireflyLamp', 'birdBath', 'windChime'
  ];
  const DECOR = {
    daisyPot: {
      id: 'daisyPot', name: '雏菊盆栽', price: 18, radius: 0.22, emoji: '🌼',
      effect: null, effectText: '纯装饰 · 添一抹亮色', desc: '一小盆奶呼呼的雏菊'
    },
    steppingStone: {
      id: 'steppingStone', name: '青石小径', price: 12, radius: 0.34, emoji: '🪨',
      effect: null, effectText: '纯装饰 · 铺一路风景', desc: '三块圆润的青石踏步'
    },
    fence: {
      id: 'fence', name: '木栅栏', price: 16, radius: 0.38, emoji: '🪵',
      effect: null, effectText: '纯装饰 · 围起小天地', desc: '奶油色的小木栅栏'
    },
    stool: {
      id: 'stool', name: '小木凳', price: 26, radius: 0.22, emoji: '🪑',
      effect: { type: 'patience', value: 0.20 }, effectText: '客人耐心 +20%',
      desc: '坐下歇歇脚的小木凳'
    },
    beePatch: {
      id: 'beePatch', name: '蜜源花丛', price: 32, radius: 0.31, emoji: '🐝',
      effect: { type: 'harvest', value: 1 }, effectText: '每次收获额外 +1 金',
      desc: '蜜蜂最爱的小花丛'
    },
    canShelf: {
      id: 'canShelf', name: '浇水壶架', price: 40, radius: 0.23, emoji: '🪣',
      effect: { type: 'growth', value: 0.10 }, effectText: '花卉生长速度 +10%',
      desc: '摆着薄荷色浇水壶的木架'
    },
    scarecrow: {
      id: 'scarecrow', name: '稻草人', price: 44, radius: 0.22, emoji: '🌾',
      effect: { type: 'reward', value: 0.10 }, effectText: '订单奖励 +10%',
      desc: '戴草帽、穿格子衫的迷你稻草人'
    },
    fireflyLamp: {
      id: 'fireflyLamp', name: '萤火灯', price: 48, radius: 0.18, emoji: '🏮',
      effect: { type: 'growth', value: 0.15 }, effectText: '花卉生长速度 +15%',
      desc: '一盏会发出暖光的玻璃小灯'
    },
    birdBath: {
      id: 'birdBath', name: '鸟浴盆', price: 56, radius: 0.27, emoji: '🐦',
      effect: { type: 'patience', value: 0.25 }, effectText: '客人耐心 +25%',
      desc: '小鸟也会来喝水的浅石盆'
    },
    windChime: {
      id: 'windChime', name: '风铃', price: 60, radius: 0.20, emoji: '🎐',
      effect: { type: 'reward', value: 0.15 }, effectText: '订单奖励 +15%',
      desc: '风一吹就叮当作响的贝壳风铃'
    }
  };

  /* ------------------------ 3D 世界与花店布局 ------------------------ */
  const WORLD = {
    eyeHeight: 1.62,
    playerRadius: 0.26,
    walkSpeed: 2.85,
    streetHalfWidth: 3.90,
    streetMinZ: -15.0,
    streetMaxZ: 15.0,
    spawn: { x: 0, z: 14.0, yaw: 0, pitch: -0.025 }
  };

  const SHOP = {
    x0: 4.40, x1: 11.80, z0: -3.62, z1: 3.62,
    wall: 0.18,
    floorHeight: 3.15,
    sunroomHeight: 6.25,
    door: { halfWidth: 0.95, height: 2.62, z: 0 },
    stair: {
      xMin: 10.42, xMax: 11.57,
      zBottom: 1.80, zTop: -2.20,
      height: 3.15, steps: 15
    }
  };

  /* 可行走/碰撞边界：均为玩家中心点（已含半径余量）的可行范围 */
  const BOUNDS = {
    street: { xMin: -3.90, xMax: 3.90, zMin: -15.0, zMax: 15.0 },
    door: { xMin: 3.45, xMax: 5.15, zMin: -0.68, zMax: 0.68 },
    ground: { xMin: 4.84, xMax: 11.30, zMin: -3.18, zMax: 3.18 },
    upperMain: { xMin: 4.84, xMax: 10.08, zMin: -3.18, zMax: 3.18 },
    upperLanding: { xMin: 4.84, xMax: 11.30, zMin: -3.18, zMax: -2.16 },
    stairWalk: { xMin: 10.76, xMax: 11.31, zMin: -2.24, zMax: 1.84 }
  };

  const PLOT_SPOTS = [
    { index: 0, floor: 0, x: 5.58, z: 1.22 },
    { index: 1, floor: 0, x: 6.64, z: 1.22 },
    { index: 2, floor: 0, x: 7.70, z: 1.22 },
    { index: 3, floor: 0, x: 5.58, z: 2.28 },
    { index: 4, floor: 0, x: 6.64, z: 2.28 },
    { index: 5, floor: 0, x: 7.70, z: 2.28 },
    { index: 6, floor: 1, x: 5.55, z: 0.55 },
    { index: 7, floor: 1, x: 6.77, z: 0.55 },
    { index: 8, floor: 1, x: 7.99, z: 0.55 }
  ];
  const PLOT_SIZE = { width: 0.74, depth: 0.74, height: 0.34 };

  const CUSTOMER_SPOTS = {
    painter: { x: 5.62, z: -2.62 },
    baker: { x: 7.28, z: -2.62 },
    tea: { x: 8.94, z: -2.62 }
  };

  /* ---------------------- 客人步行路线（从入口到花店，再离开） ----------------------
   * 客人的逻辑旅程：
   *   入口外 → 沿铃兰街走向苔光花屋 → 从店门进入 → 走到自己的等候位置 → 等待/被交付 → 走出店门 → 从出口离开。
   * 路线用世界坐标的折线路径表示（单位：米），逻辑层只使用长度，渲染层按 walk 进度插值。
   */
  function buildCustomerJourney() {
    const enterLanes = { painter: -1.05, baker: 0.0, tea: 1.05 };
    const exitLanes = { painter: 0.75, baker: 0.0, tea: -0.75 };
    const enter = {}, exit = {}, enterLength = {}, exitLength = {};
    function polylineLength(points) {
      let total = 0;
      for (let i = 1; i < points.length; i++) {
        total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      }
      return total;
    }
    for (const id of CUSTOMER_ORDER) {
      const s = CUSTOMER_SPOTS[id];
      const lane = enterLanes[id];
      enter[id] = [
        { x: lane, z: 17.35 },       // 入口拱门外（南端）
        { x: lane, z: 10.50 },
        { x: lane * 0.55 + 0.85, z: 4.40 },
        { x: 2.55, z: 1.65 },         // 看到花店，走向门口
        { x: 3.85, z: 0.35 },
        { x: 4.95, z: 0.09 },         // 穿过敞开的店门
        { x: s.x, z: 0.08 },          // 沿中央走道走到自己的列
        { x: s.x, z: s.z }            // 站到自己的等候位置
      ];
      const exLane = exitLanes[id];
      exit[id] = [
        { x: s.x, z: s.z },
        { x: s.x, z: 0.08 },
        { x: 4.95, z: 0.09 },
        { x: 3.88, z: 0.34 },         // 走出店门回到街道
        { x: 2.45, z: -1.25 },
        { x: exLane, z: -4.40 },
        { x: exLane, z: -10.50 },
        { x: exLane, z: -16.90 }      // 穿过出口拱门（北端）离开
      ];
      enterLength[id] = polylineLength(enter[id]);
      exitLength[id] = polylineLength(exit[id]);
    }
    return {
      speed: 1.80,                    // 走路速度（米 / 秒）
      stepCycle: 4.7,                 // 步态节奏：每米前进多少弧度
      startDelays: { painter: 0.0, baker: 0.9, tea: 1.8 }, // 依次从入口进来
      entranceZ: 17.35, exitZ: -16.90,
      enter, exit, enterLength, exitLength
    };
  }
  const CUSTOMER_JOURNEY = buildCustomerJourney();

  const INTERACTION = {
    plotReach: 2.60,
    customerReach: 2.40,
    customerRadius: 0.33,
    expanderReach: 4.30
  };

  const LAYOUT = {
    shop: SHOP,
    bounds: BOUNDS,
    plots: PLOT_SPOTS,
    plotSize: PLOT_SIZE,
    customers: CUSTOMER_SPOTS,
    counter: { xMin: 7.90, xMax: 10.10, zMin: 2.80, zMax: 3.44, height: 0.96 },
    stairsCollider: { xMin: 10.30, xMax: 11.70, zMin: -2.36, zMax: 2.04 },
    railCollider: { xMin: 10.33, xMax: 10.49, zMin: -2.08, zMax: 1.84 },
    expansionBoard: { x: 9.00, y: 1.78, z: 3.42 },
    decor: {
      snap: 0.25,
      outdoor: { xMin: 2.95, xMax: 4.36, zMin: -3.42, zMax: 3.42 },
      indoor: { xMin: 4.72, xMax: 10.28, zMin: -3.32, zMax: 3.32 },
      upper: { xMin: 4.82, xMax: 10.00, zMin: -1.62, zMax: 3.14 },
      doorClearZ: 1.16,
      upperClear: { xMin: 9.05, xMax: 11.7, zMin: -3.4, zMax: -1.50 }
    }
  };

  /* ---------------------------- 全局入口 ---------------------------- */
  const Data = {
    GAME, WORLD, SHOP, BOUNDS, LAYOUT, INTERACTION, PLOT_SIZE,
    CUSTOMER_JOURNEY,
    PLANT_ORDER, PLANTS,
    CUSTOMER_ORDER, CUSTOMERS,
    DECOR_ORDER, DECOR,
    PLOT_SPOTS, CUSTOMER_SPOTS
  };

  root.GameData = Data;
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
})(typeof window !== 'undefined' ? window : globalThis);

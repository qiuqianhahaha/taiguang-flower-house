/* 苔光花屋 · 静态数据 / 世界坐标 / 平衡数值
 * 传统脚本（非 ES Module），可直接双击 index.html 离线运行；Node 中也可 require。
 * 这一版的设定经用户确认（见 README「已确认的设定」）。
 */
(function (root) {
  'use strict';

  const LEVEL_THRESHOLDS = [4, 6, 10, 12, 16, 20, 26, 32, 40];
  const MAX_LEVEL = LEVEL_THRESHOLDS.length + 1;
  const RARITY_ORDER = ['common', 'rare', 'epic', 'treasure'];
  // 累计经验：每个需求单位按它所属花种的稀有度累加（数量 × 该花种经验）。
  const RARITY = {
    common: { id: 'common', name: '普通', exp: 1, color: '#7fa298' },
    rare: { id: 'rare', name: '稀有', exp: 2, color: '#5b91bd' },
    epic: { id: 'epic', name: '罕见', exp: 3, color: '#9a72c9' },
    treasure: { id: 'treasure', name: '珍藏', exp: 6, color: '#d79a37' }
  };
  const ORDER_BALANCE = {
    reward: { materialCost: 3.4, maxGrowTime: 0.9, quantity: 4 },
    patience: { base: 35, materialCost: 1.2, maxGrowTime: 2.5, quantity: 16 }
  };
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
    refundRate: 0.5,
    maxLevel: MAX_LEVEL,
    levelThresholds: LEVEL_THRESHOLDS
  };
  // 所有解锁条件都在数据配置里；逻辑层只读取 condition.type / level。
  function unlockAt(level) {
    return { type: 'level', level, text: level <= 1 ? 'Lv.1 初始开放' : `Lv.${level} 解锁` };
  }

  /* ---------------------------- 5 种花 ---------------------------- */
  const PLANT_ORDER = ['daisy', 'mint', 'sunflower', 'tulip', 'rose'];
  const PLANTS = {
    daisy: {
      id: 'daisy', name: '小雏菊', cost: 3, growTime: 6, emoji: '🌼',
      color: '#fff6dc', accent: '#ffd15c', stem: '#7bbf73',
      rarity: 'common', unlock: unlockAt(1),
      desc: '圆乎乎的小雏菊，新手也能轻松养好'
    },
    mint: {
      id: 'mint', name: '薄荷', cost: 4, growTime: 9, emoji: '🌿',
      color: '#8bd6a5', accent: '#c7b2ff', stem: '#5baf7e',
      rarity: 'common', unlock: unlockAt(1),
      desc: '清凉的香气，是茶师们的心头好'
    },
    sunflower: {
      id: 'sunflower', name: '向日葵', cost: 5, growTime: 12, emoji: '🌻',
      color: '#ffd54f', accent: '#8d5a3c', stem: '#6cb35f',
      rarity: 'rare', unlock: unlockAt(2),
      desc: '金灿灿的大花盘，像把太阳搬进花房'
    },
    tulip: {
      id: 'tulip', name: '郁金香', cost: 8, growTime: 16, emoji: '🌷',
      color: '#ff9ab5', accent: '#ff6f91', stem: '#72b86c',
      rarity: 'epic', unlock: unlockAt(4),
      desc: '娇艳的杯状花，画家的灵感来源'
    },
    rose: {
      id: 'rose', name: '玫瑰', cost: 11, growTime: 24, emoji: '🌹',
      color: '#ff7796', accent: '#d94d77', stem: '#5ba56a',
      rarity: 'treasure', unlock: unlockAt(7),
      desc: '层层叠叠的玫瑰，要耐心等它慢慢盛开'
    }
  };

  /* --------------------------- 3 类客人职业模板 --------------------------- */
  const CUSTOMER_ORDER = ['painter', 'baker', 'tea'];
  const CUSTOMERS = {
    painter: {
      id: 'painter', role: '小兔画家', species: 'rabbit', emoji: '🐰',
      color: '#8ed8cf', accent: '#ffd9a0',
      colorSlots: ['top', 'topDark', 'apron', 'apronDetail', 'hat', 'hatDark', 'accent'],
      quote: '想把铃兰街的好风景，画进带着花香的水彩里。'
    },
    baker: {
      id: 'baker', role: '柴犬面包师', species: 'dog', emoji: '🐶',
      color: '#ffd18a', accent: '#e8a35e',
      colorSlots: ['top', 'topDark', 'hat', 'hatDark', 'accent'],
      quote: '刚出炉的田园面包，想配一篮暖洋洋的花。'
    },
    tea: {
      id: 'tea', role: '小猫茶师', species: 'cat', emoji: '🐱',
      color: '#b8e3c7', accent: '#8dbb9c',
      colorSlots: ['top', 'topDark', 'apron', 'apronDetail', 'hat', 'hatDark', 'accent'],
      quote: '一壶薄荷茶，再配一朵小雏菊，就是完美的下午。'
    }
  };

  /* --------------------- 客人随机身份：姓名库 / 配色库 --------------------- */
  const CUSTOMER_SURNAMES = [
    '林', '桃', '苏', '云', '茶', '栗', '糖', '白', '叶', '禾',
    '星', '杏', '桂', '松', '梅', '鹿', '花', '月', '竹', '柳',
    '橘', '蓝', '麦', '莓', '柿', '樱', '柚', '枫', '榆', '荷'
  ];
  const CUSTOMER_GIVEN_NAMES = [
    '小满', '团子', '栗子', '豆包', '米糕', '茶茶', '包子', '桃酥',
    '奶糖', '云朵', '布丁', '米粒', '小葵', '阿福', '麻薯', '汤圆',
    '杏仁', '小豆', '豆沙', '芋泥', '青团', '花卷', '麦芽', '芽芽',
    '小柚', '糯米', '豆乳', '小橘', '蜂蜜', '饼干', '果酱', '小铃'
  ];
  // 只替换这些协调色板里的指定色块，不随机动物本身的毛色、眼睛与五官颜色。
  const CUSTOMER_PALETTES = [
    { id: 'mintCream', name: '薄荷奶油', top: '#74bfb6', topDark: '#549e96', apron: '#fff5e6', apronDetail: '#ffe0b5', hat: '#ec8ca3', hatDark: '#c96880', accent: '#ffd374' },
    { id: 'peachMilk', name: '蜜桃牛奶', top: '#f2a487', topDark: '#d98266', apron: '#fff4e5', apronDetail: '#ffd8b8', hat: '#f6b3c8', hatDark: '#da7f9b', accent: '#ffe08a' },
    { id: 'lavenderHoney', name: '薰衣草蜂蜜', top: '#a997df', topDark: '#8773c2', apron: '#fff6e8', apronDetail: '#f3dcc2', hat: '#ffd06b', hatDark: '#dbaa4e', accent: '#ffe58d' },
    { id: 'skyButter', name: '晴空黄油', top: '#75b7d5', topDark: '#5595b2', apron: '#fff7e7', apronDetail: '#ffe1ad', hat: '#f6c35a', hatDark: '#cfa348', accent: '#ffb1c4' },
    { id: 'sageRose', name: '鼠尾草玫瑰', top: '#8fc8a0', topDark: '#6aa17c', apron: '#fff3e3', apronDetail: '#efd9be', hat: '#f2a6b7', hatDark: '#d47f96', accent: '#f4d873' },
    { id: 'berryCream', name: '莓果奶油', top: '#d686a7', topDark: '#ac5f81', apron: '#fff8f0', apronDetail: '#f3dccd', hat: '#8fd8c7', hatDark: '#64b2a2', accent: '#ffe494' },
    { id: 'cocoaButter', name: '可可黄油', top: '#bd8d69', topDark: '#986d4e', apron: '#fff4de', apronDetail: '#f2d9ad', hat: '#ffd16e', hatDark: '#daa74a', accent: '#84caba' },
    { id: 'cloudBlue', name: '云朵蓝', top: '#8cadd8', topDark: '#6e8bb9', apron: '#fff7ef', apronDetail: '#dfe7f4', hat: '#f4bfd0', hatDark: '#d58ea4', accent: '#f8d975' },
    { id: 'cherrySoda', name: '樱桃汽水', top: '#e28192', topDark: '#bb5d70', apron: '#fff3e4', apronDetail: '#ffd1b7', hat: '#9ed8cc', hatDark: '#70afa5', accent: '#ffe27f' },
    { id: 'matchaApricot', name: '抹茶杏子', top: '#98bd76', topDark: '#749758', apron: '#fff6e6', apronDetail: '#f0d9b0', hat: '#f3b486', hatDark: '#d68a5c', accent: '#ffd86b' },
    { id: 'lemonLilac', name: '柠檬丁香', top: '#e3c55f', topDark: '#b99d45', apron: '#fff9ee', apronDetail: '#f1dfc3', hat: '#c5a8e8', hatDark: '#9f82c4', accent: '#ffa0b7' },
    { id: 'rosewoodMint', name: '玫瑰木薄荷', top: '#b98b9e', topDark: '#936a7f', apron: '#f9f5e7', apronDetail: '#ead9c3', hat: '#92d3bd', hatDark: '#69ad98', accent: '#ffd676' }
  ];
  const DEFAULT_CUSTOMER_PALETTE_ID = CUSTOMER_PALETTES[0].id;

  /* --------------------------- 随机订单模板 ---------------------------
   * 每张模板包含：适用客人、标题、所需花种及数量、奖励/耐心（由材料 / 最大生长时间 /
   * 数量算出的基础值，少数旧版经典订单保留原值）、等级解锁条件、权重与稀有度。
   * 点单经验不按整单稀有度给，而是把每个需求单位的花种稀有度经验累加：
   *   小雏菊/薄荷（普通）1、向日葵（稀有）2、郁金香（罕见）3、玫瑰（珍藏）6。
   */
  const ORDER_SOURCE = [
    { id: 'painter_dew_daisy', customerId: 'painter', title: '露珠小雏菊', need: { daisy: 2 }, unlockLevel: 1, weight: 50, fallback: true },
    { id: 'painter_mint_sketch', customerId: 'painter', title: '薄荷色线稿', need: { mint: 2, daisy: 1 }, unlockLevel: 1, weight: 42 },
    { id: 'painter_sunny_sketch', customerId: 'painter', title: '向日葵速写', need: { sunflower: 1, daisy: 1 }, unlockLevel: 2, weight: 38 },
    { id: 'painter_sunflower_field', customerId: 'painter', title: '阳光花田', need: { sunflower: 2, mint: 1 }, unlockLevel: 3, weight: 30 },
    { id: 'painter_dawn', customerId: 'painter', title: '晨光写生', need: { daisy: 2, tulip: 1 }, unlockLevel: 4, weight: 36, reward: 56, patience: 135, classic: true },
    { id: 'painter_gold_table', customerId: 'painter', title: '金色桌布', need: { sunflower: 1, tulip: 1, daisy: 1 }, unlockLevel: 6, weight: 26 },
    { id: 'painter_rose_study', customerId: 'painter', title: '玫瑰写生', need: { rose: 1, daisy: 2 }, unlockLevel: 7, weight: 28 },
    { id: 'painter_sunset_bouquet', customerId: 'painter', title: '晚霞花束', need: { tulip: 1, rose: 1 }, unlockLevel: 8, weight: 22 },
    { id: 'painter_masterpiece', customerId: 'painter', title: '春日大作', need: { rose: 1, tulip: 1, sunflower: 1, mint: 1 }, unlockLevel: 10, weight: 16 },

    { id: 'baker_butter_daisy', customerId: 'baker', title: '黄油雏菊饼', need: { daisy: 2 }, unlockLevel: 1, weight: 50, fallback: true },
    { id: 'baker_mint_scone', customerId: 'baker', title: '薄荷司康', need: { mint: 2, daisy: 1 }, unlockLevel: 1, weight: 40 },
    { id: 'baker_sunflower_bread', customerId: 'baker', title: '葵花籽面包', need: { sunflower: 2, daisy: 1 }, unlockLevel: 2, weight: 34 },
    { id: 'baker_tulip_tart', customerId: 'baker', title: '郁金香果挞', need: { tulip: 1, daisy: 1, mint: 1 }, unlockLevel: 4, weight: 32 },
    { id: 'baker_tea_bread', customerId: 'baker', title: '花茶面包篮', need: { sunflower: 1, tulip: 1, mint: 1 }, unlockLevel: 5, weight: 26 },
    { id: 'baker_honey_braid', customerId: 'baker', title: '蜂蜜麦香环', need: { sunflower: 2, tulip: 1 }, unlockLevel: 6, weight: 24 },
    { id: 'baker_classic_basket', customerId: 'baker', title: '田园花篮', need: { sunflower: 2, rose: 1 }, unlockLevel: 7, weight: 34, reward: 96, patience: 170, classic: true },
    { id: 'baker_rose_bun', customerId: 'baker', title: '玫瑰果酱卷', need: { rose: 1, daisy: 1 }, unlockLevel: 8, weight: 24 },
    { id: 'baker_grand_feast', customerId: 'baker', title: '铃兰街大餐篮', need: { rose: 2, sunflower: 2 }, unlockLevel: 9, weight: 16 },

    { id: 'tea_classic_afternoon', customerId: 'tea', title: '薄荷下午茶', need: { mint: 2, daisy: 1 }, unlockLevel: 1, weight: 50, reward: 46, patience: 120, fallback: true, classic: true },
    { id: 'tea_daisy_brew', customerId: 'tea', title: '雏菊蜜茶', need: { daisy: 2, mint: 1 }, unlockLevel: 1, weight: 42 },
    { id: 'tea_mint_brew', customerId: 'tea', title: '清露薄荷茶', need: { mint: 4 }, unlockLevel: 1, weight: 34 },
    { id: 'tea_sunflower_nectar', customerId: 'tea', title: '向日葵蜜露', need: { sunflower: 1, mint: 1 }, unlockLevel: 2, weight: 36 },
    { id: 'tea_sun_sugar', customerId: 'tea', title: '葵花糖茶', need: { sunflower: 2, tulip: 1 }, unlockLevel: 4, weight: 28 },
    { id: 'tea_tulip_blend', customerId: 'tea', title: '郁金香花信茶', need: { tulip: 1, daisy: 1 }, unlockLevel: 5, weight: 30 },
    { id: 'tea_rose_brew', customerId: 'tea', title: '玫瑰蜜酿', need: { rose: 1, mint: 1 }, unlockLevel: 7, weight: 30 },
    { id: 'tea_full_bloom', customerId: 'tea', title: '花朝茶席', need: { rose: 1, tulip: 1, sunflower: 1, daisy: 1 }, unlockLevel: 8, weight: 22 },
    { id: 'tea_grand_blend', customerId: 'tea', title: '珍藏花茶典藏', need: { rose: 2, tulip: 1, mint: 1 }, unlockLevel: 10, weight: 16 }
  ];
  const ORDER_FALLBACKS = {
    painter: 'painter_dew_daisy',
    baker: 'baker_butter_daisy',
    tea: 'tea_classic_afternoon'
  };
  function makeOrderTemplate(def) {
    const need = Object.assign({}, def.need);
    const entries = Object.keys(need).map(type => [type, need[type]]);
    const totalNeed = entries.reduce((sum, item) => sum + item[1], 0);
    const materialCost = entries.reduce((sum, item) => sum + PLANTS[item[0]].cost * item[1], 0);
    const maxGrowTime = Math.max.apply(null, entries.map(item => PLANTS[item[0]].growTime));
    const exp = entries.reduce((sum, item) => sum + item[1] * RARITY[PLANTS[item[0]].rarity].exp, 0);
    let rarity = 'common';
    for (let i = RARITY_ORDER.length - 1; i >= 0; i--) {
      const rid = RARITY_ORDER[i];
      if (entries.some(item => PLANTS[item[0]].rarity === rid)) { rarity = rid; break; }
    }
    const reward = def.reward != null ? def.reward
      : Math.round(materialCost * ORDER_BALANCE.reward.materialCost + maxGrowTime * ORDER_BALANCE.reward.maxGrowTime + totalNeed * ORDER_BALANCE.reward.quantity);
    const patience = def.patience != null ? def.patience
      : Math.round(ORDER_BALANCE.patience.base + materialCost * ORDER_BALANCE.patience.materialCost + maxGrowTime * ORDER_BALANCE.patience.maxGrowTime + totalNeed * ORDER_BALANCE.patience.quantity);
    return {
      id: def.id, customerId: def.customerId, title: def.title, need,
      reward, patience, unlock: unlockAt(def.unlockLevel), weight: def.weight,
      rarity, exp, totalNeed, materialCost, maxGrowTime,
      fallback: !!def.fallback, classic: !!def.classic
    };
  }
  const ORDER_TEMPLATES = {};
  for (const def of ORDER_SOURCE) ORDER_TEMPLATES[def.id] = makeOrderTemplate(def);
  const ORDER_POOLS = {};
  for (const id of CUSTOMER_ORDER) ORDER_POOLS[id] = ORDER_SOURCE.filter(def => def.customerId === id).map(def => ORDER_TEMPLATES[def.id]);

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
  const DECOR_PROGRESSION = {
    steppingStone: { rarity: 'common', unlockLevel: 1 },
    daisyPot: { rarity: 'common', unlockLevel: 1 },
    fence: { rarity: 'common', unlockLevel: 2 },
    stool: { rarity: 'rare', unlockLevel: 3 },
    beePatch: { rarity: 'rare', unlockLevel: 4 },
    canShelf: { rarity: 'rare', unlockLevel: 5 },
    scarecrow: { rarity: 'epic', unlockLevel: 6 },
    fireflyLamp: { rarity: 'epic', unlockLevel: 7 },
    birdBath: { rarity: 'epic', unlockLevel: 8 },
    windChime: { rarity: 'treasure', unlockLevel: 10 }
  };
  for (const id of DECOR_ORDER) {
    DECOR[id].rarity = DECOR_PROGRESSION[id].rarity;
    DECOR[id].unlock = unlockAt(DECOR_PROGRESSION[id].unlockLevel);
  }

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
    LEVEL_THRESHOLDS, MAX_LEVEL, RARITY_ORDER, RARITY, ORDER_BALANCE,
    CUSTOMER_SURNAMES, CUSTOMER_GIVEN_NAMES, CUSTOMER_PALETTES, DEFAULT_CUSTOMER_PALETTE_ID,
    ORDER_TEMPLATES, ORDER_POOLS, ORDER_FALLBACKS,
    DECOR_ORDER, DECOR,
    PLOT_SPOTS, CUSTOMER_SPOTS
  };

  root.GameData = Data;
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
})(typeof window !== 'undefined' ? window : globalThis);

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
    streetArrivalMin: 2,
    streetArrivalMax: 16,
    expandedShopArrivalBoost: 1.2,
    assistantCost: 100,
    emergencyCoins: 5,
    refundRate: 0.5,
    playerOrderExp: 2,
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
  const CUSTOMER_SLOT_IDS = ['slot0', 'slot1', 'slot2'];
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
  function makeOrderTemplate(def, productDefs, shopId) {
    productDefs = productDefs || PLANTS;
    const need = Object.assign({}, def.need);
    const entries = Object.keys(need).map(type => [type, need[type]]);
    const totalNeed = entries.reduce((sum, item) => sum + item[1], 0);
    const materialCost = entries.reduce((sum, item) => sum + productDefs[item[0]].cost * item[1], 0);
    const maxGrowTime = Math.max.apply(null, entries.map(item => productDefs[item[0]].growTime));
    let rarity = 'common';
    for (let i = RARITY_ORDER.length - 1; i >= 0; i--) {
      const rid = RARITY_ORDER[i];
      if (entries.some(item => productDefs[item[0]].rarity === rid)) { rarity = rid; break; }
    }
    // 新规则：店铺经验只按整单稀有度给一次；不再按每朵/每个材料累加。
    const exp = RARITY[rarity].exp;
    const reward = def.reward != null ? def.reward
      : Math.round(materialCost * ORDER_BALANCE.reward.materialCost + maxGrowTime * ORDER_BALANCE.reward.maxGrowTime + totalNeed * ORDER_BALANCE.reward.quantity);
    const patience = def.patience != null ? def.patience
      : Math.round(ORDER_BALANCE.patience.base + materialCost * ORDER_BALANCE.patience.materialCost + maxGrowTime * ORDER_BALANCE.patience.maxGrowTime + totalNeed * ORDER_BALANCE.patience.quantity);
    return {
      id: def.id, shopId: shopId || 'flower', customerId: def.customerId, title: def.title, need,
      reward, patience, unlock: unlockAt(def.unlockLevel), weight: def.weight,
      rarity, exp, totalNeed, materialCost, maxGrowTime,
      fallback: !!def.fallback, classic: !!def.classic
    };
  }
  const ORDER_TEMPLATES = {};
  for (const def of ORDER_SOURCE) ORDER_TEMPLATES[def.id] = makeOrderTemplate(def);
  const ORDER_POOLS = {};
  for (const id of CUSTOMER_ORDER) ORDER_POOLS[id] = ORDER_SOURCE.filter(def => def.customerId === id).map(def => ORDER_TEMPLATES[def.id]);
  const FLOWER_ORDER_POOL = Object.values(ORDER_TEMPLATES);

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

  /* ------------------------ 麦田面包房（第二家店）内容 ------------------------
   * 与花店共用同一套等级/解锁/订单/客人引擎；这里只提供店铺自己的数值配置。
   */
  const BAKERY_PRODUCT_ORDER = ['plainRoll', 'butterCookie', 'honeyToast', 'croissant', 'berryCake'];
  const BAKERY_PRODUCTS = {
    plainRoll: {
      id: 'plainRoll', name: '小餐包', cost: 3, growTime: 6, emoji: '🥯',
      color: '#f5d9a8', accent: '#d99a55', stem: '#d9b37d',
      rarity: 'common', unlock: unlockAt(1), desc: '圆滚滚、刚出炉带着麦香的小餐包'
    },
    butterCookie: {
      id: 'butterCookie', name: '黄油曲奇', cost: 4, growTime: 9, emoji: '🍪',
      color: '#f4cf8a', accent: '#b97532', stem: '#d2a45e',
      rarity: 'common', unlock: unlockAt(1), desc: '奶香酥松的黄油曲奇，一炉暖到心里'
    },
    honeyToast: {
      id: 'honeyToast', name: '蜂蜜吐司', cost: 5, growTime: 12, emoji: '🍞',
      color: '#ffe0a0', accent: '#e7a337', stem: '#d7a35f',
      rarity: 'rare', unlock: unlockAt(1), desc: '刷了蜂蜜的厚切吐司，烤到边缘金黄'
    },
    croissant: {
      id: 'croissant', name: '牛角可颂', cost: 8, growTime: 16, emoji: '🥐',
      color: '#ffd18a', accent: '#c77d33', stem: '#d7a35f',
      rarity: 'epic', unlock: unlockAt(2), desc: '层层起酥的牛角可颂，焙坊 Lv.2 解锁'
    },
    berryCake: {
      id: 'berryCake', name: '莓果蛋糕', cost: 11, growTime: 24, emoji: '🎂',
      color: '#ffb9c8', accent: '#c64f72', stem: '#f0d1cf',
      rarity: 'treasure', unlock: unlockAt(3), desc: '缀满莓果的奶油蛋糕，焙坊 Lv.3 解锁'
    }
  };
  const BAKERY_DECOR_ORDER = [
    'breadBasket', 'chalkboard', 'wheatVase', 'butterChurn', 'honeyJar',
    'flourShelf', 'rollingRack', 'ovenLamp', 'dessertStand', 'goldenWhisk'
  ];
  const BAKERY_DECOR = {
    breadBasket: { id: 'breadBasket', name: '麦香面包篮', price: 18, radius: 0.24, emoji: '🧺', effect: null, effectText: '纯装饰 · 添一篮麦香', desc: '装着刚烤好面包的藤编小篮' },
    chalkboard: { id: 'chalkboard', name: '手写菜单板', price: 12, radius: 0.25, emoji: '📋', effect: null, effectText: '纯装饰 · 今日推荐', desc: '写着今日出炉清单的小黑板' },
    wheatVase: { id: 'wheatVase', name: '麦穗花瓶', price: 16, radius: 0.22, emoji: '🌾', effect: null, effectText: '纯装饰 · 一抹金黄', desc: '插着几支金黄麦穗的小陶瓶' },
    butterChurn: { id: 'butterChurn', name: '黄油木桶', price: 26, radius: 0.27, emoji: '🪵', effect: { type: 'patience', value: 0.20 }, effectText: '客人耐心 +20%', desc: '木香和奶香混在一起的小木桶' },
    honeyJar: { id: 'honeyJar', name: '蜂蜜罐', price: 32, radius: 0.22, emoji: '🍯', effect: { type: 'harvest', value: 1 }, effectText: '每次出炉额外 +1 金', desc: '阳光一样透亮的蜂蜜玻璃罐' },
    flourShelf: { id: 'flourShelf', name: '面粉架', price: 40, radius: 0.25, emoji: '🥣', effect: { type: 'growth', value: 0.10 }, effectText: '烘焙速度 +10%', desc: '码着面粉袋与量勺的小木架' },
    rollingRack: { id: 'rollingRack', name: '擀面杖挂架', price: 44, radius: 0.22, emoji: '🥖', effect: { type: 'reward', value: 0.10 }, effectText: '订单奖励 +10%', desc: '挂满擀面杖与打蛋器的墙架' },
    ovenLamp: { id: 'ovenLamp', name: '暖光烤炉灯', price: 48, radius: 0.20, emoji: '🏮', effect: { type: 'growth', value: 0.15 }, effectText: '烘焙速度 +15%', desc: '把烤炉区照得暖融融的小灯' },
    dessertStand: { id: 'dessertStand', name: '甜品展示架', price: 56, radius: 0.27, emoji: '🍰', effect: { type: 'patience', value: 0.25 }, effectText: '客人耐心 +25%', desc: '摆满小蛋糕和可颂的三层展示架' },
    goldenWhisk: { id: 'goldenWhisk', name: '金色打蛋器', price: 60, radius: 0.20, emoji: '🥇', effect: { type: 'reward', value: 0.15 }, effectText: '订单奖励 +15%', desc: '像小奖杯一样闪亮的金色打蛋器' }
  };
  const BAKERY_DECOR_PROGRESSION = {
    chalkboard: { rarity: 'common', unlockLevel: 1 }, breadBasket: { rarity: 'common', unlockLevel: 1 },
    wheatVase: { rarity: 'common', unlockLevel: 2 }, butterChurn: { rarity: 'rare', unlockLevel: 3 },
    honeyJar: { rarity: 'rare', unlockLevel: 4 }, flourShelf: { rarity: 'rare', unlockLevel: 5 },
    rollingRack: { rarity: 'epic', unlockLevel: 6 }, ovenLamp: { rarity: 'epic', unlockLevel: 7 },
    dessertStand: { rarity: 'epic', unlockLevel: 8 }, goldenWhisk: { rarity: 'treasure', unlockLevel: 10 }
  };
  for (const id of BAKERY_DECOR_ORDER) {
    BAKERY_DECOR[id].rarity = BAKERY_DECOR_PROGRESSION[id].rarity;
    BAKERY_DECOR[id].unlock = unlockAt(BAKERY_DECOR_PROGRESSION[id].unlockLevel);
  }
  const BAKERY_ORDER_SOURCE = [
    { id: 'bakery_bun_basket', title: '晨烤小餐包', need: { plainRoll: 2 }, unlockLevel: 1, weight: 50, fallback: true },
    { id: 'bakery_cookie_box', title: '黄油曲奇盒', need: { butterCookie: 2 }, unlockLevel: 1, weight: 42, fallback: true },
    { id: 'bakery_honey_toast', title: '蜂蜜吐司拼盘', need: { honeyToast: 1, plainRoll: 1 }, unlockLevel: 1, weight: 34 },
    { id: 'bakery_cookie_toast', title: '曲奇吐司下午茶', need: { honeyToast: 1, butterCookie: 1 }, unlockLevel: 1, weight: 28 },
    { id: 'bakery_croissant_pair', title: '双色可颂篮', need: { croissant: 2 }, unlockLevel: 2, weight: 36 },
    { id: 'bakery_croissant_cookie', title: '可颂曲奇礼盒', need: { croissant: 1, butterCookie: 1 }, unlockLevel: 2, weight: 30 },
    { id: 'bakery_honey_croissant', title: '蜂蜜可颂早餐', need: { croissant: 1, honeyToast: 1 }, unlockLevel: 2, weight: 28 },
    { id: 'bakery_berry_tea', title: '莓果下午茶', need: { berryCake: 1, honeyToast: 1 }, unlockLevel: 3, weight: 30 },
    { id: 'bakery_berry_cookies', title: '莓果曲奇礼篮', need: { berryCake: 1, butterCookie: 2 }, unlockLevel: 3, weight: 24 },
    { id: 'bakery_berry_croissant', title: '莓果可颂礼盒', need: { berryCake: 1, croissant: 1 }, unlockLevel: 4, weight: 24 },
    { id: 'bakery_breakfast_basket', title: '铃兰早餐篮', need: { croissant: 1, honeyToast: 1, butterCookie: 1 }, unlockLevel: 4, weight: 24 },
    { id: 'bakery_berry_cream_tea', title: '莓果奶油下午茶', need: { berryCake: 1, honeyToast: 1, plainRoll: 1 }, unlockLevel: 5, weight: 22 },
    { id: 'bakery_sunrise_basket', title: '金色日出篮', need: { honeyToast: 2, croissant: 1 }, unlockLevel: 6, weight: 22 },
    { id: 'bakery_festival_box', title: '麦田节庆礼盒', need: { berryCake: 1, croissant: 1, butterCookie: 1 }, unlockLevel: 7, weight: 18 },
    { id: 'bakery_chef_special', title: '主厨招牌礼盒', need: { berryCake: 2, butterCookie: 1 }, unlockLevel: 9, weight: 14 },
    { id: 'bakery_harvest_basket', title: '丰收烘焙篮', need: { berryCake: 1, croissant: 2, honeyToast: 1 }, unlockLevel: 10, weight: 12 }
  ];
  const BAKERY_ORDER_TEMPLATES = {};
  for (const def of BAKERY_ORDER_SOURCE) BAKERY_ORDER_TEMPLATES[def.id] = makeOrderTemplate(def, BAKERY_PRODUCTS, 'bakery');
  const BAKERY_ORDER_POOL = Object.values(BAKERY_ORDER_TEMPLATES);

  /* ---------------- 四家新店：拍板通过的平衡表 v1（设计稿 E:\game\design\four-shops-balance-v1.md） ---------------- */
  const NEW_SHOP_ORDER_LEVELS = [1,1,1,1,2,2,2,3,3,4,4,5,6,7,9,10];
  const NEW_SHOP_ORDER_WEIGHTS = [50,42,34,28,36,30,28,30,24,24,24,22,22,18,14,12];
  const NEW_SHOP_NEED_PATTERNS = [{0:2},{1:2},{2:1,0:1},{2:1,1:1},{3:2},{3:1,1:1},{3:1,2:1},{4:1,2:1},{4:1,1:2},{4:1,3:1},{3:1,2:1,1:1},{4:1,2:1,0:1},{2:2,3:1},{4:1,3:1,1:1},{4:2,1:1},{4:1,3:2,2:1}];
  const NEW_SHOP_DECOR_LEVELS = [1,1,2,3,4,5,6,7,8,10];
  const NEW_SHOP_DECOR_RARITIES = ['common','common','common','rare','rare','rare','epic','epic','epic','treasure'];
  const FOUR_NEW_SHOP_DEFS = [
    { id:'grocery', name:'星语杂货铺', shortName:'杂货铺', emoji:'🌟', signColor:'#f3bd68', palette:['#f6bf63','#d28f6a','#a98cd7','#ffe08a','#9db9e8'],
      profile:'暖黄色星星杂货铺，手作香囊、许愿瓶和串灯，把小心愿装进口袋。', productLabel:'手作', stationLabel:'手作台', stockLabel:'成品架', actionLabel:'开手作', collectLabel:'取货', recipeLabel:'手作单', verb:'手作',
      products:[['starSachet','星愿香囊','common',3,8,1,'🧧'],['wishBottle','星砂许愿瓶','common',4,11,1,'🫙'],['moonCandle','月亮香薰蜡烛','rare',5,14,2,'🕯️'],['starString','星星串灯','epic',8,19,3,'✨'],['cloudCharm','云朵挂件','treasure',11,28,5,'🧸']],
      orderTitles:['星愿香囊组','星砂好运瓶','星愿烛光','月光香囊篮','双星串灯','星灯香囊','月光星灯','云朵香薰夜','云朵与双星砂','星河晚安礼','星月许愿组合','云端烛光礼','双子月光','云朵串灯礼篮','云朵香囊大礼','星语满堂礼'],
      decor:[['starChime','星星风铃',18,null,'纯装饰 · 风一吹叮铃响','🎐'],['lavenderBag','薰衣草香包',12,null,'纯装饰 · 一屋子香香的','💜'],['wovenMat','星星编织垫',16,null,'纯装饰 · 软软踩上去','🟪'],['luckyBell','好运铃铛',26,['patience',.20],'客人耐心 +20%','🔔'],['coinJar','零钱罐',32,['harvest',1],'每次取货额外 +1 金','🪙'],['displayShelf','杂货陈列架',40,['growth',.10],'手作速度 +10%','🗄️'],['aromaLamp','香薰暖灯',44,['reward',.10],'订单奖励 +10%','🪔'],['moonMirror','月亮小镜',48,['growth',.15],'手作速度 +15%','🪞'],['giftTable','礼物包装台',56,['patience',.25],'客人耐心 +25%','🎁'],['starGlobe','星语水晶球',60,['reward',.15],'订单奖励 +15%','🔮']] },
    { id:'bookstore', name:'小熊书屋', shortName:'书屋', emoji:'📚', signColor:'#8fb6dd', palette:['#80b4db','#6b9fc8','#a9c4e8','#e2c08b','#c68fa7'],
      profile:'暖蓝木色的小熊书屋：出版社送货到店，自动分类上架，留给街坊一页好故事。', productLabel:'书目', stationLabel:'到货格', stockLabel:'书柜', actionLabel:'下单进货', collectLabel:'自动到货上架', recipeLabel:'进货单', verb:'到货',
      products:[['notebook','手账本','common',2,6,1,'📒'],['storyBooklet','童话小册子','common',3,9,1,'📕'],['plantGuide','植物图鉴','rare',4,12,2,'📗'],['starAtlas','星图绘卷','epic',6,16,3,'📘'],['classicCollection','精装故事集','treasure',9,22,5,'📚']],
      orderTitles:['随身手账本','童话晚安册','图鉴与手账','绘本小书包','双卷星图','星图与童话','星图植物记','精装自然课','精装童话礼','星图典藏集','星图图鉴手账','精装自然手账','双子图鉴星图','小熊典藏礼','双册故事集','书屋镇店典藏'],
      decor:[['bearBookend','小熊书挡',18,null,'纯装饰 · 小熊帮你扶书','🧸'],['bookmarkJar','书签小罐',12,null,'纯装饰 · 装着漂亮书签','🏷️'],['windowPlant','窗边小绿植',16,null,'纯装饰 · 给书页添新绿','🪴'],['readingLamp','暖光阅读灯',26,['patience',.20],'客人耐心 +20%','💡'],['catBed','猫咪书窝',32,['harvest',1],'每次到货额外 +1 金','🐈'],['categoryShelf','分类书架',40,['growth',.10],'到货上架速度 +10%','📚'],['readingSofa','懒人沙发',44,['reward',.10],'订单奖励 +10%','🛋️'],['deskLamp','书桌台灯',48,['growth',.15],'到货上架速度 +15%','🕯️'],['storyRug','故事地毯',56,['patience',.25],'客人耐心 +25%','🧶'],['starQuill','星辉羽毛笔',60,['reward',.15],'订单奖励 +15%','🪶']] },
    { id:'dessert', name:'云朵甜品屋', shortName:'甜品屋', emoji:'🧁', signColor:'#f1adc7', palette:['#f3aac6','#f7c8a8','#b8d8ea','#b7d3a4','#d98aaa'],
      profile:'云朵白和奶油粉的小甜品屋，制作台到冷藏定型，每一口都软绵绵。', productLabel:'甜品', stationLabel:'甜品台', stockLabel:'冷藏柜', actionLabel:'入模制作', collectLabel:'甜品取货', recipeLabel:'甜品配方', verb:'冷藏定型',
      products:[['cloudPudding','云朵布丁','common',4,8,1,'🍮'],['fruitDaifuku','水果大福','common',5,11,1,'🍡'],['caramelCustard','焦糖炖奶','rare',6,14,2,'🍯'],['matchaMille','抹茶千层','epic',9,18,3,'🍰'],['berrySnowCake','雪顶莓果蛋糕','treasure',12,26,5,'🎂']],
      orderTitles:['双朵云布丁','大福小礼','焦糖云布丁','炖奶水果大福','双层抹茶千层','抹茶大福盒','抹茶焦糖千层','雪顶焦糖盏','雪顶水果大福','莓果抹茶千层','雪顶千层炖奶','莓果焦糖云朵杯','双份焦糖千层','雪顶抹茶大福礼','双雪顶大福礼','云朵甜品宴'],
      decor:[['cloudMug','云朵杯',18,null,'纯装饰 · 一只软乎乎的杯子','☁️'],['cakeCard','甜品小立牌',12,null,'纯装饰 · 今日甜品推荐','🏷️'],['fruitDish','水果小碟',16,null,'纯装饰 · 装一颗小青梅','🍒'],['creamWhisk','奶油打蛋器',26,['patience',.20],'客人耐心 +20%','🥄'],['sugarJar','糖霜罐',32,['harvest',1],'每次取甜品额外 +1 金','🍬'],['fridgeLight','冷藏柜暖灯',40,['growth',.10],'定型速度 +10%','❄️'],['pipingSet','裱花嘴套装',44,['reward',.10],'订单奖励 +10%','🧁'],['cakeTurntable','旋转蛋糕台',48,['growth',.15],'定型速度 +15%','🍥'],['dessertCart','甜品小推车',56,['patience',.25],'客人耐心 +25%','🛒'],['goldenSpoon','金色甜品勺',60,['reward',.15],'订单奖励 +15%','🥇']] },
    { id:'teahouse', name:'蜜桃茶屋', shortName:'茶屋', emoji:'🍑', signColor:'#ffb4a0', palette:['#f7a88e','#8fcda8','#f5c679','#b9d6b2','#de9c82'],
      profile:'粉桃与竹绿的温柔茶屋：选茶、投茶、注水、闷泡，出汤时满屋飘香。', productLabel:'茶品', stationLabel:'泡茶台', stockLabel:'出汤架', actionLabel:'投茶注水', collectLabel:'出汤装杯', recipeLabel:'茶方', verb:'闷泡',
      products:[['peachOolong','蜜桃乌龙','common',3,5,1,'🍑'],['jasmineGreen','茉莉绿茶','common',4,8,1,'🍵'],['osmanthusOolong','桂花乌龙','rare',5,11,2,'🌼'],['chenpiPuer','陈皮普洱','epic',8,15,3,'🫖'],['pearWhite','雪梨白茶','treasure',11,22,5,'🍐']],
      orderTitles:['两杯蜜桃乌龙','茉莉绿茶双杯','桂花蜜桃乌龙','茉莉桂花绿茶','双壶陈皮普洱','陈皮茉莉茶','陈皮桂花乌龙','雪梨桂花暖茶','雪梨茉莉双杯','雪梨陈皮茶','陈皮桂花茉莉','雪梨桂花蜜桃','双壶桂花普洱','雪梨陈皮茉莉茶','双壶雪梨白茶','蜜桃茶屋镇店茶席'],
      decor:[['teaCloth','茶席小布',18,null,'纯装饰 · 一块软棉茶席','🧶'],['teaCan','小茶罐',12,null,'纯装饰 · 贴着茶名小签','🫙'],['peachBranch','桃枝花瓶',16,null,'纯装饰 · 春日桃枝','🌸'],['copperKettle','小铜壶',26,['patience',.20],'客人耐心 +20%','🫖'],['honeyPot','蜂蜜小罐',32,['harvest',1],'每次出汤额外 +1 金','🍯'],['bambooRack','竹茶架',40,['growth',.10],'泡茶速度 +10%','🎋'],['celadonSet','青瓷茶具',44,['reward',.10],'订单奖励 +10%','🍵'],['paperLantern','暖纸灯',48,['growth',.15],'泡茶速度 +15%','🏮'],['teaScreen','茶屋小屏风',56,['patience',.25],'客人耐心 +25%','🪟'],['oldTeapot','名匠老茶壶',60,['reward',.15],'订单奖励 +15%','🏺']] }
  ];
  const NEW_SHOP_CONTENT = {};
  for (const b of FOUR_NEW_SHOP_DEFS) {
    const products = {}, productOrder = [], decor = {}, decorOrder = [], orders = {}, pool = [];
    b.products.forEach((p, i) => {
      const [id, name, rarity, cost, growTime, level, emoji] = p;
      products[id] = { id, name, emoji, cost, growTime, color:b.palette[i], accent:'#fff0c4', stem:'#9a755c', rarity, unlock:unlockAt(level), desc:`${b.name}的${b.productLabel}：${name}（店 Lv.${level} 解锁）` };
      productOrder.push(id);
    });
    b.decor.forEach((d, i) => {
      const [id, name, price, effect, text, emoji] = d;
      decor[id] = { id, name, price, radius:i === 0 || i === 8 ? 0.27 : 0.23, emoji, effect: effect ? {type:effect[0],value:effect[1]} : null, effectText:text, desc:text, rarity:NEW_SHOP_DECOR_RARITIES[i], unlock:unlockAt(NEW_SHOP_DECOR_LEVELS[i]) };
      decorOrder.push(id);
    });
    NEW_SHOP_NEED_PATTERNS.forEach((pat, i) => {
      const need = {}; let maxLevel = NEW_SHOP_ORDER_LEVELS[i];
      for (const [idx, qty] of Object.entries(pat)) { const raw = b.products[+idx]; need[raw[0]] = qty; maxLevel = Math.max(maxLevel, raw[5]); }
      const def = { id:`${b.id}_order_${String(i+1).padStart(2,'0')}`, title:b.orderTitles[i], need, unlockLevel:maxLevel, weight:NEW_SHOP_ORDER_WEIGHTS[i], fallback:i<2 };
      const t = makeOrderTemplate(def, products, b.id); orders[t.id] = t; pool.push(t);
    });
    NEW_SHOP_CONTENT[b.id] = { products, productOrder, decor, decorOrder, orders, pool };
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
    slot0: { x: 5.62, z: -2.62 },
    slot1: { x: 7.28, z: -2.62 },
    slot2: { x: 8.94, z: -2.62 }
  };

  /* ---------------------- 客人步行路线（从入口到花店，再离开） ----------------------
   * 客人的逻辑旅程：
   *   入口外 → 沿铃兰街走向苔光花屋 → 从店门进入 → 走到自己的等候位置 → 等待/被交付 → 走出店门 → 从出口离开。
   * 路线用世界坐标的折线路径表示（单位：米），逻辑层只使用长度，渲染层按 walk 进度插值。
   */
  function buildCustomerJourney() {
    const enterLaneList = [-1.05, 0.0, 1.05];
    const exitLaneList = [0.75, 0.0, -0.75];
    const enter = {}, exit = {}, enterLength = {}, exitLength = {};
    function polylineLength(points) {
      let total = 0;
      for (let i = 1; i < points.length; i++) {
        total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      }
      return total;
    }
    for (let slotIndex = 0; slotIndex < CUSTOMER_SLOT_IDS.length; slotIndex++) {
      const id = CUSTOMER_SLOT_IDS[slotIndex];
      const s = CUSTOMER_SPOTS[id];
      const lane = enterLaneList[slotIndex];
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
      const exLane = exitLaneList[slotIndex];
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
      startDelays: { slot0: 0.0, slot1: 0.9, slot2: 1.8 }, // 依次从入口进来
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

  /* ------------------------ 店铺注册表：共享框架、各自内容 ------------------------ */
  // 麦田面包房使用铃兰街东侧原“麦田面包房”门面的真实位置；相对花店 z 轴南移 6.92 米。
  const BAKERY_WORLD_Z = -6.92;
  // 全新面包房内部布局：从真实临街门进入后是一条净空走廊；烘焙机集中在后厨东侧，柜台在西侧，
  // 客人排在柜台外，不与机器、门洞或玩家出生点冲突。
  const BAKERY_DOOR_Z = -5.091;
  const BAKERY_STATION_X = [8.55, 9.65, 10.75];
  const BAKERY_STATION_Z = [-8.75, -7.35, -5.95];
  const BAKERY_PLOT_SPOTS = [];
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3), col = i % 3;
    if (i < 6) BAKERY_PLOT_SPOTS.push({ index: i, floor: 0, x: BAKERY_STATION_X[col], z: BAKERY_STATION_Z[row] });
    else BAKERY_PLOT_SPOTS.push({ index: i, floor: 0, x: 12.45, z: BAKERY_WORLD_Z + [-1.75, 0, 1.75][i - 6] });
  }
  const BAKERY_CUSTOMER_SPOTS = {
    slot0: { x: 6.12, z: -5.94 },
    slot1: { x: 6.12, z: -7.12 },
    slot2: { x: 6.12, z: -8.30 }
  };
  const BAKERY_COUNTER_RECT = { xMin: 6.70, xMax: 7.43, zMin: -8.95, zMax: -5.55 };
  const BAKERY_JOURNEY = (() => {
    const journey = JSON.parse(JSON.stringify(CUSTOMER_JOURNEY));
    const len = pts => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);
    const lanes = [-1.05, 0, 1.05];
    for (let i = 0; i < CUSTOMER_SLOT_IDS.length; i++) {
      const id = CUSTOMER_SLOT_IDS[i], s = BAKERY_CUSTOMER_SPOTS[id], lane = lanes[i];
      journey.enter[id] = [
        { x: lane, z: 17.35 }, { x: lane, z: 6.0 }, { x: lane * 0.5 + 0.65, z: 1.2 },
        { x: 2.55, z: -1.9 }, { x: 3.55, z: BAKERY_DOOR_Z + 0.08 }, { x: 4.95, z: BAKERY_DOOR_Z },
        { x: 5.45, z: BAKERY_DOOR_Z }, { x: 5.45, z: s.z + 0.25 }, { x: s.x, z: s.z }
      ];
      journey.exit[id] = [
        { x: s.x, z: s.z }, { x: 5.45, z: s.z + 0.25 }, { x: 5.45, z: BAKERY_DOOR_Z },
        { x: 4.95, z: BAKERY_DOOR_Z }, { x: 3.85, z: BAKERY_DOOR_Z }, { x: 2.9, z: BAKERY_DOOR_Z - 0.5 },
        { x: 1.2, z: BAKERY_DOOR_Z - 1.6 }, { x: 0.75, z: -8.4 }, { x: 0.75, z: -16.9 }
      ];
      journey.enterLength[id] = len(journey.enter[id]);
      journey.exitLength[id] = len(journey.exit[id]);
    }
    return journey;
  })();
  // 四家新店沿用与面包房同级的店内动线模板，但分别放到各自街边门面：西侧店镜像 x，沿街按各自中心平移 z。
  const NEW_SHOP_PLACEMENTS = [
    { id:'bookstore', side:-1, centerZ:0, doorZ:0 + 1.829 },
    { id:'grocery', side:-1, centerZ:-6.8, doorZ:-6.8 + 1.829 },
    { id:'dessert', side:-1, centerZ:6.8, doorZ:6.8 + 1.829 },
    { id:'teahouse', side:1, centerZ:6.92, doorZ:6.92 + 1.829 }
  ];
  const NEW_SHOP_LAYOUTS = {};
  for (const p of NEW_SHOP_PLACEMENTS) {
    const sgn = p.side, shiftZ = p.centerZ - BAKERY_WORLD_Z;
    const mx = x => sgn * x;
    const plotSpots = BAKERY_PLOT_SPOTS.map(s => ({ index:s.index, floor:0, x:mx(s.x), z:s.z + shiftZ }));
    const customerSpots = Object.fromEntries(Object.entries(BAKERY_CUSTOMER_SPOTS).map(([id, s]) => [id, { x:mx(s.x), z:s.z + shiftZ }]));
    const c = BAKERY_COUNTER_RECT;
    const counterRect = { xMin:sgn === 1 ? c.xMin : -c.xMax, xMax:sgn === 1 ? c.xMax : -c.xMin, zMin:c.zMin + shiftZ, zMax:c.zMax + shiftZ };
    const door = p.doorZ;
    const journey = { speed:CUSTOMER_JOURNEY.speed, stepCycle:CUSTOMER_JOURNEY.stepCycle, startDelays:CUSTOMER_JOURNEY.startDelays, entranceZ:CUSTOMER_JOURNEY.entranceZ, exitZ:CUSTOMER_JOURNEY.exitZ, enter:{}, exit:{}, enterLength:{}, exitLength:{} };
    const len = pts => pts.slice(1).reduce((sum, q, i) => sum + Math.hypot(q.x - pts[i].x, q.z - pts[i].z), 0);
    const lanes = [-1.05, 0, 1.05], exitLanes = [0.75, 0, -0.75];
    for (let i = 0; i < CUSTOMER_SLOT_IDS.length; i++) {
      const id = CUSTOMER_SLOT_IDS[i], s = customerSpots[id], lane = lanes[i], exLane = exitLanes[i];
      journey.enter[id] = [
        { x:lane, z:17.35 }, { x:lane, z:door + 3.0 }, { x:mx(2.3), z:door + 1.1 }, { x:mx(3.55), z:door + 0.1 },
        { x:mx(4.95), z:door }, { x:mx(5.45), z:door }, { x:mx(5.45), z:s.z + 0.25 }, { x:s.x, z:s.z + 0.25 }, { x:s.x, z:s.z }
      ];
      journey.exit[id] = [
        { x:s.x, z:s.z }, { x:s.x, z:s.z + 0.25 }, { x:mx(5.45), z:s.z + 0.25 }, { x:mx(5.45), z:door }, { x:mx(4.95), z:door },
        { x:mx(3.55), z:door + 0.1 }, { x:mx(2.3), z:door + 1.1 }, { x:exLane, z:door + 3.0 }, { x:exLane, z:8.0 }, { x:exLane, z:-16.9 }
      ];
      journey.enterLength[id] = len(journey.enter[id]); journey.exitLength[id] = len(journey.exit[id]);
    }
    NEW_SHOP_LAYOUTS[p.id] = {
      side:sgn, centerZ:p.centerZ, doorZ:door, zOffset:p.centerZ,
      room:{ xMin:sgn === 1 ? 4.62 : -11.25, xMax:sgn === 1 ? 11.25 : -4.62, zMin:p.centerZ - 2.90, zMax:p.centerZ + 2.90 },
      expansionRoom:{ xMin:sgn === 1 ? 4.62 : -13.35, xMax:sgn === 1 ? 13.35 : -4.62, zMin:p.centerZ - 2.90, zMax:p.centerZ + 2.90 },
      doorRect:{ xMin:sgn === 1 ? 3.45 : -5.15, xMax:sgn === 1 ? 5.15 : -3.45, zMin:door - 0.53, zMax:door + 0.53 },
      plotSpots, customerSpots, journey, counterRect,
      spawn:{ x:mx(7.78), z:shiftZ - 8.25, y:0, yaw:sgn === 1 ? -2.15 : 2.15, pitch:-0.04, floor:0 }
    };
  }
  const SHOPS = {
    flower: {
      id: 'flower', kind: 'flower', name: '苔光花屋', shortName: '花屋', emoji: '🌼', signColor: '#ff9eb8',
      profile: '在一篮花香里，把铃兰街的日常扎成花礼。',
      opening: { playerLevel: 1, fee: 0, initiallyOpen: true },
      productOrder: PLANT_ORDER, products: PLANTS,
      decorOrder: DECOR_ORDER, decor: DECOR,
      orderPool: FLOWER_ORDER_POOL, orderTemplates: ORDER_TEMPLATES,
      zOffset: 0, plotSpots: PLOT_SPOTS, plotSize: PLOT_SIZE, customerSpots: CUSTOMER_SPOTS, journey: CUSTOMER_JOURNEY,
      labels: { product:'花种', productPlural:'花卉', recipeShort:'种子', station:'花圃', stock:'收获篮', action:'种植', collect:'收获', worker:'照料' }
    },
    bakery: {
      id: 'bakery', kind: 'bakery', name: '麦田面包房', shortName: '焙坊', emoji: '🥖', signColor: '#ffb06b',
      profile: '小餐包、黄油曲奇和蜂蜜吐司，把麦香烤成街坊们的早安。',
      opening: { playerLevel: 2, fee: 10, initiallyOpen: false },
      productOrder: BAKERY_PRODUCT_ORDER, products: BAKERY_PRODUCTS,
      decorOrder: BAKERY_DECOR_ORDER, decor: BAKERY_DECOR,
      orderPool: BAKERY_ORDER_POOL, orderTemplates: BAKERY_ORDER_TEMPLATES,
      zOffset: BAKERY_WORLD_Z, plotSpots: BAKERY_PLOT_SPOTS, plotSize: PLOT_SIZE, customerSpots: BAKERY_CUSTOMER_SPOTS, journey: BAKERY_JOURNEY, counterRect: BAKERY_COUNTER_RECT,
      expansionRoom:{ xMin:4.62, xMax:13.35, zMin:-9.82, zMax:-4.02 },
      room:{ xMin:4.62, xMax:11.25, zMin:-9.82, zMax:-4.02 }, doorRect:{ xMin:3.45, xMax:5.15, zMin:-5.62, zMax:-4.56 }, side:1, centerZ:-6.92, doorZ:-5.091,
      expansionBoard:{ x:8.0, y:1.80, z:-9.81, rotationY:0 },
      labels: { product:'配方', productPlural:'烘焙产品', recipeShort:'配方', station:'烤位', stock:'成品柜', action:'入炉', collect:'出炉取货', worker:'烘焙' }
    }
  };
  const NEW_SHOP_OPENING = { bookstore:3, grocery:4, dessert:5, teahouse:6 };
  for (const def of FOUR_NEW_SHOP_DEFS) {
    const c = NEW_SHOP_CONTENT[def.id], l = NEW_SHOP_LAYOUTS[def.id];
    SHOPS[def.id] = {
      id:def.id, kind:def.id, name:def.name, shortName:def.shortName, emoji:def.emoji, signColor:def.signColor, profile:def.profile,
      opening:{ playerLevel:NEW_SHOP_OPENING[def.id], fee:10, initiallyOpen:false },
      productOrder:c.productOrder, products:c.products, decorOrder:c.decorOrder, decor:c.decor,
      orderPool:c.pool, orderTemplates:c.orders, zOffset:l.zOffset,
      plotSpots:l.plotSpots, plotSize:PLOT_SIZE, customerSpots:l.customerSpots, journey:l.journey,
      counterRect:l.counterRect, room:l.room, expansionRoom:l.expansionRoom, doorRect:l.doorRect, side:l.side, centerZ:l.centerZ, doorZ:l.doorZ, spawn:l.spawn,
      expansionBoard:{ x:l.side * 8.0, y:1.80, z:l.centerZ - l.side * 2.89, rotationY:l.side === 1 ? 0 : Math.PI },
      labels:{ product:def.productLabel, productPlural:def.productLabel + '类', recipeShort:def.recipeLabel, station:def.stationLabel, stock:def.stockLabel, action:def.actionLabel, collect:def.collectLabel, worker:'制作' }, verb:def.verb
    };
  }
  const SHOP_ORDER = ['flower', 'bakery', 'bookstore', 'grocery', 'dessert', 'teahouse'];

  /* ---------------------------- 全局入口 ---------------------------- */
  const Data = {
    GAME, WORLD, SHOP, BOUNDS, LAYOUT, INTERACTION, PLOT_SIZE,
    CUSTOMER_JOURNEY,
    CUSTOMER_SLOT_IDS, SHOPS, SHOP_ORDER,
    PLANT_ORDER, PLANTS,
    BAKERY_PRODUCT_ORDER, BAKERY_PRODUCTS, BAKERY_DECOR_ORDER, BAKERY_DECOR,
    FLOWER_ORDER_POOL, BAKERY_ORDER_POOL, BAKERY_ORDER_TEMPLATES,
    FOUR_NEW_SHOP_DEFS, NEW_SHOP_CONTENT,
    NEW_SHOP_LAYOUTS,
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

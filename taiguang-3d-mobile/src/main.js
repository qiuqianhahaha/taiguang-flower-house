/* 苔光花屋 · 第一人称 3D 花店经营的主循环、输入、界面与调试入口 */
(function () {
  'use strict';

  const D = window.GameData;
  const Logic = window.GameLogic;
  const Save = window.GameSave;
  const Physics = window.GamePhysics;
  const M = window.FlowerModels;
  const DM = window.DecorModels;
  const THREE = window.THREE;
  const $ = (sel) => document.querySelector(sel);
  const IS_MOBILE = document.documentElement.classList.contains('mobile-build') || window.GAME_BUILD === 'mobile' || /(?:\?|&)mobile=1(?:&|$)/.test(window.location.search);
  if (IS_MOBILE) document.documentElement.classList.add('mobile-build');
  const IS_WECHAT = /MicroMessenger/i.test(navigator.userAgent || '');
  const ROTATE_BUTTON_LABEL = IS_WECHAT ? '↻ 微信内强制横屏' : '↻ 一键切换横屏';
  const H = D.SHOP.floorHeight;
  const { PLANTS, PLANT_ORDER, CUSTOMERS, CUSTOMER_ORDER, DECOR, DECOR_ORDER, LAYOUT, WORLD, PLOT_SPOTS, CUSTOMER_SPOTS, INTERACTION, GAME, RARITY } = D;

  const canvas = $('#scene');
  const state = Logic.createState();
  const player = Physics.createPlayer();
  const raycaster = new THREE.Raycaster();
  const CENTER = new THREE.Vector2(0, 0);

  let world = null;
  try {
    world = window.createFlowerWorld(canvas, state);
  } catch (err) {
    console.error(err);
    $('#webglError').classList.remove('hidden');
    $('#webglErrorText').textContent = '请使用支持 WebGL 的 Edge 或 Chrome 打开本页面。（' + (err && err.message ? err.message : '未知错误') + '）';
    return;
  }

  const ui = {
    locked: false,
    lockUnavailable: false,
    lockHint: false,
    shopOpen: false,
    placementType: null,
    ghost: null,
    hover: null,
    timeScale: 1,
    guideMode: null,
    lastCoins: null,
    lastToastKey: '',
    lastToastAt: 0,
    dragging: false,
    dragMoved: 0,
    dragLastX: 0,
    dragLastY: 0,
    mobileOrdersOpen: false
  };
  const touchState = { up: false, down: false, left: false, right: false };
  // 视角灵敏度（弧度 / 像素）：在上一版 0.0022 / 0.0040 的基础提高约四成。
  const LOOK_SENSITIVITY = Object.freeze({ desktop: 0.0031, touch: 0.0056 });
  // 0 = 正常横屏；90 / -90 = 为微信等无法锁定方向的浏览器启用的 CSS 强制横屏（顺时针 / 逆时针）。
  let forcedLandscapeDir = 0;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function setText(el, text) {
    if (!el) return;
    if (el.__lastText !== text) { el.textContent = text; el.__lastText = text; }
  }
  function toggleClass(el, name, on) {
    if (!el) return;
    if (el.classList.contains(name) !== !!on) el.classList.toggle(name, !!on);
  }
  function setHTML(el, html) {
    if (!el) return;
    if (el.__lastHTML !== html) { el.innerHTML = html; el.__lastHTML = html; }
  }

  /* ============================== 自动存档 / 读档 ============================== */
  let persistenceEnabled = true;
  let pendingLoadResult = null;
  let saveWarningShown = false;
  let lastAutoSaveAt = 0;
  let restartConfirmUntil = 0;

  /** 把一份状态对象的所有内容合并回同一个 state 引用（测试与所有闭包都持续读取这一份）。 */
  function adoptState(nextState) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, nextState);
    ui.lastCoins = null;
    ui.lastToastKey = '';
    ui.lastToastAt = 0;
    ui.hover = null;
    ui.ghost = null;
    ui.placementType = null;
    ui.mobileOrdersOpen = false;
    ui.shopOpen = false;
    ui.dragging = false;
    ui.guideMode = null;
    lastAutoSaveAt = performance.now();
  }

  function persistNow(reason) {
    if (!persistenceEnabled || !Save) return { ok: false, reason: 'disabled' };
    if (state.phase === 'start') return { ok: false, reason: 'not_started' };
    syncMirror();
    const res = Save.saveLocal(window.localStorage, state);
    if (!res.ok && !saveWarningShown) {
      saveWarningShown = true;
      toast('💾 ' + res.message, 'warn', 4200);
    } else if (res.ok) {
      saveWarningShown = false;
    }
    return res;
  }

  function resetPlayerFromState() {
    const sp = state.player || {};
    const spawn = WORLD.spawn;
    player.x = Number.isFinite(sp.x) ? sp.x : spawn.x;
    player.z = Number.isFinite(sp.z) ? sp.z : spawn.z;
    player.y = Number.isFinite(sp.y) ? sp.y : 0;
    player.yaw = Number.isFinite(sp.yaw) ? sp.yaw : spawn.yaw;
    player.pitch = Number.isFinite(sp.pitch) ? sp.pitch : spawn.pitch;
    player.walkPhase = 0;
    player.bob = 0;
    player.moving = false;
    player.moveAmount = 0;
    delete player.camY;
    delete player.camBob;
    world.applyCamera(player, 0, true);
    world.camera.updateMatrixWorld();
    syncMirror();
  }

  /* ============================== 提示气泡 ============================== */
  const toastsEl = $('#toasts');
  function toast(text, type, duration) {
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = text;
    toastsEl.appendChild(el);
    while (toastsEl.children.length > (IS_MOBILE ? 2 : 4)) toastsEl.removeChild(toastsEl.firstElementChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 360);
    }, duration || 2500);
  }

  /* ============================== 左侧订单 UI ============================== */
  const ordersList = $('#ordersList');
  const orderRefs = {};
  CUSTOMER_ORDER.forEach(id => {
    const el = document.createElement('article');
    el.className = 'order-card';
    el.dataset.customer = id;
    ordersList.appendChild(el);
    orderRefs[id] = { el, contentKey: null, needRefs: {} };
  });

  function rebuildOrderCard(id) {
    const def = CUSTOMERS[id], o = state.orders[id], identity = state.customerIdentities[id], ref = orderRefs[id];
    if (!o || !identity) return;
    const palette = identity.palette || {};
    // 订单卡边框 / 头像底色跟随当前客人实例的随机配色，与 3D 模型、名牌一致。
    ref.el.style.setProperty('--accent', palette.topDark || def.color);
    ref.el.style.setProperty('--avatar-bg', palette.top || def.color);
    const needsHTML = Object.keys(o.need).map(type => {
      const p = PLANTS[type];
      return `<span class="need-chip" data-plant="${type}"><span class="need-emoji">${p.emoji}</span><span>${p.name}</span><b><span class="have">0</span>/${o.need[type]}</b></span>`;
    }).join('');
    ref.el.innerHTML =
      `<div class="order-top">
        <div class="customer-avatar" aria-hidden="true">${def.emoji}</div>
        <div class="order-who">
          <div class="order-name"><span class="order-name-text"></span><small class="order-role"></small></div>
          <div class="order-title"><span class="order-title-text"></span><span class="order-rarity"></span></div>
        </div>
        <div class="order-reward"><span class="reward-num">+0</span><small>金</small><em></em></div>
      </div>
      <div class="order-needs">${needsHTML}</div>
      <div class="patience">
        <div class="patience-track"><div class="patience-fill"></div></div>
        <span class="patience-text"></span>
      </div>
      <div class="order-cover"></div>`;
    const needRefs = {};
    Object.keys(o.need).forEach(type => {
      const chip = ref.el.querySelector(`.need-chip[data-plant="${type}"]`);
      needRefs[type] = { chip, have: chip.querySelector('.have') };
    });
    ref.needRefs = needRefs;
    ref.nameText = ref.el.querySelector('.order-name-text');
    ref.role = ref.el.querySelector('.order-role');
    ref.title = ref.el.querySelector('.order-title-text');
    ref.rarity = ref.el.querySelector('.order-rarity');
    ref.rewardNum = ref.el.querySelector('.reward-num');
    ref.rewardEm = ref.el.querySelector('.order-reward em');
    ref.fill = ref.el.querySelector('.patience-fill');
    ref.patience = ref.el.querySelector('.patience-text');
    ref.cover = ref.el.querySelector('.order-cover');
    ref.identity = identity;
    setText(ref.nameText, identity.displayName);
    setText(ref.role, def.role);
    setText(ref.title, `「${o.title}」`);
    setText(ref.rarity, RARITY[o.rarity] ? RARITY[o.rarity].name : '');
    ref.contentKey = `${identity.visitNo}|${identity.displayName}|${identity.paletteId}|${o.templateId}`;
  }

  function updateOrdersUI() {
    for (const id of CUSTOMER_ORDER) {
      const def = CUSTOMERS[id], o = state.orders[id], ref = orderRefs[id];
      const identity = state.customerIdentities[id];
      if (!o || !identity) continue;
      const contentKey = `${identity.visitNo}|${identity.displayName}|${identity.paletteId}|${o.templateId}`;
      if (ref.contentKey !== contentKey) rebuildOrderCard(id);
      toggleClass(ref.el, 'is-away', o.status === 'away');
      toggleClass(ref.el, 'is-happy', o.status === 'happy');
      toggleClass(ref.el, 'is-coming', o.status === 'coming');
      toggleClass(ref.el, 'is-leaving', o.status === 'leaving');
      const isTarget = !!(ui.hover && ui.hover.kind === 'customer' && ui.hover.id === id && ui.hover.inReach);
      toggleClass(ref.el, 'is-target', isTarget);
      for (const type of Object.keys(o.need)) {
        const need = o.need[type];
        const inv = state.inventory[type] || 0;
        setText(ref.needRefs[type].have, String(Math.min(inv, need)));
        toggleClass(ref.needRefs[type].chip, 'complete', inv >= need);
      }
      const reward = Logic.getReward(state, id);
      setText(ref.rewardNum, '+' + reward);
      const mult = Logic.getRewardMultiplier(state);
      setText(ref.rewardEm, `+${o.exp} 经验${reward > o.reward ? ` · ×${mult.toFixed(2)}` : ''}`);
      if (o.status === 'active') {
        const max = Logic.getPatienceMax(state, id);
        const remain = Logic.getOrderRemaining(state, id);
        const pct = clamp((remain / max) * 100, 0, 100);
        const w = pct.toFixed(1) + '%';
        if (ref.fill.__lastWidth !== w) { ref.fill.style.width = w; ref.fill.__lastWidth = w; }
        toggleClass(ref.fill, 'low', pct < 25);
        setText(ref.patience, `耐心 ${Math.ceil(remain)}s`);
        setText(ref.cover, '');
      } else if (o.status === 'happy') {
        if (ref.fill.__lastWidth !== '100%') { ref.fill.style.width = '100%'; ref.fill.__lastWidth = '100%'; }
        toggleClass(ref.fill, 'low', false);
        setText(ref.patience, '交付成功');
        setText(ref.cover, `💐 交付成功！\n${def.emoji} ${identity.displayName}开心地抱着花，准备回家啦～`);
      } else if (o.status === 'coming') {
        if (ref.fill.__lastWidth !== '0%') { ref.fill.style.width = '0%'; ref.fill.__lastWidth = '0%'; }
        toggleClass(ref.fill, 'low', false);
        if (o.timer > 0) {
          setText(ref.patience, '即将到来');
          setText(ref.cover, '🚶 正在从入口走来…\n马上就到苔光花屋啦～');
        } else {
          setText(ref.patience, '正在来店');
          setText(ref.cover, '🚶 正在走进铃兰街…\n找到苔光花屋就来等你～');
        }
      } else if (o.status === 'leaving') {
        if (ref.fill.__lastWidth !== '0%') { ref.fill.style.width = '0%'; ref.fill.__lastWidth = '0%'; }
        toggleClass(ref.fill, 'low', false);
        if (o.outcome === 'completed') {
          setText(ref.patience, '正在离开');
          setText(ref.cover, `🌷 ${def.emoji} ${identity.displayName}抱着花走出花店啦\n正从出口离开铃兰街～`);
        } else {
          setText(ref.patience, '正要离开');
          setText(ref.cover, `🍃 ${def.emoji} ${identity.displayName}等得太久，先离开花店了\n稍后还会再来的～`);
        }
      } else {
        if (ref.fill.__lastWidth !== '0%') { ref.fill.style.width = '0%'; ref.fill.__lastWidth = '0%'; }
        toggleClass(ref.fill, 'low', false);
        setText(ref.patience, '稍后再来');
        setText(ref.cover, o.outcome === 'expired'
          ? `🍃 ${def.emoji} ${identity.displayName}已经离开铃兰街了\n稍等一会儿还会再来～`
          : `🏡 ${def.emoji} ${identity.displayName}已经离开铃兰街了\n马上还会从入口再来的～`);
      }
    }
  }

  /* ============================== 底部花种栏 ============================== */
  const seedBar = $('#seedBar');
  const seedRefs = {};
  PLANT_ORDER.forEach((id, i) => {
    const def = PLANTS[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seed-card' + (id === state.selectedSeed ? ' selected' : '');
    btn.dataset.plant = id;
    btn.title = `${def.name}：${def.cost} 金，${def.growTime} 秒成熟 — ${def.desc}`;
    btn.innerHTML = `<span class="seed-key">${i + 1}</span><span class="seed-emoji">${def.emoji}</span><span class="seed-name">${def.name}</span><span class="seed-cost"><b>${def.cost}</b> 金</span><span class="seed-rarity rarity-${def.rarity}">${RARITY[def.rarity].name}</span><span class="seed-lock"><b aria-hidden="true">🔒</b><em>${def.unlock.text}</em></span>`;
    btn.addEventListener('click', () => {
      if (state.phase !== 'playing' || ui.shopOpen) return;
      selectSeed(id);
      requestPointerLockSafe();
    });
    seedBar.appendChild(btn);
    seedRefs[id] = btn;
  });

  function refreshSeedBarUI() {
    for (const pid of PLANT_ORDER) {
      const def = PLANTS[pid], btn = seedRefs[pid];
      if (!btn) continue;
      const unlocked = Logic.isPlantUnlocked(state, pid);
      toggleClass(btn, 'selected', unlocked && state.selectedSeed === pid);
      toggleClass(btn, 'poor', unlocked && state.coins < def.cost);
      toggleClass(btn, 'is-locked', !unlocked);
      btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      btn.title = unlocked
        ? `${def.name}（${RARITY[def.rarity].name}）：${def.cost} 金，${def.growTime} 秒成熟 — ${def.desc}`
        : `🔒 ${def.name}（${RARITY[def.rarity].name}）— ${def.unlock.text}后可用`;
    }
  }

  function selectSeed(id) {
    const def = PLANTS[id];
    if (!def) return false;
    if (!Logic.isPlantUnlocked(state, id)) {
      toast(`🔒 ${def.name} 尚未解锁 · ${def.unlock.text}后可以购买`, 'warn', 1900);
      return false;
    }
    if (!Logic.selectSeed(state, id)) return false;
    refreshSeedBarUI();
    return true;
  }

  /* ============================== 装饰小铺 ============================== */
  const decorGrid = $('#decorGrid');
  const decorRefs = {};
  const decorTints = {
    daisyPot: '#ffe9b8', steppingStone: '#dbe9ec', fence: '#ffe8d4', stool: '#ffe2c9',
    beePatch: '#fff2b5', canShelf: '#d7f2e9', scarecrow: '#ffe0cc', fireflyLamp: '#fff0bf',
    birdBath: '#d8f0f8', windChime: '#f4e3fb'
  };
  DECOR_ORDER.forEach(id => {
    const def = DECOR[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'decor-card' + (def.effect ? '' : ' is-pure');
    btn.dataset.decor = id;
    btn.style.setProperty('--tint', decorTints[id] || '#ffe7d1');
    btn.innerHTML =
      `<span class="owned-badge hidden"></span>
       <div class="decor-top"><span class="decor-emoji" aria-hidden="true">${def.emoji}</span><span class="decor-name">${def.name}</span><span class="decor-rarity rarity-${def.rarity}">${RARITY[def.rarity].name}</span></div>
       <div class="decor-desc">${def.desc}</div>
       <div class="decor-effect">${def.effectText}</div>
       <div class="decor-bottom"><span class="decor-price"><b>${def.price}</b>金</span><span class="decor-buy">选购</span></div>`;
    btn.addEventListener('click', () => chooseDecor(id));
    decorGrid.appendChild(btn);
    decorRefs[id] = { el: btn, badge: btn.querySelector('.owned-badge'), buy: btn.querySelector('.decor-buy') };
  });

  function refreshShopUI() {
    setText($('#shopCoins'), String(state.coins));
    for (const id of DECOR_ORDER) {
      const def = DECOR[id], ref = decorRefs[id];
      const owned = Logic.countDecor(state, id);
      const afford = state.coins >= def.price;
      const unlocked = Logic.isDecorUnlocked(state, id);
      toggleClass(ref.el, 'is-locked', !unlocked);
      toggleClass(ref.el, 'cannot-afford', unlocked && !afford);
      toggleClass(ref.badge, 'hidden', owned === 0);
      if (owned > 0) setText(ref.badge, `已布置 ×${owned}`);
      setText(ref.buy, !unlocked ? def.unlock.text : (afford ? '选购' : '金币不足'));
      ref.el.title = unlocked
        ? `${def.name}（${RARITY[def.rarity].name}）：${def.price} 金 — ${def.effectText}`
        : `🔒 ${def.name}（${RARITY[def.rarity].name}）— ${def.unlock.text}后可用`;
    }
  }

  function openDecorShop() {
    if (state.phase !== 'playing' || ui.shopOpen) return;
    setMobileOrdersOpen(false);
    clearTouchState();
    ui.shopOpen = true;
    cancelPlacement(true);
    ui.hover = null;
    world.clearGhost();
    world.setFocus(null);
    refreshShopUI();
    $('#decorShop').classList.remove('hidden');
    $('#lockHint').classList.add('hidden');
    hidePrompt();
    // 放开鼠标，让玩家可以点击商品
    if (document.pointerLockElement === canvas) {
      try { document.exitPointerLock(); } catch (e) {}
    }
  }

  function closeDecorShop(relock) {
    if (!ui.shopOpen) return;
    ui.shopOpen = false;
    $('#decorShop').classList.add('hidden');
    if (relock && state.phase === 'playing') requestPointerLockSafe();
  }

  function chooseDecor(type) {
    if (state.phase !== 'playing' || !ui.shopOpen) return;
    const def = DECOR[type];
    if (!def) return;
    if (!Logic.isDecorUnlocked(state, type)) {
      toast(`🔒 ${def.name} 尚未解锁 · ${def.unlock.text}后可以购买`, 'warn', 2000);
      return;
    }
    if (state.coins < def.price) {
      toast(`金币不足，还差 ${def.price - state.coins} 金`, 'warn');
      return;
    }
    closeDecorShop(false);
    ui.placementType = type;
    ui.ghost = null;
    requestPointerLockSafe();
    toast(`${def.emoji} 已选好「${def.name}」，把准星对准想摆放的地面吧～`, 'flower', 2200);
  }

  /* ============================== 摆放 / 收回装饰 ============================== */
  function placementReasonText(reason) {
    switch (reason) {
      case 'zone': return '这里放不下，试试花店室内、门前展示区或二楼花房';
      case 'blocked': return '这里被花圃或家具占了，换个位置吧';
      case 'occupied': return '这里已经有别的装饰啦';
      case 'player': return '不要放在自己脚下哦，往旁边挪一点';
      case 'locked_floor': return '二楼花房还没有扩建呢';
      case 'locked_item': return '这个装饰还没有解锁，升级后再来看看吧';
      case 'coins': return '金币不足';
      case 'aim': return '把准星对准能摆放的地面';
      default: return '这里不能摆放';
    }
  }

  function cancelPlacement(silent) {
    if (!ui.placementType && !ui.ghost) return;
    ui.placementType = null;
    ui.ghost = null;
    world.clearGhost();
    if (!silent) toast('已取消摆放', 'info', 1300);
  }

  function tryPlaceCurrentGhost() {
    if (!ui.placementType) return;
    const g = ui.ghost;
    const type = ui.placementType, def = DECOR[type];
    if (!g || !g.hasPos) { toast('把准星对准地面，再放下装饰哦', 'warn'); return; }
    if (!g.valid) {
      if (g.reason === 'coins') toast(`金币不足，还差 ${def.price - state.coins} 金`, 'warn');
      else toast(placementReasonText(g.reason), 'warn');
      return;
    }
    const res = Logic.tryPlaceDecor(state, type, g.x, g.z, g.floor);
    if (!res.ok) {
      if (res.reason === 'coins') toast(`金币不足，还差 ${res.need} 金`, 'warn');
      else toast(placementReasonText(res.reason), 'warn');
      return;
    }
    const y = (g.floor === 1 ? H : 0) + 0.35;
    world.spawnBurst({ x: g.x, y, z: g.z }, ['#ffbfd1', '#ffe17a', '#b9efd1', '#fff8eb'], 24, { life: 0.95, spread: 0.8, up: 1.15, size: 0.11 });
    toast(`${def.emoji} 已布置「${def.name}」· −${def.price} 金`, 'good');
    ui.placementType = null;
    ui.ghost = null;
    world.clearGhost();
    refreshShopUI();
    persistNow('place_decor');
  }

  function tryReclaim() {
    if (state.phase !== 'playing' || ui.shopOpen) return;
    raycaster.setFromCamera(CENTER, world.camera);
    const roots = [];
    for (const v of world.decorVisuals.values()) roots.push(v.root);
    if (!roots.length) { toast('这里没有可以收回的装饰～', 'info', 1500); return; }
    const hits = raycaster.intersectObjects(roots, true);
    const hit = hits.find(h => h.distance <= 3.8);
    if (!hit) { toast('对准想收回的装饰再按右键哦', 'info', 1600); return; }
    let obj = hit.object;
    while (obj && !obj.userData.uid) obj = obj.parent;
    if (!obj) return;
    const uid = obj.userData.uid;
    const item = state.placedDecor.find(d => d.uid === uid);
    if (!item) return;
    const itemFloor = item.floor === 1 ? H : 0;
    if (Math.abs(itemFloor - player.y) > 1.0) { toast('先走到和它同一层再收回吧', 'info', 1600); return; }
    const def = DECOR[item.type];
    const res = Logic.removeDecor(state, uid);
    if (res.ok) {
      world.spawnBurst({ x: item.x, y: itemFloor + 0.3, z: item.z }, ['#ffc3d4', '#fff0b3', '#d6f1e4'], 14, { life: 0.7, spread: 0.65, up: 1.0, size: 0.09 });
      toast(`已收回「${def.name}」· 返还 ${res.refund} 金`, 'good');
      persistNow('remove_decor');
    }
  }

  /* ============================== 第一人称交互 ============================== */
  function formatMissing(missing) {
    return Object.keys(missing).map(type => `${PLANTS[type].emoji}${PLANTS[type].name}×${missing[type]}`).join('  ');
  }

  function interact(targetOverride) {
    if (state.phase !== 'playing' || ui.shopOpen) return;
    if (ui.placementType) return;
    const h = targetOverride || ui.hover;
    if (!h) return;
    if (!h.inReach) { toast('再走近一点吧～', 'info', 1300); return; }

    if (h.kind === 'plot') {
      const before = state.plots[h.index] && state.plots[h.index].crop ? state.plots[h.index].crop.type : null;
      const res = Logic.interactPlot(state, h.index);
      const spot = PLOT_SPOTS[h.index];
      const baseY = spot.floor === 1 ? H : 0;
      if (res.ok && res.action === 'plant') {
        const def = PLANTS[res.type];
        world.spawnBurst({ x: spot.x, y: baseY + 0.5, z: spot.z }, ['#b8eb9a', '#e6f8be', '#fff6c7'], 11, { life: 0.6, spread: 0.42, up: 0.7, size: 0.075, gravity: 1.7 });
        toast(`🌱 种下 ${def.emoji} ${def.name} · −${res.cost} 金`, 'info', 1800);
        persistNow('plant');
      } else if (res.ok && res.action === 'harvest') {
        const def = PLANTS[res.type];
        world.spawnBurst({ x: spot.x, y: baseY + 0.78, z: spot.z }, [def.color, def.accent, '#ffe172', '#fff8dc'], 22, { life: 0.95, spread: 0.62, up: 1.25, size: 0.1 });
        toast(`收获 ${def.emoji} ${def.name} ×1${res.bonus ? ` · 蜜源花丛额外 +${res.bonus} 金` : ''}`, 'good', 2400);
        persistNow('harvest');
      } else if (res.ok) {
        // 不应发生，但兜底
      } else if (res.reason === 'coins') {
        toast(`金币不足，还差 ${res.need} 金`, 'warn', 1900);
      } else if (res.reason === 'growing') {
        const def = PLANTS[state.plots[h.index].crop.type];
        toast(`${def.emoji} ${def.name}还在长大，再等 ${Math.ceil(res.remaining)} 秒吧`, 'warn', 1700);
      } else if (res.reason === 'occupied') {
        const def = PLANTS[state.plots[h.index].crop.type];
        toast(`这里已经种着${def.name}啦`, 'warn', 1500);
      } else if (res.reason === 'ripe') {
        toast('这朵花已经成熟啦，快收获吧', 'info', 1500);
      } else if (res.reason === 'locked') {
        toast('这格花圃还没有开放，先扩建花店吧', 'warn', 1700);
      } else if (res.reason === 'locked_seed') {
        toast(`🔒 ${PLANTS[state.selectedSeed].name} 尚未解锁`, 'warn', 1700);
      }
    } else if (h.kind === 'customer') {
      const def = CUSTOMERS[h.id];
      const identity = state.customerIdentities[h.id];
      const res = Logic.deliverOrder(state, h.id);
      if (res.ok) {
        const spot = CUSTOMER_SPOTS[h.id];
        world.spawnBurst({ x: spot.x, y: 1.05, z: spot.z + 0.1 }, ['#ff8fae', '#ffc1d1', '#ffe27a', '#fff5e0', '#b6e7cf'], 28, { life: 1.15, spread: 0.54, up: 1.25, size: 0.11, gravity: 1.9 });
        toast(`💐 交付成功！${def.emoji}${identity.displayName}的「${res.title}」· +${res.reward} 金 · +${res.exp} 经验`, 'good', 3000);
        refreshSeedBarUI();
        persistNow('deliver');
      } else if (res.reason === 'missing') {
        toast(`花礼还不齐，还差：${formatMissing(res.missing)}`, 'warn', 2000);
      } else {
        toast('客人现在不在等这份委托，稍后再来吧', 'info', 1600);
      }
    } else if (h.kind === 'expand') {
      const res = Logic.expandGarden(state);
      if (res.ok) {
        // 粒子与围栏收起由 world.syncState 的扩建状态变化统一处理
        toast('✨ 扩建成功！二层阳光花房开放啦，新增 3 格花圃', 'good', 3200);
        persistNow('expand');
      } else if (res.reason === 'decor') {
        toast('还差一步：先布置至少 1 件装饰，才能扩建花店', 'warn', 2300);
      } else if (res.reason === 'coins') {
        toast(`扩建需要 ${GAME.expansionCost} 金，还差 ${res.need} 金`, 'warn', 2200);
      }
    }
  }

  function handleLogicEvents() {
    const events = Logic.drainEvents(state);
    let shouldSave = false;
    for (const ev of events) {
      if (ev.type === 'orderExpired') {
        const def = CUSTOMERS[ev.customer];
        const identity = state.customerIdentities[ev.customer];
        toast(`${def.emoji} ${identity.displayName}等得太久，先离开花店了，稍后还会再来～`, 'warn', 2500);
      } else if (ev.type === 'orderArrived') {
        const def = CUSTOMERS[ev.customer];
        const identity = state.customerIdentities[ev.customer];
        toast(`${def.emoji} ${identity.displayName}走进苔光花屋啦，「${state.orders[ev.customer].title}」正在等你～`, 'flower', 2200);
      } else if (ev.type === 'orderReturned') {
        const def = CUSTOMERS[ev.customer];
        const identity = state.customerIdentities[ev.customer];
        toast(`${def.emoji} 新客人${identity.displayName}来到铃兰街入口啦，正往花店走来～`, ev.previous === 'expired' ? 'flower' : 'info', 1900);
        shouldSave = true;
      } else if (ev.type === 'levelUp') {
        toast(`⭐ 升到 Lv.${ev.level}！多余经验会保留到下一级～`, 'good', 2800);
        shouldSave = true;
      } else if (ev.type === 'unlocked') {
        const kindLabel = ev.kind === 'plant' ? '新花种' : ev.kind === 'decor' ? '新装饰' : '新订单模板';
        toast(`🔓 ${kindLabel}「${ev.name}」解锁啦！${ev.condition}`, 'flower', 2600);
        refreshSeedBarUI();
        refreshShopUI();
        shouldSave = true;
      } else if (ev.type === 'emergencyGrant') {
        toast(`💛 街坊送来了 ${ev.amount} 金应急种子钱，去买点花种吧！`, 'good', 2800);
        shouldSave = true;
      }
    }
    if (shouldSave) persistNow('logic_event');
  }

  /* ============================== 暂停 / 继续 ============================== */
  const keys = Object.create(null);
  let suppressEscapeUntil = 0;

  function clearKeys() { for (const k of Object.keys(keys)) keys[k] = false; }

  function requestPointerLockSafe() {
    if (IS_MOBILE) {
      ui.lockHint = false;
      return;
    }
    if (!canvas.requestPointerLock) { ui.lockHint = true; ui.lockUnavailable = true; return; }
    try {
      const res = canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => { ui.lockUnavailable = true; ui.lockHint = true; });
      }
    } catch (err) {
      ui.lockUnavailable = true;
      ui.lockHint = true;
    }
  }

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    ui.locked = locked;
    if (locked) {
      ui.lockHint = false;
      ui.lockUnavailable = false;
    } else if (state.phase === 'playing' && !ui.shopOpen) {
      suppressEscapeUntil = performance.now() + 350;
      pauseGame();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    ui.lockUnavailable = true;
    ui.lockHint = true;
  });

  function pauseGame() {
    if (state.phase !== 'playing') return;
    Logic.pauseGame(state);
    setMobileOrdersOpen(false);
    clearTouchState();
    cancelPlacement(true);
    clearKeys();
    ui.dragging = false;
    ui.hover = null;
    world.setFocus(null);
    $('#pauseScreen').classList.remove('hidden');
    $('#lockHint').classList.add('hidden');
    hidePrompt();
    if (document.pointerLockElement === canvas) {
      try { document.exitPointerLock(); } catch (e) {}
    }
    persistNow('pause');
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    Logic.resumeGame(state);
    $('#pauseScreen').classList.add('hidden');
    requestPointerLockSafe();
    persistNow('resume');
  }

  function showGameHud() {
    $('#pauseScreen').classList.add('hidden');
    $('#startScreen').classList.add('hidden');
    $('#hud').classList.remove('hidden');
  }

  function startPlaying() {
    if (state.phase !== 'start') return;
    // “开始经营”/“重新开始”：丢弃旧存档，从 Lv.1、40 金的全新初始状态开始。
    restartConfirmUntil = 0;
    if (persistenceEnabled) Save.clearLocal(window.localStorage);
    adoptState(Logic.createState());
    pendingLoadResult = null;
    Logic.startGame(state);
    clearTouchState();
    setMobileOrdersOpen(false);
    showGameHud();
    resetPlayerFromState();
    refreshSeedBarUI();
    refreshShopUI();
    updateHudNow(true);
    updateOrdersUI();
    if (IS_MOBILE) {
      toast('🌷 欢迎来到苔光花屋！拖动屏幕看四周，用左下方向键走到花圃边，点右下「互动」种花吧～', 'flower', 3600);
    } else {
      toast('🌷 欢迎来到苔光花屋！先选花种，走近花圃按 E 或左键种花；客人们正从铃兰街入口走来～', 'flower', 3600);
    }
    persistNow('start');
    requestPointerLockSafe();
  }

  function requestStartFromButton() {
    if (state.phase !== 'start') return;
    if (pendingLoadResult && pendingLoadResult.ok && performance.now() > restartConfirmUntil) {
      restartConfirmUntil = performance.now() + 3200;
      $('#startBtn').textContent = '确认重新开始？再点一次';
      $('#startBtn').classList.add('needs-confirm');
      $('#saveNotice').textContent = '重新开始会清除当前存档，回到 Lv.1 与 40 金。3 秒内再次点击确认，或点「继续经营」保留进度。';
      $('#saveNotice').classList.remove('hidden');
      setTimeout(() => {
        if (state.phase === 'start' && performance.now() >= restartConfirmUntil) {
          restartConfirmUntil = 0;
          updateStartScreenSaveState();
        }
      }, 3300);
      return;
    }
    startPlaying();
  }

  function continueGame() {
    if (state.phase !== 'start') return;
    const loaded = Save.loadLocal(window.localStorage);
    if (!loaded.ok) { updateStartScreenSaveState(); return; }
    adoptState(loaded.state);
    state.phase = 'playing';
    state.events = [];
    pendingLoadResult = null;
    restartConfirmUntil = 0;
    clearTouchState();
    clearKeys();
    setMobileOrdersOpen(false);
    showGameHud();
    resetPlayerFromState();
    refreshSeedBarUI();
    refreshShopUI();
    updateHudNow(true);
    updateOrdersUI();
    hidePrompt();
    toast(`📖 已继续经营 · Lv.${state.level} · ${state.coins} 金 · 已完成 ${state.stats.completed} 位客人`, 'good', 2800);
    persistNow('continue');
    requestPointerLockSafe();
  }

  function updateStartScreenSaveState() {
    restartConfirmUntil = 0;
    const res = Save.loadLocal(window.localStorage);
    pendingLoadResult = res;
    const cont = $('#continueBtn'), start = $('#startBtn'), sum = $('#saveSummary'), notice = $('#saveNotice');
    if (!cont || !start) return;
    if (res.ok) {
      cont.classList.remove('hidden');
      start.textContent = '重新开始';
      start.classList.remove('needs-confirm');
      start.classList.add('is-restart');
      const s = res.state;
      sum.textContent = `继续上次经营 · Lv.${s.level} · ${s.coins} 金 · 已成交 ${s.stats.completed} 位客人`;
      sum.classList.remove('hidden');
      notice.classList.add('hidden');
      notice.textContent = '';
      try { cont.focus({ preventScroll: true }); } catch (err) {}
    } else {
      cont.classList.add('hidden');
      start.textContent = '开始经营';
      start.classList.remove('is-restart', 'needs-confirm');
      sum.classList.add('hidden');
      sum.textContent = '';
      if (res.message && res.reason !== 'missing') {
        notice.textContent = res.message;
        notice.classList.remove('hidden');
      } else {
        notice.classList.add('hidden');
        notice.textContent = '';
      }
      try { start.focus({ preventScroll: true }); } catch (err) {}
    }
  }

  function syncMirror() {
    state.player.x = player.x;
    state.player.z = player.z;
    state.player.y = player.y;
    state.player.yaw = player.yaw;
    state.player.pitch = player.pitch;
    state.player.floor = player.y > H * 0.5 ? 1 : 0;
  }

  /* ============================== HUD 更新 ============================== */
  const coinStat = document.querySelector('.coin-stat');
  const goalDecor = $('#goalDecor'), goalExpand = $('#goalExpand'), topGoal = $('#topGoal');
  const guideMain = $('#guideMain'), guideHint = $('#guideHint');

  function updateHudNow(silentBump) {
    setText($('#coinValue'), String(state.coins));
    setText($('#completedValue'), String(state.stats.completed));
    const unlocked = state.plots.reduce((n, p) => n + (p.unlocked ? 1 : 0), 0);
    setText($('#plotsValue'), `${unlocked} / 9`);
    const expNeeded = Logic.getExpNeeded(state);
    const maxLevel = state.level >= GAME.maxLevel;
    setText($('#levelValue'), `Lv.${state.level}`);
    setText($('#expValue'), maxLevel ? '已满级' : `${state.exp} / ${expNeeded}`);
    const expFill = $('#expFill');
    if (expFill) expFill.style.width = (maxLevel ? 100 : clamp(expNeeded > 0 ? state.exp / expNeeded * 100 : 0, 0, 100)).toFixed(1) + '%';
    toggleClass($('#levelBadge'), 'max-level', maxLevel);
    if (!silentBump && ui.lastCoins !== null && state.coins !== ui.lastCoins) {
      coinStat.classList.remove('bump');
      void coinStat.offsetWidth;
      coinStat.classList.add('bump');
    }
    ui.lastCoins = state.coins;

    refreshSeedBarUI();

    const decorDone = state.placedDecor.length > 0;
    const expandDone = state.expanded;
    toggleClass(goalDecor, 'done', decorDone);
    toggleClass(goalExpand, 'done', expandDone);
    toggleClass(topGoal, 'complete', decorDone && expandDone);
    setText(goalDecor.querySelector('.goal-dot'), decorDone ? '✓' : '1');
    setText(goalExpand.querySelector('.goal-dot'), expandDone ? '✓' : '2');

    let mode, main, hint;
    if (!decorDone) {
      mode = 'decor';
      main = '布置 1 件装饰';
      hint = '按 B 打开装饰小铺，挑选喜欢的装饰；准星对准地面，绿色就能放下。';
    } else if (!expandDone) {
      const ex = Logic.getExpandState(state);
      if (ex.ok) {
        mode = 'expand_ready';
        main = '可以扩建二层花房啦！';
        hint = '走到收银台上方的告示牌前，按 E / 左键花 120 金扩建。';
      } else {
        mode = 'expand_save:' + ex.need;
        main = '扩建二层阳光花房';
        hint = `已布置装饰，还差 ${ex.need} 金。继续完成花礼委托，凑够 120 金后去收银台上方的告示牌按 E 扩建。`;
      }
    } else {
      mode = 'done';
      main = '花店目标达成！';
      hint = '二层阳光花房已经开放～继续自由经营，把 9 格花圃都种满喜欢的花吧。';
    }
    if (ui.guideMode !== mode) {
      ui.guideMode = mode;
      setText(guideMain, main);
      setText(guideHint, hint);
    }
  }

  function hidePrompt() {
    const p = $('#prompt');
    if (!p.classList.contains('hidden')) p.classList.add('hidden');
    const c = $('#crosshair');
    c.className = 'crosshair';
  }

  function updatePromptUI() {
    const p = $('#prompt');
    const mainEl = $('#promptMain'), subEl = $('#promptSub'), cross = $('#crosshair');
    if (isPortraitViewport()) { hidePrompt(); return; }
    let main = '', sub = '', cls = '', hide = true;
    let crossHas = false, crossGood = false, crossBad = false;
    let customerAccent = '';

    if (state.phase === 'playing' && !ui.shopOpen) {
      if (ui.placementType) {
        hide = false;
        const def = DECOR[ui.placementType];
        const g = ui.ghost;
        const valid = !!(g && g.valid);
        main = `${def.emoji} 摆放「${def.name}」${valid && g && g.hasPos ? ' · 可以放下' : ''}`;
        if (!g || !g.hasPos) {
          sub = '把准星对准地面 · 左键放下 · 右键取消';
        } else if (valid) {
          sub = `左键放下 · 花费 ${def.price} 金 · 右键取消`;
        } else {
          let reason = placementReasonText(g.reason);
          if (g.reason === 'coins') reason += `（还差 ${def.price - state.coins} 金）`;
          sub = `${reason} · 右键取消`;
        }
        cls = valid && g && g.hasPos ? 'good place' : 'bad place';
        crossHas = true; crossGood = !!(valid && g && g.hasPos); crossBad = !crossGood;
      } else if (ui.hover) {
        const h = ui.hover;
        hide = false;
        if (h.kind === 'plot') {
          const plot = state.plots[h.index];
          const s = PLOT_SPOTS[h.index];
          if (!h.inReach) {
            main = `🌱 花圃 #${String(h.index + 1).padStart(2, '0')}`;
            sub = '再靠近一点就能照料它啦';
          } else if (!plot.crop) {
            const sd = PLANTS[state.selectedSeed];
            main = `${sd.emoji} 种下 ${sd.name} · ${sd.cost} 金`;
            if (state.coins >= sd.cost) {
              sub = '当前选中的花种 · 左键 / E 种植 · 按 1–5 换花种';
              cls = 'good';
              crossGood = true;
            } else {
              sub = `金币不足，还差 ${sd.cost - state.coins} 金 · 按 1–5 换一种花`;
              cls = 'warn';
            }
          } else {
            const cd = PLANTS[plot.crop.type];
            if (Logic.isRipe(plot)) {
              main = `${cd.emoji} ${cd.name}成熟啦 · 左键 / E 收获`;
              sub = '新鲜的花会放进收获篮，用来完成客人的花礼委托';
              cls = 'good';
              crossGood = true;
            } else {
              const rem = Math.ceil(cd.growTime - plot.crop.growth);
              main = `${cd.emoji} ${cd.name}正在长大… 还需 ${rem} 秒`;
              sub = '在花店里逛逛，或者再种几朵别的花吧';
              cls = 'warn';
            }
          }
          crossHas = true;
        } else if (h.kind === 'customer') {
          const def = CUSTOMERS[h.id];
          const o = state.orders[h.id];
          const identity = state.customerIdentities[h.id];
          if (o.status === 'active') {
            const missing = Logic.getMissing(state, h.id);
            const reward = Logic.getReward(state, h.id);
            customerAccent = (identity.palette && identity.palette.topDark) || def.color;
            if (!h.inReach) {
              main = `${def.emoji} ${identity.displayName} · ${def.role}`;
              sub = '走近一点再和 TA 说话吧';
            } else if (Object.keys(missing).length === 0) {
              main = `${def.emoji} 交付「${o.title}」· +${reward} 金 · +${o.exp} 经验`;
              sub = `左键 / E 把花交给${identity.displayName}，TA 会开心地跳起来`;
              cls = 'good';
              crossGood = true;
            } else {
              main = `${def.emoji} ${identity.displayName}还在等：${formatMissing(missing)}`;
              sub = `用左键 / E 交付${identity.displayName}的「${o.title}」· 完成可得 ${reward} 金 · +${o.exp} 经验`;
              cls = 'warn';
            }
            crossHas = true;
          } else {
            hide = true;
          }
        } else if (h.kind === 'expand') {
          const ex = Logic.getExpandState(state);
          if (ex.ok) {
            main = `✨ 扩建二层阳光花房 · ${GAME.expansionCost} 金`;
            sub = '左键 / E 扩建：移开楼梯口的围栏，新增 3 格花圃';
            cls = 'good';
            crossGood = true;
            crossHas = true;
            hide = false;
          } else if (ex.reason === 'coins') {
            main = `🏡 二层阳光花房 · 还差 ${ex.need} 金`;
            sub = `已布置装饰 · 扩建共需 ${GAME.expansionCost} 金，继续完成花礼委托吧`;
            cls = 'warn';
            crossHas = true;
            hide = false;
          } else if (ex.reason === 'decor') {
            main = '🏡 二层阳光花房 · 还差 1 件装饰';
            sub = '按 B 打开装饰小铺，先布置至少 1 件装饰吧';
            cls = 'warn';
            crossHas = true;
            hide = false;
          }
        }
      }
    }

    if (hide) {
      hidePrompt();
      return;
    }
    toggleClass(p, 'hidden', false);
    const promptClass = cls + (customerAccent ? ' customer' : '');
    if (p.__lastClass !== promptClass) {
      p.className = 'prompt' + (promptClass ? ' ' + promptClass : '');
      p.__lastClass = promptClass;
      if (p.classList.contains('hidden')) { /* 保持可见 */ }
    }
    if (customerAccent) p.style.setProperty('--customer-accent', customerAccent);
    setText(mainEl, main);
    setText(subEl, sub);
    let cname = 'crosshair';
    if (crossHas) cname += ' has-target';
    if (crossGood) cname += ' good';
    if (crossBad) cname += ' bad';
    if (cross.className !== cname) cross.className = cname;
  }

  // 鼠标锁定提示（仅当确实无法锁定鼠标或鼠标被释放时出现）
  function updateLockHintUI() {
    const hintEl = $('#lockHint');
    if (IS_MOBILE) {
      if (hintEl && !hintEl.classList.contains('hidden')) hintEl.classList.add('hidden');
      return;
    }
    const showHint = state.phase === 'playing' && !ui.shopOpen && ui.lockHint && !ui.locked;
    toggleClass(hintEl, 'hidden', !showHint);
    if (showHint) setText(hintEl, ui.lockUnavailable ? '🖱️ 按住左键拖动看看四周 · 点一下 / E 互动' : '🖱️ 点击画面继续 · 移动鼠标看看四周');
  }

  /* ============================== 悬停目标（屏幕中心射线） ============================== */
  function updateHover() {
    const targets = [];
    for (const v of world.plotVisuals) if (v.root.visible) targets.push(v.root);
    for (const id of CUSTOMER_ORDER) {
      if (state.orders[id].status === 'active' && world.customerVisuals[id].root.visible) targets.push(world.customerVisuals[id].root);
    }
    if (!state.expanded) targets.push(world.expander);

    world.camera.updateMatrixWorld();
    raycaster.setFromCamera(CENTER, world.camera);
    const hits = raycaster.intersectObjects(targets, true);
    let hover = null;
    for (const hit of hits) {
      let obj = hit.object;
      while (obj && !obj.userData.kind) obj = obj.parent;
      if (!obj) continue;
      const kind = obj.userData.kind;
      if (kind === 'plot') {
        const idx = obj.userData.index;
        const v = world.plotVisuals[idx];
        const sameFloor = v.floor === 0 ? player.y < 0.5 : player.y > H * 0.5;
        if (!sameFloor) continue;
        const dist = Math.hypot(player.x - v.x, player.z - v.z);
        hover = { kind: 'plot', index: idx, inReach: dist <= INTERACTION.plotReach, distance: dist };
        break;
      }
      if (kind === 'customer') {
        if (player.y > 0.5) continue;
        const id = obj.userData.customerId;
        if (state.orders[id].status !== 'active') continue;
        const s = CUSTOMER_SPOTS[id];
        const dist = Math.hypot(player.x - s.x, player.z - s.z);
        hover = { kind: 'customer', id, inReach: dist <= INTERACTION.customerReach, distance: dist };
        break;
      }
      if (kind === 'expand') {
        if (state.expanded || player.y > 0.5) continue;
        const inReach = hit.distance <= INTERACTION.expanderReach;
        hover = { kind: 'expand', inReach, distance: hit.distance };
        break;
      }
    }
    // 手机版：触屏瞄准不易精确，在前进方向附近自动选最合适的可互动目标，
    // 让提示、高亮光环和「互动」键实际操作的目标保持一致。
    if (IS_MOBILE) {
      const auto = getMobileAutoTarget();
      if (auto) hover = auto;
    }
    ui.hover = hover;

    if (hover && hover.inReach && !ui.placementType) {
      if (hover.kind === 'plot') world.setFocus({ kind: 'plot', index: hover.index });
      else if (hover.kind === 'customer') world.setFocus({ kind: 'customer', id: hover.id, ready: Object.keys(Logic.getMissing(state, hover.id)).length === 0 });
      else world.setFocus(null);
    } else {
      world.setFocus(null);
    }
  }

  /* ============================== 手机版：触屏方向键 / 互动键 / 自动辅助瞄准 ============================== */
  /* 手机版仅横屏游玩：竖屏时显示旋转提示，并在 frame() 中冻结全部模拟与输入；转回横屏自动继续。 */
  function isPortraitViewport() {
    // 微信 / 系统方向锁定时，视口会一直是竖屏：强制横屏模式通过 CSS 旋转让游戏按横屏工作，
    // 此时不再把它当成竖屏遮挡。
    return IS_MOBILE && forcedLandscapeDir === 0 && window.innerHeight > window.innerWidth;
  }
  function applyForcedLandscapeVars() {
    const r = document.documentElement;
    if (forcedLandscapeDir) {
      r.style.setProperty('--force-landscape-width', window.innerHeight + 'px');
      r.style.setProperty('--force-landscape-height', window.innerWidth + 'px');
      r.style.setProperty('--force-landscape-vw', window.innerWidth + 'px');
      r.style.setProperty('--force-landscape-vh', window.innerHeight + 'px');
    } else {
      r.style.removeProperty('--force-landscape-width');
      r.style.removeProperty('--force-landscape-height');
      r.style.removeProperty('--force-landscape-vw');
      r.style.removeProperty('--force-landscape-vh');
    }
  }
  function setForcedLandscape(dir) {
    if (!IS_MOBILE) return;
    forcedLandscapeDir = (dir === 90 || dir === -90) ? dir : 0;
    const r = document.documentElement;
    toggleClass(r, 'force-landscape', forcedLandscapeDir !== 0);
    toggleClass(r, 'force-landscape-reverse', forcedLandscapeDir === -90);
    applyForcedLandscapeVars();
    if (forcedLandscapeDir) {
      clearTouchState();
      clearKeys();
      ui.dragging = false;
      setMobileOrdersOpen(false);
    }
    world.resize();
    syncOrientationGate();
  }
  function syncOrientationGate() {
    if (!IS_MOBILE) return false;
    const r = document.documentElement;
    // 如果浏览器终于把真实视口转成了横屏，就把 CSS 强制横屏交还给系统横屏。
    if (forcedLandscapeDir && window.innerWidth >= window.innerHeight) {
      forcedLandscapeDir = 0;
      toggleClass(r, 'force-landscape', false);
      toggleClass(r, 'force-landscape-reverse', false);
      applyForcedLandscapeVars();
      world.resize();
    } else if (forcedLandscapeDir) {
      applyForcedLandscapeVars();
    }
    const blocked = isPortraitViewport();
    toggleClass(document.documentElement, 'awaiting-landscape', blocked);
    const gate = $('#rotateGate');
    if (gate) gate.setAttribute('aria-hidden', blocked ? 'false' : 'true');
    if (blocked) {
      clearTouchState();
      clearKeys();
      ui.dragging = false;
      setMobileOrdersOpen(false);
      world.setFocus(null);
      const hint = $('#rotateGateHint');
      if (hint) hint.textContent = IS_WECHAT
        ? '微信内无法自动转屏：点下方按钮强制横屏，再横握手机'
        : '横屏后：左下方向键移动 · 单指滑动看四周 · 右下「互动」';
    } else {
      const button = $('#rotateGateBtn');
      if (button) { button.disabled = false; button.textContent = ROTATE_BUTTON_LABEL; }
      const status = $('#rotateGateStatus');
      if (status) status.textContent = '';
    }
    return blocked;
  }

  async function requestLandscapeMode() {
    if (!IS_MOBILE) return;
    const status = $('#rotateGateStatus');
    const button = $('#rotateGateBtn');
    if (status) status.textContent = '';
    if (button) { button.disabled = true; button.textContent = '正在切换横屏…'; }
    if (!IS_WECHAT) {
      try {
        const root = document.documentElement;
        // 手机开启系统方向锁定时，仅物理转动不会改变网页方向：在用户点按的手势里
        // 请求全屏并锁定横屏（Android Chrome / Edge 支持；其他浏览器会优雅降级）。
        if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
          try { await root.requestFullscreen({ navigationUI: 'hide' }); }
          catch (err) { try { await root.requestFullscreen(); } catch (err2) {} }
        }
        if (screen.orientation && typeof screen.orientation.lock === 'function') {
          try { await screen.orientation.lock('landscape'); } catch (err) {}
        }
      } catch (err) {}
      // 等待浏览器应用方向变化 / 全屏尺寸。
      const started = performance.now();
      while (performance.now() - started < 1100 && isPortraitViewport()) {
        await new Promise(resolve => setTimeout(resolve, 90));
        world.resize();
        syncOrientationGate();
      }
      world.resize();
      syncOrientationGate();
    }
    if (isPortraitViewport()) {
      // 微信直接跳过原生请求（内置浏览器会拒绝）；系统方向锁定 / 部分 iPhone 在原生失败后
      // 也使用同一兜底：旋转整个游戏界面。即使手机和浏览器都固定在竖屏，横握手机也能玩。
      setForcedLandscape(90);
      toast(IS_WECHAT
        ? '📱 已强制横屏：请横握手机；方向反了可点顶部「↺ 反向横屏」。'
        : '📱 已用兼容模式强制横屏：请横握手机；方向反了可点顶部「↺ 反向横屏」。', 'info', 3000);
      return;
    }
    if (button) { button.disabled = false; button.textContent = ROTATE_BUTTON_LABEL; }
    if (status) status.textContent = '';
  }

  function clearTouchState() {
    touchState.up = false; touchState.down = false; touchState.left = false; touchState.right = false;
    document.querySelectorAll('.dpad-btn.active').forEach(b => b.classList.remove('active'));
  }

  function setMobileOrdersOpen(open) {
    ui.mobileOrdersOpen = !!open && IS_MOBILE && state.phase === 'playing' && !ui.shopOpen;
    toggleClass($('#hud'), 'mobile-orders-open', ui.mobileOrdersOpen);
    toggleClass($('#mobileOrdersBtn'), 'is-open', ui.mobileOrdersOpen);
  }

  const _mobileDir = new THREE.Vector3();
  function getMobileAutoTarget() {
    if (state.phase !== 'playing' || ui.shopOpen) return null;
    world.camera.getWorldDirection(_mobileDir);
    const fwd = _mobileDir;
    const eyeY = player.y + WORLD.eyeHeight;
    const pf = player.y < 0.12 ? 0 : (player.y > H - 0.12 ? 1 : -1);
    let best = null, bestScore = Infinity;
    function consider(target, px, py, pz, maxDist, minDot, weight) {
      const dx = px - player.x, dz = pz - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxDist) return;
      const dy = py - eyeY;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-5) return;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / len;
      if (dot < minDot) return;
      const score = dist - dot * weight;
      if (score < bestScore) { bestScore = score; best = target; }
    }
    for (const v of world.plotVisuals) {
      if (!v.root.visible || v.floor !== pf) continue;
      consider({ kind: 'plot', index: v.index, inReach: true }, v.x, v.baseY + 0.42, v.z, 2.15, 0.05, 0.72);
    }
    for (const id of CUSTOMER_ORDER) {
      if (pf !== 0 || state.orders[id].status !== 'active') continue;
      const v = world.customerVisuals[id];
      if (!v.root.visible) continue;
      consider({ kind: 'customer', id, inReach: true }, v.root.position.x, 0.84, v.root.position.z, 2.20, 0.08, 0.8);
    }
    if (!state.expanded && pf === 0) {
      const b = LAYOUT.expansionBoard;
      consider({ kind: 'expand', inReach: true }, b.x, b.y, b.z - 0.12, 3.7, 0.28, 1.0);
    }
    return best;
  }

  function mobileInteract() {
    if (state.phase !== 'playing' || ui.shopOpen) return;
    if (ui.placementType) { tryPlaceCurrentGhost(); return; }
    const h = (ui.hover && ui.hover.inReach) ? ui.hover : getMobileAutoTarget();
    if (h) interact(h);
    else toast('靠近花圃、客人或告示牌，再点「互动」吧～', 'info', 1700);
  }

  function mobileReclaim() {
    if (state.phase !== 'playing' || ui.shopOpen) return;
    if (ui.placementType) { cancelPlacement(false); return; }
    tryReclaim();
  }

  function updateMobileUI() {
    if (!IS_MOBILE) return;
    const interactBtn = $('#interactBtn');
    if (!interactBtn) return;
    const auto = (state.phase === 'playing' && !ui.shopOpen && !isPortraitViewport())
      ? ((ui.hover && ui.hover.inReach) ? ui.hover : getMobileAutoTarget())
      : null;
    toggleClass(interactBtn, 'ready', !!(ui.placementType || auto));
    setText(interactBtn.querySelector('.m-interact-label'), ui.placementType ? '放下' : '互动');
    toggleClass($('#mobileCancelPlacementBtn'), 'hidden', !ui.placementType);
    toggleClass($('#hud'), 'is-placing', !!ui.placementType);
    let waiting = 0, anyReady = false;
    for (const id of CUSTOMER_ORDER) {
      if (state.orders[id].status === 'active') waiting++;
      if (Logic.canDeliver(state, id)) anyReady = true;
    }
    const badge = $('#mobileOrdersBadge');
    setText(badge, String(waiting));
    toggleClass(badge, 'hidden', waiting === 0);
    toggleClass($('#mobileOrdersBtn'), 'has-ready', anyReady);
  }

  function initMobileControls() {
    document.querySelectorAll('.dpad-btn').forEach(btn => {
      const dir = btn.dataset.dir;
      if (!dir || !(dir in touchState)) return;
      const press = (e) => {
        e.preventDefault();
        if (state.phase !== 'playing' || ui.shopOpen || isPortraitViewport()) return;
        touchState[dir] = true;
        btn.classList.add('active');
        try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      };
      const release = (e) => {
        touchState[dir] = false;
        btn.classList.remove('active');
        try { btn.releasePointerCapture(e.pointerId); } catch (err) {}
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => { touchState[dir] = false; btn.classList.remove('active'); });
      btn.addEventListener('contextmenu', e => e.preventDefault());
    });

    const interactBtn = $('#interactBtn');
    if (interactBtn) {
      interactBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (state.phase !== 'playing' || ui.shopOpen || isPortraitViewport()) return;
        interactBtn.classList.add('pressed');
        mobileInteract();
      });
      ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(ev => {
        interactBtn.addEventListener(ev, () => interactBtn.classList.remove('pressed'));
      });
      interactBtn.addEventListener('contextmenu', e => e.preventDefault());
    }

    const ordersBtn = $('#mobileOrdersBtn');
    if (ordersBtn) ordersBtn.addEventListener('click', () => {
      if (state.phase !== 'playing' || ui.shopOpen) return;
      setMobileOrdersOpen(!ui.mobileOrdersOpen);
    });
    const pauseBtn = $('#mobilePauseBtn');
    if (pauseBtn) pauseBtn.addEventListener('click', () => { if (state.phase === 'playing') pauseGame(); });
    const cancelBtn = $('#mobileCancelPlacementBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', () => { if (state.phase === 'playing' && ui.placementType) cancelPlacement(false); });
    const reclaimBtn = $('#mobileReclaimBtn');
    if (reclaimBtn) reclaimBtn.addEventListener('click', () => { setMobileOrdersOpen(false); mobileReclaim(); });

    // 手机版：在 3D 画布上滑动看四周；摆放模式下轻点画布也可放下（平时请用右下互动键）
    let lookPointer = null, lastX = 0, lastY = 0, moved = 0, downAt = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (state.phase !== 'playing' || ui.shopOpen || isPortraitViewport()) return;
      if (lookPointer !== null) return;
      e.preventDefault();
      lookPointer = e.pointerId; lastX = e.clientX; lastY = e.clientY; moved = 0; downAt = performance.now();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookPointer) return;
      if (isPortraitViewport()) { lookPointer = null; return; }
      e.preventDefault();
      let dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      // 微信等竖屏视口下的 CSS 强制横屏：把屏幕（竖屏）方向的滑动换算成横屏游戏方向。
      if (forcedLandscapeDir === 90) { const sx = dx; dx = dy; dy = -sx; }
      else if (forcedLandscapeDir === -90) { const sx = dx; dx = -dy; dy = sx; }
      moved += Math.abs(dx) + Math.abs(dy);
      const sens = LOOK_SENSITIVITY.touch;
      player.yaw -= dx * sens;
      player.pitch = clamp(player.pitch - dy * sens, -1.25, 1.25);
    });
    const endLook = (e) => {
      if (e.pointerId !== lookPointer) return;
      const wasTap = moved < 8 && performance.now() - downAt < 450;
      lookPointer = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      if (wasTap && ui.placementType && state.phase === 'playing' && !ui.shopOpen) tryPlaceCurrentGhost();
    };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === lookPointer) lookPointer = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ============================== 摆放幽灵预览 ============================== */
  function updatePlacement() {
    if (!ui.placementType || state.phase !== 'playing' || ui.shopOpen) {
      if (world) world.clearGhost();
      ui.ghost = null;
      return;
    }
    // 在楼梯上不做摆放预览；只在一层或二层平地上摆放
    let floor = null;
    if (player.y < 0.12) floor = 0;
    else if (player.y > H - 0.12) floor = 1;
    if (floor === null) { ui.ghost = null; world.clearGhost(); return; }

    const def = DECOR[ui.placementType];
    world.camera.updateMatrixWorld();
    raycaster.setFromCamera(CENTER, world.camera);
    const ray = raycaster.ray;
    const planeY = (floor === 1 ? H : 0) + 0.012;
    let ghost = { type: ui.placementType, x: 0, z: 0, floor, valid: false, reason: 'aim', hasPos: false };
    if (Math.abs(ray.direction.y) > 1e-4) {
      const t = (planeY - ray.origin.y) / ray.direction.y;
      if (t > 0.2 && t < 8.5) {
        const snap = LAYOUT.decor.snap;
        const gx = Math.round((ray.origin.x + ray.direction.x * t) / snap) * snap;
        const gz = Math.round((ray.origin.z + ray.direction.z * t) / snap) * snap;
        const v = Logic.isDecorPositionValid(state, ui.placementType, gx, gz, floor);
        let valid = v.ok;
        let reason = v.reason || 'ok';
        if (valid && state.coins < def.price) { valid = false; reason = 'coins'; }
        ghost = { type: ui.placementType, x: gx, z: gz, floor, valid, reason, hasPos: true };
      }
    }
    ui.ghost = ghost;
    if (ghost.hasPos) world.setGhost(ghost.type, ghost.x, ghost.z, ghost.floor, ghost.valid);
    else world.clearGhost();
  }

  /* ============================== 鼠标视角 / 互动 ============================== */
  function lookByMouse(dx, dy) {
    const sens = LOOK_SENSITIVITY.desktop;
    player.yaw -= dx * sens;
    player.pitch = clamp(player.pitch - dy * sens, -1.25, 1.25);
  }

  document.addEventListener('mousemove', (e) => {
    if (IS_MOBILE) return;
    if (state.phase !== 'playing' || ui.shopOpen) return;
    if (document.pointerLockElement === canvas) {
      lookByMouse(e.movementX || 0, e.movementY || 0);
    } else if (ui.dragging) {
      const dx = e.movementX != null ? e.movementX : (e.clientX - ui.dragLastX);
      const dy = e.movementY != null ? e.movementY : (e.clientY - ui.dragLastY);
      ui.dragLastX = e.clientX; ui.dragLastY = e.clientY;
      ui.dragMoved += Math.abs(dx) + Math.abs(dy);
      lookByMouse(dx, dy);
    }
  });

  function handleLockedMouseDown(e) {
    if (e.button === 0) {
      e.preventDefault();
      if (ui.placementType) tryPlaceCurrentGhost();
      else interact();
    } else if (e.button === 2) {
      e.preventDefault();
      if (ui.placementType) cancelPlacement(false);
      else tryReclaim();
    }
  }

  canvas.addEventListener('mousedown', (e) => {
    if (IS_MOBILE) return;
    if (state.phase !== 'playing' || ui.shopOpen) return;
    if (document.pointerLockElement === canvas) {
      handleLockedMouseDown(e);
      return;
    }
    if (ui.lockUnavailable || !canvas.requestPointerLock) {
      // 无鼠标锁定能力的环境：按住左键拖动看四周；短点按 = 互动，右键 = 收回/取消
      if (e.button === 0) {
        ui.dragging = true; ui.dragMoved = 0; ui.dragLastX = e.clientX; ui.dragLastY = e.clientY;
      } else if (e.button === 2) {
        e.preventDefault();
        if (ui.placementType) cancelPlacement(false);
        else tryReclaim();
      }
      return;
    }
    requestPointerLockSafe();
  });

  document.addEventListener('mouseup', (e) => {
    if (IS_MOBILE) return;
    if (!ui.dragging) return;
    ui.dragging = false;
    if (e.button === 0 && ui.dragMoved < 5 && state.phase === 'playing' && !ui.shopOpen) {
      if (ui.placementType) tryPlaceCurrentGhost();
      else interact();
    }
  });
  document.addEventListener('contextmenu', (e) => {
    if (state.phase === 'playing' || ui.shopOpen) e.preventDefault();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (performance.now() < suppressEscapeUntil) return;
      if (ui.shopOpen) { e.preventDefault(); closeDecorShop(true); return; }
      if (state.phase === 'playing') { e.preventDefault(); pauseGame(); return; }
      if (state.phase === 'paused') { e.preventDefault(); resumeGame(); return; }
      return;
    }
    if (state.phase === 'start') {
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        // 焦点在按钮上时让浏览器原生 click（“重新开始”需要用户明确点它）。
        if (e.target && e.target.closest && e.target.closest('button')) return;
        e.preventDefault();
        if (pendingLoadResult && pendingLoadResult.ok) continueGame();
        else startPlaying();
      }
      return;
    }
    if (ui.shopOpen) {
      if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); closeDecorShop(true); }
      return;
    }
    if (state.phase !== 'playing') return;

    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      keys[e.code] = true;
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyB') { e.preventDefault(); openDecorShop(); return; }
    if (e.code === 'KeyE') { e.preventDefault(); interact(); return; }
    const digitMap = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 };
    if (digitMap[e.code] !== undefined) {
      e.preventDefault();
      selectSeed(PLANT_ORDER[digitMap[e.code]]);
      return;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      keys[e.code] = false;
    }
  });
  window.addEventListener('blur', () => { clearKeys(); clearTouchState(); });

  function updateMovement(dt) {
    if (ui.shopOpen) { player.moving = false; return; }
    const forward = ((keys.KeyW || touchState.up) ? 1 : 0) - ((keys.KeyS || touchState.down) ? 1 : 0);
    const strafe = ((keys.KeyD || touchState.right) ? 1 : 0) - ((keys.KeyA || touchState.left) ? 1 : 0);
    if (forward === 0 && strafe === 0) {
      player.moving = false;
      player.moveAmount = 0;
      return;
    }
    const speed = WORLD.walkSpeed;
    const d = Physics.displacement(player.yaw, forward, strafe, speed, dt);
    const totalDist = Math.hypot(d.dx, d.dz);
    if (totalDist < 1e-6) { player.moving = false; return; }
    // 细分子步，防止低帧率时穿过栏杆或门框
    const steps = Math.max(1, Math.ceil(totalDist / 0.055));
    const sx = d.dx / steps, sz = d.dz / steps;
    let movedDist = 0;
    let prevX = player.x, prevZ = player.z;
    for (let i = 0; i < steps; i++) {
      Physics.step(state, player, sx, sz);
      const moved = Math.hypot(player.x - prevX, player.z - prevZ);
      movedDist += moved;
      prevX = player.x; prevZ = player.z;
    }
    player.moving = movedDist > 1e-5;
    // 更平稳的步态：约 2Hz 的轻微起伏（配合 world.applyCamera 里的 ±5mm 幅度）
    if (player.moving) player.walkPhase += movedDist * 4.4;
    player.moveAmount = player.moving ? 1 : 0;
    // 走路声/脚步粒子可以后续扩展；现在只更新位置与状态
  }

  /* ============================== 帧循环 ============================== */
  let lastFrame = performance.now();
  let worldTime = 0;
  let hudTimer = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    worldTime += dt;
    const blockedByPortrait = isPortraitViewport();

    if (state.phase === 'playing' && !ui.shopOpen && !blockedByPortrait) {
      let remaining = dt * ui.timeScale;
      while (remaining > 1e-6) {
        const step = Math.min(remaining, 0.05);
        Logic.update(state, step);
        remaining -= step;
      }
      handleLogicEvents();
    }

    if (state.phase === 'start') {
      world.setPreviewCamera(worldTime);
      world.setFocus(null);
      world.clearGhost();
      ui.hover = null;
    } else {
      if (state.phase === 'playing' && !ui.shopOpen && !blockedByPortrait) {
        updateMovement(dt);
        syncMirror();
      }
      world.applyCamera(player, dt);
      if (state.phase === 'playing' && !ui.shopOpen && !blockedByPortrait) {
        updatePlacement();
        updateHover();
      } else if (state.phase === 'paused' || (state.phase === 'playing' && (ui.shopOpen || blockedByPortrait))) {
        ui.hover = null;
        world.setFocus(null);
        world.clearGhost();
        ui.ghost = null;
      }
    }

    // 世界动态（花、客人、装饰、粒子、云、扩建告示牌等）
    world.syncState(state, worldTime, dt, player);

    // 界面更新
    hudTimer -= dt;
    updatePromptUI();
    updateLockHintUI();
    updateMobileUI();
    if (hudTimer <= 0) {
      hudTimer = 0.05;
      updateHudNow(false);
      updateOrdersUI();
      if (ui.shopOpen) refreshShopUI();
    }

    // 定期兜底：顾客行走、耐心流逝、作物生长等非按键进度也随存档保存。
    if (state.phase === 'playing' && now - lastAutoSaveAt > 5000) {
      lastAutoSaveAt = now;
      persistNow('periodic');
    }

    world.render();
  }

  /* ============================== 启动事件绑定 ============================== */
  $('#startBtn').addEventListener('click', requestStartFromButton);
  $('#continueBtn').addEventListener('click', continueGame);
  $('#resumeBtn').addEventListener('click', resumeGame);
  const rotateGateBtn = $('#rotateGateBtn');
  if (rotateGateBtn) rotateGateBtn.addEventListener('click', requestLandscapeMode);
  const forceReverseBtn = $('#mobileForceReverseBtn');
  if (forceReverseBtn) forceReverseBtn.addEventListener('click', () => { if (forcedLandscapeDir) setForcedLandscape(-forcedLandscapeDir); });
  const forceExitBtn = $('#mobileForceExitBtn');
  if (forceExitBtn) forceExitBtn.addEventListener('click', () => { if (forcedLandscapeDir) setForcedLandscape(0); });
  $('#closeShopBtn').addEventListener('click', () => closeDecorShop(true));
  $('#decorBtn').addEventListener('click', () => {
    if (state.phase === 'playing' && !ui.shopOpen) openDecorShop();
  });
  window.addEventListener('resize', () => { world.resize(); if (IS_MOBILE) syncOrientationGate(); });
  const handleViewportRotation = () => {
    setTimeout(() => {
      world.resize();
      if (IS_MOBILE) syncOrientationGate();
    }, 160);
  };
  window.addEventListener('orientationchange', handleViewportRotation);
  if (screen.orientation && typeof screen.orientation.addEventListener === 'function') {
    screen.orientation.addEventListener('change', handleViewportRotation);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearKeys(); clearTouchState();
      persistNow('visibility_hidden');
    }
  });
  window.addEventListener('pagehide', () => persistNow('pagehide'));
  window.addEventListener('beforeunload', () => persistNow('beforeunload'));
  if (IS_MOBILE) { initMobileControls(); syncOrientationGate(); }

  // 初始化
  updateStartScreenSaveState();
  updateHudNow(true);
  updateOrdersUI();
  world.setPreviewCamera(0);
  world.camera.updateMatrixWorld();
  world.syncState(state, 0, 0, player);
  world.render();
  requestAnimationFrame((t) => { lastFrame = t; frame(t); });

  /* ============================== 调试 / 自动化测试入口 ============================== */
  function lookAtPoint(x, y, z) {
    const eyeY = player.y + WORLD.eyeHeight;
    const dx = x - player.x, dy = y - eyeY, dz = z - player.z;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.25, 1.25);
  }

  const debugApi = {
    state, player, ui, world, data: D, logic: Logic, physics: Physics, lookSensitivity: LOOK_SENSITIVITY,
    start() { startPlaying(); return state.phase; },
    teleport(x, z, opts) {
      opts = opts || {};
      player.x = x; player.z = z;
      if (opts.y !== undefined) player.y = opts.y;
      if (opts.yaw !== undefined) player.yaw = opts.yaw;
      if (opts.pitch !== undefined) player.pitch = opts.pitch;
      syncMirror();
      world.camera.updateMatrixWorld();
      world.applyCamera(player, 0, true);
      world.camera.updateMatrixWorld();
      return { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    },
    lookAt(x, y, z) { lookAtPoint(x, y, z); world.applyCamera(player, 0, true); world.camera.updateMatrixWorld(); return { yaw: player.yaw, pitch: player.pitch }; },
    aimAt(kind, target) {
      if (kind === 'plot') {
        const s = PLOT_SPOTS[target];
        lookAtPoint(s.x, (s.floor === 1 ? H : 0) + 0.30, s.z);
      } else if (kind === 'customer') {
        const s = CUSTOMER_SPOTS[target];
        lookAtPoint(s.x, 0.82, s.z);
      } else if (kind === 'expand') {
        const b = LAYOUT.expansionBoard;
        lookAtPoint(b.x, b.y, b.z - 0.12);
      }
      world.applyCamera(player, 0, true); world.camera.updateMatrixWorld();
      return { yaw: player.yaw, pitch: player.pitch };
    },
    interact() { interact(); },
    mobileInteract() { mobileInteract(); },
    mobileAutoTarget() { return getMobileAutoTarget(); },
    selectSeed(id) { selectSeed(id); },
    openShop() { openDecorShop(); },
    chooseDecor(type) { chooseDecor(type); },
    closeShop() { closeDecorShop(true); },
    placeGhost() { tryPlaceCurrentGhost(); },
    cancelPlacement() { cancelPlacement(false); },
    setTimeScale(v) { ui.timeScale = Math.max(0.1, Number(v) || 1); return ui.timeScale; },
    setPersistenceEnabled(enabled) { persistenceEnabled = !!enabled; return persistenceEnabled; },
    persistNow(reason) { return persistNow(reason || 'debug_manual'); },
    saveStatus() {
      const res = Save.loadLocal(window.localStorage);
      return { ok: res.ok, reason: res.reason || null, savedAt: res.savedAt || null, version: Save.SAVE_VERSION, persistenceEnabled };
    },
    continueGame,
    simulate(seconds) {
      // 调试快进是展示/自动化用入口，期间不触发任何自动存档。
      const wasEnabled = persistenceEnabled;
      persistenceEnabled = false;
      try {
        let remaining = seconds;
        while (remaining > 1e-6) {
          const step = Math.min(remaining, 0.05);
          Logic.update(state, step);
          remaining -= step;
        }
        handleLogicEvents();
        updateHudNow(false);
        updateOrdersUI();
        return state.time;
      } finally {
        persistenceEnabled = wasEnabled;
      }
    },
    snapshot() {
      return {
        phase: state.phase, coins: state.coins, selectedSeed: state.selectedSeed,
        inventory: Object.assign({}, state.inventory),
        plots: state.plots.map(p => ({ index: p.index, floor: p.floor, unlocked: p.unlocked, crop: p.crop ? { type: p.crop.type, growth: p.crop.growth } : null })),
        orders: Object.fromEntries(Object.keys(state.orders).map(id => [id, Object.assign({}, state.orders[id])])),
        placedDecor: state.placedDecor.map(d => Object.assign({}, d)),
        expanded: state.expanded, stats: Object.assign({}, state.stats),
        player: { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch },
        ui: { shopOpen: ui.shopOpen, placementType: ui.placementType, ghost: ui.ghost ? Object.assign({}, ui.ghost) : null, hover: ui.hover ? Object.assign({}, ui.hover) : null, locked: ui.locked, lockUnavailable: ui.lockUnavailable }
      };
    },
    camera: world.camera,
    renderer: world.renderer
  };
  window.__flowerHouse = debugApi;
})();

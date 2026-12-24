/* 苔光花屋 · 3D 世界搭建、灯光、花店与动态视觉同步
 * 依赖 globalThis.THREE / GameData / FlowerModels / DecorModels / GameLogic
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  const D = root.GameData;
  const M = root.FlowerModels;
  const DM = root.DecorModels;
  const Logic = root.GameLogic;
  if (!THREE || !D || !M || !DM || !Logic) throw new Error('3D 世界依赖的脚本尚未加载');

  const { COLORS: C, SHOP, LAYOUT, WORLD, PLANTS, CUSTOMERS, DECOR, CUSTOMER_ORDER, DECOR_ORDER, PLOT_SPOTS, CUSTOMER_SPOTS, CUSTOMER_JOURNEY, CUSTOMER_PALETTES, DEFAULT_CUSTOMER_PALETTE_ID, CUSTOMER_SLOT_IDS } = D;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /** 按沿路线走过的距离（米）在折线路径上取位置与前进方向 */
  function sampleRoute(points, distance) {
    let remaining = Math.max(0, distance || 0);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-9) continue;
      if (remaining <= len || i === points.length - 1) {
        const t = clamp(remaining / len, 0, 1);
        return { x: a.x + dx * t, z: a.z + dz * t, dx: dx / len, dz: dz / len };
      }
      remaining -= len;
    }
    const p = points[points.length - 1];
    return { x: p.x, z: p.z, dx: 0, dz: -1 };
  }

  function createWorld(canvas, initialState) {
    const H = SHOP.floorHeight;
    const ROOF = SHOP.sunroomHeight;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#a9e4fa');
    scene.fog = new THREE.Fog('#cdf1fb', 26, 72);

    const camera = new THREE.PerspectiveCamera(68, 1, 0.045, 130);
    camera.rotation.order = 'YXZ';

    const isMobileBuild = !!(root.document && root.document.documentElement.classList.contains('mobile-build'));
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, isMobileBuild ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;

    /* ============================== 贴图 ============================== */
    function makeCanvasTexture(w, h, draw, repeat) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      draw(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      if (repeat) tex.repeat.set(repeat[0], repeat[1]);
      tex.needsUpdate = true;
      return tex;
    }

    function rr(ctx, x, y, w, h, r) { M.roundRectPath(ctx, x, y, w, h, r); }

    const pavingTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#dfc8ac'; ctx.fillRect(0, 0, w, h);
      const cols = 4, rows = 8;
      const sw = w / cols, sh = h / rows;
      const tones = ['#f6e5cf', '#f1dbc1', '#fbeada', '#efd9c1', '#f7e3cd', '#edd7bc'];
      let k = 0;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * sw * 0.5;
        for (let c = -1; c <= cols; c++) {
          const x = c * sw + off, y = r * sh;
          ctx.fillStyle = tones[k++ % tones.length];
          rr(ctx, x + 3.5, y + 3.5, sw - 7, sh - 7, 17);
          ctx.fill();
          // 每块砖上的细微高光
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          rr(ctx, x + 8, y + 8, sw - 16, sh * 0.25, 10);
          ctx.fill();
          if (c === -1) {
            ctx.fillStyle = tones[k % tones.length];
            rr(ctx, x + w + 3.5, y + 3.5, sw - 7, sh - 7, 17); ctx.fill();
          }
        }
      }
      // 小点状纹理
      for (let i = 0; i < 100; i++) {
        const x = (i * 73.13) % w, y = (i * 193.7) % h;
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.20)' : 'rgba(170,130,90,0.10)';
        ctx.beginPath(); ctx.arc(x, y, 1.3 + (i % 3) * 0.5, 0, Math.PI * 2); ctx.fill();
      }
    }, [2.2, 21]);

    const sidewalkTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f7e7d7'; ctx.fillRect(0, 0, w, h);
      const n = 4, cw = w / n, ch = h / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#f4dcc9' : '#fbeadb';
        rr(ctx, x * cw + 2, y * ch + 2, cw - 4, ch - 4, 8); ctx.fill();
        if ((x + y) % 5 === 0) {
          ctx.fillStyle = 'rgba(255,164,188,0.5)';
          ctx.beginPath(); ctx.arc(x * cw + cw / 2, y * ch + ch / 2, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }, [0.78, 18]);

    function makeWoodTexture(base, light, gap, repeat) {
      return makeCanvasTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
        const rows = 8, ph = h / rows;
        const cols = 4, pw = w / cols;
        for (let r = 0; r < rows; r++) {
          const off = (r % 2) * pw * 0.5;
          for (let c = -1; c <= cols; c++) {
            const x = c * pw + off, y = r * ph;
            ctx.fillStyle = (r + c + 20) % 3 === 0 ? light : base;
            ctx.fillRect(x, y, pw, ph);
            ctx.strokeStyle = gap; ctx.lineWidth = 3;
            ctx.strokeRect(x + 1, y + 1, pw, ph);
            // 木纹细线
            ctx.strokeStyle = 'rgba(140,95,60,0.12)'; ctx.lineWidth = 1.2;
            for (let k = 0; k < 3; k++) {
              ctx.beginPath();
              ctx.moveTo(x + 8, y + 12 + k * 15 + (c % 3) * 2);
              ctx.bezierCurveTo(x + pw * 0.3, y + 7 + k * 15, x + pw * 0.65, y + 20 + k * 15, x + pw - 8, y + 13 + k * 15);
              ctx.stroke();
            }
          }
        }
      }, repeat);
    }
    const woodFloorTex = makeWoodTexture('#e6bb8e', '#eec79e', '#bd8c64', [2.3, 2.3]);
    const upperWoodTex = makeWoodTexture('#f0cea8', '#f7d9b6', '#cda57e', [2.0, 2.4]);

    /* ============================== 灯光 ============================== */
    const hemi = new THREE.HemisphereLight('#e4f8ff', '#ffd8ba', 1.42);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d6', 2.35);
    sun.position.set(9.5, 17, 10.5);
    sun.target.position.set(1.0, 0, -0.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(isMobileBuild ? 1024 : 2048, isMobileBuild ? 1024 : 2048);
    sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 19; sun.shadow.camera.bottom = -19;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 48;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    scene.add(sun); scene.add(sun.target);
    const fill = new THREE.DirectionalLight('#cfeaff', 0.32);
    fill.position.set(-10, 9, -8);
    scene.add(fill);

    const glassMat = M.material('#d6f4ff', { transparent: true, opacity: 0.18, depthWrite: false, roughness: 0.06, side: THREE.DoubleSide });
    const glassRoofMat = M.material('#c8efff', { transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.07, side: THREE.DoubleSide });
    const waterMat = M.material('#7fd4ed', { transparent: true, opacity: 0.82, depthWrite: false, roughness: 0.1, emissive: '#4dbce0', emissiveIntensity: 0.16 });

    /* ============================== 地面 ============================== */
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), M.material('#a8dca6', { roughness: 1 }));
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.045; grass.receiveShadow = true;
    scene.add(grass);

    const road = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 78), new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.95, color: '#ffffff' }));
    road.rotation.x = -Math.PI / 2; road.position.y = 0.004; road.receiveShadow = true;
    scene.add(road);

    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.9, color: '#ffffff' });
    [-1, 1].forEach(side => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.062, 78), M.material('#f2dcc8', { roughness: 0.9 }));
      strip.position.set(side * 3.9, 0.002, 0); strip.receiveShadow = true; strip.castShadow = false; scene.add(strip);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.97, 78), sidewalkMat);
      top.rotation.x = -Math.PI / 2; top.position.set(side * 3.9, 0.034, 0); top.receiveShadow = true; scene.add(top);
      const curb = M.boxMesh(scene, '#fff3df', 0.11, 0.075, 78, 0.025, 0.018, side * 3.43, 0.022, 0, { cast: false, receive: true });
      curb.material = M.material('#fff1db', { roughness: 0.8 });
    });

    /* ============================== 云朵与天空 ============================== */
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92, toneMapped: false });
    const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
    const cloudDefs = [
      [-13, 12.8, -22, 1.5], [11, 14.0, -18, 1.25], [-16, 11.5, 6, 1.35],
      [15, 13.2, 12, 1.35], [2, 15.5, -32, 1.75], [-8, 14.2, 27, 1.45], [18, 15.0, -5, 1.15]
    ];
    cloudDefs.forEach((d, idx) => {
      const g = new THREE.Group();
      const puffs = [[0, 0, 0, 3.4, 1.5, 1.8], [1.7, 0.15, 0.2, 2.4, 1.25, 1.5], [-1.8, -0.1, 0, 2.2, 1.05, 1.4], [0.6, 0.62, 0.1, 1.8, 1.2, 1.2], [-0.8, 0.2, 0.1, 1.8, 1.1, 1.2]];
      puffs.forEach(p => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), cloudMat);
        m.scale.set(p[3] * d[3], p[4] * d[3], p[5] * d[3]);
        m.position.set(p[0] * d[3], p[1] * d[3], p[2] * d[3]);
        g.add(m);
      });
      g.position.set(d[0], d[1], d[2]);
      g.userData.cloudBaseX = d[0]; g.userData.cloudPhase = idx * 1.7;
      cloudGroup.add(g);
    });

    /* ============================== 街道小物 ============================== */
    function addAwning(g, xCenter, width, yWall, colors, n) {
      const angle = 0.39;
      const depth = 0.72, thick = 0.045;
      const strips = n || Math.max(6, Math.round(width / 0.36));
      const stripW = width / strips;
      const start = xCenter - width / 2;
      for (let i = 0; i < strips; i++) {
        const col = i % 2 === 0 ? colors[0] : colors[1];
        const x = start + (i + 0.5) * stripW;
        M.boxMesh(g, col, stripW - 0.01, thick, depth, 0.02, 0.014, x, yWall - 0.135, 0.36, { rx: angle, roughness: 0.78 });
        // 波浪形垂边
        M.ellipsoid(g, col, stripW * 0.95, 0.135, 0.05, x, yWall - 0.28, 0.705, { cast: false, roughness: 0.8 });
      }
    }

    function makePocketGarden(side, zCenter, width) {
      const g = new THREE.Group(); scene.add(g);
      const xF = side * 4.34;
      const z0 = zCenter - width / 2, z1 = zCenter + width / 2;
      // 白色小栅栏与两根横档
      for (let z = z0 + 0.12; z < z1; z += 0.25) {
        M.boxMesh(g, '#fff8ea', 0.07, 0.62, 0.15, 0.035, 0.018, xF, 0.31, z);
        M.ellipsoid(g, '#fff8ea', 0.07, 0.105, 0.15, xF, 0.63, z, { cast: false });
      }
      M.boxMesh(g, '#f0dcc0', 0.055, 0.055, width - 0.1, 0.02, 0.014, side * 4.30, 0.22, zCenter);
      M.boxMesh(g, '#f0dcc0', 0.055, 0.055, width - 0.1, 0.02, 0.014, side * 4.30, 0.44, zCenter);
      // 花园里的灌木、花与树
      const tx1 = side * 5.75, tz1 = zCenter - 0.55;
      makeTree(tx1, tz1, 0.9, side < 0 ? 'blossom' : 'green');
      makeTree(side * 6.45, zCenter + 0.72, 0.72, 'green');
      const bushCols = ['#8bcd92', '#73bb83', '#a3dba0', '#69b17d'];
      for (let i = 0; i < 6; i++) {
        const bz = z0 + 0.42 + i * (width - 0.84) / 5;
        M.ellipsoid(g, bushCols[i % bushCols.length], 0.62 + (i % 2) * 0.12, 0.45, 0.55, side * (4.86 + (i % 2) * 0.2), 0.22, bz);
      }
      // 花圃边的小花
      for (let i = 0; i < 8; i++) {
        const bz = z0 + 0.3 + i * (width - 0.6) / 7;
        const bx = side * (4.68 + (i % 3) * 0.10);
        M.cyl(g, '#6db77b', 0.009, 0.011, 0.24, bx, 0.34, bz, { seg: 7, cast: false });
        const bloom = M.miniDaisy(0.52 + (i % 2) * 0.1, ['#ffbad0', '#ffe38a', '#fffdf2', '#cbb8f5'][i % 4], '#ffd45c', 7);
        bloom.position.set(bx, 0.49, bz + 0.02);
        bloom.rotation.x = -0.35;
        g.add(bloom);
      }
      // 入口小拱牌
      const plaque = M.createSignBoard({
        text: '街角小花园', w: 1.35, h: 0.44, bg: '#fff7e8', bg2: '#ffeedb',
        frame: '#9dcfbb', border: '#9dcfbb', accent: '#ffb3c6', textColor: '#5e6f57',
        fontSize: 78, flower: false
      });
      plaque.position.set(side * 4.28, 0.86, zCenter);
      plaque.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      // 牌面默认朝 +z，旋转后朝街道
      plaque.position.x = side * 4.27;
      g.add(plaque);
      return g;
    }

    /* ============================== 周边店铺 ============================== */
    function buildNeighborShop(cfg) {
      const g = new THREE.Group();
      g.position.set(cfg.side * 4.4, 0, cfg.zCenter);
      g.rotation.y = cfg.side === 1 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(g);
      const W = cfg.width, height = cfg.height, depth = 7.0;
      const wall = cfg.wall, trim = cfg.trim;

      // 建筑主体（局部 x 沿街，局部 z 向店内为负）
      const shopBody = M.boxMesh(g, wall, W - 0.06, height, depth, 0.12, 0.06, 0, height / 2, -depth / 2, { roughness: 0.94 });
      // 麦田面包房保留原来的临街建模，但把实心体隐藏，内部由可进入的烘焙空间接管。
      if (cfg.enterable) shopBody.visible = false;
      // 顶部屋檐
      M.boxMesh(g, cfg.roof, W + 0.04, 0.20, depth + 0.12, 0.10, 0.045, 0, height + 0.03, -depth / 2 + 0.01);
      M.boxMesh(g, trim, W + 0.10, 0.085, depth + 0.20, 0.055, 0.03, 0, height + 0.165, -depth / 2 + 0.01);
      // 屋顶小装饰：一颗圆滚滚的糖果球和旗杆
      M.ellipsoid(g, cfg.signBorder, 0.36, 0.36, 0.36, 0, height + 0.38, 0.45, { roughness: 0.45 });
      M.cyl(g, trim, 0.016, 0.016, 0.52, W * 0.30, height + 0.45, 0.0, { seg: 8 });
      const flagShape = new THREE.Shape();
      flagShape.moveTo(0, 0.12); flagShape.lineTo(0.34, 0.02); flagShape.lineTo(0, -0.10); flagShape.closePath();
      const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), new THREE.MeshStandardMaterial({ color: cfg.awningA, side: THREE.DoubleSide, roughness: 0.8 }));
      flag.position.set(W * 0.30 + 0.01, height + 0.56, 0.02); g.add(flag);

      // 墙裙
      M.boxMesh(g, trim, W - 0.08, 0.42, 0.10, 0.08, 0.035, 0, 0.21, 0.025, { roughness: 0.88 });
      // 楼层线
      M.boxMesh(g, trim, W - 0.02, 0.10, 0.13, 0.035, 0.025, 0, 3.16, 0.03, { cast: false });

      // ---------- 一楼橱窗 ----------
      const winW = Math.min(W * 0.50, 2.85), winH = 1.78;
      const wx = -W * 0.14, wy = 1.52;
      M.boxMesh(g, '#fff8ea', winW + 0.17, winH + 0.17, 0.10, 0.11, 0.035, wx, wy, 0.045);
      M.boxMesh(g, trim, winW + 0.32, 0.11, 0.19, 0.045, 0.025, wx, wy - winH / 2 - 0.085, 0.095);
      // 橱窗手绘贴图
      const wc = document.createElement('canvas'); wc.width = 640; wc.height = 440;
      const wctx = wc.getContext('2d');
      const wg = wctx.createLinearGradient(0, 0, 0, 440);
      wg.addColorStop(0, '#e1f7fb'); wg.addColorStop(0.55, '#c1ecf3'); wg.addColorStop(1, '#eef9ef');
      wctx.fillStyle = wg; wctx.fillRect(0, 0, 640, 440);
      // 斜向玻璃高光
      wctx.fillStyle = 'rgba(255,255,255,0.30)';
      wctx.beginPath(); wctx.moveTo(80, 0); wctx.lineTo(180, 0); wctx.lineTo(0, 250); wctx.lineTo(0, 130); wctx.closePath(); wctx.fill();
      wctx.beginPath(); wctx.moveTo(270, 0); wctx.lineTo(312, 0); wctx.lineTo(0, 430); wctx.lineTo(0, 372); wctx.closePath(); wctx.fill();
      // 小窗帘
      wctx.fillStyle = cfg.awningB;
      wctx.beginPath(); wctx.moveTo(0, 0); wctx.lineTo(120, 0); wctx.quadraticCurveTo(85, 85, 18, 128); wctx.quadraticCurveTo(52, 55, 0, 90); wctx.fill();
      wctx.beginPath(); wctx.moveTo(640, 0); wctx.lineTo(520, 0); wctx.quadraticCurveTo(555, 85, 622, 128); wctx.quadraticCurveTo(588, 55, 640, 90); wctx.fill();
      // 柜台与展示的大图标
      wctx.fillStyle = '#fff1d8'; rr(wctx, 85, 342, 470, 70, 24); wctx.fill();
      wctx.fillStyle = cfg.awningA; rr(wctx, 108, 360, 424, 20, 10); wctx.fill();
      wctx.textAlign = 'center'; wctx.textBaseline = 'middle';
      wctx.font = '190px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      wctx.fillText(cfg.emoji, 320, 228);
      wctx.font = '900 40px "Microsoft YaHei", "PingFang SC", sans-serif';
      wctx.fillStyle = '#6d594d';
      wctx.fillText(cfg.windowCaption, 320, 389);
      // 小星点
      wctx.fillStyle = 'rgba(255,255,255,0.85)';
      [[130, 120, 5], [500, 105, 7], [548, 215, 4], [165, 255, 4]].forEach(s => { wctx.beginPath(); wctx.arc(s[0], s[1], s[2], 0, 6.3); wctx.fill(); });
      const winTex = new THREE.CanvasTexture(wc); winTex.colorSpace = THREE.SRGBColorSpace;
      winTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const winPlane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: winTex, toneMapped: false }));
      winPlane.position.set(wx, wy, 0.078); g.add(winPlane);
      // 窗棂
      M.boxMesh(g, '#fff8ea', 0.055, winH, 0.06, 0.02, 0.012, wx, wy, 0.09);
      M.boxMesh(g, '#fff8ea', winW, 0.05, 0.06, 0.02, 0.012, wx, wy + winH * 0.13, 0.09);

      // 窗下花箱
      M.boxMesh(g, cfg.boxColor || trim, winW + 0.10, 0.225, 0.25, 0.06, 0.025, wx, wy - winH / 2 - 0.25, 0.18);
      M.boxMesh(g, '#6e4f3e', winW - 0.04, 0.045, 0.19, 0.03, 0.012, wx, wy - winH / 2 - 0.14, 0.185, { cast: false });
      const fcols = cfg.flowerCols || ['#ffbad0', '#ffe18a', '#fff8ee', '#cbb6f0'];
      const count = 6;
      for (let i = 0; i < count; i++) {
        const fx = wx - winW / 2 + 0.18 + i * (winW - 0.36) / (count - 1);
        M.ellipsoid(g, i % 2 ? '#7bc688' : '#66b47a', 0.22, 0.15, 0.17, fx, wy - winH / 2 - 0.105, 0.205, { cast: false });
        const bloom = M.miniDaisy(0.52 + (i % 3) * 0.06, fcols[i % fcols.length], i % 2 ? '#ffd15c' : '#fff1b2', 7);
        bloom.position.set(fx + 0.025 * ((i % 3) - 1), wy - winH / 2 + 0.005 + (i % 2) * 0.025, 0.265);
        bloom.rotation.x = -0.35;
        g.add(bloom);
      }

      // ---------- 店门 ----------
      const doorW = 0.94, doorH = 2.06;
      const doorX = W * 0.295;
      if (!cfg.enterable) {
        M.boxMesh(g, '#fff8ea', doorW + 0.22, doorH + 0.18, 0.10, 0.12, 0.035, doorX, doorH / 2 + 0.05, 0.045);
        M.boxMesh(g, cfg.doorColor || cfg.awningA, doorW, doorH, 0.075, 0.12, 0.03, doorX, doorH / 2 + 0.02, 0.087);
        M.boxMesh(g, '#fff4df', doorW - 0.27, 0.50, 0.035, 0.075, 0.02, doorX, 1.42, 0.132);
        M.boxMesh(g, cfg.awningB, doorW - 0.35, 0.37, 0.03, 0.06, 0.016, doorX, 1.42, 0.146, { cast: false });
        M.boxMesh(g, '#ffe6b8', doorW - 0.27, 0.42, 0.035, 0.075, 0.02, doorX, 0.69, 0.132);
        M.ellipsoid(g, '#ffd267', 0.085, 0.085, 0.065, doorX + doorW * 0.30, 1.05, 0.16, { metalness: 0.4, roughness: 0.3 });
      } else {
        // 保留原门框风格，改成敞开的木门，真正可以从街边走进店里。
        M.boxMesh(g, '#fff8ea', 0.12, doorH + 0.18, 0.14, 0.04, 0.03, doorX - doorW / 2 - 0.06, doorH / 2 + 0.05, 0.08);
        M.boxMesh(g, '#fff8ea', 0.12, doorH + 0.18, 0.14, 0.04, 0.03, doorX + doorW / 2 + 0.06, doorH / 2 + 0.05, 0.08);
        M.boxMesh(g, '#fff8ea', doorW + 0.18, 0.13, 0.14, 0.04, 0.03, doorX, doorH + 0.08, 0.08);
        const doorHinge = new THREE.Group();
        doorHinge.position.set(doorX - doorW / 2, 0, 0.12);
        doorHinge.rotation.y = 1.72;
        M.boxMesh(doorHinge, cfg.doorColor || cfg.awningA, doorW, doorH, 0.06, 0.07, 0.025, doorW / 2, doorH / 2 + 0.02, 0);
        M.boxMesh(doorHinge, '#fff4df', doorW - 0.28, 0.50, 0.035, 0.07, 0.02, doorW / 2, 1.42, 0.045);
        M.boxMesh(doorHinge, cfg.awningB, doorW - 0.36, 0.37, 0.03, 0.06, 0.016, doorW / 2, 1.42, 0.06, { cast: false });
        M.boxMesh(doorHinge, '#ffe6b8', doorW - 0.28, 0.42, 0.035, 0.07, 0.02, doorW / 2, 0.69, 0.045);
        M.ellipsoid(doorHinge, '#ffd267', 0.08, 0.08, 0.06, doorW * 0.80, 1.05, 0.075, { metalness: 0.4, roughness: 0.3 });
        g.add(doorHinge);
      }
      M.boxMesh(g, trim, doorW + 0.42, 0.075, 0.38, 0.04, 0.022, doorX, 0.045, 0.13);

      // 门上“即将开业”的小吊牌
      if (!cfg.enterable) {
        const tag = M.createSignBoard({
          text: '即将开业', w: 0.69, h: 0.255, bg: '#fff9ed', bg2: '#fff0d9',
          frame: cfg.signBorder, border: cfg.signBorder, accent: cfg.awningA,
          textColor: '#786050', fontSize: 108, flower: false
        });
        tag.position.set(doorX, 1.72, 0.178);
        tag.rotation.z = -0.06;
        tag.scale.setScalar(0.63);
        g.add(tag);
      }

      // ---------- 条纹遮阳篷 ----------
      addAwning(g, 0, W - 0.72, 2.79, [cfg.awningA, cfg.awningB], W > 6 ? 12 : 10);

      // ---------- 楼上小窗 ----------
      const signW = Math.min(W * 0.62, 4.1);
      const ux = (signW / 2 + W / 2) / 2 + 0.02;
      const uy = height - 1.05;
      [-1, 1].forEach(s => {
        M.boxMesh(g, '#fff8ea', 0.70, 0.86, 0.08, 0.11, 0.03, s * ux, uy, 0.045);
        const uGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.72), M.material('#bfe9f6', { roughness: 0.16, metalness: 0.05, emissive: '#8fd8ef', emissiveIntensity: 0.12 }));
        uGlass.position.set(s * ux, uy, 0.089); g.add(uGlass);
        M.boxMesh(g, '#fff8ea', 0.045, 0.72, 0.04, 0.018, 0.01, s * ux, uy, 0.098);
        M.boxMesh(g, '#fff8ea', 0.56, 0.04, 0.04, 0.018, 0.01, s * ux, uy, 0.098);
        M.boxMesh(g, cfg.awningA, 0.71, 0.08, 0.14, 0.03, 0.018, s * ux, uy + 0.44, 0.075);
      });

      // ---------- 招牌 ----------
      const sign = M.createSignBoard({
        text: cfg.signText, w: signW, h: 0.67,
        bg: cfg.signBg, bg2: cfg.signBg2, frame: cfg.signFrame || cfg.trim, border: cfg.signBorder,
        textColor: cfg.signTextColor, sub: cfg.signSub || null, subColor: cfg.signTextColor,
        accent: cfg.awningA, fontSize: cfg.signText.length > 7 ? 162 : 175, flower: cfg.flowerSign !== false
      });
      sign.position.set(0, 3.68, 0.095);
      g.add(sign);

      // 一些小亮点灯泡
      for (let i = 0; i < 7; i++) {
        const bx = -signW / 2 + 0.1 + i * (signW - 0.2) / 6;
        M.ellipsoid(g, '#fff2ae', 0.07, 0.07, 0.045, bx, 4.08, 0.105, { emissive: '#ffdb75', emissiveIntensity: 0.9, cast: false, low: true });
      }
      return g;
    }

    const neighborShops = [
      { side: 1, zCenter: -6.92, width: 6.2, height: 6.05, wall: '#ffe1b8', trim: '#eeb27a', roof: '#f3c18b', enterable: true,
        awningA: '#ffb28d', awningB: '#fff3df', emoji: '🥖', windowCaption: '刚出炉的香香面包', signText: '🥐 麦田面包房',
        signBg: '#fff9e9', signBg2: '#ffefd6', signBorder: '#eeb27a', signTextColor: '#895a41', doorColor: '#ffb28d',
        flowerCols: ['#ffe3a1', '#ffbea0', '#fff6dd', '#ffd46f'] },
      { side: 1, zCenter: 6.92, width: 6.2, height: 5.85, wall: '#ffd9d2', trim: '#8fcbb4', roof: '#9fd3be',
        awningA: '#8fd0b8', awningB: '#fff4dc', emoji: '🍑', windowCaption: '蜜桃与清茶的小憩', signText: '🍑 蜜桃茶屋',
        signBg: '#fff8ea', signBg2: '#ffefdf', signBorder: '#8fcbb4', signTextColor: '#7a5650', doorColor: '#8fd0b8',
        flowerCols: ['#ffb5c8', '#fff1d2', '#ffd5a5', '#fffaf2'] },
      { side: -1, zCenter: 0, width: 6.4, height: 6.18, wall: '#d8ebfb', trim: '#8fb6d7', roof: '#a8cae7',
        awningA: '#8ebee3', awningB: '#fff8e8', emoji: '📖', windowCaption: '翻开一本软绵绵的故事', signText: '📚 小熊书屋',
        signBg: '#fdf8ea', signBg2: '#edf4ff', signBorder: '#8fb6d7', signTextColor: '#47617a', doorColor: '#8ebee3',
        flowerCols: ['#fff7e4', '#ffd9a4', '#bfe5ff', '#ffc6d5'] },
      { side: -1, zCenter: -6.80, width: 6.76, height: 6.28, wall: '#ffe6a8', trim: '#d8a65d', roof: '#f0c77a',
        awningA: '#f6bd68', awningB: '#fff8e4', emoji: '⭐', windowCaption: '把星星装进口袋里', signText: '✨ 星语杂货铺',
        signBg: '#fffbec', signBg2: '#fff1ca', signBorder: '#d8a65d', signTextColor: '#805c36', doorColor: '#f6bd68',
        flowerCols: ['#ffe68c', '#ffc1a1', '#fffdf3', '#d7c7ff'] },
      { side: -1, zCenter: 6.80, width: 6.76, height: 6.10, wall: '#e9defb', trim: '#b6a1e0', roof: '#cfbaf3',
        awningA: '#c8b4f0', awningB: '#fff3fa', emoji: '🧁', windowCaption: '像云朵一样甜的奶油杯', signText: '🧁 云朵甜品屋',
        signBg: '#fffaf6', signBg2: '#f3eaff', signBorder: '#b6a1e0', signTextColor: '#6f5a82', doorColor: '#c8b4f0',
        flowerCols: ['#ffc0d6', '#fff3c7', '#d5c4fa', '#fffaf5'] }
    ];
    // 六家可经营店铺全部有独立可进入建筑；这里跳过会被替换掉的旧实心邻居。
    const __replacedFronts = D.SHOP_ORDER.filter(id => id !== 'flower').map(id => D.SHOPS[id]);
    neighborShops.forEach(cfg => {
      if (__replacedFronts.some(s => s.side === cfg.side && Math.abs(s.centerZ - cfg.zCenter) < 0.03)) return;
      buildNeighborShop(cfg);
    });

    // 四个街角小花园（填充街道两端两侧）
    makePocketGarden(1, -12.52, 4.35);
    makePocketGarden(1, 12.52, 4.35);
    makePocketGarden(-1, -12.58, 4.45);
    makePocketGarden(-1, 12.58, 4.45);

    /* ============================== 树 ============================== */
    function makeTree(x, z, scale, palette) {
      scale = scale || 1;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(scale);
      scene.add(g);
      const trunkCol = '#ad805d';
      const t = M.cyl(g, trunkCol, 0.095, 0.16, 2.25, 0, 1.125, 0, { seg: 12, roughness: 0.9 });
      const branch1 = M.cyl(g, trunkCol, 0.045, 0.07, 0.8, -0.25, 2.1, 0.02, { rz: 0.6, seg: 8 });
      const branch2 = M.cyl(g, trunkCol, 0.045, 0.07, 0.75, 0.27, 2.2, -0.03, { rz: -0.64, seg: 8 });
      const cols = palette === 'blossom'
        ? ['#ffc3d5', '#ffb1c8', '#ffd6e2', '#ff9fbd', '#ffe2ea']
        : ['#8bd28f', '#76c48a', '#a0dda0', '#63b57f', '#b4e5a5'];
      const blobs = [
        [0, 3.08, 0, 1.62, 1.48, 1.5], [-0.72, 2.78, 0.14, 1.12, 1.02, 1.08],
        [0.76, 2.86, -0.08, 1.15, 1.04, 1.08], [0.1, 2.62, 0.58, 1.05, 0.92, 0.96],
        [-0.26, 3.42, -0.18, 1.06, 0.95, 0.98], [0.32, 3.16, 0.48, 0.96, 0.88, 0.9]
      ];
      blobs.forEach((b, i) => M.ellipsoid(g, cols[i % cols.length], b[3], b[4], b[5], b[0], b[1], b[2], { roughness: 0.92 }));
      // 树冠上的小果子 / 小花
      if (palette === 'blossom') {
        for (let i = 0; i < 10; i++) {
          const a = i * 2.31, rr = 0.8 + (i % 3) * 0.22;
          M.ellipsoid(g, i % 2 ? '#fff6e2' : '#ffdfa1', 0.16, 0.12, 0.16, Math.cos(a) * rr, 2.82 + (i % 4) * 0.18, Math.sin(a) * rr * 0.75, { cast: false, low: true });
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const a = i * 2.51 + 0.3, rr = 0.76 + (i % 2) * 0.3;
          M.ellipsoid(g, i % 2 ? '#ffd65a' : '#ff9fab', 0.14, 0.14, 0.14, Math.cos(a) * rr, 2.85 + (i % 3) * 0.23, Math.sin(a) * rr * 0.65, { cast: false, low: true });
        }
      }
      return g;
    }

    /* ============================== 入口 / 出口门楼 ============================== */
    function buildArch(z, entrance) {
      const g = new THREE.Group(); g.position.set(0, 0, z); scene.add(g);
      const theme = entrance ? '#ffb3c7' : '#9fd7c3';
      const themeDeep = entrance ? '#ee8ba8' : '#7ebba7';
      // 两支柱子
      [-1, 1].forEach(s => {
        M.boxMesh(g, '#fff2de', 0.44, 4.12, 0.44, 0.12, 0.05, s * 4.34, 2.06, 0);
        M.boxMesh(g, theme, 0.54, 0.24, 0.54, 0.08, 0.035, s * 4.34, 0.14, 0);
        M.boxMesh(g, theme, 0.52, 0.16, 0.52, 0.07, 0.035, s * 4.34, 3.78, 0);
        M.ellipsoid(g, '#ffd36e', 0.32, 0.32, 0.32, s * 4.34, 4.3, 0, { roughness: 0.4 });
        // 柱上的小花球
        const bloom = M.miniDaisy(1.5, theme, '#fff0a0', 9);
        bloom.position.set(s * 4.34, 2.8, 0.24); g.add(bloom);
        M.ellipsoid(g, '#7ac488', 0.2, 0.36, 0.08, s * 4.34, 2.45, 0.21, { cast: false });
      });
      // 横梁
      M.boxMesh(g, '#fff2de', 9.15, 0.64, 0.5, 0.20, 0.075, 0, 4.12, 0);
      M.boxMesh(g, theme, 9.15, 0.12, 0.54, 0.05, 0.035, 0, 3.77, 0.005);
      M.boxMesh(g, themeDeep, 7.4, 0.1, 0.5, 0.04, 0.03, 0, 4.38, 0.02);
      // 两面都可读的招牌（正面朝 +z 与朝 -z）
      const mainText = entrance ? '铃兰街 · 入口' : '铃兰街 · 出口';
      const subText = entrance ? '欢迎来到软乎乎的童话小街' : '带一束花，把好心情带回家';
      const sbColor = entrance ? '#ffb8cb' : '#9bd4bf';
      for (let k = 0; k < 2; k++) {
        const sign = M.createSignBoard({
          text: mainText, sub: subText, w: 4.7, h: 1.02,
          bg: '#fff9ec', bg2: entrance ? '#ffeedf' : '#effaf1', frame: sbColor, border: sbColor,
          textColor: '#5c493f', subColor: '#8c7565', accent: theme, fontSize: 136, flower: true
        });
        sign.position.set(0, 4.12 + 0.10, k === 0 ? 0.305 : -0.305);
        if (k === 1) sign.rotation.y = Math.PI;
        g.add(sign);
      }
      // 门楣顶上的大花与叶子
      const topFlower = M.miniDaisy(2.2, entrance ? '#ffd2df' : '#d4f1e4', '#ffd454', 10);
      topFlower.position.set(0, 4.67, 0.26); g.add(topFlower);
      M.ellipsoid(g, '#77c389', 0.34, 0.16, 0.08, -0.36, 4.6, 0.22, { rz: 0.45, cast: false });
      M.ellipsoid(g, '#77c389', 0.34, 0.16, 0.08, 0.36, 4.6, 0.22, { rz: -0.45, cast: false });
      return g;
    }
    buildArch(15.85, true);
    buildArch(-15.85, false);

    /* ============================== 彩旗 ============================== */
    function buildBunting(z, yBase, sag, n) {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        pts.push(new THREE.Vector3(-4.15 + 8.3 * u, yBase - sag * (1 - Math.pow(2 * u - 1, 2)), z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 26, 0.014, 6, false), M.material('#fff5e3', { roughness: 0.8 }));
      scene.add(rope);
      const cols = ['#ffb2c6', '#ffe07b', '#9edcc1', '#a6d9f5', '#cdb8f0', '#ffc799'];
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const x = -4.05 + 8.1 * u;
        const y = yBase - sag * (1 - Math.pow(2 * u - 1, 2)) - 0.035;
        const shape = new THREE.Shape();
        shape.moveTo(-0.16, 0.02); shape.lineTo(0.16, 0.02); shape.lineTo(0, -0.31); shape.closePath();
        const mat = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.84, side: THREE.DoubleSide });
        const flag = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
        flag.position.set(x, y, z);
        flag.rotation.z = (i % 2 ? 1 : -1) * 0.05;
        flag.castShadow = true;
        scene.add(flag);
      }
    }
    buildBunting(5.45, 5.02, 0.62, 13);
    buildBunting(-5.55, 5.08, 0.65, 13);

    const __beforeFlowerLobby = new Set(scene.children);
    /* ============================== 花店：外壳与一楼 ============================== */
    const wallMain = '#ffe2d1';
    const trimMint = '#96ccb9';
    const trimCream = '#fff4e1';

    // 地基
    M.boxMesh(scene, '#d7b289', 7.5, 0.16, 7.32, 0.14, 0.045, 8.1, -0.08, 0, { cast: false, receive: true });
    // 一楼木地板
    const floorTex = woodFloorTex;
    const groundFloor = new THREE.Mesh(new THREE.PlaneGeometry(7.06, 6.9), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.82 }));
    groundFloor.rotation.x = -Math.PI / 2; groundFloor.position.set(8.09, 0.011, 0); groundFloor.receiveShadow = true; scene.add(groundFloor);

    // 正面墙：局部坐标 x=街道的 z，y=高度，z<0 朝店内
    const front = new THREE.Group();
    front.position.set(4.4, 0, 0);
    front.rotation.y = -Math.PI / 2;
    scene.add(front);
    function frontWall(x0, x1, y0, y1) {
      M.boxMesh(front, wallMain, x1 - x0, y1 - y0, 0.18, 0.025, 0.014, (x0 + x1) / 2, (y0 + y1) / 2, -0.092, { roughness: 0.92, cast: false });
    }
    // 门：x∈[-0.95,0.95], y∈[0,2.62]；两侧橱窗 x∈±[1.25,2.95], y∈[0.72,2.52]
    frontWall(-3.62, -2.95, 0, H);
    frontWall(-2.95, -1.25, 0, 0.72);
    frontWall(-2.95, -1.25, 2.52, H);
    frontWall(-1.25, -0.95, 0, H);
    frontWall(-0.95, 0.95, 2.62, H);
    frontWall(0.95, 1.25, 0, H);
    frontWall(1.25, 2.95, 0, 0.72);
    frontWall(1.25, 2.95, 2.52, H);
    frontWall(2.95, 3.62, 0, H);

    function frontWindow(x0, x1, y0, y1) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ww = x1 - x0, hh = y1 - y0;
      const border = 0.085;
      M.boxMesh(front, trimCream, ww + border * 2, border, 0.16, 0.038, 0.02, cx, y1 + border / 2, 0.005);
      M.boxMesh(front, trimCream, ww + border * 2, border, 0.16, 0.038, 0.02, cx, y0 - border / 2, 0.005);
      M.boxMesh(front, trimCream, border, hh, 0.16, 0.038, 0.02, x0 - border / 2, cy, 0.005);
      M.boxMesh(front, trimCream, border, hh, 0.16, 0.038, 0.02, x1 + border / 2, cy, 0.005);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), glassMat);
      pane.position.set(cx, cy, -0.06); front.add(pane);
      // 白色窗棂
      M.boxMesh(front, trimCream, 0.055, hh, 0.085, 0.023, 0.012, cx, cy, -0.025);
      M.boxMesh(front, trimCream, ww, 0.05, 0.085, 0.023, 0.012, cx, y0 + hh * 0.52, -0.025);
      // 窗台
      M.boxMesh(front, trimCream, ww + 0.34, 0.105, 0.25, 0.045, 0.025, cx, y0 - 0.05, 0.085);
      // 窗下花箱
      M.boxMesh(front, trimMint, ww + 0.06, 0.22, 0.25, 0.075, 0.03, cx, y0 - 0.235, 0.17);
      M.boxMesh(front, '#6e4f3e', ww - 0.02, 0.045, 0.19, 0.03, 0.012, cx, y0 - 0.125, 0.175, { cast: false });
      const fcols = ['#ffb6ca', '#ffe189', '#fffaf0', '#cdb9f3', '#ffc8a6'];
      for (let i = 0; i < 8; i++) {
        const fx = x0 + 0.16 + i * (ww - 0.32) / 7;
        M.ellipsoid(front, i % 2 ? '#7bc688' : '#66b47a', 0.21, 0.15, 0.17, fx, y0 - 0.10 + (i % 3) * 0.015, 0.19, { cast: false });
        const b = M.miniDaisy(0.54 + (i % 2) * 0.08, fcols[i % fcols.length], i % 2 ? '#ffd15c' : '#fff0ad', 7);
        b.position.set(fx + 0.035 * ((i % 3) - 1), y0 - 0.005 + (i % 3) * 0.025, 0.27);
        b.rotation.x = -0.32;
        front.add(b);
      }
    }
    frontWindow(-2.95, -1.25, 0.72, 2.52);
    frontWindow(1.25, 2.95, 0.72, 2.52);

    // 门框
    [ -1.01, 1.01 ].forEach(x => {
      M.boxMesh(front, trimCream, 0.15, 2.72, 0.25, 0.05, 0.03, x, 1.36, 0.035);
      M.boxMesh(front, trimMint, 0.065, 2.66, 0.27, 0.03, 0.02, x, 1.35, 0.045, { cast: false });
    });
    M.boxMesh(front, trimCream, 2.2, 0.14, 0.26, 0.055, 0.03, 0, 2.68, 0.045);
    M.boxMesh(front, trimMint, 2.08, 0.055, 0.28, 0.025, 0.02, 0, 2.68, 0.055, { cast: false });

    // 门口地垫（世界坐标，本地 x=0 对应世界 z=0）
    M.boxMesh(scene, '#f4b7c8', 0.68, 0.02, 1.2, 0.14, 0.012, 5.02, 0.021, 0);
    M.boxMesh(scene, '#fff0d7', 0.50, 0.023, 1.0, 0.11, 0.011, 5.02, 0.024, 0);
    M.boxMesh(scene, '#f7c3d1', 0.34, 0.025, 0.78, 0.09, 0.01, 5.02, 0.026, 0);

    // 整幅条纹遮阳篷
    addAwning(front, 0, 6.72, 2.82, ['#ffb2c6', '#fff6e4'], 15);

    // 一层与阳光花房之间的招牌带
    M.boxMesh(front, '#fff0dd', 7.24, 0.94, 0.20, 0.07, 0.04, 0, H + 0.52, -0.08, { cast: false });
    M.boxMesh(front, trimMint, 7.25, 0.085, 0.23, 0.035, 0.025, 0, H + 0.075, -0.055, { cast: false });
    M.boxMesh(front, trimMint, 7.25, 0.065, 0.23, 0.03, 0.022, 0, H + 0.985, -0.055, { cast: false });

    // 主招牌
    const mainSign = M.createSignBoard({
      text: '苔光花屋', sub: null, w: 3.2, h: 0.74,
      bg: '#fff9eb', bg2: '#ffeedf', frame: trimMint, border: trimMint, accent: '#ffacc3',
      textColor: '#4b6656', subColor: '#b18a70', fontSize: 186, flower: true
    });
    mainSign.position.set(0, H + 0.535, 0.095);
    front.add(mainSign);
    // 招牌两侧的小叶子装饰
    M.ellipsoid(front, '#8dcf87', 0.28, 0.12, 0.06, -1.85, H + 0.57, 0.10, { rz: 0.4, cast: false });
    M.ellipsoid(front, '#8dcf87', 0.28, 0.12, 0.06, 1.85, H + 0.57, 0.10, { rz: -0.4, cast: false });

    // 二楼阳光花房正面玻璃
    const sunBottom = H + 0.99;
    const sunTop = ROOF - 0.16;
    const sunH = sunTop - sunBottom;
    const sunCY = (sunTop + sunBottom) / 2;
    {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.46, sunH), glassRoofMat);
      pane.position.set(0, sunCY, -0.09); front.add(pane);
    }
    // 竖框与横框
    [-3.26, -1.1, 1.1, 3.26].forEach(x => M.boxMesh(front, trimCream, 0.135, sunH + 0.16, 0.2, 0.04, 0.026, x, sunCY, -0.025));
    M.boxMesh(front, trimCream, 7.1, 0.15, 0.23, 0.045, 0.03, 0, sunTop + 0.055, -0.02);
    M.boxMesh(front, trimMint, 6.6, 0.06, 0.22, 0.025, 0.02, 0, H + 1.86, -0.04, { cast: false });
    // 窗台上的小盆栽装饰（贴在玻璃内侧）
    for (let i = 0; i < 5; i++) {
      const px = -2.7 + i * 1.35;
      M.ellipsoid(front, i % 2 ? '#86cb88' : '#6cbc7c', 0.27, 0.21, 0.15, px, H + 1.06, -0.095, { cast: false });
      const f = M.miniDaisy(0.55, ['#ffc2d3', '#fff2ab', '#fffaf0', '#d5c4f8'][i % 4], '#ffd052', 7);
      f.position.set(px + 0.03, H + 1.16, -0.02); front.add(f);
    }

    // 正面山墙玻璃与木梁（屋顶三角）
    const gableBase = ROOF;
    const gablePeak = ROOF + 1.05;
    {
      const shape = new THREE.Shape();
      shape.moveTo(-3.62, 0); shape.lineTo(3.62, 0); shape.lineTo(0, 1.05); shape.closePath();
      const tri = new THREE.Mesh(new THREE.ShapeGeometry(shape), glassRoofMat);
      tri.position.set(0, gableBase, -0.04); front.add(tri);
      const slopeLen = Math.hypot(3.62, 1.05);
      const ang = Math.atan2(1.05, 3.62);
      const l1 = M.boxMesh(front, trimCream, slopeLen, 0.12, 0.18, 0.04, 0.028, -1.81, gableBase + 0.525, 0.0, { rz: ang });
      const l2 = M.boxMesh(front, trimCream, slopeLen, 0.12, 0.18, 0.04, 0.028, 1.81, gableBase + 0.525, 0.0, { rz: -ang });
      M.boxMesh(front, trimMint, 0.07, 1.05, 0.14, 0.025, 0.016, 0, gableBase + 0.525, 0.0);
      M.ellipsoid(front, '#ffd36e', 0.22, 0.22, 0.22, 0, gablePeak + 0.06, 0.0, { roughness: 0.4 });
      const topDaisy = M.miniDaisy(1.15, '#fff3dc', '#ffd15c', 9);
      topDaisy.position.set(0, gableBase + 0.40, 0.105); front.add(topDaisy);
    }

    // ---------- 一楼与二楼墙体 ----------
    // 侧墙（一层到楼顶）
    const southWall = M.boxMesh(scene, wallMain, 7.4, H, 0.18, 0.05, 0.025, 8.1, H / 2, 3.53, { cast: false });
    const northWall = M.boxMesh(scene, wallMain, 7.4, H, 0.18, 0.05, 0.025, 8.1, H / 2, -3.53, { cast: false });
    const backWall = M.boxMesh(scene, wallMain, 0.18, H, 7.06, 0.05, 0.025, 11.71, H / 2, 0, { cast: false });
    // 室内墙裙
    M.boxMesh(scene, '#d9efe2', 6.9, 0.82, 0.025, 0.02, 0.012, 8.1, 0.45, -3.428, { cast: false });
    M.boxMesh(scene, trimMint, 6.94, 0.055, 0.045, 0.02, 0.012, 8.1, 0.875, -3.415, { cast: false });
    M.boxMesh(scene, '#fff4e4', 0.035, 0.72, 0.05, 0.012, 0.009, 11.605, 0.45, 0, { cast: false });
    M.boxMesh(scene, '#d9efe2', 0.025, 0.82, 6.7, 0.02, 0.012, 11.615, 0.45, 0, { cast: false });
    const backTrim = M.boxMesh(scene, trimMint, 0.04, 0.055, 6.76, 0.02, 0.012, 11.59, 0.875, 0, { cast: false });

    // ---------- 二楼楼板 ----------
    const slabColor = '#e6c199';
    M.boxMesh(scene, slabColor, 5.84, 0.16, 6.88, 0.035, 0.02, 7.50, H - 0.08, 0);
    M.boxMesh(scene, slabColor, 1.20, 0.16, 1.24, 0.035, 0.02, 11.02, H - 0.08, -2.82);
    // 楼板下沿装饰线条
    M.boxMesh(scene, trimCream, 5.86, 0.06, 0.07, 0.025, 0.015, 7.50, H - 0.17, 3.42, { cast: false });
    M.boxMesh(scene, trimCream, 5.86, 0.06, 0.07, 0.025, 0.015, 7.50, H - 0.17, -3.42, { cast: false });
    // 二层木地板面
    const upperFloorMat = new THREE.MeshStandardMaterial({ map: upperWoodTex, roughness: 0.8 });
    const upperFloorPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.84, 6.88), upperFloorMat);
    upperFloorPlane.rotation.x = -Math.PI / 2; upperFloorPlane.position.set(7.50, H + 0.009, 0); upperFloorPlane.receiveShadow = true; scene.add(upperFloorPlane);
    const landingFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.22), M.material('#f2d4ae', { roughness: 0.82 }));
    landingFloor.rotation.x = -Math.PI / 2; landingFloor.position.set(11.02, H + 0.009, -2.82); landingFloor.receiveShadow = true; scene.add(landingFloor);

    // ---------- 二楼玻璃围护与屋顶 ----------
    function buildSunroomSide(sideZ) {
      const norm = sideZ > 0 ? 0 : Math.PI;
      const g = new THREE.Group(); g.position.set(8.1, 0, sideZ); g.rotation.y = norm; scene.add(g);
      // 局部 +z 朝外
      const bottom = H + 0.23, top = ROOF - 0.19;
      const cy = (bottom + top) / 2, hh = top - bottom;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.82, hh), glassRoofMat);
      pane.position.set(0, cy, 0.0); g.add(pane);
      // 木框
      [-3.4, -1.7, 0, 1.7, 3.4].forEach(x => M.boxMesh(g, trimCream, 0.10, hh + 0.18, 0.16, 0.035, 0.025, x, cy, 0.02));
      M.boxMesh(g, trimCream, 6.96, 0.16, 0.20, 0.045, 0.03, 0, top + 0.03, 0.02);
      M.boxMesh(g, trimCream, 6.96, 0.13, 0.20, 0.04, 0.028, 0, bottom - 0.08, 0.02);
      // 外墙下沿板
      M.boxMesh(g, '#fff0db', 7.32, 0.24, 0.24, 0.06, 0.03, 0, H + 0.05, 0.0);
      // 内部挂的小花与叶子点缀在横梁附近
      for (let i = 0; i < 4; i++) {
        const f = M.miniDaisy(0.52, ['#ffbcd0', '#ffe08a', '#fff6e2', '#d2c1f4'][i], '#ffd35a', 7);
        f.position.set(-2.6 + i * 1.7, top - 0.28, -0.07 * (sideZ > 0 ? 1 : -1));
        if (sideZ > 0) f.rotation.y = Math.PI;
        g.add(f);
      }
      return g;
    }
    buildSunroomSide(3.62);
    buildSunroomSide(-3.62);

    // 背面玻璃墙
    const backG = new THREE.Group();
    backG.position.set(11.8, 0, 0);
    backG.rotation.y = Math.PI / 2;
    scene.add(backG);
    {
      const bottom = H + 0.25, top = ROOF - 0.18;
      const cy = (bottom + top) / 2, hh = top - bottom;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.9, hh), glassRoofMat);
      pane.position.set(0, cy, -0.07); backG.add(pane);
      [-3.38, -1.7, 0, 1.7, 3.38].forEach(x => M.boxMesh(backG, trimCream, 0.11, hh + 0.16, 0.18, 0.04, 0.026, x, cy, -0.005));
      M.boxMesh(backG, trimCream, 7.0, 0.15, 0.22, 0.045, 0.03, 0, top + 0.03, -0.005);
      M.boxMesh(backG, trimCream, 7.0, 0.13, 0.22, 0.04, 0.028, 0, bottom - 0.08, -0.005);
      M.boxMesh(backG, '#fff0db', 7.38, 0.5, 0.22, 0.065, 0.033, 0, H + 0.25, 0.0);
      // 背面的小山墙
      const shape = new THREE.Shape(); shape.moveTo(-3.62, 0); shape.lineTo(3.62, 0); shape.lineTo(0, 1.05); shape.closePath();
      const tri = new THREE.Mesh(new THREE.ShapeGeometry(shape), glassRoofMat);
      tri.position.set(0, ROOF, 0.0); backG.add(tri);
      const ang = Math.atan2(1.05, 3.62);
      M.boxMesh(backG, trimCream, Math.hypot(3.62, 1.05), 0.11, 0.16, 0.038, 0.026, -1.81, ROOF + 0.525, 0.015, { rz: ang });
      M.boxMesh(backG, trimCream, Math.hypot(3.62, 1.05), 0.11, 0.16, 0.038, 0.026, 1.81, ROOF + 0.525, 0.015, { rz: -ang });
    }

    // 玻璃斜屋顶
    {
      const slopeLen = Math.hypot(3.62, 1.05);
      const ang = Math.atan2(1.05, 3.62);
      [1, -1].forEach(s => {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.035, slopeLen + 0.02), glassRoofMat);
        roof.position.set(8.1, ROOF + 0.525, s * 1.81);
        roof.rotation.x = s * ang;
        roof.castShadow = false; roof.receiveShadow = false;
        scene.add(roof);
      });
      // 屋脊梁
      M.boxMesh(scene, trimCream, 7.48, 0.13, 0.15, 0.045, 0.03, 8.1, ROOF + 1.05, 0);
      // 屋檐横梁
      [-3.62, 3.62].forEach(z => M.boxMesh(scene, trimCream, 7.48, 0.14, 0.15, 0.045, 0.03, 8.1, ROOF, z));
      // 椽子
      [-3.25, -1.08, 1.08, 3.25].forEach(x => {
        [1, -1].forEach(s => {
          const rafter = M.boxMesh(scene, trimCream, 0.09, 0.085, slopeLen, 0.028, 0.02, 8.1 + x, ROOF + 0.54, s * 1.80, { rx: s * ang });
        });
      });
      // 两条横向檩条
      [0.9, -0.9].forEach(z => {
        [1, -1].forEach(s => {
          M.boxMesh(scene, trimCream, 7.42, 0.07, 0.075, 0.025, 0.016, 8.1, ROOF + 0.525 - Math.abs(z) * (1.05 / 3.62) + 0.04, s * Math.abs(z));
        });
      });
    }

    // 花房内部草地外景色：在玻璃房后面与侧面添几棵淡彩树与灌木，供楼上俯瞰
    makeTree(15.1, 2.2, 1.15, 'blossom');
    makeTree(15.5, -2.5, 1.0, 'green');
    const teahouseRearTree = makeTree(13.4, 6.6, 1.1, 'blossom');
    const bakeryRearTree = makeTree(12.5, -7.1, 1.1, 'green');
    makeTree(-8.2, 16.2, 1.2, 'green');
    makeTree(8.4, 17.0, 1.15, 'blossom');
    makeTree(-7.9, -16.0, 1.15, 'blossom');
    makeTree(8.0, -16.8, 1.15, 'green');

    /* ============================== 楼梯 ============================== */
    const stair = SHOP.stair;
    const run = (stair.zBottom - stair.zTop) / stair.steps;
    const rise = stair.height / stair.steps;
    const stairCX = (stair.xMin + stair.xMax) / 2;
    for (let i = 0; i < stair.steps; i++) {
      const topY = (i + 1) * rise;
      const z = stair.zBottom - (i + 0.5) * run;
      M.boxMesh(scene, i % 2 ? '#e2b58a' : '#edc099', stair.xMax - stair.xMin - 0.02, topY, run + 0.015, 0.028, 0.016, stairCX, topY / 2, z, { cast: true, receive: true });
      // 踏面一层浅浅的亮色
      M.boxMesh(scene, i % 2 ? '#f1cda8' : '#f6d8b5', stair.xMax - stair.xMin - 0.06, 0.012, run - 0.018, 0.02, 0.008, stairCX, topY + 0.004, z - 0.004, { cast: false });
    }
    // 侧面挡板与扶栏
    function rampY(z) { return H * clamp((stair.zBottom - z) / (stair.zBottom - stair.zTop), 0, 1); }
    // 封闭的楼梯侧板（视觉上挡住侧边）
    M.boxMesh(scene, '#e7be96', 0.055, 0.42, 4.02, 0.02, 0.015, stair.xMin - 0.02, 0.21, -0.2);
    // 斜扶手
    const railLen = Math.hypot(stair.zBottom - stair.zTop, H);
    const railAng = Math.atan2(H, stair.zBottom - stair.zTop);
    M.boxMesh(scene, '#fff4e3', 0.07, 0.07, railLen + 0.2, 0.03, 0.022, stair.xMin - 0.025, H * 0.5 + 0.94, -0.2, { rx: railAng });
    [-2.15, -1.05, 0.05, 1.15, 2.05].forEach(z => {
      const y0 = z > stair.zBottom ? 0 : rampY(z);
      M.cyl(scene, '#fff4e3', 0.03, 0.034, 0.94, stair.xMin - 0.025, y0 + 0.47, z, { seg: 10 });
      M.ellipsoid(scene, '#ffb4c8', 0.105, 0.085, 0.105, stair.xMin - 0.025, y0 + 0.975, z, { cast: false });
    });
    // 楼梯口底部的小灯
    M.ellipsoid(scene, '#fff4c8', 0.10, 0.10, 0.06, stair.xMin + 0.12, 0.70, 1.95, { emissive: '#ffd46a', emissiveIntensity: 0.9, cast: false });
    M.boxMesh(scene, trimCream, 0.06, 0.06, 0.10, 0.02, 0.012, stair.xMin + 0.12, 0.70, 1.90);

    /* ============================== 扩建前的楼梯口围栏 ============================== */
    const gateGroup = new THREE.Group();
    scene.add(gateGroup);
    {
      [10.58, 11.42].forEach(x => {
        M.cyl(gateGroup, '#fff5e6', 0.042, 0.052, 0.82, x, 0.41, 2.12, { seg: 12 });
        M.ellipsoid(gateGroup, '#ffb4c8', 0.13, 0.13, 0.13, x, 0.86, 2.12, { roughness: 0.45 });
        M.cyl(gateGroup, '#e8b68e', 0.095, 0.11, 0.055, x, 0.027, 2.12, { seg: 14 });
      });
      const pts = [
        new THREE.Vector3(10.60, 0.69, 2.12), new THREE.Vector3(10.80, 0.60, 2.15),
        new THREE.Vector3(11.0, 0.57, 2.16), new THREE.Vector3(11.20, 0.60, 2.15), new THREE.Vector3(11.40, 0.69, 2.12)
      ];
      const ropeCurve = new THREE.CatmullRomCurve3(pts);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 16, 0.026, 8, false), M.material('#ff91ae', { roughness: 0.7 }));
      rope.castShadow = true; gateGroup.add(rope);
      for (let k = 0; k < 2; k++) {
        const little = M.createSignBoard({
          text: '阳光花房', sub: '扩建后开放', w: 0.88, h: 0.40,
          bg: '#fff9ed', bg2: '#ffeedd', frame: '#9acdb9', border: '#9acdb9',
          accent: '#ffb2c6', textColor: '#64604f', subColor: '#a17f66', fontSize: 126, flower: false
        });
        little.position.set(11.0, 0.51, k === 0 ? 2.185 : 2.145);
        if (k === 1) little.rotation.y = Math.PI;
        little.scale.setScalar(0.72);
        gateGroup.add(little);
      }
    }

    /* ============================== 收银台 ============================== */
    {
      const c = LAYOUT.counter;
      const cx = (c.xMin + c.xMax) / 2, cz = (c.zMin + c.zMax) / 2;
      M.boxMesh(scene, '#f4d6ae', c.xMax - c.xMin - 0.02, 0.84, 0.53, 0.09, 0.035, cx, 0.45, cz - 0.03);
      M.boxMesh(scene, '#fff1da', c.xMax - c.xMin + 0.12, 0.085, 0.66, 0.075, 0.03, cx, 0.925, cz - 0.02);
      M.boxMesh(scene, '#99d0bb', 1.55, 0.44, 0.035, 0.07, 0.02, cx - 0.12, 0.46, c.zMin - 0.012);
      for (let i = 0; i < 5; i++) M.boxMesh(scene, '#bde3d2', 0.035, 0.35, 0.038, 0.012, 0.008, cx - 0.12 - 0.56 + i * 0.28, 0.46, c.zMin - 0.032, { cast: false });
      M.ellipsoid(scene, '#fff2c2', 0.11, 0.11, 0.05, cx - 0.72, 0.56, c.zMin - 0.045, { emissive: '#ffd15c', emissiveIntensity: 0.4, cast: false });
      // 收银机
      const reg = new THREE.Group(); reg.position.set(cx + 0.50, 0.971, c.zMin + 0.22); scene.add(reg);
      M.boxMesh(reg, '#9bd4c2', 0.36, 0.22, 0.29, 0.065, 0.03, 0, 0.11, 0);
      M.boxMesh(reg, '#bde6d6', 0.31, 0.065, 0.04, 0.02, 0.013, 0, 0.22, 0.12);
      M.ellipsoid(reg, '#fff3c4', 0.13, 0.08, 0.03, 0, 0.16, 0.151, { emissive: '#ffe28a', emissiveIntensity: 0.35, cast: false });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) M.ellipsoid(reg, i === j ? '#ffacbf' : '#fff7df', 0.05, 0.036, 0.018, -0.08 + i * 0.08, 0.085 + j * 0.05, 0.151, { cast: false, low: true });
      M.boxMesh(reg, '#f2d19a', 0.28, 0.045, 0.045, 0.018, 0.012, 0, 0.025, 0.13, { cast: false });
      // 玻璃花瓶与花
      M.ellipsoid(scene, '#b7e1f1', 0.17, 0.25, 0.17, cx - 0.55, 1.085, cz - 0.03, { roughness: 0.15, transparent: true, opacity: 0.78 });
      [0, 1, 2].forEach(i => {
        const fx = cx - 0.64 + i * 0.095;
        M.cyl(scene, '#67b578', 0.012, 0.014, 0.30 + i * 0.04, fx, 1.26 + i * 0.02, cz - 0.03 + (i - 1) * 0.035, { rz: (i - 1) * 0.22, seg: 7 });
        const b = M.miniDaisy(0.63, ['#ffb5c8', '#fff1a9', '#fff9ee'][i], '#ffd15c', 8);
        b.position.set(fx + (i - 1) * 0.045, 1.42 + i * 0.03, cz - 0.02 + (i - 1) * 0.045);
        b.rotation.x = -0.22;
        b.rotation.z = (i - 1) * -0.15;
        scene.add(b);
      });
      // 小盆多肉
      M.cyl(scene, '#e8a384', 0.065, 0.052, 0.10, cx + 0.10, 1.02, cz + 0.17, { seg: 14 });
      M.ellipsoid(scene, '#79c386', 0.15, 0.125, 0.14, cx + 0.10, 1.107, cz + 0.17);
      M.ellipsoid(scene, '#9ed89e', 0.075, 0.09, 0.075, cx + 0.07, 1.16, cz + 0.18, { cast: false });
      // 一小摞包装纸
      M.boxMesh(scene, '#ffe0e7', 0.32, 0.035, 0.22, 0.02, 0.012, cx - 0.22, 0.99, cz + 0.20, { ry: 0.15 });
      M.boxMesh(scene, '#fff2cc', 0.32, 0.035, 0.22, 0.02, 0.012, cx - 0.21, 1.022, cz + 0.19, { ry: -0.11 });
    }

    /* ============================== 墙上绿色花架 ============================== */
    {
      const shelfY = 2.23, shelfZ = -3.325;
      M.boxMesh(scene, '#dfb58e', 4.3, 0.075, 0.23, 0.032, 0.025, 7.35, shelfY, shelfZ);
      [-0.17, 0.17].forEach(s => {
        M.boxMesh(scene, trimMint, 0.13, 0.13, 0.095, 0.03, 0.02, 5.22, shelfY - s, shelfZ - 0.015, { rx: 0.68 * s, cast: false });
      });
      const items = [
        { x: 5.55, pot: '#84c8bd', leaf: '#79c483' },
        { x: 6.15, pot: '#e8a083', leaf: '#8cd292' },
        { x: 6.85, pot: '#fff0d6', leaf: '#68b77c' },
        { x: 7.55, pot: '#f3b6c8', leaf: '#91d39a' },
        { x: 8.25, pot: '#d6bdf1', leaf: '#79c483' },
        { x: 8.92, pot: '#9ed8d0', leaf: '#8cd292' }
      ];
      items.forEach((it, i) => {
        if (i % 3 === 1) {
          // 小花瓶
          M.ellipsoid(scene, it.pot, 0.16, 0.21, 0.16, it.x, shelfY + 0.14, shelfZ + 0.02, { roughness: 0.3 });
          M.cyl(scene, '#6eb779', 0.009, 0.011, 0.23, it.x, shelfY + 0.34, shelfZ + 0.02, { seg: 6, cast: false });
          const f = M.miniDaisy(0.56, ['#ffd0db', '#fff2a6', '#fffaf2'][i % 3], '#ffd25b', 8);
          f.position.set(it.x, shelfY + 0.46, shelfZ + 0.07);
          scene.add(f);
        } else {
          // 小盆栽
          M.cyl(scene, it.pot, 0.092, 0.07, 0.14, it.x, shelfY + 0.107, shelfZ + 0.02, { seg: 14 });
          M.torus(scene, it.pot, 0.093, 0.016, it.x, shelfY + 0.174, shelfZ + 0.02, { rx: Math.PI / 2 });
          M.ellipsoid(scene, it.leaf, 0.20, 0.17, 0.19, it.x, shelfY + 0.25, shelfZ + 0.02);
          M.ellipsoid(scene, '#a8ddaa', 0.10, 0.12, 0.1, it.x - 0.055, shelfY + 0.30, shelfZ + 0.04, { cast: false });
          M.ellipsoid(scene, '#5eb073', 0.09, 0.11, 0.1, it.x + 0.055, shelfY + 0.285, shelfZ + 0.04, { cast: false });
        }
      });
    }

    /* ============================== 吊灯与室内暖光 ============================== */
    function addPendant(x, z, shadeColor, baseY, intensity) {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      M.cyl(g, '#8b7b6c', 0.008, 0.008, 0.28, 0, baseY - 0.14, 0, { seg: 6, cast: false });
      M.ellipsoid(g, shadeColor, 0.46, 0.25, 0.46, 0, baseY - 0.38, 0, { roughness: 0.66 });
      M.cyl(g, '#fff2d0', 0.09, 0.13, 0.07, 0, baseY - 0.48, 0, { seg: 14, cast: false });
      M.ellipsoid(g, '#fff4bd', 0.13, 0.12, 0.13, 0, baseY - 0.54, 0, { emissive: '#ffd36e', emissiveIntensity: 1.2, cast: false });
      const light = new THREE.PointLight('#ffe0a8', intensity, 7.2, 2);
      light.position.set(0, baseY - 0.56, 0);
      g.add(light);
      return light;
    }
    addPendant(6.25, 0.15, '#ffd3c2', H - 0.17, 4.4);
    addPendant(8.75, -1.15, '#cdeedf', H - 0.17, 4.0);
    addPendant(6.55, 0.65, '#fff0c6', ROOF - 0.25, 3.6);
    addPendant(8.85, -0.45, '#ffd8dd', ROOF - 0.25, 3.2);

    /* ============================== 扩建告示牌 ============================== */
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 900; boardCanvas.height = 420;
    const boardCtx = boardCanvas.getContext('2d');
    const boardTex = M.makeTextureFromCanvas(boardCanvas, 8);
    boardTex.wrapS = boardTex.wrapT = THREE.ClampToEdgeWrapping;
    const expander = new THREE.Group();
    expander.position.set(LAYOUT.expansionBoard.x, LAYOUT.expansionBoard.y, LAYOUT.expansionBoard.z - 0.085);
    expander.rotation.y = Math.PI;
    scene.add(expander);
    M.boxMesh(expander, trimMint, 1.68, 0.83, 0.085, 0.13, 0.035, 0, 0, 0);
    const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.60, 0.75), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
    boardFace.position.z = 0.047;
    expander.add(boardFace);
    expander.userData.kind = 'expand';
    // 告示牌边的小花装饰
    const bf1 = M.miniDaisy(0.55, '#fff0d4', '#ffd15b', 8); bf1.position.set(-0.68, 0.31, 0.06); bf1.rotation.z = -0.22; expander.add(bf1);
    const bf2 = M.miniDaisy(0.48, '#ffd5df', '#ffd15b', 8); bf2.position.set(0.68, 0.305, 0.06); bf2.rotation.z = 0.2; expander.add(bf2);
    // 告示牌上方的小吊绳与粉色蝴蝶结
    M.ellipsoid(expander, '#ffb4c8', 0.18, 0.11, 0.06, -0.055, 0.445, 0.055, { cast: false });
    M.ellipsoid(expander, '#ffb4c8', 0.18, 0.11, 0.06, 0.055, 0.445, 0.055, { cast: false });
    M.ellipsoid(expander, '#ffd36e', 0.075, 0.075, 0.07, 0, 0.44, 0.07, { cast: false });

    let boardSignature = '';
    function drawExpander(state) {
      const ex = Logic.getExpandState(state);
      const boardCfg = Logic.getShopConfig(state);
      const isFlowerBoard = boardCfg.kind === 'flower';
      const boardStation = isFlowerBoard ? '花圃' : boardCfg.labels.station;
      const sig = boardCfg.id + '|' + state.expanded + '|' + ex.reason + '|' + (ex.need || '');
      if (sig === boardSignature) return;
      boardSignature = sig;
      const ctx = boardCtx, W = boardCanvas.width, Hc = boardCanvas.height;
      ctx.clearRect(0, 0, W, Hc);
      let bg1 = '#fff7e7', bg2 = '#ffeed6', border = '#f0b874', titleCol = '#6e5745', accent = '#ffb3c4';
      if (state.expanded) { bg1 = '#eefaf3'; bg2 = '#dbf3e6'; border = '#82c6a8'; titleCol = '#3f6d59'; accent = '#7fc9a9'; }
      else if (ex.ok) { bg1 = '#fffbe3'; bg2 = '#fff1b5'; border = '#e8af4f'; titleCol = '#75562e'; accent = '#ffb44d'; }
      else if (ex.reason === 'coins') { bg1 = '#fff7e9'; bg2 = '#ffead3'; border = '#f0b17a'; titleCol = '#725343'; accent = '#ffb385'; }
      const grad = ctx.createLinearGradient(0, 0, 0, Hc);
      grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
      ctx.fillStyle = grad; rr(ctx, 8, 8, W - 16, Hc - 16, 58); ctx.fill();
      ctx.lineWidth = 16; ctx.strokeStyle = border; rr(ctx, 20, 20, W - 40, Hc - 40, 48); ctx.stroke();
      // 左侧圆形小花徽章
      ctx.fillStyle = state.expanded ? '#c0ead6' : '#ffe1bd';
      ctx.beginPath(); ctx.arc(118, 155, 72, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 8; ctx.strokeStyle = border; ctx.stroke();
      if (state.expanded) {
        // 对勾
        ctx.strokeStyle = '#4c9f7f'; ctx.lineWidth = 18; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(80, 155); ctx.lineTo(110, 186); ctx.lineTo(160, 125); ctx.stroke();
      } else {
        // 小花
        ctx.fillStyle = '#ffb3c6';
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          ctx.beginPath(); ctx.ellipse(118 + Math.cos(a) * 33, 155 + Math.sin(a) * 33, 24, 15, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.arc(118, 155, 25, 0, Math.PI * 2); ctx.fill();
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = titleCol;
      ctx.font = '900 67px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.fillText(state.expanded ? (isFlowerBoard ? '二层阳光花房' : `${boardStation}区已扩建`) : (isFlowerBoard ? '扩建 · 二层阳光花房' : `扩建 · ${boardStation}区`), 214, 105);
      let line1, line2;
      if (state.expanded) {
        line1 = isFlowerBoard ? '已扩建完成 · 新增 3 格花圃' : `已扩建完成 · 新增 3 个${boardStation}`;
        line2 = isFlowerBoard ? '从楼梯上楼，去看看新花房吧' : '新的工位已经开放，继续招待街坊吧';
      } else if (ex.reason === 'decor') {
        line1 = isFlowerBoard ? '先布置 1 件装饰' : `先布置 1 件${boardCfg.shortName}陈设`;
        line2 = isFlowerBoard ? '再准备 120 金，就能上二楼啦' : '再准备 120 金，就能扩大工位区啦';
      } else if (ex.reason === 'coins') {
        line1 = `已布置${isFlowerBoard ? '装饰' : '陈设'} · 还差 ${ex.need} 金`;
        line2 = '对着告示牌按 E / 左键 扩建 · 共 120 金';
      } else {
        line1 = '条件已满足！扩建只需 120 金';
        line2 = '对着告示牌按 E / 左键 扩建';
      }
      ctx.fillStyle = state.expanded ? '#4e7c68' : '#7c6250';
      ctx.font = '800 44px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(line1, 212, 208);
      ctx.fillStyle = state.expanded ? '#6b9481' : '#9d7c67';
      ctx.font = '600 35px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(line2, 212, 278);
      // 右下小花点
      ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(W - 110 + i * 26, 337, 8, 0, Math.PI * 2); ctx.fill(); }
      boardTex.needsUpdate = true;
    }

    // 花店大厅主体单独收集，允许同一空间在“麦田面包房”主题下隐藏并显示暖色烘焙场景。
    const flowerLobbyObjects = scene.children.filter(o => !__beforeFlowerLobby.has(o) && o !== expander && o.visible);
    const bakeryLobby = new THREE.Group();
    bakeryLobby.name = 'bakery-lobby';
    scene.add(bakeryLobby);
    // 暖木地板、奶油墙面与门洞
    M.boxMesh(bakeryLobby, '#d5a26a', 7.18, 0.035, 7.08, 0.06, 0.015, 8.10, 0.015, 0, { cast: false });
    M.boxMesh(bakeryLobby, '#ffe6c2', 7.24, 5.86, 0.18, 0.06, 0.025, 8.10, 2.93, -3.55, { roughness: 0.92 });
    M.boxMesh(bakeryLobby, '#f8d8ae', 0.18, 5.86, 7.12, 0.06, 0.025, 4.55, 2.93, 0, { roughness: 0.92 });
    M.boxMesh(bakeryLobby, '#f8d8ae', 0.18, 5.86, 7.12, 0.06, 0.025, 11.68, 2.93, 0, { roughness: 0.92 });
    // 原麦田面包房门洞位于世界 z=-5.091；营业区前墙按原门洞开口，而不是在花店旧门位置。
    const bakeryDoorLocalZ = 1.829, bakeryDoorHalf = 0.58;
    M.boxMesh(bakeryLobby, '#ffe1b8', 0.18, 5.86, 4.81, 0.05, 0.02, 4.55, 2.93, -1.155, { roughness: 0.92 });
    M.boxMesh(bakeryLobby, '#ffe1b8', 0.18, 5.86, 1.15, 0.05, 0.02, 4.55, 2.93, 2.985, { roughness: 0.92 });
    M.boxMesh(bakeryLobby, '#ffe1b8', 0.18, 3.62, 1.16, 0.05, 0.02, 4.55, 4.05, bakeryDoorLocalZ, { roughness: 0.92 });
    const bakeryCeil = new THREE.Mesh(new THREE.PlaneGeometry(7.15, 7.05), new THREE.MeshStandardMaterial({ color:'#ffe9c6', side:THREE.DoubleSide, roughness:0.92 }));
    bakeryCeil.rotation.x = Math.PI / 2; bakeryCeil.position.set(8.1, 5.84, 0); bakeryLobby.add(bakeryCeil);
    // 麦穗色柜台（沿用旧柜台碰撞位置）
    M.boxMesh(bakeryLobby, '#a96740', 2.14, 0.86, 0.58, 0.08, 0.035, 9.0, 0.43, 3.08);
    M.boxMesh(bakeryLobby, '#f0c994', 2.24, 0.09, 0.66, 0.06, 0.03, 9.0, 0.905, 3.08);
    for (const [type, x] of [['plainRoll', 8.35], ['croissant', 8.68], ['berryCake', 9.05], ['butterCookie', 9.42], ['honeyToast', 9.72]]) {
      const item = M.createFlowerCrop(type); if (!item) continue;
      item.scale.setScalar(0.72); item.position.set(x, 0.98, 3.07); bakeryLobby.add(item);
    }
    // 后墙烤炉与暖光招牌
    for (const ox of [6.55, 7.70]) {
      M.boxMesh(bakeryLobby, '#9c5639', 0.92, 1.35, 0.28, 0.12, 0.04, ox, 0.67, -3.35);
      M.boxMesh(bakeryLobby, '#5d392d', 0.64, 0.46, 0.05, 0.13, 0.02, ox, 0.70, -3.18, { cast:false });
      M.boxMesh(bakeryLobby, '#f5a44b', 0.50, 0.08, 0.04, 0.03, 0.012, ox, 0.54, -3.145, { cast:false, emissive:'#f5a44b', emissiveIntensity:0.28 });
    }
    const bakerySign = M.createSignBoard({ text:'麦田面包房', sub:'现烤出炉 · 麦香满屋', w:3.9, h:0.9, bg:'#fff0cf', bg2:'#ffe0a8', frame:'#c77d46', border:'#c77d46', textColor:'#6b432f', subColor:'#966544', accent:'#e8a357', fontSize:112 });
    bakerySign.position.set(9.82, 2.47, -3.42); bakeryLobby.add(bakerySign);
    for (let i=0;i<5;i++) {
      M.ellipsoid(bakeryLobby, ['#f0bd74','#ffe1a2','#d99a55','#ffd49a','#b87949'][i], 0.42+i*0.07, 0.30, 0.32, 9.38+i*0.23, 0.22, -3.28);
    }
    bakeryLobby.position.z = D.SHOPS.bakery.zOffset || 0;
    bakeryLobby.visible = false;

    /* ============================== 全新烘焙小屋（从建筑建模重做） ============================== */
    // 世界坐标：街边门面 x=4.4，门洞 z=-5.091；屋内 x=4.62..11.25，z=-9.82..-4.02。
    // 门内是一条完全不摆东西的净空走廊，机器/柜台/客人全部避开。
    const bakeryHouse = new THREE.Group();
    bakeryHouse.name = 'bakery-house-v3';
    scene.add(bakeryHouse);
    const bhWall = '#ffe1b0', bhTrim = '#b87750', bhWood = '#a96345', bhRoof = '#cb8060';
    // 地板、台基、墙与天花
    M.boxMesh(bakeryHouse, '#b97a53', 7.16, 0.14, 6.34, 0.10, 0.04, 7.9, 0.04, -6.92);
    M.boxMesh(bakeryHouse, '#d8a66f', 6.72, 0.04, 5.92, 0.05, 0.01, 7.93, 0.12, -6.92, { cast: false });
    const bakeryBackWall = M.boxMesh(bakeryHouse, bhWall, 0.18, 5.46, 6.2, 0.04, 0.025, 11.31, 2.73, -6.92);
    M.boxMesh(bakeryHouse, bhWall, 7.0, 5.46, 0.18, 0.04, 0.025, 7.9, 2.73, -9.93);
    M.boxMesh(bakeryHouse, bhWall, 7.0, 5.46, 0.18, 0.04, 0.025, 7.9, 2.73, -3.91);
    M.boxMesh(bakeryHouse, '#fff0d2', 6.86, 0.08, 6.06, 0.04, 0.015, 7.9, 5.43, -6.92, { cast: false });
    // 正墙（西面）按窗和门开洞：大橱窗、门洞、门上方与窗边都有墙。
    const bhWinZ0 = -9.25, bhWinZ1 = -6.15, bhWinY0 = 1.02, bhWinY1 = 2.80;
    const bhDoorZ0 = -5.59, bhDoorZ1 = -4.59, bhDoorH = 2.24;
    const addFrontWall = (z0, z1, y0, y1) => M.boxMesh(bakeryHouse, bhWall, 0.18, y1 - y0, z1 - z0, 0.035, 0.018, 4.49, (y0 + y1) / 2, (z0 + z1) / 2);
    addFrontWall(-10.02, bhWinZ0, 0, 5.46);
    addFrontWall(bhWinZ0, bhWinZ1, 0, bhWinY0);
    addFrontWall(bhWinZ0, bhWinZ1, bhWinY1, 5.46);
    addFrontWall(bhWinZ1, bhDoorZ0, 0, 5.46);
    addFrontWall(bhDoorZ0, bhDoorZ1, bhDoorH, 5.46);
    addFrontWall(bhDoorZ1, -3.82, 0, 5.46);
    // 大橱窗：暖玻璃、木窗框、窗棂、窗台与窗外香草花箱
    const bhGlassMat = new THREE.MeshStandardMaterial({ color: '#ffe1a5', emissive: '#f5ad5e', emissiveIntensity: 0.24, roughness: 0.18, metalness: 0.02, transparent: true, opacity: 0.68 });
    const bhGlass = new THREE.Mesh(new THREE.PlaneGeometry(bhWinZ1 - bhWinZ0, bhWinY1 - bhWinY0), bhGlassMat);
    bhGlass.rotation.y = -Math.PI / 2; bhGlass.position.set(4.385, (bhWinY0 + bhWinY1) / 2, (bhWinZ0 + bhWinZ1) / 2); bakeryHouse.add(bhGlass);
    M.boxMesh(bakeryHouse, bhWood, 0.13, 0.13, bhWinZ1 - bhWinZ0 + 0.26, 0.04, 0.02, 4.37, bhWinY1 + 0.03, (bhWinZ0 + bhWinZ1) / 2);
    M.boxMesh(bakeryHouse, bhWood, 0.13, 0.13, bhWinZ1 - bhWinZ0 + 0.26, 0.04, 0.02, 4.37, bhWinY0 - 0.03, (bhWinZ0 + bhWinZ1) / 2);
    for (const z of [bhWinZ0, bhWinZ1]) M.boxMesh(bakeryHouse, bhWood, 0.13, bhWinY1 - bhWinY0 + 0.18, 0.13, 0.04, 0.02, 4.37, (bhWinY0 + bhWinY1) / 2, z);
    for (const frac of [0.34, 0.67]) M.boxMesh(bakeryHouse, bhWood, 0.10, bhWinY1 - bhWinY0, 0.085, 0.03, 0.018, 4.345, (bhWinY0 + bhWinY1) / 2, bhWinZ0 + (bhWinZ1 - bhWinZ0) * frac);
    M.boxMesh(bakeryHouse, bhWood, 0.10, 0.08, bhWinZ1 - bhWinZ0, 0.03, 0.018, 4.345, bhWinY0 + (bhWinY1 - bhWinY0) * 0.56, (bhWinZ0 + bhWinZ1) / 2);
    M.boxMesh(bakeryHouse, bhWood, 0.36, 0.11, bhWinZ1 - bhWinZ0 + 0.34, 0.045, 0.022, 4.30, bhWinY0 - 0.13, (bhWinZ0 + bhWinZ1) / 2);
    M.boxMesh(bakeryHouse, '#bd7952', 0.29, 0.24, 2.72, 0.055, 0.025, 4.22, 0.82, -7.72);
    for (let i = 0; i < 7; i++) {
      const hz = -8.95 + i * 0.42;
      M.ellipsoid(bakeryHouse, i % 2 ? '#7fb77b' : '#98ca83', 0.25, 0.16, 0.19, 4.24, 0.97, hz, { cast: false });
      M.ellipsoid(bakeryHouse, i % 3 ? '#e6b967' : '#fff0ba', 0.09, 0.12, 0.09, 4.16, 1.08, hz + 0.04, { cast: false });
    }
    // 山墙上的一扇小圆窗
    const bhRoundMat = new THREE.MeshStandardMaterial({ color: '#ffe2a2', emissive: '#ffbb6a', emissiveIntensity: 0.30, roughness: 0.2, transparent: true, opacity: 0.8 });
    const bhRound = new THREE.Mesh(new THREE.CircleGeometry(0.34, 28), bhRoundMat);
    bhRound.rotation.y = -Math.PI / 2; bhRound.position.set(4.38, 4.73, -7.92); bakeryHouse.add(bhRound);
    const bhRoundRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.065, 8, 28), M.material(bhWood, { roughness: 0.75 }));
    bhRoundRing.rotation.y = Math.PI / 2; bhRoundRing.position.set(4.355, 4.73, -7.92); bakeryHouse.add(bhRoundRing);
    M.boxMesh(bakeryHouse, bhWood, 0.06, 0.68, 0.05, 0.02, 0.012, 4.33, 4.73, -7.92, { cast: false });
    M.boxMesh(bakeryHouse, bhWood, 0.06, 0.05, 0.68, 0.02, 0.012, 4.33, 4.73, -7.92, { cast: false });
    // 入户门：木门框、敞开木门、门把手与台阶（门口净空，无任何家具）
    M.boxMesh(bakeryHouse, bhWood, 0.16, bhDoorH + 0.32, 0.14, 0.045, 0.022, 4.38, (bhDoorH + 0.32) / 2, bhDoorZ0);
    M.boxMesh(bakeryHouse, bhWood, 0.16, bhDoorH + 0.32, 0.14, 0.045, 0.022, 4.38, (bhDoorH + 0.32) / 2, bhDoorZ1);
    M.boxMesh(bakeryHouse, bhWood, 0.16, 0.15, bhDoorZ1 - bhDoorZ0 + 0.28, 0.045, 0.022, 4.38, bhDoorH + 0.08, (bhDoorZ0 + bhDoorZ1) / 2);
    M.boxMesh(bakeryHouse, '#e6c191', 0.92, 0.075, 1.36, 0.05, 0.02, 4.03, 0.04, -5.09);
    const bhDoorHinge = new THREE.Group();
    bhDoorHinge.position.set(4.39, 0, bhDoorZ0);
    bhDoorHinge.rotation.y = 1.72;
    M.boxMesh(bhDoorHinge, '#b86b45', 0.075, 2.17, 0.99, 0.075, 0.028, 0, 1.095, 0.495);
    M.boxMesh(bhDoorHinge, '#f0bd7e', 0.035, 0.52, 0.58, 0.055, 0.018, -0.045, 1.56, 0.495);
    M.boxMesh(bhDoorHinge, '#f7d7a2', 0.03, 0.36, 0.42, 0.04, 0.015, -0.06, 1.56, 0.495, { cast: false });
    M.boxMesh(bhDoorHinge, '#e0ad6e', 0.035, 0.42, 0.58, 0.055, 0.018, -0.045, 0.72, 0.495);
    M.ellipsoid(bhDoorHinge, '#ffd06d', 0.075, 0.075, 0.075, -0.085, 1.12, 0.86, { metalness: 0.4, roughness: 0.28 });
    bakeryHouse.add(bhDoorHinge);
    // 山墙与双坡屋顶（真正的尖顶屋）
    const bhGableMat = new THREE.MeshStandardMaterial({ color: bhWall, side: THREE.DoubleSide, roughness: 0.92 });
    let bakeryBackGable = null;
    for (const gx of [4.43, 11.37]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([gx,5.45,-10.02, gx,5.45,-3.82, gx,6.42,-6.92], 3));
      geo.computeVertexNormals();
      const gable = new THREE.Mesh(geo, bhGableMat);
      bakeryHouse.add(gable);
      if (gx === 11.37) bakeryBackGable = gable;
    }
    const bhSlope = Math.atan2(1.0, 3.5);
    M.boxMesh(bakeryHouse, bhRoof, 7.68, 0.16, 3.72, 0.06, 0.03, 7.9, 5.96, -6.92 + 1.77, { rx: bhSlope });
    M.boxMesh(bakeryHouse, bhRoof, 7.68, 0.16, 3.72, 0.06, 0.03, 7.9, 5.96, -6.92 - 1.77, { rx: -bhSlope });
    M.boxMesh(bakeryHouse, '#9b5b43', 7.82, 0.12, 0.22, 0.05, 0.025, 7.9, 6.47, -6.92);
    // 高大醒目的牌匾，放在门与窗上方，不遮住任何窗或入口
    const bhSign = M.createSignBoard({ text:'🥖 麦田面包房', sub:'现烤面包 · 每日新鲜', w:4.35, h:0.9, bg:'#fff2cf', bg2:'#ffd99b', frame:'#9c593d', border:'#9c593d', textColor:'#633c2b', subColor:'#8f5b3d', accent:'#e29b53', fontSize:118 });
    bhSign.rotation.y = -Math.PI / 2; bhSign.position.set(4.27, 3.72, -6.92); bakeryHouse.add(bhSign);
    for (const z of [-9.12, -4.72]) M.ellipsoid(bakeryHouse, '#ffd685', 0.085, 0.11, 0.085, 4.24, 3.18, z, { emissive: '#ffb14c', emissiveIntensity: 1.0, cast: false });
    const bhLamp = new THREE.PointLight('#ffc47c', 7.5, 11, 2); bhLamp.position.set(7.75, 4.0, -6.92); bakeryHouse.add(bhLamp);
    // 全新的暖木售卖柜台 + 玻璃展示柜（在客人面前，玩家在柜台后工作）
    const bhCR = D.SHOPS.bakery.counterRect;
    const bhCX = (bhCR.xMin + bhCR.xMax) / 2, bhCZ = (bhCR.zMin + bhCR.zMax) / 2;
    M.boxMesh(bakeryHouse, '#936044', bhCR.xMax - bhCR.xMin - 0.06, 0.92, bhCR.zMax - bhCR.zMin - 0.12, 0.09, 0.035, bhCX, 0.46, bhCZ);
    M.boxMesh(bakeryHouse, '#f3d09d', bhCR.xMax - bhCR.xMin + 0.06, 0.11, bhCR.zMax - bhCR.zMin + 0.03, 0.055, 0.026, bhCX, 0.965, bhCZ);
    M.boxMesh(bakeryHouse, '#bd8057', 0.05, 0.74, bhCR.zMax - bhCR.zMin - 0.26, 0.025, 0.012, bhCR.xMin - 0.015, 0.48, bhCZ);
    for (let i = 0; i < 5; i++) {
      const deco = M.createFlowerCrop(D.BAKERY_PRODUCT_ORDER[i]); if (!deco) continue;
      deco.scale.setScalar(0.46); deco.position.set(bhCX - 0.02, 1.06, bhCR.zMin + 0.5 + i * 0.72); bakeryHouse.add(deco);
    }
    const bhCounterSign = M.createSignBoard({ text:'今日现烤', w:1.55, h:0.42, bg:'#4e3a32', bg2:'#3d2e29', frame:'#b06d4c', border:'#b06d4c', accent:'#f3b56b', textColor:'#ffdd9e', fontSize:132, flower:false });
    bhCounterSign.rotation.y = -Math.PI / 2; bhCounterSign.position.set(bhCR.xMin - 0.13, 1.78, bhCZ); bakeryHouse.add(bhCounterSign);
    // 后厨不是文案：用独立瓷砖地面、门洞立柱/横梁、牌匾、瓷砖墙与调味瓶架明确划出烘焙后厨。
    const bhKitchen = new THREE.Group();
    bhKitchen.name = 'bakery-back-kitchen';
    bakeryHouse.add(bhKitchen);
    const bhKX0 = 7.98, bhKX1 = 11.15, bhKZ0 = -9.50, bhKZ1 = -5.30;
    const bhTileCols = ['#f4d8a5', '#f7e4be'];
    const bhTileW = (bhKZ1 - bhKZ0) / 8, bhTileD = (bhKX1 - bhKX0) / 6;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) {
      M.boxMesh(bhKitchen, bhTileCols[(r + c) % 2], bhTileD - 0.018, 0.018, bhTileW - 0.018, 0.018, 0.004,
        bhKX0 + (r + 0.5) * bhTileD, 0.151, bhKZ0 + (c + 0.5) * bhTileW, { cast: false, roughness: 0.72 });
    }
    const bhBackDecorStart = bhKitchen.children.length;
    // 半开放后厨门洞：两道立柱 + 横梁，中央挂「烘焙后厨」牌匾；不落地挡路。
    for (const pz of [bhKZ0 + 0.10, bhKZ1 - 0.10]) M.boxMesh(bhKitchen, '#8e573c', 0.14, 2.56, 0.14, 0.035, 0.018, bhKX0, 1.38, pz);
    M.boxMesh(bhKitchen, '#8e573c', 0.16, 0.24, bhKZ1 - bhKZ0 + 0.1, 0.035, 0.018, bhKX0, 2.77, (bhKZ0 + bhKZ1) / 2);
    M.boxMesh(bhKitchen, '#e9c68e', 0.08, 0.12, bhKZ1 - bhKZ0 + 0.22, 0.03, 0.015, bhKX0, 2.92, (bhKZ0 + bhKZ1) / 2);
    const bhKitchenSign = M.createSignBoard({ text:'烘焙后厨', sub:'B A K I N G   K I T C H E N', w:1.92, h:0.46, bg:'#4d655e', bg2:'#36504b', frame:'#d69a5c', border:'#d69a5c', accent:'#f0b86c', textColor:'#fff1c9', subColor:'#d7e3ca', fontSize:128, flower:false });
    bhKitchenSign.rotation.y = -Math.PI / 2;
    bhKitchenSign.position.set(11.15, 2.43, (bhKZ0 + bhKZ1) / 2);
    bhKitchen.add(bhKitchenSign);
    // 东墙瓷砖防溅面：奶油/浅绿两色手工砖，与木质层架、玻璃调料瓶。
    for (let r = 0; r < 2; r++) for (let c = 0; c < 10; c++) {
      const tw = 0.315, th = 0.34;
      M.boxMesh(bhKitchen, bhTileCols[(r + c) % 2], 0.035, th - 0.018, tw - 0.018, 0.02, 0.006,
        11.20, 1.18 + r * th, bhKZ0 + 0.20 + c * tw, { cast: false, roughness: 0.72 });
    }
    M.boxMesh(bhKitchen, '#8e573c', 0.20, 0.065, 3.15, 0.03, 0.015, 11.12, 1.80, -7.38);
    const bhJarCols = ['#d99b58', '#f0d097', '#9ec08c', '#e5a57e', '#f6e0ac', '#c6d6ae'];
    for (let i = 0; i < 6; i++) {
      const jz = -8.75 + i * 0.54;
      M.cyl(bhKitchen, bhJarCols[i], 0.085, 0.10, 0.23, 11.10, 1.95, jz, { seg: 16, roughness: 0.35 });
      M.ellipsoid(bhKitchen, '#ffe1a1', 0.07, 0.06, 0.07, 11.10, 2.08, jz, { cast: false });
    }
    M.boxMesh(bhKitchen, '#7d8f8b', 0.025, 0.42, 1.55, 0.03, 0.015, 11.145, 1.62, -6.86, { cast: false });
    const bakeryBackDecor = new THREE.Group();
    bakeryBackDecor.name = 'bakery-back-wall-decor';
    bakeryHouse.add(bakeryBackDecor);
    while (bhKitchen.children.length > bhBackDecorStart) bakeryBackDecor.add(bhKitchen.children[bhKitchen.children.length - 1]);
    const bhKitchenLamp = new THREE.PointLight('#ffc47c', 5.2, 8, 2); bhKitchenLamp.position.set(9.45, 3.25, -7.38); bhKitchen.add(bhKitchenLamp);

    /* ============================== 四家新店：完整临街小屋 ============================== */
    const RETAIL_STYLES = {
      bookstore: { wall:'#d9e8f8', trim:'#8eaed0', roof:'#819fbe', door:'#9fbcd8', floor:'#e7d4b3', glass:'#ffdf9f', glow:'#ffcc85', signTitle:'🐻 小熊书屋', sub:'一页故事 · 一盏暖灯' },
      grocery: { wall:'#ffe7aa', trim:'#aa8dcf', roof:'#9d82c3', door:'#c6a6e2', floor:'#f0d6a8', glass:'#ffe6a6', glow:'#ffd084', signTitle:'✨ 星语杂货铺', sub:'星星点点 · 装进口袋' },
      dessert: { wall:'#fff0e3', trim:'#e6a8c0', roof:'#e8adc4', door:'#f4bfce', floor:'#f8e4cf', glass:'#ffdbe9', glow:'#ffd1df', signTitle:'🧁 云朵甜品屋', sub:'云朵白 · 奶油粉' },
      teahouse: { wall:'#ffe4d9', trim:'#8cc2a5', roof:'#86bba2', door:'#f5b7a6', floor:'#e8d6b4', glass:'#ffe2b0', glow:'#ffd394', signTitle:'🍑 蜜桃茶屋', sub:'一盏清茶 · 半日清闲' }
    };
    // 非花店的扩建后场：隐藏原后墙，接上同坡度屋顶、山墙、地面、侧墙、后墙、吊灯与货架。
    // 扩建前整组隐藏；扩建后3个新工位位于后方新房间里，不在原建筑里穿模。
    const expansionVisuals = {};
    function buildRearAnnex(g, shopId, style, side, cx, H, opts) {
      opts = opts || {};
      const ext = new THREE.Group(); ext.name = 'rear-annex-' + shopId; ext.visible = false; g.add(ext);
      const ex = (color, w, h, d, u, v, y, o) =>
        M.boxMesh(ext, color, w, h, d, (o && o.radius) || .05, (o && o.bevel) || .022, side * (4.4 + u), y, cx + v, o || {});
      const exX = u => side * (4.4 + u);
      const roofY = opts.roofY == null ? H + .46 : opts.roofY;
      const apexY = opts.apex == null ? H + .90 : opts.apex;
      const ridgeY = opts.ridgeY == null ? H + .97 : opts.ridgeY;
      const slope = opts.slope == null ? Math.atan2(1.0, 3.6) : opts.slope;
      ex('#b98255', 2.35, .14, 6.22, 8.05, 0, .03, { radius:.10, bevel:.04 });
      ex(style.floor, 2.25, .03, 5.94, 8.05, 0, .115, { cast:false, radius:.04, bevel:.012 });
      for (const zz of [-3.01, 3.01]) ex(style.wall, 2.32, H, .18, 8.06, zz, H/2);
      ex(style.wall, .18, H, 6.2, 9.22, 0, H/2);
      for (const zz of [-2.89, 2.89]) {
        ex(style.trim, 2.18, .23, .11, 8.08, zz, .255, { cast:false });
        ex(style.trim, 2.18, .075, .09, 8.08, zz, 1.20, { cast:false });
      }
      ex(style.trim, .11, .23, 5.94, 9.125, 0, .255, { cast:false });
      ex(style.trim, .09, .075, 5.90, 9.125, 0, 1.20, { cast:false });
      // 后场屋顶沿原双坡屋顶继续向后，不覆盖/不穿插原前厅屋顶。
      M.boxMesh(ext, style.roof, 2.48, .16, 3.72, .06, .03, exX(8.57), roofY, cx + 1.77, { rx:slope });
      M.boxMesh(ext, style.roof, 2.48, .16, 3.72, .06, .03, exX(8.57), roofY, cx - 1.77, { rx:-slope });
      M.boxMesh(ext, style.trim, 2.30, .11, .22, .05, .025, exX(8.58), ridgeY, cx);
      const gm = new THREE.MeshStandardMaterial({ color: style.wall, side: THREE.DoubleSide, roughness:.92 });
      const gx = exX(9.22), backGable = new THREE.Mesh(new THREE.BufferGeometry(), gm);
      backGable.geometry.setAttribute('position', new THREE.Float32BufferAttribute([gx, H - .02, cx - 3.1, gx, H - .02, cx + 3.1, gx, apexY, cx], 3));
      backGable.geometry.computeVertexNormals(); ext.add(backGable);
      // 屋后收口：圆形花格窗 + 工坊牌匾，让加建部分也是完整立面而不是一面素墙。
      const backWinR = opts.backWinRadius == null ? .52 : opts.backWinRadius;
      const backWinY = opts.backWinY == null ? H - .92 : opts.backWinY;
      const backFaceX = exX(9.22) + side * .105;
      const backWinMat = new THREE.MeshStandardMaterial({ color:style.floor, emissive:style.glow || '#ffd49a', emissiveIntensity:.30, roughness:.22 });
      const backWin = new THREE.Mesh(new THREE.CircleGeometry(backWinR, 28), backWinMat);
      backWin.rotation.y = side * Math.PI / 2; backWin.position.set(backFaceX, backWinY, cx); ext.add(backWin);
      const backRing = new THREE.Mesh(new THREE.TorusGeometry(backWinR + .055, .065, 8, 28), M.material(style.trim, { roughness:.75 }));
      backRing.rotation.y = side * Math.PI / 2; backRing.position.set(backFaceX + side * .018, backWinY, cx); ext.add(backRing);
      M.boxMesh(ext, style.trim, .055, backWinR * 2.03, .065, .022, .012, backFaceX + side * .01, backWinY, cx, { cast:false });
      M.boxMesh(ext, style.trim, .055, .065, backWinR * 2.03, .022, .012, backFaceX + side * .01, backWinY, cx, { cast:false });
      const backSign = M.createSignBoard({ text:'后场工坊', sub:'W O R K S H O P', w:2.55, h:.50, bg:'#fff5df', bg2:style.floor, frame:style.trim, border:style.trim, textColor:'#5a4034', subColor:'#80634f', accent:style.glow, fontSize:118, flower:false });
      backSign.rotation.y = side * Math.PI / 2;
      backSign.position.set(backFaceX + side * .02, opts.backSignY == null ? H - 1.85 : opts.backSignY, cx);
      ext.add(backSign);
      // 后场照明与后墙货架：暖色玻璃罐/书盒/货盒，保持各店主题色。
      for (const zz of [-1.82, 1.82]) {
        M.cyl(ext, '#6d4c3d', .012, .012, .60, exX(8.30), H - .32, cx + zz, { seg:8, cast:false });
        M.cyl(ext, style.trim, .20, .32, .22, exX(8.30), H - .92, cx + zz, { seg:20, cast:false });
        M.ellipsoid(ext, style.glow, .14, .09, .14, exX(8.30), H - 1.08, cx + zz, { emissive:style.glow, emissiveIntensity:.9, cast:false });
      }
      for (let r = 0; r < 3; r++) {
        ex(style.trim, .19, .06, 4.62, 9.04, 0, .68 + r * .64, { cast:false });
        for (let c = 0; c < 10; c++) {
          const cols = ['#ffd37b','#d4b6ee','#ffcbb2','#b7deca','#f4e3bd','#8db7d8','#d99aaf'];
          ex(cols[(c + r + shopId.length) % cols.length], .17, .27 + (c % 3) * .045, .29, 9.10, -1.8 + c * .40, .86 + r * .64, { cast:false, radius:.035, bevel:.018 });
        }
      }
      const warm = new THREE.PointLight(style.glow || '#ffd49a', 5.4, 9, 2); warm.position.set(exX(8.2), H - .55, cx); ext.add(warm);
      return ext;
    }
    const bakeryStyle = { wall:bhWall, trim:bhTrim, roof:bhRoof, floor:'#d8a66f', glow:'#ffc47c' };
    const bakeryAnnex = buildRearAnnex(bakeryHouse, 'bakery', bakeryStyle, 1, -6.92, 5.46, { roofY:5.96, apex:6.42, ridgeY:6.47, slope:bhSlope });
    expansionVisuals.bakery = { ext:bakeryAnnex, backWall:bakeryBackWall, backGable:bakeryBackGable, backDecor:[bakeryBackDecor], streetObjects:[bakeryRearTree] };

    const retailHouses = {};
    for (const shopId of ['bookstore', 'grocery', 'dessert', 'teahouse']) {
      const cfg = D.SHOPS[shopId], st = RETAIL_STYLES[shopId], s = cfg.side, cx = cfg.centerZ;
      const g = new THREE.Group(); g.name = 'retail-house-' + shopId; scene.add(g); retailHouses[shopId] = g;
      const bx = (color,w,h,d,u,v,y,o) => M.boxMesh(g, color, w, h, d, (o && o.radius) || 0.05, (o && o.bevel) || 0.022, s * (4.4 + u), y, cx + v, o || {});
      const H = 4.6;
      // 地板 / 基石 / 墙体
      bx('#b98255', 7.0, .14, 6.22, 3.5, 0, .03, { radius:.10, bevel:.04 });
      bx(st.floor, 6.72, .03, 5.94, 3.57, 0, .115, { cast:false, radius:.04, bevel:.012 });
      // 正面不建整面实墙：下面只拼窗/门洞口四周的墙片，保证从外面能透过窗与敞开的门看到店内。
      const retailBackWall = bx(st.wall, .18, H, 6.2, 6.91, 0, H/2);
      bx(st.wall, 6.9, H, .18, 3.5, 3.01, H/2);
      bx(st.wall, 6.9, H, .18, 3.5, -3.01, H/2);
      // 正面墙：大橱窗（v -2.3..0.7，y 1.0..2.68）+ 门洞（v 1.309..2.349，高 2.24）
      bx(st.wall, .18, H, .80, .09, -2.70, H/2);
      bx(st.wall, .18, 1.0, 3.0, .09, -.80, .50);
      bx(st.wall, .18, H - 2.68, 3.0, .09, -.80, (H + 2.68)/2);
      bx(st.wall, .18, H, .609, .09, 1.0045, H/2);
      bx(st.wall, .18, H - 2.24, 1.04, .09, 1.829, (H + 2.24)/2);
      bx(st.wall, .18, H, .751, .09, 2.7245, H/2);
      // 橱窗：近乎清透的暖玻璃（低不透明度、不写深度），从街边能真正看见店内的柜台、货架与灯。
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.68), new THREE.MeshStandardMaterial({ color:st.glass, emissive:st.glow, emissiveIntensity:.06, roughness:.06, metalness:0, transparent:true, opacity:.12, depthWrite:false, side:THREE.DoubleSide }));
      glass.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2; glass.position.set(s * 4.382, 1.84, cx - .80); glass.renderOrder = 3; g.add(glass);
      const glassSheenMat = new THREE.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:.10, depthWrite:false, side:THREE.DoubleSide, toneMapped:false });
      for (let i = 0; i < 2; i++) {
        const sheen = new THREE.Mesh(new THREE.PlaneGeometry(.16, 1.55), glassSheenMat);
        sheen.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2; sheen.rotation.z = -.35;
        sheen.position.set(s * 4.365, 1.84, cx - .80 - .85 + i * 1.90); sheen.renderOrder = 4; g.add(sheen);
      }
      M.boxMesh(g, st.trim, .13, .13, 3.25, .045, .02, s * 4.38, 2.68, cx - .80);
      M.boxMesh(g, st.trim, .13, .13, 3.25, .045, .02, s * 4.38, 1.00, cx - .80);
      for (const v of [-2.3, .7]) M.boxMesh(g, st.trim, .13, 1.80, .13, .045, .02, s * 4.38, 1.84, cx + v);
      for (const v of [-1.5, -.1]) M.boxMesh(g, st.trim, .09, 1.68, .085, .03, .015, s * 4.345, 1.84, cx + v);
      M.boxMesh(g, st.trim, .09, .08, 3.0, .03, .015, s * 4.345, 1.75, cx - .80);
      M.boxMesh(g, st.trim, .34, .10, 3.28, .045, .022, s * 4.30, .90, cx - .80);
      for (let i = 0; i < 5; i++) {
        const pv = -2.05 + i * .58;
        M.ellipsoid(g, i % 2 ? '#82bd87' : '#9ed19a', .24, .15, .20, s * 4.24, 1.02, cx + pv);
        M.ellipsoid(g, i % 2 ? st.glass : '#fff5d0', .085, .10, .085, s * 4.16, 1.14, cx + pv, { cast:false });
      }
      // 门框、台阶、敞开木门
      for (const v of [1.309, 2.349]) M.boxMesh(g, st.trim, .15, 2.38, .14, .045, .022, s * 4.39, 1.19, cx + v);
      M.boxMesh(g, st.trim, .15, .15, 1.18, .045, .022, s * 4.39, 2.31, cx + 1.829);
      M.boxMesh(g, '#e6c191', .92, .075, 1.35, .05, .02, s * 4.03, .04, cx + 1.829);
      const hinge = new THREE.Group(); hinge.position.set(s * 4.39, 0, cx + 1.309); hinge.rotation.y = s * 1.72;
      M.boxMesh(hinge, st.door, .075, 2.15, .99, .07, .028, 0, 1.075, .495);
      M.boxMesh(hinge, '#fff2d7', .03, .48, .55, .05, .018, -s * .04, 1.52, .495, { cast:false });
      M.boxMesh(hinge, '#f5d393', .03, .36, .42, .04, .015, -s * .055, .73, .495, { cast:false });
      M.ellipsoid(hinge, '#ffd06d', .075, .075, .075, -s * .09, 1.08, .85, { metalness:.4, roughness:.28 });
      g.add(hinge);
      // 山墙、双坡屋顶、屋脊
      const gableMat = new THREE.MeshStandardMaterial({ color:st.wall, side:THREE.DoubleSide, roughness:.92 });
      let retailBackGable = null;
      for (const gx of [s * 4.43, s * 11.37]) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute([gx,H-0.02,cx-3.1, gx,H-0.02,cx+3.1, gx,H+.90,cx], 3));
        geo.computeVertexNormals(); const gable = new THREE.Mesh(geo, gableMat); g.add(gable);
        if (gx === s * 11.37) retailBackGable = gable;
      }
      const slope = Math.atan2(1.0, 3.6);
      M.boxMesh(g, st.roof, 7.68, .16, 3.72, .06, .03, s * 7.9, H + .46, cx + 1.77, { rx:slope });
      M.boxMesh(g, st.roof, 7.68, .16, 3.72, .06, .03, s * 7.9, H + .46, cx - 1.77, { rx:-slope });
      M.boxMesh(g, st.trim, 7.82, .11, .22, .05, .025, s * 7.9, H + .97, cx);
      // 门头牌匾与两盏暖灯
      const sign = M.createSignBoard({ text:st.signTitle, sub:st.sub, w:3.95, h:.76, bg:'#fff5df', bg2:st.floor, frame:st.trim, border:st.trim, textColor:'#5a4034', subColor:'#80634f', accent:st.glow, fontSize:118 });
      sign.rotation.y = -s * Math.PI / 2; sign.position.set(s * 4.26, 3.34, cx); g.add(sign);
      for (const v of [.95, 2.72]) M.ellipsoid(g, '#ffe097', .085, .11, .085, s * 4.25, 2.58, cx + v, { emissive:st.glow, emissiveIntensity:.9, cast:false });
      // 售卖柜台（沿用各自碰撞位置）
      const c = cfg.counterRect, cxw = (c.xMin + c.xMax) / 2, czw = (c.zMin + c.zMax) / 2;
      bx('#936044', c.xMax - c.xMin - .06, .91, c.zMax - c.zMin - .12, Math.abs(cxw) - 4.4, Math.abs(czw - cx) * Math.sign(czw - cx), .455);
      M.boxMesh(g, '#f3d09d', c.xMax - c.xMin + .06, .10, c.zMax - c.zMin + .03, .055, .026, cxw, .96, czw);
      // 店内暖光与风格挂饰
      const warm = new THREE.PointLight(st.glow, 6.2, 10, 2); warm.position.set(s * 7.9, 3.9, cx); g.add(warm);
      // 全店精修：踢脚线、护墙板腰线、吊灯、窗内低展示台。
      const retailBackBaseboard = M.boxMesh(g, st.trim, .11, .23, 5.94, .03, .016, s * 11.205, .255, cx, { cast:false });
      for (const zz of [-2.90, 2.90]) M.boxMesh(g, st.trim, 6.62, .23, .11, .03, .016, s * 7.91, .255, cx + zz, { cast:false });
      const retailBackWaist = M.boxMesh(g, st.trim, .09, .075, 5.90, .03, .016, s * 11.205, 1.20, cx, { cast:false });
      for (const zz of [-2.90, 2.90]) M.boxMesh(g, st.trim, 6.58, .075, .09, .03, .016, s * 7.91, 1.20, cx + zz, { cast:false });
      for (const zz of [-1.65, 1.65]) {
        M.cyl(g, '#6d4c3d', .018, .018, .92, s * 8.20, 4.12, cx + zz, { seg:8, cast:false });
        M.cyl(g, st.trim, .19, .30, .21, s * 8.20, 3.60, cx + zz, { seg:20, cast:false });
        M.ellipsoid(g, st.glow, .13, .09, .13, s * 8.20, 3.46, cx + zz, { emissive:st.glow, emissiveIntensity:1.0, cast:false });
      }
      // 窗内展示台：从街上透过清透橱窗就能看到的好物，不占据门口走廊。
      bx(st.trim, .56, .70, 2.18, .57, -.80, .46, { radius:.07, bevel:.03 });
      bx('#f7d9a5', .62, .065, 2.28, .57, -.80, .845, { radius:.04, bevel:.02 });
      for (let i = 0; i < 5; i++) {
        const wv = -1.70 + i * .45;
        if (shopId === 'bookstore') {
          for (let k = 0; k < 3; k++) M.boxMesh(g, ['#8fb8dc','#e9c185','#dca3b5','#9fc8ae','#f2ddae'][(i + k) % 5], .23, .28 + k * .035, .065, .02, .01, s * 4.92, .99 + k * .015, cx + wv + (k - 1) * .07, { rz: (k - 1) * .05 });
        } else if (shopId === 'grocery') {
          M.boxMesh(g, ['#ffd37b','#d4b6ee','#ffcbb2','#b7deca','#ffdc8a'][i], .34, .27 + (i % 2) * .10, .31, .06, .028, s * 4.91, 1.05 + (i % 2) * .045, cx + wv);
          M.ellipsoid(g, '#fff1b0', .08, .08, .08, s * 4.87, 1.24 + (i % 2) * .10, cx + wv, { emissive:'#ffd269', emissiveIntensity:.4, cast:false });
        } else if (shopId === 'dessert') {
          const dish = new THREE.Mesh(new THREE.CylinderGeometry(.16, .14, .035, 22), new THREE.MeshStandardMaterial({ color:'#fff7e7', roughness:.25 }));
          dish.position.set(s * 4.91, .91, cx + wv); g.add(dish);
          const sweet = M.createFlowerCrop('butterCookie'); sweet.scale.setScalar(.38); sweet.position.set(s * 4.91, .94, cx + wv); g.add(sweet);
        } else {
          M.cyl(g, ['#f2b19f','#9ecfb4','#f1d49d','#c6ddbb','#e2b59f'][i % 5], .105, .12, .21, s * 4.91, .98, cx + wv, { seg:18, roughness:.32 });
          M.ellipsoid(g, '#fff3d0', .09, .04, .09, s * 4.91, 1.093, cx + wv, { cast:false });
        }
      }
      const backThemeStart = g.children.length;
      if (shopId === 'bookstore') {
        for (let r = 0; r < 3; r++) {
          M.boxMesh(g, '#a56e4e', 5.4, .055, .32, .025, .015, s * 11.18, .75 + r * .68, cx - .6);
          for (let i = 0; i < 14; i++) M.boxMesh(g, ['#8db7d8','#f1c98f','#d99aaf','#9fc6a4','#f4e3bd'][i % 5], .18, .38 + (i % 3) * .06, .26, .025, .012, s * 11.12, 1.0 + r * .68, cx - 3.0 + i * .38);
        }
      } else if (shopId === 'grocery') {
        for (let i = 0; i < 7; i++) {
          const sz = cx - 2.7 + i * .90;
          M.boxMesh(g, ['#ffd37b','#d4b6ee','#ffcbb2','#b7deca'][i % 4], .50, .40 + (i % 3) * .08, .50, .07, .03, s * 11.12, 2.25 - (i % 2) * .55, sz);
          M.ellipsoid(g, '#ffe293', .11, .11, .055, s * 10.85, 2.72 + (i % 2) * .50, sz, { emissive:'#ffcf66', emissiveIntensity:.6, cast:false });
        }
      } else if (shopId === 'dessert') {
        M.boxMesh(g, '#e8f4f7', 2.5, 1.45, .55, .10, .04, s * 10.76, .86, cx + 1.2, { transparent:true, opacity:.7, roughness:.22 });
        M.boxMesh(g, '#fff5df', 2.5, .11, .63, .05, .02, s * 10.76, 1.61, cx + 1.2);
        for (let i = 0; i < 5; i++) {
          const pastry = M.createFlowerCrop('butterCookie'); pastry.scale.setScalar(.55);
          pastry.position.set(s * 10.55, 1.20, cx + .1 + i * .5); g.add(pastry);
        }
      } else if (shopId === 'teahouse') {
        for (let i = 0; i < 9; i++) {
          const sz = cx - 2.55 + i * .64;
          M.cyl(g, ['#f2b19f','#9ecfb4','#f1d49d','#c6ddbb','#e2b59f'][i % 5], .13, .15, .30, s * 11.10, 1.82 + (i % 2) * .48, sz, { seg:16, roughness:.35 });
          M.ellipsoid(g, '#fff0c9', .12, .055, .12, s * 11.10, 2.00 + (i % 2) * .48, sz, { cast:false });
        }
        for (let r = 0; r < 2; r++) M.boxMesh(g, '#a86f51', .20, .055, 3.75, .03, .016, s * 11.16, 1.69 + r * .48, cx);
      }
      const retailBackDecor = [retailBackBaseboard, retailBackWaist, ...g.children.slice(backThemeStart)];
      const retailAnnex = buildRearAnnex(g, shopId, st, s, cx, H);
      expansionVisuals[shopId] = { ext:retailAnnex, backWall:retailBackWall, backGable:retailBackGable, backDecor:retailBackDecor, streetObjects:shopId === 'teahouse' ? [teahouseRearTree] : [] };
      // 小装饰：窗边小地毯 / 门口香草，不影响碰撞。
      M.boxMesh(g, st.floor, .88, .025, 1.65, .12, .01, s * 6.15, .135, cx + .15, { cast:false });
    }

    /* ============================== 花圃花箱 ============================== */
    const plotVisuals = [];
    function makePlotVisual(spot) {
      const root = new THREE.Group();
      root.name = 'plot-' + spot.index;
      const baseY = spot.floor === 1 ? H : 0;
      root.position.set(spot.x, baseY, spot.z);
      root.userData.kind = 'plot';
      root.userData.index = spot.index;
      // 奶油色描边的木质花箱
      M.boxMesh(root, '#c99468', 0.74, 0.325, 0.74, 0.11, 0.04, 0, 0.1625, 0, { roughness: 0.86 });
      M.boxMesh(root, '#dcae80', 0.72, 0.12, 0.72, 0.10, 0.035, 0, 0.285, 0, { roughness: 0.83 });
      // 立面的小花纹与四角圆钉
      for (let s = -1; s <= 1; s++) {
        M.boxMesh(root, '#eec9a0', 0.025, 0.24, 0.74, 0.01, 0.008, s * 0.235, 0.1625, 0, { cast: false });
      }
      // 小抽屉拉手样式的花心
      [-1, 1].forEach(s => M.ellipsoid(root, '#ffd36e', 0.07, 0.07, 0.035, 0, 0.17, s * 0.378, { cast: false, low: true }));
      // 泥土
      M.boxMesh(root, '#6b4c3b', 0.635, 0.045, 0.635, 0.075, 0.025, 0, 0.338, 0, { roughness: 1, cast: false });
      // 土上的小石子
      for (let i = 0; i < 6; i++) {
        const a = i * 1.91 + spot.index * 0.7;
        M.ellipsoid(root, i % 2 ? '#7c5d4b' : '#5e4234', 0.035, 0.022, 0.028, Math.cos(a) * 0.22, 0.363, Math.sin(a) * 0.22, { cast: false, low: true });
      }
      // 刚种下时可看到的一对嫩芽
      const sprout = new THREE.Group();
      sprout.position.set(0, 0.365, 0);
      M.ellipsoid(sprout, '#79c06c', 0.10, 0.05, 0.055, -0.042, 0.045, 0, { cast: false }).rotation.z = 0.55;
      M.ellipsoid(sprout, '#8dd681', 0.10, 0.05, 0.055, 0.042, 0.045, 0, { cast: false }).rotation.z = -0.55;
      M.cyl(sprout, '#67ad61', 0.008, 0.011, 0.065, 0, 0.033, 0, { seg: 6, cast: false });
      root.add(sprout);
      // 成熟时星星点点的闪光（面向所有方向的小八面体）
      const sparkle = new THREE.Group();
      sparkle.visible = false;
      const starMat = new THREE.MeshBasicMaterial({ color: '#fff09a', toneMapped: false });
      for (let i = 0; i < 4; i++) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), starMat);
        const a = i / 4 * Math.PI * 2;
        star.position.set(Math.cos(a) * 0.24, 0.59 + (i % 2) * 0.13, Math.sin(a) * 0.22);
        star.userData.base = star.position.clone();
        sparkle.add(star);
      }
      root.add(sparkle);
      scene.add(root);
      return {
        index: spot.index, floor: spot.floor, x: spot.x, z: spot.z, baseY, root, sprout,
        cropType: null, cropGroup: null, sparkles: sparkle
      };
    }
    PLOT_SPOTS.forEach(spot => plotVisuals.push(makePlotVisual(spot)));
    // 真实烘焙机：每个面包店工位不再显示花圃/泥土，而是一台可入炉、可取货的台面烤箱。
    // 仍复用 plotVisuals 的互动索引，但视觉、文案与成品都只属于烘焙。
    function makeBakeryStation(index) {
      const root = new THREE.Group();
      root.name = 'bakery-machine-' + index;
      root.userData.kind = 'plot';
      root.userData.index = index;
      // 四只防滑脚与机身
      for (const zx of [-0.22, 0.22]) for (const zz of [-0.22, 0.22]) M.boxMesh(root, '#5b4035', 0.07, 0.12, 0.07, 0.018, 0.012, zx, 0.06, zz, { cast: false });
      M.boxMesh(root, '#b16a43', 0.68, 0.88, 0.62, 0.10, 0.045, 0, 0.58, 0);
      M.boxMesh(root, '#f3d59f', 0.72, 0.07, 0.66, 0.07, 0.025, 0, 1.045, 0);
      // 正面控制面板、玻璃观察窗、把手与暖光炉门
      M.boxMesh(root, '#714936', 0.05, 0.64, 0.56, 0.055, 0.02, 0.36, 0.66, 0);
      M.boxMesh(root, '#312724', 0.035, 0.34, 0.43, 0.075, 0.018, 0.397, 0.71, 0, { emissive: '#be6d35', emissiveIntensity: 0.10 });
      M.boxMesh(root, '#ffd184', 0.04, 0.07, 0.38, 0.02, 0.012, 0.405, 0.49, 0, { emissive: '#ffab4c', emissiveIntensity: 0.55, cast: false });
      M.boxMesh(root, '#eac17a', 0.055, 0.052, 0.48, 0.024, 0.014, 0.42, 0.925, 0, { metalness: 0.35, roughness: 0.35 });
      for (const z of [-0.17, 0.17]) M.ellipsoid(root, '#f5d28f', 0.034, 0.055, 0.055, 0.40, 1.0, z, { metalness: 0.3, roughness: 0.35 });
      // 顶部小烟囱与麦穗色散热格栅
      M.boxMesh(root, '#6e4a39', 0.24, 0.26, 0.31, 0.05, 0.025, -0.12, 1.20, 0);
      M.boxMesh(root, '#a77b58', 0.36, 0.035, 0.045, 0.015, 0.01, 0, 1.095, 0.20, { cast: false });
      for (let i = 0; i < 3; i++) M.boxMesh(root, '#c79362', 0.32, 0.025, 0.035, 0.01, 0.005, 0, 1.095, 0.15 + i * 0.05, { cast: false });
      const productSlot = new THREE.Group();
      productSlot.position.set(0.49, 0.68, 0);
      root.add(productSlot);
      root.userData.productSlot = productSlot;
      return root;
    }
    function makeFreshBakingMachine(index) {
      const root = new THREE.Group();
      root.name = 'fresh-oven-' + index;
      root.userData.kind = 'plot';
      root.userData.index = index;
      // 四只矮脚、奶油色搪瓷机身、铜色边线与顶部散热盘
      for (const fx of [-0.22, 0.22]) for (const fz of [-0.22, 0.22]) M.boxMesh(root, '#5e4235', 0.075, 0.13, 0.075, 0.02, 0.01, fx, 0.065, fz, { cast: false });
      M.boxMesh(root, '#5d7f7d', 0.68, 0.88, 0.60, 0.10, 0.045, 0, 0.58, 0);
      M.boxMesh(root, '#f2d3a0', 0.73, 0.075, 0.66, 0.07, 0.025, 0, 1.045, 0);
      M.boxMesh(root, '#d18b57', 0.72, 0.10, 0.64, 0.04, 0.02, 0, 0.20, 0);
      // 朝员工走道（-x）的炉门：铜色面板、黑玻璃观察窗、把手、旋钮与暖光
      M.boxMesh(root, '#745144', 0.055, 0.62, 0.52, 0.055, 0.02, -0.355, 0.64, 0, { metalness: 0.22, roughness: 0.38 });
      M.boxMesh(root, '#302926', 0.035, 0.31, 0.40, 0.065, 0.018, -0.397, 0.70, 0, { emissive: '#d17b35', emissiveIntensity: 0.16 });
      M.boxMesh(root, '#ffd084', 0.038, 0.055, 0.33, 0.02, 0.012, -0.402, 0.50, 0, { emissive: '#ffab4c', emissiveIntensity: 0.65, cast: false });
      M.boxMesh(root, '#f0c27a', 0.06, 0.052, 0.46, 0.025, 0.014, -0.42, 0.905, 0, { metalness: 0.35, roughness: 0.28 });
      for (const z of [-0.16, 0.16]) M.ellipsoid(root, '#fce0a2', 0.033, 0.052, 0.052, -0.405, 1.0, z, { metalness: 0.25, roughness: 0.3 });
      M.boxMesh(root, '#526d6b', 0.24, 0.26, 0.30, 0.05, 0.025, 0.14, 1.19, 0);
      for (let i = 0; i < 3; i++) M.boxMesh(root, '#b89a80', 0.28, 0.024, 0.03, 0.01, 0.006, 0.03, 1.094, -0.08 + i * 0.07, { cast: false });
      M.boxMesh(root, '#e5b26e', 0.48, 0.035, 0.045, 0.014, 0.008, 0.03, 1.095, 0.24, { cast: false });
      const productSlot = new THREE.Group();
      productSlot.position.set(-0.50, 0.68, 0);
      root.add(productSlot);
      root.userData.productSlot = productSlot;
      return root;
    }
    function makeRetailStation(kind, index, side) {
      const root = new THREE.Group();
      root.name = kind + '-station-' + index;
      root.userData.kind = 'plot'; root.userData.index = index;
      const fx = side === 1 ? -1 : 1; // 工作台正面朝向玩家走道
      const slot = new THREE.Group();
      root.add(slot);
      if (kind === 'grocery') {
        // 手作台：木腿、暖布台面、针线篮与小星星挂饰
        for (const a of [-.25, .25]) for (const b of [-.23, .23]) M.boxMesh(root, '#8b5f48', .075, .72, .075, .02, .012, a, .36, b);
        M.boxMesh(root, '#d7a069', .68, .09, .58, .07, .03, 0, .76, 0);
        M.boxMesh(root, '#f2cf9c', .54, .035, .45, .05, .015, fx * .015, .82, 0, { cast:false });
        M.boxMesh(root, '#c17e63', .32, .14, .26, .05, .02, fx * .05, .90, .0);
        for (let i = 0; i < 4; i++) M.ellipsoid(root, ['#ffe08a','#d7b3e8','#ffd0b8','#a8d8c0'][i], .055, .055, .055, -.19 + i * .125, .98, -.19 - i * .045, { emissive:'#ffe9a6', emissiveIntensity:.25, cast:false });
        slot.position.set(fx * .04, .93, .0);
      } else if (kind === 'bookstore') {
        // 到货格：木到货框、叠放的纸箱和书本
        M.boxMesh(root, '#a96645', .68, .46, .58, .06, .035, 0, .30, 0);
        M.boxMesh(root, '#80553e', .58, .20, .48, .04, .02, 0, .60, 0);
        for (let i = 0; i < 3; i++) M.boxMesh(root, ['#e6bf7c','#b1cbe0','#e7b6c2'][i], .53 - i * .04, .065, .38, .025, .012, 0, .72 + i * .065, -.03 + i * .045);
        M.boxMesh(root, '#d6a26f', .075, .40, .075, .02, .012, fx * .30, .78, -.31, { rz:fx * .17 });
        M.boxMesh(root, '#f7dba6', .17, .11, .20, .025, .012, fx * .35, .99, -.35, { cast:false });
        slot.position.set(fx * .04, .87, .05);
      } else if (kind === 'dessert') {
        // 甜品制作/冷藏台：奶油粉机身与玻璃小窗
        for (const a of [-.25, .25]) for (const b of [-.22, .22]) M.boxMesh(root, '#a57a66', .065, .12, .065, .02, .01, a, .06, b, { cast:false });
        M.boxMesh(root, '#eaa8c0', .68, .84, .58, .10, .05, 0, .58, 0);
        M.boxMesh(root, '#fff1dd', .72, .07, .63, .06, .025, 0, 1.02, 0);
        M.boxMesh(root, '#fce5bf', .05, .38, .42, .05, .02, fx * .35, .72, 0, { metalness:.25, roughness:.2 });
        M.boxMesh(root, '#85d2df', .032, .25, .33, .055, .015, fx * .382, .75, 0, { emissive:'#8dd9e7', emissiveIntensity:.34, cast:false });
        M.boxMesh(root, '#f8d181', .04, .045, .39, .018, .01, fx * .39, .95, 0, { metalness:.35, roughness:.3 });
        for (const z of [-.16, .16]) M.ellipsoid(root, '#fff1ce', .032, .05, .05, fx * .385, .96, z, { cast:false });
        M.boxMesh(root, '#fff5df', .18, .13, .22, .05, .02, fx * .10, 1.025, .14);
        slot.position.set(fx * .05, 1.03, .0);
      } else {
        // 泡茶台：暖木台面、小炉、铜壶与茶杯
        M.boxMesh(root, '#9a694d', .68, .78, .58, .08, .04, 0, .42, 0);
        M.boxMesh(root, '#edc995', .72, .075, .64, .05, .025, 0, .85, 0);
        M.cyl(root, '#6e5a53', .24, .25, .06, 0, .92, -.05, { seg:22 });
        M.ellipsoid(root, '#d59b5d', .20, .19, .20, fx * .02, 1.04, -.05);
        M.cyl(root, '#b97a49', .075, .10, .14, fx * .02, 1.20, -.05, { seg:18 });
        const spout = M.boxMesh(root, '#d59b5d', .07, .06, .26, .03, .018, fx * .17, 1.08, -.05, { rz:fx * -.15 });
        M.cyl(root, '#fff1d0', .075, .085, .095, fx * -.18, .95, .17, { seg:18 });
        M.cyl(root, '#cda06e', .06, .06, .012, fx * -.18, 1.005, .17, { seg:18 });
        slot.position.set(fx * -.10, 1.00, .15);
      }
      root.userData.productSlot = slot;
      return root;
    }
    function makeRetailProduct(kind, type) {
      const def = D.SHOPS[kind].products[type];
      const g = new THREE.Group();
      if (kind === 'bookstore') {
        M.boxMesh(g, def.color || '#e6bf7c', .30, .075, .23, .025, .012, 0, .075, 0);
        M.boxMesh(g, '#fff0cf', .22, .045, .16, .015, .008, 0, .132, .015, { cast:false });
      } else if (kind === 'teahouse') {
        M.cyl(g, def.color || '#f2b19f', .14, .11, .23, 0, .115, 0, { seg:22, roughness:.28 });
        M.cyl(g, '#fff1cf', .12, .12, .025, 0, .236, 0, { seg:22 });
        M.boxMesh(g, '#b97851', .06, .15, .04, .025, .012, .11, .17, 0, { rz:-.3 });
      } else if (kind === 'dessert') {
        M.cyl(g, '#fff3e0', .18, .19, .075, 0, .04, 0, { seg:22 });
        M.ellipsoid(g, def.color || '#f3aac6', .15, .16, .15, 0, .18, 0);
        M.ellipsoid(g, '#fff5df', .11, .085, .11, 0, .31, 0, { cast:false });
        M.ellipsoid(g, '#d95a78', .06, .062, .06, 0, .39, 0, { cast:false });
      } else {
        M.boxMesh(g, def.color || '#ffe08a', .26, .22, .17, .055, .025, 0, .13, 0);
        M.ellipsoid(g, '#fff4ca', .075, .075, .04, 0, .23, .085, { emissive:'#ffe59d', emissiveIntensity:.25, cast:false });
      }
      return g;
    }
    plotVisuals.forEach((v, i) => {
      v.flowerRoot = v.root;
      v.flowerFloor = v.floor;
      v.bakeryRoot = makeFreshBakingMachine(i);
      v.bakeryRoot.visible = false;
      v.bakeryCropType = null;
      v.bakeryCropGroup = null;
      scene.add(v.bakeryRoot);
      v.retailRoots = {};
      for (const sid of ['bookstore','grocery','dessert','teahouse']) {
        const root = makeRetailStation(sid, i, D.SHOPS[sid].side);
        root.visible = false; v.retailRoots[sid] = root; scene.add(root);
      }
      v.retailCropType = null; v.retailCropGroup = null;
    });

    /* ============================== 客人模型 ============================== */
    const customerVisuals = {};
    const fallbackPalette = CUSTOMER_PALETTES.find(p => p.id === DEFAULT_CUSTOMER_PALETTE_ID) || CUSTOMER_PALETTES[0];
    function buildCustomerVisual(id, identity, orderTitle, index) {
      const look = identity && identity.look && CUSTOMERS[identity.look] ? identity.look : 'painter';
      const def = CUSTOMERS[look];
      const spot = CUSTOMER_SPOTS[id];
      const palette = identity && identity.palette ? identity.palette : fallbackPalette;
      const displayName = identity && identity.displayName ? identity.displayName : def.role;
      const g = M.createCustomer(look, palette);
      g.position.set(spot.x, 0, spot.z);
      g.rotation.y = 0.02 * (index - 1);
      g.userData.kind = 'customer';
      g.userData.customerId = id;
      scene.add(g);
      const label = M.createNameLabel(displayName, def.role + ' · ' + (orderTitle || '正在来店'), palette.topDark || def.color);
      const labelY = look === 'baker' ? 1.76 : look === 'painter' ? 1.6 : 1.55;
      label.position.set(spot.x, labelY, spot.z + 0.02);
      scene.add(label);
      return {
        root: g, label, baseY: 0, labelBaseY: labelY, phase: index * 2.1,
        identityKey: identity ? `${identity.shopId}|${identity.visitNo}|${identity.look}|${identity.displayName}|${identity.paletteId}|${orderTitle || ''}` : null
      };
    }
    CUSTOMER_SLOT_IDS.forEach((id, i) => {
      const identity = initialState && initialState.customerIdentities ? initialState.customerIdentities[id] : null;
      const order = initialState && initialState.orders ? initialState.orders[id] : null;
      customerVisuals['flower:' + id] = buildCustomerVisual(id, identity, order && order.title, i);
    });

    /* ============================== 焦点光环 / 摆放幽灵 / 粒子 ============================== */
    const focusRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.04, 8, 52),
      new THREE.MeshBasicMaterial({ color: '#ffe68a', transparent: true, opacity: 0.92, toneMapped: false })
    );
    focusRing.rotation.x = -Math.PI / 2;
    focusRing.visible = false;
    focusRing.renderOrder = 5;
    scene.add(focusRing);
    const focusData = { kind: null, baseScale: 1 };

    const ghostGood = new THREE.MeshBasicMaterial({ color: '#66df9a', transparent: true, opacity: 0.58, depthWrite: false, toneMapped: false });
    const ghostBad = new THREE.MeshBasicMaterial({ color: '#ff6b84', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
    let ghostRoot = null, ghostType = null, ghostRing = null;
    function clearGhost() {
      if (ghostRoot) ghostRoot.visible = false;
      if (ghostRing) ghostRing.visible = false;
    }
    function setGhost(type, x, z, floor, valid) {
      const y = (floor === 1 ? H : 0) + 0.015;
      if (ghostType !== type) {
        if (ghostRoot) scene.remove(ghostRoot);
        if (ghostRing) scene.remove(ghostRing);
        ghostRoot = DM.createDecor(type);
        ghostRoot.traverse(o => {
          if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData._ghostOriginalMaterial = o.material; }
          if (o.isLight) o.visible = false;
        });
        scene.add(ghostRoot);
        const def = (activeShopForFocus && activeShopForFocus.decor && activeShopForFocus.decor[type]) || D.SHOPS.flower.decor[type];
        ghostRing = new THREE.Mesh(new THREE.TorusGeometry(def.radius, 0.022, 6, 40), ghostGood);
        ghostRing.rotation.x = -Math.PI / 2;
        scene.add(ghostRing);
        ghostType = type;
      }
      const mat = valid ? ghostGood : ghostBad;
      ghostRoot.traverse(o => { if (o.isMesh) o.material = mat; });
      ghostRoot.visible = true;
      ghostRoot.position.set(x, y, z);
      ghostRing.visible = true;
      ghostRing.material = mat;
      ghostRing.position.set(x, y + 0.012, z);
    }

    // 粒子（花屑、爱心、星星）
    const particleDot = makeCanvasTexture(64, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); ctx.fill();
    });
    particleDot.wrapS = particleDot.wrapT = THREE.ClampToEdgeWrapping;
    const bursts = [];
    function spawnBurst(pos, colors, count, opts) {
      const o = opts || {};
      const n = count || 20;
      const positions = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const velocities = [];
      for (let i = 0; i < n; i++) {
        positions[i * 3] = 0; positions[i * 3 + 1] = 0; positions[i * 3 + 2] = 0;
        const c = new THREE.Color(colors[i % colors.length]);
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        const a = Math.random() * Math.PI * 2;
        const r = (0.35 + Math.random() * 1.1) * (o.spread || 0.9);
        velocities.push(new THREE.Vector3(Math.cos(a) * r, (0.9 + Math.random() * 1.6) * (o.up || 1), Math.sin(a) * r));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: o.size || 0.11, map: particleDot, alphaTest: 0.08, transparent: true, depthWrite: false,
        vertexColors: true, sizeAttenuation: true, toneMapped: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.position.set(pos.x, pos.y, pos.z);
      pts.frustumCulled = false;
      scene.add(pts);
      bursts.push({ pts, velocities, age: 0, life: o.life || 1.0, gravity: o.gravity != null ? o.gravity : 2.4 });
    }

    // 空气中飘着的花粉 / 花瓣
    const pollenCount = 70;
    const pollenGeo = new THREE.BufferGeometry();
    const pollenPos = new Float32Array(pollenCount * 3);
    const pollenBase = [];
    for (let i = 0; i < pollenCount; i++) {
      const bx = (Math.random() - 0.5) * 9;
      const by = 0.4 + Math.random() * 3.8;
      const bz = -10 + Math.random() * 26;
      pollenBase.push({ x: bx, y: by, z: bz, sp: 0.2 + Math.random() * 0.4, ph: Math.random() * 6.28 });
      pollenPos[i * 3] = bx; pollenPos[i * 3 + 1] = by; pollenPos[i * 3 + 2] = bz;
    }
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
    const pollenMat = new THREE.PointsMaterial({ color: '#fff2b0', size: 0.055, map: particleDot, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false });
    const pollen = new THREE.Points(pollenGeo, pollenMat);
    pollen.frustumCulled = false;
    scene.add(pollen);

    /* ============================== 每帧同步 ============================== */
    let lastTime = 0;
    let envExpanded = null;
    let lastExpandedEventTime = -100;
    const decorVisuals = new Map();

    let activeShopForFocus = D.SHOPS.flower;
    function syncState(state, time, dt, player) {
      const activeShop = D.SHOPS[state.currentShopId] || D.SHOPS.flower;
      activeShopForFocus = activeShop;
      const activeProducts = activeShop.products;
      const boardPos = activeShop.expansionBoard || LAYOUT.expansionBoard;
      expander.position.set(boardPos.x, boardPos.y, boardPos.z);
      expander.rotation.y = boardPos.rotationY != null ? boardPos.rotationY : Math.PI;
      // 已摆放装饰：按 uid 增删 & 播放小动画
      const liveUids = new Set();
      for (const item of state.placedDecor) {
        liveUids.add(item.uid);
        let v = decorVisuals.get(item.uid);
        if (!v) {
          const root = DM.createDecor(item.type);
          root.position.set(item.x, item.floor === 1 ? H : 0, item.z);
          root.userData.uid = item.uid;
          root.userData.kind = 'decor';
          scene.add(root);
          v = { root, item };
          decorVisuals.set(item.uid, v);
        }
        if (v.root.userData.animate) v.root.userData.animate(time);
      }
      for (const [uid, v] of Array.from(decorVisuals.entries())) {
        if (!liveUids.has(uid)) {
          scene.remove(v.root);
          decorVisuals.delete(uid);
        }
      }

      // 花店显示花圃；面包店显示烘焙机；四家新店显示各自的手作台/到货格/甜品台/泡茶台。
      const showingBakery = activeShop.kind === 'bakery';
      const showingFlower = activeShop.kind === 'flower';
      for (let i = 0; i < plotVisuals.length; i++) {
        const v = plotVisuals[i];
        const activeSpot = activeShop.plotSpots[i];
        const plot = state.plots[i];
        const crop = plot && plot.crop;
        v.floor = showingFlower ? v.flowerFloor : 0;
        v.baseY = showingFlower && v.flowerFloor === 1 ? H : 0;
        v.root = showingBakery ? v.bakeryRoot : showingFlower ? v.flowerRoot : v.retailRoots[activeShop.kind];
        v.root.position.set(activeSpot ? activeSpot.x : v.x, v.baseY, activeSpot ? activeSpot.z : v.z);
        if (activeSpot) { v.x = activeSpot.x; v.z = activeSpot.z; }
        if (!showingFlower && !showingBakery) {
          v.root.visible = !!(plot && plot.unlocked);
          if (!plot) continue;
          const wanted = crop ? crop.type : null;
          if (v.retailCropType !== wanted) {
            if (v.retailCropGroup) v.retailCropGroup.parent.remove(v.retailCropGroup);
            v.retailCropGroup = null; v.retailCropType = null;
            if (crop) {
              v.retailCropGroup = makeRetailProduct(activeShop.kind, crop.type);
              v.retailCropType = crop.type;
              v.root.userData.productSlot.add(v.retailCropGroup);
            }
          }
          if (crop && v.retailCropGroup) {
            const def = activeProducts[crop.type]; if (!def) continue;
            const progress = clamp(crop.growth / def.growTime, 0, 1);
            v.retailCropGroup.visible = true;
            v.retailCropGroup.scale.setScalar(.52 + .22 * Math.pow(progress, .6));
            v.retailCropGroup.position.set(0, Math.sin(time * 1.5 + i * .6) * .008, 0);
            v.retailCropGroup.rotation.y = Math.sin(time * .9 + i) * .06 * progress;
          } else if (v.retailCropGroup) v.retailCropGroup.visible = false;
          continue;
        }
        if (showingBakery) {
          v.root.visible = !!(plot && plot.unlocked);
          if (!plot) continue;
          if (v.bakeryCropType !== (crop ? crop.type : null)) {
            if (v.bakeryCropGroup) v.bakeryCropGroup.parent.remove(v.bakeryCropGroup);
            v.bakeryCropGroup = null; v.bakeryCropType = null;
            if (crop) {
              v.bakeryCropGroup = M.createFlowerCrop(crop.type);
              v.bakeryCropType = crop.type;
              v.root.userData.productSlot.add(v.bakeryCropGroup);
            }
          }
          if (crop && v.bakeryCropGroup) {
            const def = activeProducts[crop.type];
            if (!def) continue;
            const progress = clamp(crop.growth / def.growTime, 0, 1);
            v.bakeryCropGroup.visible = true;
            v.bakeryCropGroup.scale.setScalar(0.27 + 0.25 * Math.pow(progress, 0.62));
            v.bakeryCropGroup.position.set(0, Math.sin(time * 1.7 + i * 0.7) * 0.01, 0);
            v.bakeryCropGroup.rotation.y = Math.sin(time * 0.9 + i) * 0.05 * progress;
          } else if (v.bakeryCropGroup) {
            v.bakeryCropGroup.visible = false;
          }
          continue;
        }
        v.root.visible = v.floor === 0 || state.expanded;
        if (!v.root.visible) continue;
        if (crop) {
          if (v.cropType !== crop.type) {
            if (v.cropGroup) v.root.remove(v.cropGroup);
            v.cropGroup = M.createFlowerCrop(crop.type);
            v.cropGroup.position.y = 0.35;
            v.cropType = crop.type;
            v.root.add(v.cropGroup);
          }
          v.sprout.visible = false;
          const def = activeProducts[crop.type];
          if (!def) continue;
          const progress = clamp(crop.growth / def.growTime, 0, 1);
          const s = 0.22 + 0.78 * Math.pow(progress, 0.72);
          v.cropGroup.visible = true;
          v.cropGroup.scale.setScalar(s);
          v.cropGroup.rotation.z = Math.sin(time * 1.35 + i * 0.73) * 0.035 * progress;
          v.cropGroup.rotation.x = Math.sin(time * 1.05 + i * 0.61) * 0.022 * progress;
          v.cropGroup.position.y = 0.35 + Math.sin(time * 1.6 + i * 0.8) * 0.007 * progress;
          const ripe = progress >= 1;
          v.sparkles.visible = ripe;
          if (ripe) {
            v.sparkles.rotation.y = time * 0.85 + i;
            v.sparkles.position.y = 0.02 + Math.sin(time * 2.2 + i) * 0.025;
            v.sparkles.children.forEach((star, k) => {
              star.scale.setScalar(0.74 + 0.32 * Math.sin(time * 3.2 + k * 1.5 + i));
              star.position.copy(star.userData.base);
              star.position.y += Math.sin(time * 2.6 + k * 1.7) * 0.04;
            });
          }
        } else {
          if (v.cropGroup) { v.root.remove(v.cropGroup); v.cropGroup = null; v.cropType = null; }
          v.sparkles.visible = false;
          v.sprout.visible = plot && plot.unlocked;
        }
      }

      // 客人：街道统一放客，所有已开业店铺的客人同时存在并各自走进随机选中的店铺。
      const syncedShopIds = Array.from(new Set((state.openedShops || [state.currentShopId]).concat([state.currentShopId])));
      for (const syncedShopId of syncedShopIds) {
        const syncedShop = D.SHOPS[syncedShopId];
        const synced = syncedShopId === state.currentShopId ? state : Object.assign({}, state, state.shops[syncedShopId] || {}, { currentShopId: syncedShopId });
        if (!syncedShop || !synced.orders) continue;
      for (let i = 0; i < CUSTOMER_SLOT_IDS.length; i++) {
        const id = CUSTOMER_SLOT_IDS[i];
        const visualKey = syncedShopId + ':' + id;
        let v = customerVisuals[visualKey] || { identityKey: null, phase: i * 2.1 };
        const o = synced.orders[id];
        // 客人身份（姓名 / 配色）或本次订单标题变化时，重建这一只客人的模型与名牌。
        // 只在“新来访”时实例会变；平时等待、交付、离开、读档都不会换脸换名。
        const identity = synced.customerIdentities && synced.customerIdentities[id];
        const key = identity ? `${identity.shopId}|${identity.visitNo}|${identity.look}|${identity.displayName}|${identity.paletteId}|${o ? o.title || '' : ''}` : null;
        if (v.identityKey !== key) {
          if (v.label) {
            scene.remove(v.label);
            if (v.label.material && v.label.material.map) v.label.material.map.dispose();
            if (v.label.material) v.label.material.dispose();
          }
          if (v.root) scene.remove(v.root);
          const phase = v.phase;
          v = buildCustomerVisual(id, identity, o && o.title, i);
          v.phase = phase;
          customerVisuals[visualKey] = v;
        }
        const status = o ? o.status : 'away';
        const hidden = !o || status === 'away' || (status === 'coming' && o.timer > 0);
        if (hidden) {
          v.root.visible = false;
          v.label.visible = false;
          v.root.position.y = 0;
          v.root.rotation.set(0, 0, 0);
          v.heading = undefined;
          continue;
        }

        const j = syncedShop.journey;
        const customerZOffset = activeShop.zOffset || 0;
        let px, pz, targetYaw, walking = false, walkPhase = 0;
        if (status === 'coming') {
          const pose = sampleRoute(j.enter[id], o.walk);
          px = pose.x; pz = pose.z;
          targetYaw = Math.atan2(pose.dx, pose.dz);
          walking = true;
          walkPhase = o.walk * j.stepCycle;
        } else if (status === 'leaving') {
          const pose = sampleRoute(j.exit[id], o.walk);
          px = pose.x; pz = pose.z;
          targetYaw = Math.atan2(pose.dx, pose.dz);
          walking = true;
          walkPhase = o.walk * j.stepCycle;
        } else {
          const base = syncedShop.customerSpots[id];
          px = base.x; pz = base.z;
          targetYaw = 0; // 面向店内走道 / 玩家
        }

        let y = 0, rz = 0, ryExtra = 0, rx = 0;
        if (walking) {
          // 轻轻的小碎步：上下弹跳 + 左右摇一摇
          y = Math.abs(Math.sin(walkPhase)) * 0.038;
          rz = Math.sin(walkPhase) * 0.052;
          ryExtra = Math.sin(walkPhase) * 0.022;
          rx = 0.012;
        } else if (status === 'happy') {
          const elapsed = D.GAME.orderHappyTime - o.timer;
          y = Math.abs(Math.sin(elapsed * 9.5)) * 0.16 * Math.max(0, 1 - elapsed / (D.GAME.orderHappyTime * 1.1));
          rz = Math.sin(elapsed * 12) * 0.055;
          ryExtra = Math.sin(elapsed * 6) * 0.10;
        } else {
          y = Math.sin(time * 1.7 + v.phase) * 0.012;
          rz = Math.sin(time * 0.9 + v.phase) * 0.012;
          ryExtra = Math.sin(time * 0.6 + v.phase) * 0.035;
        }

        // 行走 / 转身时让朝向平滑过渡，避免瞬间扭头
        if (v.heading === undefined) v.heading = targetYaw;
        const diff = Math.atan2(Math.sin(targetYaw - v.heading), Math.cos(targetYaw - v.heading));
        v.heading += diff * Math.min(1, dt * 7.5);

        v.root.visible = true;
        v.root.position.set(px, y, pz);
        v.root.rotation.set(rx, v.heading + ryExtra, rz);

        // 靠得非常近时收起头顶名牌，避免挡住可爱的脸和交互提示
        const closeToCamera = Math.hypot(
          camera.position.x - px,
          camera.position.y - 0.84,
          camera.position.z - pz
        ) < 1.78;
        v.label.visible = !closeToCamera;
        v.label.position.set(px, v.labelBaseY + y * 0.55, pz + 0.02);
        const ls = status === 'happy' ? 1 + 0.05 * Math.sin(time * 8 + v.phase) : 1 + 0.012 * Math.sin(time * 2 + v.phase);
        v.label.scale.set(1.16 * ls, 1.16 * (180 / 512) * ls, 1);

        // 看碗 / 茶杯的轻微倾头（只动头组；走路时幅度小一点）
        if (v.root.userData.head) {
          v.root.userData.head.rotation.y = Math.sin(time * 0.55 + v.phase) * (walking ? 0.035 : 0.07);
          v.root.userData.head.rotation.z = Math.sin(time * 0.8 + v.phase * 1.2) * 0.022;
        }
      }
      }

      // 非花店扩建：隐藏原后墙/原后山墙/旧后墙货架，显示真正向后加建的后场（结构、屋顶、地面、工位同步可用）。
      for (const annexShopId of Object.keys(expansionVisuals)) {
        const annex = expansionVisuals[annexShopId];
        const annexData = annexShopId === state.currentShopId ? state : (state.shops && state.shops[annexShopId]);
        const isExpanded = !!(annexData && annexData.expanded);
        if (annex.ext) annex.ext.visible = isExpanded;
        if (annex.backWall) annex.backWall.visible = !isExpanded;
        if (annex.backGable) annex.backGable.visible = !isExpanded;
        for (const decorPart of annex.backDecor) decorPart.visible = !isExpanded;
        for (const streetPart of (annex.streetObjects || [])) streetPart.visible = !isExpanded;
      }
      // 扩建状态变化：围栏收起、花圃出现、庆祝粒子
      if (envExpanded !== state.expanded) {
        const becameExpanded = state.expanded && envExpanded === false;
        envExpanded = state.expanded;
        gateGroup.visible = !state.expanded;
        if (becameExpanded) {
          lastExpandedEventTime = time;
          spawnBurst({ x: 11.0, y: 1.2, z: 2.15 }, ['#ffb7ca', '#ffe17a', '#9fe2c5', '#fff8ed', '#c9b5f4'], 46, { life: 1.6, spread: 1.35, up: 1.7, size: 0.14 });
          spawnBurst({ x: 6.7, y: H + 1.0, z: 0.5 }, ['#ffb7ca', '#ffe17a', '#9fe2c5', '#fff8ed'], 38, { life: 1.7, spread: 1.2, up: 1.5, size: 0.13 });
          spawnBurst({ x: 9.0, y: 1.8, z: 2.8 }, ['#ffc0d3', '#ffe17a', '#fff6e2'], 26, { life: 1.2, spread: 0.8, up: 1.2, size: 0.11 });
        }
      }
      drawExpander(state);

      // 告示牌呼吸脉动
      if (!state.expanded) {
        const ex = Logic.getExpandState(state);
        const pulse = ex.ok ? 1 + 0.018 * Math.sin(time * 4.0) : 1;
        expander.scale.setScalar(pulse);
      } else expander.scale.setScalar(1);

      // 彩灯云朵 / 花粉颗粒漂浮
      cloudGroup.children.forEach(c => {
        c.position.x = c.userData.cloudBaseX + Math.sin(time * 0.035 + c.userData.cloudPhase) * 1.4;
      });
      const pp = pollen.geometry.attributes.position;
      for (let i = 0; i < pollenCount; i++) {
        const p = pollenBase[i];
        pp.array[i * 3] = p.x + Math.sin(time * p.sp + p.ph) * 0.55;
        pp.array[i * 3 + 1] = p.y + Math.sin(time * p.sp * 1.6 + p.ph * 2) * 0.26;
        pp.array[i * 3 + 2] = p.z + Math.cos(time * p.sp * 0.8 + p.ph) * 0.4;
      }
      pp.needsUpdate = true;

      // 粒子更新
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        const pos = b.pts.geometry.attributes.position;
        for (let j = 0; j < b.velocities.length; j++) {
          const v = b.velocities[j];
          v.y -= b.gravity * dt;
          pos.array[j * 3] += v.x * dt;
          pos.array[j * 3 + 1] += v.y * dt;
          pos.array[j * 3 + 2] += v.z * dt;
        }
        pos.needsUpdate = true;
        b.pts.material.opacity = clamp(1 - b.age / b.life, 0, 1);
        b.pts.material.size = (0.11 + (b.age / b.life) * 0.035) * (b.pts.userData.sizeMul || 1);
        if (b.age >= b.life) {
          scene.remove(b.pts);
          b.pts.geometry.dispose();
          b.pts.material.dispose();
          bursts.splice(i, 1);
        }
      }
      // 焦点光环脉动
      if (focusRing.visible) {
        const s = focusData.baseScale * (1 + 0.045 * Math.sin(time * 4.2));
        focusRing.scale.set(s, s, 1);
      }
      // 两家店的建筑都在铃兰街上；只有当前正在经营店铺的工位/客人模型占用活动槽位。
    }

    function setFocus(target, time) {
      if (!target) { focusRing.visible = false; focusData.kind = null; return; }
      if (target.kind === 'plot') {
        const v = plotVisuals[target.index];
        focusRing.visible = true;
        focusData.kind = 'plot'; focusData.baseScale = 0.48;
        focusRing.position.set(v.x, v.baseY + 0.03, v.z);
        focusRing.material.color.set('#ffe88a');
        focusRing.material.opacity = 0.92;
      } else if (target.kind === 'customer') {
        const s = activeShopForFocus.customerSpots[target.id];
        focusRing.visible = true;
        focusData.kind = 'customer'; focusData.baseScale = 0.48;
        focusRing.position.set(s.x, 0.03, s.z);
        focusRing.material.color.set(target.ready ? '#96e8b7' : '#ffe88a');
        focusRing.material.opacity = 0.92;
      } else {
        focusRing.visible = false; focusData.kind = null;
      }
    }

    /* ============================== 相机 / 尺寸 / 渲染 ============================== */
    function resize() {
      let w = root.innerWidth || 1280, h = root.innerHeight || 720;
      // 微信等固定竖屏环境下会启用 CSS 强制横屏（整个 #app 旋转 90°）：
      // 此时仍按“逻辑横屏”的宽高渲染，保证相机比例和触摸视角正确。
      if (root.document && root.document.documentElement.classList.contains('force-landscape') && h > w) {
        const tmp = w; w = h; h = tmp;
      }
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // 竖屏手机横向视野较窄，稍微放宽垂直 FOV，保证能看到花圃和周边
      camera.fov = w / h < 0.8 ? 82 : 68;
      camera.updateProjectionMatrix();
    }

    function setPreviewCamera(time) {
      const t = time || 0;
      camera.position.set(-0.55 + Math.sin(t * 0.11) * 0.22, 2.32 + Math.sin(t * 0.15) * 0.06, 10.35 + Math.cos(t * 0.1) * 0.18);
      camera.lookAt(2.62, 2.48, -0.15);
    }

    function applyCamera(player, dt, snap) {
      // 稳定、轻微的步行起伏：频率约 2Hz、幅度仅约 ±5 毫米；相机的垂直位置再做一次平滑跟随，不再猛震。
      const targetBob = player.moving ? Math.sin(player.walkPhase) * 0.005 * (player.moveAmount != null ? player.moveAmount : 1) : 0;
      if (snap || dt == null || !Number.isFinite(player.camBob)) {
        player.camY = player.y;
        player.camBob = targetBob;
      } else {
        const ky = 1 - Math.exp(-Math.max(0, dt) * 14);
        const kb = 1 - Math.exp(-Math.max(0, dt) * 20);
        player.camY += (player.y - player.camY) * ky;
        player.camBob += (targetBob - player.camBob) * kb;
      }
      camera.position.set(player.x, player.camY + WORLD.eyeHeight + player.camBob, player.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      camera.rotation.z = 0;
    }

    function render() { renderer.render(scene, camera); }

    // 让场景首帧就同步（无 UI 状态）
    resize();

    return {
      scene, camera, renderer,
      plotVisuals, customerVisuals, decorVisuals, focusRing, expander, gateGroup, bursts,
      syncState, setFocus, clearGhost, setGhost,
      spawnBurst, drawExpander, resize, render, setPreviewCamera, applyCamera,
      get stateTime() { return lastTime; }
    };
  }

  root.createFlowerWorld = createWorld;
  if (typeof module !== 'undefined' && module.exports) module.exports = { createWorld };
})(typeof window !== 'undefined' ? window : globalThis);

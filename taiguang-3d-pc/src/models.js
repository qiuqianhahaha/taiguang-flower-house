/* 苔光花屋 · 代码生成的 Q 版低多边形模型（花、拟人动物客人、招牌与标签）
 * 依赖全局 THREE（vendor/three.min.js）。
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  if (!THREE) throw new Error('THREE 未加载');

  const COLORS = {
    cream: '#fff3dd', milk: '#fffaf1', butter: '#ffe6a3', butterDark: '#f4ca70',
    pink: '#ffb4c8', rose: '#ff89a7', deepRose: '#da5c83',
    mint: '#bfe8d0', green: '#7cc48a', leaf: '#69b578', leafDark: '#4f9a69', leafLight: '#a8dfaa',
    teal: '#72bfb6', tealDark: '#55a59e', sky: '#a9e2ef', blue: '#7ebedb',
    lavender: '#cdb7f2', purple: '#a58cdb',
    wood: '#c89369', woodLight: '#e4b68c', woodDark: '#8b5e46',
    soil: '#684b3c', soilDark: '#51382d', terra: '#e79a7c', terraLight: '#f5b59a',
    orange: '#f4a55d', yellow: '#ffe27a', brown: '#77513d',
    white: '#ffffff', dark: '#3d3137'
  };

  const unitSphere = new THREE.SphereGeometry(0.5, 16, 12);
  const unitSphereLow = new THREE.SphereGeometry(0.5, 10, 8);
  const materialCache = new Map();
  const geometryCache = new Map();

  function material(color, options) {
    const o = options || {};
    const key = color + '|' + (o.roughness != null ? o.roughness : 0.78) + '|' + (o.metalness || 0) + '|' +
      (o.emissive || '') + '|' + (o.emissiveIntensity != null ? o.emissiveIntensity : '') + '|' +
      (o.transparent ? (o.opacity != null ? o.opacity : 1) : 'opaque') + '|' + (o.side || 'front') + '|' + (o.flatShading ? 'flat' : 'smooth') + '|' + (o.depthWrite === false ? 'nw' : 'w');
    if (!materialCache.has(key)) {
      const params = {
        color: new THREE.Color(color),
        roughness: o.roughness != null ? o.roughness : 0.78,
        metalness: o.metalness || 0
      };
      if (o.emissive) {
        params.emissive = new THREE.Color(o.emissive);
        params.emissiveIntensity = o.emissiveIntensity != null ? o.emissiveIntensity : 1;
      }
      if (o.transparent) { params.transparent = true; params.opacity = o.opacity != null ? o.opacity : 1; }
      if (o.depthWrite === false) params.depthWrite = false;
      if (o.side) params.side = o.side;
      if (o.flatShading) params.flatShading = true;
      materialCache.set(key, new THREE.MeshStandardMaterial(params));
    }
    return materialCache.get(key);
  }

  function mark(mesh, opts) {
    const o = opts || {};
    mesh.castShadow = o.cast !== false;
    mesh.receiveShadow = o.receive !== false;
    return mesh;
  }

  /** 椭球：w/h/d 为完整直径 */
  function ellipsoid(parent, color, w, h, d, x, y, z, opts) {
    const o = opts || {};
    const m = new THREE.Mesh(o.low ? unitSphereLow : unitSphere, material(color, o));
    m.scale.set(w, h, d);
    m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    mark(m, o);
    if (parent) parent.add(m);
    return m;
  }

  function cylinderGeo(rTop, rBot, h, seg, open) {
    const key = [rTop, rBot, h, seg, open ? 1 : 0].join('|');
    if (!geometryCache.has(key)) {
      const g = new THREE.CylinderGeometry(rTop, rBot, h, seg || 14, 1, !!open);
      geometryCache.set(key, g);
    }
    return geometryCache.get(key);
  }

  function cyl(parent, color, rTop, rBot, h, x, y, z, opts) {
    const o = opts || {};
    const m = new THREE.Mesh(cylinderGeo(rTop, rBot, h, o.seg || 14, o.open), o.material || material(color, o));
    m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    mark(m, o);
    if (parent) parent.add(m);
    return m;
  }

  function cone(parent, color, r, h, x, y, z, opts) {
    const o = opts || {};
    const key = ['cone', r, h, o.seg || 12].join('|');
    if (!geometryCache.has(key)) geometryCache.set(key, new THREE.ConeGeometry(r, h, o.seg || 12));
    const m = new THREE.Mesh(geometryCache.get(key), o.material || material(color, o));
    m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    mark(m, o);
    if (parent) parent.add(m);
    return m;
  }

  function torus(parent, color, radius, tube, x, y, z, opts) {
    const o = opts || {};
    const key = ['torus', radius, tube, o.arc || Math.PI * 2, o.tubeSeg || 8, o.radSeg || 24].join('|');
    if (!geometryCache.has(key)) geometryCache.set(key, new THREE.TorusGeometry(radius, tube, o.tubeSeg || 8, o.radSeg || 24, o.arc || Math.PI * 2));
    const m = new THREE.Mesh(geometryCache.get(key), o.material || material(color, o));
    m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    mark(m, o);
    if (parent) parent.add(m);
    return m;
  }

  /** 带圆角的立体块：w 宽(x) h 高(y) d 深(z)，r 为平面圆角，bevel 为边缘倒角 */
  function roundedBoxGeo(w, h, d, r, bevel) {
    const key = ['rbox', w, h, d, r, bevel].join('|');
    if (geometryCache.has(key)) return geometryCache.get(key);
    const b = Math.min(bevel != null ? bevel : 0.035, w * 0.2, h * 0.2, d * 0.24);
    const bv = Math.max(0.001, b);
    const sw = Math.max(0.004, w - 2 * bv), sh = Math.max(0.004, h - 2 * bv);
    const rr = Math.min(r != null ? r : 0.08, sw / 2 - 0.001, sh / 2 - 0.001);
    const x = -sw / 2, y = -sh / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + rr, y);
    shape.lineTo(x + sw - rr, y);
    shape.quadraticCurveTo(x + sw, y, x + sw, y + rr);
    shape.lineTo(x + sw, y + sh - rr);
    shape.quadraticCurveTo(x + sw, y + sh, x + sw - rr, y + sh);
    shape.lineTo(x + rr, y + sh);
    shape.quadraticCurveTo(x, y + sh, x, y + sh - rr);
    shape.lineTo(x, y + rr);
    shape.quadraticCurveTo(x, y, x + rr, y);
    const depth = Math.max(0.004, d - 2 * bv);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bv, bevelSize: bv,
      bevelSegments: 2, curveSegments: 5, steps: 1
    });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    geometryCache.set(key, geo);
    return geo;
  }

  function boxMesh(parent, color, w, h, d, r, bevel, x, y, z, opts) {
    const o = opts || {};
    const mat = o.material || material(color, o);
    const m = new THREE.Mesh(roundedBoxGeo(w, h, d, r, bevel), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    mark(m, o);
    if (parent) parent.add(m);
    return m;
  }

  function group(name) {
    const g = new THREE.Group();
    if (name) g.name = name;
    return g;
  }

  /* ------------------------------ 花朵部件 ------------------------------ */

  /** 平面朝向 +z 的一朵小雏菊（XY 平面），scale 缩放 */
  function miniDaisy(scale, petalColor, centerColor, petals) {
    const g = group('daisy-bloom');
    const n = petals || 8;
    const pc = petalColor || '#fffdf4';
    const cc = centerColor || '#ffd44d';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = ellipsoid(g, pc, 0.088 * scale, 0.039 * scale, 0.025 * scale,
        Math.cos(a) * 0.06 * scale, Math.sin(a) * 0.06 * scale, 0, { cast: false });
      p.rotation.z = a;
    }
    ellipsoid(g, cc, 0.105 * scale, 0.105 * scale, 0.07 * scale, 0, 0, 0.012 * scale, { cast: false });
    // 花心上的小高光
    ellipsoid(g, '#fff3b0', 0.034 * scale, 0.026 * scale, 0.02 * scale, -0.02 * scale, 0.02 * scale, 0.045 * scale, { cast: false, low: true });
    return g;
  }

  function leafBlade(parent, color, w, len, thick, x, y, z, rz, rx) {
    const m = ellipsoid(parent, color, w, len, thick, x, y, z, { cast: false });
    m.rotation.z = rz || 0;
    if (rx) m.rotation.x = rx;
    return m;
  }

  const CROP_BUILDERS = {
    daisy() {
      const g = group('crop-daisy');
      const def = root.GameData.PLANTS.daisy;
      cyl(g, def.stem, 0.016, 0.022, 0.30, 0, 0.15, 0);
      leafBlade(g, '#83c77b', 0.15, 0.065, 0.035, -0.075, 0.085, 0.015, -0.42);
      leafBlade(g, '#97d489', 0.16, 0.07, 0.035, 0.08, 0.15, 0.01, 0.42);
      leafBlade(g, '#6fb86f', 0.12, 0.05, 0.03, -0.055, 0.21, -0.02, -0.6, 0.3);
      const head = miniDaisy(1.0, '#fffdf4', '#ffd44d', 9);
      head.position.set(0, 0.33, 0.045);
      head.rotation.x = -0.72;
      g.add(head);
      return g;
    },
    mint() {
      const g = group('crop-mint');
      const leafCols = ['#65b58a', '#83cfa2', '#9addb6', '#58a67d'];
      const stems = [
        [0, 0.27, 0, 0, 0.26], [-0.07, 0.21, 0.02, 0.28, 0.20],
        [0.08, 0.23, 0.01, -0.3, 0.22], [-0.02, 0.18, -0.06, 0.15, 0.17],
        [0.05, 0.16, 0.07, -0.18, 0.15]
      ];
      stems.forEach((s, i) => {
        cyl(g, '#6fb790', 0.011, 0.015, s[4], s[0], s[4] / 2, s[2], { rz: s[3] * 0.35 });
        for (let j = 0; j < 4; j++) {
          const yy = s[4] * (0.55 + j * 0.16);
          const side = (j % 2 === 0 ? -1 : 1);
          leafBlade(g, leafCols[i % leafCols.length], 0.12, 0.058, 0.024,
            s[0] + side * 0.06 + s[3] * 0.08 * (j / 4), yy, s[2] + (j % 3 - 1) * 0.025,
            side * 0.55, 0.1 * (j - 1));
        }
      });
      // 顶端淡紫色的小花穗
      const buds = [[0.015, 0.315, 0.01], [0.085, 0.30, 0.01], [-0.065, 0.29, 0.02], [0.05, 0.27, 0.075]];
      buds.forEach((b, i) => ellipsoid(g, i % 2 ? '#c5b0fb' : '#b49bf0', 0.052, 0.07, 0.052, b[0], b[1], b[2], { cast: false }));
      return g;
    },
    sunflower() {
      const g = group('crop-sunflower');
      const def = root.GameData.PLANTS.sunflower;
      cyl(g, def.stem, 0.026, 0.034, 0.56, 0, 0.28, 0);
      leafBlade(g, '#76bd68', 0.24, 0.10, 0.045, -0.11, 0.17, 0.015, -0.5, 0.15);
      leafBlade(g, '#8acd77', 0.25, 0.105, 0.045, 0.12, 0.30, 0.02, 0.5, -0.1);
      leafBlade(g, '#6db35f', 0.20, 0.085, 0.04, -0.095, 0.41, 0.02, -0.45, 0.1);
      const head = group('sunflower-head');
      // 两圈花瓣：外层大，内层略小、错开
      for (let layer = 0; layer < 2; layer++) {
        const n = 12;
        const radius = layer === 0 ? 0.135 : 0.105;
        const pl = layer === 0 ? 0.16 : 0.125;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + layer * 0.26;
          const p = ellipsoid(head, layer === 0 ? '#ffd23f' : '#ffe06b', pl, 0.068, 0.034,
            Math.cos(a) * radius, Math.sin(a) * radius, 0, { cast: false });
          p.rotation.z = a;
        }
      }
      ellipsoid(head, '#8b5a3c', 0.245, 0.245, 0.10, 0, 0, 0.02);
      ellipsoid(head, '#6f442c', 0.17, 0.17, 0.06, 0, 0, 0.065);
      // 花盘上的小种子点点
      for (let i = 0; i < 7; i++) {
        const a = i * 2.1;
        ellipsoid(head, '#9b6a46', 0.024, 0.024, 0.023, Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0.094, { cast: false, low: true });
      }
      head.position.set(0, 0.615, 0.06);
      head.rotation.x = -0.45;
      g.add(head);
      return g;
    },
    tulip() {
      const g = group('crop-tulip');
      const def = root.GameData.PLANTS.tulip;
      cyl(g, def.stem, 0.021, 0.028, 0.39, 0, 0.195, 0);
      leafBlade(g, '#7ac27a', 0.19, 0.085, 0.04, -0.105, 0.14, 0.015, -0.32, 0.05);
      leafBlade(g, '#69b66f', 0.20, 0.09, 0.04, 0.11, 0.21, 0.0, 0.33, -0.05);
      leafBlade(g, '#8cd086', 0.14, 0.06, 0.035, -0.07, 0.25, 0.02, -0.55, 0.1);
      // 郁金香的杯状花冠
      const bloom = group('tulip-bloom');
      bloom.position.set(0, 0.43, 0.015);
      bloom.rotation.x = -0.26;
      const petalCols = ['#ff9fba', '#ff8aa9', '#ffb0c5', '#ff7fa0', '#ffa8bf', '#ff92af'];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const petal = ellipsoid(bloom, petalCols[i], 0.105, 0.225, 0.095,
          Math.cos(a) * 0.038, 0.01, Math.sin(a) * 0.038, { cast: false });
        petal.rotation.y = -a + Math.PI / 2;
        petal.rotation.x = 0.12 * Math.cos(a);
        petal.rotation.z = 0.12 * Math.sin(a);
      }
      ellipsoid(bloom, '#ffd3dd', 0.075, 0.17, 0.07, 0, 0.03, 0.03, { cast: false });
      ellipsoid(g, '#79b97d', 0.11, 0.08, 0.095, 0, 0.34, 0.012);
      g.add(bloom);
      return g;
    },
    rose() {
      const g = group('crop-rose');
      const def = root.GameData.PLANTS.rose;
      cyl(g, def.stem, 0.024, 0.03, 0.41, 0, 0.205, 0);
      leafBlade(g, '#75bc79', 0.19, 0.08, 0.038, -0.105, 0.15, 0.015, -0.36, 0.08);
      leafBlade(g, '#65ad70', 0.20, 0.083, 0.038, 0.11, 0.25, 0.0, 0.38, -0.06);
      leafBlade(g, '#8bd28d', 0.14, 0.058, 0.03, -0.068, 0.30, 0.03, -0.55, 0.12);
      // 玫瑰刺
      cone(g, '#6aa36a', 0.022, 0.055, 0.03, 0.19, 0.0, { rz: -0.9, seg: 6 });
      cone(g, '#6aa36a', 0.022, 0.055, -0.03, 0.28, 0.0, { rz: 0.9, seg: 6 });
      const bloom = group('rose-bloom');
      bloom.position.set(0, 0.455, 0.03);
      bloom.rotation.x = -0.32;
      const outer = ['#ff8faa', '#ff7b9d', '#ff9ab4', '#ff83a4', '#ffabc0'];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.2;
        const p = ellipsoid(bloom, outer[i], 0.155, 0.13, 0.155, Math.cos(a) * 0.065, Math.sin(a) * 0.04, Math.sin(a) * 0.06, { cast: false });
        p.rotation.z = a * 0.6;
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.55;
        const p = ellipsoid(bloom, i % 2 ? '#f4678e' : '#ff7096', 0.12, 0.11, 0.12, Math.cos(a) * 0.045, Math.sin(a) * 0.03 + 0.025, Math.sin(a) * 0.045, { cast: false });
        p.rotation.z = a;
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.9;
        ellipsoid(bloom, '#e9547c', 0.085, 0.085, 0.085, Math.cos(a) * 0.025, 0.055, Math.sin(a) * 0.025, { cast: false });
      }
      ellipsoid(bloom, '#d94a72', 0.07, 0.075, 0.07, 0, 0.07, 0, { cast: false });
      g.add(bloom);
      return g;
    }
  };

  // 面包店的五个可烘焙产品：沿用同一“工位作物”视觉接口，小型手作模型直接放在烤位上。
  Object.assign(CROP_BUILDERS, {
    plainRoll() {
      const g = group('crop-plainRoll');
      ellipsoid(g, '#e8b66c', 0.30, 0.20, 0.25, 0, 0.19, 0);
      ellipsoid(g, '#f6d49a', 0.24, 0.12, 0.20, 0, 0.29, 0);
      boxMesh(g, '#fff1c9', 0.025, 0.055, 0.115, 0.012, 0.006, -0.06, 0.33, 0.02, { ry: 0.2, cast: false });
      boxMesh(g, '#fff1c9', 0.025, 0.055, 0.115, 0.012, 0.006, 0.06, 0.33, 0.02, { ry: -0.2, cast: false });
      return g;
    },
    butterCookie() {
      const g = group('crop-butterCookie');
      cyl(g, '#d99a4e', 0.245, 0.245, 0.085, 0, 0.15, 0, { seg: 22 });
      cyl(g, '#f1c47b', 0.22, 0.22, 0.05, 0, 0.195, 0, { seg: 22, cast: false });
      [[-0.09, 0.225, 0.03], [0.07, 0.225, 0.06], [0.02, 0.225, -0.08], [-0.06, 0.225, -0.05]].forEach(p => ellipsoid(g, '#6d442d', 0.045, 0.025, 0.045, p[0], p[1], p[2], { cast: false, low: true }));
      return g;
    },
    honeyToast() {
      const g = group('crop-honeyToast');
      boxMesh(g, '#cf9651', 0.38, 0.34, 0.15, 0.08, 0.045, 0, 0.22, 0, { rx: -0.12 });
      boxMesh(g, '#ffe3a2', 0.32, 0.28, 0.035, 0.06, 0.02, 0, 0.22, 0.085, { rx: -0.12, cast: false });
      boxMesh(g, '#e7a53d', 0.28, 0.025, 0.025, 0.01, 0.008, 0, 0.30, 0.115, { rz: 0.18, cast: false });
      boxMesh(g, '#fff1bb', 0.06, 0.06, 0.028, 0.02, 0.012, -0.09, 0.22, 0.118, { cast: false });
      return g;
    },
    croissant() {
      const g = group('crop-croissant');
      [[-0.16, 0.19, 0.13], [0.0, 0.23, 0.19], [0.16, 0.19, 0.13]].forEach((p, i) => {
        const roll = ellipsoid(g, '#e6a856', p[2], p[1], 0.16, p[0], 0.22, 0, { cast: false });
        roll.rotation.z = i === 0 ? 0.5 : i === 2 ? -0.5 : 0;
      });
      ellipsoid(g, '#fbd58d', 0.14, 0.105, 0.155, 0, 0.31, 0.015, { cast: false });
      return g;
    },
    berryCake() {
      const g = group('crop-berryCake');
      cyl(g, '#f2d4a0', 0.26, 0.28, 0.16, 0, 0.17, 0, { seg: 24 });
      cyl(g, '#fff4df', 0.27, 0.27, 0.075, 0, 0.285, 0, { seg: 24, cast: false });
      cyl(g, '#ffc5d3', 0.21, 0.21, 0.045, 0, 0.34, 0, { seg: 22, cast: false });
      [[-0.10, 0.38, 0.05], [0.08, 0.38, 0.06], [0.0, 0.38, -0.08], [0.12, 0.38, -0.04]].forEach(p => ellipsoid(g, '#d65273', 0.085, 0.085, 0.085, p[0], p[1], p[2], { cast: false }));
      ellipsoid(g, '#e86683', 0.10, 0.10, 0.10, -0.02, 0.46, 0.015, { cast: false });
      return g;
    }
  });

  function createFlowerCrop(type) {
    const builder = CROP_BUILDERS[type];
    if (!builder) return group('crop-empty');
    const g = builder();
    g.userData.flowerType = type;
    return g;
  }

  /* ------------------------------ 客人模型 ------------------------------ */

  function addEye(parent, x, y, z, size, opts) {
    const o = opts || {};
    const w = size || 0.066, h = (size || 0.066) * 1.16;
    ellipsoid(parent, '#332a2e', w, h, w * 0.6, x, y, z, { roughness: 0.25, cast: false });
    ellipsoid(parent, '#ffffff', w * 0.36, h * 0.36, w * 0.25, x + w * 0.2, y + h * 0.22, z + w * 0.28, { roughness: 0.3, cast: false, low: true });
    if (o.lash) ellipsoid(parent, '#4b373a', w * 0.62, h * 0.22, w * 0.2, x - w * 0.12, y + h * 0.52, z, { cast: false, low: true, rz: 0.15 });
  }

  function addBlush(parent, x, y, z, w, color) {
    ellipsoid(parent, color || '#ffa8bd', w || 0.075, (w || 0.075) * 0.55, 0.025, x, y, z, { transparent: true, opacity: 0.72, cast: false, roughness: 0.9 });
  }

  const DEFAULT_CUSTOMER_PALETTE = {
    id: 'mintCream', name: '薄荷奶油',
    top: '#74bfb6', topDark: '#549e96', apron: '#fff5e6', apronDetail: '#ffe0b5',
    hat: '#ec8ca3', hatDark: '#c96880', accent: '#ffd374'
  };
  function paletteColor(palette, key) {
    return palette && /^#[0-9a-fA-F]{6}$/.test(palette[key] || '') ? palette[key] : DEFAULT_CUSTOMER_PALETTE[key];
  }

  function createRabbitPainter(palette) {
    const g = group('customer-rabbit-painter');
    const fur = '#fff4e8', furShade = '#efdcc8', inner = '#ffb8cb';
    const cloth = paletteColor(palette, 'top'), clothDark = paletteColor(palette, 'topDark');
    const apron = paletteColor(palette, 'apron'), apronDetail = paletteColor(palette, 'apronDetail');
    const hat = paletteColor(palette, 'hat'), hatDark = paletteColor(palette, 'hatDark');
    const accent = paletteColor(palette, 'accent');

    // 脚与身体
    ellipsoid(g, '#9b765e', 0.17, 0.085, 0.25, -0.105, 0.058, 0.055);
    ellipsoid(g, '#9b765e', 0.17, 0.085, 0.25, 0.105, 0.058, 0.055);
    ellipsoid(g, fur, 0.17, 0.065, 0.23, -0.105, 0.085, 0.04, { cast: false });
    ellipsoid(g, fur, 0.17, 0.065, 0.23, 0.105, 0.085, 0.04, { cast: false });
    ellipsoid(g, cloth, 0.40, 0.47, 0.32, 0, 0.43, 0);
    // 奶白色围裙与小纽扣
    ellipsoid(g, apron, 0.265, 0.32, 0.075, 0, 0.395, 0.15);
    ellipsoid(g, apron, 0.19, 0.08, 0.11, 0, 0.62, 0.075);
    [[0, 0.49], [0, 0.42], [0, 0.35]].forEach(p => ellipsoid(g, accent, 0.034, 0.034, 0.022, p[0], p[1], 0.185, { cast: false, low: true }));
    // 围裙上的小口袋
    boxMesh(g, apronDetail, 0.15, 0.11, 0.028, 0.04, 0.012, 0, 0.315, 0.186, { cast: false });

    // 手臂
    const armL = ellipsoid(g, clothDark, 0.135, 0.30, 0.145, -0.225, 0.445, 0.055);
    armL.rotation.z = 0.58;
    const handL = ellipsoid(g, fur, 0.095, 0.095, 0.095, -0.31, 0.36, 0.075);
    const armR = ellipsoid(g, clothDark, 0.135, 0.30, 0.145, 0.24, 0.47, 0.10);
    armR.rotation.z = -0.82;
    const handR = ellipsoid(g, fur, 0.10, 0.095, 0.095, 0.318, 0.425, 0.17);

    // 画家调色板
    const paintPalette = group('painter-palette');
    paintPalette.position.set(0.325, 0.455, 0.225);
    paintPalette.rotation.z = -0.16;
    paintPalette.rotation.x = 0.08;
    cyl(paintPalette, '#e2b181', 0.14, 0.14, 0.03, 0, 0, 0, { rx: Math.PI / 2, seg: 20 });
    cyl(paintPalette, '#f1cba2', 0.115, 0.115, 0.032, 0, 0, 0.002, { rx: Math.PI / 2, seg: 20, cast: false });
    const paintCols = ['#ff7e9d', '#ffd04e', '#83d7df', '#86c98e', '#b59beb'];
    paintCols.forEach((c, i) => {
      const a = i * 1.256 + 0.4;
      ellipsoid(paintPalette, c, 0.048, 0.048, 0.028, Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.024, { cast: false, roughness: 0.4, low: true });
    });
    g.add(paintPalette);

    // 画笔：木杆 + 金属圈 + 粉色笔尖，从调色板后探出来
    const brush = group('painter-brush');
    brush.position.set(0.25, 0.55, 0.235);
    brush.rotation.z = -0.28;
    cyl(brush, '#b78561', 0.014, 0.017, 0.25, 0, 0.02, 0, { seg: 8 });
    cyl(brush, '#d9d5cf', 0.022, 0.02, 0.05, 0, 0.165, 0, { seg: 10, metalness: 0.3, roughness: 0.4 });
    ellipsoid(brush, '#ff88a7', 0.05, 0.075, 0.05, 0, 0.205, 0.005, { cast: false });
    g.add(brush);

    // 圆尾巴
    ellipsoid(g, fur, 0.17, 0.17, 0.15, 0, 0.34, -0.165);

    // 头
    const head = group('rabbit-head');
    head.position.set(0, 0.83, 0.02);
    g.add(head);
    g.userData.head = head;
    ellipsoid(head, fur, 0.47, 0.41, 0.40, 0, 0, 0);

    // 兔耳朵
    const earL = group('ear-left');
    earL.position.set(-0.12, 0.285, -0.02);
    earL.rotation.z = 0.15;
    ellipsoid(earL, fur, 0.135, 0.40, 0.115, 0, 0, 0);
    ellipsoid(earL, inner, 0.068, 0.26, 0.045, 0.004, -0.015, 0.041, { cast: false });
    head.add(earL);
    const earR = group('ear-right');
    earR.position.set(0.125, 0.285, -0.02);
    earR.rotation.z = -0.11;
    ellipsoid(earR, fur, 0.135, 0.40, 0.115, 0, 0, 0);
    ellipsoid(earR, inner, 0.068, 0.26, 0.045, -0.004, -0.015, 0.041, { cast: false });
    head.add(earR);

    // 脸
    ellipsoid(head, '#fff9f0', 0.20, 0.125, 0.09, 0, -0.065, 0.178);
    ellipsoid(head, '#ff9bb5', 0.058, 0.043, 0.042, 0, -0.022, 0.229, { cast: false });
    addEye(head, -0.095, 0.03, 0.183, 0.064);
    addEye(head, 0.095, 0.03, 0.183, 0.064);
    addBlush(head, -0.153, -0.058, 0.158, 0.078);
    addBlush(head, 0.153, -0.058, 0.158, 0.078);
    // 小门牙
    boxMesh(head, '#ffffff', 0.034, 0.045, 0.02, 0.012, 0.007, -0.016, -0.092, 0.221, { cast: false, roughness: 0.4 });
    boxMesh(head, '#ffffff', 0.034, 0.045, 0.02, 0.012, 0.007, 0.016, -0.092, 0.221, { cast: false, roughness: 0.4 });

    // 莓果色贝雷帽
    const beret = group('rabbit-beret');
    beret.position.set(0.035, 0.205, -0.01);
    beret.rotation.z = -0.13;
    ellipsoid(beret, hat, 0.40, 0.13, 0.35, 0, 0, 0);
    ellipsoid(beret, hatDark, 0.15, 0.075, 0.14, 0, 0.04, 0.03, { cast: false });
    ellipsoid(beret, hatDark, 0.04, 0.06, 0.04, 0.02, 0.08, 0, { cast: false, low: true });
    head.add(beret);

    return g;
  }

  function createDogBaker(palette) {
    const g = group('customer-dog-baker');
    const fur = '#e8a55e', furLight = '#fff2d8', furDark = '#ce8948';
    const cloth = paletteColor(palette, 'top'), clothDark = paletteColor(palette, 'topDark');
    const apronDetail = paletteColor(palette, 'apronDetail');
    const hatColor = paletteColor(palette, 'hat'), hatDark = paletteColor(palette, 'hatDark');
    const accent = paletteColor(palette, 'accent');

    ellipsoid(g, '#8a664d', 0.17, 0.085, 0.25, -0.11, 0.058, 0.055);
    ellipsoid(g, '#8a664d', 0.17, 0.085, 0.25, 0.11, 0.058, 0.055);
    ellipsoid(g, furLight, 0.17, 0.065, 0.23, -0.11, 0.086, 0.035, { cast: false });
    ellipsoid(g, furLight, 0.17, 0.065, 0.23, 0.11, 0.086, 0.035, { cast: false });
    ellipsoid(g, fur, 0.42, 0.455, 0.33, 0, 0.43, 0);
    // 奶白色面包师围裙
    ellipsoid(g, cloth, 0.285, 0.325, 0.075, 0, 0.395, 0.153);
    boxMesh(g, apronDetail, 0.15, 0.105, 0.028, 0.035, 0.012, 0, 0.345, 0.188, { cast: false });
    // 围裙肩带
    boxMesh(g, clothDark, 0.045, 0.28, 0.035, 0.015, 0.009, -0.115, 0.56, 0.105, { rz: 0.22, cast: false });
    boxMesh(g, clothDark, 0.045, 0.28, 0.035, 0.015, 0.009, 0.115, 0.56, 0.105, { rz: -0.22, cast: false });
    ellipsoid(g, accent, 0.034, 0.034, 0.022, 0, 0.30, 0.188, { cast: false, low: true });

    // 手臂
    const armL = ellipsoid(g, fur, 0.14, 0.31, 0.145, -0.225, 0.45, 0.075);
    armL.rotation.z = 0.62;
    ellipsoid(g, furLight, 0.10, 0.095, 0.095, -0.315, 0.36, 0.15);
    const armR = ellipsoid(g, fur, 0.14, 0.30, 0.145, 0.235, 0.46, 0.07);
    armR.rotation.z = -0.55;
    ellipsoid(g, furLight, 0.10, 0.095, 0.095, 0.31, 0.36, 0.13);

    // 怀里抱一根暖烘烘的法棍
    const baguette = group('baguette');
    baguette.position.set(-0.19, 0.445, 0.235);
    baguette.rotation.z = 0.62;
    ellipsoid(baguette, '#e3a85f', 0.105, 0.46, 0.10, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const s = ellipsoid(baguette, '#f7dba5', 0.066, 0.021, 0.022, 0.012, -0.145 + i * 0.095, 0.05, { cast: false, low: true });
      s.rotation.z = -0.55;
    }
    ellipsoid(baguette, '#f0be7a', 0.04, 0.385, 0.08, 0.012, 0, 0.016, { cast: false });
    g.add(baguette);

    // 柴犬尾巴
    const tail = torus(g, fur, 0.105, 0.045, 0.035, 0.45, -0.185, { rx: 0.25, ry: 0.35, rz: 0.4, arc: Math.PI * 1.4 });
    tail.scale.set(1, 1.05, 1.1);

    // 头
    const head = group('dog-head');
    head.position.set(0, 0.84, 0.03);
    g.add(head);
    g.userData.head = head;
    ellipsoid(head, fur, 0.48, 0.42, 0.41, 0, 0, 0);

    // 尖尖的柴犬耳朵
    cone(head, fur, 0.12, 0.24, -0.165, 0.235, -0.005, { rz: 0.14, seg: 14 });
    cone(head, '#ffb3b8', 0.068, 0.155, -0.16, 0.225, 0.048, { rz: 0.14, seg: 12, cast: false });
    cone(head, fur, 0.12, 0.24, 0.165, 0.235, -0.005, { rz: -0.14, seg: 14 });
    cone(head, '#ffb3b8', 0.068, 0.155, 0.16, 0.225, 0.048, { rz: -0.14, seg: 12, cast: false });

    // 奶白色的脸颊和口鼻
    ellipsoid(head, furLight, 0.32, 0.205, 0.17, 0, -0.065, 0.155);
    ellipsoid(head, furLight, 0.18, 0.14, 0.11, -0.13, -0.045, 0.135);
    ellipsoid(head, furLight, 0.18, 0.14, 0.11, 0.13, -0.045, 0.135);
    // 眉毛小豆豆
    ellipsoid(head, '#fff2d8', 0.072, 0.034, 0.035, -0.105, 0.118, 0.182, { cast: false });
    ellipsoid(head, '#fff2d8', 0.072, 0.034, 0.035, 0.105, 0.118, 0.182, { cast: false });
    addEye(head, -0.102, 0.038, 0.19, 0.066);
    addEye(head, 0.102, 0.038, 0.19, 0.066);
    ellipsoid(head, '#47342f', 0.082, 0.056, 0.055, 0, -0.004, 0.247, { roughness: 0.35, cast: false });
    ellipsoid(head, '#ffffff', 0.022, 0.014, 0.02, -0.018, 0.008, 0.272, { cast: false, low: true });
    addBlush(head, -0.16, -0.055, 0.155, 0.075);
    addBlush(head, 0.16, -0.055, 0.155, 0.075);

    // 蓬松的厨师帽
    const hat = group('chef-hat');
    hat.position.set(0, 0.185, 0.0);
    cyl(hat, hatColor, 0.19, 0.195, 0.092, 0, 0.03, 0, { seg: 20 });
    ellipsoid(hat, hatColor, 0.25, 0.21, 0.25, 0, 0.155, 0);
    ellipsoid(hat, hatColor, 0.19, 0.18, 0.19, -0.105, 0.14, 0.01);
    ellipsoid(hat, hatColor, 0.19, 0.18, 0.19, 0.105, 0.14, 0.01);
    ellipsoid(hat, hatColor, 0.19, 0.16, 0.19, 0, 0.15, 0.085);
    boxMesh(hat, hatDark, 0.13, 0.025, 0.022, 0.01, 0.006, 0, 0.034, 0.192, { cast: false });
    head.add(hat);

    return g;
  }

  function createCatTeaMaster(palette) {
    const g = group('customer-cat-tea-master');
    const fur = '#f8e6cb', furShade = '#efd3ad', pink = '#ffabb9';
    const cloth = paletteColor(palette, 'top'), clothDark = paletteColor(palette, 'topDark');
    const apron = paletteColor(palette, 'apron'), apronDetail = paletteColor(palette, 'apronDetail');
    const bowColor = paletteColor(palette, 'accent'), bowKnot = paletteColor(palette, 'hatDark');

    ellipsoid(g, '#a98971', 0.155, 0.08, 0.235, -0.10, 0.057, 0.055);
    ellipsoid(g, '#a98971', 0.155, 0.08, 0.235, 0.10, 0.057, 0.055);
    ellipsoid(g, fur, 0.16, 0.06, 0.21, -0.10, 0.083, 0.04, { cast: false });
    ellipsoid(g, fur, 0.16, 0.06, 0.21, 0.10, 0.083, 0.04, { cast: false });
    // 薄荷茶绿色的围裙裙装
    ellipsoid(g, cloth, 0.39, 0.45, 0.32, 0, 0.425, 0);
    ellipsoid(g, apron, 0.26, 0.31, 0.075, 0, 0.395, 0.152);
    boxMesh(g, apronDetail, 0.15, 0.105, 0.028, 0.035, 0.012, 0, 0.315, 0.186, { cast: false });
    // 领口的粉色蝴蝶结
    const bowL = ellipsoid(g, bowColor, 0.105, 0.07, 0.05, -0.067, 0.605, 0.153, { cast: false });
    bowL.rotation.z = 0.38;
    const bowR = ellipsoid(g, bowColor, 0.105, 0.07, 0.05, 0.067, 0.605, 0.153, { cast: false });
    bowR.rotation.z = -0.38;
    ellipsoid(g, bowKnot, 0.052, 0.052, 0.045, 0, 0.605, 0.175, { cast: false, low: true });

    // 手臂和袖子
    const armL = ellipsoid(g, clothDark, 0.13, 0.27, 0.14, -0.215, 0.45, 0.065);
    armL.rotation.z = 0.68;
    ellipsoid(g, fur, 0.095, 0.09, 0.095, -0.285, 0.40, 0.17);
    const armR = ellipsoid(g, clothDark, 0.13, 0.27, 0.14, 0.215, 0.45, 0.065);
    armR.rotation.z = -0.68;
    ellipsoid(g, fur, 0.095, 0.09, 0.095, 0.285, 0.40, 0.17);

    // 手上托着的小茶盘 + 茶壶 + 茶杯
    const tray = group('tea-tray');
    tray.position.set(0, 0.49, 0.245);
    cyl(tray, '#c9946a', 0.18, 0.17, 0.032, 0, 0, 0, { seg: 24 });
    cyl(tray, '#edc69d', 0.15, 0.15, 0.018, 0, 0.022, 0, { seg: 24, cast: false });
    // 小茶壶
    const pot = group('teapot');
    pot.position.set(-0.055, 0.04, 0);
    ellipsoid(pot, '#a9e0d5', 0.16, 0.145, 0.16, 0, 0.085, 0);
    ellipsoid(pot, '#c4efe8', 0.11, 0.04, 0.11, 0, 0.158, 0, { cast: false });
    ellipsoid(pot, '#ffd36e', 0.042, 0.042, 0.042, 0, 0.19, 0, { cast: false, low: true });
    // 壶嘴
    const spout = cyl(pot, '#a9e0d5', 0.025, 0.036, 0.13, 0.095, 0.10, 0, { rz: -0.85, seg: 10 });
    // 壶把
    const handle = torus(pot, '#8ed3c8', 0.07, 0.018, -0.105, 0.085, 0, { arc: Math.PI * 1.3, rz: 0.45, ry: 0.1 });
    tray.add(pot);
    // 小茶杯
    cyl(tray, '#fffaf0', 0.045, 0.035, 0.065, 0.105, 0.065, 0.03, { seg: 14 });
    cyl(tray, '#c8e3a0', 0.036, 0.036, 0.012, 0.105, 0.094, 0.03, { seg: 14, cast: false });
    torus(tray, '#fffaf0', 0.027, 0.009, 0.155, 0.065, 0.03, { rz: Math.PI / 2, arc: Math.PI * 1.4 });
    g.add(tray);

    // 猫尾巴：一圈向上卷起的大尾巴
    const tail = torus(g, fur, 0.125, 0.052, 0.045, 0.36, -0.19, { rx: 0.25, ry: 0.55, rz: 0.5, arc: Math.PI * 1.5 });
    tail.scale.set(1.1, 1.08, 1.1);

    // 头
    const head = group('cat-head');
    head.position.set(0, 0.84, 0.025);
    g.add(head);
    g.userData.head = head;
    ellipsoid(head, fur, 0.47, 0.41, 0.40, 0, 0, 0);
    // 额角柔和的橘色斑纹
    ellipsoid(head, '#f4c796', 0.20, 0.13, 0.055, -0.115, 0.135, 0.155, { cast: false }).rotation.z = -0.45;
    ellipsoid(head, '#f4c796', 0.14, 0.085, 0.045, 0.02, 0.155, 0.173, { cast: false }).rotation.z = 0.08;

    // 猫耳朵
    cone(head, fur, 0.125, 0.235, -0.155, 0.23, 0, { rz: 0.16, seg: 14 });
    cone(head, pink, 0.068, 0.145, -0.15, 0.22, 0.058, { rz: 0.16, seg: 12, cast: false });
    cone(head, fur, 0.125, 0.235, 0.155, 0.23, 0, { rz: -0.16, seg: 14 });
    cone(head, pink, 0.068, 0.145, 0.15, 0.22, 0.058, { rz: -0.16, seg: 12, cast: false });
    // 一只橘色的小耳斑
    ellipsoid(head, '#f4c796', 0.095, 0.085, 0.06, 0.165, 0.23, -0.035, { cast: false });

    // 猫脸
    ellipsoid(head, '#fff9ef', 0.205, 0.125, 0.09, 0, -0.065, 0.175);
    ellipsoid(head, '#ff9eb5', 0.058, 0.04, 0.04, 0, -0.018, 0.228, { cast: false });
    addEye(head, -0.097, 0.035, 0.181, 0.074, { lash: true });
    addEye(head, 0.097, 0.035, 0.181, 0.074, { lash: true });
    addBlush(head, -0.158, -0.058, 0.152, 0.08);
    addBlush(head, 0.158, -0.058, 0.152, 0.08);
    // 小猫胡须
    const whiskerColor = '#fffaf1';
    [-1, 1].forEach(side => {
      for (let i = -1; i <= 1; i++) {
        const w = cyl(head, whiskerColor, 0.0045, 0.003, 0.21, side * 0.25, -0.065 + i * 0.034, 0.185, { seg: 6, cast: false, roughness: 0.5 });
        w.rotation.z = Math.PI / 2 + side * (-i * 0.18);
        w.rotation.y = side * -0.25;
      }
    });
    // 耳边的小雏菊发夹
    const clip = miniDaisy(0.52, paletteColor(palette, 'hat'), bowColor, 8);
    clip.position.set(0.195, 0.155, 0.145);
    clip.rotation.z = 0.25;
    clip.rotation.x = -0.25;
    head.add(clip);

    return g;
  }

  function createCustomer(id, palette) {
    const chosenPalette = palette && typeof palette === 'object' ? palette : DEFAULT_CUSTOMER_PALETTE;
    let g;
    if (id === 'painter') g = createRabbitPainter(chosenPalette);
    else if (id === 'baker') g = createDogBaker(chosenPalette);
    else g = createCatTeaMaster(chosenPalette);
    g.userData.customerId = id;
    g.userData.paletteId = chosenPalette.id || null;
    g.userData.palette = Object.assign({}, chosenPalette);
    return g;
  }

  /* -------------------------- Canvas 贴图 / 招牌 -------------------------- */

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function makeTextureFromCanvas(canvas, anisotropy) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy || 4;
    tex.needsUpdate = true;
    return tex;
  }

  function drawFlowerDoodle(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.42, r * 0.28, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd45d';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** 店铺/街道用的招牌牌子：返回 Group，正面朝 +z，w/h 为世界单位尺寸 */
  function createSignBoard(opts) {
    const o = opts || {};
    const w = o.w || 2.4, h = o.h || 0.62;
    const CW = 1024, CH = Math.max(160, Math.round(CW * h / w));
    const canvas = document.createElement('canvas');
    canvas.width = CW; canvas.height = CH;
    const ctx = canvas.getContext('2d');
    // 背景
    const grad = ctx.createLinearGradient(0, 0, 0, CH);
    grad.addColorStop(0, o.bg || '#fff7e6');
    grad.addColorStop(1, o.bg2 || o.bg || '#ffedce');
    ctx.fillStyle = grad;
    roundRectPath(ctx, 10, 10, CW - 20, CH - 20, CH * 0.18);
    ctx.fill();
    ctx.lineWidth = Math.max(6, CH * 0.028);
    ctx.strokeStyle = o.border || '#8cbfae';
    roundRectPath(ctx, CW * 0.025, CH * 0.09, CW * 0.95, CH * 0.82, CH * 0.16);
    ctx.stroke();
    // 小装饰点
    ctx.fillStyle = o.accent || '#ffb4c8';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(CW * 0.06 + i * CW * 0.008, CH * 0.5, CH * 0.025, 0, Math.PI * 2);
      ctx.fill();
    }
    if (o.flower !== false) {
      drawFlowerDoodle(ctx, CH * 0.34, CH * 0.5, CH * 0.16, '#ffb2c5');
      drawFlowerDoodle(ctx, CW - CH * 0.34, CH * 0.5, CH * 0.16, '#ffd060');
    }
    // 主标题
    ctx.fillStyle = o.textColor || '#5d4636';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let fs = o.fontSize || Math.round(CH * (o.sub ? 0.39 : 0.48));
    if (o.sub) fs = Math.min(fs, Math.round(CH * 0.60));
    ctx.font = `900 ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
    const ty = o.sub ? CH * 0.36 : CH * 0.515;
    if (o.stroke) {
      ctx.lineWidth = fs * 0.13; ctx.strokeStyle = o.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(o.text, CW / 2, ty);
    }
    ctx.fillText(o.text, CW / 2, ty);
    if (o.sub) {
      ctx.font = `700 ${Math.round(CH * 0.145)}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillStyle = o.subColor || o.textColor || '#5d4636';
      ctx.globalAlpha = 0.9;
      ctx.fillText(o.sub, CW / 2, CH * 0.80);
      ctx.globalAlpha = 1;
    }
    const tex = makeTextureFromCanvas(canvas);
    const g = group('sign:' + (o.text || ''));
    // 粉彩色外框和厚度
    boxMesh(g, o.frame || '#96c7b4', w + 0.12, h + 0.12, 0.10, Math.min(0.16, h * 0.25), 0.035, 0, 0, 0, { roughness: 0.6 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: false, toneMapped: false }));
    face.position.z = 0.058;
    g.add(face);
    g.userData.signTexture = tex;
    g.userData.signFace = face;
    return g;
  }

  /** 悬浮在客人头顶的圆角名牌 Sprite */
  function createNameLabel(primary, secondary, accent) {
    const CW = 512, CH = 180;
    const canvas = document.createElement('canvas');
    canvas.width = CW; canvas.height = CH;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, CW, CH);
    ctx.fillStyle = 'rgba(93,70,54,0.22)';
    roundRectPath(ctx, 28, 22, CW - 40, CH - 34, 52);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,239,0.97)';
    roundRectPath(ctx, 18, 12, CW - 36, CH - 36, 48);
    ctx.fill();
    ctx.lineWidth = 9; ctx.strokeStyle = accent || '#ffc3d2';
    roundRectPath(ctx, 18, 12, CW - 36, CH - 36, 48);
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5b4233';
    ctx.font = '900 56px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(primary, CW / 2, secondary ? CH * 0.39 : CH * 0.5);
    if (secondary) {
      ctx.fillStyle = '#947663';
      ctx.font = '700 34px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(secondary, CW / 2, CH * 0.70);
    }
    const tex = makeTextureFromCanvas(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    const ww = 1.16;
    sprite.scale.set(ww, ww * CH / CW, 1);
    sprite.renderOrder = 10;
    sprite.userData.texture = tex;
    return sprite;
  }

  root.FlowerModels = {
    COLORS, material, ellipsoid, cyl, cone, torus, boxMesh, roundedBoxGeo, group, miniDaisy,
    createFlowerCrop, createCustomer,
    createSignBoard, createNameLabel, makeTextureFromCanvas, roundRectPath, drawFlowerDoodle
  };
  root.GameModels = root.FlowerModels;
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FlowerModels;
})(typeof window !== 'undefined' ? window : globalThis);

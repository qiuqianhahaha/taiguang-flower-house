/* 苔光花屋 · 10 件可摆放装饰的 Q 版模型（全部由代码拼搭）
 * 依赖 globalThis.THREE 与 src/models.js 暴露的 FlowerModels 工具。
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  const M = root.FlowerModels;
  if (!THREE || !M) throw new Error('Three.js 或 FlowerModels 未加载');
  const { COLORS: C, ellipsoid, cyl, cone, torus, boxMesh, group, miniDaisy, material } = M;

  function createDaisyPot() {
    const g = group('decor-daisyPot');
    cyl(g, C.terra, 0.155, 0.115, 0.24, 0, 0.12, 0, { seg: 18 });
    torus(g, C.terraLight, 0.158, 0.027, 0, 0.236, 0, { rx: Math.PI / 2 });
    cyl(g, C.soil, 0.138, 0.138, 0.035, 0, 0.246, 0, { seg: 18 });
    // 一圈小叶子
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.2;
      const leaf = ellipsoid(g, i % 2 ? '#7ac684' : '#68b77b', 0.13, 0.038, 0.06,
        Math.cos(a) * 0.06, 0.292 + (i % 2) * 0.014, Math.sin(a) * 0.06, { cast: false });
      leaf.rotation.y = -a;
      leaf.rotation.z = 0.35;
    }
    // 三根花茎与三朵雏菊
    cyl(g, '#6fb877', 0.012, 0.014, 0.15, 0, 0.34, 0, { seg: 8 });
    cyl(g, '#6fb877', 0.011, 0.013, 0.135, 0.055, 0.33, 0.02, { rz: -0.26, seg: 8 });
    cyl(g, '#6fb877', 0.011, 0.013, 0.13, -0.055, 0.33, -0.01, { rz: 0.28, seg: 8 });
    const f1 = miniDaisy(0.92, '#fffdf4', '#ffd44d', 9);
    f1.position.set(0, 0.445, 0.025); f1.rotation.x = -0.55; f1.rotation.z = 0.1; g.add(f1);
    const f2 = miniDaisy(0.76, '#fff9e8', '#ffd44d', 8);
    f2.position.set(0.095, 0.405, 0.04); f2.rotation.x = -0.6; f2.rotation.z = -0.45; g.add(f2);
    const f3 = miniDaisy(0.70, '#fffdf4', '#ffd44d', 8);
    f3.position.set(-0.085, 0.405, 0.015); f3.rotation.x = -0.5; f3.rotation.z = 0.55; g.add(f3);
    return g;
  }

  function createSteppingStone() {
    const g = group('decor-steppingStone');
    const stones = [
      { x: 0.0, z: 0.0, rx: 0.19, rz: 0.165, col: '#b6cdd2', ry: 0.2 },
      { x: -0.175, z: 0.105, rx: 0.135, rz: 0.115, col: '#a8c1c7', ry: -0.3 },
      { x: 0.165, z: 0.13, rx: 0.12, rz: 0.105, col: '#c9dbdc', ry: 0.55 }
    ];
    stones.forEach(s => {
      const m = ellipsoid(g, s.col, s.rx * 2, 0.085, s.rz * 2, s.x, 0.04, s.z, { roughness: 0.92 });
      m.rotation.y = s.ry;
      ellipsoid(g, '#8cc89a', 0.065, 0.022, 0.042, s.x - s.rx * 0.3, 0.081, s.z + s.rz * 0.22, { cast: false, low: true });
    });
    // 一小朵从石缝里冒出来的花
    const tiny = miniDaisy(0.33, '#fff6cf', '#ffcc55', 7);
    tiny.position.set(0.06, 0.16, 0.055);
    tiny.rotation.x = -0.5;
    g.add(tiny);
    cyl(g, '#73b87a', 0.007, 0.009, 0.10, 0.06, 0.105, 0.05, { seg: 6 });
    return g;
  }

  function createFence() {
    const g = group('decor-fence');
    const whites = ['#fff7e7', '#ffeed8', '#fff7e7', '#ffe5d1', '#fff7e7'];
    const xs = [-0.34, -0.17, 0, 0.17, 0.34];
    for (let i = 0; i < xs.length; i++) {
      boxMesh(g, whites[i], 0.105, 0.40, 0.07, 0.035, 0.022, xs[i], 0.28, 0, { roughness: 0.7 });
      ellipsoid(g, whites[i], 0.105, 0.11, 0.07, xs[i], 0.48, 0, { cast: false });
    }
    boxMesh(g, '#eed9bb', 0.84, 0.062, 0.05, 0.022, 0.014, 0, 0.18, -0.035);
    boxMesh(g, '#f5e2c7', 0.84, 0.062, 0.05, 0.022, 0.014, 0, 0.35, -0.035);
    // 缠绕在上面的小藤蔓与粉色小花
    ellipsoid(g, '#7ec488', 0.13, 0.045, 0.05, -0.19, 0.215, 0.045, { cast: false });
    ellipsoid(g, '#70b97d', 0.11, 0.04, 0.05, -0.11, 0.28, 0.046, { cast: false });
    ellipsoid(g, '#8acb91', 0.10, 0.04, 0.05, 0.20, 0.385, 0.045, { cast: false });
    const f1 = miniDaisy(0.38, '#ffc1d1', '#ffe077', 7);
    f1.position.set(-0.065, 0.29, 0.058); g.add(f1);
    const f2 = miniDaisy(0.33, '#fff1a8', '#ff9e83', 7);
    f2.position.set(0.24, 0.38, 0.058); g.add(f2);
    return g;
  }

  function createStool() {
    const g = group('decor-stool');
    // 四条带一点外八的圆木腿
    [[-0.145, -0.12], [0.145, -0.12], [-0.145, 0.12], [0.145, 0.12]].forEach(p => {
      const leg = cyl(g, '#a47657', 0.032, 0.039, 0.34, p[0], 0.17, p[1], { seg: 10 });
      leg.rotation.x = p[1] > 0 ? 0.07 : -0.07;
      leg.rotation.z = p[0] > 0 ? -0.07 : 0.07;
    });
    boxMesh(g, '#9b6d50', 0.30, 0.035, 0.04, 0.02, 0.012, 0, 0.13, -0.115);
    boxMesh(g, '#9b6d50', 0.30, 0.035, 0.04, 0.02, 0.012, 0, 0.13, 0.115);
    boxMesh(g, '#d7a374', 0.43, 0.085, 0.40, 0.13, 0.036, 0, 0.36, 0);
    boxMesh(g, '#ffb2c7', 0.345, 0.062, 0.315, 0.13, 0.028, 0, 0.417, 0.005);
    // 靠背小立柱与爱心靠垫
    boxMesh(g, '#c89268', 0.055, 0.34, 0.055, 0.022, 0.016, 0, 0.54, -0.175);
    boxMesh(g, '#ffc1d0', 0.23, 0.18, 0.08, 0.085, 0.028, 0, 0.63, -0.165);
    ellipsoid(g, '#fff4e8', 0.055, 0.055, 0.02, 0.032, 0.65, -0.123, { cast: false });
    ellipsoid(g, '#fff4e8', 0.055, 0.055, 0.02, -0.032, 0.65, -0.123, { cast: false });
    ellipsoid(g, '#fff4e8', 0.092, 0.092, 0.02, 0, 0.615, -0.123, { cast: false });
    return g;
  }

  function makeBee() {
    const bee = group('bee');
    ellipsoid(bee, '#ffd552', 0.095, 0.07, 0.07, 0, 0, 0, { cast: false, roughness: 0.45 });
    ellipsoid(bee, '#5b4636', 0.018, 0.068, 0.07, -0.018, 0, 0, { cast: false });
    ellipsoid(bee, '#5b4636', 0.018, 0.068, 0.07, 0.018, 0, 0, { cast: false });
    ellipsoid(bee, '#4b3730', 0.028, 0.028, 0.03, 0.042, 0.012, 0.026, { cast: false, low: true });
    ellipsoid(bee, '#ffffff', 0.085, 0.03, 0.05, -0.012, 0.043, 0.032, { transparent: true, opacity: 0.7, cast: false, low: true });
    ellipsoid(bee, '#ffffff', 0.085, 0.03, 0.05, -0.012, 0.043, -0.032, { transparent: true, opacity: 0.7, cast: false, low: true });
    return bee;
  }

  function createBeePatch() {
    const g = group('decor-beePatch');
    // 灌木叶丛
    const bush = [
      [-0.11, 0.16, 0.01, 0.23, 0.20, 0.19, '#60b37a'],
      [0.105, 0.17, 0.03, 0.23, 0.20, 0.19, '#72c08b'],
      [0.0, 0.22, -0.04, 0.25, 0.24, 0.22, '#7cca94'],
      [-0.04, 0.14, 0.10, 0.19, 0.16, 0.15, '#5baa75'],
      [0.06, 0.30, 0.0, 0.19, 0.16, 0.17, '#89d29e']
    ];
    bush.forEach(b => ellipsoid(g, b[6], b[3], b[4], b[5], b[0], b[1], b[2]));
    // 彩色小花
    const flowers = [
      [-0.125, 0.375, 0.05, '#ffc0d0', -0.35, 0.5, 0.78],
      [0.11, 0.39, 0.06, '#fff3a8', 0.3, 0.55, 0.72],
      [0.0, 0.48, 0.01, '#d5c5ff', -0.15, 0.65, 0.82],
      [0.025, 0.335, 0.125, '#fff8ef', 0.1, 0.85, 0.65],
      [-0.07, 0.30, 0.12, '#ffd6a8', -0.2, 0.75, 0.58]
    ];
    flowers.forEach((f, i) => {
      const stem = cyl(g, '#6bb77f', 0.008, 0.01, 0.16, f[0], f[1] - 0.10, f[2], { seg: 6, cast: false });
      const bloom = miniDaisy(f[6], f[3], i % 2 ? '#ffd15b' : '#fff0b0', 7);
      bloom.position.set(f[0], f[1], f[2]);
      bloom.rotation.x = -f[5];
      bloom.rotation.z = f[4];
      g.add(bloom);
    });
    const beeA = makeBee(), beeB = makeBee();
    beeA.scale.setScalar(0.92); beeB.scale.setScalar(0.8);
    g.add(beeA); g.add(beeB);
    g.userData.animate = (t) => {
      beeA.position.set(0.07 + Math.cos(t * 1.25) * 0.20, 0.53 + Math.sin(t * 4.0) * 0.035, 0.02 + Math.sin(t * 1.25) * 0.14);
      beeA.rotation.y = -t * 1.25;
      beeB.position.set(-0.09 + Math.cos(t * 1.05 + 2.2) * 0.18, 0.46 + Math.sin(t * 3.4 + 1.0) * 0.03, -0.02 + Math.sin(t * 1.05 + 2.2) * 0.13);
      beeB.rotation.y = -t * 1.05 + 0.8;
    };
    return g;
  }

  function createCanShelf() {
    const g = group('decor-canShelf');
    // 木架
    boxMesh(g, '#d9b38c', 0.43, 0.63, 0.055, 0.045, 0.022, 0, 0.345, -0.085);
    boxMesh(g, '#f1d5ad', 0.46, 0.046, 0.24, 0.035, 0.015, 0, 0.085, 0.005);
    boxMesh(g, '#f1d5ad', 0.46, 0.046, 0.24, 0.035, 0.015, 0, 0.385, 0.005);
    [[-0.19, -0.075], [0.19, -0.075], [-0.19, 0.12], [0.19, 0.12]].forEach(p => {
      boxMesh(g, '#c99a70', 0.045, 0.40, 0.045, 0.015, 0.01, p[0], 0.20, p[1]);
    });
    // 顶层小盆栽
    const pot = group('shelf-pot');
    pot.position.set(-0.105, 0.408, 0.025);
    cyl(pot, '#e6a688', 0.066, 0.052, 0.10, 0, 0.05, 0, { seg: 12 });
    torus(pot, '#f3b79b', 0.066, 0.012, 0, 0.10, 0, { rx: Math.PI / 2 });
    ellipsoid(pot, '#74bd7d', 0.135, 0.115, 0.125, 0, 0.145, 0);
    ellipsoid(pot, '#92d299', 0.07, 0.085, 0.07, -0.035, 0.19, 0.02, { cast: false });
    ellipsoid(pot, '#65ac72', 0.06, 0.075, 0.065, 0.045, 0.175, 0.03, { cast: false });
    g.add(pot);
    // 薄荷色浇水壶
    const can = group('watering-can');
    can.position.set(0.065, 0.408, 0.035);
    cyl(can, '#86cdbf', 0.086, 0.095, 0.165, 0, 0.083, 0, { seg: 16 });
    torus(can, '#6eb9ac', 0.085, 0.019, 0, 0.168, 0, { rx: Math.PI / 2 });
    cyl(can, '#6eb9ac', 0.07, 0.078, 0.022, 0, 0.014, 0, { seg: 16 });
    // 壶嘴
    const spout = cyl(can, '#86cdbf', 0.02, 0.032, 0.19, 0.14, 0.125, 0.0, { seg: 10 });
    spout.rotation.z = -0.95;
    const rose = cyl(can, '#f2c47b', 0.047, 0.032, 0.035, 0.222, 0.197, 0.0, { seg: 10 });
    rose.rotation.z = -0.95;
    // 提手
    torus(can, '#69b6a9', 0.075, 0.017, -0.105, 0.09, 0, { arc: Math.PI * 1.25, rz: 0.2 });
    torus(can, '#69b6a9', 0.07, 0.016, 0, 0.19, 0, { arc: Math.PI * 1.05, ry: 0.05 });
    const emblem = miniDaisy(0.32, '#fff4d2', '#ffd25a', 7);
    emblem.position.set(0.0, 0.095, 0.095);
    can.add(emblem);
    g.add(can);
    return g;
  }

  function createScarecrow() {
    const g = group('decor-scarecrow');
    cyl(g, '#966c4e', 0.023, 0.028, 0.78, 0, 0.39, 0, { seg: 10 });
    boxMesh(g, '#a77a57', 0.64, 0.052, 0.052, 0.022, 0.015, 0, 0.60, 0);
    // 两端的稻草手
    [-1, 1].forEach(side => {
      for (let i = -1; i <= 1; i++) {
        const straw = ellipsoid(g, i === 0 ? '#f2c86d' : '#e6b658', 0.15, 0.036, 0.038, side * 0.34, 0.60 + i * 0.035, 0, { cast: false });
        straw.rotation.z = side * (-0.25 + i * 0.23);
      }
    });
    // 头
    ellipsoid(g, '#f5d9ab', 0.285, 0.27, 0.26, 0, 0.77, 0.018);
    ellipsoid(g, '#352c2b', 0.04, 0.045, 0.03, -0.06, 0.79, 0.138, { cast: false, roughness: 0.4 });
    ellipsoid(g, '#352c2b', 0.04, 0.045, 0.03, 0.06, 0.79, 0.138, { cast: false, roughness: 0.4 });
    ellipsoid(g, '#ffb1bc', 0.055, 0.035, 0.02, -0.102, 0.745, 0.126, { cast: false, transparent: true, opacity: 0.7 });
    ellipsoid(g, '#ffb1bc', 0.055, 0.035, 0.02, 0.102, 0.745, 0.126, { cast: false, transparent: true, opacity: 0.7 });
    // 缝线微笑
    const smile = torus(g, '#735344', 0.045, 0.007, 0, 0.745, 0.142, { arc: Math.PI, rx: 0, rz: Math.PI, tubeSeg: 5 });
    smile.scale.set(1.3, 0.6, 1);
    ellipsoid(g, '#d9a574', 0.024, 0.03, 0.02, 0, 0.768, 0.146, { cast: false, low: true });
    // 条纹衬衫
    boxMesh(g, '#ee9783', 0.38, 0.28, 0.155, 0.075, 0.04, 0, 0.50, 0);
    [-0.095, 0.095].forEach(x => boxMesh(g, '#ffe4c7', 0.032, 0.28, 0.16, 0.01, 0.007, x, 0.50, 0.001, { cast: false }));
    [0.445, 0.55].forEach(y => boxMesh(g, '#ffe4c7', 0.38, 0.028, 0.16, 0.01, 0.006, 0, y, 0.002, { cast: false }));
    // 小裤子腿与稻草脚
    ellipsoid(g, '#8fbfc5', 0.12, 0.22, 0.12, -0.075, 0.25, 0);
    ellipsoid(g, '#8fbfc5', 0.12, 0.22, 0.12, 0.075, 0.25, 0);
    [-1, 1].forEach(side => {
      ellipsoid(g, '#f2c86d', 0.13, 0.055, 0.09, side * 0.085, 0.135, 0.015, { cast: false });
    });
    // 大草帽
    cyl(g, '#e9bf70', 0.215, 0.225, 0.032, 0, 0.895, 0.01, { seg: 22 });
    cyl(g, '#f0ca7b', 0.105, 0.145, 0.165, 0, 0.982, 0.01, { seg: 18 });
    torus(g, '#ff9fb4', 0.127, 0.018, 0, 0.925, 0.01, { rx: Math.PI / 2 });
    ellipsoid(g, '#f6d68f', 0.15, 0.04, 0.15, 0, 1.063, 0.01, { cast: false });
    // 胸前的小花
    const flower = miniDaisy(0.37, '#fff3cf', '#ffc857', 7);
    flower.position.set(0.105, 0.54, 0.086);
    g.add(flower);
    return g;
  }

  function createFireflyLamp() {
    const g = group('decor-fireflyLamp');
    cyl(g, '#b78764', 0.115, 0.13, 0.055, 0, 0.0275, 0, { seg: 18 });
    cyl(g, '#f1d2a9', 0.095, 0.10, 0.028, 0, 0.065, 0, { seg: 18 });
    cyl(g, '#a57c5e', 0.022, 0.03, 0.52, 0, 0.335, 0, { seg: 12 });
    torus(g, '#d1a571', 0.035, 0.013, 0, 0.58, 0, { rx: Math.PI / 2 });
    cyl(g, '#c09565', 0.05, 0.04, 0.035, 0, 0.605, 0, { seg: 12 });

    // 玻璃灯罩
    const glassMat = material('#ffe6a1', { emissive: '#ffbd45', emissiveIntensity: 1.35, roughness: 0.22, transparent: true, opacity: 0.92 });
    const glass = ellipsoid(g, '#ffe6a1', 0.17, 0.215, 0.17, 0, 0.735, 0, { material: glassMat });
    ellipsoid(g, '#fff4c2', 0.085, 0.12, 0.05, 0, 0.735, 0.076, { emissive: '#ffd36b', emissiveIntensity: 2.0, roughness: 0.3, cast: false });
    // 灯架
    torus(g, '#c59a5f', 0.092, 0.012, 0, 0.657, 0, { rx: Math.PI / 2 });
    torus(g, '#c59a5f', 0.092, 0.012, 0, 0.815, 0, { rx: Math.PI / 2 });
    [-1, 1].forEach(side => cyl(g, '#c59a5f', 0.009, 0.009, 0.19, side * 0.085, 0.735, 0, { seg: 6, cast: false }));
    cyl(g, '#c59a5f', 0.115, 0.095, 0.035, 0, 0.875, 0, { seg: 14 });
    cone(g, '#b98d5a', 0.11, 0.075, 0, 0.92, 0, { seg: 14 });
    ellipsoid(g, '#ffd56b', 0.04, 0.04, 0.04, 0, 0.965, 0, { cast: false });
    torus(g, '#c59a5f', 0.045, 0.012, 0, 0.99, 0, { rx: Math.PI / 2, arc: Math.PI });

    // 暖色小光源
    const light = new THREE.PointLight('#ffd18a', 2.2, 2.5, 2);
    light.position.set(0, 0.74, 0);
    g.add(light);

    // 三只绕着灯飞的小萤火虫
    const flies = [];
    const flyMat = new THREE.MeshBasicMaterial({ color: '#fff2a5', toneMapped: false });
    for (let i = 0; i < 3; i++) {
      const fly = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), flyMat);
      fly.position.set(0.12, 0.74, 0);
      g.add(fly); flies.push(fly);
    }
    g.userData.glassMat = glassMat;
    g.userData.lampLight = light;
    g.userData.baseIntensity = 2.2;
    g.userData.animate = (t) => {
      const pulse = 1 + Math.sin(t * 2.0) * 0.12;
      light.intensity = 2.2 * pulse;
      flies.forEach((f, i) => {
        const a = t * (0.65 + i * 0.12) + i * 2.1;
        f.position.set(Math.cos(a) * (0.15 + i * 0.025), 0.73 + Math.sin(t * 1.7 + i * 1.8) * 0.15, Math.sin(a) * (0.15 + i * 0.02));
      });
    };
    return g;
  }

  function createBirdBath() {
    const g = group('decor-birdBath');
    cyl(g, '#d8d1c4', 0.135, 0.155, 0.06, 0, 0.03, 0, { seg: 20 });
    cyl(g, '#e8dfd0', 0.075, 0.055, 0.42, 0, 0.27, 0, { seg: 16 });
    ellipsoid(g, '#e4d9c8', 0.125, 0.075, 0.125, 0, 0.30, 0);
    ellipsoid(g, '#e4d9c8', 0.21, 0.065, 0.21, 0, 0.485, 0);
    // 石盆
    cyl(g, '#efe4d0', 0.305, 0.15, 0.125, 0, 0.565, 0, { seg: 26 });
    torus(g, '#f7ebd7', 0.292, 0.032, 0, 0.628, 0, { rx: Math.PI / 2, radSeg: 26 });
    // 水面
    const water = material('#8bd4e8', { roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.9, emissive: '#4faecf', emissiveIntensity: 0.12 });
    cyl(g, '#8bd4e8', 0.245, 0.245, 0.014, 0, 0.627, 0, { seg: 26, material: water, cast: false });
    torus(g, '#c4eef6', 0.13, 0.007, 0, 0.638, 0, { rx: Math.PI / 2, tubeSeg: 5, cast: false, transparent: true, opacity: 0.75 });
    torus(g, '#c4eef6', 0.19, 0.006, 0, 0.638, 0, { rx: Math.PI / 2, tubeSeg: 5, cast: false, transparent: true, opacity: 0.6 });
    // 停在盆沿的小蓝鸟
    const bird = group('bath-bird');
    bird.position.set(0.19, 0.69, 0.095);
    bird.rotation.y = -0.5;
    ellipsoid(bird, '#9ccced', 0.125, 0.115, 0.16, 0, 0.015, 0);
    ellipsoid(bird, '#b9def4', 0.085, 0.07, 0.085, 0, -0.01, 0.055, { cast: false });
    ellipsoid(bird, '#e9f5fb', 0.06, 0.065, 0.075, 0.03, 0.04, 0.06, { cast: false });
    ellipsoid(bird, '#7bb6de', 0.095, 0.075, 0.12, -0.02, 0.025, 0.05, { rz: 0.3, cast: false });
    cone(bird, '#ffb05f', 0.02, 0.045, 0.03, 0.043, 0.11, { rx: Math.PI / 2, seg: 8, cast: false });
    ellipsoid(bird, '#2f2a2e', 0.018, 0.018, 0.018, 0.052, 0.056, 0.09, { cast: false, low: true });
    ellipsoid(bird, '#84b8dc', 0.075, 0.028, 0.085, -0.083, 0.022, -0.005, { rz: 0.45, cast: false });
    g.add(bird);
    g.userData.water = water;
    return g;
  }

  function createWindChime() {
    const g = group('decor-windChime');
    cyl(g, '#b58762', 0.10, 0.11, 0.05, 0, 0.025, 0, { seg: 18 });
    cyl(g, '#f2d4a8', 0.082, 0.085, 0.02, 0, 0.06, 0, { seg: 18 });
    cyl(g, '#ae805b', 0.023, 0.03, 0.82, 0, 0.465, 0, { seg: 12 });
    ellipsoid(g, '#d2a477', 0.07, 0.05, 0.07, 0, 0.875, 0, { cast: false });
    boxMesh(g, '#c6976e', 0.37, 0.045, 0.045, 0.02, 0.013, 0.145, 0.84, 0);
    // 挂在横杆末端的小吊饰
    const hanging = group('chime-hanging');
    hanging.position.set(0.285, 0.815, 0);
    cyl(hanging, '#9c795d', 0.007, 0.007, 0.06, 0, -0.02, 0, { seg: 6, cast: false });
    cyl(hanging, '#f4b6c6', 0.068, 0.062, 0.032, 0, -0.065, 0, { seg: 16 });
    torus(hanging, '#ffd07a', 0.063, 0.01, 0, -0.077, 0, { rx: Math.PI / 2 });
    const tubeCols = ['#ff9fb8', '#90d8c0', '#ffe08a', '#b6a2ee', '#8dd2eb'];
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const len = [0.21, 0.27, 0.24, 0.30, 0.22][i];
      const tx = Math.cos(a) * 0.035, tz = Math.sin(a) * 0.035;
      cyl(hanging, '#a88b70', 0.004, 0.004, 0.035, tx, -0.095, tz, { seg: 5, cast: false });
      const tube = cyl(hanging, tubeCols[i], 0.015, 0.015, len, tx, -0.11 - len / 2, tz, { seg: 8, roughness: 0.28, metalness: 0.45 });
      tube.castShadow = true;
    }
    // 中间的敲击小球
    cyl(hanging, '#a88b70', 0.004, 0.004, 0.19, 0, -0.185, 0, { seg: 5, cast: false });
    ellipsoid(hanging, '#d49b67', 0.07, 0.07, 0.07, 0, -0.285, 0, { cast: false });
    // 最下面的花形风挡片
    const catcher = miniDaisy(0.9, '#fff2cf', '#ffd15b', 8);
    catcher.position.set(0, -0.565, 0);
    catcher.rotation.z = 0.3;
    const tail = torus(hanging, '#ffc0d0', 0.04, 0.011, 0, -0.62, 0, { rx: Math.PI / 2, arc: Math.PI });
    hanging.add(catcher);
    // 让花形挡片略大一些，容易在远处看到
    catcher.scale.setScalar(1.45);
    hanging.userData.catcher = catcher;
    g.add(hanging);
    g.userData.animate = (t) => {
      hanging.rotation.z = Math.sin(t * 1.55) * 0.085 + Math.sin(t * 0.63) * 0.025;
      hanging.rotation.x = Math.sin(t * 1.22 + 0.7) * 0.05;
      catcher.rotation.z = 0.3 + Math.sin(t * 1.55 + 0.6) * 0.15;
    };
    return g;
  }

  const BUILDERS = {
    daisyPot: createDaisyPot,
    steppingStone: createSteppingStone,
    fence: createFence,
    stool: createStool,
    beePatch: createBeePatch,
    canShelf: createCanShelf,
    scarecrow: createScarecrow,
    fireflyLamp: createFireflyLamp,
    birdBath: createBirdBath,
    windChime: createWindChime
  };

  // 面包店主题陈设沿用同一组本地手作模型轮廓；类型/名称/数值由店铺配置独立保存。
  const MODEL_ALIASES = {
    breadBasket: 'daisyPot', chalkboard: 'steppingStone', wheatVase: 'daisyPot', butterChurn: 'stool',
    honeyJar: 'beePatch', flourShelf: 'canShelf', rollingRack: 'scarecrow', ovenLamp: 'fireflyLamp',
    dessertStand: 'birdBath', goldenWhisk: 'windChime'
  };
  function createDecor(id) {
    let builder = BUILDERS[id] || BUILDERS[MODEL_ALIASES[id]];
    // 四家新店的 40 件主题陈设复用现有手工轮廓：未单独建模时按 id 稳定选择一个相近小物，保证摆放可见。
    if (!builder) {
      const fallbackIds = ['daisyPot', 'steppingStone', 'canShelf', 'windChime', 'fireflyLamp', 'beePatch', 'birdBath', 'stool'];
      let hash = 0; for (const ch of String(id)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
      builder = BUILDERS[fallbackIds[hash % fallbackIds.length]];
    }
    const g = builder();
    g.userData.decorType = id;
    return g;
  }

  root.DecorModels = { createDecor, BUILDERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DecorModels;
})(typeof window !== 'undefined' ? window : globalThis);

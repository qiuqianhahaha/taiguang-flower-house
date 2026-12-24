/* 四家新店 · 开业 / 场景 / 店铺专属闭环 冒烟（开发验证） */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
const D = require('../src/data.js');
const SHOTS = path.join(__dirname, '..', 'screenshots', 'newshops');
const sequence = [
  ['bookstore', 3, '小熊书屋'], ['grocery', 4, '星语杂货铺'], ['dessert', 5, '云朵甜品屋'], ['teahouse', 6, '蜜桃茶屋']
];
(async () => {
  const mobile = process.argv.includes('--mobile');
  const page = await launch(mobile
    ? { profileTag:'newshops-e2e-mobile', port:9396, size:[844,390], mobile:true, touch:true, dpr:1 }
    : { profileTag:'newshops-e2e', port:9396 }); const cdp = page.cdp;
  const ev = code => cdp.evaluate(code);
  const state = async () => JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)'));
  const shot = name => page.shot(path.join(SHOTS, name));
  try {
    await ev(`document.querySelector('#startBtn').click()`);
    await waitFor(() => ev("window.__flowerHouse.state.phase==='playing'"), 5000, 50, 'start');
    await ev('window.__flowerHouse.state.coins=1000'); await sleep(250);
    for (const [id, level, name] of sequence) {
      for (let guard = 0; guard < 100; guard++) {
        const s = await state(); if (s.playerLevel >= level) break;
        await ev('window.__flowerHouse.logic.grantPlayerExperience(window.__flowerHouse.state,1)');
      }
      if (!(await ev(`!document.querySelector('#shopManager').classList.contains('hidden')`))) {
        await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(100);
      }
      assert.ok(await ev(`!!document.querySelector('[data-open-shop="${id}"]')`), id + ' 应有开业按钮');
      const coinsBefore = (await state()).coins;
      await ev(`document.querySelector('[data-open-shop="${id}"]').click()`); await sleep(500);
      const s = await state();
      assert.equal(s.currentShopId, id); assert.equal(s.level, 1); assert.equal(s.exp, 0);
      assert.equal(s.coins, coinsBefore - 10); assert.equal(await ev(`document.querySelector('#brandTitle').textContent`), name);
      assert.equal(await ev(`document.querySelectorAll('.seed-card').length`), 5);
      assert.match(await ev(`document.querySelector('#stockPanel').innerText`), new RegExp(D.SHOPS[id].labels.stock));
      assert.match(await ev(`document.querySelector('.orders-title').textContent`), /委托/);
      assert.equal(await ev('document.body.innerText.includes("undefined")'), false, id + ' 页面不应出现 undefined');
      const board = await ev(`(() => { const e=window.__flowerHouse.world.expander; return {x:e.position.x,y:e.position.y,z:e.position.z}; })()`);
      const wantBoard = D.SHOPS[id].expansionBoard;
      assert.ok(Math.abs(board.x - wantBoard.x) < .02 && Math.abs(board.y - wantBoard.y) < .02 && Math.abs(board.z - wantBoard.z) < .02, id + ' 的扩建告示牌应位于本店铺内');
      // 第一次使用各自的制作/到货工位：非书屋需要取货；书屋自动到货并入库。
      const pcheck = await ev(`(() => { const d=window.__flowerHouse, s=d.state; const before=s.coins; const r=d.logic.plant(s,0); if(!r.ok) return {r}; for(let i=0;i<300;i++){ if(!s.plots[0].crop) break; d.logic.update(s,.05); if(s.plots[0].crop && d.logic.isRipe(s.plots[0],s)) break; } let h={auto:s.plots[0].crop===null}; if(s.plots[0].crop){ h=d.logic.interactPlot(s,0); } return {r,h,type:s.selectedSeed,inv:s.inventory[s.selectedSeed],coins:s.coins,before}; })()`);
      assert.equal(pcheck.r.ok, true, id + ' 工位可启动');
      assert.ok(pcheck.inv >= 1, id + ' 完成后应进入库存/成品柜');
      if (id !== 'bookstore') assert.equal(pcheck.h.ok, true, id + ' 可手动取货'); else assert.equal(pcheck.h.auto, true, '书屋自动到货');
      await sleep(220); await shot(`01-${id}.png`);
    }
    const s = await state(); assert.deepEqual(s.openedShops.slice().sort(), ['bookstore','dessert','flower','grocery','teahouse']);
    // 自由走入另一家已开业新店会自动切换当前店，不跳位置。
    const target = 'grocery'; const cfg = D.SHOPS[target];
    await ev(`(() => { const d=window.__flowerHouse; d.teleport(${cfg.spawn.x},${cfg.spawn.z},{y:0}); return true; })()`);
    await waitFor(() => ev(`window.__flowerHouse.state.currentShopId==='${target}'`), 2500, 50, 'auto switch ' + target);
    const s2 = await state(); assert.ok(Math.abs(s2.player.x-cfg.spawn.x)<.06 && Math.abs(s2.player.z-cfg.spawn.z)<.06);
    // 新店扩建牌真能瞄准并触发：给杂货铺临时放一件陈设（测试用占位，不存档），站在告示牌前点互动。
    const b = cfg.expansionBoard;
    await ev(`(() => { const d=window.__flowerHouse, s=d.state; s.placedDecor.push({type:s.unlocked.decor[0], x:${cfg.spawn.x}, z:${cfg.spawn.z}, floor:0, uid:9999}); d.teleport(${b.x},${b.z + (cfg.side === 1 ? 1.15 : -1.15)},{y:0}); d.aimAt('expand'); return true; })()`);
    await sleep(300);
    await ev('window.__flowerHouse.interact()'); await sleep(250);
    const expanded = await state();
    assert.equal(expanded.expanded, true, '新店可通过店内扩建告示牌扩建');
    assert.equal(expanded.plots.filter(p => p.unlocked).length, 9, '扩建后 9 个工位全部开放');
    assert.equal(await ev(`window.__flowerHouse.world.scene.getObjectByName('rear-annex-grocery').visible`), true, '世界志牌扩建后也应显示新店后场');
    assert.ok(Math.abs(await ev('window.__flowerHouse.logic.getArrivalRateMultiplier(window.__flowerHouse.state)') - 1.2) < 1e-9);
    const look = await ev('window.__flowerHouse.lookSensitivity');
    assert.equal(look.desktop, .0048); assert.equal(look.touch, .0086);
    assert.deepEqual(page.errors, []);
    console.log('\n四家新店 E2E 通过：' + sequence.length + ' / ' + sequence.length + ' 家 · 页面错误 0');
  } catch (e) {
    console.error('四家新店 E2E 失败:', e && e.stack || e); console.error('page errors:', page.errors);
    try { await shot('99-failure.png'); } catch (_) {}
    process.exitCode = 1;
  } finally { await page.close(); }
})();

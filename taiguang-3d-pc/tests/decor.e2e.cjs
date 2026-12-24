/* 四家新店 · 实际陈设摆放回归：不再引用花店陈设表，不闪退、可完成摆放 */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
(async () => {
  const mobile = process.argv.includes('--mobile');
  const page = await launch(mobile
    ? { profileTag:'decor-newshop-e2e-mobile', port:9397, size:[844,390], mobile:true, touch:true, dpr:1 }
    : { profileTag:'decor-newshop-e2e', port:9397 }); const cdp=page.cdp; const ev=s=>cdp.evaluate(s);
  const state=async()=>JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)'));
  try {
    await ev(`document.querySelector('#startBtn').click()`);
    await waitFor(()=>ev("window.__flowerHouse.state.phase==='playing'"),5000,50,'start');
    await ev('window.__flowerHouse.state.coins=1000; window.__flowerHouse.logic.grantPlayerExperience(window.__flowerHouse.state,500)');
    for (const [id,name] of [['grocery','星语杂货铺'],['bookstore','小熊书屋'],['dessert','云朵甜品屋'],['teahouse','蜜桃茶屋']]) {
      await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(80);
      await ev(`document.querySelector('[data-open-shop="${id}"]').click()`); await sleep(300);
      const info=await ev(`(() => { const d=window.__flowerHouse,s=d.state; const type=s.unlocked.decor[0]; d.openShop(); d.chooseDecor(type); const def=d.data.SHOPS[s.currentShopId]; let spot=null; for(let z=def.room.zMin; z<=def.room.zMax; z+=.2) for(let x=def.room.xMin; x<=def.room.xMax; x+=.2){ const qx=Math.round(x/.25)*.25, qz=Math.round(z/.25)*.25; const v=d.logic.isDecorPositionValid(s,type,qx,qz,0); if(v.ok){spot={x:qx,z:qz};break;} } if(spot){ d.teleport(spot.x,spot.z-.9,{y:0}); d.lookAt(spot.x,0.04,spot.z); } return {type,spot,placement:d.ui.placementType,phase:s.phase}; })()`);
      assert.ok(info.spot, id + ' 应存在能摆放陈设的位置');
      assert.equal(info.placement, info.type); assert.equal(info.phase, 'playing');
      await sleep(350);
      assert.equal(await ev('window.__flowerHouse.state.phase'), 'playing', id + ' 选择摆位后不应闪退/暂停');
      assert.equal(await ev('window.__flowerHouse.ui.placementType'), info.type, id + ' 摆位模式应保持');
      const ghost = JSON.parse(await ev('JSON.stringify(window.__flowerHouse.ui.ghost)'));
      assert.equal(ghost.valid, true, id + ' 幽灵预览应有效'); assert.equal(ghost.hasPos, true);
      await ev('window.__flowerHouse.placeGhost()'); await sleep(200);
      const out = await state();
      assert.equal(out.phase, 'playing'); assert.equal(out.placedDecor.length, 1, id + ' 应成功放下 1 件陈设'); assert.equal(out.placedDecor[0].type, info.type);
      assert.deepEqual(page.errors, [], id + ' 摆放过程不应抛异常');
      await ev(`document.querySelector('#decorBtn').click()`); await sleep(120);
      await ev(`document.querySelector('#closeShopBtn').click()`); await sleep(80);
    }
    console.log('\n四家新店实际陈设摆放回归通过：4 / 4 家 · 页面错误 0');
  } catch(e) { console.error('陈设摆放回归失败:', e && e.stack || e); console.error('page errors:', page.errors.slice(0,5)); process.exitCode=1; }
  finally { await page.close(); }
})();

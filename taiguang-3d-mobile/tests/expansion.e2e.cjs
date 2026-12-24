/* 每店可点开的扩建菜单 / 累乘效率 / 真实后场显隐 / 金币每秒 UI */
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
(async () => {
  const mobile = process.argv.includes('--mobile');
  const page = await launch(mobile
    ? { profileTag:'expansion-e2e-mobile', port:9393, size:[844,390], mobile:true, touch:true, dpr:1 }
    : { profileTag:'expansion-e2e', port:9393 }); const cdp=page.cdp, ev=s=>cdp.evaluate(s);
  const state=async()=>JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)'));
  try {
    await ev(`document.querySelector('#startBtn').click()`);
    await waitFor(()=>ev("window.__flowerHouse.state.phase==='playing'"),5000,40,'start');
    await ev('window.__flowerHouse.state.coins=5000'); await sleep(150);
    // 真实摆放一件花店装饰，满足菜单的扩建条件。
    const placement=await ev(`(() => { const d=window.__flowerHouse,s=d.state; d.openShop(); d.chooseDecor('daisyPot'); let spot=null; for(let z=-2.8;z<=2.8;z+=.2) for(let x=5;x<=10.8;x+=.2){ const qx=Math.round(x/.25)*.25,qz=Math.round(z/.25)*.25; if(d.logic.isDecorPositionValid(s,'daisyPot',qx,qz,0).ok){spot={x:qx,z:qz};break;} } if(spot){ d.teleport(spot.x,spot.z-.9,{y:0}); d.lookAt(spot.x,.04,spot.z); } return spot; })()`);
    assert.ok(placement,'花店应有可摆位置'); await sleep(350); await ev('window.__flowerHouse.placeGhost()'); await sleep(150);
    assert.equal((await state()).placedDecor.length,1);
    // 开齐其余五家，让管理面板有六个可点开的店。
    await ev('window.__flowerHouse.logic.grantPlayerExperience(window.__flowerHouse.state,500)');
    for (const id of ['bakery','bookstore','grocery','dessert','teahouse']) {
      await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(100);
      assert.ok(await ev(`!!document.querySelector('[data-open-shop="${id}"]')`), id+' 可开业');
      await ev(`document.querySelector('[data-open-shop="${id}"]').click()`); await sleep(280);
    }
    let s=await state(); assert.equal(s.openedShops.length,6);
    assert.equal(await ev('window.__flowerHouse.logic.getArrivalRateMultiplier(window.__flowerHouse.state)'),1);
    await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(120);
    const menuIds=JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[data-expand-menu]')].map(b=>b.dataset.expandMenu).sort())`));
    assert.deepEqual(menuIds,['bakery','bookstore','dessert','flower','grocery','teahouse'],'每家店都有扩建菜单入口');
    assert.match(await ev(`document.querySelector('#coinRateValue').innerText`),/个\/秒/);
    // 打开后台花店的扩建菜单，确认界面上的倍率与确认按钮。
    await ev(`document.querySelector('[data-expand-menu="flower"]').click()`); await sleep(100);
    const menuText=await ev(`document.querySelector('.shop-expand-menu').innerText`);
    assert.match(menuText,/扩建二层阳光花房/); assert.match(menuText,/×1\.00/); assert.match(menuText,/×1\.20/); assert.match(menuText,/确认扩建/);
    await page.shot(path.join(__dirname,'..','screenshots','expansion', mobile ? 'expansion-menu-mobile.png' : 'expansion-menu.png'));
    const c0=(await state()).coins;
    await ev(`document.querySelector('[data-expand-shop="flower"]').click()`); await sleep(200);
    s=await state(); assert.equal(s.shops.flower.expanded,true); assert.equal(s.coins,c0-120,'菜单扩建从共享钱包扣120金');
    assert.ok(Math.abs(await ev('window.__flowerHouse.logic.getArrivalRateMultiplier(window.__flowerHouse.state)')-1.2)<1e-9);
    assert.match(await ev(`document.querySelector('.shop-expand-menu').innerText`),/已扩建/);
    // 面包房菜单扩建前检查后场隐藏；通过菜单点确认；检查后场显示。
    await ev(`document.querySelector('[data-expand-menu="bakery"]').click()`); await sleep(100);
    assert.equal(await ev(`window.__flowerHouse.world.scene.getObjectByName('rear-annex-bakery').visible`),false,'未扩建时后场隐藏');
    // 给后台面包房补一件已解锁陈设的占位（仅测试账号），再重新打开菜单刷新条件。
    await ev(`(() => { const d=window.__flowerHouse,s=d.state.shops.bakery; s.placedDecor.push({type:s.unlocked.decor[0],x:9.4,z:-8.9,floor:0,uid:9991}); document.querySelector('[data-expand-menu="bakery"]').click(); document.querySelector('[data-expand-menu="bakery"]').click(); return true; })()`); await sleep(100);
    assert.match(await ev(`document.querySelector('.shop-expand-menu').innerText`),/→ 本店扩建后/);
    await ev(`document.querySelector('[data-expand-shop="bakery"]').click()`); await sleep(300);
    s=await state(); assert.equal(s.shops.bakery.expanded,true);
    assert.ok(Math.abs(await ev('window.__flowerHouse.logic.getArrivalRateMultiplier(window.__flowerHouse.state)')-1.44)<1e-9,'两家扩建后 ×1.44');
    assert.equal(await ev(`window.__flowerHouse.world.scene.getObjectByName('rear-annex-bakery').visible`),true,'扩建后真实后场结构显示');
    // 切到已扩建的面包房，从原店内走进后场并截图核对无穿模。
    await ev(`document.querySelector('[data-switch-shop="bakery"]').click()`);
    await waitFor(()=>ev(`window.__flowerHouse.state.currentShopId==='bakery' && window.__flowerHouse.state.phase==='playing'`),4000,60,'switch bakery');
    assert.equal((await state()).expanded,true);
    await ev(`(() => { const d=window.__flowerHouse; d.teleport(10.2,-8.0,{y:0}); d.lookAt(12.7,1.0,-8.0); return {x:d.player.x,z:d.player.z}; })()`);
    await sleep(300); await page.shot(path.join(__dirname,'..','screenshots','expansion', mobile ? 'bakery-annex-mobile.png' : 'bakery-annex.png'));
    // 屋后视角：核对加建的后墙、山墙、双坡屋顶与原屋衔接完整，没有旧街景树穿进后场。
    await ev(`(() => { const d=window.__flowerHouse; d.teleport(20.6,-6.92,{y:0}); d.lookAt(12.8,2.65,-6.92); return true; })()`);
    await sleep(250); await page.shot(path.join(__dirname,'..','screenshots','expansion', mobile ? 'bakery-annex-rear-mobile.png' : 'bakery-annex-rear.png'));
    // 西侧新店同样通过菜单扩建并检查后场（镜像方向）。
    await ev(`(() => { const d=window.__flowerHouse,s=d.state.shops.grocery; s.placedDecor.push({type:s.unlocked.decor[0],x:-9.4,z:-6.0,floor:0,uid:9992}); return true; })()`);
    await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(120);
    await ev(`document.querySelector('[data-expand-menu="grocery"]').click()`); await sleep(100);
    await ev(`document.querySelector('[data-expand-shop="grocery"]').click()`); await sleep(250);
    s=await state(); assert.equal(s.shops.grocery.expanded,true,'西侧新店也可菜单扩建');
    assert.equal(await ev(`window.__flowerHouse.world.scene.getObjectByName('rear-annex-grocery').visible`),true,'新店后场结构显示');
    assert.ok(Math.abs(await ev('window.__flowerHouse.logic.getArrivalRateMultiplier(window.__flowerHouse.state)') - Math.pow(1.2,3))<1e-9,'三家扩建后 ×1.728');
    await ev(`document.querySelector('[data-switch-shop="grocery"]').click()`);
    await waitFor(()=>ev(`window.__flowerHouse.state.currentShopId==='grocery' && window.__flowerHouse.state.phase==='playing'`),4000,60,'switch grocery');
    await ev(`(() => { const d=window.__flowerHouse; d.teleport(-10.2,-6.0,{y:0}); d.lookAt(-12.7,1.0,-6.0); return true; })()`);
    await sleep(300); await page.shot(path.join(__dirname,'..','screenshots','expansion', mobile ? 'grocery-annex-mobile.png' : 'grocery-annex.png'));
    assert.deepEqual(page.errors,[]);
    console.log('\n扩建菜单 / 累乘效率 / 后场结构 / 金币每秒 UI E2E 通过' + (mobile?'（手机横屏）':'（电脑）'));
  } catch(e) { console.error('扩建 E2E 失败:',e&&e.stack||e); console.error('page errors:',page.errors.slice(0,3)); process.exitCode=1; }
  finally { await page.close(); }
})();

/* 雇佣助手 UI + 自动交付端到端 */
'use strict';
const assert = require('assert/strict');
const { launch, sleep, waitFor } = require('./cdp-lib.cjs');
(async () => {
  const mobile = process.argv.includes('--mobile');
  const page = await launch(mobile
    ? { profileTag:'assistant-e2e-mobile', port:9394, size:[844,390], mobile:true, touch:true, dpr:1 }
    : { profileTag:'assistant-e2e', port:9394 });
  const cdp = page.cdp, ev = s => cdp.evaluate(s);
  const state = async () => JSON.parse(await ev('JSON.stringify(window.__flowerHouse.state)'));
  try {
    await ev(`document.querySelector('#startBtn').click()`);
    await waitFor(() => ev("window.__flowerHouse.state.phase==='playing'"), 5000, 40, 'start');
    await ev('window.__flowerHouse.state.coins=500'); await sleep(200);
    const before = await state();
    await ev(`document.querySelector('#shopManagerBtn').click()`); await sleep(120);
    assert.ok(await ev(`!!document.querySelector('[data-hire-shop="flower"]')`), '店铺管理里应有雇佣助手按钮');
    await ev(`document.querySelector('[data-hire-shop="flower"]').click()`); await sleep(180);
    let s = await state();
    assert.equal(s.coins, before.coins - 100, '雇佣助手扣共享钱包 100 金');
    assert.equal(s.assistantHired, true, '花店已有助手');
    assert.equal(await ev(`document.querySelectorAll('[data-hire-shop="flower"]').length`), 0, '每店最多一名助手');
    assert.ok(await ev(`document.querySelector('.shop-assistant-status') && document.querySelector('.shop-assistant-status').innerText.includes('助手已上岗')`));
    const list = JSON.parse(await ev('JSON.stringify(window.__flowerHouse.logic.getShopList(window.__flowerHouse.state))'));
    assert.equal(list.find(x => x.id === 'flower').assistantHired, true);
    await ev(`document.querySelector('#closeShopManagerBtn').click()`); await sleep(120);
    assert.equal((await state()).phase, 'playing', '关闭管理面板恢复经营');
    const r = await ev(`(() => { const d=window.__flowerHouse, s=d.state; s.streetArrivalIn=99999; const o=s.orders.slot0; o.status='active'; o.elapsed=0; o.timer=0; o.walk=d.data.SHOPS.flower.journey.enterLength.slot0; o.outcome=null; const before={coins:s.coins, playerExp:s.playerExp, playerLevel:s.playerLevel, exp:s.exp, completed:s.stats.completed, need:JSON.stringify(o.need)}; let guard=0; while(guard++<2400 && s.stats.completed===before.completed) d.logic.update(s,.05); return {before, guard, after:{coins:s.coins,playerExp:s.playerExp,playerLevel:s.playerLevel,exp:s.exp,level:s.level,completed:s.stats.completed}, placed:s.placedDecor.length}; })()`);
    assert.ok(r.guard < 2400, '助手应该在自动制作并交付 order');
    assert.equal(r.after.completed, r.before.completed + 1, '完成 1 张订单');
    assert.ok(r.after.coins > r.before.coins, '金币回到共享钱包');
    assert.ok(r.after.playerExp > r.before.playerExp || r.after.playerLevel > r.before.playerLevel, '玩家经验到账');
    assert.ok(r.after.exp >= 1 || r.after.level > 1, '店铺经验到账');
    await sleep(220);
    const rateText = await ev(`document.querySelector('#coinRateValue').innerText`);
    assert.match(rateText, /个\/秒/, 'HUD 显示金币/秒单位');
    assert.ok(parseFloat(rateText) > 0, '助手自动交付后金币获取速率应实时大于 0');
    assert.ok(await ev(`document.querySelector('#coinRateValue').classList.contains('is-active')`));
    await sleep(200); assert.deepEqual(page.errors, []);
    console.log('\n雇佣助手 UI / 自动制作 / 自动交付 E2E 通过' + (mobile ? '（手机横屏）' : '（电脑）'));
  } catch (e) { console.error('助手 E2E 失败:', e && e.stack || e); console.error(page.errors); process.exitCode = 1; }
  finally { await page.close(); }
})();

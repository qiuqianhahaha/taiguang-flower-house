# 🌸 苔光花屋 · 3D 第一人称花店经营（电脑版 + 手机版）

[![MIT Three.js](https://img.shields.io/badge/Three.js-r160.1%20local-informational?style=flat-square)](#技术栈)
[![Play in Browser](https://img.shields.io/badge/play-browser%20online-ef6e98?style=flat-square)](https://qiuqianhahaha.github.io/taiguang-flower-house/)
[![Mobile](https://img.shields.io/badge/mobile-touch%20ready-32786a?style=flat-square)](https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-mobile/)

在软乎乎的铃兰街经营一家 3D 第一人称花店：种下五种花，接待随机登门的动物街坊，完成随机的花礼订单，升级解锁新花种/新装饰/新订单，再用金币布置小院、扩建可以走上去的二层阳光花房。

画面是晴暖白天与奶油马卡龙色，所有场景、角色、招牌与图标均由 Three.js 代码实时搭建（Three.js r160.1 本地内置，无 CDN、无外部图片/字体请求）。

> **最新更新**：新增一整套 **版本化自动存档 + 等级经验 + 永久解锁 + 随机订单 + 随机客人姓名/配色**。有效订单才给金币与经验，经验按每朵需求花的稀有度累加；升级只影响之后的新来访。开始界面有 **「继续经营」** 和 **「重新开始」**（重新开始需二次确认清除存档）。手机版保留仅横屏与微信 CSS 强制横屏兼容。

![苔光花屋游戏展示图](taiguang-3d-pc/screenshots/preview.png)

## 🎮 在线立即游玩（GitHub Pages）

不需要安装、不需要下载任何文件，浏览器打开即玩：

| 版本 | 在线地址 | 适合 |
| --- | --- | --- |
| 🌼 **游戏入口首页** | https://qiuqianhahaha.github.io/taiguang-flower-house/ | 不知道选哪个？从这里点按钮 |
| 🖥️ **电脑版** | https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-pc/ | 桌面 / 笔记本键鼠：WASD + 鼠标 + E / B / 数字键 |
| 📱 **手机版** | https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-mobile/ | 手机 / 平板触屏：左下方向键 + 右下互动键 + 滑屏看四周 |
| ⬇️ **手机单文件离线版** | [下载 HTML](https://qiuqianhahaha.github.io/taiguang-flower-house/downloads/taiguang-flower-house-mobile.html) | 约 999 KB，一个文件即可转发到手机，无需联网 |

> 在线版运行在 HTTPS 上，电脑与手机均只需现代浏览器并支持 WebGL。存档保存在当前浏览器的本地 `localStorage`，不会上传服务器；更换设备/浏览器不会自动同步。

### 操作速览

| | 电脑版 | 手机版 |
| --- | --- | --- |
| 移动 | `W A S D` | 左下角触屏方向键 `▲◀▼▶` |
| 看四周 | 鼠标（无 Pointer Lock 时按住左键拖动），灵敏度 `0.0031` | 单指在 3D 画面滑动，灵敏度 `0.0056`；请横屏游玩 |
| 互动 | 准星对准后 `E` 或左键 | 右下角大号「互动」键（靠近目标时亮起呼吸光圈） |
| 选花种 | 数字键 `1`–`5` 或点击花种卡；未解锁显示条件 | 点底部圆形花种卡；未解锁显示锁与等级条件 |
| 订单 / 装饰 | 左侧订单卡；`B` 打开装饰小铺；右键收回装饰 | 「💌 委托」浮层；「🎀 装饰小铺」；「♻️ 收回装饰」；摆放时「取消摆放」 |
| 暂停 | `Esc` | 右上角「Ⅱ」→「继续经营」 |

### 这个小世界里有什么？

- **随机订单**：兔画家、狗面包师、猫茶师三个独立订单池，共 **27 张模板**；按当前等级、解锁花种、模板条件与花圃容量筛选后按权重随机，并尽量排除上一张模板。新订单只在 `away → coming` 新来访时生成。每单的需求、奖励、耐心、模板、经验与稀有度都保存为快照；等待中升级不改当前订单。
- **等级与经验**：Lv.1 → Lv.10。普通花每朵 1 经验、稀有 2、罕见 3、珍藏 6；**每种需求花“数量 × 稀有度经验”整单累加**，多余经验保留，满级累计 166 封顶。订单成功交付才结算；过期/缺材料不给。
- **永久解锁**：Lv.1 初始小雏菊/薄荷、雏菊盆栽/青石小径；Lv.2 向日葵、木栅栏；Lv.4 郁金香；Lv.7 玫瑰；其余装饰与订单模板按等级开放。新花种解锁时，同等级配置中已有至少一张使用它的合法订单模板。
- **三种职业、随机姓名与配色**：30 个姓氏 × 32 个名字，12 套只替换指定衣帽/围裙/配饰色块的协调色板；每个来访客人是独立实例。模型、名牌、订单卡主题色、交付提示用同一姓名与配色；读档和离店途中不变，新来访才刷新。
- **版本化自动存档**：`localStorage` key `taiguang_flower_house_save`，`version: 1`。保存金币、背包、花圃作物生长、装饰、扩建、统计、当前订单快照/耐心、当前客人身份/配色、等级经验、永久解锁、随机流与预留助手状态。开始/种植/收获/交付/购买/摆放/收回/扩建/升级/解锁/暂停等真实动作后立即保存，另有定期和页面隐藏/离开兜底。**关闭期间不生长、不耗耐心**。
- **继续 / 重新开始 / 容错**：有有效存档才显示「继续经营」；「重新开始」第一次点击只提示，3 秒内再次点击确认才清除存档并从 Lv.1、40 金重新开始。坏 JSON、缺字段、旧/异版本会安全回退并提示，不白屏不抛错；当前是首个正式格式 v1，非 v1 不冒险迁移。
- **5 种花卉**：小雏菊（3 金 / 6 秒 / 普通）、薄荷（4 金 / 9 秒 / 普通）、向日葵（5 金 / 12 秒 / 稀有）、郁金香（8 金 / 16 秒 / 罕见）、玫瑰（11 金 / 24 秒 / 珍藏）。
- **10 件装饰**：雏菊盆栽、青石小径、木栅栏、小木凳、蜜源花丛、浇水壶架、稻草人、萤火灯、鸟浴盆、风铃；每件有 3D 模型与真实效果（耐心/生长/奖励/收获金币，同种不叠加）。未解锁卡显示锁与条件，点击只提示。
- **真实的客人步行动线**：三位街坊依次从铃兰街入口拱门进来，站到花店里的位置后才开始计耐心；交付后开心庆祝 1.9 秒 → 走出店门 → 沿街到出口离开 → 稍后从入口回来（过期也离店，4.5 秒后再来）。行走镜头约 2Hz、起伏 ±4~5mm、无左右晃动；视角灵敏度 PC `0.0031`、触屏 `0.0056`。
- **可上楼的二层阳光花房**：已布置至少 1 件装饰并持有 120 金，对收银台上方告示牌互动即可扩建。围栏收起、9 格花圃开放，可真实沿楼梯走上二层。
- **手机版专属**：更简洁的触屏 HUD 与可收起委托浮层；**仅横屏游玩**，竖屏时显示「请把手机横过来」、自动冻结时间并暂停输入。Android Chrome/Edge 先试系统横屏；微信或固定竖屏环境用 **CSS 强制旋转 90°** 到逻辑 844×390，可反向/退出强制横屏。该路径经 UA/固定视口自动化验证，未逐一真机型号实测。
- **调试展示不污染存档**：`tests/showcase.cjs` 在布置展示画面前关闭持久化，并断言 `localStorage` 没有正式存档；端到端也验证改内存调试状态不会写入正式存档。

完整的经验阈值、27 张订单权重/奖励/耐心表、花种与装饰解锁表、存档字段与测试说明见 **[电脑版 README](taiguang-3d-pc/README.md)**；触屏与单文件转发见 **[手机版 README](taiguang-3d-mobile/README.md)**。

![电脑版：完成随机订单升到 Lv.2，随机姓名/配色与解锁提示同步](taiguang-3d-pc/screenshots/03-level-unlocked.png)

![手机版横屏画面](taiguang-3d-mobile/screenshots/mobile/02-landscape-gameplay.png)

![手机版竖屏提示：请把手机横过来](taiguang-3d-mobile/screenshots/mobile/11-portrait-rotate-prompt.png)

## 📦 仓库内容

```
.
├─ index.html                          GitHub Pages 统一入口（电脑版 / 手机版 / 单文件下载）
├─ downloads/
│  └─ taiguang-flower-house-mobile.html   手机单文件离线版（ASCII 文件名的下载副本）
├─ taiguang-3d-pc/                    电脑版完整工程
│  ├─ index.html  style.css  src/  vendor/
│  ├─ tests/  (logic.test.cjs / save.test.cjs / e2e.cjs / showcase.cjs / cdp-lib.cjs)
│  └─ README.md                       平衡表、存档结构、操作、测试
└─ taiguang-3d-mobile/                手机版完整工程
   ├─ index.html                      <html class="mobile-build">
   ├─ 苔光花屋-手机版.html              单文件离线交付物（约 999 KB）
   ├─ style.css  src/  vendor/
   ├─ tests/  (mobile.e2e.cjs / logic.test.cjs / save.test.cjs / build-mobile-single.cjs …)
   ├─ screenshots/mobile/             手机横屏实测截图 + 竖屏旋转提示截图
   └─ README.md                       手机版触屏、强制横屏、单文件转发与测试
```

- 两个版本共用同一套 `src/`（`data.js` 配置、`logic.js` 规则、`save.js` 存档、物理、模型、`world.js`、`main.js`）与 `style.css`；手机版仅页面类与触屏布局差异。
- 仓库不含原版 2D《苔光小院》文件；旧版本仍保存在原工作目录，未被修改。

## 🧪 已实测通过

运行环境：Node.js 24.22.3 + Windows Microsoft Edge 无界面（CDP 真实键盘/鼠标/触屏、WebGL SwiftShader）。

| 测试 | 覆盖 | 结果 |
| --- | --- | ---: |
| `taiguang-3d-pc/tests/logic.test.cjs` | 配置、等级经验、阈值/连续升级/满级、解锁、加权随机/合法池/保底、等待中升级不改当前单、新来访刷新、身份/配色、交付/过期、装饰/扩建、物理 | 24 / 24 |
| `taiguang-3d-pc/tests/save.test.cjs` | 版本 payload、完整 roundtrip、本地 key、关闭不推进、随机流、助手/永久解锁、防重复奖励、旧版/坏档/嵌套坏字段、存储异常 | 14 / 14 |
| `taiguang-3d-pc/tests/e2e.cjs` | 真实键鼠：开始、随机身份 UI、行走/视角/平稳镜头、动态订单种植到升级、锁定态、装饰购买、暂停自动保存→刷新继续、赚币扩建、上楼、新花种/新装饰、重新开始二次确认、坏档/旧版回退、调试状态不落盘 | 14 / 14 |
| `taiguang-3d-mobile/tests/mobile.e2e.cjs` | `index.html` 真实触屏：HUD、委托浮层、方向键、滑动、动态随机订单到 Lv.2、锁定装饰、触屏摆放/取消/收回、暂停自动存档→刷新继续、暂停、竖屏 gate、CSS 强制横屏/反向/退出/恢复 | 12 / 12 |
| `taiguang-3d-mobile/tests/mobile.e2e.cjs --single` | 单文件离线 HTML 同一套真实触屏 E2E | 12 / 12 |
| `tests/showcase.cjs` / `tests/build-mobile-single.cjs` | 重建展示截图并断言调试状态不写存档 / 重新内联打包单文件 | 通过 |

重新运行测试（游戏本身直接打开网页即可，不需要 Node）：

```powershell
cd taiguang-3d-pc
node tests/logic.test.cjs
node tests/save.test.cjs
node tests/e2e.cjs

cd ..\taiguang-3d-mobile
node tests/build-mobile-single.cjs
node tests/mobile.e2e.cjs
node tests/mobile.e2e.cjs --single
```

## 🛠️ 技术栈

- 原生 JavaScript（传统脚本，无构建步骤）+ **Three.js r160.1**（本地内置，MIT 许可证见 `vendor/THREE_LICENSE.txt`）
- 所有场景、角色、花卉、装饰、招牌与 UI 图标由基础几何体 / CanvasTexture / CSS 实时生成；无外部图片或网络依赖
- 静态站点，纯 HTML / CSS / JS；GitHub Pages 直接从 `main` 分支根目录发布
- Pointer Lock 鼠标视角（不支持时自动降级按住左键拖动）、屏幕中心射线交互、触摸 Pointer Events、手机横屏布局 + 竖屏 gate + CSS 强制横屏
- 版本化本地存档：`src/save.js`（序列化 + 结构校验 + 容错）+ `src/main.js`（动作后同步保存 + 页面生命周期兜底）

---

🌼 欢迎来到铃兰街。愿你今天也在苔光花屋，收获一篮子花。

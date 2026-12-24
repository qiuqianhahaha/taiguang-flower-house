# 🌸 苔光花屋 · 3D 第一人称花店经营（电脑版 + 手机版）

[![MIT Three.js](https://img.shields.io/badge/Three.js-r160.1%20local-informational?style=flat-square)](#技术栈)
[![Play in Browser](https://img.shields.io/badge/play-browser%20online-ef6e98?style=flat-square)](https://qiuqianhahaha.github.io/taiguang-flower-house/)
[![Mobile](https://img.shields.io/badge/mobile-touch%20ready-32786a?style=flat-square)](https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-mobile/)

在软乎乎的铃兰街经营一家 3D 第一人称花店：种下五种花，等小兔画家阿蕨、柴犬面包师麦穗和小猫茶师茯苓从入口走进花屋，把花礼交到他们手上，再用赚来的金币买装饰、布置小院，并扩建可以走上去的二层阳光花房。

画面是晴暖白天与奶油马卡龙色，所有场景、角色、招牌与图标均由 Three.js 代码实时搭建（Three.js r160.1 本地内置，无 CDN、无外部图片/字体请求）。

> **最新更新**：手机版现在 **只支持横屏游玩**（竖屏会出现「请把手机横过来」提示并自动暂停，转回横屏继续）。**微信内置浏览器也能横屏玩**：点提示页的「↻ 一键切换横屏」/「↻ 微信内强制横屏」，原生方向锁定失败后会自动用 **CSS 强制横屏**（整个游戏界面旋转 90°、逻辑视口交换为 844×390），并可在游戏顶部选择「↺ 反向横屏」「✕ 退出横屏」；微信里无需关闭系统方向锁定。电脑版鼠标视角灵敏度从 `0.0022` 提高到 `0.0031`，手机触屏视角从 `0.0040` 提高到 `0.0056`（均约 +40%）。

![苔光花屋游戏展示图](taiguang-3d-pc/screenshots/preview.png)

## 🎮 在线立即游玩（GitHub Pages）

不需要安装、不需要下载任何文件，浏览器打开即玩：

| 版本 | 在线地址 | 适合 |
| --- | --- | --- |
| 🌼 **游戏入口首页** | https://qiuqianhahaha.github.io/taiguang-flower-house/ | 不知道选哪个？从这里点按钮 |
| 🖥️ **电脑版** | https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-pc/ | 桌面 / 笔记本键鼠：WASD + 鼠标 + E / B / 数字键 |
| 📱 **手机版** | https://qiuqianhahaha.github.io/taiguang-flower-house/taiguang-3d-mobile/ | 手机 / 平板触屏：左下方向键 + 右下互动键 + 滑屏看四周 |
| ⬇️ **手机单文件离线版** | [下载 HTML](https://qiuqianhahaha.github.io/taiguang-flower-house/downloads/taiguang-flower-house-mobile.html) | 约 944 KB，一个文件即可转发到手机，无需联网 |

> 在线版运行在 HTTPS 上，电脑与手机均只需现代浏览器（Chrome / Edge / Firefox / Safari 等）并支持 WebGL；推荐在手机系统浏览器中打开，而不是依赖聊天软件的内置预览。

### 操作速览

| | 电脑版 | 手机版 |
| --- | --- | --- |
| 移动 | `W A S D` | 左下角触屏方向键 `▲◀▼▶` |
| 看四周 | 鼠标（无 Pointer Lock 时按住左键拖动），灵敏度 `0.0031` | 单指在 3D 画面上滑动，灵敏度 `0.0056`；请横屏游玩 |
| 互动 | 准星对准后 `E` 或左键 | 右下角大号「互动」键（靠近目标时亮起呼吸光圈） |
| 选花种 | 数字键 `1`–`5` 或点击花种卡 | 点底部圆形花种卡 |
| 订单 / 装饰 | 左侧订单卡；`B` 打开装饰小铺；右键收回装饰 | 「💌 委托」浮层；「🎀 装饰小铺」；「♻️ 收回装饰」；摆放时「取消摆放」 |
| 暂停 | `Esc` | 右上角「Ⅱ」→「继续经营」 |

### 这个小世界里有什么？

- **客人真的会走动**：三位客人有先后地从入口拱门外走进铃兰街 → 沿街走到苔光花屋 → 穿门进店 → 站到自己的位置后才开始计耐心；交付后开心庆祝 1.9 秒 → 走出花店 → 沿街到出口拱门离开 → 稍后从入口回来。耐心用尽也会离店、休息 4.5 秒后再来，不会永久失败。
- **5 种花卉**：小雏菊（3 金 / 6 秒）、薄荷（4 金 / 9 秒）、向日葵（5 金 / 12 秒）、郁金香（8 金 / 16 秒）、玫瑰（11 金 / 24 秒）。
- **3 位客人、3 份订单**：阿蕨「晨光写生」小雏菊×2 + 郁金香×1 → 56 金，耐心 135 秒；麦穗「田园花篮」向日葵×2 + 玫瑰×1 → 96 金，耐心 170 秒；茯苓「薄荷下午茶」薄荷×2 + 小雏菊×1 → 46 金，耐心 120 秒。
- **10 件装饰**：雏菊盆栽、青石小径、木栅栏、小木凳、蜜源花丛、浇水壶架、稻草人、萤火灯、鸟浴盆、风铃；每件都有 3D 模型和真实效果（耐心/生长/奖励/收获金币加成，同类不叠加）。
- **可上楼的二层阳光花房**：布置至少 1 件装饰并持有 120 金，对收银台上方告示牌互动即可扩建；楼梯口围栏收起，9 格花圃全部解锁，可实际走上二层，在玻璃斜顶花房里继续种植和布置。
- **平稳的行走镜头**：步态约 2Hz，垂直起伏仅约 ±4~5mm，无左右晃动。电脑版端到端多次实测按住 `W` 采样约 200~225 帧：最大约 4.3mm、总范围约 8.5mm（最近 224 帧：4.32mm / 8.55mm）。
- **电脑版 / 手机版各自优化**：电脑版保留完整 HUD；手机版更简洁，隐藏常驻大面板，订单默认收进「委托」按钮，触屏控件为大热区设计，**仅横屏游玩**：竖屏时显示「请把手机横过来」提示，游戏时间与全部输入自动冻结，转回横屏自动继续。**微信 / 系统方向锁定也能玩**：点提示页的 **「↻ 一键切换横屏」**（微信里显示「↻ 微信内强制横屏」），原生锁定失败后自动进入 CSS 强制横屏，把整块游戏界面旋转 90°并交换逻辑视口到 844×390；顶部可选 **「↺ 反向横屏」** 或 **「✕ 退出横屏」**。不依赖微信新版本已忽略的 `x5-orientation` meta。
- **更跟手的视角**：电脑鼠标灵敏度 `0.0022 → 0.0031`（约 +41%），手机触屏 `0.0040 → 0.0056`（约 +40%）；电脑拖动降级视角使用同一新灵敏度。

![客人从入口走进来](taiguang-3d-pc/screenshots/walking.png)

![手机版横屏画面](taiguang-3d-mobile/screenshots/mobile/02-landscape-gameplay.png)

![手机版竖屏提示：请把手机横过来](taiguang-3d-mobile/screenshots/mobile/11-portrait-rotate-prompt.png)

![微信 / 系统方向锁定下的 CSS 强制横屏：原始 390×844 截图已旋转转正，顶部显示「反向横屏」「退出横屏」](taiguang-3d-mobile/screenshots/mobile/13-wechat-forced-landscape-upright.png)

## 📦 仓库内容

```
.
├─ index.html                          GitHub Pages 统一入口（电脑版 / 手机版 / 单文件下载）
├─ downloads/
│  └─ taiguang-flower-house-mobile.html   手机单文件离线版（ASCII 文件名的下载副本）
├─ taiguang-3d-pc/                    电脑版完整工程
│  ├─ index.html  style.css  src/  vendor/
│  ├─ tests/  (logic.test.cjs / e2e.cjs / showcase.cjs / cdp-lib.cjs)
│  └─ README.md                       电脑版详细说明：设定、数值、操作、测试
└─ taiguang-3d-mobile/                手机版完整工程
   ├─ index.html                      <html class="mobile-build">
   ├─ 苔光花屋-手机版.html              单文件离线交付物（约 944 KB）
   ├─ style.css  src/  vendor/
   ├─ tests/  (mobile.e2e.cjs / logic.test.cjs / build-mobile-single.cjs …)
   ├─ screenshots/mobile/             手机横屏实测截图 + 竖屏旋转提示截图
   └─ README.md                       手机版详细说明、单文件转发方法、触屏操作
```

- `taiguang-3d-pc/README.md` 内有完整的确认设定表、花卉/客人/装饰数值、场景内容与测试说明。
- `taiguang-3d-mobile/README.md` 内有手机版触屏说明、与电脑版区别、单文件转发与常见问题。
- 两个版本共用同一套 `src/`（规则、物理、3D 模型与主循环），手机版只是页面带 `mobile-build` 类与额外的触屏逻辑。
- 仓库不含原版 2D《苔光小院》文件；旧版本仍保存在原工作目录，未被修改。

## 🧪 本版本已实测通过

在本仓库内容的来源版本上：

- **规则与物理层单元测试：19 / 19 通过**（含客人从入口步行到店、耐心只在到店后消耗、耐心到期/交付后离店再从入口回来的完整循环）。
- **电脑版真实键鼠端到端：20 / 20 通过**（开始 → 真实点击 → WASD 与边界 → 拖动视角并断言新灵敏度 → 行走镜头平稳采样 → 种植/收获 → 三位客人依次交付 → 交付后客人走出花店 → 装饰购买/预览/摆放/收回/重新摆放 → 扩建 → 真正按 W 上楼 → 二层种植收获 → Esc 暂停/继续 → 0 页面异常）。
- **手机版真实触屏端到端：12 / 12 通过**（直接针对单文件离线 HTML：真实触屏开始 → 简化 HUD → 委托浮层 → 四面方向键 → 单指滑屏视角并断言新灵敏度 → 触屏选种/互动种植 → 完成一份薄荷下午茶并交付 → 触屏装饰小铺/摆放/取消/收回 → 暂停 → 390×844 竖屏旋转提示/暂停/遮挡输入 → 点「一键切换横屏」进入 **CSS 强制横屏**，验证逻辑尺寸 844×390、相机与 Canvas 比例、转屏后触屏移动和滑屏坐标换算 → 「↺ 反向横屏」→「✕ 退出横屏」重新暂停 → 转回真实横屏继续 → 0 页面异常）。手机测试使用 Edge 移动设备模拟的真实 CDP 触屏事件，另以微信 UA 验证直接走微信强制横屏路径；并非逐个实体手机型号/微信版本实测。
- 测试运行环境：Node.js 24.22.3 + Windows Microsoft Edge 无界面测试。

重新运行测试（需 Node.js 22+ 与 Edge；游戏本身直接打开网页即可，不需要 Node）：

```powershell
cd taiguang-3d-pc
node tests/logic.test.cjs
node tests/e2e.cjs

cd ..\taiguang-3d-mobile
node tests/build-mobile-single.cjs
node tests/mobile.e2e.cjs --single
```

## 🛠️ 技术栈

- 原生 JavaScript（传统脚本，无构建步骤）+ **Three.js r160.1**（本地内置，MIT 许可证见 `vendor/THREE_LICENSE.txt`）
- 所有场景、角色、花卉、装饰、招牌与 UI 图标由基础几何体 / CanvasTexture / CSS 实时生成；无外部图片或网络依赖
- 静态站点，纯 HTML / CSS / JS；GitHub Pages 直接从 `main` 分支根目录发布
- Pointer Lock 鼠标视角（不支持时自动降级为按住左键拖动）、屏幕中心射线交互、触摸 Pointer Events、手机版横屏布局 + 竖屏旋转提示和自动暂停

---

🌼 欢迎来到铃兰街。愿你今天也在苔光花屋，收获一篮子花。

/* 把手机版打包成可单独转发的“单文件离线 HTML”
 * - 把 style.css、Three.js 和所有 src/*.js 内联进同一个 HTML
 * - 强制 <html class="mobile-build">，不依赖任何外部文件或网络
 * - 运行：node tests/build-mobile-single.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, '苔光花屋-手机版.html');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (!/^<!DOCTYPE html>/i.test(html.trim())) throw new Error('index.html 格式异常');
html = html.replace('<html lang="zh-CN">', '<html lang="zh-CN" class="mobile-build">');
html = html.replace('<title>苔光花屋 · 铃兰街的 3D 花店经营</title>', '<title>苔光花屋 · 手机版</title>');

const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
if (/<\/style/i.test(css)) throw new Error('style.css 中出现 </style，不能直接内联');
const linkTag = '<link rel="stylesheet" href="style.css">';
if (!html.includes(linkTag)) throw new Error('index.html 中找不到样式链接');
html = html.replace(linkTag, '<style>\n' + css + '\n</style>');

const scriptRe = /<script src="([^"]+)"><\/script>/g;
let count = 0;
html = html.replace(scriptRe, (all, rel) => {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) throw new Error('找不到脚本：' + rel);
  let code = fs.readFileSync(file, 'utf8');
  if (/<\/script/i.test(code)) throw new Error(rel + ' 中出现 </script，不能直接内联');
  // 避免内联脚本内的 HTML 注释误触发解析器状态
  code = code.replace(/<!--/g, '<\\!--');
  count++;
  return '<script>\n/* ' + rel + ' */\n' + code + '\n</script>';
});
if (count === 0) throw new Error('未内联任何脚本');
// 允许内联 data: 图标；除此之外不应再有外部样式表或脚本引用。
if (/<link\b[^>]*href=["'](?!#|data:)|<script\b[^>]*\bsrc=/i.test(html)) throw new Error('仍有外部资源引用未内联');

const banner = '<!-- 苔光花屋 · 手机版（单文件离线版）\n     这个文件已经把 CSS / JavaScript / Three.js 全部内联，可直接转发到手机用系统浏览器打开，无需联网、无需文件夹。\n     生成脚本：tests/build-mobile-single.cjs -->\n';
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + banner);
fs.writeFileSync(OUT, html, 'utf8');
console.log('已生成单文件手机版：' + OUT);
console.log('大小：' + (fs.statSync(OUT).size / 1024).toFixed(1) + ' KB；内联脚本 ' + count + ' 个');

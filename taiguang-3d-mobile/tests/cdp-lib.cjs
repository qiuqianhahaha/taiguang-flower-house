/* 极简 CDP 客户端：用 Node 24 自带的 fetch / WebSocket 驱动无界面 Edge */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_URL = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(url) {
    this.url = url; this.id = 0; this.pending = new Map(); this.listeners = new Map(); this.events = [];
  }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (e) => reject(new Error('WebSocket error: ' + (e.message || ''))), { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
        else p.resolve(msg.result);
      } else {
        this.events.push(msg);
        const arr = this.listeners.get(msg.method);
        if (arr) for (const fn of arr) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (res.exceptionDetails) {
      throw new Error('页面脚本异常: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result ? res.result.value : undefined;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

async function waitFor(fn, timeout = 8000, interval = 60, label = '') {
  const start = Date.now(); let lastErr = null;
  while (Date.now() - start < timeout) {
    try { const v = await fn(); if (v) return v; } catch (e) { lastErr = e; }
    await sleep(interval);
  }
  throw new Error('等待超时' + (label ? ': ' + label : '') + (lastErr ? ' (' + lastErr.message + ')' : ''));
}

async function launch({ url = DEFAULT_URL, port = 9333, size = [1280, 720], profileTag = 'run', extraArgs = [], mobile = false, touch = false, dpr = 1 } = {}) {
  const profile = path.join(ROOT, '.test-output', 'profiles', `${profileTag}-${Date.now()}`);
  fs.mkdirSync(path.dirname(profile), { recursive: true });
  const args = [
    '--headless=new', '--no-sandbox', '--disable-crash-reporter', '--disable-breakpad',
    '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    `--window-size=${size[0]},${size[1]}`, '--force-device-scale-factor=1',
    `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, ...extraArgs, 'about:blank'
  ];
  // 注意：Windows 工作区沙箱里子进程的 stdio 管道可能被拒绝（EPERM）；
  // 这里改为把 Edge 的 stderr 重定向到工作区里的日志文件。
  const logDir = path.join(ROOT, '.test-output', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const errLog = path.join(logDir, `${profileTag}-${Date.now()}.log`);
  const errFd = fs.openSync(errLog, 'a');
  const child = spawn(EDGE, args, { stdio: ['ignore', 'ignore', errFd], windowsHide: true });
  fs.closeSync(errFd);
  const readStderr = () => { try { return fs.readFileSync(errLog, 'utf8').slice(-12000); } catch (e) { return ''; } };
  const list = await waitFor(async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (!r.ok) return null;
      const arr = await r.json();
      return arr.find(t => t.type === 'page') || null;
    } catch (e) { return null; }
  }, 20000, 150, 'Edge 调试端口');
  const cdp = new CDP(list.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: dpr, mobile });
  if (touch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const errors = []; const logs = [];
  cdp.on('Runtime.exceptionThrown', (p) => {
    errors.push('EXCEPTION: ' + (p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
  });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    const txt = (p.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
    logs.push(`[${p.type}] ${txt}`);
    if (p.type === 'error') errors.push('CONSOLE: ' + txt);
  });
  cdp.on('Log.entryAdded', (p) => {
    if (p.entry) {
      logs.push(`[log:${p.entry.level}] ${p.entry.text}`);
      if (p.entry.level === 'error') errors.push('LOG: ' + p.entry.text);
    }
  });
  await cdp.send('Page.navigate', { url });
  let ready;
  try {
    ready = await waitFor(() => cdp.evaluate('document.readyState === "complete" && (!!window.__flowerHouse || !document.querySelector("#webglError").classList.contains("hidden"))'), 30000, 150, '页面初始化');
  } catch (err) {
    const detail = errors.length ? errors.slice(-3).join(' | ') : '';
    try { await cdp.send('Browser.close'); } catch (_) {}
    cdp.close();
    throw new Error(err.message + (detail ? '：' + detail : ''));
  }
  const page = {
    cdp, child, profile, errors, logs, ready,
    async shot(filePath) {
      const res = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, Buffer.from(res.data, 'base64'));
      return filePath;
    },
    async close() {
      try { await cdp.send('Browser.close'); } catch (e) {}
      cdp.close();
      await new Promise((resolve) => {
        const timer = setTimeout(() => { try { child.kill(); } catch (e) {} resolve(); }, 2500);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
      await sleep(250);
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 }); } catch (e) {}
    },
    stderr: readStderr
  };
  return page;
}

module.exports = { launch, CDP, sleep, waitFor, ROOT, EDGE };

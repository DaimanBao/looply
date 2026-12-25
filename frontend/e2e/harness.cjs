const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { BrowserPage } = require('./cdp.cjs');

const root = path.resolve(__dirname, '../..');
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');
const children = [];

/** Khởi động tiến trình con cô lập, không in môi trường, credential hoặc request body. */
function start(command, args, options = {}) {
  const child = spawn(command, args, { ...options, windowsHide: true, stdio: 'ignore' });
  children.push(child);
  return child;
}

/** Dừng các tiến trình con của harness, có thể chờ close trước khi dọn storage. */
async function stopChildren(wait = true) {
  await Promise.all(
    children.reverse().map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      if (!wait) {
        child.kill();
        return;
      }
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }),
  );
}

/** Chờ listener HTTP với deadline giới hạn. */
async function ready(url, timeout = 60000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Listener did not become ready: ${url}`);
}

/** Kiểm tra trước các cổng dành riêng để không dùng nhầm listener đang chạy. */
async function assertPortsFree(ports, label = 'E2E') {
  for (const port of ports) {
    await new Promise((resolve, reject) => {
      const server = net.createServer();
      server.once('error', () => reject(new Error(`${label} port ${port} already in use`)));
      server.listen(port, '127.0.0.1', () => server.close(resolve));
    });
  }
}

/** Ghi proxy tạm trỏ mọi API path về backend cổng test. */
function writeProxyConfig(directory, apiPort) {
  const proxyPath = path.join(directory, 'proxy.json');
  const proxy = JSON.parse(fs.readFileSync(path.join(frontend, 'proxy.conf.json'), 'utf8'));
  for (const entry of Object.values(proxy)) entry.target = `http://127.0.0.1:${apiPort}`;
  fs.writeFileSync(proxyPath, JSON.stringify(proxy));
  return proxyPath;
}

/** Xác định Chromium cài sẵn cho headless E2E. */
function browserPath() {
  const browser =
    process.env.CHROMIUM_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (!fs.existsSync(browser))
    throw new Error('Set CHROMIUM_PATH to an installed Chromium browser');
  return browser;
}

/** Kết nối tab page đầu tiên qua CDP. */
async function connectPage(port) {
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const tab = tabs.find((entry) => entry.type === 'page');
  if (!tab?.webSocketDebuggerUrl) throw new Error('Chromium page not available');
  return BrowserPage.connect(tab.webSocketDebuggerUrl);
}

/** Mở Chromium headless với profile tạm và trả về page CDP đã kết nối. */
async function openBrowser({ port, userDataDir, extraArgs = [], env = process.env }) {
  const browser = browserPath();
  start(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      ...extraArgs,
      'about:blank',
    ],
    { env },
  );
  await ready(`http://127.0.0.1:${port}/json/version`);
  return connectPage(port);
}

/** Mở tab mới trong cùng Chromium profile để dùng chung cookie HttpOnly. */
async function openTab(page, url, port) {
  const { targetId } = await page.send('Target.createTarget', { url });
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const tab = tabs.find((entry) => entry.id === targetId);
  if (!tab?.webSocketDebuggerUrl) throw new Error('Chromium tab not available');
  return { targetId, page: await BrowserPage.connect(tab.webSocketDebuggerUrl) };
}

/** Đổi viewport trình duyệt theo breakpoint E2E. */
async function setViewport(page, width, { height = 900, mobile = width < 500 } = {}) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
}

/** Chụp screenshot PNG vào artifact path do caller chọn. */
async function captureScreenshot(page, filePath) {
  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(filePath, Buffer.from(shot.data, 'base64'));
}

module.exports = {
  root,
  backend,
  frontend,
  start,
  stopChildren,
  ready,
  assertPortsFree,
  writeProxyConfig,
  browserPath,
  openBrowser,
  openTab,
  setViewport,
  captureScreenshot,
};

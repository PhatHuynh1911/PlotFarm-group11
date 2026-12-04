// Isolated Chrome QA against disposable fixtures from BE/scripts/demo-smoke.cjs --ui --ui-harvest.
// QA_EMAIL_PREFIX, QA_PASSWORD, QA_PLOT_ID, QA_PLOT_CODE must refer to this run's fixtures.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

async function main() {
  const { QA_EMAIL_PREFIX: prefix, QA_PASSWORD: password, QA_PLOT_ID: plot, QA_PLOT_CODE: code } = process.env;
  assert.ok(prefix?.startsWith('QA') && password && plot && code, 'Supply disposable QA fixture environment variables');
  const output = await fs.mkdtemp(path.join(os.tmpdir(), 'plotfarm-camera-'));
  const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${path.join(output, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  try {
    let sequence = 0;
    const pending = new Map();
    let buffer = '';
    chrome.stdio[4].on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\0')) >= 0) {
        const result = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
        const callback = pending.get(result.id);
        if (callback) {
          pending.delete(result.id);
          if (result.error) callback.reject(new Error(result.error.message));
          else callback.resolve(result.result);
        }
      }
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Chrome command timeout: ${method}`)); }, 15000);
      pending.set(id, { resolve: (result) => { clearTimeout(timer); resolve(result) }, reject: (error) => { clearTimeout(timer); reject(error) } });
      chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    });
    const base = 'http://localhost:5000/api';
    const login = async (role, index) => {
      const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${prefix}-${role}-${index}@example.invalid`, password }) });
      const body = await response.json();
      assert.equal(response.status, 200, `QA login ${role}`);
      return body.data;
    };
    const farmer = await login('nong_dan', 1);
    const saved = await fetch(`${base}/camera/plot/${plot}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmer.token}` }, body: JSON.stringify({ url: 'http://localhost:5000/qa-missing-camera.mp4' }) });
    assert.equal(saved.status, 200, 'Save fixture camera');
    const report = [];
    for (const [role, index, route] of [['nong_dan', 1, '/farmer?tab=cameras'], ['khach_hang', 0, '/dashboard?tab=live'], ['quan_tri', 2, '/admin?tab=plots']]) {
      const auth = role === 'nong_dan' ? farmer : await login(role, index);
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const command = (method, params) => send(method, params, sessionId);
      const evaluate = async (expression) => {
        const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
        return result.result.value;
      };
      const until = async (expression) => {
        for (let count = 0; count < 100; count++) {
          if (await evaluate(`Boolean(${expression})`)) return;
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
        throw new Error(`UI condition timed out: ${expression}`);
      };
      await command('Page.enable');
      await command('Page.addScriptToEvaluateOnNewDocument', { source: `sessionStorage.setItem('plotfarm_auth', ${JSON.stringify(JSON.stringify(auth))})` });
      await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await command('Page.navigate', { url: `http://localhost:5173${route}` });
      if (role === 'quan_tri') {
        await until(`Array.from(document.querySelectorAll('.admin-plot-row')).some(row => row.textContent.includes(${JSON.stringify(code)}))`);
        await evaluate(`Array.from(document.querySelectorAll('.admin-plot-row')).find(row => row.textContent.includes(${JSON.stringify(code)})).querySelector('button').click()`);
      }
      await until(`document.querySelector('.plot-camera') && document.querySelector('.camera-preview [role="alert"]')`);
      for (const width of [360, 390, 768]) {
        await command('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
        await evaluate(`document.querySelector('.plot-camera').scrollIntoView({block:'center'})`);
        await new Promise((resolve) => setTimeout(resolve, 200));
        const dimensions = await evaluate(`(() => { const camera=document.querySelector('.plot-camera'); const rect=camera.getBoundingClientRect(); return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,cameraLeft:rect.left,cameraRight:rect.right,inputs:camera.querySelectorAll('input').length,errorColor:getComputedStyle(camera.querySelector('.camera-preview [role="alert"]')).color,buttons:[...camera.querySelectorAll('button')].map(button=>({text:button.textContent,width:button.getBoundingClientRect().width,height:button.getBoundingClientRect().height})),text:camera.innerText}; })()`);
        const screenshot = await command('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, `${role}-${width}.png`), Buffer.from(screenshot.data, 'base64'));
        report.push({ role, viewport: width, ...dimensions });
        assert.equal(dimensions.scrollWidth, width, `${role} must not overflow at ${width}px`);
        assert.ok(dimensions.cameraLeft >= 0 && dimensions.cameraRight <= width, `${role} camera must fit viewport`);
        assert.equal(dimensions.inputs, role === 'khach_hang' ? 0 : 1, `${role} camera edit permission in UI`);
        assert.ok(dimensions.buttons.every((button) => button.height >= 44), 'Camera touch targets must be at least 44px high');
        assert.equal(dimensions.errorColor, 'rgb(147, 59, 38)', 'Camera errors must keep their readable error color');
      }
      await send('Target.closeTarget', { targetId });
    }
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ output, report }, null, 2));
  } finally {
    chrome.kill();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE2_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage2-states-'))
const port = 4180
let server, browser, socket
let serverOutput = ''
const pending = new Map()
let serial = 0
const runtimeErrors = []
async function until(check, message, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await check().catch(() => null)
    if (value) return value
    await delay(100)
  }
  throw new Error(message)
}
function command(method, params = {}) {
  const id = ++serial
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, 10000)
    pending.set(id, { resolve, reject, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result.value
}
async function waitFor(expression) { return until(() => evaluate(expression), `頁面條件未成立：${expression}`) }
async function screenshot(name) {
  const result = await command('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(temporary, name), Buffer.from(result.data, 'base64'))
}
const smallFonts = `(() => {
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), failures = [];
  while(nodes.nextNode()) {
    const node = nodes.currentNode, element = node.parentElement;
    if (!node.textContent.trim() || !element || element.closest('.sr-only, [aria-hidden="true"]')) continue;
    const style = getComputedStyle(element), rect = element.getBoundingClientRect();
    if (rect.width && rect.height && style.visibility !== 'hidden' && style.display !== 'none' && parseFloat(style.fontSize) < 12) failures.push({ text: node.textContent.trim().slice(0, 40), size: style.fontSize });
  }
  return failures;
})()`
try {
  // 僅在此測試的 DevTools 回應中替換 service；正式原始碼與正式建置無測試開關。
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  server.stdout.on('data', chunk => { serverOutput += chunk }); server.stderr.on('data', chunk => { serverOutput += chunk })
  await until(async () => (await fetch(`http://127.0.0.1:${port}/`)).ok, '預覽啟動失敗')
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${temporary}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  const browserPort = await until(async () => (await readFile(join(temporary, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome 啟動失敗')
  const tabs = await (await fetch(`http://127.0.0.1:${browserPort}/json/list`)).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
  let intercepted = false
  const interceptErrors = []
  async function paused(params) {
    try {
      const response = await command('Fetch.getResponseBody', { requestId: params.requestId })
      const code = response.base64Encoded ? Buffer.from(response.body, 'base64').toString('utf8') : response.body
      const original = "return source === 'api' ? inspectionsApi : inspectionsMock"
      assert.ok(code.includes(original), '測試service插入點不存在')
      const replacement = `const provider = source === 'api' ? inspectionsApi : inspectionsMock;
        return { ...provider,
          async query(query) {
            const test = globalThis.__searchStateTest;
            test.calls++;
            await new Promise(resolve => setTimeout(resolve, test.delay));
            if (test.fail) throw new Error('測試查詢失敗');
            return provider.query(query);
          },
          async context() {
            if (globalThis.__searchStateTest.failContext) throw new Error('測試初始化失敗');
            return provider.context();
          }
        }`
      await command('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(code.replace(original, replacement)).toString('base64') })
      intercepted = true
    } catch (error) { interceptErrors.push(error.message); await command('Fetch.continueRequest', { requestId: params.requestId }) }
  }
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Runtime.exceptionThrown') runtimeErrors.push(data.params.exceptionDetails)
    if (data.method === 'Fetch.requestPaused') paused(data.params)
    const request = pending.get(data.id)
    if (request) { clearTimeout(request.timer); pending.delete(data.id); data.error ? request.reject(new Error(data.error.message)) : request.resolve(data.result) }
  })
  await command('Page.enable'); await command('Runtime.enable')
  await command('Fetch.enable', { patterns: [{ urlPattern: '*/src/services/inspectionsService.js*', requestStage: 'Response' }] })
  await command('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.__searchStateTest = { delay: 600, fail: false, failContext: false, calls: 0 }' })
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false })
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections` })
  await waitFor("document.querySelector('.loading-state')")
  assert.ok(await evaluate("document.querySelector('.filter-fields').disabled"))
  await waitFor("document.querySelector('.results-title')?.textContent.includes('20 個房源') && !document.querySelector('.loading-state')")
  assert.ok(intercepted)
  assert.deepEqual(interceptErrors, [])
  await evaluate("document.getElementById('inspection-recent').click(); __searchStateTest.fail = true; document.querySelector('form').requestSubmit()")
  await waitFor("document.querySelector('.loading-state')")
  assert.equal(await evaluate("document.querySelectorAll('.listing-card').length"), 10)
  assert.ok(await evaluate("[...document.querySelectorAll('.listing-card__time > span')].every(span => span.textContent === '最近巡查時間')"))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'newest')
  const calls = await evaluate('__searchStateTest.calls')
  await evaluate("document.querySelector('form').requestSubmit(); document.querySelector('form').requestSubmit()")
  assert.equal(await evaluate('__searchStateTest.calls'), calls)
  await waitFor("document.querySelector('.query-error')?.textContent.includes('測試查詢失敗')")
  assert.ok((await evaluate("document.querySelector('.query-error').textContent")).includes('保留上次成功'))
  assert.ok((await evaluate("document.querySelector('.results-title').textContent")).includes('20 個房源'))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'newest')
  await screenshot('query-failure.png')
  await evaluate("__searchStateTest.fail = false; document.querySelector('.query-error button').click()")
  await waitFor("!document.querySelector('.loading-state') && document.querySelector('.results-title').textContent.includes('5 個房源')")
  assert.ok(await evaluate("[...document.querySelectorAll('.listing-card__time > span')].every(span => span.textContent === '首次發現時間')"))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'firstDiscovered')
  await evaluate("__searchStateTest.fail = true; document.getElementById('inspection-sort').value = 'name'; document.getElementById('inspection-sort').dispatchEvent(new Event('change', {bubbles:true}))")
  await waitFor("document.querySelector('.query-error')")
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'firstDiscovered')
  assert.ok(await evaluate("[...document.querySelectorAll('.listing-card__time > span')].every(span => span.textContent === '首次發現時間')"))
  await evaluate("__searchStateTest.fail = false; __searchStateTest.failContext = true; document.querySelector('.nav-link').click()")
  await waitFor("document.querySelectorAll('.metric-card').length === 4")
  await evaluate("[...document.querySelectorAll('.nav-link')].find(link => link.textContent.includes('房源巡查')).click()")
  await waitFor("document.querySelector('.query-error')?.textContent.includes('測試初始化失敗')")
  assert.ok(await evaluate("document.querySelector('.filter-fields').disabled"))
  await evaluate("__searchStateTest.failContext = false; document.querySelector('.query-error button').click()")
  await waitFor("document.querySelectorAll('.listing-card').length === 10 && !document.querySelector('.loading-state')")
  assert.deepEqual(await evaluate(smallFonts), [])
  assert.deepEqual(interceptErrors, [])
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  console.log('PASS: 實際畫面載入狀態、防重複送出、查詢/排序失敗保留已成功模式與結果、重試、初始化失敗與重試；無正式測試開關或新增套件')
  console.log(`SCREENSHOTS: ${temporary}`)
} catch (error) {
  console.error(serverOutput)
  console.error(`SCREENSHOTS: ${temporary}`)
  if (socket?.readyState === WebSocket.OPEN) { try { await screenshot('failure.png') } catch {} }
  throw error
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    try { await command('Browser.close') } catch {}
    socket.close()
  }
  browser?.kill()
  server?.kill()
}

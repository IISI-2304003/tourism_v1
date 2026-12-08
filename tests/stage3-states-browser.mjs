import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE2_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage3-states-'))
const port = 4182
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
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  server.stdout.on('data', chunk => { serverOutput += chunk }); server.stderr.on('data', chunk => { serverOutput += chunk })
  await until(async () => (await fetch(`http://127.0.0.1:${port}/`)).ok, '預覽啟動失敗')
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${temporary}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  const browserPort = await until(async () => (await readFile(join(temporary, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome 啟動失敗')
  const tabs = await (await fetch(`http://127.0.0.1:${browserPort}/json/list`)).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
  const interceptionErrors = []
  async function paused(params) {
    try {
      if (params.request.url.includes('/mock-evidence/')) {
        await command('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 404, body: Buffer.from('Mock missing screenshot').toString('base64') })
        return
      }
      const response = await command('Fetch.getResponseBody', { requestId: params.requestId })
      const code = response.base64Encoded ? Buffer.from(response.body, 'base64').toString('utf8') : response.body
      const original = 'return selectProvider(providers, source)'
      assert.ok(code.includes(original))
      const replacement = `const provider = selectProvider(providers, source);
        return { ...provider,
          async detail(id) {
            const detail = await provider.detail(id);
            if (id === 'listing-1') {
              const representative = detail.publications[0];
              representative.riskComparison.matchedCandidateId = null;
              detail.publications.unshift({
                ...representative, id: 'test-older-booking', name: '同平台較早的刊登',
                inspectedAt: '2026-12-02T10:21:00+08:00', riskComparison: null,
                publicationCoordinates: { latitude: 91, longitude: 121 },
                acquisition: { address: 'not_attempted', phone: 'not_obtained' }, address: null, phone: null
              });
            }
            return detail;
          },
          async history(query) {
            await new Promise(resolve => setTimeout(resolve, globalThis.__detailTest.delay));
            if (globalThis.__detailTest.failHistory) throw new Error('測試巡查紀錄失敗');
            return provider.history(query);
          },
          async evidenceForRecord(id) {
            const fail = globalThis.__detailTest.failEvidence;
            await new Promise(resolve => setTimeout(resolve, globalThis.__detailTest.delay));
            if (fail) throw new Error('測試存證載入失敗');
            return provider.evidenceForRecord(id);
          }
        }`
      await command('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(code.replace(original, replacement)).toString('base64') })
    } catch (error) { interceptionErrors.push(error.message); await command('Fetch.continueRequest', { requestId: params.requestId }) }
  }
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Runtime.exceptionThrown') runtimeErrors.push(data.params.exceptionDetails)
    if (data.method === 'Fetch.requestPaused') paused(data.params)
    const request = pending.get(data.id)
    if (request) { clearTimeout(request.timer); pending.delete(data.id); data.error ? request.reject(new Error(data.error.message)) : request.resolve(data.result) }
  })
  const servicePattern = { urlPattern: '*/src/services/inspectionsService.js*', requestStage: 'Response' }
  await command('Page.enable'); await command('Runtime.enable')
  await command('Fetch.enable', { patterns: [servicePattern] })
  await command('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.__detailTest = { delay: 600, failHistory: false, failEvidence: false }' })
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections?propertyId=listing-1` })
  await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
  assert.equal(await evaluate("document.querySelectorAll('.source-platforms button').length"), 2)
  assert.equal(await evaluate("document.querySelector('.source-publications select').value"), 'publication-1-1')
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelectorAll('.candidate-results').length === 2")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.candidate-results')].map(list => [...list.querySelectorAll('span')].map(status => status.textContent))"), [
    ['相符', '相符', '無法比對'], ['不相符', '不相符', '相符'],
  ])
  assert.ok(await evaluate("document.querySelector('.candidate-context').textContent.includes('各候選')"))
  assert.ok(await evaluate("[...document.querySelectorAll('.comparison-row .status-badge')].every(badge => badge.textContent === '無法比對')"))
  await evaluate("document.getElementById('property-tab-basic').click()")
  await evaluate("const sources = document.querySelector('.source-publications select'); sources.value = 'test-older-booking'; sources.dispatchEvent(new Event('change', { bubbles: true }))")
  await waitFor("document.querySelector('.basic-info dd').textContent === '同平台較早的刊登'")
  assert.equal(await evaluate("document.querySelector('.coordinates__copy')"), null)
  assert.match(await evaluate("document.querySelector('.acquisition').textContent"), /地址尚未擷取.*聯絡電話未取得.*刊登者（狀態未提供）/s)
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelector('.source-risk')?.textContent.includes('未評估')")
  assert.equal(await evaluate("document.querySelector('.risk-assessment__body h4').textContent"), '中風險')
  assert.equal(await evaluate("document.querySelector('.risk-comparison .empty-state').textContent"), '目前刊登尚未比對')
  assert.equal(await evaluate("document.querySelectorAll('.candidate-card').length"), 0)
  await evaluate("document.querySelector('[data-listing-id=publication-1-2]').click(); document.querySelector('[data-listing-id=publication-1-1]').click(); document.getElementById('property-tab-basic').click()")
  await waitFor("document.querySelector('.source-publications select')?.value === 'publication-1-1'")
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelector('.history-state')?.textContent.includes('正在載入')")
  await waitFor("document.querySelectorAll('.history-record').length === 6")
  await evaluate("__detailTest.failHistory = true; document.getElementById('history-platform').value = 'Airbnb'; document.getElementById('history-platform').dispatchEvent(new Event('change',{bubbles:true}))")
  await waitFor("document.querySelector('.history-error')?.textContent.includes('測試巡查紀錄失敗')")
  assert.equal(await evaluate("document.querySelectorAll('.history-record').length"), 6)
  assert.ok((await evaluate("document.querySelector('.history-error').textContent")).includes('保留上次成功'))
  await evaluate("__detailTest.failHistory = false; document.querySelector('.history-error button').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 3")
  await evaluate("__detailTest.failEvidence = true; document.querySelector('[data-record-id=\"inspection-1-2-3\"] .evidence-trigger').click()")
  await waitFor("document.querySelector('.evidence-overlay[open] .evidence-body [role=status]')?.textContent.includes('正在載入')")
  await waitFor("document.querySelector('.evidence-error')?.textContent.includes('測試存證載入失敗')")
  assert.equal(await evaluate("document.querySelector('.evidence-metadata')"), null)
  await evaluate("__detailTest.failEvidence = false; document.querySelector('.evidence-error button').click()")
  await waitFor("document.querySelector('.evidence-metadata')")
  assert.equal(await evaluate("document.querySelectorAll('.evidence-metadata dd')[1].textContent"), 'Airbnb')
  assert.ok((await evaluate("document.querySelectorAll('.evidence-metadata dd')[2].textContent")).includes('09:45'))
  await evaluate("document.querySelector('.evidence-close').click()")
  await waitFor("!document.querySelector('.evidence-overlay').open")
  await evaluate("document.querySelector('[data-record-id=\"inspection-1-2-3\"] .evidence-trigger').click()")
  await waitFor("document.querySelector('.evidence-overlay').open")
  await evaluate("document.querySelector('.evidence-close').click()")
  await waitFor("!document.querySelector('.evidence-overlay').open")
  await evaluate("document.querySelector('[data-record-id=\"inspection-1-2-2\"] .evidence-trigger').click()")
  await waitFor("document.querySelector('.evidence-metadata')")
  assert.ok((await evaluate("document.querySelectorAll('.evidence-metadata dd')[2].textContent")).includes('09:40'))
  await evaluate("document.querySelector('.evidence-close').click()")
  await waitFor("!document.querySelector('.evidence-overlay').open")
  assert.equal(await evaluate("document.getElementById('history-platform').value"), 'Airbnb')
  await evaluate("document.getElementById('history-platform').value = 'Booking.com'; document.getElementById('history-platform').dispatchEvent(new Event('change',{bubbles:true}))")
  await waitFor("document.querySelector('[data-record-id=\"inspection-1-1-2\"]')")
  await command('Fetch.enable', { patterns: [servicePattern, { urlPattern: '*/mock-evidence/*.png', requestStage: 'Request' }] })
  await evaluate("document.querySelector('[data-record-id=\"inspection-1-1-2\"] .evidence-trigger').click()")
  await waitFor("document.querySelector('.missing-file')?.textContent.includes('載入失敗')")
  assert.equal(await evaluate("document.querySelector('.historical-screenshot')"), null)
  await evaluate("document.querySelector('.download-button[data-kind=\"screenshot\"]').click()")
  await waitFor("document.querySelector('.evidence-error')?.textContent.includes('檔案不存在')")
  assert.deepEqual(await evaluate(smallFonts), [])
  assert.deepEqual(interceptionErrors, [])
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  await screenshot('failure-states.png')
  console.log('PASS: 巡查紀錄及存證載入/失敗/重試、慢回應關閉後重開不串錯紀錄、歷史截圖404不以即時網站替代及下載錯誤提示；正式程式無測試開關')
  console.log(`SCREENSHOTS: ${temporary}`)
} catch (error) {
  console.error(serverOutput)
  console.error(`SCREENSHOTS: ${temporary}`)
  if (socket?.readyState === WebSocket.OPEN) { try { await screenshot('failure.png') } catch {} }
  throw error
} finally {
  if (socket?.readyState === WebSocket.OPEN) { try { await command('Browser.close') } catch {}; socket.close() }
  browser?.kill(); server?.kill()
}

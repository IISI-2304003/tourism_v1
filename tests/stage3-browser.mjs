import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE3_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage3-'))
const port = 4181
let server, browser, socket
let serverOutput = ''
const pending = new Map()
let serial = 0
const runtimeErrors = []
const demoImagePattern = { urlPattern: 'https://images.unsplash.com/*', requestStage: 'Request' }
const demoImage = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="24"><rect width="32" height="24" fill="#e4ecec"/></svg>').toString('base64')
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
  server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  server.stdout.on('data', chunk => { serverOutput += chunk }); server.stderr.on('data', chunk => { serverOutput += chunk })
  await until(async () => (await fetch(`http://127.0.0.1:${port}/`)).ok, '預覽啟動失敗')
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${temporary}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  const browserPort = await until(async () => (await readFile(join(temporary, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome 啟動失敗')
  const tabs = await (await fetch(`http://127.0.0.1:${browserPort}/json/list`)).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Runtime.exceptionThrown') runtimeErrors.push(data.params.exceptionDetails)
    if (data.method === 'Fetch.requestPaused') {
      const isDemoImage = new URL(data.params.request.url).hostname === 'images.unsplash.com'
      command('Fetch.fulfillRequest', {
        requestId: data.params.requestId,
        responseCode: isDemoImage ? 200 : 403,
        responseHeaders: [{ name: 'Content-Type', value: isDemoImage ? 'image/svg+xml' : 'text/plain' }],
        body: isDemoImage ? demoImage : Buffer.from('Mock download denied').toString('base64'),
      }).catch(error => runtimeErrors.push(error.message))
    }
    const request = pending.get(data.id)
    if (request) { clearTimeout(request.timer); pending.delete(data.id); data.error ? request.reject(new Error(data.error.message)) : request.resolve(data.result) }
  })
  await command('Page.enable'); await command('Runtime.enable')
  await command('Fetch.enable', { patterns: [demoImagePattern] })
  const downloads = join(temporary, 'downloads')
  await mkdir(downloads)
  await command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false })
  const setHistoryPlatform = name => evaluate(`document.getElementById('history-platform').value = ${JSON.stringify(name)}; document.getElementById('history-platform').dispatchEvent(new Event('change', {bubbles:true}))`)
  const selectSource = id => evaluate(`document.querySelector('[data-listing-id="${id}"]').click()`)
  const closeEvidence = async () => {
    await evaluate("document.querySelector('.evidence-close').click()")
    await waitFor("!document.querySelector('.evidence-overlay').open")
  }
  const openRecord = async id => {
    await evaluate(`document.querySelector('[data-record-id="${id}"] .evidence-trigger').focus({preventScroll:true}); document.querySelector('[data-record-id="${id}"] .evidence-trigger').click()`)
    await waitFor("document.querySelector('.evidence-overlay[open] .evidence-metadata')")
  }
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections?propertyId=listing-1` })
  await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
  await waitFor("document.querySelector('.detail-panel').getAnimations().every(animation => animation.playState === 'finished')")
  const summary = await evaluate("({name:document.querySelector('.property-summary h3').textContent,risk:document.querySelector('.property-overall-risk').textContent,date:document.querySelector('.property-inspected').textContent})")
  const firstImage = await evaluate("document.querySelector('.property-gallery img').src")
  await evaluate("document.querySelector('.gallery-dots button:nth-child(2)').click()")
  assert.notEqual(await evaluate("document.querySelector('.property-gallery img').src"), firstImage)
  await selectSource('publication-1-2')
  assert.deepEqual(await evaluate("({name:document.querySelector('.property-summary h3').textContent,risk:document.querySelector('.property-overall-risk').textContent,date:document.querySelector('.property-inspected').textContent})"), summary)
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[0].textContent"), 'OO精品旅宿（Airbnb示範刊登）')
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[2].textContent"), '未提供')
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[3].textContent"), '未提供')
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[5].textContent"), 'NT$3,000～5,500')
  assert.ok(await evaluate("document.querySelector('button.source-button').disabled"))
  await selectSource('publication-1-1')
  assert.ok((await evaluate("document.querySelector('a.source-button').href")).includes('example.com/?mock=publication-1-1'))
  assert.equal(await evaluate("document.querySelector('a.source-button').target"), '_blank')
  await screenshot('basic.png')
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelector('.source-assessment')")
  assert.ok((await evaluate("document.querySelector('.source-risk').textContent")).includes('高風險'))
  await selectSource('publication-1-2')
  assert.ok((await evaluate("document.querySelector('.source-risk').textContent")).includes('中風險'))
  assert.equal(await evaluate("document.querySelector('.risk-assessment__body h4').textContent"), '高風險')
  assert.ok(await evaluate("document.querySelectorAll('.status-badge--pending').length > 0"))
  assert.ok((await evaluate("document.querySelector('.source-assessment').textContent")).includes('Airbnb'))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('risk.png')
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 6")
  assert.equal(await evaluate("document.getElementById('history-platform').value"), '')
  await selectSource('publication-1-1')
  assert.equal(await evaluate("document.querySelectorAll('.history-record').length"), 6)
  await setHistoryPlatform('Airbnb')
  await waitFor("document.querySelectorAll('.history-record').length === 3")
  assert.equal(await evaluate("document.querySelectorAll('.record-latest,.record-change--first').length"), 0)
  await evaluate("document.getElementById('history-changes').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 1")
  assert.equal(await evaluate("document.querySelector('.history-record').dataset.recordId"), 'inspection-1-2-3')
  await evaluate("document.getElementById('property-tab-basic').click()")
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[1].textContent"), 'Booking.com')
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 1")
  assert.equal(await evaluate("document.getElementById('history-platform').value"), 'Airbnb')
  assert.ok(await evaluate("document.getElementById('history-changes').checked"))
  await evaluate("document.getElementById('history-changes').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 3")
  await setHistoryPlatform('Booking.com')
  await waitFor("document.querySelector('[data-record-id=\"inspection-1-1-2\"]')")
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 800, deviceScaleFactor: 1, mobile: false })
  await evaluate("document.querySelector('.detail-panel__content').scrollTop = document.querySelector('.detail-panel__content').scrollHeight")
  const historyScroll = await evaluate("document.querySelector('.detail-panel__content').scrollTop")
  assert.ok(historyScroll > 0)
  await screenshot('history.png')
  await openRecord('inspection-1-1-2')
  assert.equal(await evaluate("document.querySelectorAll('.evidence-metadata dd')[1].textContent"), 'Booking.com')
  assert.ok((await evaluate("document.querySelectorAll('.evidence-metadata dd')[2].textContent")).includes('09:30'))
  await waitFor("document.querySelector('.historical-screenshot')?.naturalWidth > 0")
  assert.ok((await evaluate("document.querySelector('.historical-screenshot').src")).includes('inspection-1-1-2.png'))
  assert.equal(await evaluate("document.querySelector('.historical-url a')"), null)
  assert.equal(await evaluate("document.querySelectorAll('.evidence-panel iframe,.evidence-panel script,.evidence-panel object').length"), 0)
  assert.ok((await evaluate("document.querySelector('.mock-note').textContent")).includes('MOCK'))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('evidence.png')
  for (const [kind, extension] of [['screenshot', 'png'], ['html', 'html']]) {
    await evaluate(`document.querySelector('.download-button[data-kind="${kind}"]').click()`)
    const fileName = `MOCK-inspection-1-1-2.${extension}`
    const downloaded = await until(async () => { const data = await readFile(join(downloads, fileName)); return data.length ? data : null }, `下載未完成：${fileName}`)
    assert.deepEqual(downloaded, await readFile(`public/mock-evidence/inspection-1-1-2.${extension}`))
    await waitFor("!document.querySelector('.download-button').disabled")
  }
  const filesBeforeFailure = (await readdir(downloads)).length
  await command('Fetch.enable', { patterns: [demoImagePattern, { urlPattern: '*/mock-evidence/*.html', requestStage: 'Request' }] })
  await evaluate("document.querySelector('.download-button[data-kind=\"html\"]').click()")
  await waitFor("document.querySelector('.evidence-panel .evidence-error')?.textContent.includes('下載權限')")
  assert.equal((await readdir(downloads)).length, filesBeforeFailure)
  await command('Fetch.disable')
  await closeEvidence()
  await waitFor(`document.querySelector('.detail-panel__content').scrollTop === ${historyScroll}`)
  assert.equal(await evaluate("document.getElementById('property-tab-history').getAttribute('aria-selected')"), 'true')
  assert.equal(await evaluate("document.getElementById('history-platform').value"), 'Booking.com')
  assert.equal(await evaluate("document.getElementById('history-changes').checked"), false)
  await openRecord('inspection-1-1-3')
  assert.ok((await evaluate("document.querySelectorAll('.evidence-metadata dd')[2].textContent")).includes('10:21'))
  assert.equal(await evaluate("document.querySelector('.historical-screenshot')"), null)
  assert.ok(await evaluate("[...document.querySelectorAll('.download-button')].every(button => button.disabled)"))
  assert.ok((await evaluate("document.querySelector('.missing-file').textContent")).includes('未附歷史截圖'))
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor("!document.querySelector('.evidence-overlay').open")
  assert.ok(await evaluate("document.querySelector('.detail-overlay').open"))
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await openRecord('inspection-1-1-2')
  await waitFor("document.querySelector('.historical-screenshot')?.naturalWidth > 0")
  assert.ok(await evaluate("document.querySelector('.evidence-panel').getBoundingClientRect().width <= innerWidth"))
  assert.ok(await evaluate("document.querySelector('.evidence-body').scrollWidth <= document.querySelector('.evidence-body').clientWidth"))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('mobile-evidence.png')
  await closeEvidence()
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections?propertyId=listing-2` })
  await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 3")
  await evaluate("document.getElementById('history-changes').click()")
  await waitFor("document.querySelector('.history-state')?.textContent.includes('沒有符合條件的異動')")
  assert.deepEqual(await evaluate(smallFonts), [])
  // 從一般清單進入再返回，完整保留查詢、排序、頁碼、列表模式與頁面捲動。
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections` })
  await waitFor("document.querySelectorAll('.listing-card').length === 10")
  await evaluate("document.getElementById('inspection-keyword').value = '中正路'; document.getElementById('inspection-keyword').dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('form').requestSubmit()")
  await waitFor("!document.querySelector('.loading-state')")
  await evaluate("document.getElementById('inspection-sort').value = 'name'; document.getElementById('inspection-sort').dispatchEvent(new Event('change',{bubbles:true}))")
  await waitFor("document.getElementById('inspection-sort').value === 'name'")
  await evaluate("document.querySelector('.pagination button:last-child').click()")
  await waitFor("document.querySelector('.pagination span').textContent.includes('2 / 2')")
  await evaluate("document.querySelector('[aria-label=\"列表檢視\"]').click(); window.scrollTo({top:400,behavior:'instant'})")
  const listNames = await evaluate("[...document.querySelectorAll('.listing-card h3')].map(item => item.textContent)")
  const listScroll = await evaluate('scrollY')
  await evaluate("document.querySelector('.listing-card button').focus({preventScroll:true}); document.querySelector('.listing-card button').click()")
  await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
  await waitFor("document.querySelector('.detail-panel').getAnimations().every(animation=>animation.playState==='finished')")
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelector('.history-record')")
  const record = await evaluate("document.querySelector('.history-record').dataset.recordId")
  await openRecord(record)
  await closeEvidence()
  await evaluate("document.querySelector('.close-button').click()")
  await waitFor("!document.querySelector('.detail-overlay').open && document.body.style.position !== 'fixed'")
  assert.equal(await evaluate('scrollY'), listScroll)
  assert.equal(await evaluate("document.getElementById('inspection-keyword').value"), '中正路')
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'name')
  assert.ok((await evaluate("document.querySelector('.pagination span').textContent")).includes('2 / 2'))
  assert.ok(await evaluate("document.querySelector('.listing-grid--list') !== null"))
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.listing-card h3')].map(item => item.textContent)"), listNames)
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  console.log('PASS: 跨平台基本資料/輪播/缺值、整體與個別風險隔離、五種比對狀態、獨立歷程篩選與KeepAlive、當次ID存證、兩檔實際下載逐位元比對、403/缺件、雙層Esc、捲動/篩選保留及手機12px/RWD')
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

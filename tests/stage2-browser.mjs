import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE2_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage2-'))
const port = 4179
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
    const request = pending.get(data.id)
    if (request) { clearTimeout(request.timer); pending.delete(data.id); data.error ? request.reject(new Error(data.error.message)) : request.resolve(data.result) }
  })
  await command('Page.enable'); await command('Runtime.enable')
  const input = (id, value, event = 'input') => evaluate(`document.getElementById(${JSON.stringify(id)}).value = ${JSON.stringify(value)}; document.getElementById(${JSON.stringify(id)}).dispatchEvent(new Event(${JSON.stringify(event)}, {bubbles:true}))`)
  const submit = () => evaluate("document.querySelector('form').requestSubmit()")
  const reset = async () => {
    await evaluate("document.querySelector('.filter-actions button').click()")
    await waitFor("document.querySelectorAll('.listing-card').length === 10 && document.querySelector('.results-title').textContent.includes('20 個房源')")
  }
  const navigate = async query => {
    await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections${query}` })
    await waitFor("document.getElementById('inspection-keyword') && !document.querySelector('.filter-fields').disabled")
  }
  const total = () => evaluate("document.querySelector('.results-title > span').textContent.trim()")
  const timeLabels = () => evaluate("[...document.querySelectorAll('.listing-card__time > span')].map(item => item.textContent)")
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false })
  await navigate('')
  assert.ok((await total()).includes('20 個房源'))
  assert.equal(await evaluate("document.getElementById('inspection-recent').checked"), false)
  assert.equal(await evaluate("document.getElementById('inspection-start').max"), '2026-12-03')
  const rows = await evaluate("[...document.querySelectorAll('.filter-grid > .field')].map(field => Math.round(field.getBoundingClientRect().top))")
  assert.equal(new Set(rows.slice(0, 4)).size, 1)
  assert.equal(new Set(rows.slice(4)).size, 1)
  assert.notEqual(rows[0], rows[4])
  assert.ok((await evaluate("document.querySelector('.merge-hint').textContent")).includes('已整併跨平台重複房源'))
  assert.equal(new Set(await evaluate("[...document.querySelectorAll('.listing-card')].slice(0,5).map(card => Math.round(card.getBoundingClientRect().top))")).size, 1)
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('desktop.png')

  await input('inspection-city', '臺北市', 'change')
  await waitFor("document.getElementById('inspection-district').options.length === 3")
  await input('inspection-district', '中山區', 'change')
  await input('inspection-city', '高雄市', 'change')
  assert.equal(await evaluate("document.getElementById('inspection-district').value"), '')
  assert.ok((await total()).includes('20 個房源'))
  await reset()
  await input('inspection-keyword', 'OO精品旅宿')
  await input('inspection-platform', 'Airbnb', 'change')
  assert.ok((await total()).includes('20 個房源'))
  await submit()
  await waitFor("document.querySelectorAll('.listing-card').length === 1")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.platform-tag')].map(tag => tag.textContent)"), ['Booking.com', 'Airbnb'])
  assert.ok(await evaluate("[...document.querySelectorAll('.platform-tag')].every(tag => tag.getBoundingClientRect().width <= tag.parentElement.getBoundingClientRect().width)"))
  await reset()
  await input('inspection-start', '2026-12-02')
  await input('inspection-end', '2026-12-01')
  await submit()
  await waitFor("document.getElementById('date-error')?.textContent.includes('不可晚於迄日')")
  assert.ok((await total()).includes('20 個房源'))
  await input('inspection-start', '')
  await input('inspection-end', '2026-12-04')
  await submit()
  await waitFor("document.getElementById('date-error')?.textContent.includes('不可晚於展示資料日期')")
  await input('inspection-start', '2026-11-04')
  await input('inspection-end', '2026-11-04')
  await submit()
  await waitFor("document.querySelectorAll('.listing-card').length === 1")
  assert.equal(await evaluate("document.querySelector('.listing-card h3').textContent"), '池畔假期')

  await input('inspection-risk', 'low', 'change')
  await evaluate("document.getElementById('inspection-recent').click()")
  assert.equal(await evaluate("document.getElementById('inspection-risk').value"), 'high-medium')
  assert.ok(await evaluate("document.getElementById('inspection-risk').disabled && document.getElementById('inspection-start').disabled && document.getElementById('inspection-end').disabled"))
  assert.equal(await evaluate("document.getElementById('inspection-start').value"), '')
  assert.ok((await timeLabels()).every(label => label === '最近巡查時間'))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'newest')
  await submit()
  await waitFor("document.querySelector('.results-title').textContent.includes('5 個房源')")
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'firstDiscovered')
  assert.ok((await timeLabels()).every(label => label === '首次發現時間'))
  assert.equal(await evaluate("document.querySelectorAll('.risk-badge--low,.risk-badge--unassessed').length"), 0)
  const times = await evaluate("[...document.querySelectorAll('.listing-card__time time')].map(time => time.dateTime)")
  assert.ok(times.every((time, i) => time >= '2026-11-04' && (!i || time <= times[i-1])))
  await screenshot('recent.png')
  const beforeList = await evaluate("[...document.querySelectorAll('.listing-card h3')].map(item => item.textContent)")
  await evaluate("document.querySelector('[aria-label=\"列表檢視\"]').click()")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.listing-card h3')].map(item => item.textContent)"), beforeList)
  assert.ok((await timeLabels()).every(label => label === '首次發現時間'))
  await input('inspection-sort', 'name', 'change')
  await waitFor("document.getElementById('inspection-sort').value === 'name'")
  const names = await evaluate("[...document.querySelectorAll('.listing-card h3')].map(item => item.textContent)")
  assert.ok(names.every((name, i) => !i || names[i-1].localeCompare(name, 'zh-Hant') <= 0))
  await evaluate("document.getElementById('inspection-recent').click()")
  assert.equal(await evaluate("document.getElementById('inspection-risk').value"), '')
  assert.ok(await evaluate("!document.getElementById('inspection-risk').disabled && !document.getElementById('inspection-start').disabled"))
  assert.ok((await timeLabels()).every(label => label === '首次發現時間'))
  await input('inspection-keyword', '不存在的房源')
  await submit()
  await waitFor("document.querySelector('.result-state')?.textContent.includes('沒有符合條件')")
  assert.ok((await total()).includes('0 個房源'))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'newest')
  await reset()
  await evaluate("document.querySelector('[aria-label=\"卡片檢視\"]').click()")
  await evaluate("document.querySelector('.pagination button:last-child').click()")
  await waitFor("document.querySelector('.pagination span').textContent.includes('2 / 2')")
  await input('inspection-risk', 'unassessed', 'change')
  await submit()
  await waitFor("document.querySelector('.results-title').textContent.includes('1 個房源')")
  assert.equal(await evaluate("document.querySelectorAll('.risk-badge--unassessed').length"), 1)
  assert.ok((await evaluate("document.querySelector('.pagination span').textContent")).includes('1 / 1'))

  await navigate('?recentOnly=true&risk=low&startDate=2027-01-01')
  assert.ok(await evaluate("document.getElementById('inspection-recent').checked"))
  assert.ok((await total()).includes('5 個房源'))
  assert.ok((await timeLabels()).every(label => label === '首次發現時間'))
  await navigate('?propertyId=listing-2')
  await waitFor("document.querySelector('dialog[open] .basic-info')")
  assert.equal(await evaluate("document.querySelector('.property-summary h3').textContent"), '海灣民宿')
  assert.ok((await total()).includes('1 個房源'))
  await evaluate("document.querySelector('.close-button').click()")
  await waitFor("!document.querySelector('dialog').open && document.body.style.position !== 'fixed'")
  assert.equal(await evaluate("document.querySelector('.listing-card h3').textContent"), '海灣民宿')
  await reset()
  await navigate('?propertyId=missing')
  await waitFor("document.querySelector('.route-notice')?.textContent.includes('找不到指定房源')")
  assert.equal(await evaluate("document.querySelector('dialog').open"), false)
  await reset()
  await evaluate("history.pushState(history.state, '', '/inspections?recentOnly=1'); dispatchEvent(new PopStateEvent('popstate', {state:history.state}))")
  await waitFor("document.getElementById('inspection-recent').checked && document.querySelector('.results-title').textContent.includes('5 個房源')")

  await command('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false })
  assert.equal(new Set(await evaluate("[...document.querySelectorAll('.listing-card')].slice(0,5).map(card => Math.round(card.getBoundingClientRect().top))")).size, 1)
  await command('Emulation.setDeviceMetricsOverride', { width: 900, height: 1000, deviceScaleFactor: 1, mobile: false })
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
  assert.deepEqual(await evaluate(smallFonts), [])
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await waitFor('window.innerWidth === 390')
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
  assert.deepEqual(await evaluate(smallFonts), [])
  await evaluate("window.scrollTo({top:0, behavior:'instant'})")
  await screenshot('mobile.png')
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  console.log('PASS: 兩列條件、一般查詢/行政區連動、近期新增草稿與成功同步、日期檢核、排序/分頁/卡片列表、跨平台標籤、未評估、跨頁與指定ID、空結果、桌面五卡及平板手機12px/RWD')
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

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { getStatisticsMock } from '../src/mocks/statistics.js'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE4_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage4-'))
const port = 4184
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
  server.stdout.on('data', chunk => { serverOutput += chunk })
  server.stderr.on('data', chunk => { serverOutput += chunk })
  const origin = `http://127.0.0.1:${port}`
  await until(async () => (await fetch(origin)).ok, '預覽啟動失敗')
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0', `--user-data-dir=${temporary}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  const browserPort = await until(async () => (await readFile(join(temporary, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome 啟動失敗')
  const tabs = await (await fetch(`http://127.0.0.1:${browserPort}/json/list`)).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
  const interceptionErrors = []
  async function pauseRequest({ requestId, request }) {
    try {
      const response = await command('Fetch.getResponseBody', { requestId })
      const code = response.base64Encoded ? Buffer.from(response.body, 'base64').toString('utf8') : response.body
      const isDashboard = request.url.includes('/dashboardService.js')
      const original = isDashboard ? 'dashboard: getDashboardMock,' : 'query: getStatisticsMock,'
      assert.ok(code.includes(original))
      const replacement = isDashboard ? `async dashboard() {
        if (globalThis.__failDashboard) throw new Error('測試首頁載入失敗');
        const payload = await getDashboardMock();
        if (globalThis.__invalidHotspots) payload.hotspots = [{ propertyId: 'invalid', latitude: 91, longitude: 121 }];
        return payload;
      },` : `async query(query) {
        globalThis.__statisticsRequests = (globalThis.__statisticsRequests ?? 0) + 1;
        globalThis.__statisticsQuery = { ...query };
        await new Promise(resolve => setTimeout(resolve, 180));
        if (globalThis.__failStatistics) throw new Error('測試統計查詢失敗');
        return getStatisticsMock(query);
      },`
      const body = Buffer.from(code.replace(original, replacement)).toString('base64')
      await command('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body })
    } catch (error) {
      interceptionErrors.push(error.message)
      await command('Fetch.continueRequest', { requestId })
    }
  }
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data)
    if (data.method === 'Runtime.exceptionThrown') runtimeErrors.push(data.params.exceptionDetails)
    if (data.method === 'Fetch.requestPaused') pauseRequest(data.params)
    const request = pending.get(data.id)
    if (request) { clearTimeout(request.timer); pending.delete(data.id); data.error ? request.reject(new Error(data.error.message)) : request.resolve(data.result) }
  })
  await command('Page.enable')
  await command('Runtime.enable')
  await command('Fetch.enable', { patterns: [
    { urlPattern: '*/src/services/statisticsService.js*', requestStage: 'Response' },
    { urlPattern: '*/src/services/dashboardService.js*', requestStage: 'Response' },
  ] })
  const viewport = (width, height) => command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
  const open = path => command('Page.navigate', { url: origin + path })
  const choose = (id, value) => evaluate(`(() => {
    const input = document.getElementById(${JSON.stringify(id)});
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event(input.type === 'date' ? 'input' : 'change', { bubbles: true }));
  })()`)
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  async function pointerClick(selector) {
    const point = await evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`)
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  }
  async function pickMonth() {
    await evaluate("document.getElementById('statistics-period').focus()")
    const key = { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 }
    await command('Input.dispatchKeyEvent', { type: 'keyDown', ...key })
    await command('Input.dispatchKeyEvent', { type: 'keyUp', ...key })
    await waitFor("document.getElementById('statistics-period').value === 'month'")
  }
  const statsReady = () => waitFor("document.querySelectorAll('.statistics-metrics .metric-card').length === 4 && !document.querySelector('.statistics fieldset').disabled")
  const patrolReady = () => waitFor("document.querySelector('.filter-fields') && !document.querySelector('.filter-fields').disabled")
  const metrics = () => evaluate("[...document.querySelectorAll('.metric-card__value')].map(item => item.textContent.trim())")
  const noInstagram = () => evaluate("!/instagram/i.test(document.body.innerText) && ![...document.querySelectorAll('option')].some(option => /instagram/i.test(option.textContent))")

  await viewport(1440, 1050)
  await open('/statistics')
  await statsReady()
  assert.equal(await evaluate("document.querySelector('.nav-link--active').textContent.trim()"), '統計分析')
  assert.equal(await evaluate("document.getElementById('statistics-period').value"), 'sixMonths')
  assert.deepEqual(await metrics(), ['15個', '5個', '15個', '72筆'])
  async function assertStatistics(query) {
    const expected = await getStatisticsMock(query)
    await statsReady()
    assert.deepEqual(await evaluate('globalThis.__statisticsQuery'), {
      platform: '', city: '', district: '', risk: '', ...query, ...expected.period,
    })
    assert.deepEqual(await metrics(), Object.entries(expected.metrics).map(([key, value]) => `${value.toLocaleString()}${expected.units[key]}`))
    assert.equal(await evaluate("document.querySelector('.applied-period').textContent.trim()"),
      `統計期間 ${expected.period.startDate.replaceAll('-', '/')}～${expected.period.endDate.replaceAll('-', '/')}`)
    const chartData = await evaluate(`(async () => {
      const url = performance.getEntriesByType('resource').find(item => item.name.includes('/echarts_core.js'))?.name;
      const { getInstanceByDom } = await import(url);
      const read = selector => getInstanceByDom(document.querySelector(selector)).getOption();
      return {
        months: read('.trend-chart').xAxis[0].data,
        trend: read('.trend-chart').series[0].data,
        risk: read('.risk-chart').series[0].data.map(row => row.value),
        cities: [...document.querySelectorAll('#city-suspected-distribution li')].map(row => Number.parseInt(row.querySelector('.ranking-count').textContent)).filter(Boolean),
        platforms: [...document.querySelectorAll('#platform-suspected-distribution li')].map(row => Number.parseInt(row.querySelector('.ranking-count').textContent)),
      };
    })()`)
    assert.deepEqual(chartData, {
      months: expected.trend.map(row => row.month), trend: expected.trend.map(row => row.count),
      risk: expected.riskDistribution.map(row => row.count),
      cities: expected.cityRanking.slice(0, 5).map(row => row.count),
      platforms: expected.platformStats.map(row => row.count).sort((a, b) => b - a),
    })
  }
  await pickMonth()
  assert.deepEqual(await metrics(), ['15個', '5個', '15個', '72筆'])
  assert.match(await evaluate("document.querySelector('.pending-period').textContent"), /2026\/12\/01～2026\/12\/03/)
  assert.match(await evaluate("document.querySelector('.applied-period').textContent"), /2026\/07\/01～2026\/12\/03/)
  await pointerClick('.statistics-actions .button--query')
  const month = { startDate: '2026-12-01', endDate: '2026-12-03' }
  await assertStatistics(month)
  assert.equal(await evaluate("document.querySelector('.pending-period')"), null)
  assert.deepEqual(await metrics(), ['15個', '5個', '2個', '32筆'])
  await choose('statistics-city', '臺北市')
  await pointerClick('.statistics-actions .button--query')
  await assertStatistics({ ...month, city: '臺北市' })
  await choose('statistics-platform', 'Booking.com')
  await pointerClick('.statistics-actions .button--query')
  await assertStatistics({ ...month, city: '臺北市', platform: 'Booking.com' })
  await choose('statistics-period', 'custom')
  await choose('statistics-startDate', '2026-11-01')
  await choose('statistics-endDate', '2026-11-30')
  await choose('statistics-city', '')
  await choose('statistics-platform', '')
  await pointerClick('.statistics-actions .button--query')
  await assertStatistics({ startDate: '2026-11-01', endDate: '2026-11-30' })
  await pointerClick('.statistics-actions .button--reset')
  await assertStatistics({})
  const countyList = '#city-suspected-distribution'
  const countyRows = () => evaluate("document.querySelectorAll('#city-suspected-distribution li').length")
  const toggleCounties = () => click('#city-suspected-distribution .ranking-toggle')
  assert.equal(await countyRows(), 5)
  const beforeExpansion = await metrics()
  const requestsBeforeExpansion = await evaluate('globalThis.__statisticsRequests')
  await toggleCounties()
  await waitFor("document.querySelectorAll('#city-suspected-distribution li').length === 22")
  assert.deepEqual(await metrics(), beforeExpansion)
  assert.ok(await evaluate("[...document.querySelectorAll('#city-suspected-distribution .ranking-count')].some(row => row.textContent.trim() === '0 個')"))
  await toggleCounties()
  assert.equal(await countyRows(), 5)
  assert.equal(await evaluate('globalThis.__statisticsRequests'), requestsBeforeExpansion)
  assert.ok(await noInstagram())
  await waitFor("document.querySelectorAll('.statistics-charts canvas').length === 2")
  assert.equal(await evaluate("document.querySelectorAll('.risk-layout li').length"), 4)
  assert.ok(await evaluate("document.querySelector('.risk-layout').textContent.includes('未評估')"))
  assert.ok(await evaluate("document.querySelector('#platform-suspected-distribution').textContent.includes('刊登母數')"))
  await choose('statistics-risk', 'low')
  assert.equal((await metrics())[0], '15個')
  await click('.button--query')
  await statsReady()
  assert.deepEqual((await metrics()).slice(0, 3), ['0個', '0個', '0個'])
  assert.ok(await evaluate("document.querySelector('.risk-layout').textContent.includes('100.00%')"))
  await choose('statistics-city', '臺北市')
  await choose('statistics-district', '中山區')
  await choose('statistics-city', '臺中市')
  assert.equal(await evaluate("document.getElementById('statistics-district').value"), '')
  await click('.button--reset')
  await statsReady()
  await choose('statistics-period', 'custom')
  await choose('statistics-startDate', '2026-12-03')
  await choose('statistics-endDate', '2026-12-01')
  await click('.button--query')
  await waitFor("document.getElementById('statistics-date-error')?.textContent.includes('不可晚於')")
  assert.equal((await metrics())[0], '15個')
  await choose('statistics-startDate', '2026-06-01')
  await choose('statistics-endDate', '2026-06-30')
  await click('.button--query')
  await statsReady()
  assert.deepEqual(await metrics(), ['0個', '0個', '0個', '0筆'])
  assert.equal(await evaluate("document.querySelectorAll('.statistics-empty').length"), 4)
  await click('.button--reset')
  await statsReady()
  await evaluate('globalThis.__failStatistics = true')
  await choose('statistics-risk', 'high')
  await click('.button--query')
  await waitFor("document.querySelector('.statistics-message')?.textContent.includes('正在載入')")
  await waitFor("document.querySelector('.statistics-error')?.textContent.includes('測試統計查詢失敗')")
  assert.deepEqual(await metrics(), [])
  assert.ok(await evaluate("document.querySelector('.button--export').disabled"))
  await evaluate('globalThis.__failStatistics = false')
  await click('.statistics-error button')
  await statsReady()
  assert.equal((await metrics())[0], '5個')
  await click('.button--export')
  await waitFor("document.querySelector('.export-status')?.textContent.includes('尚待確認')")
  await click('.button--reset')
  await statsReady()
  for (const [width, height] of [[1440, 1050], [900, 960], [390, 844]]) {
    await viewport(width, height)
    await waitFor(`innerWidth === ${width}`)
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'))
    assert.deepEqual(await evaluate(smallFonts), [])
    await screenshot(`statistics-${width}.png`)
    if (width !== 900) {
      await toggleCounties()
      await waitFor("document.querySelectorAll('#city-suspected-distribution li').length === 22")
      await evaluate(`document.querySelector('${countyList}').scrollIntoView({block:'end',behavior:'instant'})`)
      assert.ok(await evaluate("document.querySelector('.ranking-scroll').scrollHeight > document.querySelector('.ranking-scroll').clientHeight"))
      assert.deepEqual(await metrics(), beforeExpansion)
      await screenshot(`counties-${width}.png`)
      await toggleCounties()
    }
  }

  await open('/')
  await waitFor("document.querySelector('.leaflet-container') && document.querySelector('.dashboard__summary a[href*=\"statistics\"]')")
  await waitFor("document.querySelector('.leaflet-heatmap-layer')")
  const dashboardMetrics = await metrics()
  await evaluate("globalThis.__invalidHotspots = true; globalThis.__failDashboard = true")
  await click('.nav-link[href="/statistics"]')
  await statsReady()
  await click('.nav-link[href="/"]')
  await waitFor("document.querySelector('main').textContent.includes('測試首頁載入失敗')")
  assert.ok(await evaluate("!document.querySelector('.map-card')"))
  await evaluate("globalThis.__failDashboard = false")
  await click('main button')
  await waitFor("document.querySelector('.leaflet-overlay-pane path') && document.querySelector('.map-message')?.textContent.includes('目前無可定位之疑似房源')")
  assert.deepEqual(await metrics(), dashboardMetrics)
  assert.equal(await evaluate("document.querySelectorAll('.accessible-data tbody tr').length"), 0)
  assert.ok(await noInstagram())
  const homepageCounts = await evaluate("[...document.querySelectorAll('.ranking__row')].map(row => [row.querySelector('strong').textContent, parseInt(row.querySelector('p span').textContent)])")
  await click('.dashboard__summary a[href*="statistics"]')
  await statsReady()
  await waitFor("location.hash === '#city-suspected-distribution' && document.activeElement.id === 'city-suspected-distribution' && scrollY > 0")
  assert.equal(await countyRows(), 22)
  for (const field of ['city', 'platform', 'district', 'risk']) assert.equal(await evaluate(`document.getElementById('statistics-${field}').value`), '')
  assert.equal(await evaluate("document.getElementById('statistics-period').value"), 'month')
  assert.ok(await evaluate("document.querySelector('.applied-period').textContent.includes('2026/12/01～2026/12/03')"))
  const statisticsCounts = await evaluate("[...document.querySelectorAll('#city-suspected-distribution li')].map(row => [row.querySelector('.ranking-name').textContent.trim(), parseInt(row.querySelector('.ranking-count').textContent)])")
  assert.deepEqual(statisticsCounts.slice(0, homepageCounts.length), homepageCounts)
  assert.deepEqual((await metrics()).slice(0, 2), dashboardMetrics.slice(1, 3))
  await click('.nav-link[href="/statistics"]')
  await statsReady()
  assert.equal(await countyRows(), 5)
  assert.equal(await evaluate("document.getElementById('statistics-period').value"), 'sixMonths')
  for (const [index, [city, count]] of homepageCounts.entries()) {
    await open('/')
    await waitFor("document.querySelector('.ranking__row')")
    await click(`.ranking li:nth-child(${index + 1}) .ranking__row`)
    await patrolReady()
    assert.equal(await evaluate("document.getElementById('inspection-city').value"), city)
    assert.equal(await evaluate("document.getElementById('inspection-risk').value"), 'high-medium')
    assert.equal(await evaluate("document.getElementById('inspection-start').value"), '2026-12-01')
    assert.equal(await evaluate("document.getElementById('inspection-end').value"), '2026-12-03')
    assert.equal(await evaluate("Number(document.querySelector('.results-title strong').textContent)"), count)
    assert.ok(await noInstagram())
  }
  await open('/')
  await waitFor("document.querySelector('.listing-row')")
  const firstName = await evaluate("document.querySelector('.listing-row strong').textContent")
  await click('.listing-row')
  await waitFor("document.querySelector('dialog[open] .basic-info')")
  assert.equal(await evaluate("document.querySelector('.property-summary h3').textContent"), firstName)
  assert.ok(await noInstagram())
  await open('/')
  await waitFor("document.querySelector('.dashboard__summary a[href*=\"recentOnly\"]')")
  await click('.dashboard__summary a[href*="recentOnly"]')
  await patrolReady()
  assert.ok(await evaluate("document.getElementById('inspection-recent').checked"))
  assert.equal(await evaluate("document.getElementById('inspection-sort').value"), 'firstDiscovered')
  assert.equal(await evaluate("document.getElementById('inspection-risk').value"), 'high-medium')
  for (const field of ['start', 'end']) assert.equal(await evaluate(`document.getElementById('inspection-${field}').value`), '')
  assert.deepEqual(interceptionErrors, [])
  assert.deepEqual(runtimeErrors, [])
  console.log('PASS: 統計導覽、查詢/重設/日期/空結果/故障重試/匯出提示、圖表母數、各尺寸、首頁跨頁與統計定位')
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

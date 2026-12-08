import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// 使用本機既有 Chrome 與 Node 24 的 WebSocket，不新增瀏覽器或套件。
const browserPath = process.env.STAGE1_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const temporary = await mkdtemp(join(tmpdir(), 'tourism-stage1-'))
const port = 4178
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
async function assertDefaultMapView() {
  const view = await evaluate(`(() => {
    const map = window.__testMap;
    const size = map.getSize();
    const points = [[25.3, 121.55], [21.89, 120.8], [23.55, 119.58], [25.0, 122.02]]
      .map(point => map.latLngToContainerPoint(point));
    return { size, points, ratio: (points[1].y - points[0].y) / size.y,
      zoom: map.getZoom(), center: map.getCenter() };
  })()`)
  assert.ok(view.ratio >= 0.8 && view.ratio <= 0.85, JSON.stringify(view))
  assert.ok(view.points.every(point => point.x >= 0 && point.x <= view.size.x && point.y >= 0 && point.y <= view.size.y), JSON.stringify(view))
  return view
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
  await command('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    let leaflet;
    Object.defineProperty(window, 'L', {
      configurable: true,
      get: () => leaflet,
      set: value => {
        leaflet = value;
        if (value?.map) {
          const createMap = value.map;
          value.map = function (...args) {
            return window.__testMap = createMap.apply(this, args);
          };
        }
      },
    });
  })()` })
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false })
  await command('Page.navigate', { url: `http://127.0.0.1:${port}/` })
  await waitFor("document.querySelectorAll('.metric-card').length === 4 && document.querySelector('.leaflet-container')")
  await waitFor("document.querySelector('.brand-sidebar__status').textContent.includes('展示資料')")
  await waitFor("document.querySelector('.leaflet-heatmap-layer') && document.querySelector('.legend')")
  await delay(500)
  const desktopView = await assertDefaultMapView()
  assert.ok(await evaluate(`(() => {
    const zIndex = selector => Number(getComputedStyle(document.querySelector(selector)).zIndex);
    return zIndex('.leaflet-heatmap-layer') > zIndex('.leaflet-overlay-pane svg');
  })()`))
  assert.ok(await evaluate(`(() => {
    const canvas = document.querySelector('.leaflet-heatmap-layer');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return data.some((value, index) => index % 4 === 3 && value > 0);
  })()`))
  const countyPath = () => evaluate("document.querySelector('.leaflet-overlay-pane path').getAttribute('d')")
  const initialCountyPath = await countyPath()
  await evaluate("document.querySelector('.leaflet-control-zoom-in').click()")
  await waitFor(`!document.querySelector('.leaflet-zoom-anim') && document.querySelector('.leaflet-overlay-pane path').getAttribute('d') !== ${JSON.stringify(initialCountyPath)}`)
  await evaluate("document.querySelector('.map-reset').click()")
  await waitFor(`document.querySelector('.leaflet-overlay-pane path').getAttribute('d') === ${JSON.stringify(initialCountyPath)}`)
  const desktopReset = await assertDefaultMapView()
  assert.ok(Math.abs(desktopView.zoom - desktopReset.zoom) < 1e-8)
  assert.ok(Math.abs(desktopView.center.lat - desktopReset.center.lat) < 0.005, JSON.stringify({ desktopView, desktopReset }))
  assert.ok(Math.abs(desktopView.center.lng - desktopReset.center.lng) < 0.005, JSON.stringify({ desktopView, desktopReset }))
  await evaluate("document.querySelector('.leaflet-control-zoom-in').click(); document.querySelector('.map-reset').click()")
  await delay(500)
  const rapidReset = await assertDefaultMapView()
  assert.ok(Math.abs(desktopView.zoom - rapidReset.zoom) < 1e-8)
  assert.ok(Math.abs(desktopView.center.lat - rapidReset.center.lat) < 0.005)
  assert.ok(Math.abs(desktopView.center.lng - rapidReset.center.lng) < 0.005)
  await evaluate("document.querySelector('.leaflet-control-zoom-in').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))")
  await waitFor(`!document.querySelector('.leaflet-zoom-anim') && document.querySelector('.leaflet-overlay-pane path').getAttribute('d') !== ${JSON.stringify(initialCountyPath)}`)
  const dragPoint = await evaluate(`(() => {
    const element = document.querySelector('.leaflet-container');
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = element.getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
  })()`)
  const paneTransform = () => evaluate("document.querySelector('.leaflet-map-pane').style.transform")
  const initialPaneTransform = await paneTransform()
  await command('Input.dispatchMouseEvent', { type: 'mousePressed', ...dragPoint, button: 'left', buttons: 1, clickCount: 1 })
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dragPoint.x + 35, y: dragPoint.y + 40, buttons: 1 })
  await delay(100)
  await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dragPoint.x + 35, y: dragPoint.y + 40, button: 'left', clickCount: 1 })
  await waitFor(`document.querySelector('.leaflet-map-pane').style.transform !== ${JSON.stringify(initialPaneTransform)}`)
  await delay(100)
  await evaluate("document.querySelector('.map-reset').click(); window.scrollTo({ top: 0, behavior: 'instant' })")
  await waitFor(`document.querySelector('.leaflet-overlay-pane path').getAttribute('d') === ${JSON.stringify(initialCountyPath)}`)
  assert.match(await evaluate("document.querySelector('.legend').textContent"), /低高.*非風險等級/s)
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('dashboard.png')
  assert.equal(await evaluate("document.querySelector('#monthly-metrics-heading').textContent"), '本月巡查指標')
  assert.equal(await evaluate("document.querySelector('.dashboard__map-period').textContent"), '本月疑似房源熱點')
  await evaluate("document.querySelector('.execution-link').focus(); document.querySelector('.execution-link').click()")
  await waitFor("document.querySelector('.execution-dialog[open] tbody tr')")
  const runRows = await evaluate("[...document.querySelectorAll('.execution-dialog tbody tr')].map(row => row.cells[1].textContent)")
  assert.ok(runRows.every((time, index) => time.startsWith('2026/12/03') && (!index || runRows[index - 1] >= time)))
  assert.equal(await evaluate("document.querySelector('#execution-status').value"), '')
  await evaluate("const select = document.querySelector('#execution-status'); select.value = 'FAILED'; select.dispatchEvent(new Event('change')); select.form.requestSubmit()")
  await waitFor("document.querySelector('.execution-dialog').textContent.includes('查無紀錄')")
  await evaluate("document.querySelector('.execution-dialog .filter-actions button').click()")
  await waitFor("document.querySelector('.execution-dialog tbody tr') && document.querySelector('#execution-status').value === ''")
  await evaluate("document.querySelector('.dialog-close').click()")
  await waitFor("!document.querySelector('.execution-dialog').open && document.activeElement.matches('.execution-link')")
  assert.equal(await evaluate('window.location.pathname'), '/')
  await evaluate("[...document.querySelectorAll('.nav-link')].find(link => link.textContent.includes('房源巡查')).click()")
  await waitFor("document.querySelectorAll('.listing-card').length === 10")
  assert.ok((await evaluate("document.querySelector('.results-title').textContent")).includes('20 個房源'))
  const firstRow = await evaluate("[...document.querySelectorAll('.listing-card')].slice(0,5).map(card => Math.round(card.getBoundingClientRect().top))")
  assert.equal(new Set(firstRow).size, 1)
  assert.deepEqual(await evaluate(smallFonts), [])
  await evaluate("document.getElementById('inspection-keyword').value = 'OO精品旅宿'; document.getElementById('inspection-keyword').dispatchEvent(new Event('input', {bubbles:true})); document.querySelector('form').requestSubmit()")
  await waitFor("document.querySelectorAll('.listing-card').length === 1")
  await evaluate("document.querySelector('.filter-actions button').click()")
  await waitFor("document.querySelectorAll('.listing-card').length === 10")
  await evaluate("document.querySelector('.pagination button:last-child').click()")
  await waitFor("document.querySelector('.pagination span').textContent.includes('2 / 2')")
  const previous = await evaluate("document.querySelector('.listing-card h3').textContent")
  await evaluate("document.querySelector('[aria-label=\"列表檢視\"]').click()")
  await waitFor("document.querySelector('.listing-grid--list')")
  await evaluate("document.querySelector('[aria-label=\"卡片檢視\"]').click(); window.scrollTo({top:300, behavior:'instant'})")
  const originalY = await evaluate('window.scrollY')
  await evaluate("document.querySelector('.listing-card button').focus({ preventScroll: true }); document.querySelector('.listing-card button').click()")
  await waitFor("document.querySelector('dialog[open] .basic-info')")
  await waitFor("document.querySelector('.detail-panel').getAnimations().every(animation => animation.playState === 'finished')");
  assert.equal(await evaluate("document.querySelector('.property-summary h3').textContent"), previous)
  assert.deepEqual(await evaluate(smallFonts), [])
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelector('.risk-comparison')")
  await evaluate("document.getElementById('property-tab-basic').click()")
  await waitFor("document.querySelector('.basic-info')")
  await screenshot('detail.png')
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor("!document.querySelector('dialog').open")
  await waitFor("document.body.style.position !== 'fixed'");
  assert.equal(await evaluate('window.scrollY'), originalY)
  assert.ok((await evaluate("document.querySelector('.pagination span').textContent")).includes('2 / 2'))
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await waitFor('window.innerWidth === 390')
  assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
  assert.deepEqual(await evaluate(smallFonts), [])
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  await screenshot('mobile.png')
  await evaluate("document.querySelector('.risk-badge--unassessed').closest('article').querySelector('button').focus({preventScroll:true}); document.querySelector('.risk-badge--unassessed').closest('article').querySelector('button').click()")
  await waitFor("document.querySelector('dialog[open] .basic-info')")
  await waitFor("document.querySelector('.detail-panel').getAnimations().every(animation => animation.playState === 'finished')")
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelector('.risk-assessment__body h4')?.textContent === '未評估'")
  assert.ok(await evaluate("document.querySelector('.detail-panel').getBoundingClientRect().width <= window.innerWidth"))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('mobile-risk.png')
  await evaluate("document.querySelector('.close-button').click()")
  await waitFor("!document.querySelector('dialog').open && document.body.style.position !== 'fixed'")
  for (let visit = 0; visit < 2; visit++) {
    await evaluate("document.querySelector('.nav-link[href=\"/\"]').click()")
    await waitFor("document.querySelector('.leaflet-heatmap-layer') && document.querySelector('.legend')")
    assert.equal(await evaluate("document.querySelectorAll('.leaflet-heatmap-layer').length"), 1)
    assert.ok(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'))
    if (!visit) {
      const mobileView = await assertDefaultMapView()
      await evaluate("document.querySelector('.leaflet-control-zoom-in').click()")
      await waitFor('!document.querySelector(".leaflet-zoom-anim") && window.__testMap.getZoom() > ' + mobileView.zoom)
      await evaluate("document.querySelector('.map-reset').click()")
      const mobileReset = await assertDefaultMapView()
      assert.ok(Math.abs(mobileView.zoom - mobileReset.zoom) < 1e-8)
      assert.ok(Math.abs(mobileView.center.lat - mobileReset.center.lat) < 0.005)
      assert.ok(Math.abs(mobileView.center.lng - mobileReset.center.lng) < 0.005)
      await evaluate("document.querySelector('.map-card').scrollIntoView({ block: 'center', behavior: 'instant' })")
      await screenshot('gis-mobile.png')
    }
    await evaluate("document.querySelector('.nav-link[href=\"/inspections\"]').click()")
    await waitFor("document.querySelector('.listing-card') && !document.querySelector('.leaflet-heatmap-layer')")
  }
  await command('Emulation.setDeviceMetricsOverride', { width: 320, height: 700, deviceScaleFactor: 1, mobile: true })
  await evaluate("document.querySelector('.nav-link[href=\"/\"]').click()")
  await waitFor("document.querySelector('.leaflet-heatmap-layer') && document.querySelector('.legend')")
  await assertDefaultMapView()
  console.log('PASS: 首頁載入、桌面五卡、查詢/重設/分頁/檢視切換、對應詳情、Tab往返、Esc、捲動/頁碼保留、手機無橫向溢出及可見文字至少12px；無JS執行錯誤')
  console.log(`SCREENSHOTS: ${temporary}`)
} catch (error) {
  console.error(serverOutput)
  throw error
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    try { await command('Browser.close') } catch {}
    socket.close()
  }
  browser?.kill()
  server?.kill()
  // 保留截圖供本次目視檢查；僅在系統暫存目錄，不進入專案。
}

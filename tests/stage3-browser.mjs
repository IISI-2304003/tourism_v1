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
  const field = label => evaluate(`[...document.querySelectorAll('.basic-info__row')].find(row => row.querySelector('dt').textContent === ${JSON.stringify(label)}).querySelector('dd').textContent.trim()`)
  const firstDiscovery = await field('首次發現時間')
  assert.equal(firstDiscovery, '2026/12/03 09:00')
  assert.equal(await field('房間數'), '3 間')
  assert.equal(await field('價格'), 'NT$2,800～6,800 ／ 晚')
  assert.match(await evaluate("document.querySelector('.acquisition').textContent"), /地址已取得.*刊登者尚未擷取/s)
  await evaluate(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copiedCoordinates = text } } })
    document.querySelector('.coordinates__copy').click()`)
  await waitFor("document.querySelector('.coordinates__message').textContent.includes('已複製')")
  assert.equal(await evaluate('window.__copiedCoordinates'), '25.05235, 121.52246')
  await evaluate(`navigator.clipboard.writeText = async () => { throw new Error('Clipboard denied') }
    document.querySelector('.coordinates__copy').click()`)
  await waitFor("document.querySelector('.coordinates__message').textContent.includes('無法複製')")
  await evaluate("delete navigator.clipboard")
  const summary = await evaluate("({name:document.querySelector('.property-summary h3').textContent,risk:document.querySelector('.property-overall-risk').textContent,date:document.querySelector('.property-inspected').textContent})")
  const firstImage = await evaluate("document.querySelector('.property-gallery img').src")
  await evaluate("document.querySelector('.gallery-dots button:nth-child(2)').click()")
  assert.notEqual(await evaluate("document.querySelector('.property-gallery img').src"), firstImage)
  await selectSource('publication-1-2')
  assert.deepEqual(await evaluate("({name:document.querySelector('.property-summary h3').textContent,risk:document.querySelector('.property-overall-risk').textContent,date:document.querySelector('.property-inspected').textContent})"), summary)
  assert.equal(await field('房源名稱'), 'OO精品旅宿（Airbnb示範刊登）')
  assert.equal(await field('刊登者／房東'), '示範刊登者')
  assert.equal(await field('樓層／戶別'), '3 樓')
  for (const label of ['地址', '聯絡電話', '房間數', '地理座標']) assert.equal(await field(label), '未提供')
  assert.equal(await field('價格'), 'NT$3,000～5,500')
  assert.equal(await field('首次發現時間'), firstDiscovery)
  assert.match(await evaluate("document.querySelector('.acquisition').textContent"), /地址未取得.*聯絡電話尚未擷取.*刊登者已取得/s)
  assert.equal(await evaluate("document.querySelector('.coordinates__copy')"), null)
  assert.ok(await evaluate("document.querySelector('button.source-button').disabled"))
  await selectSource('publication-1-1')
  assert.ok((await evaluate("document.querySelector('a.source-button').href")).includes('example.com/?mock=publication-1-1'))
  assert.equal(await evaluate("document.querySelector('a.source-button').target"), '_blank')
  assert.equal(await evaluate("document.querySelector('.basic-info-notice').textContent"), '以上資訊為巡查取得之資料，實際營業地址、位置及經營者仍須進一步查證。')
  await screenshot('basic.png')
  await evaluate("document.getElementById('property-tab-risk').click()")
  await waitFor("document.querySelector('.source-assessment')")
  assert.ok((await evaluate("document.querySelector('.source-risk').textContent")).includes('低風險'))
  const fieldResults = () => evaluate("[...document.querySelectorAll('.comparison-row')].map(row => [row.querySelector('.comparison-value').textContent, row.querySelector('.status-badge').textContent.trim()])")
  const bookingResults = await fieldResults()
  assert.equal(bookingResults.length, 3)
  assert.match(bookingResults[1][0], /中正路 12 號$/)
  assert.deepEqual(bookingResults.map(([, status]) => status), ['相符', '相符', '無法比對'])
  const candidates = await evaluate("[...document.querySelectorAll('.candidate-card')].map(card => card.textContent)")
  assert.equal(candidates.length, 2)
  for (const value of ['OO精品旅宿', '模擬登記字號 publication-1-2', '中正路 12 號', '未提供']) {
    assert.ok(candidates[0].includes(value), value)
  }
  for (const value of ['示範和風旅館', '模擬登記字號 publication-1-1', '中正路 14 號', bookingResults[2][0]]) {
    assert.ok(candidates[1].includes(value), value)
  }
  assert.equal(await evaluate("document.querySelector('a.candidate-action').target"), '_blank')
  await selectSource('publication-1-2')
  assert.ok((await evaluate("document.querySelector('.source-risk').textContent")).includes('中風險'))
  assert.equal(await evaluate("document.querySelector('.risk-assessment__body h4').textContent"), '中風險')
  assert.equal(await evaluate("document.querySelectorAll('.comparison-row .status-badge--unavailable').length"), 2)
  assert.match(await evaluate("document.querySelector('.current-reason').textContent"), /未提供地址與電話/)
  assert.deepEqual((await fieldResults()).slice(1), [['未提供', '無法比對'], ['未提供', '無法比對']])
  assert.equal(await evaluate("document.querySelector('.comparison-row .status-badge--partial').textContent"), '部分相似')
  assert.ok(await evaluate("document.querySelector('button.candidate-action').disabled"))
  assert.match(await evaluate("document.querySelector('.comparison-time').textContent"), /2026\/12\/03 09:45/)
  assert.ok((await evaluate("document.querySelector('.source-assessment').textContent")).includes('Airbnb'))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('risk.png')
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 6")
  assert.equal(await evaluate("document.getElementById('history-platform').value"), '')
  const historyText = id => evaluate(`document.querySelector('[data-record-id="${id}"]').textContent`)
  assert.match(await historyText('inspection-1-1-3'), /刊登中.*NT\$2,800～6,800 ／ 晚.*價格異動.*資料異動/s)
  assert.match(await historyText('inspection-1-1-2'), /NT\$2,600～6,500 ／ 晚.*無異動/s)
  assert.match(await historyText('inspection-1-1-1'), /首次發現/)
  assert.match(await historyText('inspection-1-2-2'), /已下架.*刊登狀態異動/s)
  assert.match(await historyText('inspection-1-2-1'), /NT\$3,000～5,500\s*無法比較/)
  await screenshot('history-all.png')
  await selectSource('publication-1-1')
  assert.equal(await evaluate("document.querySelectorAll('.history-record').length"), 6)
  await setHistoryPlatform('Airbnb')
  await waitFor("document.querySelectorAll('.history-record').length === 3")
  assert.equal(await evaluate("document.querySelectorAll('.record-latest,.record-change--first').length"), 0)
  await evaluate("document.getElementById('history-changes').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 2")
  assert.equal(await evaluate("document.querySelector('.history-record').dataset.recordId"), 'inspection-1-2-3')
  await evaluate("document.getElementById('property-tab-basic').click()")
  assert.equal(await evaluate("document.querySelectorAll('.basic-info dd')[1].textContent"), 'Booking.com')
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelectorAll('.history-record').length === 2")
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
  await evaluate("document.getElementById('property-tab-basic').click()")
  await waitFor("document.querySelector('.basic-info .acquisition')")
  assert.ok(await evaluate("document.querySelector('.basic-info').scrollWidth <= document.querySelector('.basic-info').clientWidth"))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('mobile-basic.png')
  await evaluate("document.getElementById('property-tab-risk').click()")
  assert.ok(await evaluate("document.querySelector('.risk-comparison').scrollWidth <= document.querySelector('.risk-comparison').clientWidth"))
  await evaluate("document.querySelector('.risk-comparison').scrollIntoView({ block: 'start' })")
  await screenshot('mobile-risk.png')
  await evaluate("document.getElementById('property-tab-history').click()")
  await waitFor("document.querySelector('.history-list')")
  await evaluate("document.querySelector('.history-heading').scrollIntoView({block:'start'})")
  assert.ok(await evaluate("document.querySelector('.history-list').scrollWidth <= document.querySelector('.history-list').clientWidth"))
  await screenshot('mobile-history.png')
  await openRecord('inspection-1-1-2')
  await waitFor("document.querySelector('.historical-screenshot')?.naturalWidth > 0")
  assert.ok(await evaluate("document.querySelector('.evidence-panel').getBoundingClientRect().width <= innerWidth"))
  assert.ok(await evaluate("document.querySelector('.evidence-body').scrollWidth <= document.querySelector('.evidence-body').clientWidth"))
  assert.deepEqual(await evaluate(smallFonts), [])
  await screenshot('mobile-evidence.png')
  await closeEvidence()
  for (const width of [320, 390, 520, 768, 769, 1024, 1440, 1700, 1920, 2560]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
    await waitFor(`document.querySelector('.detail-overlay').style.getPropertyValue('--detail-viewport-width') === '${width}px'`)
    await evaluate("document.getElementById('property-tab-basic').click()")
    const dimensions = await evaluate(`(() => {
      const panel = document.querySelector('.detail-panel').getBoundingClientRect()
      const photo = document.querySelector('.property-gallery').getBoundingClientRect()
      const probe = document.createElement('div')
      probe.style.cssText = 'position:fixed;width:100vw'
      document.body.append(probe)
      const cssViewport = probe.getBoundingClientRect().width
      probe.remove()
      return { panel: panel.width, photo: photo.width, ratio: photo.width / photo.height, cssViewport }
    })()`)
    const expectedWidth = width <= 768 ? width : Math.min(800, Math.max(680, dimensions.cssViewport * 0.42))
    assert.ok(Math.abs(dimensions.panel - expectedWidth) < 1, `${width}: drawer ${JSON.stringify(dimensions)} != ${expectedWidth}`)
    assert.ok(dimensions.photo >= 220 && dimensions.photo <= 240, `${width}: photo ${dimensions.photo}`)
    assert.ok(Math.abs(dimensions.ratio - 1.5) < 0.01, `${width}: photo ratio ${dimensions.ratio}`)
    if (width === 320) {
      assert.ok(await evaluate("new Set([...document.querySelectorAll('.acquisition li')].map(item => item.offsetTop)).size > 1"), '資料取得概況應於空間不足時換行')
    }
    const noOverflow = async selector => {
      const failures = await evaluate(`(() => {
        const root = document.querySelector(${JSON.stringify(selector)})
        return [root, ...root.querySelectorAll('*')].filter(el => {
          if (el.closest('.sr-only') || !el.getClientRects().length) return false
          const style = getComputedStyle(el)
          return style.overflowX !== 'hidden' && style.overflowX !== 'clip' && el.scrollWidth > el.clientWidth + 1
        }).map(el => ({ tag: el.tagName, class: el.className, width: el.clientWidth, scroll: el.scrollWidth }))
      })()`)
      assert.deepEqual(failures, [], `${width}: ${selector} overflow ${JSON.stringify(failures)}`)
    }
    await noOverflow('.detail-panel__content')
    await evaluate("document.getElementById('property-tab-risk').click()")
    await noOverflow('.detail-panel__content')
    await evaluate("document.getElementById('property-tab-history').click()")
    await waitFor("document.querySelector('[data-record-id=\"inspection-1-1-2\"]')")
    await noOverflow('.detail-panel__content')
    await openRecord('inspection-1-1-2')
    await noOverflow('.evidence-body')
    await closeEvidence()
  }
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
  const listBounds = await evaluate("JSON.stringify([...document.querySelectorAll('.listing-card')].map(item => { const r = item.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }))")
  await evaluate("document.querySelector('.listing-card button').focus({preventScroll:true}); document.querySelector('.listing-card button').click()")
  await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
  await waitFor("document.querySelector('.detail-panel').getAnimations().every(animation=>animation.playState==='finished')")
  assert.equal(await evaluate("JSON.stringify([...document.querySelectorAll('.listing-card')].map(item => { const r = item.getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }))"), listBounds)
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
  for (const [id, level, message] of [
    ['listing-4', '低風險', null],
    ['listing-5', '高風險', '查無可能對應之合法旅宿'],
    ['listing-21', '未評估', '合法旅宿名單資料取得異常'],
  ]) {
    await command('Page.navigate', { url: `http://127.0.0.1:${port}/inspections?propertyId=${id}` })
    await waitFor("document.querySelector('.detail-overlay[open] .basic-info')")
    await evaluate("document.getElementById('property-tab-risk').click()")
    await waitFor("document.querySelector('.source-risk')")
    assert.equal(await evaluate("document.querySelector('.source-risk').textContent"), level)
    if (message) assert.equal(await evaluate("document.querySelector('.risk-comparison .empty-state').textContent"), message)
    if (id === 'listing-21') assert.match(await evaluate("document.querySelector('.risk-comparison').textContent"), /上次有效評估：低風險（2026\/08\/01 10:00）/)
    if (id === 'listing-5') {
      await evaluate("document.getElementById('property-tab-history').click()")
      await waitFor("document.querySelectorAll('.history-record').length === 4")
      assert.match(await historyText('inspection-5-1-4'), /無法取得.*未提供.*無法比較/s)
      assert.equal(await evaluate("document.querySelector('[data-record-id=\"inspection-5-1-3\"] .record-latest').textContent"), '最新')
      await openRecord('inspection-5-1-4')
      assert.equal(await evaluate("document.querySelector('.capture-result').textContent"), '擷取失敗')
      assert.ok(await evaluate("[...document.querySelectorAll('.download-button')].every(button => button.disabled)"))
      await closeEvidence()
    }
  }
  assert.equal(runtimeErrors.length, 0, JSON.stringify(runtimeErrors))
  console.log('PASS: 基本資訊、四種風險與比對結果、候選與名單異常、桌面與行動版、巡查紀錄及存證回歸')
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createInspectionsService } from '../src/services/inspectionsService.js'
import { createEvidenceService } from '../src/services/evidenceService.js'
import { inspectionsMock } from '../src/mocks/inspectionQueries.js'
import { fileAvailability, safeWebUrl, evidenceFileUrl } from '../src/features/inspections/evidence.js'
import { inspectionRecords } from '../src/mocks/inspections.js'
const inspections = createInspectionsService()
const recordId = 'inspection-1-1-2'

test('來源刊登資料及風險獨立；整體房源ID、名稱、整體風險不變', async () => {
  const detail = await inspections.detail('listing-1')
  assert.equal(detail.risk, 'high')
  assert.equal(detail.riskComparison.level, 'high')
  assert.equal(detail.publications[0].platform, 'Booking.com')
  assert.equal(detail.publications[1].platform, 'Airbnb')
  assert.equal(detail.publications[1].riskComparison.level, 'medium')
  assert.equal(detail.publications[1].riskComparison.assessedAt, detail.publications[1].assessedAt)
  assert.equal(detail.publications[1].phone, null)
  assert.equal(detail.publications[1].address, null)
  assert.notEqual(detail.publications[0].price, detail.publications[1].price)
  assert.notDeepEqual(detail.publications[0].images, detail.publications[1].images)
  assert.ok(detail.publications[1].riskComparison.comparisons.some(row => row.status === 'pending'))
  assert.ok(detail.publications[1].riskComparison.candidates[0].matchBasis)
  detail.publications[1].riskComparison.level = 'low'
  assert.equal((await inspections.detail('listing-1')).risk, 'high')
  assert.equal((await inspections.detail('listing-1')).publications[1].riskComparison.level, 'medium')
})
test('缺少刊登比對時，保留整併評估與代表刊登的比對資料', async () => {
  const detail = await inspections.detail('listing-13')
  assert.equal(detail.riskComparison.level, 'medium')
  assert.equal(detail.publications[0].riskComparison.sourceListingId, detail.representativeListingId)
  assert.equal(detail.publications[1].riskComparison, null)
})

test('巡查篩選只讀Mock標籤，最新/首次不改派至篩選後第一筆', async () => {
  const all = await inspections.history({ propertyId: 'listing-1' })
  assert.equal(all.total, 6)
  assert.ok(all.items.every((item, index, list) => !index || item.capturedAt <= list[index - 1].capturedAt))
  const secondary = await inspections.history({ propertyId: 'listing-1', platform: 'Airbnb' })
  assert.equal(secondary.total, 3)
  assert.ok(secondary.items.every(item => item.platform === 'Airbnb' && !item.isLatest && !item.isFirstDiscovery))
  const changed = await inspections.history({ propertyId: 'listing-1', platform: 'Booking.com', changesOnly: true })
  assert.equal(changed.total, 1)
  assert.equal(changed.items[0].changeLabel, '價格異動')
  assert.ok(changed.items.every(item => item.isChanged && !['first', 'unchanged', 'not_comparable'].includes(item.changeStatus)))
  assert.equal((await inspections.history({ propertyId: 'listing-2', changesOnly: true })).total, 0)
})
test('所有巡查紀錄依當次ID取得對應存證，時間與平台不得替代', async () => {
  for (const record of inspectionRecords) {
    const evidence = await inspections.evidenceForRecord(record.id)
    assert.equal(evidence.inspectionRecordId, record.id)
    assert.equal(evidence.propertyId, record.propertyId)
    assert.equal(evidence.listingId, record.listingId)
    assert.equal(evidence.capturedAt, record.capturedAt)
    assert.deepEqual(evidence.snapshot, record.snapshot)
    assert.equal(evidence.isMock, true)
  }
  await assert.rejects(inspections.evidenceForRecord('missing'))
  await assert.rejects(inspections.evidenceForRecord('evidence-inspection-1-1-2'))
})
test('測試PNG/HTML只綁定一筆紀錄；HTML靜態、不含script', async () => {
  const available = await inspections.evidenceForRecord(recordId)
  assert.equal(available.files.screenshot.canDownload, true)
  assert.equal(available.files.html.canDownload, true)
  const next = await inspections.evidenceForRecord('inspection-1-1-3')
  assert.equal(next.files.html.available, false)
  const png = await readFile('public/mock-evidence/inspection-1-1-2.png')
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
  const html = await readFile('public/mock-evidence/inspection-1-1-2.html', 'utf8')
  assert.ok(html.includes('MOCK 測試用途'))
  assert.ok(html.includes(recordId))
  assert.ok(html.includes('2026/12/03 09:30'))
  assert.ok(!/<script|<iframe|<button/i.test(html))
})
test('下載為正確檔案Blob，包含中斷signal，且不將HTML當頁面執行', async () => {
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    return new Response(await readFile(`public${new URL(url).pathname}`), { headers: { 'content-type': url.endsWith('.png') ? 'image/png' : 'text/html' } })
  }
  const evidence = createEvidenceService({ fetcher, origin: 'http://mock.test' })
  const controller = new AbortController()
  const image = await evidence.download(recordId, 'screenshot', { signal: controller.signal })
  assert.equal(image.fileName, 'MOCK-inspection-1-1-2.png')
  assert.equal(image.blob.type, 'image/png')
  const html = await evidence.download(recordId, 'html')
  assert.ok((await html.blob.text()).includes('MOCK 測試用途'))
  assert.equal(calls[0].options.signal, controller.signal)
  assert.equal(calls[0].options.credentials, 'same-origin')
  assert.equal(calls[1].url, 'http://mock.test/mock-evidence/inspection-1-1-2.html')
})
test('缺件不發下載請求；未知類型、403、404、空檔與錯誤格式明確回報', async () => {
  let calls = 0
  const missing = createEvidenceService({ fetcher: () => { calls++; throw new Error('不應呼叫') } })
  await assert.rejects(missing.download('inspection-1-1-3', 'html'), /未附/)
  await assert.rejects(missing.download(recordId, 'json'), /不支援/)
  assert.equal(calls, 0)
  for (const [status, message] of [[403, /權限/], [404, /不存在/], [500, /下載失敗/]]) {
    const service = createEvidenceService({ fetcher: async () => new Response('', { status }) })
    await assert.rejects(service.download(recordId, 'html'), message)
  }
  await assert.rejects(createEvidenceService({ fetcher: async () => new Response('') }).download(recordId, 'html'), /為空/)
  await assert.rejects(createEvidenceService({ fetcher: async () => new Response('<html>error</html>', { headers: { 'content-type': 'text/html' } }) }).download(recordId, 'screenshot'), /格式不正確/)
  await assert.rejects(createEvidenceService({ fetcher: async () => { throw new TypeError('offline') } }).download(recordId, 'html'), /下載失敗/)
})
test('回傳紀錄不一致或無下載權限時停止，不抓其他紀錄檔案', async () => {
  const original = inspectionsMock.evidenceForRecord
  const fixture = await original(recordId)
  try {
    inspectionsMock.evidenceForRecord = async () => ({ ...fixture, inspectionRecordId: 'other' })
    await assert.rejects(createEvidenceService().getForRecord(recordId), /不一致/)
    await assert.rejects(createEvidenceService().download(recordId, 'html'), /不一致/)
    inspectionsMock.evidenceForRecord = async () => ({ ...fixture, files: { html: { ...fixture.files.html, canDownload: false, missingReason: null } } })
    await assert.rejects(createEvidenceService().download(recordId, 'html'), /權限/)
  } finally { inspectionsMock.evidenceForRecord = original }
})
test('來源與檔案網址驗證；缺件及無權限原因分開顯示', () => {
  assert.equal(safeWebUrl('javascript:alert(1)'), '')
  assert.equal(safeWebUrl('https://user:secret@example.com'), '')
  assert.equal(evidenceFileUrl('/mock-evidence/a.html', 'http://mock.test'), 'http://mock.test/mock-evidence/a.html')
  assert.equal(fileAvailability({ available: true, canDownload: true, url: 'javascript:x' }).downloadable, false)
  assert.match(fileAvailability({ available: false, missingReason: '檔案遺失' }).reason, /遺失/)
  assert.match(fileAvailability({ available: true, canDownload: false, url: '/a.html' }).reason, /權限/)
})

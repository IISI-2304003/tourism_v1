import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createInspectionsService } from '../src/services/inspectionsService.js'
import { createEvidenceService } from '../src/services/evidenceService.js'
import { inspectionsMock } from '../src/mocks/inspectionQueries.js'
import { platformListings } from '../src/mocks/inspectionDataset.js'
import { createMockRegistry } from '../src/mocks/inspectionRisk.js'
import { fileAvailability, safeWebUrl, evidenceFileUrl } from '../src/features/inspections/evidence.js'
import { inspectionRecords } from '../src/mocks/inspections.js'
const inspections = createInspectionsService()
const recordId = 'inspection-1-1-2'

test('來源刊登資料及風險獨立；整體房源ID、名稱、整體風險不變', async () => {
  const detail = await inspections.detail('listing-1')
  assert.equal(detail.risk, 'medium')
  assert.equal(detail.riskComparison.level, 'medium')
  assert.equal(detail.publications[0].platform, 'Booking.com')
  assert.equal(detail.publications[0].risk, 'low')
  assert.equal(detail.publications[1].platform, 'Airbnb')
  assert.equal(detail.publications[1].riskComparison.level, 'medium')
  assert.equal(detail.publications[1].riskComparison.assessedAt, detail.publications[1].assessedAt)
  assert.equal(detail.publications[1].phone, null)
  assert.equal(detail.publications[1].address, null)
  assert.notEqual(detail.publications[0].price, detail.publications[1].price)
  assert.notDeepEqual(detail.publications[0].images, detail.publications[1].images)
  assert.deepEqual(detail.publications[1].riskComparison.comparisons.map(row => row.status), ['partial', 'unavailable', 'unavailable'])
  assert.equal(detail.publications[1].riskComparison.candidates[0].comparisons[0].status, 'partial')
  detail.publications[1].riskComparison.level = 'low'
  assert.equal((await inspections.detail('listing-1')).risk, 'medium')
  assert.equal((await inspections.detail('listing-1')).publications[1].riskComparison.level, 'medium')
})
test('各來源獨立呈現其比對結果', async () => {
  const detail = await inspections.detail('listing-13')
  assert.equal(detail.riskComparison.level, 'medium')
  assert.equal(detail.publications[0].riskComparison.sourceListingId, detail.representativeListingId)
  assert.equal(detail.publications[1].riskComparison.sourceListingId, detail.publications[1].id)
})

test('20 個房源與 24 筆刊登的同版名單、比對結果及整併風險一致', async () => {
  const { items } = await inspections.query({ pageSize: 100 })
  const registry = createMockRegistry(platformListings)
  const order = ['high', 'medium', 'unassessed', 'low']
  const rules = new Set()
  const contains = (a, b) => Boolean(a && b && (a.includes(b) || b.includes(a)))
  const equals = (a, b) => Boolean(a && b && a === b)
  let publicationCount = 0
  assert.equal(items.length, 20)
  for (const item of items) {
    const detail = await inspections.detail(item.id)
    const overall = order.find(level => detail.publications.some(publication => publication.risk === level))
    assert.equal(item.risk, overall, item.id)
    assert.equal(detail.risk, overall, item.id)
    assert.equal(detail.riskComparison.level, overall, item.id)
    for (const publication of detail.publications) {
      publicationCount++
      const { candidates, ruleId, level, registryStatus, comparisons, summary, matchedCandidateId } = publication.riskComparison
      rules.add(ruleId)
      assert.equal(level, publication.risk, publication.id)
      assert.equal(summary, publication.riskReason, publication.id)
      assert.equal(publication.riskComparison.sourceListingId, publication.id)
      assert.equal(publication.riskComparison.sourcePlatform, publication.platform)
      assert.deepEqual(comparisons.map(row => row.sourceValue), [publication.name, publication.address, publication.phone])
      const eligible = registryStatus === 'available' ? [...registry].filter(([, entry]) =>
        entry.city === publication.city && (contains(entry.name, publication.name) ||
          equals(entry.address, publication.address) || equals(entry.phone, publication.phone)),
      ) : []
      assert.deepEqual(candidates.map(candidate => candidate.id).sort(), eligible.map(([id]) => `${id}-candidate-1`).sort(), publication.id)
      for (const [id, entry] of eligible) {
        const candidate = candidates.find(candidate => candidate.id === `${id}-candidate-1`)
        assert.equal(candidate.registrationNumber, `模擬登記字號 ${id}`)
        for (const key of ['city', 'name', 'address', 'phone']) assert.equal(candidate[key], entry[key])
        for (const row of candidate.comparisons) {
          const original = publication[row.key]
          const target = entry[row.key]
          const expected = !original || !target ? 'unavailable'
            : equals(original, target) ? 'match'
              : row.key !== 'phone' && contains(original, target) ? 'partial' : 'mismatch'
          assert.equal(row.status, expected, `${publication.id}/${id}/${row.key}`)
        }
      }
      const selected = candidates.find(candidate => candidate.id === matchedCandidateId)
      if (matchedCandidateId) assert.ok(selected)
      assert.deepEqual(comparisons.map(({ key, status }) => ({ key, status })), selected?.comparisons ??
        ['name', 'address', 'phone'].map(key => ({ key, status: 'unavailable' })))
      const statuses = comparisons.map(row => row.status)
      if (ruleId === 'R01') {
        assert.equal(registryStatus, 'unavailable')
        assert.equal(publication.riskComparison.comparisonStatus, 'error')
        assert.ok(new Date(publication.riskComparison.previousAssessment.assessedAt) < new Date(publication.assessedAt))
        assert.equal(level, 'unassessed')
        assert.equal(candidates.length, 0)
      } else {
        assert.equal(registryStatus, 'available')
        assert.equal(publication.riskComparison.comparisonStatus, 'completed')
        if (ruleId === 'R02') {
          assert.equal(level, 'low')
          assert.deepEqual(statuses, ['match', 'match', 'unavailable'])
          assert.deepEqual(candidates.filter(candidate => candidate.comparisons[0].status === 'match' && candidate.comparisons[1].status === 'match').map(candidate => candidate.id), [matchedCandidateId])
        } else if (ruleId === 'R03') {
          assert.equal(level, 'high')
          assert.ok(publication.name && publication.address?.endsWith('號'))
          assert.equal(candidates.length, 0)
        } else {
          assert.equal(ruleId, 'R05')
          assert.equal(level, 'medium')
          assert.ok(candidates.every(candidate => candidate.comparisons.some(row => row.status === 'partial')))
        }
      }
    }
  }
  assert.equal(publicationCount, 24)
  assert.deepEqual([...rules].sort(), ['R01', 'R02', 'R03', 'R05'])
  const corrected = await inspections.detail('listing-10')
  assert.deepEqual(corrected.publications.map(item => item.risk), ['medium', 'medium'])
  assert.equal(corrected.risk, 'medium')
})

test('基本資訊契約區分刊登座標、取得狀態及房源首次發現', async () => {
  const detail = await inspections.detail('listing-1')
  const [booking, airbnb] = detail.publications
  assert.notDeepEqual(booking.publicationCoordinates, detail.coordinates)
  assert.equal(airbnb.publicationCoordinates, undefined)
  assert.equal(booking.acquisition.host, 'not_attempted')
  assert.equal(airbnb.acquisition.address, 'not_obtained')
  assert.equal(airbnb.acquisition.host, 'obtained')
  assert.equal(booking.priceUnit, '晚')
  assert.equal(airbnb.priceUnit, undefined)
  assert.equal(detail.firstDiscoveredAt, booking.firstDiscoveredAt)
  assert.notEqual(detail.firstDiscoveredAt, airbnb.firstDiscoveredAt)
  booking.acquisition.host = 'obtained'
  assert.equal((await inspections.detail('listing-1')).publications[0].acquisition.host, 'not_attempted')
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
  assert.deepEqual(changed.items[0].changeKinds, ['price', 'data'])
  assert.equal((await inspections.history({ propertyId: 'listing-2', changesOnly: true })).total, 0)
})
test('巡查狀態、同刊登歷史價格、多項異動與失敗存證一致', async () => {
  const { items } = await inspections.history({ propertyId: 'listing-1' })
  const byId = id => items.find(item => item.id === id)
  const previous = byId('inspection-1-1-2')
  const latest = byId('inspection-1-1-3')
  assert.equal(latest.listingId, previous.listingId)
  assert.equal(latest.snapshot.mockStayKey, previous.snapshot.mockStayKey)
  assert.equal(previous.snapshot.price, 'NT$2,600～6,500')
  assert.equal(latest.snapshot.price, 'NT$2,800～6,800')
  assert.equal(previous.snapshot.priceUnit, '晚')
  assert.equal(latest.snapshot.priceUnit, previous.snapshot.priceUnit)
  assert.notEqual(latest.snapshot.phone, previous.snapshot.phone)
  assert.deepEqual(previous.changeKinds, ['unchanged'])
  assert.deepEqual(byId('inspection-1-1-1').changeKinds, ['first'])
  assert.deepEqual(byId('inspection-1-2-1').changeKinds, ['not_comparable'])
  const removed = byId('inspection-1-2-2')
  assert.equal(removed.listingStatus, 'removed')
  assert.deepEqual(removed.changeKinds, ['listing_status'])
  assert.equal(removed.snapshot.price, null)
  assert.equal(byId('inspection-1-2-3').listingStatus, 'listed')
  assert.deepEqual(byId('inspection-1-2-3').changeKinds, ['listing_status'])
  const { items: [failed, latestSuccess] } = await inspections.history({ propertyId: 'listing-5' })
  assert.equal(failed.listingStatus, 'unavailable')
  assert.equal(failed.captureStatus, 'FAILED')
  assert.equal(failed.isLatest, false)
  assert.equal(latestSuccess.isLatest, true)
  assert.equal(failed.snapshot.price, null)
  assert.deepEqual(failed.changeKinds, ['not_comparable'])
  assert.equal((await inspections.history({ propertyId: 'listing-5', changesOnly: true })).total, 0)
  const evidence = await inspections.evidenceForRecord(failed.id)
  assert.equal(evidence.captureStatus, failed.captureStatus)
  assert.deepEqual(evidence.snapshot, failed.snapshot)
  assert.ok(Object.values(evidence.files).every(file => !file.available && !file.canDownload))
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

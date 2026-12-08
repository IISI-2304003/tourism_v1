import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { listings, platformListings, inspectionRecords, evidences, runs } from '../src/mocks/inspections.js'
import { MOCK_AS_OF } from '../src/mocks/referenceData.js'
import { getTaiwanPeriods, taiwanDate } from '../src/utils/dateTime.js'
import { createInspectionsService } from '../src/services/inspectionsService.js'
import { getDashboardData, getExecutionRuns, normalizeDashboardHotspots } from '../src/services/dashboardService.js'
import { createStatisticsService } from '../src/services/statisticsService.js'
import { getExecutionRunsMock } from '../src/mocks/inspectionQueries.js'
const inspections = createInspectionsService()
const statistics = createStatisticsService()
const successful = inspectionRecords.filter(record => record.captureStatus === 'SUCCESS')
const periods = getTaiwanPeriods(MOCK_AS_OF)
const isIn = (value, period) => taiwanDate(value) >= period.startDate && taiwanDate(value) <= period.endDate

test('固定臺灣快照：含今天前29日、近6個月及跨年邊界', () => {
  assert.equal(periods.today, '2026-12-03')
  assert.deepEqual(periods.recent, { startDate: '2026-11-04', endDate: '2026-12-03' })
  assert.deepEqual(periods.sixMonths, { startDate: '2026-07-01', endDate: '2026-12-03' })
  assert.equal(taiwanDate('2026-12-02T16:00:00Z'), '2026-12-03')
  assert.equal(getTaiwanPeriods('2026-01-01T12:00:00+08:00').sixMonths.startDate, '2025-08-01')
})
test('展示範圍內房源ID保留，刊登、紀錄、Run與存證外鍵正確', () => {
  assert.equal(listings.length, 20)
  assert.equal(new Set(listings.map(item => item.id)).size, listings.length)
  assert.ok(platformListings.length > listings.length)
  assert.ok(inspectionRecords.length > platformListings.length)
  assert.equal(listings[0].id, 'listing-1')
  for (const property of listings) {
    const publications = platformListings.filter(item => item.propertyId === property.id)
    assert.deepEqual(publications.map(item => item.id), property.listingIds)
    assert.ok(property.listingIds.includes(property.representativeListingId))
    const records = successful.filter(item => item.propertyId === property.id)
    assert.equal(Math.min(...records.map(item => +new Date(item.capturedAt))), +new Date(property.firstDiscoveredAt))
    assert.equal(Math.max(...records.map(item => +new Date(item.capturedAt))), +new Date(property.inspectedAt))
  }
  for (const record of inspectionRecords) {
    const publication = platformListings.find(item => item.id === record.listingId)
    const run = runs.find(item => item.id === record.runId)
    const evidence = evidences.find(item => item.id === record.evidenceId)
    assert.equal(publication.propertyId, record.propertyId)
    assert.equal(run.platformId, publication.platformId)
    assert.ok(+new Date(record.capturedAt) >= +new Date(run.startedAt))
    assert.ok(+new Date(record.capturedAt) <= +new Date(run.endedAt))
    assert.equal(evidence.inspectionRecordId, record.id)
    assert.equal(evidence.capturedAt, record.capturedAt)
    assert.deepEqual(evidence.snapshot, record.snapshot)
    assert.ok(+new Date(record.capturedAt) <= +new Date(MOCK_AS_OF))
  }
})
test('三頁計數一致：刊登去重、巡查紀錄分開、風險母數含未評估', async () => {
  const dashboard = await getDashboardData()
  const stats = await statistics.query(periods.month)
  const list = await inspections.query({ pageSize: 100, ...periods.month })
  const monthRecords = successful.filter(item => isIn(item.capturedAt, periods.month))
  assert.equal(dashboard.metrics[0].value, new Set(monthRecords.map(item => item.listingId)).size)
  assert.equal(stats.metrics.inspectionRecords, monthRecords.length)
  assert.notEqual(dashboard.metrics[0].value, stats.metrics.inspectionRecords)
  assert.equal(stats.denominators.properties, list.total)
  assert.equal(stats.riskDistribution.reduce((sum, item) => sum + item.count, 0), list.total)
  assert.equal(stats.metrics.suspected, stats.riskDistribution.filter(item => ['high', 'medium'].includes(item.level)).reduce((sum, item) => sum + item.count, 0))
  assert.equal(stats.metrics.suspected, dashboard.metrics[1].value)
  assert.equal(stats.cityRanking.reduce((sum, item) => sum + item.count, 0), stats.metrics.suspected)
  assert.equal(stats.platformStats.reduce((sum, item) => sum + item.count, 0), stats.denominators.publications)
  assert.ok(stats.riskDistribution.some(item => item.level === 'unassessed' && item.count > 0))
})
test('新增趨勢與新增KPI相同期間同母數；零母數占比為null', async () => {
  const data = await statistics.query()
  assert.equal(data.trend.reduce((sum, item) => sum + item.count, 0), data.metrics.newlyDiscovered)
  const low = await statistics.query({ risk: 'low' })
  assert.equal(low.metrics.suspected, 0); assert.equal(low.metrics.highRisk, 0)
  assert.ok(low.denominators.properties > 0)
  const empty = await statistics.query({ city: '不存在的縣市' })
  assert.equal(empty.denominators.properties, 0)
  assert.ok(empty.riskDistribution.every(item => item.percentage === null))
})
test('既有查詢、複合條件、單側日期、排序與分頁仍可操作', async () => {
  const all = await inspections.query({ pageSize: 100 })
  const first = all.items[0]
  for (const keyword of [first.name, first.platform, first.address, first.phone]) {
    assert.ok((await inspections.query({ keyword, pageSize: 100 })).items.some(item => item.id === first.id))
  }
  const secondary = platformListings.find(item => item.propertyId === first.id && item.id !== first.representativeListingId)
  assert.ok((await inspections.query({ keyword: secondary.name, platform: secondary.platform, pageSize: 100 })).items.some(item => item.id === first.id))
  const city = await inspections.query({ city: first.city, district: first.district, risk: first.risk, pageSize: 100 })
  assert.ok(city.items.every(item => item.city === first.city && item.district === first.district && item.risk === first.risk))
  assert.equal((await inspections.query({ startDate: '2027-01-01' })).total, 0)
  assert.ok((await inspections.query({ endDate: '2026-07-31', pageSize: 100 })).items.every(item => item.firstDiscoveredAt.slice(0, 10) <= '2026-07-31'))
  const page1 = await inspections.query({ page: 1 }), page2 = await inspections.query({ page: 2 })
  assert.equal(page1.items.length, 10)
  assert.ok(page2.items.every(item => !page1.items.some(first => first.id === item.id)))
  assert.deepEqual((await inspections.query({ sort: 'newest', pageSize: 100 })).items.map(item => item.id), all.items.map(item => item.id))
  const oldest = await inspections.query({ sort: 'oldest', pageSize: 100 })
  assert.ok(oldest.items.every((item, index, list) => !index || item.inspectedAt >= list[index - 1].inspectedAt))
})
test('近期新增與首頁ID一致；舊房源新增平台不變成新房源', async () => {
  const dashboard = await getDashboardData()
  const recent = await inspections.query({ recentOnly: true, pageSize: 100 })
  assert.deepEqual(dashboard.recentListings.map(item => item.id), recent.items.slice(0, 3).map(item => item.id))
  assert.ok(recent.items.every(item => ['high', 'medium'].includes(item.risk) && isIn(item.firstDiscoveredAt, periods.recent)))
  assert.ok(recent.items.some(item => item.firstDiscoveredAt.startsWith('2026-11-04')))
  assert.ok(!recent.items.some(item => item.id === 'listing-10'))
  assert.ok(platformListings.some(item => item.propertyId === 'listing-10' && item.firstDiscoveredAt.startsWith('2026-12-02')))
})
test('詳情相容欄位、多來源、缺件、深拷貝及紀錄篩選', async () => {
  const detail = await inspections.detail('listing-1')
  assert.equal(detail.publications.length, 2)
  assert.equal(detail.riskComparison.level, detail.risk)
  assert.equal(detail.publications[1].riskComparison.sourcePlatform, detail.publications[1].platform)
  detail.publications[0].roomTypes.push('MUTATED')
  detail.publications[0].riskComparison.comparisons[0].status = 'MUTATED'
  const again = await inspections.detail('listing-1')
  assert.ok(!again.publications[0].roomTypes.includes('MUTATED'))
  assert.notEqual(again.publications[0].riskComparison.comparisons[0].status, 'MUTATED')
  const history = await inspections.history({ propertyId: detail.id, changesOnly: true })
  assert.ok(history.items.length > 0 && history.items.every(item => item.isChanged && item.changeStatus === 'changed'))
  const evidence = await inspections.evidence(history.items[0].evidenceId)
  assert.equal(evidence.inspectionRecordId, history.items[0].id)
  assert.equal(evidence.files.html.canDownload, false)
  assert.ok(evidence.files.html.missingReason)
  const unknown = await inspections.detail('listing-21')
  assert.equal(unknown.riskComparison.level, 'unassessed')
  assert.equal(unknown.publications[0].riskComparison.candidates.length, 0)
  await assert.rejects(inspections.detail('missing'))
  await assert.rejects(inspections.evidence('missing'))
})
test('座標不以縣市中心補值；快照、排程及API不假裝正式設定', async () => {
  const dashboard = await getDashboardData()
  assert.equal(dashboard.metadata.asOf, MOCK_AS_OF)
  assert.equal(dashboard.system.schedule, null)
  assert.equal(dashboard.execution.nextRunAt, '未設定')
  assert.ok(dashboard.hotspots.every(item => item.weight === 1 && item.precision === 'synthetic'))
  assert.ok(listings.some(item => item.coordinates === null))
  assert.equal(dashboard.hotspots.length + dashboard.unlocatedCount, dashboard.metrics[1].value)
  assert.equal(new Set(dashboard.hotspots.map(item => item.propertyId)).size, dashboard.hotspots.length)
  const monthlyIds = new Set(successful.filter(record => isIn(record.capturedAt, periods.month)).map(record => record.propertyId))
  assert.deepEqual(new Set(dashboard.hotspots.map(item => item.propertyId)), new Set(
    listings.filter(item => monthlyIds.has(item.id) && ['high', 'medium'].includes(item.risk) && item.coordinates).map(item => item.id),
  ))
  assert.ok((await getExecutionRunsMock()).items.every(run => taiwanDate(run.startedAt) === periods.today))
  assert.deepEqual(await getExecutionRuns({ date: periods.today, status: '' }, { source: 'mock' }), await getExecutionRunsMock())
  await assert.rejects(getExecutionRuns({}, { source: 'api' }), /API 尚未設定/)
  await assert.rejects(getExecutionRuns({}, { source: 'invalid' }), /不支援的資料來源/)
  await assert.rejects(getDashboardData({ source: 'api' }), /API contract is not configured/)
  await assert.rejects(createInspectionsService({ source: 'api' }).query({}))
  await assert.rejects(createStatisticsService({ source: 'api' }).query({}))
  await assert.rejects(statistics.exportReport({}))
})

test('熱點座標檢核保留首筆有效房源和權重 1，區分空資料與錯誤資料', () => {
  const point = { propertyId: 'a', latitude: 25, longitude: 121, weight: 9 }
  const edge = { propertyId: 'b', latitude: -90, longitude: 180, weight: 0 }
  const sameLocation = { ...point, propertyId: 'c' }
  assert.deepEqual(normalizeDashboardHotspots([
    null, { ...point, longitude: null }, { ...point, latitude: 91 }, point,
    { ...point, latitude: 24 }, { ...edge, latitude: '-90' }, edge, sameLocation,
    { ...point, propertyId: 'd', longitude: 181 }, { ...point, propertyId: 'e', latitude: Infinity },
    { latitude: 25, longitude: 121 }, { propertyId: 'f', latitude: 25 },
  ]), [{ ...point, weight: 1 }, { ...edge, weight: 1 }, { ...sameLocation, weight: 1 }])
  assert.deepEqual(normalizeDashboardHotspots([{ propertyId: 'a', latitude: NaN, longitude: 121 }]), [])
  assert.throws(() => normalizeDashboardHotspots(null), /熱點資料格式不正確/)
})
test('原始碼文字設定至少12px；包含SCSS、地圖與圖表數值設定', async () => {
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await visit(path)
      else if (/\.(vue|scss|js)$/.test(path)) {
        const text = await readFile(path, 'utf8')
        for (const match of text.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)) assert.ok(Number(match[1]) >= (match[2] === 'rem' ? 0.75 : 12), `${path}: ${match[0]}`)
        for (const match of text.matchAll(/fontSize:\s*(\d+)/g)) assert.ok(Number(match[1]) >= 12, `${path}: ${match[0]}`)
      }
    }
  }
  await visit('src')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { useStatisticsSearch } from '../src/features/statistics/useStatisticsSearch.js'
import { getTaiwanPeriods } from '../src/utils/dateTime.js'
import { MOCK_AS_OF, platformOptions } from '../src/mocks/referenceData.js'
import { properties, platformListings, inspectionRecords, runs, evidences } from '../src/mocks/inspectionDataset.js'
import { createInspectionsService } from '../src/services/inspectionsService.js'
import { createStatisticsService } from '../src/services/statisticsService.js'
import { getDashboardData } from '../src/services/dashboardService.js'

const periods = getTaiwanPeriods(MOCK_AS_OF)
const inspections = createInspectionsService()
const statistics = createStatisticsService()

test('Instagram 展示範圍移除，保留其他來源所有原始 ID 及雙向關聯', async () => {
  assert.deepEqual(platformOptions.map(item => item.id), ['booking', 'airbnb', 'agoda'])
  assert.deepEqual(await inspections.platforms(), ['Booking.com', 'Airbnb', 'Agoda'])
  assert.deepEqual([properties.length, platformListings.length, inspectionRecords.length, runs.length, evidences.length], [20, 24, 73, 54, 73])
  const omitted = new Set(['listing-8', 'listing-12', 'listing-20', 'listing-24'])
  assert.deepEqual(properties.map(item => item.id), Array.from({ length: 24 }, (_, i) => `listing-${i + 1}`).filter(id => !omitted.has(id)))
  assert.doesNotMatch(JSON.stringify([properties, platformListings, inspectionRecords, runs, evidences]), /instagram/i)
  for (const publication of platformListings) {
    assert.ok(properties.find(item => item.id === publication.propertyId)?.listingIds.includes(publication.id))
    assert.equal(inspectionRecords.filter(record => record.listingId === publication.id && record.captureStatus === 'SUCCESS').length, 3)
  }
  for (const run of runs) {
    assert.equal(run.acquiredCount, inspectionRecords.filter(record => record.runId === run.id && record.captureStatus === 'SUCCESS').length)
  }
  for (const evidence of evidences) {
    assert.equal(inspectionRecords.find(record => record.id === evidence.inspectionRecordId)?.evidenceId, evidence.id)
  }
  for (const id of omitted) await assert.rejects(inspections.detail(id))
  for (const id of ['listing-4', 'listing-16']) {
    const detail = await inspections.detail(id)
    const [publication] = detail.publications
    assert.equal(publication.id, id.replace('listing-', 'publication-') + '-2')
    assert.equal(detail.representativeListingId, publication.id)
    assert.equal(detail.name, publication.name)
    assert.equal(detail.risk, publication.risk)
    assert.equal(detail.firstDiscoveredAt, publication.firstDiscoveredAt)
    assert.equal(detail.inspectedAt, publication.inspectedAt)
    assert.equal(publication.riskComparison.sourceListingId, publication.id)
    const history = await inspections.history({ propertyId: id })
    assert.ok(history.items[0].isLatest)
    assert.ok(history.items.at(-1).isFirstDiscovery)
  }
})

test('自訂期間按月涵蓋所有資料，首頁及各縣市巡查數一致', async () => {
  const historical = await statistics.query({ startDate: '2026-06-01', endDate: '2026-07-31' })
  assert.deepEqual(historical.trend.map(row => row.yearMonth), ['2026-06', '2026-07'])
  assert.equal(historical.trend.reduce((sum, row) => sum + row.count, 0), historical.metrics.newlyDiscovered)
  const monthly = await statistics.query(periods.month)
  const dashboard = await getDashboardData()
  assert.deepEqual(monthly.cityRanking, dashboard.cityRanking)
  for (const { city, count } of dashboard.cityRanking) {
    const query = await inspections.query({ ...periods.month, city, risk: ['high', 'medium'] })
    assert.equal(count, query.total)
  }
  const filtered = await statistics.query({ ...periods.month, platform: 'Booking.com', risk: 'low' })
  assert.equal(filtered.metrics.suspected, 0)
  assert.equal(filtered.metrics.highRisk, 0)
  assert.equal(filtered.denominators.publications, 0)
  assert.ok(filtered.riskDistribution.filter(row => row.level !== 'low').every(row => row.count === 0))
  assert.equal(filtered.riskDistribution.find(row => row.level === 'low').count, filtered.denominators.properties)
  assert.equal(monthly.units.inspectionRecords, '筆')
  assert.equal(monthly.units.suspected, '個')
  assert.equal(monthly.units.platformStats, '筆')
})

test('查詢成功才套用完整回應，失敗保留結果，匯出使用最後成功條件', async () => {
  const requests = []
  let fail = false
  let exportQuery
  const state = useStatisticsSearch({
    async query(query) {
      requests.push({ ...query })
      if (fail) throw new Error('測試查詢失敗')
      return statistics.query(query)
    },
    async exportReport(query) {
      exportQuery = query
      return statistics.exportReport(query)
    },
  }, ref(periods))
  const initial = state.search()
  assert.equal(state.loading.value, true)
  await initial
  const saved = state.result.value
  state.filters.risk = 'low'
  assert.equal(state.result.value, saved)
  fail = true
  assert.equal(await state.search(), false)
  assert.equal(state.result.value, saved)
  assert.equal(state.error.value, '測試查詢失敗')
  await state.exportReport()
  assert.deepEqual(exportQuery, saved.appliedQuery)
  assert.match(state.exportNotice.value, /尚待確認/)
  fail = false
  state.filters.risk = 'high'
  await state.retry()
  assert.equal(state.result.value.appliedQuery.risk, 'low')
  assert.equal(state.result.value.metrics.highRisk, 0)
  await state.reset()
  assert.deepEqual(state.result.value, saved)
  await state.receiveRoute(periods.month)
  assert.equal(state.filters.preset, 'month')
  assert.deepEqual(state.result.value.period, periods.month)
  Object.assign(state.filters, { preset: 'custom', startDate: '2026-12-02', endDate: '2026-12-01' })
  const count = requests.length
  await state.search()
  assert.equal(state.dateError.value.field, 'endDate')
  assert.equal(requests.length, count)
  assert.deepEqual(state.result.value.period, periods.month)
})

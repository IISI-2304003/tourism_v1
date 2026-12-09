import { platformListings, inspectionRecords, runs, systemState } from './inspectionDataset.js'
import { countyGroup } from '../domain/counties.js'
import { platformOptions, MOCK_METADATA } from './referenceData.js'
import { selectProperties } from './inspectionQueries.js'
import { getTaiwanPeriods, taiwanDate, formatTaiwanDateTime } from '../utils/dateTime.js'

const periods = getTaiwanPeriods(MOCK_METADATA.asOf)
const isSuspected = item => ['high', 'medium'].includes(item.risk)
const inPeriod = (value, period) => taiwanDate(value) >= period.startDate && taiwanDate(value) <= period.endDate
const successful = inspectionRecords.filter(record => record.captureStatus === 'SUCCESS')
function getMonthWindows({ startDate, endDate }) {
  const [year, month] = startDate.split('-').map(Number)
  const [endYear, endMonth] = endDate.split('-').map(Number)
  const length = (endYear - year) * 12 + endMonth - month + 1
  return Array.from({ length }, (_, index) => {
    const first = new Date(Date.UTC(year, month - 1 + index, 1, 4))
    const last = new Date(Date.UTC(year, month + index, 0, 4))
    return { month: `${first.getUTCMonth() + 1}月`, yearMonth: taiwanDate(first).slice(0, 7), startDate: taiwanDate(first), endDate: taiwanDate(last) }
  })
}
function countByCity(items) {
  const counts = new Map()
  for (const item of items) {
    const city = countyGroup(item.city)
    counts.set(city, (counts.get(city) ?? 0) + 1)
  }
  return [...counts].map(([city, count]) => ({ city, count, color: '#18b99f', unit: '個' }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'zh-Hant'))
}

// 僅在 Mock provider 中模擬後端聚合；不計算風險、不整併刊登、不推論異動。
export async function getStatisticsMock(query = {}) {
  const period = { startDate: query.startDate || periods.sixMonths.startDate, endDate: query.endDate || periods.sixMonths.endDate }
  const matched = selectProperties({ ...query, ...period, recentOnly: false })
  const suspected = matched.filter(isSuspected)
  const propertyIds = new Set(matched.map(item => item.id))
  const suspectedIds = new Set(suspected.map(item => item.id))
  const records = successful.filter(record => propertyIds.has(record.propertyId) && inPeriod(record.capturedAt, period) && (!query.platform || record.platform === query.platform))
  const suspectedRecords = records.filter(record => suspectedIds.has(record.propertyId))
  const publicationIds = new Set(suspectedRecords.map(record => record.listingId))
  const publicationTotal = publicationIds.size
  const platformStats = platformOptions.map(platform => {
    const count = platformListings.filter(item => item.platformId === platform.id && publicationIds.has(item.id)).length
    return { platformId: platform.id, platform: platform.name, count, color: platform.color, percentage: publicationTotal ? count / publicationTotal * 100 : null, unit: '筆' }
  }).filter(item => item.count > 0)
  const newCount = suspected.filter(item => inPeriod(item.firstDiscoveredAt, period)).length
  const distribution = ['high', 'medium', 'low', 'unassessed'].map(level => {
    const count = matched.filter(item => item.risk === level).length
    return { level, count, percentage: matched.length ? count / matched.length * 100 : null, unit: '個' }
  })
  const trend = getMonthWindows(period).map(month => ({
    month: month.month, yearMonth: month.yearMonth,
    count: suspected.filter(item => inPeriod(item.firstDiscoveredAt, period) && inPeriod(item.firstDiscoveredAt, month)).length, unit: '個',
  }))
  return structuredClone({
    metadata: MOCK_METADATA, period, appliedQuery: { ...query, ...period },
    metrics: { suspected: suspected.length, highRisk: suspected.filter(item => item.risk === 'high').length, newlyDiscovered: newCount, inspectionRecords: records.length },
    units: { suspected: '個', highRisk: '個', newlyDiscovered: '個', inspectionRecords: '筆', platformStats: '筆' },
    denominators: { properties: matched.length, publications: publicationTotal },
    trend, riskDistribution: distribution, cityRanking: countByCity(suspected), platformStats,
    export: { available: false, reason: '報表格式、欄位與權限尚待確認。' },
  })
}
export async function getDashboardMock() {
  const stats = await getStatisticsMock(periods.month)
  const suspected = selectProperties(periods.month).filter(isSuspected)
  const records = successful.filter(record => inPeriod(record.capturedAt, periods.month))
  const publicationCount = new Set(records.map(record => record.listingId)).size
  const coveredPlatforms = new Set(records.map(record => record.platformId)).size
  const recentListings = selectProperties({ recentOnly: true }).sort((a, b) => b.firstDiscoveredAt.localeCompare(a.firstDiscoveredAt) || a.id.localeCompare(b.id)).slice(0, 3).map(item => {
    const platform = platformOptions.find(platform => platform.name === item.platform)
    return { ...item, location: item.city + item.district, source: platform.mark, tone: platform.id === 'booking' ? 'blue' : platform.id === 'airbnb' ? 'red' : 'purple', thumbnail: 'room' }
  })
  const inspectionTrend = getMonthWindows(periods.sixMonths).map(month => {
    const monthPeriod = { ...month, endDate: month.endDate > periods.today ? periods.today : month.endDate }
    return {
      month: month.month, yearMonth: month.yearMonth, unit: '個',
      suspected: selectProperties(monthPeriod).filter(isSuspected).length,
      // 第一階段相容既有巡查序列；第五階段才移除舊圖表序列。
      inspected: successful.filter(record => inPeriod(record.capturedAt, monthPeriod)).length,
    }
  })
  const completedRuns = [...runs].sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt))
  return structuredClone({
    metadata: MOCK_METADATA, periods, system: systemState,
    metrics: [
      { id: 'inspections', label: '本月巡查刊登筆數', value: publicationCount, unit: '筆', icon: 'search', tone: 'blue' },
      { id: 'suspected', label: '疑似房源數', value: stats.metrics.suspected, unit: '個', icon: 'alert', tone: 'red' },
      { id: 'high-risk', label: '高風險房源數', value: stats.metrics.highRisk, unit: '個', icon: 'shield', tone: 'green' },
      { id: 'platforms', label: '涵蓋平台數', value: coveredPlatforms, unit: '個', icon: 'platform', tone: 'purple' },
    ],
    hotspots: suspected.filter(item => item.coordinates).map(item => ({ id: item.id, propertyId: item.id, city: item.city, ...item.coordinates, weight: 1, count: 1 })),
    unlocatedCount: suspected.filter(item => !item.coordinates).length,
    cityRanking: stats.cityRanking, recentListings, inspectionTrend, platformStats: stats.platformStats,
    execution: { lastRunAt: formatTaiwanDateTime(completedRuns[0]?.startedAt), nextRunAt: '未設定', schedule: '未設定', status: systemState.statusLabel, statusTone: 'neutral' },
  })
}

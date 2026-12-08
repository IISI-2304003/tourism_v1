import { properties, platformListings, inspectionRecords, evidences, runs } from './inspectionDataset.js'
import { locations, platformOptions, MOCK_METADATA } from './referenceData.js'
import { riskComparisons } from './inspectionRisk.js'
import { publicationComparisonOverrides } from './inspectionDetailFixtures.js'
import { getTaiwanPeriods, taiwanDate } from '../utils/dateTime.js'

const copy = value => structuredClone(value)
const inDates = (value, start, end) => (!start || taiwanDate(value) >= start) && (!end || taiwanDate(value) <= end)
const successful = inspectionRecords.filter(record => record.captureStatus === 'SUCCESS')

// 此處僅模擬後端查詢；整併、風險、比對、下架及異動均已在 fixture 指定。
export function selectProperties(query = {}) {
  const keyword = (query.keyword ?? '').trim().toLocaleLowerCase()
  const periods = getTaiwanPeriods(MOCK_METADATA.asOf)
  return properties.filter(property => {
    const publications = platformListings.filter(item => item.propertyId === property.id)
    if (query.propertyId && property.id !== query.propertyId) return false
    if (query.city && property.city !== query.city) return false
    if (query.district && property.district !== query.district) return false
    if (keyword && !publications.some(item => [item.name, item.platform, item.address, item.phone].some(value => String(value ?? '').toLocaleLowerCase().includes(keyword)))) return false
    if (query.recentOnly) {
      if (!['high', 'medium'].includes(property.risk) || !inDates(property.firstDiscoveredAt, periods.recent.startDate, periods.recent.endDate)) return false
      return !query.platform || publications.some(item => item.platform === query.platform)
    }
    const risks = Array.isArray(query.risk) ? query.risk : query.risk ? [query.risk] : []
    if (risks.length && !risks.includes(property.risk)) return false
    return successful.some(record => record.propertyId === property.id && (!query.platform || record.platform === query.platform) && inDates(record.capturedAt, query.startDate, query.endDate))
  })
}
export const inspectionsMock = {
  // 內部頁面初始化資訊，供日期檢核使用共同快照時間。
  async context() { return copy(MOCK_METADATA) },
  async query(query = {}) {
    const page = Number.isInteger(query.page) && query.page > 0 ? query.page : 1
    const pageSize = Number.isInteger(query.pageSize) && query.pageSize > 0 ? query.pageSize : 10
    const sort = query.sort ?? (query.recentOnly ? 'firstDiscovered' : 'newest')
    const items = selectProperties(query).sort((a, b) => {
      const primary = sort === 'name' ? a.name.localeCompare(b.name, 'zh-Hant')
        : sort === 'oldest' ? a.inspectedAt.localeCompare(b.inspectedAt)
          : sort === 'firstDiscovered' ? b.firstDiscoveredAt.localeCompare(a.firstDiscoveredAt)
            : b.inspectedAt.localeCompare(a.inspectedAt)
      return primary || a.id.localeCompare(b.id, 'en', { numeric: true })
    })
    return copy({ items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize, unit: '個', metadata: MOCK_METADATA })
  },
  async detail(id) {
    const property = properties.find(item => item.id === id)
    if (!property) throw new Error('找不到此房源。')
    const publications = platformListings.filter(item => item.propertyId === id).map(item => {
      const comparison = publicationComparisonOverrides[item.id]
        ?? (item.id === property.representativeListingId ? riskComparisons[id] : null)
      return {
        ...item,
        riskComparison: comparison ? {
          sourceLabel: riskComparisons[id].sourceLabel,
          ...copy(comparison),
          level: item.risk,
          assessedAt: item.assessedAt,
          rulesVersion: item.rulesVersion,
          registryVersion: item.registryVersion,
          sourceListingId: item.id,
          sourcePlatform: item.platform,
        } : null,
      }
    })
    return copy({ ...property, publications, riskComparison: riskComparisons[id], metadata: MOCK_METADATA })
  },
  async platforms() { return platformOptions.map(item => item.name) },
  async locations() { return copy(locations) },
  async history({ propertyId, platform = '', changesOnly = false } = {}) {
    const items = inspectionRecords.filter(record => record.propertyId === propertyId && (!platform || record.platform === platform) && (!changesOnly || record.isChanged)).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt) || a.id.localeCompare(b.id))
    return copy({ items, total: items.length, unit: '筆', metadata: MOCK_METADATA })
  },
  async evidenceForRecord(recordId) {
    const record = inspectionRecords.find(item => item.id === recordId)
    const evidence = record && evidences.find(item => item.id === record.evidenceId && item.inspectionRecordId === record.id && item.listingId === record.listingId && item.propertyId === record.propertyId && item.capturedAt === record.capturedAt)
    if (!evidence) throw new Error('找不到此筆巡查紀錄的存證資料。')
    return copy(evidence)
  },
  async evidence(id) {
    const item = evidences.find(evidence => evidence.id === id)
    if (!item) throw new Error('找不到此筆巡查存證。')
    return copy(item)
  },
}
export async function getExecutionRunsMock({ date = getTaiwanPeriods(MOCK_METADATA.asOf).today, status = '' } = {}) {
  const items = runs.filter(run => (!date || taiwanDate(run.startedAt) === date) && (!status || run.status === status)).sort((a, b) => b.startedAt.localeCompare(a.startedAt) || a.id.localeCompare(b.id))
  return copy({ items, total: items.length, unit: '筆', metadata: MOCK_METADATA })
}

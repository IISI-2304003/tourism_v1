import { fetchDashboardFromApi, fetchExecutionRunsFromApi } from '@/api/dashboardApi'
import { getDashboardMock } from '@/mocks/dashboard'
import { getExecutionRunsMock } from '@/mocks/inspectionQueries'
import { selectProvider } from './dataSource'

const providers = {
  mock: { dashboard: getDashboardMock, executionRuns: getExecutionRunsMock },
  api: { dashboard: fetchDashboardFromApi, executionRuns: fetchExecutionRunsFromApi },
}

/**
 * @param {import('../domain/inspectionContracts.js').DashboardHotspot[]} hotspots
 * @returns {import('../domain/inspectionContracts.js').DashboardHotspot[]}
 */
export function normalizeDashboardHotspots(hotspots) {
  if (!Array.isArray(hotspots)) throw new Error('疑似房源熱點資料格式不正確。')

  const byProperty = new Map()
  for (const hotspot of hotspots) {
    if (!hotspot) continue
    const { propertyId, latitude, longitude } = hotspot
    if (typeof propertyId !== 'string' || !propertyId.trim() || byProperty.has(propertyId)) continue
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) continue
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) continue
    byProperty.set(propertyId, { ...hotspot, weight: 1 })
  }
  return [...byProperty.values()]
}

function normalizeDashboard(payload = {}) {
  return {
    metrics: Array.isArray(payload.metrics) ? payload.metrics : [],
    hotspots: normalizeDashboardHotspots(payload.hotspots),
    cityRanking: Array.isArray(payload.cityRanking) ? payload.cityRanking : [],
    recentListings: Array.isArray(payload.recentListings) ? payload.recentListings : [],
    inspectionTrend: Array.isArray(payload.inspectionTrend) ? payload.inspectionTrend : [],
    platformStats: Array.isArray(payload.platformStats) ? payload.platformStats : [],
    execution: payload.execution ?? null,
    metadata: payload.metadata ?? null,
    periods: payload.periods ?? null,
    system: payload.system ?? null,
    unlocatedCount: payload.unlocatedCount ?? null,
  }
}

export async function getDashboardData({ source } = {}) {
  return normalizeDashboard(await selectProvider(providers, source).dashboard())
}

/** @returns {Promise<import('../domain/inspectionContracts.js').ExecutionRunResult>} */
export async function getExecutionRuns(query, { source } = {}) {
  return selectProvider(providers, source).executionRuns(query)
}

export async function getLocalCountyBoundaries({ signal } = {}) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/taiwan-counties.geojson`, { signal })
  if (!response.ok) throw new Error(`行政區資料載入失敗（${response.status}）`)
  const geoJson = await response.json()
  if (!Array.isArray(geoJson?.features) || !geoJson.features.length) {
    throw new Error('行政區資料為空')
  }
  return geoJson
}

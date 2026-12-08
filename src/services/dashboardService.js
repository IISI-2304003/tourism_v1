import { fetchDashboardFromApi, fetchExecutionRunsFromApi } from '@/api/dashboardApi'
import { getDashboardMock } from '@/mocks/dashboard'
import { getExecutionRunsMock } from '@/mocks/inspectionQueries'
import { selectProvider } from './dataSource'

const providers = {
  mock: { dashboard: getDashboardMock, executionRuns: getExecutionRunsMock },
  api: { dashboard: fetchDashboardFromApi, executionRuns: fetchExecutionRunsFromApi },
}

function normalizeDashboard(payload = {}) {
  return {
    metrics: Array.isArray(payload.metrics) ? payload.metrics : [],
    hotspots: Array.isArray(payload.hotspots) ? payload.hotspots : [],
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

export async function getLocalCountyBoundaries() {
  const response = await fetch(`${import.meta.env.BASE_URL}data/taiwan-counties.geojson`)
  if (!response.ok) throw new Error(`行政區資料載入失敗（${response.status}）`)
  const geoJson = await response.json()
  if (!Array.isArray(geoJson?.features) || !geoJson.features.length) {
    throw new Error('行政區資料為空')
  }
  return geoJson
}

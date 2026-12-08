import { fetchDashboardFromApi } from '@/api/dashboardApi'
import { getDashboardMock } from '@/mocks/dashboard'

const providers = { mock: getDashboardMock, api: fetchDashboardFromApi }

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

export async function getDashboardData({ source = 'mock' } = {}) {
  const provider = providers[source]
  if (!provider) throw new Error(`Unsupported dashboard data source: ${source}`)
  return normalizeDashboard(await provider())
}

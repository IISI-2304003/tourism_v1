import { statisticsApi } from '@/api/statisticsApi'
import { getStatisticsMock } from '@/mocks/statistics'
import { selectProvider } from './dataSource'
import { completeCountyRanking } from '@/domain/counties'

const mock = {
  query: getStatisticsMock,
  async exportReport() { throw new Error('報表格式、欄位與權限尚待確認。') },
}
const providers = { mock, api: statisticsApi }

export function createStatisticsService({ source } = {}) {
  const provider = selectProvider(providers, source)
  return {
    ...provider,
    async query(query) {
      const result = await provider.query(query)
      return { ...result, ...completeCountyRanking(result.cityRanking) }
    },
  }
}

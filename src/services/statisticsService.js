import { statisticsApi } from '@/api/statisticsApi'
import { getStatisticsMock } from '@/mocks/statistics'
import { selectProvider } from './dataSource'

const mock = {
  query: getStatisticsMock,
  async exportReport() { throw new Error('報表格式、欄位與權限尚待確認。') },
}
const providers = { mock, api: statisticsApi }

export function createStatisticsService({ source } = {}) {
  return selectProvider(providers, source)
}

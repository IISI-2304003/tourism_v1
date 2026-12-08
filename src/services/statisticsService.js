import { statisticsApi } from '@/api/statisticsApi'
import { getStatisticsMock } from '@/mocks/statistics'

const mock = {
  query: getStatisticsMock,
  async exportReport() { throw new Error('報表格式、欄位與權限尚待確認。') },
}
export function createStatisticsService({ source = 'mock' } = {}) {
  if (!['mock', 'api'].includes(source)) throw new Error(`Unsupported statistics data source: ${source}`)
  return source === 'api' ? statisticsApi : mock
}

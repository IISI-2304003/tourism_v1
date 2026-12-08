import { inspectionsApi } from '@/api/inspectionsApi'
import { inspectionsMock } from '@/mocks/inspectionQueries'

// 只有 provider 選擇；Mock 查詢及聚合留在 mocks，正式 API 不回退至 Mock。
export function createInspectionsService({ source = 'mock' } = {}) {
  if (!['mock', 'api'].includes(source)) throw new Error(`Unsupported inspection data source: ${source}`)
  return source === 'api' ? inspectionsApi : inspectionsMock
}

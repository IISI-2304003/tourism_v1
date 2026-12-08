import { inspectionsApi } from '@/api/inspectionsApi'
import { inspectionsMock } from '@/mocks/inspectionQueries'
import { selectProvider } from './dataSource'

const providers = { mock: inspectionsMock, api: inspectionsApi }

export function createInspectionsService({ source } = {}) {
  return selectProvider(providers, source)
}

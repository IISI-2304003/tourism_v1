import { inspectionsApi } from '@/api/inspectionsApi'
import { listings, platforms, locations } from '@/mocks/inspections'

const mock = {
  async query(query) {
    const keyword = query.keyword.trim().toLocaleLowerCase()
    const items = listings.filter(item =>
      (!keyword || [item.name, item.platform, item.address, item.phone].some(value => value.toLocaleLowerCase().includes(keyword))) &&
      ['platform', 'city', 'district', 'risk'].every(key => !query[key] || item[key] === query[key]) &&
      (!query.startDate || item.inspectedAt.slice(0, 10) >= query.startDate) &&
      (!query.endDate || item.inspectedAt.slice(0, 10) <= query.endDate),
    ).sort((a, b) => query.sort === 'name' ? a.name.localeCompare(b.name, 'zh-Hant') : query.sort === 'oldest' ? a.inspectedAt.localeCompare(b.inspectedAt) : b.inspectedAt.localeCompare(a.inspectedAt))
    return { items: items.slice((query.page - 1) * query.pageSize, query.page * query.pageSize).map(item => ({ ...item })), total: items.length }
  },
  async detail(id) {
    const item = listings.find(item => item.id === id)
    if (!item) throw new Error('找不到此房源。')
    return { ...item }
  },
  async platforms() { return [...platforms] },
  async locations() { return locations.map(item => ({ ...item, districts: [...item.districts] })) },
}

// 正式介接時可傳入 { source: 'api' }，元件不必改寫查詢流程。
export function createInspectionsService({ source = 'mock' } = {}) {
  if (!['mock', 'api'].includes(source)) throw new Error(`Unsupported inspection data source: ${source}`)
  return source === 'api' ? inspectionsApi : mock
}

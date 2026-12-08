import { taiwanDate } from '@/utils/dateTime'

// 僅為頁面內部與跨頁接收約定，不代表正式後端 API 參數名稱。
export const inspectionSorts = ['newest', 'oldest', 'name', 'firstDiscovered']
export function createInspectionFilters() {
  return { keyword: '', platform: '', city: '', district: '', risk: '', startDate: '', endDate: '', recentOnly: false, propertyId: '' }
}
export function readInspectionRoute(query = {}) {
  const text = value => typeof value === 'string' ? value.trim() : ''
  const filters = createInspectionFilters()
  for (const key of ['keyword', 'platform', 'city', 'district', 'startDate', 'endDate', 'propertyId']) filters[key] = text(query[key])
  filters.risk = ['high', 'medium', 'high-medium', 'low', 'unassessed'].includes(query.risk) ? query.risk : ''
  filters.recentOnly = query.recentOnly === 'true' || query.recentOnly === '1'
  if (filters.recentOnly) Object.assign(filters, { risk: 'high-medium', startDate: '', endDate: '' })
  return { filters, sort: inspectionSorts.includes(query.sort) ? query.sort : filters.recentOnly ? 'firstDiscovered' : 'newest' }
}
export function validateInspectionDates(filters, today) {
  if (filters.recentOnly) return null
  for (const [key, label] of [['startDate', '巡查起日'], ['endDate', '巡查迄日']]) {
    const value = filters[key]
    if (!value) continue
    const parsed = new Date(`${value}T12:00:00+08:00`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || taiwanDate(parsed) !== value) return { field: key, message: `${label}格式不正確。` }
    if (value > today) return { field: key, message: `${label}不可晚於展示資料日期 ${today.replaceAll('-', '/')}。` }
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) return { field: 'endDate', message: '巡查起日不可晚於迄日。' }
  return null
}

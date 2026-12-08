import { ref, reactive, computed } from 'vue'
import { createInspectionFilters, inspectionSorts, validateInspectionDates } from '../query.js'

const copyFilters = filters => ({ ...filters, risk: Array.isArray(filters.risk) ? [...filters.risk] : filters.risk })
export function useInspectionSearch(service, today) {
  const filters = reactive(createInspectionFilters())
  const pendingSort = ref('newest')
  const result = ref({ items: [], total: 0, page: 1, sort: 'newest', filters: createInspectionFilters(), metadata: null })
  const loading = ref(false), error = ref(''), dateError = ref(null), hasResult = ref(false)
  const pageSize = 10
  const pages = computed(() => Math.max(1, Math.ceil(result.value.total / pageSize)))
  let version = 0, lastRequest = null
  function setRecentMode(value) {
    Object.assign(filters, { recentOnly: value, risk: value ? 'high-medium' : '', startDate: '', endDate: '' })
    pendingSort.value = value ? 'firstDiscovered' : 'newest'
    dateError.value = null
  }
  async function execute(request) {
    const current = ++version
    const snapshot = { ...request, filters: copyFilters(request.filters) }
    lastRequest = snapshot
    loading.value = true
    error.value = ''
    try {
      const response = await service.query({ ...snapshot.filters, sort: snapshot.sort, page: snapshot.page, pageSize })
      if (current !== version) return false
      // 結果、模式、排序、頁碼一次提交；失敗不改變上次成功畫面。
      result.value = { items: response.items, total: response.total, page: snapshot.page, sort: snapshot.sort, filters: snapshot.filters, metadata: response.metadata ?? null }
      hasResult.value = true
      return true
    } catch (reason) {
      if (current === version) error.value = reason instanceof Error ? reason.message : '巡查結果載入失敗，請稍後重試。'
      return false
    } finally { if (current === version) loading.value = false }
  }
  async function search() {
    if (loading.value) return false
    dateError.value = validateInspectionDates(filters, today.value)
    if (dateError.value) return false
    const query = { ...filters, risk: filters.recentOnly || filters.risk === 'high-medium' ? ['high', 'medium'] : filters.risk }
    return execute({ filters: query, sort: pendingSort.value, page: 1 })
  }
  function reset() {
    if (loading.value) return Promise.resolve(false)
    Object.assign(filters, createInspectionFilters())
    pendingSort.value = 'newest'
    return search()
  }
  async function changeSort(sort) {
    if (loading.value || !hasResult.value || !inspectionSorts.includes(sort)) return false
    const success = await execute({ filters: result.value.filters, sort, page: 1 })
    // 尚未查詢的模式切換仍保留該模式預設排序。
    if (success && filters.recentOnly === result.value.filters.recentOnly) pendingSort.value = sort
    return success
  }
  function changePage(page) {
    if (loading.value || !hasResult.value || !Number.isInteger(page) || page < 1 || page > pages.value) return Promise.resolve(false)
    return execute({ filters: result.value.filters, sort: result.value.sort, page })
  }
  function cancel() { version++; loading.value = false }
  function retry() { return loading.value || !lastRequest ? Promise.resolve(false) : execute(lastRequest) }
  return { filters, pendingSort, result, loading, error, dateError, hasResult, pageSize, pages, setRecentMode, search, reset, changeSort, changePage, retry, cancel }
}

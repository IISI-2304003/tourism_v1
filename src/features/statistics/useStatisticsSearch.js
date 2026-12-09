import { computed, reactive, ref, shallowRef } from 'vue'
import { validateInspectionDates } from '@/features/inspections/query'

export function useStatisticsSearch(service, periods) {
  const defaults = { preset: 'sixMonths', platform: '', city: '', district: '', risk: '', startDate: '', endDate: '' }
  const filters = reactive({ ...defaults })
  const draftPeriod = computed(() => periods.value?.[filters.preset] ?? {
    startDate: filters.startDate,
    endDate: filters.endDate,
  })
  const result = shallowRef(null)
  const loading = ref(false)
  const error = ref('')
  const dateError = ref(null)
  const exporting = ref(false)
  const exportNotice = ref('')
  let version = 0
  let lastRequest
  let appliedQuery

  function cancel() {
    version++
    loading.value = false
  }

  async function execute(query) {
    const current = ++version
    lastRequest = { ...query }
    loading.value = true
    error.value = ''
    dateError.value = null
    try {
      const response = await service.query(lastRequest)
      if (current !== version) return false
      appliedQuery = { ...query, ...response.appliedQuery }
      result.value = response
      exportNotice.value = ''
      return true
    } catch (reason) {
      if (current === version) error.value = reason instanceof Error ? reason.message : '統計資料載入失敗。'
      return false
    } finally {
      if (current === version) loading.value = false
    }
  }

  function search() {
    if (loading.value || !periods.value) return
    const { platform, city, district, risk } = filters
    const dates = draftPeriod.value
    const missing = !dates.startDate ? 'startDate' : !dates.endDate ? 'endDate' : null
    dateError.value = missing
      ? { field: missing, message: '請填寫完整的統計起訖日期。' }
      : validateInspectionDates(dates, periods.value.today)
    if (dateError.value) return
    return execute({ platform, city, district, risk, ...dates })
  }

  function receiveRoute(query = {}) {
    cancel()
    Object.assign(filters, defaults)
    const { startDate, endDate } = query
    if (typeof startDate === 'string' && typeof endDate === 'string') {
      const month = periods.value.month
      const preset = startDate === month.startDate && endDate === month.endDate ? 'month' : 'custom'
      Object.assign(filters, { preset, startDate, endDate })
    }
    return search()
  }

  function reset() {
    if (loading.value) return
    Object.assign(filters, defaults)
    return search()
  }

  function retry() {
    if (!loading.value && lastRequest) return execute(lastRequest)
  }

  async function exportReport() {
    if (!appliedQuery || loading.value || error.value || exporting.value) return
    const query = { ...appliedQuery }
    const exportedResult = result.value
    exporting.value = true
    exportNotice.value = ''
    try {
      await service.exportReport(query)
    } catch (reason) {
      if (result.value === exportedResult) exportNotice.value = reason instanceof Error ? reason.message : '報表匯出失敗。'
    } finally {
      exporting.value = false
    }
  }

  return { filters, draftPeriod, result, loading, error, dateError, exporting, exportNotice, search, reset, retry, receiveRoute, exportReport, cancel }
}

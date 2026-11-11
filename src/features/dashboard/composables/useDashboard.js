import { computed, onMounted, ref } from 'vue'
import { getDashboardData } from '@/services/dashboardService'

const emptyDashboard = Object.freeze({ metrics: [], hotspots: [], cityRanking: [], recentListings: [], inspectionTrend: [], platformStats: [], execution: null })

export function useDashboard() {
  const data = ref(emptyDashboard)
  const loading = ref(true)
  const error = ref(null)
  const isEmpty = computed(() => !loading.value && !error.value && data.value.metrics.length === 0)

  async function loadDashboard() {
    loading.value = true
    error.value = null
    try {
      data.value = await getDashboardData()
    } catch (reason) {
      error.value = reason instanceof Error ? reason : new Error('資料載入失敗')
      data.value = emptyDashboard
    } finally {
      loading.value = false
    }
  }

  onMounted(loadDashboard)
  return { data, loading, error, isEmpty, reload: loadDashboard }
}

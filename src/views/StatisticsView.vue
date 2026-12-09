<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import MetricsGrid from '@/features/dashboard/components/MetricsGrid.vue'
import StatisticsCharts from '@/features/statistics/StatisticsCharts.vue'
import { useStatisticsSearch } from '@/features/statistics/useStatisticsSearch'
import { RISK_LABELS } from '@/domain/inspectionContracts'
import { createInspectionsService } from '@/services/inspectionsService'
import { createStatisticsService } from '@/services/statisticsService'
import { getTaiwanPeriods } from '@/utils/dateTime'

const route = useRoute()
const lookupService = createInspectionsService()
const periods = ref(null)
const platforms = ref([])
const locations = ref([])
const initializing = ref(false)
const initializationError = ref('')
const state = useStatisticsSearch(createStatisticsService(), periods)
const { filters, draftPeriod, result, loading, error, dateError, exporting, exportNotice } = state
const busy = computed(() => initializing.value || loading.value)
const districts = computed(() => locations.value.find(item => item.name === filters.city)?.districts ?? [])
const pendingPeriod = computed(() => {
  if (!periods.value || filters.preset === 'custom') return null
  const { startDate, endDate } = draftPeriod.value
  const applied = result.value?.period
  return startDate !== applied?.startDate || endDate !== applied?.endDate ? draftPeriod.value : null
})
const metricDefinitions = [
  { id: 'suspected', label: '疑似房源數', icon: 'search', tone: 'blue' },
  { id: 'highRisk', label: '高風險房源數', icon: 'shield', tone: 'red' },
  { id: 'newlyDiscovered', label: '本期新增房源數', icon: 'search', tone: 'orange' },
  { id: 'inspectionRecords', label: '本期巡查筆數', icon: 'search', tone: 'teal' },
]
const metrics = computed(() => metricDefinitions.map(metric => ({
  ...metric, value: result.value.metrics[metric.id].toLocaleString(), unit: result.value.units[metric.id],
})))
let mounted = true
let pendingCityLocation = null
const expandCities = ref(false)

async function locateCityDistribution(succeeded) {
  const target = pendingCityLocation
  if (!succeeded || !target || target !== route.fullPath) return
  expandCities.value = true
  await nextTick()
  if (!mounted || pendingCityLocation !== target || route.fullPath !== target) return
  pendingCityLocation = null
  const section = document.getElementById('city-suspected-distribution')
  section?.focus({ preventScroll: true })
  section?.scrollIntoView({ block: 'start', behavior: 'instant' })
}

async function receiveRoute() {
  expandCities.value = false
  pendingCityLocation = route.hash === '#city-suspected-distribution' ? route.fullPath : null
  await locateCityDistribution(await state.receiveRoute(route.query))
}

async function initialize() {
  initializationError.value = ''
  initializing.value = true
  try {
    const [metadata, platformOptions, locationOptions] = await Promise.all([
      lookupService.context(), lookupService.platforms(), lookupService.locations(),
    ])
    if (!mounted) return
    platforms.value = platformOptions
    locations.value = locationOptions
    periods.value = getTaiwanPeriods(metadata.asOf)
    await receiveRoute()
  } catch (reason) {
    initializationError.value = reason instanceof Error ? reason.message : '查詢條件載入失敗。'
  } finally {
    initializing.value = false
  }
}

function changePeriod() {
  if (filters.preset === 'custom' && !filters.startDate && !filters.endDate) {
    Object.assign(filters, result.value?.period ?? periods.value.sixMonths)
  }
  dateError.value = null
}

function search() {
  const request = state.search()
  if (request) clearCountyNavigation()
  if (dateError.value) document.getElementById(`statistics-${dateError.value.field}`)?.focus()
  return request
}

function clearCountyNavigation() {
  pendingCityLocation = null
  expandCities.value = false
}

function reset() {
  clearCountyNavigation()
  return state.reset()
}

async function retry() {
  if (initializationError.value) return initialize()
  await locateCityDistribution(await state.retry())
}

watch(() => route.fullPath, () => {
  if (mounted && periods.value && route.name === 'statistics') receiveRoute()
})
onMounted(initialize)
onBeforeUnmount(() => { mounted = false; state.cancel() })
</script>

<template>
  <AppShell>
    <main id="main-content" class="statistics" tabindex="-1">
      <h1 class="sr-only">統計分析</h1>
      <form class="statistics-filter" novalidate @submit.prevent="search">
        <fieldset :disabled="!periods || busy">
          <legend class="sr-only">統計查詢條件</legend>
          <label for="statistics-period">統計期間
            <select id="statistics-period" v-model="filters.preset" @change="changePeriod">
              <option value="sixMonths">近6個月</option><option value="month">本月</option><option value="custom">自訂期間</option>
            </select>
          </label>
          <label for="statistics-platform">平台
            <select id="statistics-platform" v-model="filters.platform">
              <option value="">全部平台</option><option v-for="platform in platforms" :key="platform">{{ platform }}</option>
            </select>
          </label>
          <label for="statistics-city">縣市
            <select id="statistics-city" v-model="filters.city" @change="filters.district = ''">
              <option value="">全部縣市</option><option v-for="city in locations" :key="city.name">{{ city.name }}</option>
            </select>
          </label>
          <label for="statistics-district">鄉鎮市區
            <select id="statistics-district" v-model="filters.district" :disabled="!filters.city">
              <option value="">全部行政區</option><option v-for="district in districts" :key="district">{{ district }}</option>
            </select>
          </label>
          <label for="statistics-risk">風險程度
            <select id="statistics-risk" v-model="filters.risk">
              <option value="">全部</option><option v-for="(label, risk) in RISK_LABELS" :key="risk" :value="risk">{{ label }}</option>
            </select>
          </label>
          <div class="statistics-actions">
            <button type="button" class="button button--reset" @click="reset">重設</button>
            <button type="submit" class="button button--query"><AppIcon name="search" />查詢</button>
            <button type="button" class="button button--export" :disabled="!result || !!error || exporting" @click="state.exportReport">
              <span aria-hidden="true">↓</span>{{ exporting ? '處理中…' : '匯出報表' }}
            </button>
          </div>
          <div v-if="filters.preset === 'custom'" class="custom-period">
            <label for="statistics-startDate">統計起日
              <input id="statistics-startDate" v-model="filters.startDate" type="date" :max="periods?.today"
                :aria-invalid="dateError?.field === 'startDate' || undefined" :aria-describedby="dateError ? 'statistics-date-error' : undefined">
            </label>
            <label for="statistics-endDate">統計迄日
              <input id="statistics-endDate" v-model="filters.endDate" type="date" :max="periods?.today"
                :aria-invalid="dateError?.field === 'endDate' || undefined" :aria-describedby="dateError ? 'statistics-date-error' : undefined">
            </label>
          </div>
        </fieldset>
        <p v-if="pendingPeriod" class="pending-period" role="status">
          待查詢期間 {{ pendingPeriod.startDate.replaceAll('-', '/') }}～{{ pendingPeriod.endDate.replaceAll('-', '/') }}
        </p>
        <p v-if="dateError" id="statistics-date-error" class="statistics-error" role="alert">{{ dateError.message.replaceAll('巡查', '統計') }}</p>
        <p v-if="result?.export?.available === false" class="export-status" role="status">{{ exportNotice || `暫未開放匯出。 ${result.export.reason}` }}</p>
        <p v-else-if="exportNotice" class="export-status" role="status">{{ exportNotice }}</p>
      </form>
      <p v-if="busy" class="statistics-message" role="status">正在載入統計資料…</p>
      <div v-if="initializationError || error" class="statistics-message statistics-error" role="alert">
        {{ initializationError || error }}
        <button type="button" class="button button--reset" :disabled="busy" @click="retry">重新載入</button>
      </div>
      <section v-if="result && !loading && !error && !initializationError" aria-label="已套用的統計結果">
        <p class="applied-period" role="status">統計期間 {{ result.period.startDate.replaceAll('-', '/') }}～{{ result.period.endDate.replaceAll('-', '/') }}</p>
        <MetricsGrid class="statistics-metrics" :metrics="metrics" />
        <StatisticsCharts :result="result" :expand-cities="expandCities" />
      </section>
    </main>
  </AppShell>
</template>

<style scoped lang="scss">
.statistics { min-height: calc(100vh - 6.5rem); padding: 1.25rem 1.5rem 2rem; }
.statistics-filter, .statistics-message { padding: 1rem 1.25rem; border-radius: 1rem; background: rgb(255 255 255 / 95%); box-shadow: var(--shadow-card); }
fieldset { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) auto; align-items: end; gap: 0.75rem; min-width: 0; margin: 0; padding: 0; border: 0; }
label { display: grid; gap: 0.25rem; font-size: 0.9rem; font-weight: 600; }
select, input { width: 100%; min-width: 0; min-height: 2.3rem; padding: 0.35rem 0.45rem; border: 1px solid #cbd8d7; border-radius: 0.4rem; background: #f4f8f8; color: var(--color-text); font-weight: 500; }
.custom-period { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 10rem)); gap: 0.75rem; }
.statistics-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.button { display: inline-flex; align-items: center; justify-content: center; gap: 0.3rem; min-height: 2.3rem; padding: 0.35rem 0.65rem; border: 1px solid transparent; border-radius: 0.4rem; font-size: 0.9rem; font-weight: 600; white-space: nowrap; cursor: pointer; }
.button--reset { color: var(--color-primary-700); border-color: var(--color-primary-500); background: white; }
.button--query { color: white; background: var(--color-primary-700); }
.button--export { color: white; background: #1354a5; }
.button:disabled, select:disabled { opacity: 0.6; cursor: default; }
.statistics-message { margin: 0.8rem 0; font-size: 0.9rem; }
.statistics-error { color: var(--color-danger); font-size: 0.9rem; }
.statistics-error .button { margin-left: 0.4rem; }
.export-status, .applied-period, .pending-period { color: var(--color-text-muted); font-size: var(--font-size-min); }
.export-status, .pending-period { margin: 0.65rem 0 0; }
.applied-period { display: inline-block; margin: 0.65rem 0 0.45rem; padding: 0.2rem 0.45rem; border-radius: 0.25rem; background: rgb(255 255 255 / 94%); }
.statistics-metrics { margin-bottom: 1rem; }
.statistics-metrics :deep(.metric-card__icon--orange) { color: #c5610d; background: #fff0e1; }
.statistics-metrics :deep(.metric-card__icon--teal) { color: #007e77; background: #def9f4; }
@media (min-width: 75rem) { .statistics-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; } }
@media (max-width: 89.99rem) {
  fieldset { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .statistics-actions { grid-column: 1 / -1; justify-content: flex-end; }
}
@media (max-width: 59.99rem) {
  fieldset { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 39.99rem) {
  .statistics { padding: 0.9rem 0.8rem 1.5rem; }
  .statistics-filter { padding: 0.9rem; }
  fieldset { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .statistics-actions { justify-content: flex-start; }
}
</style>

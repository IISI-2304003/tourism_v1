<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from '@/components/layout/AppShell.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import ListingCard from '@/features/inspections/components/ListingCard.vue'
import ListingDetailPanel from '@/features/inspections/components/ListingDetailPanel.vue'
import { createInspectionsService } from '@/services/inspectionsService'
import { useInspectionSearch } from '@/features/inspections/composables/useInspectionSearch'
import { readInspectionRoute } from '@/features/inspections/query'
import { taiwanDate, getTaiwanPeriods } from '@/utils/dateTime'

const service = createInspectionsService()
const route = useRoute()
const today = ref(''), context = ref(null)
const searchState = useInspectionSearch(service, today)
const { filters, result, dateError, pages, hasResult } = searchState
const platforms = ref([]), locations = ref([]), view = ref('cards')
const initializing = ref(false), ready = ref(false), initializationError = ref(''), routeNotice = ref('')
const loading = computed(() => initializing.value || searchState.loading.value)
const error = computed(() => initializationError.value || searchState.error.value)
const districts = computed(() => locations.value.find(item => item.name === filters.city)?.districts ?? [])
const recentPeriod = computed(() => context.value?.asOf ? getTaiwanPeriods(context.value.asOf).recent : null)
const detailOpen = ref(false), detailLoading = ref(false), detailError = ref(''), selected = ref(null)
let selectedId = '', detailVersion = 0, routeVersion = 0, mounted = true
async function search() {
  routeNotice.value = ''
  const success = await searchState.search()
  if (dateError.value) document.getElementById(dateError.value.field === 'startDate' ? 'inspection-start' : 'inspection-end')?.focus()
  return success
}
function reset() { routeNotice.value = ''; return searchState.reset() }
function changeSort(event) {
  const sort = event.target.value
  event.target.value = result.value.sort
  searchState.changeSort(sort)
}
async function openDetail(id) {
  const version = ++detailVersion
  selectedId = id
  selected.value = null
  detailError.value = ''
  detailOpen.value = true
  detailLoading.value = true
  try { const response = await service.detail(id); if (version === detailVersion) selected.value = response }
  catch (reason) { if (version === detailVersion) detailError.value = reason instanceof Error ? reason.message : '房源詳情載入失敗。' }
  finally { if (version === detailVersion) detailLoading.value = false }
}
function closeDetail() { detailOpen.value = false; detailVersion++ }
async function receiveRoute() {
  const version = ++routeVersion
  searchState.cancel()
  closeDetail()
  const received = readInspectionRoute(route.query)
  Object.assign(filters, received.filters)
  searchState.pendingSort.value = received.sort
  const success = await search()
  if (!success || version !== routeVersion || !mounted) return
  if (filters.propertyId) {
    if (result.value.items.some(item => item.id === filters.propertyId)) await openDetail(filters.propertyId)
    else routeNotice.value = '找不到指定房源，或該房源不符合目前查詢條件。'
  }
}
async function initialize() {
  initializing.value = true
  initializationError.value = ''
  try {
    const [platformData, locationData, metadata] = await Promise.all([service.platforms(), service.locations(), service.context()])
    if (!mounted) return
    platforms.value = platformData
    locations.value = locationData
    context.value = metadata
    today.value = taiwanDate(metadata.asOf)
    ready.value = true
    await receiveRoute()
  } catch (reason) { initializationError.value = reason instanceof Error ? reason.message : '查詢條件載入失敗。' }
  finally { initializing.value = false }
}
function retry() { return initializationError.value ? initialize() : searchState.retry() }
watch(() => route.query, () => { if (ready.value) receiveRoute() }, { deep: true })
onMounted(initialize)
onBeforeUnmount(() => { mounted = false; routeVersion++; detailVersion++; searchState.cancel() })
</script>

<template>
  <AppShell>
    <main id="main-content" class="inspections" tabindex="-1">
      <h1 class="sr-only">房源巡查</h1>
      <section class="inspection-panel" aria-labelledby="filter-heading">
        <h2 id="filter-heading"><AppIcon name="home" />查詢條件</h2>
        <form novalidate @submit.prevent="search">
          <fieldset :disabled="!ready || loading" class="filter-fields">
            <legend class="sr-only">房源查詢條件</legend>
            <div class="filter-grid">
              <div class="field field--keyword"><label for="inspection-keyword">關鍵字</label><div class="keyword-input"><input id="inspection-keyword" v-model="filters.keyword" type="search" placeholder="旅宿名稱 / 平台 / 地址 / 電話"><AppIcon name="search" /></div></div>
              <div class="field"><label for="inspection-platform">平台</label><select id="inspection-platform" v-model="filters.platform"><option value="">全部平台</option><option v-for="item in platforms" :key="item">{{ item }}</option></select></div>
              <div class="field"><label for="inspection-city">縣市</label><select id="inspection-city" v-model="filters.city" @change="filters.district = ''"><option value="">全部縣市</option><option v-for="item in locations" :key="item.name">{{ item.name }}</option></select></div>
              <div class="field"><label for="inspection-district">行政區</label><select id="inspection-district" v-model="filters.district" :disabled="!filters.city"><option value="">全部行政區</option><option v-for="item in districts" :key="item">{{ item }}</option></select></div>
              <div class="field"><label for="inspection-risk">風險程度</label><select id="inspection-risk" v-model="filters.risk" :disabled="filters.recentOnly"><option value="">全部</option><option value="high-medium">高、中風險</option><option value="high">高風險</option><option value="medium">中風險</option><option value="low">低風險</option><option value="unassessed">未評估</option></select></div>
              <div class="field"><label for="inspection-start">巡查日期－起</label><input id="inspection-start" v-model="filters.startDate" type="date" :max="today || undefined" :disabled="filters.recentOnly" :aria-invalid="dateError?.field === 'startDate' ? true : undefined" :aria-describedby="dateError ? 'date-error' : undefined"></div>
              <div class="field"><label for="inspection-end">巡查日期－迄</label><input id="inspection-end" v-model="filters.endDate" type="date" :max="today || undefined" :disabled="filters.recentOnly" :aria-invalid="dateError?.field === 'endDate' ? true : undefined" :aria-describedby="dateError ? 'date-error' : undefined"></div>
              <div class="field field--recent"><label for="inspection-recent" class="recent-checkbox"><input id="inspection-recent" type="checkbox" :checked="filters.recentOnly" aria-describedby="recent-mode-hint" @change="searchState.setRecentMode($event.target.checked)"><span>僅顯示近期新增疑似房源（近30天）</span></label></div>
            </div>
            <p v-if="filters.recentOnly && recentPeriod" id="recent-mode-hint" class="filter-hint">首次發現期間：{{ recentPeriod.startDate.replaceAll('-', '/') }}～{{ recentPeriod.endDate.replaceAll('-', '/') }}；按「查詢」後套用。</p>
            <span v-else id="recent-mode-hint" class="sr-only">勾選後清空日期並限定高、中風險，按查詢後更新結果。</span>
            <p v-if="filters.propertyId" class="filter-hint">目前指定房源：{{ filters.propertyId }}；按「重設」可清除。</p>
            <p v-if="dateError" id="date-error" class="error" role="alert">{{ dateError.message }}</p>
            <div class="filter-actions"><button type="button" class="button button--outline" @click="reset">重設</button><button class="button button--primary"><AppIcon name="search" />查詢</button></div>
          </fieldset>
        </form>
      </section>
      <section class="inspection-panel results" aria-labelledby="results-heading" :aria-busy="loading">
        <div class="results-toolbar">
          <div class="results-title"><h2 id="results-heading"><AppIcon name="home" />巡查結果</h2><span role="status">共 <strong>{{ result.total.toLocaleString() }}</strong> 個房源</span><span class="merge-hint"><span aria-hidden="true">ⓘ</span> 已整併跨平台重複房源</span></div>
          <div class="results-controls"><label for="inspection-sort">排序方式：</label><select id="inspection-sort" :value="result.sort" :disabled="loading || !hasResult" @change="changeSort"><option value="newest">最近巡查時間</option><option value="firstDiscovered">首次發現時間</option><option value="oldest">最早巡查時間</option><option value="name">房源名稱</option></select><div class="view-switch" role="group" aria-label="結果檢視方式"><button type="button" aria-label="卡片檢視" :aria-pressed="view === 'cards'" @click="view = 'cards'">▦</button><button type="button" aria-label="列表檢視" :aria-pressed="view === 'list'" @click="view = 'list'">☷</button></div></div>
        </div>
        <p v-if="loading" class="loading-state" role="status">正在載入巡查結果…</p>
        <div v-if="error" class="query-error" role="alert">{{ error }}<span v-if="hasResult">；以下保留上次成功的查詢結果。</span> <button type="button" class="button" :disabled="loading" @click="retry">重新載入</button></div>
        <p v-if="routeNotice" class="route-notice" role="status">{{ routeNotice }}</p>
        <p v-if="hasResult && !result.items.length && !loading && !error" class="result-state" role="status">沒有符合條件的房源，請調整查詢條件。</p>
        <div v-if="result.items.length" :class="['listing-grid', { 'listing-grid--list': view === 'list' }]"><ListingCard v-for="item in result.items" :key="item.id" :listing="item" :recent-only="result.filters.recentOnly" @detail="openDetail" /></div>
        <nav v-if="hasResult && result.total" class="pagination" aria-label="巡查結果分頁"><button type="button" class="button" :disabled="loading || result.page === 1" @click="searchState.changePage(result.page - 1)">上一頁</button><span aria-live="polite">第 {{ result.page }} / {{ pages }} 頁</span><button type="button" class="button" :disabled="loading || result.page === pages" @click="searchState.changePage(result.page + 1)">下一頁</button></nav>
      </section>
      <ListingDetailPanel :open="detailOpen" :listing="selected" :loading="detailLoading" :error="detailError" @close="closeDetail" @retry="openDetail(selectedId)" />
    </main>
  </AppShell>
</template>

<style scoped lang="scss">
.inspections { padding: 1rem 1.5rem 2rem; min-height: calc(100vh - 6.5rem); }
.inspection-panel { padding: 1.25rem 1.5rem 1.5rem; margin-bottom: 1.25rem; border: 1px solid #e7eae9; border-radius: 1.1rem; background: rgb(255 255 255 / 97%); box-shadow: 0 2px 4px rgb(0 0 0 / 6%); }
h2 { display: flex; align-items: center; gap: 0.65rem; font-size: 1.25rem; color: #005bbb; margin: 0; }h2 :deep(svg) { color: #d85a00; background: #fff8ed; border-radius: 50%; width: 1.8rem; height: 1.8rem; padding: 0.35rem; }
form { border-top: 1px solid #d8dddc; margin-top: 0.5rem; padding-top: 0.4rem; }.filter-fields { min-width: 0; padding: 0; margin: 0; border: 0; }.filter-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1.15rem 2rem; }.field { display: flex; min-width: 0; flex-direction: column; gap: 0.2rem; }.field--keyword { grid-column: span 2; }.field--recent { grid-column: span 2; justify-content: flex-end; padding-bottom: 0.4rem; }label { color: #3d4b49; font-weight: 500; }
input:not([type='checkbox']), select { width: 100%; min-width: 0; min-height: 2.6rem; padding: 0.35rem 0.75rem; color: var(--color-text); border: 1px solid #bdcbca; border-radius: 0.5rem; background: #f5f9f9; }input::placeholder { color: #596865; opacity: 1; }.keyword-input { position: relative; }.keyword-input input { padding-right: 2.5rem; }.keyword-input :deep(svg) { position: absolute; right: 0.75rem; top: 0.8rem; color: #596865; pointer-events: none; }.recent-checkbox { display: flex; align-items: flex-start; gap: 0.6rem; cursor: pointer; line-height: 1.6; }.recent-checkbox input { flex-shrink: 0; width: 1.1rem; height: 1.1rem; margin: 0.2rem 0 0; accent-color: var(--color-primary-600); }.filter-hint { margin: 0.75rem 0 0; color: var(--color-text-muted); font-size: 0.8rem; overflow-wrap: anywhere; }
.filter-actions { display: flex; justify-content: center; gap: 0.75rem; margin-top: 1.5rem; }.button { min-height: 2.5rem; padding: 0.35rem 1.25rem; border: 1px solid #bdcbca; border-radius: 0.5rem; background: white; color: #334542; cursor: pointer; }.button--outline { color: var(--color-primary-700); border-color: var(--color-primary-600); }.button--primary { display: inline-flex; align-items: center; gap: 0.5rem; background: var(--color-primary-600); color: white; border-color: var(--color-primary-600); }button:hover:enabled { filter: brightness(0.94); }button:disabled, select:disabled, input:disabled { opacity: 0.65; cursor: not-allowed; }
.results-toolbar, .results-title, .results-controls { display: flex; align-items: center; gap: 0.8rem; }.results-toolbar { flex-wrap: wrap; justify-content: space-between; padding-bottom: 0.9rem; margin-bottom: 1rem; border-bottom: 1px solid #d8dddc; }.results-title { flex-wrap: wrap; }.results-title > span { font-size: 0.85rem; color: var(--color-text-muted); }.results-title .merge-hint { font-size: var(--font-size-min); color: #667674; }strong { font-weight: 500; color: var(--color-primary-700); }.results-controls select { width: 10rem; min-height: 2.3rem; }.results-controls label { white-space: nowrap; }.view-switch { display: flex; padding: 0.2rem; border: 1px solid #bdcbca; border-radius: 0.5rem; }.view-switch button { width: 2.1rem; height: 2.1rem; border: 0; background: white; color: #3d4b49; font-size: 1.25rem; cursor: pointer; }.view-switch button[aria-pressed='true'] { color: var(--color-primary-700); background: #e5f4f3; border-radius: 0.25rem; }
.listing-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 1.25rem 1rem; }.listing-grid--list { grid-template-columns: 1fr; }.listing-grid--list :deep(.listing-card) { flex-direction: row; }.listing-grid--list :deep(.listing-card__photo) { width: 13rem; flex-shrink: 0; }.listing-grid--list :deep(.listing-card__body) { min-width: 0; }.listing-grid--list :deep(.address) { margin-bottom: 0.5rem; }
.pagination { display: flex; justify-content: center; gap: 1rem; align-items: center; margin-top: 1.5rem; }.pagination span { font-size: 0.85rem; }.result-state { text-align: center; padding: 3rem 1rem; color: var(--color-text-muted); }.loading-state { margin: 0 0 1rem; font-size: 0.85rem; color: var(--color-text-muted); }.query-error, .route-notice { margin: 0 0 1rem; padding: 0.75rem; border-radius: 0.5rem; background: #fff3f3; color: var(--color-danger); font-size: 0.85rem; }.route-notice { background: #edf6fd; color: #386382; }.query-error .button { font-size: 0.85rem; }.error { color: var(--color-danger); font-size: 0.85rem; }
@media (min-width: 75rem) { .listing-grid:not(.listing-grid--list) { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 64rem) { .filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }.field--keyword, .field--recent { grid-column: 1 / -1; } }
@media (max-width: 47.99rem) { .inspections { padding: 1rem; }.inspection-panel { padding: 1rem; }.filter-grid { grid-template-columns: 1fr; }.field--keyword, .field--recent { grid-column: auto; }.results-controls { width: 100%; flex-wrap: wrap; gap: 0.5rem; }.results-controls select { flex: 1; }.listing-grid:not(.listing-grid--list) { grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }.listing-grid--list :deep(.listing-card) { flex-direction: column; }.listing-grid--list :deep(.listing-card__photo) { width: 100%; }.pagination { gap: 0.5rem; }.pagination .button { padding-inline: 0.75rem; } }
</style>

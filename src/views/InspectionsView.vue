<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import AppShell from '@/components/layout/AppShell.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import ListingCard from '@/features/inspections/components/ListingCard.vue'
import ListingDetailPanel from '@/features/inspections/components/ListingDetailPanel.vue'
import { createInspectionsService } from '@/services/inspectionsService'

const service = createInspectionsService()
const defaults = () => ({ keyword: '', platform: '', city: '', district: '', risk: '', startDate: '', endDate: '' })
const filters = reactive(defaults())
let applied = defaults()
const platforms = ref([]), locations = ref([]), items = ref([]), total = ref(0)
const loading = ref(false), error = ref(''), dateError = ref(''), ready = ref(false)
const sort = ref('newest'), page = ref(1), pageSize = 10, view = ref('cards')
const districts = computed(() => locations.value.find(item => item.name === filters.city)?.districts ?? [])
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const detailOpen = ref(false), detailLoading = ref(false), detailError = ref(''), selected = ref(null)
let selectedId = '', queryVersion = 0, detailVersion = 0
async function load() {
  const version = ++queryVersion
  loading.value = true
  error.value = ''
  try {
    const result = await service.query({ ...applied, sort: sort.value, page: page.value, pageSize })
    if (version !== queryVersion) return
    items.value = result.items
    total.value = result.total
  } catch (e) { if (version === queryVersion) error.value = e.message }
  finally { if (version === queryVersion) loading.value = false }
}
function search() {
  dateError.value = ''
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    dateError.value = '巡查起日不可晚於迄日。'
    document.getElementById('inspection-end').focus()
    return
  }
  applied = { ...filters }
  page.value = 1
  load()
}
function reset() {
  Object.assign(filters, defaults())
  sort.value = 'newest'
  search()
}
function changePage(value) { page.value = value; load() }
async function openDetail(id) {
  const version = ++detailVersion
  selectedId = id
  selected.value = null
  detailError.value = ''
  detailOpen.value = true
  detailLoading.value = true
  try { const result = await service.detail(id); if (version === detailVersion) selected.value = result }
  catch (e) { if (version === detailVersion) detailError.value = e.message }
  finally { if (version === detailVersion) detailLoading.value = false }
}
async function initialize() {
  loading.value = true
  error.value = ''
  try {
    [platforms.value, locations.value] = await Promise.all([service.platforms(), service.locations()])
    ready.value = true
    await load()
  } catch (e) { error.value = e.message; loading.value = false }
}
onMounted(initialize)
</script>

<template>
  <AppShell>
    <main id="main-content" class="inspections" tabindex="-1">
      <h1 class="sr-only">房源巡查</h1>
      <section class="inspection-panel" aria-labelledby="filter-heading">
        <h2 id="filter-heading"><AppIcon name="home" />查詢條件</h2>
        <form @submit.prevent="search">
          <div class="filter-grid">
            <div class="field field--keyword"><label for="inspection-keyword">關鍵字</label><div class="keyword-input"><input id="inspection-keyword" v-model="filters.keyword" type="search" placeholder="旅宿名稱 / 平台 / 地址 / 電話"><AppIcon name="search" /></div></div>
            <div class="field field--platform"><label for="inspection-platform">平台</label><select id="inspection-platform" v-model="filters.platform"><option value="">全部平台</option><option v-for="item in platforms" :key="item">{{ item }}</option></select></div>
            <div class="field"><label for="inspection-city">縣市</label><select id="inspection-city" v-model="filters.city" @change="filters.district = ''"><option value="">全部縣市</option><option v-for="item in locations" :key="item.name">{{ item.name }}</option></select></div>
            <div class="field"><label for="inspection-district">鄉鎮市區</label><select id="inspection-district" v-model="filters.district" :disabled="!filters.city"><option value="">全部行政區</option><option v-for="item in districts" :key="item">{{ item }}</option></select></div>
            <div class="field"><label for="inspection-risk">風險程度</label><select id="inspection-risk" v-model="filters.risk"><option value="">全部</option><option value="high">高風險</option><option value="medium">中風險</option><option value="low">低風險</option></select></div>
            <div class="field"><label for="inspection-start">巡查日期－起</label><input id="inspection-start" v-model="filters.startDate" type="date" :max="filters.endDate || undefined" :aria-invalid="dateError ? true : undefined" :aria-describedby="dateError ? 'date-error' : undefined"></div>
            <div class="field"><label for="inspection-end">巡查日期－迄</label><input id="inspection-end" v-model="filters.endDate" type="date" :aria-invalid="dateError ? true : undefined" :aria-describedby="dateError ? 'date-error' : undefined"></div>
          </div>
          <p v-if="dateError" id="date-error" class="error" role="alert">{{ dateError }}</p>
          <div class="filter-actions"><button type="button" class="button button--outline" :disabled="!ready || loading" @click="reset">重設</button><button class="button button--primary" :disabled="!ready || loading"><AppIcon name="search" />查詢</button></div>
        </form>
      </section>
      <section class="inspection-panel results" aria-labelledby="results-heading" :aria-busy="loading">
        <div class="results-toolbar">
          <div class="results-title"><h2 id="results-heading"><AppIcon name="home" />巡查結果</h2><span role="status">共 <strong>{{ total.toLocaleString() }}</strong> 筆</span></div>
          <div class="results-controls"><label for="inspection-sort">排序方式：</label><select id="inspection-sort" v-model="sort" :disabled="loading || !ready" @change="page = 1; load()"><option value="newest">最近巡查時間</option><option value="oldest">最早巡查時間</option><option value="name">房源名稱</option></select><div class="view-switch" role="group" aria-label="結果檢視方式"><button type="button" aria-label="卡片檢視" :aria-pressed="view === 'cards'" @click="view = 'cards'">▦</button><button type="button" aria-label="列表檢視" :aria-pressed="view === 'list'" @click="view = 'list'">☷</button></div></div>
        </div>
        <p v-if="loading" class="result-state" role="status">正在載入巡查結果…</p>
        <div v-else-if="error" class="result-state error" role="alert">{{ error }} <button type="button" class="button" @click="ready ? load() : initialize()">重新載入</button></div>
        <p v-else-if="!items.length" class="result-state" role="status">沒有符合條件的房源，請調整查詢條件。</p>
        <div v-else :class="['listing-grid', { 'listing-grid--list': view === 'list' }]"><ListingCard v-for="item in items" :key="item.id" :listing="item" @detail="openDetail" /></div>
        <nav v-if="!loading && !error && total" class="pagination" aria-label="巡查結果分頁"><button type="button" class="button" :disabled="page === 1" @click="changePage(page - 1)">上一頁</button><span aria-live="polite">第 {{ page }} / {{ pages }} 頁</span><button type="button" class="button" :disabled="page === pages" @click="changePage(page + 1)">下一頁</button></nav>
      </section>
      <ListingDetailPanel :open="detailOpen" :listing="selected" :loading="detailLoading" :error="detailError" @close="detailOpen = false; detailVersion++" @retry="openDetail(selectedId)" />
    </main>
  </AppShell>
</template>

<style scoped lang="scss">
.inspections { padding: 1rem 1.5rem 2rem; min-height: calc(100vh - 6.5rem); }
.inspection-panel { padding: 1.25rem 1.5rem 1.5rem; margin-bottom: 1.25rem; border: 1px solid #e7eae9; border-radius: 1.1rem; background: rgb(255 255 255 / 97%); box-shadow: 0 2px 4px rgb(0 0 0 / 6%); }
h2 { display: flex; align-items: center; gap: 0.65rem; font-size: 1.25rem; color: #005bbb; margin: 0; }h2 :deep(svg) { color: #d85a00; background: #fff8ed; border-radius: 50%; width: 1.8rem; height: 1.8rem; padding: 0.35rem; }
form { border-top: 1px solid #d8dddc; margin-top: 0.5rem; padding-top: 0.4rem; }.filter-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1rem 2rem; }.field { display: flex; min-width: 0; flex-direction: column; gap: 0.2rem; }.field--keyword { grid-column: span 4; }.field--platform { grid-column: 5; }label { color: #3d4b49; font-weight: 500; }
input, select { width: 100%; min-width: 0; min-height: 2.6rem; padding: 0.35rem 0.75rem; color: var(--color-text); border: 1px solid #bdcbca; border-radius: 0.5rem; background: #f5f9f9; }input::placeholder { color: #596865; opacity: 1; }.keyword-input { position: relative; }.keyword-input input { padding-right: 2.5rem; }.keyword-input :deep(svg) { position: absolute; right: 0.75rem; top: 0.8rem; color: #596865; pointer-events: none; }
.filter-actions { display: flex; justify-content: center; gap: 0.75rem; margin-top: 1.5rem; }.button { min-height: 2.5rem; padding: 0.35rem 1.25rem; border: 1px solid #bdcbca; border-radius: 0.5rem; background: white; color: #334542; cursor: pointer; }.button--outline { color: var(--color-primary-700); border-color: var(--color-primary-600); }.button--primary { display: inline-flex; align-items: center; gap: 0.5rem; background: var(--color-primary-600); color: white; border-color: var(--color-primary-600); }button:hover:enabled { filter: brightness(0.94); }button:disabled, select:disabled { opacity: 0.65; cursor: not-allowed; }
.results-toolbar, .results-title, .results-controls { display: flex; align-items: center; gap: 0.8rem; }.results-toolbar { flex-wrap: wrap; justify-content: space-between; padding-bottom: 0.75rem; margin-bottom: 0.75rem; border-bottom: 1px solid #d8dddc; }.results-title > span { font-size: 0.85rem; color: var(--color-text-muted); }strong { font-weight: 500; color: var(--color-primary-700); }.results-controls select { width: 10rem; min-height: 2.3rem; }.results-controls label { white-space: nowrap; }.view-switch { display: flex; padding: 0.2rem; border: 1px solid #bdcbca; border-radius: 0.5rem; }.view-switch button { width: 2.1rem; height: 2.1rem; border: 0; background: white; color: #3d4b49; font-size: 1.25rem; cursor: pointer; }.view-switch button[aria-pressed='true'] { color: var(--color-primary-700); background: #e5f4f3; border-radius: 0.25rem; }
.listing-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1.75rem 1rem; }.listing-grid--list { grid-template-columns: 1fr; }.listing-grid--list :deep(.listing-card) { flex-direction: row; }.listing-grid--list :deep(.listing-card__photo) { width: 13rem; flex-shrink: 0; }.listing-grid--list :deep(.listing-card__body) { min-width: 0; }.listing-grid--list :deep(.address) { margin-bottom: 0.5rem; }
.pagination { display: flex; justify-content: center; gap: 1rem; align-items: center; margin-top: 1.5rem; }.pagination span { font-size: 0.85rem; }.result-state { text-align: center; padding: 3rem 1rem; color: var(--color-text-muted); }.error { color: var(--color-danger); }
@media (min-width: 120rem) { .listing-grid:not(.listing-grid--list) { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 64rem) { .filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }.field--keyword { grid-column: 1 / -1; }.field--platform { grid-column: auto; } }
@media (max-width: 47.99rem) { .inspections { padding: 1rem; }.inspection-panel { padding: 1rem; }.filter-grid { grid-template-columns: 1fr; }.field--keyword { grid-column: auto; }.results-controls { width: 100%; flex-wrap: wrap; gap: 0.5rem; }.results-controls select { flex: 1; }.listing-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); }.listing-grid--list :deep(.listing-card) { flex-direction: column; }.listing-grid--list :deep(.listing-card__photo) { width: 100%; }.pagination { gap: 0.5rem; }.pagination .button { padding-inline: 0.75rem; } }
</style>

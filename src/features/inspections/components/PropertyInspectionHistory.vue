<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { createInspectionsService } from '@/services/inspectionsService'
import { CONFIRMED_INSPECTION_CHANGES, INSPECTION_CHANGE_LABELS, LISTING_STATUS_LABELS } from '@/domain/inspectionContracts'
import { formatInspectionDate } from '../presentation'
const props = defineProps({ listing: { type: Object, required: true }, publication: { type: Object, default: null } })
const emit = defineEmits(['evidence'])
const service = createInspectionsService()
const platform = ref(''), changesOnly = ref(false), items = ref([]), total = ref(0), loading = ref(false), error = ref('')
const platforms = computed(() => props.listing.platforms || [])
const marks = { booking: 'B.', airbnb: '▲', agoda: '●●●', instagram: '◎' }
function changeKinds(record) {
  if (record.isFirstDiscovery) return ['first']
  return [...new Set(record.changeKinds ?? [])].filter(kind => kind !== 'first' && Object.hasOwn(INSPECTION_CHANGE_LABELS, kind))
}
function historicalPrice(record) {
  if (record.captureStatus === 'FAILED' || record.listingStatus === 'unavailable') return '未提供'
  const { price, priceUnit } = record.snapshot ?? {}
  const amount = price?.trim()
  const unit = priceUnit?.trim()
  return amount ? (unit ? `${amount} ／ ${unit}` : amount) : '未提供'
}
let version = 0
async function load() {
  const current = ++version
  loading.value = true
  error.value = ''
  try {
    const response = await service.history({ propertyId: props.listing.id, platform: platform.value, changesOnly: changesOnly.value })
    if (current !== version) return
    items.value = response.items
    total.value = response.total
  } catch (reason) { if (current === version) error.value = reason instanceof Error ? reason.message : '巡查紀錄載入失敗。' }
  finally { if (current === version) loading.value = false }
}
watch([platform, changesOnly], load)
watch(() => props.listing.id, () => { platform.value = ''; changesOnly.value = false; load() }, { immediate: true })
onBeforeUnmount(() => { version++ })
</script>

<template>
  <div class="inspection-history" :aria-busy="loading">
    <div class="history-heading"><h3>巡查紀錄</h3><span role="status">共 {{ total }} 筆巡查紀錄</span></div>
    <div class="history-filters"><label for="history-platform">來源平台 <select id="history-platform" v-model="platform" :disabled="loading"><option value="">全部平台</option><option v-for="name in platforms" :key="name">{{ name }}</option></select></label><label class="changes-only" for="history-changes"><input id="history-changes" v-model="changesOnly" type="checkbox" :disabled="loading">僅顯示異動紀錄</label></div>
    <p v-if="loading" class="history-state" role="status">正在載入巡查紀錄…</p>
    <div v-if="error" class="history-error" role="alert">{{ error }}<span v-if="items.length">；以下保留上次成功結果。</span><button type="button" @click="load">重新載入</button></div>
    <ol v-if="items.length" class="history-list">
      <li v-for="record in items" :key="record.id" class="history-record" :data-record-id="record.id">
        <span :class="['history-platform-mark', `history-platform-mark--${record.platformId}`]" :title="record.platform"><span aria-hidden="true">{{ marks[record.platformId] || '↗' }}</span><span class="sr-only">{{ record.platform }}</span></span>
        <div class="record-date"><time :datetime="record.capturedAt">{{ formatInspectionDate(record.capturedAt).slice(0, 10) }}<small>{{ formatInspectionDate(record.capturedAt).slice(11) }}</small></time><span v-if="record.isLatest" class="record-latest">最新</span></div>
        <div class="record-listing"><span :class="['listing-status', `listing-status--${record.listingStatus}`]">● {{ LISTING_STATUS_LABELS[record.listingStatus] || '未提供' }}</span><p>{{ historicalPrice(record) }}</p></div>
        <div class="record-changes" :title="record.changeDescription || undefined">
          <span v-for="kind in changeKinds(record)" :key="kind"
            :class="['record-change', `record-change--${kind}`, { 'record-change--changed': CONFIRMED_INSPECTION_CHANGES.includes(kind) }]">
            {{ INSPECTION_CHANGE_LABELS[kind] }}
          </span>
        </div>
        <button type="button" class="evidence-trigger" @click="emit('evidence', record.id)">查看存證 <span aria-hidden="true">↗</span></button>
      </li>
    </ol>
    <p v-else-if="!loading && !error" class="history-state" role="status">{{ changesOnly ? '沒有符合條件的異動紀錄。' : '暫無符合條件的巡查紀錄。' }}</p>
    <aside class="history-notice"><span aria-hidden="true">ⓘ</span>巡查紀錄為系統自動蒐集之歷史資料，刊登狀態不代表實際營業或可訂房情形，僅供巡查及後續查證參考。</aside>
  </div>
</template>

<style scoped lang="scss">
.record-changes { display: flex; flex-wrap: wrap; justify-content: end; gap: 0.25rem; max-width: 10rem; }
@media (max-width: 768px) { .record-changes { grid-column: 2 / -1; justify-content: start; max-width: none; } }
.inspection-history { padding: 1.4rem 2.1rem 0; color: #263547; }.history-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; }h3 { margin: 0; font-size: 1rem; }.history-heading > span { color: #61758c; font-size: 0.9rem; }.history-filters { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; margin: 1rem 0; }.history-filters label { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; color: #61758c; font-size: 0.9rem; }.history-filters select { min-height: 2rem; max-width: 100%; border: 1px solid #dce5ed; border-radius: 0.4rem; padding: 0.2rem 0.6rem; background: #f9fbfd; color: #33475d; font-size: 0.85rem; }.changes-only input { margin: 0; width: 1rem; height: 1rem; accent-color: var(--color-primary-600); }
.history-list { display: grid; gap: 0.65rem; list-style: none; padding: 0; margin: 0; }.history-record { display: grid; grid-template-columns: 2.3rem 6.5rem minmax(0, 1fr) auto auto; gap: 0.75rem; align-items: center; padding: 0.85rem; border: 1px solid #e3eaf0; border-radius: 0.8rem; background: #fff; font-size: 0.85rem; box-shadow: 0 2px 3px rgb(28 64 61 / 2%); }.history-platform-mark { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 0.5rem; background: #f1f4f8; color: #4b6275; font-size: 1rem; }.history-platform-mark--booking { background: #003b82; color: white; }.history-platform-mark--airbnb { background: #ff5867; color: white; }.history-platform-mark--agoda { color: #df4566; }.history-platform-mark--instagram { color: #ad3d91; }.record-date { min-width: 0; }.record-date small { display: block; color: #61758c; }.record-latest { display: inline-block; padding: 0 0.3rem; border-radius: 0.2rem; background: #009e76; color: #fff; font-size: var(--font-size-min); }.record-listing { min-width: 0; overflow-wrap: anywhere; }.record-listing p { margin: 0; color: #425269; font-size: 0.8rem; }.listing-status { font-size: 0.85rem; }.listing-status--listed { color: #008c67; }.listing-status--removed { color: #c9343b; }.listing-status--unavailable { color: #697381; }.record-change { padding: 0.1rem 0.45rem; border-radius: 1rem; background: #f1f5f9; color: #63748a; font-size: var(--font-size-min); white-space: nowrap; }.record-change--first { background: #95a3b8; color: #fff; }.record-change--changed { color: #a86200; border: 1px solid #f9df96; background: #fff9e9; }
.evidence-trigger, .history-error button { padding: 0.2rem 0.65rem; border: 1px solid #00a9a5; border-radius: 0.35rem; background: #fff; color: var(--color-primary-600); font-size: var(--font-size-min); white-space: nowrap; cursor: pointer; min-height: 2rem; }.evidence-trigger:hover { background: var(--color-primary-100); }.history-state { padding: 1.5rem 1rem; color: var(--color-text-muted); text-align: center; font-size: 0.9rem; }.history-error { padding: 0.8rem; background: #fff0f1; color: var(--color-danger); font-size: 0.9rem; }.history-error button { margin-left: 0.5rem; }.history-notice { display: flex; gap: 0.6rem; margin-top: 1.5rem; padding: 0.8rem 1rem; border: 1px solid #d5e7ff; border-radius: 0.5rem; background: #f0f7ff; color: #4d627b; font-size: 0.85rem; }.history-notice > span { color: #347fff; }
@media (max-width: 768px) { .inspection-history { padding: 1rem 1.25rem 0; }.history-record { grid-template-columns: 2.3rem minmax(0, 1fr) auto; gap: 0.6rem; }.history-platform-mark { grid-row: 1 / span 3; }.record-date { grid-column: 2; }.record-listing { grid-column: 2 / -1; }.record-change { grid-column: 2; justify-self: start; }.evidence-trigger { grid-column: 3; grid-row: 1; }.history-heading > span { font-size: 0.85rem; } }
</style>

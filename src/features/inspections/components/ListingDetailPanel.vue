<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { formatInspectionDate, riskLabels } from '../presentation'
import PropertyBasicInfo from './PropertyBasicInfo.vue'
import PropertyRiskComparison from './PropertyRiskComparison.vue'
import PropertyInspectionHistory from './PropertyInspectionHistory.vue'
import PropertyImageGallery from './PropertyImageGallery.vue'
import PropertyEvidenceDialog from './PropertyEvidenceDialog.vue'
import { safeWebUrl } from '../evidence'

const props = defineProps({ open: Boolean, listing: { type: Object, default: null }, loading: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['close', 'retry'])
const dialog = ref(null), content = ref(null), closing = ref(false), activeTab = ref('basic')
// 捲軸軌道保留時，100vw 可能不含軌道；使用視窗寬度維持行動版全螢幕。
const viewportWidth = ref('100vw')
function updateViewportWidth() { viewportWidth.value = `${window.innerWidth}px` }
const tabs = [
  { id: 'basic', label: '基本資訊', component: PropertyBasicInfo },
  { id: 'risk', label: '比對與風險', component: PropertyRiskComparison },
  { id: 'history', label: '巡查紀錄', component: PropertyInspectionHistory },
]
const selectedTab = computed(() => tabs.find(tab => tab.id === activeTab.value))
const selectedPublicationId = ref('')
const publications = computed(() => props.listing?.publications?.length ? props.listing.publications : props.listing ? [props.listing] : [])
const selectedPublication = computed(() => publications.value.find(item => item.id === selectedPublicationId.value) ?? publications.value.find(item => item.id === props.listing?.representativeListingId) ?? publications.value[0] ?? null)
const publicationsByPlatform = computed(() => {
  const groups = new Map()
  for (const publication of publications.value) {
    if (!groups.has(publication.platform)) groups.set(publication.platform, [])
    groups.get(publication.platform).push(publication)
  }
  for (const group of groups.values()) {
    group.sort((a, b) => (Date.parse(b.inspectedAt) || 0) - (Date.parse(a.inspectedAt) || 0))
  }
  return groups
})
const platformPublications = computed(() => publicationsByPlatform.value.get(selectedPublication.value?.platform) ?? [])
const images = computed(() => selectedPublication.value?.images ?? (selectedPublication.value?.image ? [selectedPublication.value.image] : []))
const sourceUrl = computed(() => safeWebUrl(selectedPublication.value?.sourceUrl))
const platformMark = name => ({ 'Booking.com': 'B.', Airbnb: '♧', Agoda: '●', Instagram: '◎' })[name] ?? '↗'
const evidenceOpen = ref(false), evidenceRecordId = ref('')
let detailScrollTop = 0
function openEvidence(recordId) {
  detailScrollTop = content.value?.scrollTop ?? 0
  evidenceRecordId.value = recordId
  evidenceOpen.value = true
}
async function restoreDetailScroll() {
  await nextTick()
  if (content.value) content.value.scrollTop = detailScrollTop
  requestAnimationFrame(() => { if (content.value) content.value.scrollTop = detailScrollTop })
}
const DRAWER_DURATION = 280
let closeTimer, bodyState = null
function lockBody() {
  if (bodyState) return
  const root = document.documentElement, style = document.body.style
  bodyState = { rootOverflowY: root.style.overflowY, position: style.position, top: style.top, left: style.left, right: style.right, x: window.scrollX, y: window.scrollY }
  // 保留捲軸軌道並以 fixed 凍結頁面，避免視窗寬度改變造成固定背景底圖縮放與版面位移。
  if (window.innerWidth > root.clientWidth) root.style.overflowY = 'scroll'
  Object.assign(style, { position: 'fixed', top: `-${bodyState.y}px`, left: `-${bodyState.x}px`, right: '0' })
}
function restoreBody() {
  if (!bodyState) return
  const root = document.documentElement, style = document.body.style
  root.style.overflowY = bodyState.rootOverflowY
  Object.assign(style, { position: bodyState.position, top: bodyState.top, left: bodyState.left, right: bodyState.right })
  window.scrollTo({ left: bodyState.x, top: bodyState.y, behavior: 'instant' })
  bodyState = null
}
function finishClose() {
  clearTimeout(closeTimer)
  if (props.open) return
  dialog.value?.close()
  restoreBody()
  closing.value = false
}
function syncOpen(open) {
  clearTimeout(closeTimer)
  if (open) {
    closing.value = false
    activeTab.value = 'basic'
    lockBody()
    if (!dialog.value.open) dialog.value.showModal()
    if (content.value) content.value.scrollTop = 0
  } else if (dialog.value.open) {
    evidenceOpen.value = false
    closing.value = true
    closeTimer = setTimeout(finishClose, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : DRAWER_DURATION + 60)
  }
}
function selectTab(id) { activeTab.value = id }
function tabKeydown(event, index) {
  let next
  if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
  else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = tabs.length - 1
  else return
  event.preventDefault()
  activeTab.value = tabs[next].id
  dialog.value.querySelector(`#property-tab-${tabs[next].id}`).focus()
}
watch(() => props.open, syncOpen, { flush: 'post' })
watch(() => props.listing?.id, () => {
  evidenceOpen.value = false
  selectedPublicationId.value = props.listing?.representativeListingId || publications.value[0]?.id || ''
  activeTab.value = 'basic'
  if (content.value) content.value.scrollTop = 0
}, { flush: 'post' })
onMounted(() => { updateViewportWidth(); window.addEventListener('resize', updateViewportWidth); if (props.open) syncOpen(true) })
onBeforeUnmount(() => { window.removeEventListener('resize', updateViewportWidth); clearTimeout(closeTimer); dialog.value?.close(); restoreBody() })
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" :class="['detail-overlay', { 'is-closing': closing }]" :style="{ '--detail-viewport-width': viewportWidth }" aria-labelledby="listing-detail-title" @cancel.prevent="emit('close')" @click="($event.target === dialog) && emit('close')" @close="!dialog.open && props.open && emit('close')">
      <div class="detail-panel" @animationend="closing && $event.target === $event.currentTarget && finishClose()">
        <header class="detail-panel__header">
          <h2 id="listing-detail-title">查看房源詳情</h2>
          <button autofocus type="button" class="close-button" aria-label="關閉房源詳情" @click="emit('close')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
        </header>
        <div ref="content" class="detail-panel__content" :aria-busy="loading">
          <p v-if="loading" class="detail-state" role="status">正在載入房源詳情…</p>
          <div v-else-if="error" class="detail-state detail-state--error" role="alert">{{ error }} <button type="button" @click="emit('retry')">重新載入</button></div>
          <template v-else-if="listing">
            <section class="property-summary" aria-label="房源摘要">
              <PropertyImageGallery :key="selectedPublication?.id || listing.id" :images="images" :name="selectedPublication?.name || listing.name || '房源'" />
              <div class="property-summary__text">
                <h3>{{ listing.name || '—' }}</h3>
                <div class="source-platforms" role="group" aria-label="切換房源來源平台">
                  <button v-for="[platform, group] in publicationsByPlatform" :key="platform" type="button" :data-listing-id="group[0].id" :aria-pressed="selectedPublication?.platform === platform" @click="selectedPublicationId = group[0].id">
                    <span class="platform-mark" :class="{ 'platform-mark--booking': platform === 'Booking.com' }" aria-hidden="true">{{ platformMark(platform) }}</span>{{ platform }}
                  </button>
                </div>
                <label v-if="platformPublications.length > 1" class="source-publications">
                  同平台刊登
                  <select :value="selectedPublication.id" @change="selectedPublicationId = $event.target.value">
                    <option v-for="publication in platformPublications" :key="publication.id" :value="publication.id">{{ publication.name }}（{{ formatInspectionDate(publication.inspectedAt) }}）</option>
                  </select>
                </label>
                <p class="source-summary">已整合 {{ publicationsByPlatform.size }} 個平台來源</p>
                <p class="property-overall-risk" :class="`property-overall-risk--${listing.risk}`">整體風險：{{ riskLabels[listing.risk] || '未評估' }}</p>
                <p class="property-inspected">最近巡查：<time v-if="listing.inspectedAt" :datetime="listing.inspectedAt">{{ formatInspectionDate(listing.inspectedAt) }}</time><span v-else>—</span></p>
              </div>
            </section>
            <div class="property-tabs" role="tablist" aria-label="房源詳情分類">
              <button v-for="(tab, index) in tabs" :id="`property-tab-${tab.id}`" :key="tab.id" type="button" role="tab" :aria-selected="activeTab === tab.id" :aria-controls="`property-panel-${tab.id}`" :tabindex="activeTab === tab.id ? 0 : -1" @click="selectTab(tab.id)" @keydown="tabKeydown($event, index)">{{ tab.label }}</button>
            </div>
            <section :id="`property-panel-${activeTab}`" class="property-tabpanel" role="tabpanel" :aria-labelledby="`property-tab-${activeTab}`" tabindex="0">
              <KeepAlive :key="listing.id"><component :is="selectedTab.component" :listing="listing" :publication="selectedPublication" @evidence="openEvidence" /></KeepAlive>
            </section>
            <footer v-if="activeTab === 'basic'" class="detail-panel__footer">
              <a v-if="sourceUrl" class="source-button" :href="sourceUrl" target="_blank" rel="noopener noreferrer">查看來源網頁 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7m0-7L10 14M10 5H4v15h15v-6" /></svg><span class="sr-only">（另開新分頁）</span></a>
              <button v-else class="source-button" type="button" disabled title="尚未提供有效的房源來源網址">查看來源網頁 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7m0-7L10 14M10 5H4v15h15v-6" /></svg></button>
              <p class="basic-info-notice">以上資訊為巡查取得之資料，實際營業地址、位置及經營者仍須進一步查證。</p>
            </footer>
            <slot name="additional-content" :listing="listing" />
          </template>
        </div>
      </div>
    </dialog>
    <PropertyEvidenceDialog :open="evidenceOpen" :record-id="evidenceRecordId" @close="evidenceOpen = false" @closed="restoreDetailScroll" />
  </Teleport>
</template>

<style scoped lang="scss">
.basic-info-notice { margin: 0.45rem 0 0; color: var(--color-text-muted); font-size: var(--font-size-min); }
.source-publications { display: grid; gap: 0.25rem; margin-block: 0.5rem; font-size: var(--font-size-min); }
.source-publications select { width: 100%; min-height: 2rem; padding: 0.25rem; border: 1px solid #dce5ec; border-radius: 0.35rem; color: #273a50; background: #fff; text-overflow: ellipsis; }
.source-platforms { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0; }.source-platforms button { display: inline-flex; align-items: center; gap: 0.3rem; min-height: 1.85rem; max-width: 100%; padding: 0.2rem 0.4rem; border: 1px solid #dce5ec; border-radius: 0.35rem; background: #fff; color: #273a50; font-size: var(--font-size-min); cursor: pointer; overflow-wrap: anywhere; }.source-platforms button[aria-pressed="true"] { border-color: #003b82; background: #003b82; color: #fff; }.source-summary { margin: 0.3rem 0; color: #6b7884; font-size: var(--font-size-min); }.property-overall-risk { margin: 0.25rem 0; font-size: 0.85rem; color: #697381; }.property-overall-risk--high { color: #c9343b; }.property-overall-risk--medium { color: #a86200; }.property-overall-risk--low { color: #16834b; }
.detail-overlay { position: fixed; inset: 0; width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; padding: 0; margin: 0; border: 0; background: transparent; overflow: hidden; overflow: clip; color: var(--color-text); }
.detail-overlay[open] { display: flex; justify-content: flex-end; }
.detail-overlay::backdrop { background: rgb(0 0 0 / 40%); animation: backdrop-in 280ms ease-out backwards; }
.detail-panel { width: clamp(680px, 42vw, 800px); height: 100%; display: flex; flex-direction: column; min-width: 0; background: #f5fafa; box-shadow: -8px 0 28px rgb(0 0 0 / 13%); will-change: transform; backface-visibility: hidden; animation: drawer-in 280ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.detail-panel__header { display: flex; flex-shrink: 0; min-height: 4.5rem; align-items: center; justify-content: space-between; padding: 0.7rem 1.5rem; border-bottom: 1px solid #e0e9e9; }h2 { margin: 0; color: #005bbb; font-size: 1.25rem; font-weight: 700; }.close-button { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; padding: 0.5rem; border: 0; background: transparent; color: #44524f; cursor: pointer; }.close-button svg { width: 1.5rem; height: 1.5rem; fill: none; stroke: currentColor; stroke-width: 1.8; }
.detail-panel__content { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 1.5rem; }
.property-summary { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 1.5rem; padding: 1rem 1.5rem; align-items: center; }.property-summary__text { min-width: 0; overflow-wrap: anywhere; }h3 { margin: 0 0 0.3rem; color: #1c2454; font-size: 1.5rem; line-height: 1.5; }.property-platform { display: flex; align-items: center; gap: 0.5rem; color: #1c2454; font-size: 0.9rem; margin: 0; }.platform-mark { display: inline-grid; place-items: center; min-width: 1.5rem; height: 1.3rem; color: #d53466; font-weight: 700; }.platform-mark--booking { background: #003b82; color: white; border-radius: 0.25rem; font-size: 0.8rem; }.property-inspected { margin: 0.5rem 0 0; font-size: 0.75rem; color: #4d5a58; }
.property-tabs { display: flex; padding: 0 1.5rem; border-bottom: 1px solid #e0e9e9; }.property-tabs button { flex: 1; min-width: 0; padding: 0.75rem 0.25rem; min-height: 3.4rem; border: 0; border-bottom: 2px solid transparent; background: transparent; color: #44524f; font-size: 1.15rem; cursor: pointer; }.property-tabs button[aria-selected='true'] { color: var(--color-primary-700); font-weight: 700; border-bottom-color: #00aaa7; }.property-tabpanel { padding-top: 0.5rem; }
.detail-panel__footer { flex-shrink: 0; border-top: 1px solid #e0e9e9; padding: 1.5rem; padding-bottom: max(1.5rem, env(safe-area-inset-bottom)); }.source-button { display: flex; align-items: center; justify-content: center; width: 100%; gap: 0.5rem; min-height: 3.1rem; padding: 0.6rem 1rem; border: 1px solid #00aaa7; border-radius: 0.5rem; background: transparent; color: var(--color-primary-600); font-size: 1.1rem; text-decoration: none; }.source-button svg { width: 0.9rem; height: 0.9rem; fill: none; stroke: currentColor; stroke-width: 1.5; }.source-button:hover { background: var(--color-primary-100); }.source-button:disabled { opacity: 0.5; cursor: not-allowed; background: transparent; }.detail-state { padding: 3rem 1.5rem; text-align: center; }.detail-state--error { color: var(--color-danger); }
.is-closing .detail-panel { animation: drawer-out 280ms cubic-bezier(0.4, 0, 0.8, 0.4) forwards; }.is-closing::backdrop { animation: backdrop-out 280ms ease-in forwards; }
@keyframes drawer-in { from { transform: translateX(100%); } to { transform: translateX(0); } }@keyframes drawer-out { from { transform: translateX(0); } to { transform: translateX(100%); } }@keyframes backdrop-in { from { opacity: 0; } to { opacity: 1; } }@keyframes backdrop-out { from { opacity: 1; } to { opacity: 0; } }
@media (max-width: 768px) { .detail-overlay { width: var(--detail-viewport-width); max-width: var(--detail-viewport-width); }.detail-panel { width: 100%; }.detail-panel__header { padding-inline: 1rem; }.property-summary { padding: 1rem 1.25rem; gap: 1rem; }h3 { font-size: 1.15rem; }.property-platform { font-size: 0.8rem; }.property-inspected { font-size: var(--font-size-min); }.property-tabs { padding-inline: 1rem; }.property-tabs button { font-size: 1rem; }.detail-panel__footer { padding: 1rem; padding-bottom: max(1rem, env(safe-area-inset-bottom)); } }
@media (max-width: 520px) { .property-summary { grid-template-columns: minmax(0, 1fr); }.property-summary :deep(.property-gallery) { max-width: 230px; } }
@media (prefers-reduced-motion: reduce) { .detail-panel, .detail-overlay::backdrop { animation-duration: 0.01ms; } }
</style>

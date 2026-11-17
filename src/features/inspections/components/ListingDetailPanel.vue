<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { formatInspectionDate } from '../presentation'
import PropertyBasicInfo from './PropertyBasicInfo.vue'
import PropertyRiskComparison from './PropertyRiskComparison.vue'
import PropertyInspectionHistory from './PropertyInspectionHistory.vue'
import PropertyImageGallery from './PropertyImageGallery.vue'

const props = defineProps({ open: Boolean, listing: { type: Object, default: null }, loading: Boolean, error: { type: String, default: '' } })
const emit = defineEmits(['close', 'retry'])
const dialog = ref(null), content = ref(null), closing = ref(false), activeTab = ref('basic')
const tabs = [
  { id: 'basic', label: '基本資訊', component: PropertyBasicInfo },
  { id: 'risk', label: '比對與風險', component: PropertyRiskComparison },
  { id: 'history', label: '巡查記錄', component: PropertyInspectionHistory },
]
const selectedTab = computed(() => tabs.find(tab => tab.id === activeTab.value))
const images = computed(() => props.listing?.images ?? (props.listing?.image ? [props.listing.image] : []))
const sourceUrl = computed(() => {
  try {
    const url = new URL(props.listing?.sourceUrl)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch { return '' }
})
const platformMark = computed(() => ({ 'Booking.com': 'B.', Airbnb: '♧', Agoda: '●', Instagram: '◎' })[props.listing?.platform] ?? '↗')
let closeTimer, bodyState = null
function lockBody() {
  if (bodyState) return
  bodyState = { overflow: document.body.style.overflow, padding: document.body.style.paddingRight, x: window.scrollX, y: window.scrollY }
  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
  const padding = Number.parseFloat(getComputedStyle(document.body).paddingRight) || 0
  document.body.style.paddingRight = `${padding + scrollbarWidth}px`
  document.body.style.overflow = 'hidden'
}
function restoreBody() {
  if (!bodyState) return
  document.body.style.overflow = bodyState.overflow
  document.body.style.paddingRight = bodyState.padding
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
    closing.value = true
    closeTimer = setTimeout(finishClose, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260)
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
  activeTab.value = 'basic'
  if (content.value) content.value.scrollTop = 0
}, { flush: 'post' })
onMounted(() => { if (props.open) syncOpen(true) })
onBeforeUnmount(() => { clearTimeout(closeTimer); dialog.value?.close(); restoreBody() })
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" :class="['detail-overlay', { 'is-closing': closing }]" aria-labelledby="listing-detail-title" @cancel.prevent="emit('close')" @click="($event.target === dialog) && emit('close')" @close="!dialog.open && props.open && emit('close')">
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
              <PropertyImageGallery :key="listing.id" :images="images" :name="listing.name || '房源'" />
              <div class="property-summary__text">
                <h3>{{ listing.name || '—' }}</h3>
                <p class="property-platform"><span :class="['platform-mark', { 'platform-mark--booking': listing.platform === 'Booking.com' }]" aria-hidden="true">{{ platformMark }}</span>{{ listing.platform || '—' }}</p>
                <p class="property-inspected">最近巡查：<time v-if="listing.inspectedAt" :datetime="listing.inspectedAt">{{ formatInspectionDate(listing.inspectedAt) }}</time><span v-else>—</span></p>
              </div>
            </section>
            <div class="property-tabs" role="tablist" aria-label="房源詳情分類">
              <button v-for="(tab, index) in tabs" :id="`property-tab-${tab.id}`" :key="tab.id" type="button" role="tab" :aria-selected="activeTab === tab.id" :aria-controls="`property-panel-${tab.id}`" :tabindex="activeTab === tab.id ? 0 : -1" @click="selectTab(tab.id)" @keydown="tabKeydown($event, index)">{{ tab.label }}</button>
            </div>
            <section :id="`property-panel-${activeTab}`" :key="activeTab" class="property-tabpanel" role="tabpanel" :aria-labelledby="`property-tab-${activeTab}`" tabindex="0">
              <component :is="selectedTab.component" :listing="listing" />
            </section>
            <slot name="additional-content" :listing="listing" />
          </template>
        </div>
        <footer class="detail-panel__footer">
          <a v-if="!loading && !error && sourceUrl" class="source-button" :href="sourceUrl" target="_blank" rel="noopener noreferrer">查看來源網頁 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7m0-7L10 14M10 5H4v15h15v-6" /></svg><span class="sr-only">（另開新分頁）</span></a>
          <button v-else class="source-button" type="button" disabled title="尚未提供有效的房源來源網址">查看來源網頁 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7m0-7L10 14M10 5H4v15h15v-6" /></svg></button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped lang="scss">
.detail-overlay { position: fixed; inset: 0; width: 100%; max-width: 100%; height: 100dvh; max-height: 100dvh; padding: 0; margin: 0; border: 0; background: transparent; overflow: hidden; color: var(--color-text); }
.detail-overlay[open] { display: flex; justify-content: flex-end; }
.detail-overlay::backdrop { background: rgb(0 0 0 / 40%); animation: backdrop-in 240ms ease both; }
.detail-panel { width: 48.5%; height: 100%; display: flex; flex-direction: column; min-width: 0; background: #f5fafa; box-shadow: -8px 0 28px rgb(0 0 0 / 13%); animation: drawer-in 240ms ease-out both; }
.detail-panel__header { display: flex; flex-shrink: 0; min-height: 4.5rem; align-items: center; justify-content: space-between; padding: 0.7rem 1.5rem; border-bottom: 1px solid #e0e9e9; }h2 { margin: 0; color: #005bbb; font-size: 1.25rem; font-weight: 700; }.close-button { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; padding: 0.5rem; border: 0; background: transparent; color: #44524f; cursor: pointer; }.close-button svg { width: 1.5rem; height: 1.5rem; fill: none; stroke: currentColor; stroke-width: 1.8; }
.detail-panel__content { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 1.5rem; }
.property-summary { display: grid; grid-template-columns: minmax(0, 15rem) minmax(0, 1fr); gap: 1.5rem; padding: 1.5rem; align-items: center; }.property-summary__text { min-width: 0; overflow-wrap: anywhere; }h3 { margin: 0 0 0.3rem; color: #1c2454; font-size: 1.5rem; line-height: 1.5; }.property-platform { display: flex; align-items: center; gap: 0.5rem; color: #1c2454; font-size: 0.9rem; margin: 0; }.platform-mark { display: inline-grid; place-items: center; min-width: 1.5rem; height: 1.3rem; color: #d53466; font-weight: 700; }.platform-mark--booking { background: #003b82; color: white; border-radius: 0.25rem; font-size: 0.8rem; }.property-inspected { margin: 0.5rem 0 0; font-size: 0.75rem; color: #4d5a58; }
.property-tabs { display: flex; padding: 0 1.5rem; border-bottom: 1px solid #e0e9e9; }.property-tabs button { flex: 1; min-width: 0; padding: 0.75rem 0.25rem; min-height: 3.4rem; border: 0; border-bottom: 2px solid transparent; background: transparent; color: #44524f; font-size: 1.15rem; cursor: pointer; }.property-tabs button[aria-selected='true'] { color: var(--color-primary-700); font-weight: 700; border-bottom-color: #00aaa7; }.property-tabpanel { padding-top: 0.5rem; }
.detail-panel__footer { flex-shrink: 0; border-top: 1px solid #e0e9e9; padding: 1.5rem; padding-bottom: max(1.5rem, env(safe-area-inset-bottom)); }.source-button { display: flex; align-items: center; justify-content: center; width: 100%; gap: 0.5rem; min-height: 3.1rem; padding: 0.6rem 1rem; border: 1px solid #00aaa7; border-radius: 0.5rem; background: transparent; color: var(--color-primary-600); font-size: 1.1rem; text-decoration: none; }.source-button svg { width: 0.9rem; height: 0.9rem; fill: none; stroke: currentColor; stroke-width: 1.5; }.source-button:hover { background: var(--color-primary-100); }.source-button:disabled { opacity: 0.5; cursor: not-allowed; background: transparent; }.detail-state { padding: 3rem 1.5rem; text-align: center; }.detail-state--error { color: var(--color-danger); }
.is-closing .detail-panel { animation: drawer-out 240ms ease-in both; }.is-closing::backdrop { animation: backdrop-out 240ms ease both; }
@keyframes drawer-in { from { transform: translateX(100%); } to { transform: translateX(0); } }@keyframes drawer-out { from { transform: translateX(0); } to { transform: translateX(100%); } }@keyframes backdrop-in { from { opacity: 0; } to { opacity: 1; } }@keyframes backdrop-out { from { opacity: 1; } to { opacity: 0; } }
@media (max-width: 74.99rem) { .detail-panel { width: 72%; } }
@media (max-width: 47.99rem) { .detail-panel { width: 100%; }.detail-panel__header { padding-inline: 1rem; }.property-summary { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); padding: 1.25rem; gap: 1rem; }h3 { font-size: 1.15rem; }.property-platform { font-size: 0.8rem; }.property-inspected { font-size: 0.7rem; }.property-tabs { padding-inline: 1rem; }.property-tabs button { font-size: 1rem; }.detail-panel__footer { padding: 1rem; padding-bottom: max(1rem, env(safe-area-inset-bottom)); } }
@media (max-width: 23rem) { .property-summary { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .detail-panel, .detail-overlay::backdrop { animation-duration: 0.01ms; } }
</style>

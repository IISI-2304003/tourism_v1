<script setup>
import { computed, ref, watch } from 'vue'
import { formatInspectionDate } from '../presentation'

const props = defineProps({ listing: { type: Object, required: true }, publication: { type: Object, default: null } })
const shown = computed(() => props.publication ?? {})
const missing = '未提供'
const statusLabels = new Map([
  ['obtained', '已取得'], ['not_obtained', '未取得'], ['not_attempted', '尚未擷取'],
])
const acquisition = computed(() => [
  ['地址', shown.value.acquisition?.address],
  ['聯絡電話', shown.value.acquisition?.phone],
  ['刊登者', shown.value.acquisition?.host],
])
const display = value => typeof value === 'string' && value.trim() ? value.trim() : missing
const coordinates = computed(() => {
  const { latitude, longitude } = shown.value.publicationCoordinates ?? {}
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return ''
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return ''
  return `${latitude}, ${longitude}`
})
const fields = computed(() => {
  const { name, platform, host, address, floorUnit, phone, roomTypes, roomCount, price, priceUnit } = shown.value
  const amount = display(price)
  const unit = typeof priceUnit === 'string' ? priceUnit.trim() : ''
  const firstDiscovery = formatInspectionDate(props.listing.firstDiscoveredAt)
  return [
    ['房源名稱', display(name)], ['平台', display(platform)], ['刊登者／房東', display(host)],
    ['地址', display(address)], ['樓層／戶別', display(floorUnit)], ['地理座標', coordinates.value || missing],
    ['聯絡電話', display(phone)],
    ['房型', display(Array.isArray(roomTypes) ? roomTypes.join('、') : roomTypes)],
    ['房間數', Number.isInteger(roomCount) && roomCount >= 0 ? `${roomCount} 間` : missing],
    ['價格', amount !== missing && unit ? `${amount} ／ ${unit}` : amount],
    ['首次發現時間', firstDiscovery === '—' ? missing : firstDiscovery],
  ]
})

const copyMessage = ref('')
let copyVersion = 0
watch([shown, coordinates], () => {
  copyVersion++
  copyMessage.value = ''
}, { flush: 'sync' })

async function copyCoordinates() {
  const value = coordinates.value
  if (!value) return
  const version = ++copyVersion
  copyMessage.value = ''
  try {
    await navigator.clipboard.writeText(value)
    if (version === copyVersion) copyMessage.value = '已複製地理座標。'
  } catch {
    if (version === copyVersion) copyMessage.value = '無法複製地理座標，請手動選取複製。'
  }
}
</script>

<template>
  <div class="basic-info">
    <section class="acquisition" aria-label="資料取得概況">
      <h3>資料取得概況</h3>
      <ul>
        <li v-for="[label, status] in acquisition" :key="label" :class="{ 'acquisition__obtained': status === 'obtained' }">
          <span class="acquisition__icon" aria-hidden="true">{{ status === 'obtained' ? '✓' : '−' }}</span>
          {{ label }}{{ statusLabels.get(status) ?? '（狀態未提供）' }}
        </li>
      </ul>
    </section>
    <dl>
      <div v-for="[label, value] in fields" :key="label" class="basic-info__row">
        <dt>{{ label }}</dt>
        <dd>
          <div v-if="label === '地理座標' && coordinates" class="coordinates">
            <span>{{ value }}</span>
            <button type="button" class="coordinates__copy" aria-label="複製地理座標" @click="copyCoordinates">複製</button>
            <span class="coordinates__message" role="status">{{ copyMessage }}</span>
          </div>
          <template v-else>{{ value }}</template>
        </dd>
      </div>
    </dl>
  </div>
</template>

<style scoped lang="scss">
.basic-info { padding: 1rem 2.6rem 0.65rem; }
.acquisition { padding: 0.85rem 1rem; border-radius: 0.7rem; color: #263b43; background: #e1eff0; }
.acquisition h3 { margin: 0 0 0.5rem; font-size: 1rem; }
.acquisition ul { display: flex; flex-wrap: wrap; gap: 0.45rem 1.15rem; margin: 0; padding: 0; list-style: none; }
.acquisition li { display: flex; align-items: center; gap: 0.35rem; min-width: 0; max-width: 100%; color: #546475; font-size: 0.9rem; overflow-wrap: anywhere; }
.acquisition .acquisition__obtained { color: #146c49; }
.acquisition__icon { display: inline-grid; flex: none; width: 1rem; height: 1rem; place-items: center; border: 1px solid currentColor; border-radius: 50%; font-size: var(--font-size-min); line-height: 1; }
.basic-info dl { margin: 0.45rem 0 0; }
.basic-info__row { display: grid; grid-template-columns: minmax(7rem, 1fr) minmax(0, 3fr); align-items: center; gap: 0.65rem; min-height: 2.6rem; padding: 0.45rem 0; border-bottom: 1px solid #e5eded; }
dt { color: #44524f; }
dd { margin: 0; color: #1c2454; font-weight: 500; overflow-wrap: anywhere; white-space: pre-line; }
.coordinates { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.65rem; }
.coordinates__copy { min-height: 2rem; margin-inline-start: auto; padding: 0.15rem 0.55rem; border: 1px solid #b7cece; border-radius: 0.4rem; background: transparent; color: var(--color-primary-700); font: inherit; font-size: var(--font-size-min); cursor: pointer; }
.coordinates__message { width: 100%; color: var(--color-text-muted); font-size: var(--font-size-min); }
.coordinates__message:empty { margin: -0.25rem 0 0; }
@media (max-width: 768px) {
  .basic-info { padding-inline: 1.25rem; }
  .basic-info__row { font-size: 0.95rem; grid-template-columns: 6.35rem minmax(0, 1fr); }
}
</style>

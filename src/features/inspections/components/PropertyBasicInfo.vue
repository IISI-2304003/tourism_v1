<script setup>
import { computed } from 'vue'
const props = defineProps({ listing: { type: Object, required: true } })
const display = value => value === null || value === undefined || value === '' ? '—' : value
const fields = computed(() => [
  ['房源名稱', props.listing.name], ['平台', props.listing.platform],
  ['地址', props.listing.address], ['電話', props.listing.phone],
  ['房型', Array.isArray(props.listing.roomTypes) ? props.listing.roomTypes.join('、') : props.listing.roomTypes],
  ['價格', props.listing.price],
])
</script>

<template>
  <dl class="basic-info">
    <div v-for="[label, value] in fields" :key="label" class="basic-info__row">
      <dt>{{ label }}</dt><dd>{{ display(value) }}</dd>
    </div>
  </dl>
</template>

<style scoped lang="scss">
.basic-info { margin: 0; padding: 0 3.1rem; }
.basic-info__row { display: grid; grid-template-columns: minmax(6rem, 1fr) minmax(0, 2fr); gap: 1rem; padding: 1.35rem 0 0.65rem; min-height: 3.8rem; border-bottom: 1px solid #e5eded; font-size: 1.1rem; }
dt { color: #44524f; }dd { margin: 0; color: #1c2454; font-weight: 500; overflow-wrap: anywhere; white-space: pre-line; }
@media (max-width: 47.99rem) { .basic-info { padding: 0 1.25rem; }.basic-info__row { font-size: 1rem; grid-template-columns: 5rem minmax(0, 1fr); } }
</style>

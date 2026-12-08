<script setup>
import MetricCard from './MetricCard.vue'
defineProps({ metrics: { type: Array, required: true } })
</script>

<template>
  <section class="metrics" aria-labelledby="metrics-title">
    <h2 id="metrics-title" class="sr-only">巡查統計摘要</h2>
    <MetricCard v-for="metric in metrics" :key="metric.id" :metric="metric" />
  </section>
</template>

<style scoped lang="scss">
.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1.25rem;
}

@media (max-width: 89.99rem) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 39.99rem) {
  .metrics {
    grid-template-columns: 1fr;
    gap: 0.85rem;
  }
}
</style>

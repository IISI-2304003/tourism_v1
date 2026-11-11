<script setup>
import { computed } from 'vue'
import DashboardPanel from './DashboardPanel.vue'
import { useEChart } from '../composables/useEChart'

const props = defineProps({ items: { type: Array, required: true } })
const option = computed(() => ({
  animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  aria: { enabled: true, decal: { show: true }, description: '各平台不合法旅館數量圓環圖。' },
  tooltip: { trigger: 'item', formatter: '{b}<br>{c} 件（{d}%）' },
  series: [{
    name: '不合法旅館數', type: 'pie', radius: ['48%', '72%'], center: ['50%', '45%'], avoidLabelOverlap: true,
    label: { show: false }, data: props.items.map((item) => ({ value: item.count, name: item.platform, itemStyle: { color: item.color } })),
  }],
}))
const { chartElement } = useEChart(option)
</script>

<template>
  <DashboardPanel title="各平台不合法旅館統計">
    <div v-if="items.length" ref="chartElement" class="chart" role="img" aria-label="各平台不合法旅館數量圓環圖"></div>
    <ul v-if="items.length" class="legend">
      <li v-for="item in items" :key="item.platform"><span class="dot" :style="{ background: item.color }" aria-hidden="true"></span><span>{{ item.platform }}</span><strong>{{ item.count.toLocaleString() }}</strong></li>
    </ul>
    <p v-else class="empty">目前沒有平台統計資料</p>
    <details v-if="items.length" class="data-table"><summary>查看表格資料</summary>
      <table><caption>各平台不合法旅館統計</caption><thead><tr><th scope="col">平台</th><th scope="col">數量</th></tr></thead><tbody><tr v-for="item in items" :key="item.platform"><th scope="row">{{ item.platform }}</th><td>{{ item.count.toLocaleString() }}</td></tr></tbody></table>
    </details>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.chart { width: 100%; height: 8.7rem; padding-top: 0.3rem; }
.legend { margin: -0.35rem 1.2rem 0; padding: 0; list-style: none; }
.legend li { display: grid; grid-template-columns: 0.5rem 1fr auto; align-items: center; gap: 0.45rem; font-size: 0.69rem; }
.dot { width: 0.42rem; height: 0.42rem; border-radius: 50%; }.legend strong { font-weight: 500; }
.data-table { margin: 0.2rem 1rem 0.65rem; font-size: 0.7rem; }.data-table summary { min-height: 2rem; color: var(--color-primary-700); font-weight: 700; cursor: pointer; }
table { width: 100%; border-collapse: collapse; } caption { font-weight: 700; } th, td { padding: 0.25rem; border-top: 1px solid #dce4e3; text-align: left; }
.empty { min-height: 10rem; padding: 3rem 1rem; color: var(--color-text-muted); text-align: center; }
</style>

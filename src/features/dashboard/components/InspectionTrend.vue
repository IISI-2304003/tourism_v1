<script setup>
import { computed } from 'vue'
import DashboardPanel from './DashboardPanel.vue'
import { useEChart } from '../composables/useEChart'

const props = defineProps({ items: { type: Array, required: true } })
const option = computed(() => ({
  animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  aria: { enabled: true, decal: { show: true }, description: '近六個月巡查筆數與疑似非法房源數趨勢圖。' },
  tooltip: { trigger: 'axis' },
  legend: { top: 0, right: 0, itemWidth: 12, itemHeight: 8, textStyle: { fontSize: 9 } },
  grid: { left: 10, right: 12, top: 35, bottom: 20, containLabel: true },
  xAxis: { type: 'category', boundaryGap: false, data: props.items.map((item) => item.month), axisLabel: { fontSize: 9 }, axisLine: { lineStyle: { color: '#aeb9b7' } } },
  yAxis: [
    { type: 'value', show: false, min: 6500 },
    { type: 'value', show: false, min: 100 },
  ],
  series: [
    { name: '巡查筆數', type: 'line', smooth: true, data: props.items.map((item) => item.inspected), symbolSize: 5, lineStyle: { color: '#0877d1', width: 2 }, itemStyle: { color: '#0877d1' } },
    { name: '疑似房源數', type: 'line', smooth: true, yAxisIndex: 1, data: props.items.map((item) => item.suspected), symbolSize: 5, lineStyle: { color: '#009f9a', width: 2 }, itemStyle: { color: '#009f9a' } },
  ],
}))
const { chartElement } = useEChart(option)
</script>

<template>
  <DashboardPanel title="近 6 個月巡查趨勢">
    <div v-if="items.length" ref="chartElement" class="chart" role="img" aria-label="近六個月巡查與疑似房源趨勢折線圖"></div>
    <p v-else class="empty">目前沒有趨勢資料</p>
    <details v-if="items.length" class="data-table"><summary>查看圖表資料</summary>
      <table><caption>近六個月巡查趨勢</caption><thead><tr><th scope="col">月份</th><th scope="col">巡查筆數</th><th scope="col">疑似房源</th></tr></thead>
        <tbody><tr v-for="item in items" :key="item.month"><th scope="row">{{ item.month }}</th><td>{{ item.inspected.toLocaleString() }}</td><td>{{ item.suspected.toLocaleString() }}</td></tr></tbody>
      </table>
    </details>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.chart { width: 100%; height: 12rem; padding: 0.5rem 0.7rem 0; }
.data-table { margin: -0.4rem 1.1rem 0.7rem; font-size: 0.7rem; }
.data-table summary { min-height: 2.2rem; padding: 0.4rem; color: var(--color-primary-700); font-weight: 700; cursor: pointer; }
table { width: 100%; border-collapse: collapse; } caption { font-weight: 700; } th, td { padding: 0.25rem; border-top: 1px solid #dce4e3; text-align: left; }
.empty { min-height: 10rem; padding: 3rem 1rem; color: var(--color-text-muted); text-align: center; }
</style>

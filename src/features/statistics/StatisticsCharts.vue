<script setup>
import { computed } from 'vue'
import { RISK_LABELS } from '@/domain/inspectionContracts'
import { useEChart } from '@/features/dashboard/composables/useEChart'
import StatisticsRanking from './StatisticsRanking.vue'

const props = defineProps({ result: { type: Object, required: true }, expandCities: Boolean })
const riskColors = { high: '#df303b', medium: '#f29a13', low: '#169c52', unassessed: '#758194' }
const riskRows = computed(() => props.result.riskDistribution.map(row => ({
  ...row, name: RISK_LABELS[row.level], color: riskColors[row.level],
})))
const cityRows = computed(() => props.result.counties.map(row => ({ ...row, name: row.city })))
const platformMarks = { booking: 'B.', airbnb: '▲', agoda: '●' }
const platformRows = computed(() => props.result.platformStats.map(row => ({
  ...row, name: row.platform, mark: platformMarks[row.platformId],
})))
const percentageLabel = value => Number.isFinite(value) ? `${value.toFixed(2)}%` : '—'
const trendOption = computed(() => {
  const trend = props.result.trend
  const spansYears = new Set(trend.map(row => row.yearMonth.slice(0, 4))).size > 1
  return {
    color: ['#347af2'],
    aria: { enabled: true },
    grid: { left: 12, right: 25, top: 20, bottom: 12, outerBoundsMode: 'same' },
    tooltip: {
      trigger: 'axis',
      confine: true,
      renderMode: 'richText',
      textStyle: { fontSize: 12 },
      formatter: ([point]) => point ? `${trend[point.dataIndex].yearMonth}\n新增疑似房源數  ${point.value} 個` : '',
    },
    xAxis: { type: 'category', data: trend.map(row => spansYears ? row.yearMonth : row.month), axisLabel: { fontSize: 12 } },
    yAxis: { type: 'value', minInterval: 1, axisLabel: { fontSize: 12 } },
    series: [{ name: '新增疑似房源數', type: 'line', symbol: 'emptyCircle', symbolSize: 7, data: trend.map(row => row.count) }],
  }
})
const riskOption = computed(() => ({
  aria: { enabled: true },
  tooltip: {
    trigger: 'item', confine: true, renderMode: 'richText', textStyle: { fontSize: 12 },
    formatter: ({ name, value, dataIndex }) => `${name}  ${value} 個（${percentageLabel(riskRows.value[dataIndex].percentage)}）`,
  },
  series: [{
    type: 'pie', radius: ['58%', '86%'], label: { show: false }, labelLine: { show: false },
    itemStyle: { borderColor: '#fff', borderWidth: 1 },
    data: riskRows.value.map(row => ({ name: row.name, value: row.count, itemStyle: { color: row.color } })),
  }],
}))
const { chartElement: trendElement } = useEChart(trendOption)
const { chartElement: riskElement } = useEChart(riskOption)
</script>

<template>
  <div class="statistics-charts">
    <section class="statistics-card" aria-labelledby="discovery-trend-heading">
      <header>
        <h2 id="discovery-trend-heading">新增疑似房源趨勢</h2>
        <span class="trend-legend"><i aria-hidden="true" />新增疑似房源數（個）</span>
      </header>
      <div ref="trendElement" class="trend-chart" :class="{ 'chart-hidden': !result.denominators.properties }" />
      <p v-if="!result.denominators.properties" class="statistics-empty" role="status">無符合條件的資料</p>
    </section>
    <section class="statistics-card" aria-labelledby="risk-distribution-heading">
      <header>
        <h2 id="risk-distribution-heading">風險等級分布</h2>
        <span>巡查房源母數 {{ result.denominators.properties.toLocaleString() }} 個</span>
      </header>
      <div class="risk-layout" :class="{ 'chart-hidden': !result.denominators.properties }">
        <div ref="riskElement" class="risk-chart" />
        <ul>
          <li v-for="row in riskRows" :key="row.level">
            <i :style="{ backgroundColor: row.color }" aria-hidden="true" />
            <span>{{ row.name }}</span>
            <strong>{{ row.count.toLocaleString() }} 個</strong>
            <span>（{{ percentageLabel(row.percentage) }}）</span>
          </li>
        </ul>
      </div>
      <p v-if="!result.denominators.properties" class="statistics-empty" role="status">無符合條件的資料</p>
    </section>
    <StatisticsRanking id="city-suspected-distribution" title="各縣市疑似房源分布" :rows="cityRows" noun="縣市" unit="個"
      :initially-expanded="expandCities" :unknown-row="result.unknownCounty" scroll-expanded />
    <StatisticsRanking id="platform-suspected-distribution" title="各平台疑似房源刊登統計" :rows="platformRows" noun="平台" :unit="result.units.platformStats" :denominator="result.denominators.publications" />
  </div>
</template>

<style scoped lang="scss">
.statistics-charts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.statistics-card { position: relative; min-width: 0; padding: 1.25rem; border-radius: 1rem; background: rgb(255 255 255 / 95%); box-shadow: var(--shadow-card); scroll-margin-top: 1rem; }
.statistics-card :deep(header), .statistics-card > header { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 0.35rem 0.7rem; padding-bottom: 0.7rem; border-bottom: 1px solid #e0e7e6; }
.statistics-card :deep(h2), .statistics-card h2 { margin: 0; font-size: 1rem; }
.statistics-card :deep(header > span), .statistics-card > header > span { color: var(--color-text-muted); font-size: 0.805rem; }
.statistics-empty, :deep(.statistics-empty) { padding: 2rem 0; color: var(--color-text-muted); text-align: center; font-size: 0.9rem; }
.trend-legend { display: inline-flex; align-items: center; gap: 0.4rem; }
.trend-legend i, .risk-layout i { display: block; width: 0.65rem; height: 0.65rem; border-radius: 50%; background: #347af2; }
.trend-chart { height: 13rem; }
.risk-layout { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.5rem; }
.risk-chart { height: 13rem; }
.chart-hidden { position: absolute; inset-inline: 1.25rem; visibility: hidden; pointer-events: none; }
ul { display: grid; gap: 0.65rem; padding: 0; margin: 0; list-style: none; }
li { display: grid; grid-template-columns: auto minmax(3.3rem, 1fr) auto auto; align-items: center; gap: 0.35rem; font-size: 0.85rem; }
li > span:last-child { color: var(--color-text-muted); }
@media (max-width: 59.99rem) { .statistics-charts { grid-template-columns: 1fr; } }
@media (max-width: 29.99rem) { .risk-layout { grid-template-columns: 1fr; } ul { justify-content: center; } }
</style>

import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, PieChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, PieChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

export function useEChart(option) {
  const chartElement = ref(null)
  const chart = shallowRef(null)
  let resizeObserver

  onMounted(() => {
    if (!chartElement.value) return
    chart.value = echarts.init(chartElement.value)
    chart.value.setOption({ ...option.value, textStyle: { ...option.value.textStyle, fontSize: Math.max(12, option.value.textStyle?.fontSize ?? 12) } })
    resizeObserver = new ResizeObserver(() => chart.value?.resize())
    resizeObserver.observe(chartElement.value)
  })
  watch(option, (nextOption) => chart.value?.setOption({ ...nextOption, textStyle: { ...nextOption.textStyle, fontSize: Math.max(12, nextOption.textStyle?.fontSize ?? 12) } }, true), { deep: true })
  onBeforeUnmount(() => { resizeObserver?.disconnect(); chart.value?.dispose() })
  return { chartElement }
}

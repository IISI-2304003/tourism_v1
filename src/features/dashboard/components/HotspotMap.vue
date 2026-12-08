<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
// Leaflet.heat 0.2.0 註冊在 UMD 版 Leaflet 提供的 window.L。
import L from 'leaflet/dist/leaflet-src.js'
import 'leaflet/dist/leaflet.css'
import { getLocalCountyBoundaries } from '@/services/dashboardService'

const props = defineProps({ hotspots: { type: Array, required: true } })
defineEmits(['retry'])
const mapElement = ref(null)
const mapStatus = ref('loading')

const initialCenter = [23.7, 120.85]
const initialZoom = 6.25
const initialBounds = [[21.89, 119.5], [25.3, 122.02]]
const colorStops = [[0.1, '#2385ba'], [0.35, '#35d8d0'], [0.55, '#ffe11f'], [0.8, '#ff7a18'], [1, '#d71936']]
const gradient = Object.fromEntries(colorStops)
const legendGradient = `linear-gradient(to right, ${colorStops.map(([stop, color]) => `${color} ${stop * 100}%`).join(', ')})`
const heatOptions = { radius: 18, blur: 14, maxZoom: 7, minOpacity: 0.04, gradient }
const controller = new AbortController()
const majorCountyCodes = new Set(['TW-TPE', 'TW-NWT', 'TW-TAO', 'TW-TXG', 'TW-TNN', 'TW-KHH'])
const countyLabels = []
let map
let hotspotLayer
let resizeObserver
let isDefaultView = true
let updatingView = false

function ringArea(ring) {
  return ring.reduce((total, point, index) => {
    const next = ring[(index + 1) % ring.length]
    return total + point[0] * next[1] - next[0] * point[1]
  }, 0) / 2
}

function largestOuterRing(geometry) {
  const rings = geometry.type === 'Polygon'
    ? [geometry.coordinates[0]]
    : geometry.coordinates.map((polygon) => polygon[0])

  return rings.reduce((largest, ring) => (
    Math.abs(ringArea(ring)) > Math.abs(ringArea(largest)) ? ring : largest
  ))
}

function ringCentroid(ring) {
  let crossSum = 0
  let longitudeSum = 0
  let latitudeSum = 0

  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length]
    const cross = point[0] * next[1] - next[0] * point[1]
    crossSum += cross
    longitudeSum += (point[0] + next[0]) * cross
    latitudeSum += (point[1] + next[1]) * cross
  })

  if (Math.abs(crossSum) < Number.EPSILON) {
    const [longitude, latitude] = ring.reduce(
      ([lngTotal, latTotal], point) => [lngTotal + point[0], latTotal + point[1]],
      [0, 0],
    )
    return [latitude / ring.length, longitude / ring.length]
  }

  return [latitudeSum / (3 * crossSum), longitudeSum / (3 * crossSum)]
}

function addCountyLabel(feature) {
  const code = feature.properties?.COUNTYCODE
  const name = feature.properties?.COUNTYNAME
  if (!name || !feature.geometry) return

  const content = document.createElement('span')
  content.textContent = name

  const tooltip = L.tooltip({
    permanent: true,
    direction: 'center',
    className: 'county-label',
    opacity: 1,
    interactive: false,
  })
    .setLatLng(ringCentroid(largestOuterRing(feature.geometry)))
    .setContent(content)
    .addTo(map)

  countyLabels.push({ tooltip, isMajor: majorCountyCodes.has(code) })
}

function updateCountyLabelVisibility() {
  const showAll = map.getZoom() >= 7
  countyLabels.forEach(({ tooltip, isMajor }) => {
    tooltip.getElement()?.classList.toggle('is-hidden', !showAll && !isMajor)
  })
}

function heatPoints(hotspots) {
  return hotspots.map(({ latitude, longitude, weight }) => [latitude, longitude, weight])
}

function resetView() {
  if (!map) return
  if (mapElement.value.querySelector('.leaflet-zoom-anim')) {
    map.off('zoomend', resetView)
    map.once('zoomend', resetView)
    return
  }
  updatingView = true
  map.invalidateSize({ animate: false })
  map.fitBounds(initialBounds, { padding: [1, map.getSize().y * 0.0875], reset: true })
  isDefaultView = true
  updatingView = false
}

function addLocalBoundaries(geoJson) {
  L.geoJSON(geoJson, {
    style: (feature) => ({
      fillColor: majorCountyCodes.has(feature?.properties?.COUNTYCODE) ? '#d8edc9' : '#e9f3dc',
      fillOpacity: 0.96,
      color: '#ffffff',
      opacity: 0.95,
      weight: 1.1,
    }),
    onEachFeature: addCountyLabel,
  }).addTo(map)

  updateCountyLabelVisibility()
}

onMounted(async () => {
  map = L.map(mapElement.value, {
    center: initialCenter,
    zoom: initialZoom,
    zoomSnap: 0,
    zoomDelta: 0.25,
    minZoom: 5.3,
    maxZoom: 13,
    maxBounds: [[21.2, 117.4], [26.7, 123.1]],
    maxBoundsViscosity: 1,
    trackResize: false,
    zoomControl: true,
    attributionControl: true,
    keyboard: true,
  })

  resetView()
  map.on('movestart', () => {
    if (!updatingView) isDefaultView = false
  })
  resizeObserver = new ResizeObserver(() => {
    if (isDefaultView) resetView()
    else map.invalidateSize({ animate: false })
  })
  resizeObserver.observe(mapElement.value)
  map.attributionControl.setPrefix(false)
  map.attributionControl.addAttribution('行政區界：內政部國土測繪中心')
  map.on('zoomend', updateCountyLabelVisibility)

  try {
    const [geoJson] = await Promise.all([
      getLocalCountyBoundaries({ signal: controller.signal }),
      import('leaflet.heat'),
    ])
    if (controller.signal.aborted) return
    addLocalBoundaries(geoJson)
    hotspotLayer = L.heatLayer(heatPoints(props.hotspots), heatOptions).addTo(map)
    mapStatus.value = 'ready'
  } catch (error) {
    if (controller.signal.aborted) return
    console.error('Leaflet map data:', error)
    mapStatus.value = 'error'
  }
})

watch(() => props.hotspots, hotspots => hotspotLayer?.setLatLngs(heatPoints(hotspots)))

onBeforeUnmount(() => {
  controller.abort()
  resizeObserver?.disconnect()
  // 0.2.0 移除圖層時會解除地圖事件，但不會取消待繪製的影格。
  L.Util.cancelAnimFrame(hotspotLayer?._frame)
  hotspotLayer?.remove()
  map?.off('zoomend', updateCountyLabelVisibility)
  map?.remove()
  countyLabels.length = 0
  hotspotLayer = undefined
  map = undefined
})
</script>

<template>
  <section class="map-card" aria-labelledby="map-title">
    <h2 id="map-title" class="sr-only">台灣巡查熱區地圖</h2>
    <div ref="mapElement" class="map" aria-label="台灣疑似非法旅宿熱區互動地圖"></div>
    <button type="button" class="map-reset" aria-label="返回臺灣預設視野" title="返回臺灣預設視野" @click="resetView">
      <span aria-hidden="true">⌖</span>
    </button>
    <details class="accessible-data">
      <summary>查看熱區文字資料</summary>
      <table>
        <caption>台灣巡查熱區資料</caption>
        <thead>
          <tr>
            <th scope="col">縣市</th>
            <th scope="col">疑似房源</th>
            <th scope="col">座標來源</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in hotspots" :key="item.propertyId">
            <th scope="row">{{ item.city || '未知縣市' }}</th>
            <td>{{ item.weight }} 個</td>
            <td>{{ item.precision === 'synthetic' ? '模擬座標' : item.precision ? '來源座標' : '未提供' }}</td>
          </tr>
        </tbody>
      </table>
    </details>
    <div v-if="mapStatus === 'ready' && hotspots.length" class="legend">
      <strong>房源集中程度</strong>
      <div class="legend__scale" aria-label="集中程度由低至高">
        <span>低</span><span class="legend__bar" :style="{ background: legendGradient }"></span><span>高</span>
      </div>
      <p>熱點顏色代表疑似房源集中程度，非風險等級。</p>
    </div>
    <p v-if="mapStatus === 'loading'" class="map-message" role="status">地圖載入中</p>
    <div v-else-if="mapStatus === 'error'" class="map-message" role="alert">
      <p>地圖載入失敗</p>
      <button type="button" class="map-retry" @click="$emit('retry')">重新載入</button>
    </div>
    <p v-else-if="!hotspots.length" class="map-message" role="status">目前無可定位之疑似房源</p>
  </section>
</template>

<style scoped lang="scss">
.map-card {
  position: relative;
  height: 100%;
  min-height: 49rem;
  overflow: hidden;
  border-radius: 1rem;
  background: #d9efff;
  box-shadow: var(--shadow-card);
}

.map {
  position: absolute;
  inset: 0;
  background: #9fd4f3;
}

.map:focus-visible {
  outline: 3px solid var(--color-focus);
  outline-offset: -3px;
}

.map :deep(.leaflet-control-zoom a:focus-visible),
.map :deep(.leaflet-control-attribution a:focus-visible) {
  outline: 3px solid var(--color-focus);
  outline-offset: -2px;
}

.map :deep(.leaflet-interactive) {
  vector-effect: non-scaling-stroke;
}

.map :deep(.leaflet-heatmap-layer) {
  /* Leaflet 的 SVG 底圖在同一 pane 使用 z-index: 200。 */
  z-index: 210;
  opacity: 0.82;
  pointer-events: none;
}

.map-reset {
  position: absolute;
  z-index: 500;
  inset: 5rem auto auto 0.625rem;
  width: 2.125rem;
  height: 2.125rem;
  padding: 0;
  border: 2px solid rgb(0 0 0 / 20%);
  border-radius: 0.25rem;
  background: white;
  color: #344341;
  font-size: 1.25rem;
  cursor: pointer;
}

.map :deep(.county-label) {
  border: 0;
  box-shadow: none;
  color: #344341;
  background: transparent;
  font-size: 12px;
  font-weight: 700;
  text-shadow: -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff, 0 0 3px #fff;
  white-space: nowrap;
  pointer-events: none;
}

.map :deep(.county-label::before) {
  display: none;
}

.map :deep(.county-label.is-hidden) {
  display: none;
}

.map :deep(.leaflet-control-attribution) {
  color: #344341;
  background: rgb(255 255 255 / 85%);
  font-size: var(--font-size-min);
}

.legend {
  position: absolute;
  z-index: 500;
  inset: auto auto 1.15rem 0.85rem;
  display: grid;
  width: min(11rem, 55%);
  gap: 0.3rem;
  padding: 0.55rem;
  border-radius: 0.45rem;
  background: rgb(255 255 255 / 92%);
  font-size: var(--font-size-min);
}

.legend__bar {
  height: 0.55rem;
  border-radius: 0.3rem;
}

.legend__scale {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 0.35rem;
}

.legend p, .map-message p { margin: 0; }
.map-retry { margin-top: 0.35rem; cursor: pointer; }

.map-message {
  position: absolute;
  z-index: 700;
  inset: 50% auto auto 50%;
  margin: 0;
  padding: 0.7rem 1rem;
  border-radius: 0.4rem;
  background: rgb(255 255 255 / 94%);
  transform: translate(-50%, -50%);
  text-align: center;
}

.accessible-data {
  position: absolute;
  z-index: 700;
  inset: 2.7rem 0.8rem auto auto;
  max-width: calc(100% - 7rem);
  border-radius: 0.4rem;
  background: rgb(255 255 255 / 96%);
  font-size: 0.75rem;
}

.accessible-data summary {
  min-height: 2.6rem;
  padding: 0.6rem 0.8rem;
  color: var(--color-primary-700);
  font-weight: 700;
  cursor: pointer;
}

.accessible-data table {
  width: 100%;
  padding: 0 0.6rem 0.6rem;
  border-collapse: collapse;
}

.accessible-data caption {
  padding: 0.4rem;
  font-weight: 700;
}

.accessible-data th,
.accessible-data td {
  padding: 0.3rem 0.45rem;
  border-top: 1px solid #dce4e3;
  text-align: left;
}

@media (max-width: 74.99rem) {
  .map-card { min-height: 38rem; }
}

@media (max-width: 47.99rem) {
  .map-card { min-height: 32rem; }
  .accessible-data { max-width: calc(100% - 1.6rem); }
}

@media (min-width: 85rem) and (max-height: 70rem) {
  .map-card { min-height: 46rem; }
}
</style>

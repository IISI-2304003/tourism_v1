<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const props = defineProps({ hotspots: { type: Array, required: true } })
const mapElement = ref(null)
const mapStatus = ref('loading')

const majorCountyCodes = new Set(['TW-TPE', 'TW-NWT', 'TW-TAO', 'TW-TXG', 'TW-TNN', 'TW-KHH'])
const countyLabels = []
let map
let hotspotLayer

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

function renderHotspots() {
  if (!map) return
  hotspotLayer?.clearLayers()

  props.hotspots.forEach((hotspot) => {
    // 第一階段相容共同座標資料；不再由風險值決定點大小。Leaflet.heat 於第五階段接入。
    const size = 40
    const element = document.createElement('span')
    element.className = 'hotspot'
    element.style.width = `${size}px`
    element.style.height = `${size}px`

    const icon = L.divIcon({
      html: element,
      className: 'hotspot-icon',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    })

    L.marker([hotspot.latitude, hotspot.longitude], {
      icon,
      interactive: false,
      keyboard: false,
      pane: 'markerPane',
    }).addTo(hotspotLayer)
  })
}

async function loadLocalBoundaries() {
  const response = await fetch(`${import.meta.env.BASE_URL}data/taiwan-counties.geojson`)
  if (!response.ok) throw new Error(`GeoJSON ${response.status}`)

  const geoJson = await response.json()
  if (!Array.isArray(geoJson.features) || !geoJson.features.length) {
    throw new Error('GeoJSON is empty')
  }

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
  await nextTick()

  map = L.map(mapElement.value, {
    center: [23.7, 120.85],
    zoom: 6.25,
    zoomSnap: 0.25,
    zoomDelta: 0.25,
    minZoom: 5.3,
    maxZoom: 13,
    maxBounds: [[21.2, 117.4], [26.7, 123.1]],
    maxBoundsViscosity: 1,
    zoomControl: true,
    attributionControl: true,
    keyboard: true,
  })

  map.attributionControl.setPrefix(false)
  map.attributionControl.addAttribution('行政區界：內政部國土測繪中心')
  hotspotLayer = L.layerGroup().addTo(map)
  map.on('zoomend', updateCountyLabelVisibility)

  try {
    await loadLocalBoundaries()
    renderHotspots()
    mapStatus.value = 'ready'
  } catch (error) {
    console.error('Leaflet map data:', error)
    mapStatus.value = 'error'
  }
})

watch(() => props.hotspots, renderHotspots, { deep: true })

onBeforeUnmount(() => {
  map?.remove()
  map = undefined
})
</script>

<template>
  <section class="map-card" aria-labelledby="map-title">
    <h2 id="map-title" class="sr-only">台灣巡查熱區地圖</h2>
    <div ref="mapElement" class="map" aria-label="台灣疑似非法旅宿熱區互動地圖"></div>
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
          <tr v-for="item in hotspots" :key="item.id">
            <th scope="row">{{ item.city }}</th>
            <td>{{ item.count }} 個</td>
            <td>{{ item.precision === 'synthetic' ? '模擬座標' : '來源座標' }}</td>
          </tr>
        </tbody>
      </table>
    </details>
    <div class="legend" aria-hidden="true"><strong>疑似房源熱點</strong><span class="legend__bar"></span><small><span>高</span><span>低</span></small></div>
    <p v-if="mapStatus === 'loading'" class="map-message" role="status">地圖載入中</p>
    <p v-else-if="mapStatus === 'error'" class="map-message" role="status">本機行政區資料無法載入，熱區資料請參閱下方表格。</p>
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

.map :deep(.hotspot-icon) {
  border: 0;
  background: transparent;
}

.map :deep(.hotspot) {
  display: block;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(219 18 48 / 95%) 0 8%, rgb(255 95 25 / 80%) 18%, rgb(255 224 31 / 58%) 44%, rgb(255 224 31 / 0%) 72%);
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
  width: 6.2rem;
  padding: 0.75rem;
  border-radius: 0.45rem;
  background: rgb(255 255 255 / 92%);
  font-size: var(--font-size-min);
}

.legend__bar {
  width: 0.75rem;
  height: 5.5rem;
  margin: 0.5rem 0;
  border-radius: 0.3rem;
  background: linear-gradient(#d71936, #ff7a18, #ffe11f, #35d8d0);
}

.legend small {
  display: flex;
  position: absolute;
  top: 2.25rem;
  left: 2rem;
  width: 0.75rem;
  height: 5.5rem;
  flex-direction: column;
  justify-content: space-between;
}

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
  inset: 0.8rem 0.8rem auto auto;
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

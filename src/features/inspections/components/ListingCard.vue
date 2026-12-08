<script setup>
import { ref, watch, computed } from 'vue'
import { riskLabels, formatInspectionDate } from '../presentation'
const props = defineProps({ listing: { type: Object, required: true }, recentOnly: Boolean })
const sources = computed(() => [...new Set(props.listing.platforms?.length ? props.listing.platforms : [props.listing.platform].filter(Boolean))])
const platformClass = name => ({ 'Booking.com': 'booking', Airbnb: 'airbnb', Agoda: 'agoda', Instagram: 'instagram' })[name] || 'other'
const timeValue = computed(() => props.recentOnly ? props.listing.firstDiscoveredAt : props.listing.inspectedAt)
defineEmits(['detail'])
const imageFailed = ref(false)
watch(() => props.listing.image, () => { imageFailed.value = false })
</script>

<template>
  <article class="listing-card">
    <div class="listing-card__photo">
      <img v-if="listing.image && !imageFailed" :src="listing.image" :alt="`${listing.name}外觀示意照片`" loading="lazy" decoding="async" @error="imageFailed = true">
      <div v-else class="listing-card__placeholder" role="img" :aria-label="`${listing.name}暫無房源圖片`"><span aria-hidden="true">▧</span>暫無房源圖片</div>
      <span :class="['risk-badge', `risk-badge--${listing.risk}`]">● {{ riskLabels[listing.risk] }}</span>
    </div>
    <div class="listing-card__body">
      <h3>{{ listing.name }}</h3>
      <ul class="platforms" aria-label="房源平台來源"><li v-for="name in sources.slice(0, 3)" :key="name" :class="['platform-tag', `platform-tag--${platformClass(name)}`]">{{ name }}</li><li v-if="sources.length > 3" class="platform-more" :title="sources.slice(3).join('、')">+{{ sources.length - 3 }}<span class="sr-only"> 個來源：{{ sources.slice(3).join('、') }}</span></li></ul>
      <p class="address">{{ listing.city }}{{ listing.district }}<br>{{ listing.address.replace(listing.city + listing.district, '') }}</p>
      <footer>
        <div class="listing-card__time"><span>{{ recentOnly ? '首次發現時間' : '最近巡查時間' }}</span><time :datetime="timeValue">{{ formatInspectionDate(timeValue) }}</time></div>
        <button type="button" :aria-label="`查看${listing.name}詳情`" @click="$emit('detail', listing.id)">查看詳情</button>
      </footer>
    </div>
  </article>
</template>

<style scoped lang="scss">
.listing-card { min-width: 0; overflow: hidden; border: 1px solid #e7eae9; border-radius: 1rem; background: #fff; box-shadow: 0 2px 4px rgb(0 0 0 / 7%); display: flex; flex-direction: column; }
.listing-card__photo { position: relative; flex-shrink: 0; aspect-ratio: 1.55; overflow: hidden; background: #e6eeed; }
img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.listing-card__placeholder { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #536663; font-size: 0.8rem; }.listing-card__placeholder span { font-size: 2rem; line-height: 1.2; }
.risk-badge { position: absolute; top: 0.5rem; left: 0.5rem; background: #fff; border-radius: 0.3rem; padding: 0.2rem 0.5rem; font-size: 0.75rem; font-weight: 700; }
.risk-badge--unassessed { color: #5c6865; }.risk-badge--high { color: #be2632; }.risk-badge--medium { color: #835300; }.risk-badge--low { color: #116e42; }
.listing-card__body { padding: 1rem; display: flex; flex-direction: column; flex: 1; }
h3 { margin: 0 0 0.25rem; font-size: 1.1rem; line-height: 1.4; min-height: 2.8em; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
p { margin: 0; font-size: 0.8rem; color: var(--color-text-muted); }.platforms { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 0.3rem; min-height: 3rem; margin: 0; padding: 0; list-style: none; }.platform-tag, .platform-more { max-width: 100%; padding: 0.1rem 0.3rem; border-radius: 0.25rem; color: white; font-size: var(--font-size-min); line-height: 1.5; overflow-wrap: anywhere; }.platform-tag--booking { background: #003b82; }.platform-tag--airbnb { background: #ce344a; }.platform-tag--agoda { background: #008263; }.platform-tag--instagram { background: #8836a8; }.platform-tag--other { background: #536663; }.platform-more { background: #edf1f0; color: #536663; }.address { margin-block: 0.55rem 0.75rem; }
footer { border-top: 1px solid #edf0ef; padding-top: 0.75rem; margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; }footer div { min-width: 0; font-size: var(--font-size-min); color: var(--color-text-muted); }time { display: block; }
button { flex-shrink: 0; white-space: nowrap; min-height: 2rem; padding: 0.25rem 0.65rem; border: 1px solid #bccac8; border-radius: 0.45rem; background: white; color: #374744; font-size: 0.75rem; cursor: pointer; }button:hover { background: var(--color-primary-100); }
</style>

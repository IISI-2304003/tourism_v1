<script setup>
import { riskLabels, formatInspectionDate } from '../presentation'
defineProps({ listing: { type: Object, required: true } })
defineEmits(['detail'])
</script>

<template>
  <article class="listing-card">
    <div class="listing-card__photo">
      <img :src="listing.image" :alt="`${listing.name}外觀示意照片`" loading="lazy" @error="$event.target.hidden = true">
      <span :class="['risk-badge', `risk-badge--${listing.risk}`]">● {{ riskLabels[listing.risk] }}</span>
    </div>
    <div class="listing-card__body">
      <h3>{{ listing.name }}</h3>
      <p class="platform"><span aria-hidden="true">{{ listing.platform === 'Booking.com' ? '▣' : '◇' }}</span> {{ listing.platform }}</p>
      <p class="address">{{ listing.city }}{{ listing.district }}<br>{{ listing.address.replace(listing.city + listing.district, '') }}</p>
      <footer>
        <div>最近巡查時間<time :datetime="listing.inspectedAt">{{ formatInspectionDate(listing.inspectedAt) }}</time></div>
        <button type="button" :aria-label="`查看${listing.name}詳情`" @click="$emit('detail', listing.id)">查看詳情</button>
      </footer>
    </div>
  </article>
</template>

<style scoped lang="scss">
.listing-card { min-width: 0; overflow: hidden; border: 1px solid #e7eae9; border-radius: 1rem; background: #fff; box-shadow: 0 2px 4px rgb(0 0 0 / 7%); display: flex; flex-direction: column; }
.listing-card__photo { position: relative; aspect-ratio: 1.55; background: #e6eeed; }
img { width: 100%; height: 100%; object-fit: cover; display: block; }
.risk-badge { position: absolute; top: 0.5rem; left: 0.5rem; background: #fff; border-radius: 0.3rem; padding: 0.2rem 0.5rem; font-size: 0.75rem; font-weight: 700; }
.risk-badge--high { color: #be2632; }.risk-badge--medium { color: #835300; }.risk-badge--low { color: #116e42; }
.listing-card__body { padding: 1rem; display: flex; flex-direction: column; flex: 1; }
h3 { margin: 0 0 0.25rem; font-size: 1.1rem; overflow-wrap: anywhere; }
p { margin: 0; font-size: 0.8rem; color: var(--color-text-muted); }.platform span { color: #253d90; }.address { margin-block: 0.55rem 1rem; }
footer { border-top: 1px solid #edf0ef; padding-top: 0.75rem; margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; }footer div { font-size: 0.65rem; color: var(--color-text-muted); }time { display: block; }
button { min-height: 2rem; padding: 0.25rem 0.65rem; border: 1px solid #bccac8; border-radius: 0.45rem; background: white; color: #374744; font-size: 0.75rem; cursor: pointer; }button:hover { background: var(--color-primary-100); }
</style>

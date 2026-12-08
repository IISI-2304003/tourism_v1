<script setup>
import DashboardPanel from './DashboardPanel.vue'
defineProps({ items: { type: Array, required: true } })
</script>

<template>
  <DashboardPanel title="近期新增疑似房源（近 30 天）">
    <ul v-if="items.length" class="listings">
      <li v-for="item in items" :key="item.id">
        <RouterLink class="listing-row" :to="{ name: 'inspections', query: { propertyId: item.id } }">
          <div :class="['thumbnail', `thumbnail--${item.thumbnail}`]" aria-hidden="true"></div>
          <span :class="['source', `source--${item.tone}`]" :aria-label="`來源平台 ${item.source}`">{{ item.source }}</span>
          <div><strong>{{ item.name }}</strong><small>{{ item.location }}</small></div>
        </RouterLink>
      </li>
    </ul>
    <p v-else class="empty">目前沒有新增房源</p>
    <template #footer>
      <RouterLink class="panel-link" :to="{ name: 'inspections', query: { recentOnly: 'true' } }">查看更多 <span aria-hidden="true">→</span></RouterLink>
    </template>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.listings { margin: 0; padding: 0.45rem 1.35rem 0; list-style: none; }
.listing-row { display: grid; min-height: 3.45rem; grid-template-columns: 2.7rem 1rem minmax(0, 1fr); align-items: center; gap: 0.55rem; border-radius: 0.25rem; color: inherit; text-decoration: none; }
.listing-row:hover { background: var(--color-primary-100); }
.thumbnail { width: 2.7rem; height: 2.25rem; border-radius: 0.2rem; background-size: cover; }
.thumbnail--room { background: linear-gradient(145deg, #e8d9c7 45%, #8b674b 46% 55%, #f7f2ec 56%); }
.thumbnail--coast { background: linear-gradient(#70c9e8 45%, #f4e3ab 46% 60%, #5c9b53 61%); }
.thumbnail--cabin { background: linear-gradient(145deg, #ddf3ef 45%, #9d6b47 46% 70%, #7cc496 71%); }
.source { display: grid; width: 1rem; height: 1rem; place-items: center; border-radius: 0.2rem; color: #fff; font-size: var(--font-size-min); font-weight: 800; }
.source--blue { background: #246beb; }.source--red { background: #eb3c47; }.source--purple { background: #8d38de; }
.listings strong, .listings small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.listings strong { font-size: max(0.8rem, 12px); }.listings small { color: #687270; font-size: var(--font-size-min); }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
</style>

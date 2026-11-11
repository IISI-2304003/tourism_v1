<script setup>
import DashboardPanel from './DashboardPanel.vue'
defineProps({ items: { type: Array, required: true } })
</script>

<template>
  <DashboardPanel title="近期新增疑似房源">
    <ul v-if="items.length" class="listings">
      <li v-for="item in items" :key="item.id">
        <div :class="['thumbnail', `thumbnail--${item.thumbnail}`]" aria-hidden="true"></div>
        <span :class="['source', `source--${item.tone}`]" :aria-label="`來源平台 ${item.source}`">{{ item.source }}</span>
        <div><strong>{{ item.name }}</strong><small>{{ item.location }}</small></div>
      </li>
    </ul>
    <p v-else class="empty">目前沒有新增房源</p>
    <a class="panel-link" href="#main-content">查看更多 <span aria-hidden="true">→</span></a>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.listings { margin: 0; padding: 0.45rem 1.35rem 0; list-style: none; }
.listings li { display: grid; min-height: 3.45rem; grid-template-columns: 2.7rem 1rem minmax(0, 1fr); align-items: center; gap: 0.55rem; }
.thumbnail { width: 2.7rem; height: 2.25rem; border-radius: 0.2rem; background-size: cover; }
.thumbnail--room { background: linear-gradient(145deg, #e8d9c7 45%, #8b674b 46% 55%, #f7f2ec 56%); }
.thumbnail--coast { background: linear-gradient(#70c9e8 45%, #f4e3ab 46% 60%, #5c9b53 61%); }
.thumbnail--cabin { background: linear-gradient(145deg, #ddf3ef 45%, #9d6b47 46% 70%, #7cc496 71%); }
.source { display: grid; width: 1rem; height: 1rem; place-items: center; border-radius: 0.2rem; color: #fff; font-size: 0.58rem; font-weight: 800; }
.source--blue { background: #246beb; }.source--red { background: #eb3c47; }.source--purple { background: #8d38de; }
.listings strong, .listings small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.listings strong { font-size: 0.8rem; }.listings small { color: #687270; font-size: 0.67rem; }
.panel-link { display: block; min-height: 2.35rem; margin: 0.65rem 1.35rem 1rem; padding: 0.38rem; border: 1px solid var(--color-primary-500); border-radius: 0.4rem; color: var(--color-primary-600); font-size: 0.78rem; font-weight: 700; text-align: center; text-decoration: none; }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
</style>

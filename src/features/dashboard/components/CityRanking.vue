<script setup>
import DashboardPanel from './DashboardPanel.vue'
defineProps({ items: { type: Array, required: true } })
</script>

<template>
  <DashboardPanel title="縣市疑似房源 TOP5">
    <ol v-if="items.length" class="ranking">
      <li v-for="(item, index) in items" :key="item.city">
        <span class="rank">{{ index + 1 }}</span>
        <div class="ranking__data">
          <p><strong>{{ item.city }}</strong><span>{{ item.count }} 件</span></p>
          <span class="bar" aria-hidden="true"><i :style="{ width: `${(item.count / items[0].count) * 100}%`, background: item.color }"></i></span>
        </div>
      </li>
    </ol>
    <p v-else class="empty">目前沒有縣市排行資料</p>
    <a class="panel-link" href="#hotspot-map">查看更多縣市 <span aria-hidden="true">→</span></a>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.ranking { margin: 0; padding: 0.5rem 1.35rem 0; list-style: none; }
.ranking li { display: flex; min-height: 2.2rem; align-items: center; gap: 0.75rem; }
.rank { display: grid; width: 1.45rem; height: 1.45rem; flex: 0 0 auto; place-items: center; border-radius: 50%; color: #56615f; background: #e8edec; font-size: 0.72rem; font-weight: 700; }
.ranking li:first-child .rank { color: #e53642; background: #ffe5e7; }
.ranking__data { flex: 1; min-width: 0; }
.ranking__data p { display: flex; margin: 0; justify-content: space-between; font-size: 0.8rem; }
.bar { display: block; height: 0.3rem; overflow: hidden; border-radius: 1rem; background: #dce4e2; }
.bar i { display: block; height: 100%; border-radius: inherit; }
.panel-link { display: block; min-height: 2.35rem; margin: 0.7rem 1.35rem 1rem; padding: 0.38rem; border: 1px solid var(--color-primary-500); border-radius: 0.4rem; color: var(--color-primary-600); font-size: 0.78rem; font-weight: 700; text-align: center; text-decoration: none; }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
</style>

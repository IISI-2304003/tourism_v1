<script setup>
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { countyGroup, UNKNOWN_COUNTY } from '@/domain/counties'
import DashboardPanel from './DashboardPanel.vue'

const props = defineProps({ items: { type: Array, required: true }, month: { type: Object, default: null } })
const router = useRouter()
const ranked = computed(() => props.items.filter(item => countyGroup(item.city) !== UNKNOWN_COUNTY).slice(0, 5))
const unknownCount = computed(() => props.items.filter(item => countyGroup(item.city) === UNKNOWN_COUNTY)
  .reduce((sum, item) => sum + item.count, 0))
// 統計分析開放後，由 statistics 路由接收日期並定位到縣市疑似房源分布。
const statisticsLink = computed(() => props.month && router.hasRoute('statistics') ? {
  name: 'statistics', query: props.month, hash: '#city-suspected-distribution',
} : null)
</script>

<template>
  <DashboardPanel title="本月各縣市疑似房源分布">
    <ol v-if="ranked.length" class="ranking">
      <li v-for="(item, index) in ranked" :key="item.city">
        <component :is="month ? RouterLink : 'div'" class="ranking__row"
          v-bind="month ? { to: { name: 'inspections', query: { ...month, city: item.city, risk: 'high-medium' } } } : {}">
          <span class="rank">{{ index + 1 }}</span>
          <div class="ranking__data">
            <p><strong>{{ item.city }}</strong><span>{{ item.count }} 個</span></p>
            <span class="bar" aria-hidden="true"><i :style="{ width: `${(item.count / Math.max(1, ranked[0].count)) * 100}%`, background: item.color }"></i></span>
          </div>
        </component>
      </li>
    </ol>
    <p v-else-if="!unknownCount" class="empty">目前沒有縣市排行資料</p>
    <p v-if="unknownCount" class="ranking unknown-county">{{ UNKNOWN_COUNTY }} {{ unknownCount }} 個</p>
    <template #footer>
      <RouterLink v-if="statisticsLink" class="panel-link" :to="statisticsLink">查看更多縣市 <span aria-hidden="true">→</span></RouterLink>
      <button v-else class="panel-link" type="button" disabled aria-label="查看更多縣市（統計分析尚未開放）">查看更多縣市 <span aria-hidden="true">→</span></button>
    </template>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.ranking { margin: 0; padding: 0.5rem 1.35rem 0; list-style: none; }
.unknown-county { color: var(--color-text-muted); font-size: var(--font-size-min); }
.ranking__row { display: flex; min-height: 2.2rem; align-items: center; gap: 0.75rem; border-radius: 0.25rem; color: inherit; text-decoration: none; }
.ranking__row:hover { background: var(--color-primary-100); }
.rank { display: grid; width: 1.45rem; height: 1.45rem; flex: 0 0 auto; place-items: center; border-radius: 50%; color: #56615f; background: #e8edec; font-size: var(--font-size-min); font-weight: 700; }
.ranking li:first-child .rank { color: #e53642; background: #ffe5e7; }
.ranking__data { flex: 1; min-width: 0; }
.ranking__data p { display: flex; margin: 0; justify-content: space-between; font-size: max(0.8rem, 12px); }
.bar { display: block; height: 0.3rem; overflow: hidden; border-radius: 1rem; background: #dce4e2; }
.bar i { display: block; height: 100%; border-radius: inherit; }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
</style>

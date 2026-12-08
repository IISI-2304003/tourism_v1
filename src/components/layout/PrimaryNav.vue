<script setup>
import AppIcon from '@/components/common/AppIcon.vue'
import { useRoute } from 'vue-router'

const route = useRoute()

const items = [
  { label: '智慧巡查總覽', icon: 'home', path: '/' },
  { label: '房源巡查', icon: 'patrol', path: '/inspections' },
  { label: '統計分析', icon: 'analysis', path: '/statistics' },
]
</script>

<template>
  <header class="site-header">
    <nav aria-label="主要選單">
      <ul>
        <li v-for="item in items" :key="item.label">
          <RouterLink
            :to="item.path ?? '/'"
            :class="['nav-link', { 'nav-link--active': route.path === item.path }]"
            :aria-current="route.path === item.path ? 'page' : undefined"
            :aria-disabled="item.path ? undefined : 'true'"
            @click="!item.path && $event.preventDefault()"
          >
            <AppIcon :name="item.icon" />
            <span>{{ item.label }}</span>
            <span v-if="!item.path" class="sr-only">（功能尚未開放）</span>
          </RouterLink>
        </li>
      </ul>
    </nav>
  </header>
</template>

<style scoped lang="scss">
.site-header { border-bottom: 1px solid rgb(0 155 150 / 50%); }
ul { display: flex; min-height: 6.5rem; margin: 0; padding: 1.85rem 2.2rem 1.2rem; gap: 2rem; align-items: flex-start; list-style: none; }
.nav-link { display: inline-flex; min-height: 3.3rem; padding: 0.8rem 1.5rem; align-items: center; gap: 0.55rem; border-radius: 0.5rem; color: #394442; font-size: 1.02rem; font-weight: 700; text-decoration: none; }
.nav-link :deep(svg) { width: 1.3rem; height: 1.3rem; }
.nav-link--active { color: var(--color-primary-700); background: rgb(255 255 255 / 92%); box-shadow: 0 0.4rem 1.1rem rgb(27 71 68 / 10%), inset 0 -0.125rem var(--color-primary-500); }
.nav-link[aria-disabled="true"] { cursor: not-allowed; }
.nav-link:hover { background: rgb(255 255 255 / 75%); }

@media (max-width: 47.99rem) {
  .site-header { overflow-x: auto; }
  ul { min-width: max-content; min-height: auto; padding: 0.5rem 1rem 0.7rem; gap: 0.4rem; }
  .nav-link { min-height: 2.75rem; padding: 0.65rem 0.8rem; font-size: 0.9rem; }
}

@media (min-width: 85rem) and (max-height: 70rem) {
  ul {
    min-height: 5rem;
    padding: 1rem 2rem 0.7rem;
  }

  .nav-link {
    min-height: 3rem;
    padding-block: 0.65rem;
  }
}
</style>

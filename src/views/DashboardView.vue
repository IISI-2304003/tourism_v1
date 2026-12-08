<script setup>
import { defineAsyncComponent } from 'vue'
import AppShell from '@/components/layout/AppShell.vue'
import CityRanking from '@/features/dashboard/components/CityRanking.vue'
import DashboardState from '@/features/dashboard/components/DashboardState.vue'
import InspectionExecution from '@/features/dashboard/components/InspectionExecution.vue'
import MetricsGrid from '@/features/dashboard/components/MetricsGrid.vue'
import RecentListings from '@/features/dashboard/components/RecentListings.vue'
import { useDashboard } from '@/features/dashboard/composables/useDashboard'

const HotspotMap = defineAsyncComponent(() => import('@/features/dashboard/components/HotspotMap.vue'))
const InspectionTrend = defineAsyncComponent(() => import('@/features/dashboard/components/InspectionTrend.vue'))
const PlatformDistribution = defineAsyncComponent(() => import('@/features/dashboard/components/PlatformDistribution.vue'))
const { data, loading, error, isEmpty, reload } = useDashboard()
</script>

<template>
  <AppShell :dashboard-status="{ system: data.system, loading, error }">
    <main id="main-content" class="dashboard" tabindex="-1">
      <h1 class="sr-only">智慧巡查總覽</h1>
      <DashboardState v-if="loading" type="loading" />
      <DashboardState v-else-if="error" type="error" :message="error.message" @retry="reload" />
      <DashboardState v-else-if="isEmpty" type="empty" />

      <template v-else>
        <section aria-labelledby="monthly-metrics-heading">
          <h2 id="monthly-metrics-heading" class="dashboard__period">本月巡查指標</h2>
          <MetricsGrid :metrics="data.metrics" />
        </section>

        <div class="dashboard__content">
          <div id="hotspot-map" class="dashboard__map">
            <p class="dashboard__map-period">本月疑似房源熱點</p>
            <HotspotMap :hotspots="data.hotspots" @retry="reload" />
          </div>
          <div class="dashboard__side">
            <div class="dashboard__summary">
              <CityRanking :items="data.cityRanking.slice(0, 5)" :month="data.periods?.month" />
              <RecentListings :items="data.recentListings" />
            </div>
            <InspectionTrend :items="data.inspectionTrend" />
            <PlatformDistribution :items="data.platformStats" />
            <div class="dashboard__execution"><InspectionExecution :info="data.execution" :today="data.periods?.today" /></div>
          </div>
        </div>
      </template>
    </main>
  </AppShell>
</template>

<style scoped lang="scss">
.dashboard { min-height: calc(100vh - 6.5rem); padding: 2.5rem 1.5rem 3rem; }
.dashboard__content { display: grid; margin-top: 1.5rem; grid-template-columns: minmax(25rem, 1fr) minmax(31rem, 1fr); gap: 1.25rem; align-items: stretch; }
.dashboard__map { position: relative; min-width: 0; }
.dashboard__period, .dashboard__map-period { margin: 0 0 0.4rem; color: var(--color-text-muted); font-size: var(--font-size-min); font-weight: 700; }
.dashboard__map-period { position: absolute; inset: 0.75rem 0.75rem auto auto; z-index: 500; padding: 0.3rem 0.5rem; border-radius: 0.35rem; background: white; pointer-events: none; }
.dashboard__side { display: grid; min-width: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto 22.5rem auto; gap: 1.25rem; }
.dashboard__summary { display: grid; grid-column: 1 / -1; grid-template-columns: inherit; gap: inherit; }
.dashboard__execution { grid-column: 1 / -1; }
@media (min-width: 90rem) { .dashboard { padding-inline: 1.5rem; } }
@media (min-width: 85rem) and (max-height: 70rem) {
  .dashboard { min-height: calc(100vh - 5rem); padding: 1.25rem 1.25rem; }
  .dashboard__content { margin-top: 1rem; gap: 1rem; }
  .dashboard__side { grid-template-rows: auto 19rem auto; gap: 1rem; }
}
@media (max-width: 84.99rem) {
  .dashboard__content { grid-template-columns: 1fr; }
  .dashboard__side { grid-template-rows: auto 22rem auto; }
}
@media (max-width: 47.99rem) {
  .dashboard { min-height: 30rem; padding: 1.25rem 1rem 2rem; }
  .dashboard__side { grid-template-columns: 1fr; grid-template-rows: auto; }
  .dashboard__summary { grid-auto-rows: 1fr; }
  .dashboard__execution { grid-column: 1; }
}
</style>

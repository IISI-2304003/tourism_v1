<script setup>
import { computed, onMounted, ref } from 'vue'
import { getDashboardData } from '@/services/dashboardService'
import { formatTaiwanDateTime } from '@/utils/dateTime'
const props = defineProps({ dashboardStatus: { type: Object, default: null } })
const localSystem = ref(null)
const loading = ref(true)
const error = ref(false)
const system = computed(() => props.dashboardStatus ? props.dashboardStatus.system : localSystem.value)
const status = computed(() => {
  const state = props.dashboardStatus ?? { loading: loading.value, error: error.value }
  if (state.loading) return '資料載入中'
  if (state.error) return '資料載入失敗'
  return system.value?.statusLabel || '狀態未提供'
})
onMounted(async () => {
  if (props.dashboardStatus) return
  try {
    localSystem.value = (await getDashboardData()).system
  } catch { error.value = true }
  finally { loading.value = false }
})
</script>
<template>
  <aside class="brand-sidebar" aria-labelledby="system-title">
    <img
      class="brand-sidebar__logo"
      src="/images/logo.png"
      alt="交通部觀光署 Tourism Administration, MOTC"
      width="1196"
      height="900"
    />

    <div class="brand-sidebar__content">
      <h1 id="system-title">非法旅宿<br />智慧巡查中心</h1>
      <p class="brand-sidebar__slogan">科技守護旅遊品質，<br />打造安心旅遊環境</p>
      <p class="brand-sidebar__intro">
        整合跨平台房源與巡查資訊，掌握疑似非法旅宿熱區，強化風險辨識與巡查效率，守護旅客安全與權益。
      </p>
    </div>

    <div class="brand-sidebar__status" aria-label="系統資訊">
      <p><span class="status-dot" aria-hidden="true"></span>系統狀態：{{ status }}</p>
      <p><span aria-hidden="true">↻</span> 資料更新時間：{{ formatTaiwanDateTime(system?.updatedAt) }}</p>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.brand-sidebar {
  position: fixed;
  z-index: 2;
  inset: 0 auto 0 0;
  display: flex;
  width: 16.25rem;
  min-height: 100vh;
  padding: 2rem 1.5rem 1.5rem;
  flex-direction: column;
  pointer-events: none;
}

.brand-sidebar__logo {
  width: 7.75rem;
  height: auto;
  object-fit: contain;
  object-position: left top;
}

.brand-sidebar__content { margin-top: 2.2rem; }

h1 {
  margin: 0;
  font-size: 2rem;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.02em;
}

.brand-sidebar__slogan {
  margin: 0.75rem 0 1.1rem;
  color: var(--color-primary-500);
  font-size: 1.12rem;
  font-weight: 700;
  line-height: 1.55;
}

.brand-sidebar__intro {
  margin: 0;
  color: #344240;
  font-size: 0.95rem;
  font-weight: 500;
  line-height: 1.58;
}

.brand-sidebar__status {
  margin-top: auto;
  color: #205368;
  font-size: var(--font-size-min);
  line-height: 1.45;
}

.brand-sidebar__status p { margin: 0.35rem 0; }
.brand-sidebar__status p:first-child { color: #174456; font-size: 0.84rem; font-weight: 700; }
.status-dot { display: inline-block; width: 0.65rem; height: 0.65rem; margin-right: 0.5rem; border-radius: 50%; background: #7a8986; }

@media (max-width: 74.99rem) {
  .brand-sidebar {
    position: relative;
    width: 100%;
    min-height: auto;
    padding: 1.25rem 1.5rem;
    flex-direction: row;
    align-items: center;
    gap: 1.5rem;
  }
  .brand-sidebar__logo { width: 6.5rem; }
  .brand-sidebar__content { margin: 0; }
  h1 { font-size: 1.55rem; line-height: 1.28; }
  .brand-sidebar__slogan { margin: 0.3rem 0 0; font-size: 0.95rem; }
  .brand-sidebar__intro, .brand-sidebar__status { display: none; }
}

@media (max-width: 35.99rem) {
  .brand-sidebar { padding: 1rem; gap: 1rem; }
  .brand-sidebar__logo { width: 5.25rem; }
  h1 { font-size: 1.25rem; }
  .brand-sidebar__slogan { font-size: 0.82rem; }
}
</style>

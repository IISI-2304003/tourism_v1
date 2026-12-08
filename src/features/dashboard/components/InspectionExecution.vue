<script setup>
import DashboardPanel from './DashboardPanel.vue'
defineProps({ info: { type: Object, default: null } })
</script>

<template>
  <DashboardPanel title="巡查執行資訊">
    <div v-if="info" class="execution">
      <dl>
        <div><dt>最近執行時間</dt><dd>{{ info.lastRunAt }}</dd></div>
        <div><dt>下次排程時間</dt><dd>{{ info.nextRunAt }}</dd></div>
      </dl>
      <dl>
        <div><dt>巡查頻率</dt><dd>{{ info.schedule }}</dd></div>
        <div><dt>巡查狀態</dt><dd class="status"><span :style="{ background: info.statusTone === 'success' ? '#15b768' : '#7a8986' }" aria-hidden="true"></span>{{ info.status }}</dd></div>
      </dl>
      <a href="#main-content">查看執行紀錄 <span aria-hidden="true">→</span></a>
    </div>
    <p v-else class="empty">目前沒有執行資訊</p>
  </DashboardPanel>
</template>

<style scoped lang="scss">
.execution { display: grid; min-height: 6.5rem; padding: 0.7rem 1.35rem 1rem; grid-template-columns: 1fr 1fr; align-items: center; gap: 0.5rem 1.2rem; }
dl { margin: 0; font-size: var(--font-size-min); } dl div { display: grid; grid-template-columns: 5.2rem minmax(0, 1fr); } dt { color: #5d6967; } dd { margin: 0; color: #303b39; overflow-wrap: anywhere; }
.status { display: flex; align-items: center; gap: 0.35rem; }.status span { width: 0.45rem; height: 0.45rem; border-radius: 50%; background: #15b768; }
a { grid-column: 1 / -1; color: var(--color-primary-600); font-size: 0.75rem; font-weight: 700; text-align: center; text-decoration: none; }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
@media (max-width: 35.99rem) { .execution { grid-template-columns: 1fr; } a { grid-column: 1; } }
</style>

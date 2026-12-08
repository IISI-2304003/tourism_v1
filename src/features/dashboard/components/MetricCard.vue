<script setup>
import 'element-plus/es/components/card/style/css'
import { ElCard } from 'element-plus'
import AppIcon from '@/components/common/AppIcon.vue'

defineProps({ metric: { type: Object, required: true } })
</script>

<template>
  <ElCard class="metric-card" shadow="never">
    <div class="metric-card__body">
      <div :class="['metric-card__icon', `metric-card__icon--${metric.tone}`]">
        <AppIcon :name="metric.icon" />
      </div>
      <div class="metric-card__details">
        <h2>{{ metric.label }}</h2>
        <p class="metric-card__value">
          <strong>{{ metric.value }}</strong><span>{{ metric.unit }}</span>
        </p>
        <p v-if="metric.comparison != null" :class="['metric-card__comparison', `is-${metric.trend}`]">
          <span class="comparison-label">{{ metric.comparisonLabel }}</span>
          <span v-if="metric.trend !== 'neutral'" aria-hidden="true">{{ metric.trend === 'up' ? '↑' : '↓' }}</span>
          <span class="sr-only">{{ metric.trend === 'up' ? '增加' : metric.trend === 'down' ? '減少' : '持平' }}</span>
          {{ metric.comparison }}
        </p>
      </div>
    </div>
  </ElCard>
</template>

<style scoped lang="scss">
.metric-card { height: 100%; border: 0; border-radius: 1rem; background: rgb(255 255 255 / 94%); box-shadow: var(--shadow-card); }
.metric-card :deep(.el-card__body) { height: 100%; padding: 1.5rem 1.35rem; }
.metric-card__body { display: flex; min-height: 5rem; align-items: center; gap: 1rem; }
.metric-card__icon { display: grid; width: 3.5rem; height: 3.5rem; flex: 0 0 3.5rem; place-items: center; border-radius: 50%; }
.metric-card__icon :deep(svg) { width: 1.55rem; height: 1.55rem; }
.metric-card__icon--blue { color: #1765e8; background: #deebff; }
.metric-card__icon--red { color: #ee3d48; background: #ffe2e5; }
.metric-card__icon--green { color: #0a9b4b; background: #dff8e9; }
.metric-card__icon--purple { color: #8a35e6; background: #f0e2ff; }
.metric-card__details { min-width: 0; }
h2 { margin: 0; color: #4d5554; font-size: 0.88rem; font-weight: 600; line-height: 1.4; }
.metric-card__value { display: flex; margin: 0.15rem 0 0; align-items: baseline; gap: 0.3rem; white-space: nowrap; }
.metric-card__value strong { color: #17201f; font-size: 1.82rem; line-height: 1.15; letter-spacing: 0.01em; }
.metric-card__value span { color: #505a58; font-size: 0.75rem; }
.metric-card__comparison { margin: 0.2rem 0 0; font-size: var(--font-size-min); white-space: nowrap; }
.comparison-label { margin-right: 0.25rem; color: #596260; }
.is-up { color: #d83842; }
.is-down { color: #16834b; }
.is-neutral { color: #687270; }
@media (max-width: 35.99rem) { .metric-card :deep(.el-card__body) { padding: 1.15rem; } }

@media (min-width: 85rem) and (max-height: 70rem) {
  .metric-card :deep(.el-card__body) { padding: 1rem 1.2rem; }
  .metric-card__body { min-height: 4.5rem; }
  .metric-card__icon { width: 3.15rem; height: 3.15rem; flex-basis: 3.15rem; }
  .metric-card__value strong { font-size: 1.65rem; }
}
</style>

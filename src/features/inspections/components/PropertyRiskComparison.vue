<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { COMPARISON_STATUSES } from '@/domain/inspectionContracts'
import { riskLabels, formatInspectionDate } from '../presentation'
import { safeWebUrl } from '../evidence'

const props = defineProps({ listing: { type: Object, required: true }, publication: { type: Object, default: null } })
const selected = computed(() => props.publication?.id !== props.listing.id ? props.publication : null)
const assessment = computed(() => selected.value?.riskComparison)
const fields = [['name', '房源名稱'], ['address', '地址比對'], ['phone', '聯絡電話']]
const statusLabels = { match: '相符', partial: '部分相似', mismatch: '不相符', unavailable: '無法比對' }
const display = value => typeof value === 'string' && value.trim() ? value : '未提供'
const riskLevel = value => Object.hasOwn(riskLabels, value) ? value : 'unassessed'
const overall = computed(() => riskLevel(props.listing.riskComparison?.level ?? props.listing.risk))
const assessmentState = computed(() => {
  if (!assessment.value) return 'not_compared'
  if (assessment.value.comparisonStatus) return assessment.value.comparisonStatus
  return assessment.value.registryStatus === 'unavailable' ? 'error' : 'completed'
})
const current = computed(() => assessmentState.value === 'completed' ? riskLevel(assessment.value?.level) : 'unassessed')
const candidates = computed(() => assessmentState.value === 'completed'
  ? (assessment.value?.candidates ?? []).map(candidate => ({ ...candidate, safeUrl: safeWebUrl(candidate.url) }))
  : [])
const isMultiple = computed(() => candidates.value.length > 1)
const matchedCandidate = computed(() => isMultiple.value
  ? candidates.value.find(item => item.id === assessment.value?.matchedCandidateId)
  : undefined)
const originalValues = computed(() => fields.map(([key, label]) => {
  const row = assessment.value?.comparisons?.find(item => item.key === key)
  const value = row && Object.hasOwn(row, 'sourceValue') ? row.sourceValue : selected.value?.[key]
  return { key, label, value }
}))
function fieldStatus(original, result) {
  return typeof original === 'string' && original.trim() && COMPARISON_STATUSES.includes(result)
    ? result
    : 'unavailable'
}
const comparisonRows = computed(() => {
  const results = !isMultiple.value ? assessment.value?.comparisons : matchedCandidate.value?.comparisons
  return originalValues.value.map(({ key, label, value }) => ({
    key, label, value: display(value),
    status: fieldStatus(value, assessmentState.value === 'completed' ? results?.find(row => row.key === key)?.status : undefined),
  }))
})
function candidateRows(candidate) {
  return originalValues.value.map(({ key, label, value }) => ({
    key, label, status: fieldStatus(value, candidate.comparisons?.find(row => row.key === key)?.status),
  }))
}
const emptyMessage = computed(() => {
  if (assessmentState.value === 'error') return '合法旅宿名單資料取得異常'
  if (assessmentState.value === 'completed') return '查無可能對應之合法旅宿'
  return '目前刊登尚未比對'
})
const previous = computed(() => {
  const result = assessment.value?.previousAssessment
  const date = formatInspectionDate(result?.assessedAt)
  return assessmentState.value === 'error' && date !== '—' && riskLevel(result?.level) !== 'unassessed'
    ? { label: riskLabels[result.level], date }
    : null
})
</script>

<template>
  <div class="risk-comparison">
    <section aria-labelledby="risk-assessment-heading">
      <h3 id="risk-assessment-heading"><AppIcon name="home" />初步風險評估</h3>
      <div class="risk-assessment source-assessment">
        <div :class="['risk-assessment__body', `risk-level--${overall}`]">
          <p>整體風險</p>
          <h4>{{ riskLabels[overall] }}</h4>
        </div>
        <div :class="['risk-assessment__body', `risk-level--${current}`]">
          <p>目前刊登風險<span v-if="selected?.platform" class="sr-only">（{{ selected.platform }}）</span></p>
          <h4 class="source-risk">{{ riskLabels[current] }}</h4>
        </div>
      </div>
      <p class="current-reason">判定原因：{{ assessment?.summary || emptyMessage }}</p>
      <p v-if="previous" class="assessment-meta">上次有效評估：{{ previous.label }}（{{ previous.date }}）</p>
    </section>

    <section aria-labelledby="risk-match-heading">
      <div class="section-heading">
        <h3 id="risk-match-heading"><AppIcon name="home" />合法旅宿名單比對</h3>
        <span v-if="assessment?.sourceLabel" class="assessment-meta">比對來源：{{ assessment.sourceLabel }}</span>
      </div>
      <p v-if="isMultiple" class="candidate-context">
        {{ matchedCandidate ? `比對對象：${display(matchedCandidate.name)}` : '各候選的比對結果列於下方。' }}
      </p>
      <ul class="comparison-list">
        <li v-for="row in comparisonRows" :key="row.key" class="comparison-row">
          <div class="comparison-row__label">
            <span :class="['row-icon', `row-icon--${row.key}`]">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path v-if="row.key === 'name'" d="M8 4h9v16H8zM5 7v13h9M11 8h3m-3 4h3" />
                <template v-else-if="row.key === 'address'"><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2" /></template>
                <path v-else d="m6 4 4 4-2 3a15 15 0 0 0 5 5l3-2 4 4c-1 5-9 3-14-2S1 5 6 4Z" />
              </svg>
            </span>
            {{ row.label }}
          </div>
          <p class="comparison-value">{{ row.value }}</p>
          <span :class="['status-badge', `status-badge--${row.status}`]">{{ statusLabels[row.status] }}</span>
        </li>
      </ul>
      <p class="assessment-meta comparison-time">比對時間：{{ formatInspectionDate(assessment?.assessedAt) }}</p>
    </section>

    <section aria-labelledby="risk-candidates-heading">
      <h3 id="risk-candidates-heading"><AppIcon name="home" />可能對應之合法旅宿</h3>
      <div v-if="candidates.length" class="candidate-list">
        <article v-for="candidate in candidates" :key="candidate.id" class="candidate-card">
          <span class="candidate-icon" aria-hidden="true"><AppIcon name="home" /></span>
          <div class="candidate-card__body">
            <h4>{{ display(candidate.name) }}</h4>
            <dl>
              <div><dt>登記證號</dt><dd>{{ display(candidate.registrationNumber) }}</dd></div>
              <div><dt>地址</dt><dd>{{ display(candidate.address) }}</dd></div>
              <div><dt>聯絡電話</dt><dd>{{ display(candidate.phone) }}</dd></div>
            </dl>
            <ul v-if="isMultiple" class="candidate-results" aria-label="此候選的欄位比對結果">
              <li v-for="row in candidateRows(candidate)" :key="row.key">
                {{ row.label }} <span :class="`status-badge--${row.status}`">{{ statusLabels[row.status] }}</span>
              </li>
            </ul>
          </div>
          <a v-if="candidate.safeUrl" class="candidate-action" :href="candidate.safeUrl" target="_blank" rel="noopener noreferrer">查看合法旅宿 <span aria-hidden="true">↗</span><span class="sr-only">（另開新分頁）</span></a>
          <button v-else class="candidate-action" type="button" disabled title="尚未提供合法旅宿詳細頁網址">查看合法旅宿</button>
        </article>
      </div>
      <p v-else class="empty-state" role="status">{{ emptyMessage }}</p>
    </section>

    <aside class="assessment-notice">
      <span class="info-icon" aria-hidden="true">i</span>
      <p>本系統風險判定僅供巡查及後續查證參考，不代表違法認定。</p>
    </aside>
  </div>
</template>

<style scoped lang="scss">
.risk-comparison { padding: 1.25rem 2.1rem; color: #283341; }
section + section { margin-top: 1.25rem; }
h3 { display: flex; align-items: center; gap: 0.55rem; margin: 0 0 0.6rem; font-size: 1.1rem; }
h3 :deep(svg) { flex: none; width: 1.35rem; height: 1.35rem; padding: 0.25rem; border-radius: 50%; color: #d56712; background: #fff5e9; }
h4, p { margin: 0; overflow-wrap: anywhere; }
p { line-height: 1.5; }
.risk-assessment { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; padding: 0.75rem; border: 1px solid #dce6eb; border-radius: 0.65rem; background: white; }
.risk-assessment__body { padding: 0.65rem 0.3rem; border-radius: 0.45rem; background: #f0f3f5; text-align: center; }
.risk-assessment__body p { font-size: 0.9rem; color: #4d5869; }
.risk-assessment__body h4 { margin-top: 0.2rem; font-size: 1.1rem; color: #596477; }
.risk-level--high { background: #fdf0f0; }
.risk-level--high h4, .status-badge--mismatch { color: #bf2734; }
.risk-level--medium { background: #fff5e9; }
.risk-level--medium h4, .status-badge--partial { color: #a55005; }
.risk-level--low { background: #eaf7ef; }
.risk-level--low h4, .status-badge--match { color: #157445; }
.status-badge--unavailable { color: #596477; }
.current-reason, .assessment-meta, .candidate-context { font-size: 0.9rem; color: #526176; }
.current-reason, .comparison-time { margin-top: 0.45rem; }
.comparison-time { text-align: right; }
.section-heading { display: flex; justify-content: space-between; flex-wrap: wrap; align-items: baseline; gap: 0 0.65rem; }
.section-heading .assessment-meta, .candidate-context { margin-bottom: 0.45rem; }
.comparison-list, .candidate-card { padding: 0; margin: 0; border: 1px solid #dce6eb; border-radius: 0.65rem; background: white; }
.comparison-list, .candidate-results { list-style: none; }
.comparison-row { display: grid; grid-template-columns: 7.3rem minmax(0, 1fr) auto; align-items: center; gap: 0.3rem 0.65rem; min-height: 3rem; padding: 0.65rem 0.8rem; font-size: 0.9rem; }
.comparison-row + .comparison-row { border-top: 1px solid #edf1f3; }
.comparison-row__label { display: flex; align-items: center; gap: 0.45rem; font-weight: 500; }
.row-icon { display: inline-grid; place-items: center; flex-shrink: 0; width: 1.65rem; height: 1.65rem; border-radius: 50%; background: #bd630d; color: white; }
.row-icon--address { background: #255bc1; }
.row-icon--phone { background: #087b61; }
.row-icon svg { width: 0.9rem; height: 0.9rem; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.status-badge { white-space: nowrap; font-weight: 600; }
.candidate-list { display: grid; gap: 0.65rem; }
.candidate-card { display: grid; grid-template-columns: 2.25rem minmax(0, 1fr) auto; align-items: start; gap: 0.7rem; padding: 0.85rem; }
.candidate-icon { display: grid; width: 2.25rem; height: 2.25rem; place-items: center; border-radius: 0.4rem; color: #6157cd; background: #eef1ff; }
.candidate-card h4 { font-size: 1rem; }
.candidate-card dl { margin: 0.3rem 0 0; font-size: 0.85rem; }
.candidate-card dl > div { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); gap: 0.25rem; margin-top: 0.1rem; }
.candidate-card dt { color: #526176; }
.candidate-card dd { margin: 0; overflow-wrap: anywhere; }
.candidate-results { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; margin: 0.5rem 0 0; padding: 0; font-size: var(--font-size-min); }
.candidate-action { align-self: center; justify-self: start; padding: 0.4rem 0.55rem; border: 1px solid var(--color-primary-600); border-radius: 0.35rem; color: var(--color-primary-700); background: transparent; font: inherit; font-size: 0.85rem; white-space: nowrap; text-decoration: none; }
.candidate-action:disabled { color: #596477; border-color: #b7c1c5; }
a.candidate-action:hover { background: var(--color-primary-100); }
.empty-state { padding: 0.95rem; border: 1px dashed #ccd9d6; border-radius: 0.5rem; text-align: center; color: var(--color-text-muted); font-size: 0.9rem; }
.assessment-notice { display: flex; align-items: center; gap: 0.65rem; margin-top: 1.25rem; padding: 0.75rem; border-radius: 0.45rem; background: #e8f0ff; font-size: 0.9rem; }
.info-icon { display: grid; place-items: center; flex: none; width: 1.15rem; height: 1.15rem; border: 1px solid currentColor; border-radius: 50%; color: #075bc7; font-weight: 700; }
@media (max-width: 47.99rem) {
  .risk-comparison { padding-inline: 1.25rem; }
  .comparison-row { grid-template-columns: minmax(0, 1fr) auto; }
  .comparison-value { grid-column: 1; grid-row: 2; padding-inline-start: 2.1rem; }
  .comparison-row > .status-badge { grid-column: 2; grid-row: 1 / span 2; }
  .candidate-card { grid-template-columns: 2.25rem minmax(0, 1fr); }
  .candidate-action { grid-column: 2; }
}
</style>

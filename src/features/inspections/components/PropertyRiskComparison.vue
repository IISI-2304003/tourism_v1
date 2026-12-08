<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { riskLabels, formatInspectionDate } from '../presentation'
import { safeWebUrl } from '../evidence'
const props = defineProps({ listing: { type: Object, required: true }, publication: { type: Object, default: null } })
const comparison = computed(() => props.publication ? props.publication.riskComparison : props.listing.riskComparison)
const assessment = computed(() => props.listing.riskComparison)
const levels = ['high', 'medium', 'low', 'unassessed']
const level = computed(() => levels.includes(assessment.value?.level) ? assessment.value.level : 'unknown')
const statuses = {
  match: { label: '相符', icon: '✓' }, partial: { label: '部分相似', icon: '⚠' },
  mismatch: { label: '不相符', icon: '×' }, unavailable: { label: '無法比對', icon: '—' }, pending: { label: '待確認', icon: '⚠' },
}
const statusOf = value => statuses[value] ?? statuses.unavailable
const statusClass = value => Object.hasOwn(statuses, value) ? value : 'unavailable'
const comparisons = computed(() => Array.isArray(comparison.value?.comparisons) ? comparison.value.comparisons : [])
const legend = computed(() => Array.isArray(assessment.value?.legend) ? assessment.value.legend : [])
const candidates = computed(() => (Array.isArray(comparison.value?.candidates) ? comparison.value.candidates : []).map(candidate => ({ ...candidate, safeUrl: safeWebUrl(candidate.url) })))
</script>

<template>
  <div class="risk-comparison">
    <template v-if="assessment">
      <section aria-labelledby="risk-assessment-heading">
        <h3 id="risk-assessment-heading"><AppIcon name="home" />初步風險評估（整併房源）</h3>
        <div :class="['risk-assessment', `risk-assessment--${level}`]">
          <div class="risk-assessment__summary">
            <svg class="risk-assessment__icon" viewBox="0 0 44 44" aria-hidden="true"><path d="M19 6a3.5 3.5 0 0 1 6 0l15 26a3.5 3.5 0 0 1-3 5H7a3.5 3.5 0 0 1-3-5Z" /><path d="M22 15v9m0 5v1" /></svg>
            <div class="risk-assessment__body"><h4>{{ riskLabels[level] || '尚無風險等級' }}</h4><p>{{ assessment.summary || '暫無風險評估摘要' }}</p></div>
          </div>
          <div class="risk-assessment__legend"><h4>風險等級說明</h4><ul v-if="legend.length"><li v-for="item in legend" :key="item.level"><span :class="['legend-dot', `legend-dot--${levels.includes(item.level) ? item.level : 'unknown'}`]" aria-hidden="true" />{{ item.text }}</li></ul><p v-else>{{ assessment.explanation || '暫無等級說明' }}</p></div>
        </div>
      </section>
      <section class="source-assessment" aria-label="目前平台個別風險">
        <p><strong>目前比對平台：{{ publication?.platform || comparison?.sourcePlatform || '未提供' }}</strong><span :class="['source-risk', `source-risk--${comparison?.level || 'unassessed'}`]">個別風險：{{ riskLabels[comparison?.level] || '未評估' }}</span></p>
        <p>{{ comparison?.summary || '此平台尚無本次比對資料，未評估。' }}</p>
        <p class="assessment-meta">評估時間：{{ comparison?.assessedAt ? formatInspectionDate(comparison.assessedAt) : '未提供' }}；規則版本：{{ comparison?.rulesVersion || '未提供' }}；名單版本：{{ comparison?.registryVersion || '未提供' }}</p>
      </section>
      <section aria-labelledby="risk-match-heading">
        <div class="section-heading"><h3 id="risk-match-heading"><AppIcon name="home" />合法旅宿名單比對</h3><span v-if="comparison?.sourceLabel" class="comparison-source">比對來源：{{ comparison.sourceLabel }}</span></div>
        <ul v-if="comparisons.length" class="comparison-list">
          <li v-for="row in comparisons" :key="row.key" class="comparison-row">
            <div class="comparison-row__label">
              <span :class="['row-icon', `row-icon--${row.key}`]"><svg viewBox="0 0 24 24" aria-hidden="true"><template v-if="row.key === 'registry'"><circle cx="12" cy="8" r="3" fill="currentColor" stroke="none" /><path d="M6 19v-2a6 6 0 0 1 12 0v2Z" fill="currentColor" stroke="none" /></template><path v-else-if="row.key === 'name'" d="M8 4h9v16H8zM5 7v13h9M11 8h3m-3 4h3" /><template v-else-if="row.key === 'address'"><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2" /></template><path v-else d="m6 4 4 4-2 3a15 15 0 0 0 5 5l3-2 4 4c-1 4-5 3-9 0S3 9 4 6Z" /></svg></span>
              <span>{{ row.label }}</span>
            </div>
            <p>{{ row.description || '暫無比對說明' }}</p>
            <span :class="['status-badge', `status-badge--${statusClass(row.status)}`]"><span aria-hidden="true">{{ statusOf(row.status).icon }}</span>{{ statusOf(row.status).label }}</span>
          </li>
        </ul>
        <p v-else class="empty-state" role="status">暫無名單比對資料</p>
      </section>
      <section aria-labelledby="risk-candidates-heading">
        <h3 id="risk-candidates-heading"><AppIcon name="home" />可能對應之合法旅宿</h3>
        <div v-if="candidates.length" class="candidate-list">
          <article v-for="candidate in candidates" :key="candidate.id" class="candidate-card">
            <span class="candidate-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 3h10v18H7zM10 7h4m-4 4h4m-4 4h4" /></svg></span>
            <div class="candidate-card__body"><h4>{{ candidate.name || '—' }}</h4><dl><div><dt>旅宿登記證號</dt><dd>{{ candidate.registrationNumber || '—' }}</dd></div><div><dt>地址</dt><dd>{{ candidate.address || '未提供' }}</dd></div><div><dt>比對依據</dt><dd>{{ candidate.matchBasis || '未提供' }}</dd></div></dl></div>
            <div class="candidate-card__action"><span :class="['status-badge', `status-badge--${statusClass(candidate.status)}`]"><span aria-hidden="true">{{ statusOf(candidate.status).icon }}</span>{{ statusOf(candidate.status).label }}</span><a v-if="candidate.safeUrl" :href="candidate.safeUrl" target="_blank" rel="noopener noreferrer">查看合法旅宿 <span aria-hidden="true">↗</span><span class="sr-only">（另開新分頁）</span></a><button v-else type="button" disabled title="尚未提供有效網址">查看合法旅宿 <span aria-hidden="true">↗</span></button></div>
          </article>
        </div>
        <p v-else class="empty-state" role="status">暫無可能對應的合法旅宿資料</p>
      </section>
    </template>
    <p v-else class="empty-state" role="status">暫無比對與風險資料</p>
    <aside class="assessment-notice"><span class="info-icon" aria-hidden="true">i</span><p>本結果為系統初步風險評估，僅供巡查參考，不作為房源合法性之行政認定。</p></aside>
  </div>
</template>

<style scoped lang="scss">
.source-assessment { padding: 0.9rem 1rem; border: 1px solid #dce7e5; border-radius: 0.5rem; background: #fff; }.source-assessment p + p { margin-top: 0.5rem; }.source-assessment > p:first-child { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; }.source-assessment strong { font-size: 0.95rem; }.source-assessment p { font-size: 0.9rem; overflow-wrap: anywhere; }.source-assessment .assessment-meta { color: #6b7281; font-size: var(--font-size-min); }.source-risk { font-size: 0.85rem; }.source-risk--high { color: #c9343b; }.source-risk--medium { color: #a86200; }.source-risk--low { color: #16834b; }.source-risk--unassessed { color: #697381; }
.risk-comparison { padding: 1.25rem 2.1rem 0; color: #283341; }
section + section { margin-top: 1.5rem; }h3 { display: flex; align-items: center; gap: 0.65rem; margin: 0 0 0.65rem; color: #283341; font-size: 1.15rem; font-weight: 700; }h3 :deep(svg) { flex-shrink: 0; width: 1.55rem; height: 1.55rem; padding: 0.3rem; border-radius: 50%; color: #ff7800; background: #fffaf2; }
h4, p { margin: 0; }h4 { font-size: 1.05rem; }p { line-height: 1.45; }
.risk-assessment { --risk-color: #697381; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem; padding: 1.25rem; border: 1px solid #e0e4e8; border-radius: 0.5rem; background: white; }
.risk-assessment--unassessed { --risk-color: #697381; }.risk-assessment--high { --risk-color: #ff252b; }.risk-assessment--medium { --risk-color: #ff8b2f; }.risk-assessment--low { --risk-color: #18c15c; }
.risk-assessment__summary { display: flex; align-items: flex-start; gap: 1rem; }.risk-assessment__icon { flex-shrink: 0; width: 2.7rem; height: 2.7rem; color: var(--risk-color); fill: none; stroke: currentColor; stroke-width: 2.7; stroke-linecap: round; stroke-linejoin: round; }.risk-assessment__body { min-width: 0; }.risk-assessment__body h4 { color: var(--risk-color); margin-bottom: 0.4rem; font-size: 1.2rem; font-weight: 500; }.risk-assessment p { color: #4d5869; font-size: 1rem; overflow-wrap: anywhere; }.risk-assessment__legend { border-left: 1px solid #e0e4e8; padding-left: 1.5rem; }.risk-assessment__legend h4 { color: #6c7585; font-weight: 500; margin-bottom: 0.35rem; }.risk-assessment__legend ul { list-style: none; padding: 0; margin: 0; }.risk-assessment__legend li { display: flex; align-items: baseline; gap: 0.45rem; font-size: 0.9rem; color: #4d5869; line-height: 1.8; }.legend-dot { flex-shrink: 0; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: #8c949e; }.legend-dot--high { background: #ff414b; }.legend-dot--medium { background: #ff943d; }.legend-dot--low { background: #19c45c; }
.section-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 0.75rem; }.comparison-source { margin-bottom: 0.65rem; color: #6c7585; font-size: 0.85rem; text-align: right; }
.comparison-list { padding: 0; margin: 0; list-style: none; border: 1px solid #e0e4e8; border-radius: 0.5rem; overflow: hidden; background: white; }.comparison-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.2rem 1rem; padding: 0.85rem 1rem; min-height: 3.9rem; }.comparison-row + .comparison-row { border-top: 1px solid #f0f1f3; }.comparison-row__label { display: flex; align-items: center; gap: 0.75rem; font-size: 1rem; font-weight: 500; }.row-icon { display: inline-grid; place-items: center; flex-shrink: 0; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: #382e88; color: white; }.row-icon--name { background: #ff9232; }.row-icon--address { background: #5c9fff; }.row-icon--phone { background: #19c45c; }.row-icon svg { width: 0.95rem; height: 0.95rem; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }.comparison-row > .status-badge { grid-column: 2; grid-row: 1 / span 2; }.comparison-row p { grid-column: 1; grid-row: 2; padding-left: 2.25rem; font-size: 0.85rem; color: #6b7281; overflow-wrap: anywhere; }
.status-badge { display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; font-size: 1rem; white-space: nowrap; font-weight: 500; }.status-badge--pending { color: #a86200; }.status-badge--match { color: #18b85c; }.status-badge--partial { color: #ff700f; }.status-badge--mismatch { color: #ff303c; }.status-badge--unavailable { color: #77808c; }.status-badge > span { font-weight: 400; }
.candidate-list { display: grid; gap: 0.8rem; }.candidate-card { display: grid; grid-template-columns: 3rem minmax(0, 1fr) auto; align-items: center; gap: 1rem; border: 1px solid #e0e4e8; border-radius: 0.5rem; padding: 1.2rem; background: white; }.candidate-icon { display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%; color: #6651ff; background: #eef1ff; }.candidate-icon svg { width: 1.5rem; height: 1.5rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }.candidate-card__body { min-width: 0; }.candidate-card h4 { color: #283341; overflow-wrap: anywhere; font-size: 1rem; font-weight: 500; }.candidate-card dl { margin: 0.25rem 0 0; font-size: 0.8rem; color: #6b7281; }.candidate-card dl > div { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: 0.5rem; }.candidate-card dd { margin: 0; overflow-wrap: anywhere; }.candidate-card__action { display: flex; flex-direction: column; align-items: flex-end; gap: 0.5rem; }.candidate-card__action .status-badge { background: #fff7ef; padding: 0.1rem 0.45rem; border-radius: 0.2rem; font-size: 0.9rem; }.candidate-card__action .status-badge--pending { color: #a86200; }.status-badge--match { background: #edf9f1; }.candidate-card__action .status-badge--mismatch { background: #fff0f1; }.candidate-card__action .status-badge--unavailable { background: #f0f2f5; }.candidate-card a, .candidate-card button { display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; min-height: 2.2rem; padding: 0.2rem 0.7rem; border: 1px solid #00b5b4; border-radius: 0.25rem; background: transparent; color: var(--color-primary-600); font: inherit; font-size: 1rem; white-space: nowrap; text-decoration: none; }.candidate-card a:hover { background: var(--color-primary-100); }.candidate-card button:disabled { opacity: 0.5; cursor: not-allowed; }
.empty-state { padding: 1.75rem 1rem; text-align: center; border: 1px dashed #ccd9d6; border-radius: 0.5rem; color: var(--color-text-muted); font-size: 0.9rem; }.assessment-notice { display: flex; align-items: center; gap: 0.8rem; padding: 1rem; margin-top: 1.5rem; border-radius: 0.5rem; background: #e8f0ff; color: #283341; }.assessment-notice p { font-size: 0.9rem; line-height: 1.6; }.info-icon { display: inline-grid; place-items: center; flex-shrink: 0; width: 1.6rem; height: 1.6rem; border: 3px solid #075bc7; color: #075bc7; border-radius: 50%; font-size: 1.05rem; font-weight: 700; line-height: 1; }
@media (max-width: 47.99rem) { .risk-comparison { padding: 1rem 1.25rem 0; }.risk-assessment { grid-template-columns: 1fr; gap: 1rem; }.risk-assessment__legend { padding: 1rem 0 0; border-left: 0; border-top: 1px solid #e0e4e8; }.section-heading { flex-wrap: wrap; gap: 0; }.comparison-source { margin-left: 2.2rem; text-align: left; }.comparison-row { grid-template-columns: minmax(0, 1fr) auto; gap: 0.5rem; }.comparison-row p { grid-column: 1; grid-row: 2; }.comparison-row > .status-badge { grid-column: 2; grid-row: 1 / span 2; }.candidate-card { grid-template-columns: 2.5rem minmax(0, 1fr); gap: 0.75rem; padding: 1rem; }.candidate-icon { width: 2.5rem; height: 2.5rem; }.candidate-card__action { grid-column: 2; flex-direction: row; justify-content: space-between; align-items: center; flex-wrap: wrap; }.candidate-card dl > div { grid-template-columns: 1fr; gap: 0; } }
</style>

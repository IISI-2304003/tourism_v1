<script setup>
import { ref } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { RUN_LABELS } from '@/domain/inspectionContracts'
import { getExecutionRuns } from '@/services/dashboardService'
import { formatTaiwanDateTime, taiwanDate } from '@/utils/dateTime'
import DashboardPanel from './DashboardPanel.vue'

const props = defineProps({ info: { type: Object, default: null }, today: { type: String, default: '' } })
const dialog = ref(null)
const date = ref('')
const status = ref('')
const items = ref([])
const loading = ref(false)
const error = ref('')
const numberFormat = new Intl.NumberFormat('zh-TW')
let lastQuery
let requestVersion = 0

async function load(query) {
  const version = ++requestVersion
  lastQuery = query
  loading.value = true
  error.value = ''
  try {
    const response = await getExecutionRuns(query)
    if (version === requestVersion) items.value = response.items
  } catch {
    if (version === requestVersion) error.value = '巡查執行紀錄載入失敗，請重新查詢。'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

function search() {
  if (!loading.value) return load({ date: date.value, status: status.value })
}

function reset() {
  date.value = props.today || taiwanDate(new Date())
  status.value = ''
  return search()
}

function open() {
  items.value = []
  dialog.value.showModal()
  reset()
}

function onClose() {
  requestVersion++
  loading.value = false
}
</script>

<template>
  <DashboardPanel title="巡查執行資訊">
    <div v-if="info" class="execution">
      <dl>
        <div><dt>最近執行時間</dt><dd>{{ info.lastRunAt || '—' }}</dd></div>
        <div><dt>下次排程時間</dt><dd>{{ info.nextRunAt || '未設定' }}</dd></div>
      </dl>
      <dl>
        <div><dt>巡查頻率</dt><dd>{{ info.schedule || '未設定' }}</dd></div>
        <div><dt>巡查狀態</dt><dd class="status"><span :style="{ background: info.statusTone === 'success' ? '#15b768' : '#7a8986' }" aria-hidden="true"></span>{{ info.status }}</dd></div>
      </dl>
    </div>
    <p v-else class="empty">目前沒有執行資訊</p>
    <button type="button" class="execution-link" @click="open">查看執行紀錄 <span aria-hidden="true">→</span></button>
  </DashboardPanel>

  <dialog ref="dialog" class="execution-dialog" aria-labelledby="execution-dialog-title" @close="onClose">
    <header class="dialog-header">
      <h2 id="execution-dialog-title">巡查執行紀錄</h2>
      <button type="button" class="dialog-close" aria-label="關閉巡查執行紀錄" autofocus @click="dialog.close()">×</button>
    </header>
    <form @submit.prevent="search">
      <fieldset :disabled="loading" class="execution-filters">
        <label for="execution-date">執行日期
          <input id="execution-date" v-model="date" type="date" required>
        </label>
        <label for="execution-status">執行狀態
          <select id="execution-status" v-model="status">
            <option value="">全部</option>
            <option v-for="(label, code) in RUN_LABELS" :key="code" :value="code">{{ label }}</option>
          </select>
        </label>
        <div class="filter-actions">
          <button type="button" class="dialog-button" @click="reset">重設</button>
          <button type="submit" class="dialog-button dialog-button--primary"><AppIcon name="search" />查詢</button>
        </div>
      </fieldset>
    </form>
    <p v-if="loading" class="dialog-message" role="status">巡查執行紀錄載入中…</p>
    <div v-else-if="error" class="dialog-message" role="alert">
      {{ error }} <button type="button" class="dialog-button" @click="load(lastQuery)">重試</button>
    </div>
    <p v-else-if="!items.length" class="dialog-message" role="status">查無紀錄</p>
    <div v-else class="execution-table">
      <table>
        <caption class="sr-only">巡查執行紀錄</caption>
        <thead><tr><th scope="col">巡查平台</th><th scope="col">執行開始時間</th><th scope="col">執行結束時間</th><th scope="col">取得筆數</th><th scope="col">執行狀態</th></tr></thead>
        <tbody>
          <tr v-for="run in items" :key="run.id">
            <td>{{ run.platform || '—' }}</td>
            <td>{{ formatTaiwanDateTime(run.startedAt) }}</td>
            <td>{{ formatTaiwanDateTime(run.endedAt) }}</td>
            <td>{{ Number.isFinite(run.acquiredCount) ? numberFormat.format(run.acquiredCount) : '—' }}</td>
            <td><span :class="['run-status', `run-status--${run.status}`]">{{ RUN_LABELS[run.status] || '狀態未提供' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="demo-note">以上為展示資料，執行時間採臺灣時間。</p>
  </dialog>
</template>

<style scoped lang="scss">
.execution { display: grid; padding: 0.7rem 1.35rem 0; grid-template-columns: 1fr 1fr; align-items: center; gap: 0.5rem 1.2rem; }
dl { margin: 0; font-size: var(--font-size-min); } dl div { display: grid; grid-template-columns: 5.2rem minmax(0, 1fr); } dt { color: #5d6967; } dd { margin: 0; color: #303b39; overflow-wrap: anywhere; }
.status { display: flex; align-items: center; gap: 0.35rem; }.status span { width: 0.45rem; height: 0.45rem; border-radius: 50%; background: #15b768; }
.execution-link { display: block; min-height: 2.5rem; margin: 0.15rem auto 0.55rem; padding: 0.35rem 0.75rem; border: 0; background: transparent; color: var(--color-primary-600); font-size: var(--font-size-min); font-weight: 700; cursor: pointer; }
.empty { padding: 1.5rem; color: var(--color-text-muted); text-align: center; }
.execution-dialog { width: min(51rem, calc(100% - 2rem)); max-height: calc(100dvh - 2rem); padding: clamp(1rem, 4vw, 2rem); border: 0; border-radius: 1rem; color: var(--color-text); background: white; box-shadow: var(--shadow-card); }
.execution-dialog::backdrop { background: rgb(0 0 0 / 40%); }
.dialog-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.dialog-header h2 { margin: 0; font-size: 1.25rem; }
.dialog-close { min-width: 2.5rem; min-height: 2.5rem; border: 0; background: transparent; color: var(--color-text-muted); font-size: 1.35rem; cursor: pointer; }
.execution-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; min-width: 0; margin: 0 0 1rem; padding: 0; border: 0; }
.execution-filters label, .filter-actions { display: flex; align-items: center; gap: 0.5rem; }
.execution-filters input, .execution-filters select, .dialog-button { min-height: 2.4rem; padding: 0.35rem 0.65rem; border: 1px solid #bdcbca; border-radius: 0.4rem; background: white; color: inherit; font: inherit; }
.filter-actions { margin-inline-start: auto; }
.dialog-button { display: inline-flex; align-items: center; gap: 0.3rem; border-color: var(--color-primary-600); color: var(--color-primary-700); cursor: pointer; }
.dialog-button--primary { background: var(--color-primary-600); color: white; }
.dialog-button svg { width: 1rem; height: 1rem; }
.dialog-button:disabled { opacity: 0.65; cursor: default; }
.execution-table { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; white-space: nowrap; font-size: 0.875rem; }
th, td { padding: 0.7rem; border-bottom: 1px solid #e5ebeb; text-align: center; }
th { background: #def0f0; }
th:first-child, td:first-child { text-align: left; }
.run-status { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 1rem; background: #eef2f4; color: #46566a; font-size: var(--font-size-min); }
.run-status--COMPLETED { background: #e0f7e9; color: #166740; }
.run-status--RUNNING { background: #e8f2fc; color: #245b91; }
.run-status--FAILED { background: #feeeee; color: #a42332; }
.dialog-message { padding: 1rem 0; text-align: center; }
.demo-note { margin: 1rem 0 0; color: var(--color-text-muted); font-size: var(--font-size-min); }
@media (max-width: 35.99rem) { .execution { grid-template-columns: 1fr; } }
</style>

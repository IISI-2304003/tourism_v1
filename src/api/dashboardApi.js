/**
 * 正式 API 介接點。後端契約確定後，再由此處處理網址、參數與原始回傳。
 * Vue 元件不會直接依賴此模組。
 */
export async function fetchDashboardFromApi() {
  throw new Error('Dashboard API contract is not configured.')
}

// 正式路徑及欄位待確認。介接時將回應轉換為前端 ExecutionRunResult。
export async function fetchExecutionRunsFromApi() {
  throw new Error('巡查執行紀錄 API 尚未設定。')
}

// 後端契約確認後，在此實作 HTTP、驗證與回傳欄位轉換。
// query: keyword/platform/city/district/risk/startDate/endDate/sort/page/pageSize
// list 回傳 { items: Listing[], total: number }；detail 回傳 Listing。
// 詳情可選欄位：images: string[]、roomTypes: string[]、price: string | null、sourceUrl: string | null。
// detail 的 riskComparison 可為 null；有資料時包含 level、summary、explanation、comparisons[]、candidates[]。
// comparison: key/label/description/status；candidate: id/name/registrationNumber/address/status/url。
// status 使用 match/partial/mismatch/unavailable；不得由 description 推論狀態或合法性。
const unconfigured = async () => { throw new Error('房源巡查 API 尚未設定。') }
export const inspectionsApi = {
  // 內部初始化介面：取得伺服器時間／查詢情境；正式 API 配置仍待確認。
  context: unconfigured,
  query: unconfigured,
  detail: unconfigured,
  platforms: unconfigured,
  locations: unconfigured,
  // 內部服務入口；正式歷程與存證端點／下載授權待確認。
  history: unconfigured,
  evidence: unconfigured,
  // 必須由當次巡查紀錄ID取得存證，不以其他刊登或時間的檔案替代。
  evidenceForRecord: unconfigured,
}

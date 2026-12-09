// 後端契約確認後，在此實作 HTTP、驗證與回傳欄位轉換。
// query: keyword/platform/city/district/risk/startDate/endDate/sort/page/pageSize
// list 回傳 { items: Listing[], total: number }；detail 回傳 Listing。
// 詳情可選欄位：images: string[]、roomTypes: string[]、price: string | null、sourceUrl: string | null。
// 基本資訊依前端 PlatformListing 轉換刊登座標、資料取得狀態及計價單位。
// firstDiscoveredAt 沿用整併房源的首次成功擷取時間，正式回傳欄位待確認。
// detail.risk 是整併房源的風險；各刊登的 riskComparison 依 PublicationRiskComparison 轉換。
// 本次比對、各候選的比對及上次有效評估分開保留，由後端提供結果與比對時間。
const unconfigured = async () => { throw new Error('房源巡查 API 尚未設定。') }
export const inspectionsApi = {
  // 內部初始化介面：取得伺服器時間／查詢情境；正式 API 配置仍待確認。
  context: unconfigured,
  query: unconfigured,
  detail: unconfigured,
  platforms: unconfigured,
  locations: unconfigured,
  // 歷程回應轉成 InspectionRecord，保留後端指定的 changeKinds、全歷史標籤及當次價格快照。
  // 正式歷程與存證端點／下載授權待確認。
  history: unconfigured,
  evidence: unconfigured,
  // 必須由當次巡查紀錄ID取得存證，不以其他刊登或時間的檔案替代。
  evidenceForRecord: unconfigured,
}

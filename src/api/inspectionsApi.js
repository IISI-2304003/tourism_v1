// 後端契約確認後，在此實作 HTTP、驗證與回傳欄位轉換。
// query: keyword/platform/city/district/risk/startDate/endDate/sort/page/pageSize
// list 回傳 { items: Listing[], total: number }；detail 回傳 Listing。
// 詳情可選欄位：images: string[]、roomTypes: string[]、price: string | null、sourceUrl: string | null。
const unconfigured = async () => { throw new Error('房源巡查 API 尚未設定。') }
export const inspectionsApi = {
  query: unconfigured,
  detail: unconfigured,
  platforms: unconfigured,
  locations: unconfigured,
}


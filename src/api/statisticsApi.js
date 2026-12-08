/** 後端尚未確認路徑、參數、報表格式及權限；不得以 Mock 假裝正式回應。 */
const unconfigured = async () => { throw new Error('統計與報表 API 尚未設定。') }
export const statisticsApi = { query: unconfigured, exportReport: unconfigured }

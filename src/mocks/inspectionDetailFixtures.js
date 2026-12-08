// 少量固定展示覆寫；不是風險、比對、價格或異動判定規則。
const base = import.meta.env?.BASE_URL ?? '/'
export const publicationOverrides = {
  'publication-1-1': { sourceUrl: 'https://example.com/?mock=publication-1-1' },
  'publication-1-2': { address: null, phone: null, roomTypes: ['雙人房'], price: 'NT$3,000～5,500', risk: 'medium', riskReason: '測試情境：此平台資訊部分相似，電話與地址未提供。' },
}
export const recordSnapshotOverrides = {
  'inspection-1-1-1': { price: 'NT$2,600～6,500' },
  'inspection-1-1-2': { price: 'NT$2,600～6,500' },
}
export const recordDisplayOverrides = {
  'inspection-1-1-3': { changeLabel: '價格異動', changeKind: 'price', changeDescription: '測試資料指定：相同住宿條件之價格異動。' },
}
export const evidenceFileFixtures = {
  'inspection-1-1-2': {
    screenshot: { available: true, canPreview: true, canDownload: true, url: `${base}mock-evidence/inspection-1-1-2.png`, fileName: 'MOCK-inspection-1-1-2.png', mimeType: 'image/png', missingReason: null },
    html: { available: true, canDownload: true, url: `${base}mock-evidence/inspection-1-1-2.html`, fileName: 'MOCK-inspection-1-1-2.html', mimeType: 'text/html', missingReason: null },
  },
}
export const publicationComparisonOverrides = {
  'publication-1-2': {
    level: 'medium', summary: '測試情境：目前 Airbnb 刊登僅部分資訊相似，且缺少地址與電話，需補充查核。',
    comparisons: [
      { key: 'registry', label: '合法旅宿名單比對', description: '尚未找到完全一致的合法旅宿，候選待確認。', status: 'pending' },
      { key: 'name', label: '房源名稱', description: '與候選旅宿名稱部分相似。', status: 'partial' },
      { key: 'address', label: '地址資訊', description: '目前平台未提供地址，無法比對。', status: 'unavailable' },
      { key: 'phone', label: '聯絡電話', description: '目前平台未提供電話，無法比對。', status: 'unavailable' },
    ],
    candidates: [{ id: 'publication-1-2-candidate-1', name: '測試候選旅宿（虛構）', registrationNumber: '模擬登記字號 DEMO-001', address: '示範縣市示範路 1 號（虛構）', status: 'pending', matchBasis: '名稱部分相似；候選順位待確認。', url: null }],
  },
}

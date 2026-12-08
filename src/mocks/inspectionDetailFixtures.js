// 少量固定展示覆寫；不是風險、比對、價格或異動判定規則。
const base = import.meta.env?.BASE_URL ?? '/'
export const publicationOverrides = {
  'publication-1-1': { sourceUrl: 'https://example.com/?mock=publication-1-1' },
  'publication-1-2': { address: null, phone: null, roomTypes: ['雙人房'], price: 'NT$3,000～5,500' },
}
// 僅供基本資訊頁籤展示，各筆刊登的資料與取得狀態分開指定。
export const publicationBasicInfoFixtures = {
  'publication-1-1': {
    acquisition: { address: 'obtained', phone: 'obtained', host: 'not_attempted' },
    publicationCoordinates: { latitude: 25.05235, longitude: 121.52246 },
    roomCount: 3,
    priceUnit: '晚',
  },
  'publication-1-2': {
    acquisition: { address: 'not_obtained', phone: 'not_attempted', host: 'obtained' },
    host: '示範刊登者',
    floorUnit: '3 樓',
  },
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

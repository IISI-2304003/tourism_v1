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
// 同刊登三次巡查皆為同住宿日期、房型與入住人數的報價。
const bookingQuote = { priceUnit: '晚', mockStayKey: '2026-12-20｜雙人房｜2 人｜1 晚' }
const earlierQuote = { ...bookingQuote, price: 'NT$2,600～6,500', phone: '0912990000' }
export const recordFixtures = {
  'inspection-1-1-1': { snapshot: earlierQuote },
  'inspection-1-1-2': { snapshot: earlierQuote, changeKinds: ['unchanged'] },
  'inspection-1-1-3': {
    snapshot: bookingQuote,
    changeKinds: ['price', 'data'],
    changeDescription: '同一刊登、相同住宿條件的價格更新，聯絡電話亦有變更。',
  },
  'inspection-1-2-2': {
    listingStatus: 'removed', snapshot: { name: null, price: null },
    changeKinds: ['listing_status'], changeDescription: '本次取得平台明確顯示刊登已移除的頁面。',
  },
  'inspection-1-2-3': {
    changeKinds: ['listing_status'], changeDescription: '同一刊登由已下架恢復為有效刊登頁面。',
  },
  'inspection-5-1-4': {
    captureStatus: 'FAILED', listingStatus: 'unavailable',
    snapshot: { name: null, address: null, phone: null, price: null },
    changeDescription: '本次連線逾時，無法確認刊登狀態。',
  },
}
export const extraRecordTimes = { 'publication-5-1': '2026-12-02T14:00:00+08:00' }
export const evidenceFileFixtures = {
  'inspection-1-1-2': {
    screenshot: { available: true, canPreview: true, canDownload: true, url: `${base}mock-evidence/inspection-1-1-2.png`, fileName: 'MOCK-inspection-1-1-2.png', mimeType: 'image/png', missingReason: null },
    html: { available: true, canDownload: true, url: `${base}mock-evidence/inspection-1-1-2.html`, fileName: 'MOCK-inspection-1-1-2.html', mimeType: 'text/html', missingReason: null },
  },
}

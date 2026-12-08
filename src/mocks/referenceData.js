// 固定 Mock 快照時間，不視為正式系統更新時間或排程設定。
export const MOCK_AS_OF = '2026-12-03T12:00:00+08:00'
export const MOCK_METADATA = Object.freeze({ asOf: MOCK_AS_OF, timeZone: 'Asia/Taipei', isMock: true, schemaVersion: 'stage-1', rulesVersion: 'mock-only', registryVersion: 'mock-registry' })
export const platformCatalog = [
  { id: 'booking', name: 'Booking.com', mark: 'B', color: '#347af2' },
  { id: 'airbnb', name: 'Airbnb', mark: 'A', color: '#f04444' },
  { id: 'agoda', name: 'Agoda', mark: '●', color: '#f5bd00' },
  { id: 'instagram', name: 'Instagram', mark: 'I', color: '#a348da', enabled: false },
]
export const platformOptions = platformCatalog.filter(platform => platform.enabled !== false)
export const locations = [
  { name: '臺北市', districts: ['中山區', '大安區'] },
  { name: '宜蘭縣', districts: ['頭城鎮', '礁溪鄉'] },
  { name: '臺中市', districts: ['和平區', '西區'] },
  { name: '南投縣', districts: ['鹿谷鄉', '魚池鄉'] },
  { name: '高雄市', districts: ['鹽埕區', '鼓山區'] },
]

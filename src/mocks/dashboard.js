const dashboardMock = {
  metrics: [
    { id: 'inspections', label: '本月巡查筆數', value: '12,846', unit: '件', comparisonLabel: '較昨日', comparison: '5.23%', trend: 'up', icon: 'search', tone: 'blue' },
    { id: 'suspected', label: '疑似非法房源數', value: '326', unit: '件', comparisonLabel: '較昨日', comparison: '8.17%', trend: 'up', icon: 'alert', tone: 'red' },
    { id: 'high-risk', label: '高風險房源數', value: '87', unit: '件', comparisonLabel: '較昨日', comparison: '2.11%', trend: 'down', icon: 'shield', tone: 'green' },
    { id: 'platforms', label: '涵蓋平台數', value: '7', unit: '個', comparisonLabel: '較昨日', comparison: '—', trend: 'neutral', icon: 'platform', tone: 'purple' },
  ],
  hotspots: [
    { id: 1, city: '臺北市', longitude: 121.5654, latitude: 25.033, risk: 96, count: 82 },
    { id: 2, city: '臺中市', longitude: 120.6736, latitude: 24.1477, risk: 89, count: 61 },
    { id: 3, city: '高雄市', longitude: 120.3014, latitude: 22.6273, risk: 85, count: 41 },
    { id: 4, city: '新北市', longitude: 121.4628, latitude: 25.0169, risk: 76, count: 53 },
    { id: 5, city: '臺南市', longitude: 120.227, latitude: 22.9997, risk: 72, count: 32 },
    { id: 6, city: '宜蘭縣', longitude: 121.7533, latitude: 24.757, risk: 58, count: 24 },
    { id: 7, city: '花蓮縣', longitude: 121.6015, latitude: 23.9911, risk: 52, count: 21 },
    { id: 8, city: '屏東縣', longitude: 120.5488, latitude: 22.5519, risk: 48, count: 19 },
    { id: 9, city: '臺東縣', longitude: 121.1438, latitude: 22.7554, risk: 45, count: 16 },
  ],
  cityRanking: [
    { city: '臺北市', count: 82, color: '#f23d4c' },
    { city: '臺中市', count: 61, color: '#ff7717' },
    { city: '新北市', count: 53, color: '#f7c900' },
    { city: '高雄市', count: 41, color: '#35b7af' },
    { city: '臺南市', count: 32, color: '#18b99f' },
  ],
  recentListings: [
    { id: 'L-001', name: 'OO精品旅宿', location: '臺北市中山區', source: 'B', tone: 'blue', thumbnail: 'room' },
    { id: 'L-002', name: '海灣民宿', location: '宜蘭縣頭城鎮', source: 'A', tone: 'red', thumbnail: 'coast' },
    { id: 'L-003', name: '山泉小屋', location: '臺中市和平區', source: 'I', tone: 'purple', thumbnail: 'cabin' },
  ],
  inspectionTrend: [
    { month: '12月', inspected: 9350, suspected: 180 },
    { month: '1月', inspected: 8120, suspected: 205 },
    { month: '2月', inspected: 7680, suspected: 235 },
    { month: '3月', inspected: 8010, suspected: 355 },
    { month: '4月', inspected: 8620, suspected: 310 },
    { month: '5月', inspected: 7900, suspected: 405 },
  ],
  platformStats: [
    { platform: 'Booking.com', count: 3852, color: '#347af2' },
    { platform: 'Airbnb', count: 2986, color: '#f04444' },
    { platform: 'Agoda', count: 2415, color: '#f5bd00' },
    { platform: '其他平台', count: 832, color: '#c58af2' },
  ],
  execution: { lastRunAt: '2024/05/31 10:30', nextRunAt: '2024/06/01 02:00', schedule: '每日 02:00 自動執行', status: '正常運行中', statusTone: 'success' },
}

export async function getDashboardMock() {
  return structuredClone(dashboardMock)
}

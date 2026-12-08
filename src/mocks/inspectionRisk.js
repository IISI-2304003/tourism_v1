import { listings } from './inspections'

// 固定展示情境，並非比對演算法、評分公式或合法性判定。
const scenarios = [
  {
    summary: '部分房源資訊與模擬名單資料存在差異，建議巡查時進一步確認。',
    explanation: '高風險｜建議優先查核',
    comparisons: [
      { key: 'registry', label: '合法旅宿名單比對', description: '未找到完全符合資料，仍需進一步確認。', status: 'unavailable' },
      { key: 'name', label: '房源名稱', description: '與候選旅宿名稱部分相似。', status: 'partial' },
      { key: 'address', label: '地址資訊', description: '與模擬登記地址不相符。', status: 'mismatch' },
      { key: 'phone', label: '聯絡電話', description: '尚無足夠的登記電話資料可供比對。', status: 'unavailable' },
    ],
    candidates: [
      { name: '示範旅宿甲（虛構）', registrationNumber: '模擬登記字號 A-001', address: '示範縣市示範路 1 號（虛構地址）', status: 'partial', url: null },
      { name: '示範旅宿乙（虛構）', registrationNumber: '模擬登記字號 A-002', address: '示範縣市示範路 2 號（虛構地址）', status: 'partial', url: 'https://example.com/?demo=lodging-b' },
    ],
  },
  {
    summary: '部分資訊相符，另有欄位僅部分相似，需進一步核對原始資料。',
    explanation: '中風險｜建議補充核對',
    comparisons: [
      { key: 'registry', label: '合法旅宿名單比對', description: '找到可能對應的模擬登記資料。', status: 'partial' },
      { key: 'name', label: '房源名稱', description: '與模擬登記名稱相符。', status: 'match' },
      { key: 'address', label: '地址資訊', description: '地址部分相似，門牌資訊仍需確認。', status: 'partial' },
      { key: 'phone', label: '聯絡電話', description: '與模擬登記電話相符。', status: 'match' },
    ],
    candidates: [{ name: '示範旅宿丙（虛構）', registrationNumber: '模擬登記字號 B-001', address: '示範縣市示範街 3 號（虛構地址）', status: 'partial', url: null }],
  },
  {
    summary: '此展示樣本的名稱、地址與電話均與模擬登記資訊相符，仍僅供巡查參考。',
    explanation: '低風險｜保留巡查確認',
    comparisons: [
      { key: 'registry', label: '合法旅宿名單比對', description: '找到相符的模擬名單資料。', status: 'match' },
      { key: 'name', label: '房源名稱', description: '與模擬登記名稱相符。', status: 'match' },
      { key: 'address', label: '地址資訊', description: '與模擬登記地址相符。', status: 'match' },
      { key: 'phone', label: '聯絡電話', description: '與模擬登記電話相符。', status: 'match' },
    ],
    candidates: [{ name: '示範旅宿丁（虛構）', registrationNumber: '模擬登記字號 C-001', address: '示範縣市示範路 4 號（虛構地址）', status: 'match', url: null }],
  },
]
const scenarioByRisk = { high: scenarios[0], medium: scenarios[1], low: scenarios[2] }
export const riskComparisons = Object.fromEntries(listings.map(listing => {
  const index = Number(listing.id.split('-').at(-1)) - 1
  const scenario = listing.risk === 'unassessed' ? {
    summary: '展示樣本：本次資料不足，尚未評估。', explanation: '未評估｜資料不足',
    comparisons: ['registry', 'name', 'address', 'phone'].map((key, i) => ({ key, label: ['合法旅宿名單比對', '房源名稱', '地址資訊', '聯絡電話'][i], description: '本次暫無可用比對資料。', status: 'unavailable' })), candidates: [],
  } : structuredClone(scenarioByRisk[listing.risk])
  return [listing.id, {
    ...scenario,
    level: listing.risk,
    assessedAt: listing.assessedAt, sourceListingId: listing.representativeListingId, sourcePlatform: listing.platform,
    rulesVersion: 'mock-only', registryVersion: 'mock-registry',
    sourceLabel: '臺灣旅宿網（模擬資料）',
    // 設計稿的展示說明，不參與評分或比對運算。
    legend: [
      { level: 'high', text: '高風險：多項資訊不符或無法比對' },
      { level: 'medium', text: '中風險：部分資訊不符或不完整' },
      { level: 'low', text: '低風險：資訊相符或差異輕微' },
      { level: 'unassessed', text: '未評估：本次資料不足或名單異常' },
    ],
    // 部分樣本刻意沒有候選資料，展示空資料狀態。
    candidates: index % 6 === 4 ? [] : scenario.candidates.map((candidate, i) => ({ ...candidate, matchBasis: candidate.matchBasis || '模擬候選關聯；實際比對依據待確認。', id: `${listing.id}-candidate-${i + 1}` })),
  }]
}))

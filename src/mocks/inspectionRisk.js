// 固定展示情境與同版名單。候選關聯、欄位結果及風險均由 fixture 明確指定。
const unavailable = ['unavailable', 'unavailable', 'unavailable']
const matchAddress = ['match', 'match', 'unavailable']
const partialAddress = ['match', 'partial', 'unavailable']
const registry = {
  'publication-1-1': { city: '臺北市', name: '示範和風旅館', address: '臺北市中山區中正路 14 號', phone: '0912000000', url: 'https://example.com/?demo=lodging-a' },
  'publication-1-2': { city: '臺北市', name: 'OO精品旅宿', address: '臺北市中山區中正路 12 號', phone: null },
  'publication-10-1': { city: '高雄市', name: '田野時光', address: '高雄市鼓山區中正路', phone: null },
  'publication-13-1': { city: '臺中市', name: '漫步旅宿', address: '臺中市和平區中正路', phone: null },
  'publication-13-2': { city: '臺中市', name: '漫步旅宿（Airbnb示範刊登）', address: '臺中市和平區中正路', phone: null },
  'publication-22-1': { city: '宜蘭縣', name: '青山民宿', address: '宜蘭縣頭城鎮中正路', phone: null },
  'publication-22-2': { city: '宜蘭縣', name: '青山民宿（Agoda示範刊登）', address: '宜蘭縣頭城鎮中正路', phone: null },
}

const scenarios = {
  noCandidate: {
    ruleId: 'R03', level: 'high',
    reason: '名單正常，已取得房源名稱及完整地址，查無可能對應的合法旅宿。',
  },
  partialAddress: {
    ruleId: 'R05', level: 'medium', statuses: partialAddress,
    reason: '候選名稱相符，候選地址缺門牌，電話無法比對，仍須查證。',
    registryEntry: publication => ({ name: publication.name, address: `${publication.city}${publication.district}中正路`, phone: null }),
  },
  matchingAddress: {
    ruleId: 'R02', level: 'low', statuses: matchAddress,
    reason: '唯一候選的完整地址及名稱相符。候選電話未提供，其餘已知欄位無明確衝突。',
    registryEntry: publication => ({ name: publication.name, address: publication.address, phone: null }),
  },
  registryUnavailable: {
    ruleId: 'R01', level: 'unassessed', registryStatus: 'unavailable', comparisonStatus: 'error',
    reason: '本次模擬名單無法使用，暫停比對與風險判定。',
  },
}

const propertyCases = [
  'partialAddress', 'partialAddress', 'partialAddress', 'matchingAddress', 'noCandidate', 'noCandidate',
  'partialAddress', 'partialAddress', 'matchingAddress', 'partialAddress', 'noCandidate', 'partialAddress',
  'partialAddress', 'matchingAddress', 'noCandidate', 'noCandidate', 'partialAddress', 'partialAddress',
  'matchingAddress', 'noCandidate', 'registryUnavailable', 'partialAddress', 'partialAddress', 'registryUnavailable',
]
const peerResults = ['partial', 'partial', 'unavailable']
function incompleteCandidates(primaryId, secondaryId) {
  return {
    ...scenarios.partialAddress,
    reason: '同縣市有兩筆名稱相符或部分相似的候選，兩筆皆缺門牌且電話無法比對，仍須查證。',
    matches: [[primaryId, partialAddress], [secondaryId, peerResults]],
  }
}
const publicationCases = {
  'publication-1-1': {
    ruleId: 'R02', level: 'low',
    reason: '唯一最高順位候選的完整地址及名稱相符，優先於僅電話相符的候選。該候選電話未提供，其餘已知欄位無明確衝突。',
    matches: [['publication-1-2', matchAddress], ['publication-1-1', ['mismatch', 'mismatch', 'match']]],
    matched: 'publication-1-2',
  },
  'publication-1-2': {
    ruleId: 'R05', level: 'medium',
    reason: '同縣市候選名稱部分相似，刊登未提供地址與電話，無法確認是否為同一旅宿。',
    matches: [['publication-1-2', ['partial', 'unavailable', 'unavailable']]],
  },
  'publication-10-2': {
    ruleId: 'R05', level: 'medium',
    reason: '同縣市候選名稱部分相似，候選地址缺門牌，電話無法比對，仍須查證。',
    matches: [['publication-10-1', peerResults]],
  },
  'publication-13-1': incompleteCandidates('publication-13-1', 'publication-13-2'),
  'publication-13-2': incompleteCandidates('publication-13-2', 'publication-13-1'),
  'publication-22-1': incompleteCandidates('publication-22-1', 'publication-22-2'),
  'publication-22-2': incompleteCandidates('publication-22-2', 'publication-22-1'),
}
const previousAssessments = {
  'publication-21-1': { level: 'low', assessedAt: '2026-08-01T10:00:00+08:00' },
}
const overallReasons = {
  'listing-1': 'Booking.com 刊登為低風險，Airbnb 刊登因缺少地址及電話且候選名稱部分相似，整體為中風險。',
  'listing-10': 'Airbnb 與 Agoda 刊登的候選皆缺完整門牌，兩筆刊登均為中風險。',
  'listing-13': publicationCases['publication-13-1'].reason,
  'listing-22': publicationCases['publication-22-1'].reason,
}
const fields = ['name', 'address', 'phone']
const propertyScenario = id => scenarios[propertyCases[Number(id.split('-').at(-1)) - 1]]

export function createMockRegistry(publications) {
  const entries = new Map(Object.entries(registry))
  for (const publication of publications) {
    if (entries.has(publication.id) || publicationCases[publication.id]) continue
    const entry = propertyScenario(publication.propertyId).registryEntry?.(publication)
    if (entry) entries.set(publication.id, { city: publication.city, ...entry })
  }
  return entries
}

export function publicationRiskFixture(publication, registryEntries) {
  const scenario = publicationCases[publication.id] ?? propertyScenario(publication.propertyId)
  const matches = scenario.matches ?? (scenario.registryEntry ? [[publication.id, scenario.statuses]] : [])
  const selected = matches.length === 1 ? matches[0] : matches.find(([id]) => id === scenario.matched)
  const statuses = selected?.[1] ?? unavailable
  return {
    level: scenario.level, ruleId: scenario.ruleId, registryStatus: scenario.registryStatus ?? 'available',
    comparisonStatus: scenario.comparisonStatus ?? 'completed',
    previousAssessment: previousAssessments[publication.id] ?? null,
    summary: scenario.reason, sourceLabel: '臺灣旅宿網（模擬資料）',
    comparisons: fields.map((key, i) => ({ key, status: statuses[i], sourceValue: publication[key] ?? null })),
    matchedCandidateId: selected ? `${selected[0]}-candidate-1` : null,
    assessedAt: publication.assessedAt, sourceListingId: publication.id, sourcePlatform: publication.platform,
    rulesVersion: publication.rulesVersion, registryVersion: publication.registryVersion,
    candidates: matches.map(([id, results]) => ({
      id: `${id}-candidate-1`, registrationNumber: `模擬登記字號 ${id}`, url: null, ...registryEntries.get(id),
      comparisons: fields.map((key, i) => ({ key, status: results[i] })),
    })),
  }
}

export function propertyRiskFixture(propertyId) {
  const scenario = propertyScenario(propertyId)
  return { level: scenario.level, summary: overallReasons[propertyId] ?? scenario.reason }
}

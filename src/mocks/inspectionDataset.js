import { locations, platformCatalog, platformOptions, MOCK_METADATA } from './referenceData.js'
import { publicationOverrides, recordFixtures, extraRecordTimes, evidenceFileFixtures } from './inspectionDetailFixtures.js'
import { createMockRegistry, propertyRiskFixture, publicationRiskFixture } from './inspectionRisk.js'

// 明確指定的合成資料，不代表真實平台房源、座標、整併或風險判定。
const photos = ['photo-1566073771259-6a8506099945', 'photo-1571896349842-33c89424de2d', 'photo-1449158743715-0a90ebb6d2d8', 'photo-1449844908441-8829872d2607', 'photo-1582719478250-c89cae4dc85b']
const names = ['OO精品旅宿', '海灣民宿', '山景小屋', '森林小棧', '日光旅宿', '濱海小屋', '池畔假期', '紅屋民宿', '南風旅居', '田野時光', '城市驛站', '山嵐小築', '漫步旅宿', '晴天小院', '綠光民宿', '海風旅店', '星空小屋', '日和旅居', '湖畔山居', '悠然小棧', '晨曦旅宿', '青山民宿', '木屋假期', '暖陽旅店']

const firstDates = ['2026-12-03', '2026-12-02', '2026-11-29', '2026-11-20', '2026-11-10', '2026-09-08', '2026-11-04', '2026-11-03', '2026-10-28', '2026-10-16', '2026-10-04', '2026-09-25', '2026-09-14', '2026-09-05', '2026-08-28', '2026-08-20', '2026-08-12', '2026-08-04', '2026-07-28', '2026-07-21', '2026-07-15', '2026-07-10', '2026-07-05', '2026-07-02']
const syntheticPoints = [[25.0478, 121.5259], [24.8642, 121.8294], [24.2521, 121.0112], [23.7269, 120.7841], [22.6268, 120.2834]]
const imageUrl = (index, width = 640) => `https://images.unsplash.com/${photos[index % photos.length]}?auto=format&fit=crop&w=${width}&q=80`
export const properties = []
export const platformListings = []
export const inspectionRecords = []
export const evidences = []
const activePlatformIds = new Set(platformOptions.map(platform => platform.id))

names.forEach((name, index) => {
  const id = `listing-${index + 1}` // 保留既有房源 ID，刊登另以 publication-* 識別。
  const city = locations[index % locations.length]
  const district = city.districts[Math.floor(index / locations.length) % 2]
  // 先配置原始展示刊登，再套用平台範圍，避免改動其他平台或重新編號。
  const primaryPlatform = platformCatalog[index % platformCatalog.length]
  const sourcePlatforms = index % 3 === 0 ? [primaryPlatform, platformCatalog[(index + 1) % platformCatalog.length]] : [primaryPlatform]
  const listingIds = sourcePlatforms.map((_, sourceIndex) => `publication-${index + 1}-${sourceIndex + 1}`)
  if (!sourcePlatforms.some(platform => activePlatformIds.has(platform.id))) return
  const latestDate = index === 0 ? '2026-12-03' : '2026-12-02'
  const base = {
    name, city: city.name, district, address: `${city.name}${district}中正路 ${12 + index * 7} 號`,
    phone: `09${String(12000000 + index).padStart(8, '0')}`,
    roomTypes: index % 4 === 3 ? [] : ['雙人房', '四人房'], price: index % 4 === 3 ? null : 'NT$2,800～6,800',
    sourceUrl: null, image: imageUrl(index), images: index === 23 ? [] : [0, 1, 2, 3].map(offset => imageUrl(index + offset, 800)),
  }
  const point = syntheticPoints[index % syntheticPoints.length]
  const activePublications = []
  const propertyRecords = []
  sourcePlatforms.forEach((platform, sourceIndex) => {
    if (!activePlatformIds.has(platform.id)) return
    const listingId = listingIds[sourceIndex]
    const sourceFirstDate = index === 9 && sourceIndex === 1 ? '2026-12-02' : firstDates[index]
    const capturedTimes = [
      `${sourceFirstDate}T09:${sourceIndex ? '15' : '00'}:00+08:00`,
      `${sourceFirstDate}T09:${sourceIndex ? '40' : '30'}:00+08:00`,
      `${latestDate}T${sourceIndex ? '09:45' : '10:21'}:00+08:00`,
    ]
    const publication = {
      ...base, id: listingId, propertyId: id, platformId: platform.id, platform: platform.name,
      sourceId: `mock-source-${index + 1}-${sourceIndex + 1}`, sourceUrl: null,
      name: sourceIndex ? `${name}（${platform.name}示範刊登）` : name,
      phone: sourceIndex ? null : base.phone,
      firstDiscoveredAt: capturedTimes[0], inspectedAt: capturedTimes[2],
      assessedAt: capturedTimes[2], rulesVersion: 'mock-only', registryVersion: 'mock-registry',
      image: sourceIndex ? imageUrl(index + 1) : base.image,
      images: sourceIndex ? [...base.images].reverse() : [...base.images],
      ...structuredClone(publicationOverrides[listingId] ?? {}),
    }
    platformListings.push(publication)
    activePublications.push(publication)
    const extraTime = extraRecordTimes[listingId]
    const attempts = extraTime ? [...capturedTimes, extraTime] : capturedTimes
    attempts.forEach((capturedAt, step) => {
      const recordId = `inspection-${index + 1}-${sourceIndex + 1}-${step + 1}`
      const runId = `run-${platform.id}-${capturedAt.slice(0, 10)}-${step + 1}`
      const { snapshot: snapshotOverride, captureStatus = 'SUCCESS', listingStatus = 'listed',
        changeKinds = ['not_comparable'], changeDescription = null } = recordFixtures[recordId] ?? {}
      const snapshot = { name: publication.name, platform: publication.platform, sourceUrl: publication.sourceUrl, address: publication.address, phone: publication.phone, price: publication.price, ...snapshotOverride }
      const record = {
        id: recordId, propertyId: id, listingId, platformId: platform.id, platform: platform.name, runId, capturedAt,
        captureStatus, listingStatus, changeKinds: [...changeKinds], changeDescription,
        evidenceId: `evidence-${recordId}`, snapshot: structuredClone(snapshot),
      }
      inspectionRecords.push(record)
      propertyRecords.push(record)
      evidences.push({
        id: `evidence-${recordId}`, inspectionRecordId: recordId, propertyId: id, listingId, capturedAt,
        captureStatus, snapshot: structuredClone(snapshot), isMock: true,
        files: {
          screenshot: { available: false, canDownload: false, url: null, missingReason: '此展示快照未附歷史截圖。' },
          html: { available: false, canDownload: false, url: null, missingReason: '此展示快照未附原始 HTML。' },
          ...structuredClone(evidenceFileFixtures[recordId] ?? {}),
        },
      })
    })
  })
  propertyRecords.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
  const successfulRecords = propertyRecords.filter(record => record.captureStatus === 'SUCCESS')
  const first = successfulRecords[0]
  const latest = successfulRecords.at(-1)
  for (const record of propertyRecords) {
    record.isFirstDiscovery = record === first
    record.isLatest = record === latest
  }
  first.changeKinds = ['first']
  const representative = activePublications.find(item => item.id === latest.listingId)
  const { name: representativeName, platform, address, phone, roomTypes, price, sourceUrl, image, images, assessedAt } = representative
  const { level: risk, summary: riskReason } = propertyRiskFixture(id)
  properties.push({
    ...MOCK_METADATA, ...base, id, propertyId: id, name: representativeName, platform, address, phone, roomTypes, price, sourceUrl, image, images,
    platforms: activePublications.map(item => item.platform), platformIds: activePublications.map(item => item.platformId),
    listingIds: activePublications.map(item => item.id), representativeListingId: representative.id,
    firstDiscoveredAt: first.capturedAt, inspectedAt: latest.capturedAt, risk, assessedAt,
    coordinates: [9, 23].includes(index) ? null : { latitude: point[0] + Math.floor(index / 5) * 0.001, longitude: point[1] + Math.floor(index / 5) * 0.001, precision: 'synthetic' },
    riskReason,
  })
})

const mockRegistry = createMockRegistry(platformListings)
for (const publication of platformListings) {
  const comparison = publicationRiskFixture(publication, mockRegistry)
  publication.riskComparison = comparison
  publication.risk = comparison.level
  publication.riskReason = comparison.summary
}

// Run 計數僅是 Mock 聚合，不推定排程或正式取得筆數定義。
export const runs = [...new Set(inspectionRecords.map(record => record.runId))].map(id => {
  const records = inspectionRecords.filter(record => record.runId === id)
  const timestamps = records.map(record => record.capturedAt).sort()
  const acquiredCount = records.filter(record => record.captureStatus === 'SUCCESS').length
  return { id, platformId: records[0].platformId, platform: records[0].platform, status: acquiredCount ? 'COMPLETED' : 'FAILED', startedAt: timestamps[0], endedAt: new Date(new Date(timestamps.at(-1)).getTime() + 60_000).toISOString(), acquiredCount }
})
export const systemState = { updatedAt: MOCK_METADATA.asOf, schedule: null, nextRunAt: null, status: 'mock', statusLabel: '展示資料（未連接後端）' }

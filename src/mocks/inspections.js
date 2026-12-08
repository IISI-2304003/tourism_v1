// 相容既有元件命名：listings 是整併房源摘要，不是平台刊登。
export { properties as listings, platformListings, inspectionRecords, runs, evidences, systemState } from './inspectionDataset.js'
export { locations, platformOptions, MOCK_AS_OF, MOCK_METADATA } from './referenceData.js'
import { platformOptions } from './referenceData.js'
export const platforms = platformOptions.map(platform => platform.name)

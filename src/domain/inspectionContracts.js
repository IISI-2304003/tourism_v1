/** 前端內部顯示契約；非正式後端 DTO、平台範圍或判定規則。 */
export const COUNT_UNITS = Object.freeze({ property: '個', publication: '筆', inspection: '筆', run: '次' })
export const RISK_LABELS = Object.freeze({ high: '高風險', medium: '中風險', low: '低風險', unassessed: '未評估' })
export const COMPARISON_STATUSES = Object.freeze(['match', 'partial', 'mismatch', 'unavailable'])
export const LISTING_STATUS_LABELS = Object.freeze({ listed: '刊登中', removed: '已下架', unavailable: '無法取得' })
export const INSPECTION_CHANGE_LABELS = Object.freeze({
  first: '首次發現', price: '價格異動', data: '資料異動', listing_status: '刊登狀態異動',
  unchanged: '無異動', not_comparable: '無法比較',
})
export const CONFIRMED_INSPECTION_CHANGES = Object.freeze(['price', 'data', 'listing_status'])
export const RUN_LABELS = Object.freeze({ PENDING: '待執行', RUNNING: '執行中', COMPLETED: '已完成', FAILED: '失敗', CANCELLED: '已取消' })

/**
 * @typedef {'high'|'medium'|'low'|'unassessed'} RiskLevel
 * @typedef {Object} Property
 * @property {string} id 穩定整併房源 ID；既有 listing-N 為相容保留的房源 ID
 * @property {string} representativeListingId 展示資料指定的代表刊登，不由前端推算
 * @property {string[]} listingIds 平台刊登 ID
 * @property {string[]} platforms 平台來源顯示名稱，並非正式支援平台範圍
 * @property {string} firstDiscoveredAt 首次成功擷取時間（含時區）
 * @property {string} inspectedAt 最近成功擷取時間（含時區）
 * @property {RiskLevel} risk 已提供的整體風險；前端不自行分級
 * @property {{latitude:number,longitude:number,precision:string}|null} coordinates 無有效座標時為 null
 *
 * @typedef {Object} PlatformListing
 * @property {string} id 刊登 ID，與房源 ID 不同
 * @property {string} propertyId
 * @property {string} platformId 展示平台識別值
 * @property {string} platform 顯示名稱
 * @property {string|null} sourceId 平台來源識別值
 * @property {string|null} sourceUrl
 * @property {string} firstDiscoveredAt 該刊登首次成功時間，不取代整併房源首次發現時間
 * @property {RiskLevel} risk 已提供的個別風險
 * @property {PublicationRiskComparison|null} [riskComparison] 本次刊登比對與風險結果
 * @property {string|null} [host] 平台提供的刊登者顯示資訊
 * @property {string|null} [floorUnit] 刊登提供的樓層／戶別
 * @property {{latitude:number,longitude:number}|null} [publicationCoordinates] 此刊登原始座標，與房源代表座標分開
 * @property {number|null} [roomCount] 實際取得的房間數
 * @property {string|null} [price] 含已知幣別的價格顯示值，可保留既有文字
 * @property {string|null} [priceUnit] 已取得的計價單位顯示文字，例如「晚」
 * @property {{address?:AcquisitionStatus,phone?:AcquisitionStatus,host?:AcquisitionStatus}|null} [acquisition] 已提供的各欄位取得狀態
 *
 * @typedef {'obtained'|'not_obtained'|'not_attempted'} AcquisitionStatus
 * 缺少狀態時顯示未提供取得狀態。
 *
 * @typedef {'name'|'address'|'phone'} ComparisonField
 * @typedef {'match'|'partial'|'mismatch'|'unavailable'} ComparisonStatus
 * @typedef {{key:ComparisonField,status:ComparisonStatus,sourceValue?:string|null}} FieldComparison
 *
 * @typedef {Object} RegistryCandidate
 * @property {string} id
 * @property {string|null} name
 * @property {string|null} registrationNumber
 * @property {string|null} address
 * @property {string|null} phone
 * @property {string|null} url 合法旅宿詳細頁網址
 * @property {FieldComparison[]} [comparisons] 只屬於此候選的欄位比對
 *
 * @typedef {Object} PublicationRiskComparison
 * @property {RiskLevel} level 目前刊登風險
 * @property {string|null} summary 目前刊登判定原因
 * @property {'completed'|'not_compared'|'error'} comparisonStatus 本次比對狀態
 * @property {string|null} assessedAt 本次比對時間
 * @property {string} [sourceLabel] 名單來源顯示文字
 * @property {string} [rulesVersion]
 * @property {string} [registryVersion]
 * @property {FieldComparison[]} comparisons 目前刊登原始值與本次比對結果
 * @property {RegistryCandidate[]} candidates
 * @property {string|null} [matchedCandidateId] 多候選時由後端指定的比對對象
 * @property {{level:RiskLevel,assessedAt:string}|null} [previousAssessment] 上次有效評估獨立資料
 *
 * @typedef {Object} InspectionRecord
 * @property {string} id 每次擷取的紀錄 ID
 * @property {string} propertyId
 * @property {string} listingId
 * @property {string} runId
 * @property {string} capturedAt
 * @property {'SUCCESS'|'FAILED'} captureStatus
 * @property {'listed'|'removed'|'unavailable'} listingStatus 本次刊登狀態
 * @property {Array<'first'|'price'|'data'|'listing_status'|'unchanged'|'not_comparable'>} changeKinds 已提供的異動標籤
 * @property {boolean} isFirstDiscovery 整併房源全歷史首次成功擷取
 * @property {boolean} isLatest 整併房源全歷史最新成功擷取
 * @property {string|null} changeDescription 已提供的異動說明
 * @property {{name:string|null,platform:string,sourceUrl:string|null,address:string|null,phone:string|null,price:string|null,priceUnit?:string|null}} snapshot 當次擷取資料；價格文字保留已知幣別
 * @property {string} evidenceId 僅能關聯該次紀錄的存證
 *
 * @typedef {Object} PropertyQuery
 * @property {string} [keyword]
 * @property {string} [platform] 目前相容顯示名稱；正式參數待確認
 * @property {string} [city]
 * @property {string} [district]
 * @property {RiskLevel|RiskLevel[]} [risk]
 * @property {string} [startDate] 臺灣當地日期 YYYY-MM-DD，含當日
 * @property {string} [endDate]
 * @property {boolean} [recentOnly] 內部 Mock 參數，非核定 API 名稱
 * @property {'newest'|'oldest'|'name'|'firstDiscovered'} [sort]
 * @property {number} [page]
 * @property {number} [pageSize]
 *
 * @typedef {Object} ExecutionRun
 * @property {string} id
 * @property {string} platformId
 * @property {string} platform 顯示名稱
 * @property {'PENDING'|'RUNNING'|'COMPLETED'|'FAILED'|'CANCELLED'} status
 * @property {string|null} startedAt
 * @property {string|null} endedAt
 * @property {number|null} acquiredCount 後端回傳的有效取得筆數
 *
 * @typedef {Object} ExecutionRunResult
 * @property {ExecutionRun[]} items
 * @property {number} total
 * @property {'次'} unit
 *
 * @typedef {Object} DashboardHotspot
 * @property {string} propertyId 整併房源 ID
 * @property {number} latitude 緯度，範圍 -90 至 90
 * @property {number} longitude 經度，範圍 -180 至 180
 * @property {1} weight 每個整併房源的繪圖權重
 * @property {string} [city] 文字資料表使用的縣市
 * @property {string} [precision] 來源標記，synthetic 為展示座標
 *
 * 排程獨立且可為 null。
 * Evidence: id/inspectionRecordId/listingId/propertyId/capturedAt/snapshot/files。
 * files.screenshot、files.html: { available, canDownload, url, missingReason }。
 * 統計回應：期間、計數單位、指標、分母、趨勢、縣市、刊登分布；只由 provider 回傳。
 * API 路徑、正式參數、報表格式、權限及各判定規則均仍待確認。
 */

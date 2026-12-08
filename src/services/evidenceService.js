import { createInspectionsService } from './inspectionsService'
import { evidenceFileUrl, fileAvailability } from '@/features/inspections/evidence'

/** 檔案只作附件下載；不將外部 HTML 注入或執行於系統頁面。正式授權及下載契約待後端確認。 */
export function createEvidenceService({ source = 'mock', fetcher = (...args) => fetch(...args), origin = globalThis.location?.origin || 'http://localhost' } = {}) {
  const inspections = createInspectionsService({ source })
  async function getForRecord(recordId) {
    const evidence = await inspections.evidenceForRecord(recordId)
    if (evidence.inspectionRecordId !== recordId) throw new Error('存證與巡查紀錄不一致，已停止讀取。')
    return evidence
  }
  return {
    getForRecord,
    async download(recordId, kind, { signal } = {}) {
      if (!['screenshot', 'html'].includes(kind)) throw new Error('不支援的存證檔案類型。')
      const evidence = await getForRecord(recordId)
      const file = evidence.files?.[kind]
      const availability = fileAvailability(file)
      if (!availability.downloadable) throw new Error(availability.reason)
      const url = evidenceFileUrl(file.url, origin)
      if (!url) throw new Error('存證檔案網址無效。')
      let response
      try { response = await fetcher(url, { signal, credentials: 'same-origin' }) }
      catch (reason) { if (signal?.aborted) throw reason; throw new Error('存證檔案下載失敗，請稍後重試。') }
      if (!response.ok) throw new Error(response.status === 403 ? '無此檔案下載權限。' : response.status === 404 ? '存證檔案不存在。' : '存證檔案下載失敗，請稍後重試。')
      const contentType = response.headers.get('content-type') || ''
      if (kind === 'screenshot' && contentType && !contentType.startsWith('image/') && !contentType.includes('application/octet-stream')) throw new Error('存證截圖格式不正確，已停止下載。')
      const blob = await response.blob()
      if (!blob.size) throw new Error('存證檔案為空，無法下載。')
      return { blob, fileName: (file.fileName || `${recordId}.${kind === 'html' ? 'html' : 'png'}`).replace(/[\\/:*?"<>|]/g, '_') }
    },
  }
}

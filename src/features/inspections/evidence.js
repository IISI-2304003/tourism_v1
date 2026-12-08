import { formatTaiwanDateTime } from '@/utils/dateTime'

export function safeWebUrl(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}
export function evidenceFileUrl(value, origin) {
  if (!value) return ''
  try { return safeWebUrl(new URL(value, origin).href) } catch { return '' }
}
export function fileAvailability(file) {
  if (!file?.available || !file.url) return { downloadable: false, reason: file?.missingReason || '未提供存證檔案。' }
  if (!evidenceFileUrl(file.url, globalThis.location?.origin || 'http://localhost')) return { downloadable: false, reason: '存證檔案網址無效。' }
  if (!file.canDownload) return { downloadable: false, reason: file.missingReason || '無此檔案下載權限。' }
  return { downloadable: true, reason: '' }
}

export function formatEvidenceDateTime(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return '未提供'
  return `${formatTaiwanDateTime(value)}:${String(new Date(value).getUTCSeconds()).padStart(2, '0')}`
}

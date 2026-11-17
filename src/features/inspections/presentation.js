export const riskLabels = { high: '高風險', medium: '中風險', low: '低風險' }
export function formatInspectionDate(value) {
  return value.replaceAll('-', '/').replace('T', ' ').slice(0, 16)
}

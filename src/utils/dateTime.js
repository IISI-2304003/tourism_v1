const taiwanFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' })
export function taiwanDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error('無效日期')
  const parts = Object.fromEntries(taiwanFormatter.formatToParts(date).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
export function getTaiwanPeriods(asOf) {
  const today = taiwanDate(asOf)
  const [year, month, day] = today.split('-').map(Number)
  const recentStart = taiwanDate(new Date(Date.UTC(year, month - 1, day - 29, 4)))
  const sixMonthsStart = taiwanDate(new Date(Date.UTC(year, month - 6, 1, 4)))
  return { today, month: { startDate: `${today.slice(0, 7)}-01`, endDate: today }, recent: { startDate: recentStart, endDate: today }, sixMonths: { startDate: sixMonthsStart, endDate: today } }
}
export function formatTaiwanDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(date).replaceAll('-', '/')
}

export const COUNTY_NAMES = Object.freeze([
  '基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市',
  '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣',
  '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
])
export const UNKNOWN_COUNTY = '無法判斷縣市'
export const countyGroup = name => COUNTY_NAMES.includes(name) ? name : UNKNOWN_COUNTY

// 補齊顯示清單，沿用查詢回傳的房源數。
export function completeCountyRanking(rows) {
  const byCounty = new Map()
  for (const row of rows) {
    const city = countyGroup(row.city)
    const count = (byCounty.get(city)?.count ?? 0) + row.count
    byCounty.set(city, { ...row, city, count })
  }
  const counties = COUNTY_NAMES.map(city => byCounty.get(city) ?? { city, count: 0, unit: '個' })
  counties.sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'zh-Hant'))
  return { counties, unknownCounty: byCounty.get(UNKNOWN_COUNTY) ?? null }
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { useInspectionSearch } from '../src/features/inspections/composables/useInspectionSearch.js'
import { createInspectionFilters, readInspectionRoute, validateInspectionDates } from '../src/features/inspections/query.js'
import { createInspectionsService } from '../src/services/inspectionsService.js'
const service = createInspectionsService()
const create = provider => useInspectionSearch(provider || service, ref('2026-12-03'))
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }

test('日期檢核：空白、單側、當日、逆序、未來與不存在的日期', () => {
  const check = values => validateInspectionDates({ ...createInspectionFilters(), ...values }, '2026-12-03')
  assert.equal(check({}), null)
  assert.equal(check({ startDate: '2026-12-03' }), null)
  assert.equal(check({ endDate: '2026-11-04' }), null)
  assert.equal(check({ startDate: '2026-12-02', endDate: '2026-12-01' }).field, 'endDate')
  assert.equal(check({ startDate: '2026-12-04' }).field, 'startDate')
  assert.equal(check({ endDate: '2027-01-01' }).field, 'endDate')
  assert.equal(check({ startDate: '2026-02-31' }).field, 'startDate')
})
test('路由接收：近期新增清日期及指定高中風險，ID與排序保持獨立', () => {
  const route = readInspectionRoute({ recentOnly: 'true', risk: 'low', startDate: '2027-01-01', endDate: '2027-01-02', propertyId: 'listing-1', platform: 'Airbnb' })
  assert.equal(route.filters.recentOnly, true)
  assert.equal(route.filters.risk, 'high-medium')
  assert.equal(route.filters.startDate, '')
  assert.equal(route.filters.endDate, '')
  assert.equal(route.filters.propertyId, 'listing-1')
  assert.equal(route.sort, 'firstDiscovered')
  assert.equal(readInspectionRoute({ recentOnly: '1' }).filters.recentOnly, true)
  assert.equal(readInspectionRoute({ recentOnly: ['true'], propertyId: ['listing-1'], sort: 'unknown' }).sort, 'newest')
  assert.equal(readInspectionRoute({ risk: 'unassessed' }).filters.risk, 'unassessed')
})
test('草稿不改結果；近期模式只在查詢成功後改時間模式與排序', async () => {
  const state = create()
  await state.search()
  const previous = state.result.value
  state.filters.startDate = '2026-11-01'
  state.filters.risk = 'low'
  state.setRecentMode(true)
  assert.equal(state.filters.risk, 'high-medium')
  assert.equal(state.filters.startDate, '')
  assert.equal(state.result.value, previous)
  assert.equal(state.result.value.filters.recentOnly, false)
  assert.equal(state.result.value.sort, 'newest')
  await state.search()
  assert.equal(state.result.value.filters.recentOnly, true)
  assert.equal(state.result.value.sort, 'firstDiscovered')
  assert.ok(state.result.value.items.length > 0)
  assert.ok(state.result.value.items.every(item => ['high', 'medium'].includes(item.risk) && item.firstDiscoveredAt >= '2026-11-04' && item.firstDiscoveredAt <= '2026-12-03T23:59:59+08:00'))
  const recent = state.result.value
  state.setRecentMode(false)
  assert.equal(state.filters.risk, '')
  assert.equal(state.result.value, recent)
  await state.search()
  assert.equal(state.result.value.sort, 'newest')
  assert.equal(state.result.value.filters.recentOnly, false)
})
test('近期模式仍可依關鍵字、平台、縣市、行政區查詢', async () => {
  const state = create()
  state.setRecentMode(true)
  Object.assign(state.filters, { keyword: 'OO精品旅宿', platform: 'Airbnb', city: '臺北市', district: '中山區' })
  assert.equal(await state.search(), true)
  assert.equal(state.result.value.total, 1)
  assert.equal(state.result.value.items[0].id, 'listing-1')
  assert.ok(state.result.value.items[0].platforms.includes('Airbnb'))
})
test('分頁與排序使用已成功條件，不提前採用編輯中關鍵字或模式', async () => {
  const state = create()
  await state.search()
  const firstPageIds = state.result.value.items.map(item => item.id)
  state.filters.keyword = '不存在'
  state.setRecentMode(true)
  await state.changePage(2)
  assert.equal(state.result.value.total, 20)
  assert.equal(state.result.value.page, 2)
  assert.equal(state.result.value.filters.keyword, '')
  assert.equal(state.result.value.filters.recentOnly, false)
  assert.ok(state.result.value.items.every(item => !firstPageIds.includes(item.id)))
  await state.changeSort('oldest')
  assert.equal(state.result.value.page, 1)
  assert.equal(state.result.value.sort, 'oldest')
  assert.equal(state.pendingSort.value, 'firstDiscovered')
  await state.search()
  assert.equal(state.result.value.total, 0)
  assert.equal(state.result.value.filters.recentOnly, true)
})
test('重設清除所有條件、指定ID及近期模式並重新查詢', async () => {
  const state = create()
  state.setRecentMode(true)
  Object.assign(state.filters, { propertyId: 'listing-1', keyword: 'OO', city: '臺北市' })
  await state.search()
  await state.reset()
  assert.deepEqual({ ...state.filters }, createInspectionFilters())
  assert.equal(state.result.value.total, 20)
  assert.equal(state.result.value.sort, 'newest')
  assert.equal(state.result.value.page, 1)
})
test('無效日期不呼叫service，結果維持原狀', async () => {
  let calls = 0
  const state = create({ query: query => { calls++; return service.query(query) } })
  await state.search()
  const previous = state.result.value
  state.filters.endDate = '2026-12-04'
  assert.equal(await state.search(), false)
  assert.equal(calls, 1)
  assert.equal(state.result.value, previous)
  assert.ok(state.dateError.value.message)
})
test('載入中防止重複查詢，尚未成功時不提前提交近期模式', async () => {
  const wait = deferred()
  let calls = 0
  const state = create({ query: () => { calls++; return wait.promise } })
  state.setRecentMode(true)
  const request = state.search()
  assert.equal(state.loading.value, true)
  assert.equal(state.result.value.filters.recentOnly, false)
  assert.equal(await state.search(), false)
  assert.equal(calls, 1)
  wait.resolve(await service.query({ recentOnly: true }))
  await request
  assert.equal(state.loading.value, false)
  assert.equal(state.result.value.filters.recentOnly, true)
})
test('查詢失敗保留成功結果與模式，重試仍使用失敗當時的條件', async () => {
  let fail = false
  const state = create({ query: query => fail ? Promise.reject(new Error('測試查詢失敗')) : service.query(query) })
  await state.search()
  const previous = state.result.value
  state.setRecentMode(true)
  fail = true
  assert.equal(await state.search(), false)
  assert.equal(state.error.value, '測試查詢失敗')
  assert.equal(state.result.value, previous)
  assert.equal(state.result.value.filters.recentOnly, false)
  state.setRecentMode(false)
  fail = false
  await state.retry()
  assert.equal(state.result.value.filters.recentOnly, true)
  assert.equal(state.result.value.sort, 'firstDiscovered')
})
test('被後續路由取代的慢回應不覆蓋目前結果', async () => {
  const wait = deferred()
  let calls = 0
  const state = create({ query: query => ++calls === 1 ? wait.promise : service.query(query) })
  const slow = state.search()
  state.cancel()
  state.filters.propertyId = 'listing-2'
  await state.search()
  wait.resolve(await service.query({}))
  await slow
  assert.equal(state.result.value.total, 1)
  assert.equal(state.result.value.items[0].id, 'listing-2')
})

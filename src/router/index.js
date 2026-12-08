import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/statistics',
      name: 'statistics',
      component: () => import('@/views/StatisticsView.vue'),
      meta: { title: '統計分析' },
    },
    {
      path: '/inspections',
      name: 'inspections',
      component: () => import('@/views/InspectionsView.vue'),
      meta: { title: '房源巡查' },
    },
    {
      path: '/',
      name: 'dashboard',
      component: () => import('@/views/DashboardView.vue'),
      meta: { title: '智慧巡查總覽' },
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = `${to.meta.title ?? '首頁'}｜非法旅宿智慧巡查中心`
})

export default router

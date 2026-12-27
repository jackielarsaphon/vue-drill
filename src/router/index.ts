import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/user-access',
  },
  {
    path: '/data-entry',
    name: 'DataEntry',
    component: () => import('../pages/DataEntryPage.vue'),
    meta: { roles: ['admin'] },
  },
  {
    path: '/user-access',
    name: 'UserAccess',
    component: () => import('../pages/UserAccessPage.vue'),
    meta: { roles: ['manager'] },
  },
  {
    path: '/plan-daily',
    name: 'PlanDaily',
    component: () => import('../pages/DailyPlanPage.vue'),
    meta: { roles: ['admin'] },
  },
  {
    path: '/setting',
    name: 'Setting',
    component: () => import('../pages/SettingsPage.vue'),
    meta: { roles: ['admin'] },
  },
  // Rigs, Operators and Reason Codes are tabs of Setting now; old links open that tab.
  { path: '/rigs', redirect: { path: '/setting', query: { tab: 'rigs' } } },
  { path: '/operators', redirect: { path: '/setting', query: { tab: 'operators' } } },
  { path: '/reason-codes', redirect: { path: '/setting', query: { tab: 'reason-codes' } } },
  {
    path: '/dashboards',
    name: 'Dashboards',
    component: () => import('../pages/DashboardPage.vue'),
    meta: { roles: ['admin', 'manager'] },
  },
  {
    path: '/fuel-data',
    name: 'FuelData',
    component: () => import('../pages/FuelDataPage.vue'),
    meta: { roles: ['admin'] },
  },
  {
    path: '/down-time',
    name: 'DownTime',
    component: () => import('../pages/DownTimePage.vue'),
    meta: { roles: ['admin'] },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export default router

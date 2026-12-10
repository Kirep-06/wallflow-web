import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { trackPageView } from '@/utils/analytics'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    requiresAuth?: boolean
    guestOnly?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'discover',
    component: () => import('@/views/DiscoverView.vue'),
    meta: { title: '发现 · WallFlow' },
  },
  {
    path: '/hot',
    name: 'hot',
    component: () => import('@/views/HotView.vue'),
    meta: { title: '排行榜 · WallFlow' },
  },
  {
    path: '/following',
    name: 'following',
    component: () => import('@/views/FollowingView.vue'),
    meta: { title: '关注动态 · WallFlow' },
  },
  {
    path: '/wallpapers/:id',
    name: 'wallpaper-detail',
    component: () => import('@/views/WallpaperDetailView.vue'),
    meta: { title: '作品详情 · WallFlow' },
  },
  {
    path: '/upload',
    name: 'upload',
    component: () => import('@/views/UploadView.vue'),
    meta: { title: '投稿作品 · WallFlow', requiresAuth: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: '登录 · WallFlow', guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { title: '注册 · WallFlow', guestOnly: true },
  },
  {
    path: '/users/:id',
    name: 'user-profile',
    component: () => import('@/views/UserProfileView.vue'),
    meta: { title: '创作者主页 · WallFlow' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { title: '账号设置 · WallFlow', requiresAuth: true },
  },
  {
    path: '/me/library',
    name: 'library',
    component: () => import('@/views/LibraryView.vue'),
    meta: { title: '收藏与赞过 · WallFlow', requiresAuth: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: '页面未找到 · WallFlow' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  },
})

const DEMO_GATED_PREFIXES = ['/login', '/register', '/upload', '/settings', '/me/library']

function hasCookieFlag(name: string, value: string): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie.split(';').some((pair) => pair.trim() === `${name}=${value}`)
}

function isDemoGatedPath(path: string): boolean {
  return DEMO_GATED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

router.beforeEach(async (to) => {
  if (
    isDemoGatedPath(to.path) &&
    hasCookieFlag('demo_gate', '1') &&
    !hasCookieFlag('demo_unlocked', '1')
  ) {
    window.location.assign(`/unlock?redirect=${encodeURIComponent(to.fullPath)}`)
    return false
  }

  const authStore = useAuthStore()
  if (!authStore.hydrated) {
    await authStore.hydrate()
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return {
      path: '/login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.meta.guestOnly && authStore.isAuthenticated) {
    const raw = to.query.redirect
    return typeof raw === 'string' && raw.startsWith('/') ? raw : '/'
  }

  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ?? 'WallFlow · 插画与原图创作社区'
  trackPageView(to.fullPath)
})

export default router

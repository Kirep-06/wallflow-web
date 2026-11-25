import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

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
    meta: { title: '发现 · 柔风画廊' },
  },
  {
    path: '/hot',
    name: 'hot',
    component: () => import('@/views/HotView.vue'),
    meta: { title: '排行榜 · 柔风画廊' },
  },
  {
    path: '/following',
    name: 'following',
    component: () => import('@/views/FollowingView.vue'),
    meta: { title: '关注动态 · 柔风画廊' },
  },
  {
    path: '/wallpapers/:id',
    name: 'wallpaper-detail',
    component: () => import('@/views/WallpaperDetailView.vue'),
    meta: { title: '作品详情 · 柔风画廊' },
  },
  {
    path: '/upload',
    name: 'upload',
    component: () => import('@/views/UploadView.vue'),
    meta: { title: '投稿作品 · 柔风画廊', requiresAuth: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: '登录 · 柔风画廊', guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/views/RegisterView.vue'),
    meta: { title: '注册 · 柔风画廊', guestOnly: true },
  },
  {
    path: '/users/:id',
    name: 'user-profile',
    component: () => import('@/views/UserProfileView.vue'),
    meta: { title: '创作者主页 · 柔风画廊' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/SettingsView.vue'),
    meta: { title: '账号设置 · 柔风画廊', requiresAuth: true },
  },
  {
    path: '/me/library',
    name: 'library',
    component: () => import('@/views/LibraryView.vue'),
    meta: { title: '收藏与赞过 · 柔风画廊', requiresAuth: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: '页面未找到 · 柔风画廊' },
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

router.beforeEach(async (to) => {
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
  document.title = to.meta.title ?? '柔风画廊 · 插画与原图创作社区'
})

export default router

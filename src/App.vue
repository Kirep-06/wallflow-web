<script setup lang="ts">
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppHeader from '@/components/layout/AppHeader.vue'
import ToastContainer from '@/components/layout/ToastContainer.vue'
import { USE_MOCK } from '@/services/config'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

watch(
  () => authStore.isAuthenticated,
  (loggedIn) => {
    if (!loggedIn && route.meta.requiresAuth) {
      void router.push({ path: '/login', query: { redirect: route.fullPath } })
    }
  },
)
</script>

<template>
  <div class="min-h-screen flex flex-col bg-canvas text-ink">
    <AppHeader />

    <main class="flex-1">
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="['DiscoverView', 'HotView', 'FollowingView']">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </main>

    <footer class="mt-16 border-t border-line bg-[#FAFAFA]">
      <div
        class="gallery-container py-7 flex flex-col gap-3 text-xs text-ink-subtle"
      >
        <div class="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <span class="font-bold text-accent tracking-tight text-sm">WallFlow</span>
            <span>·</span>
            <span>插画与原图创作社区</span>
          </div>
          <div class="flex items-center gap-6">
            <span
              v-if="USE_MOCK"
              class="inline-flex items-center gap-1.5 text-[11px] text-emerald-700"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              本地预览模式
            </span>
            <RouterLink to="/" class="hover:text-ink transition-colors">首页</RouterLink>
            <RouterLink to="/hot" class="hover:text-ink transition-colors">排行榜</RouterLink>
            <RouterLink to="/following" class="hover:text-ink transition-colors">关注</RouterLink>
            <RouterLink to="/upload" class="hover:text-ink transition-colors">投稿作品</RouterLink>
          </div>
        </div>
        <div
          class="pt-3 border-t border-line/60 flex flex-wrap items-center justify-center sm:justify-between gap-x-4 gap-y-1.5 text-[11px] text-ink-subtle/80"
        >
          <span>个人学习与技术展示项目</span>
          <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-ink transition-colors"
            >
              蜀ICP备2025140543号-2
            </a>
            <a
              href="https://beian.mps.gov.cn/#/query/webSearch?code=51130202000676"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-ink transition-colors"
            >
              川公网安备51130202000676号
            </a>
          </div>
        </div>
      </div>
    </footer>

    <ToastContainer />
  </div>
</template>

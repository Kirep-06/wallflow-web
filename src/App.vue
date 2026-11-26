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
        class="gallery-container py-7 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-subtle"
      >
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
    </footer>

    <ToastContainer />
  </div>
</template>

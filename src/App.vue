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
      <RouterView />
    </main>

    <footer class="mt-14 border-t border-white/[0.06] bg-canvas">
      <div
        class="gallery-container py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-subtle"
      >
        <div class="flex items-center gap-2">
          <span class="font-medium text-ink-muted tracking-tight">WallFlow</span>
          <span>·</span>
          <span>4K 高清壁纸画廊</span>
        </div>
        <div class="flex items-center gap-5">
          <span
            v-if="USE_MOCK"
            class="inline-flex items-center gap-1.5 text-[11px] text-ink-subtle"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
            本地预览模式
          </span>
          <RouterLink to="/" class="hover:text-ink transition-colors">发现</RouterLink>
          <RouterLink to="/hot" class="hover:text-ink transition-colors">热门榜</RouterLink>
          <RouterLink to="/upload" class="hover:text-ink transition-colors">投稿</RouterLink>
        </div>
      </div>
    </footer>

    <ToastContainer />
  </div>
</template>

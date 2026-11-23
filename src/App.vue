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
  <div class="min-h-screen flex flex-col bg-[#0B0D10] text-[#F3F5F8]">
    <AppHeader />

    <main class="flex-1">
      <RouterView />
    </main>

    <footer class="mt-12 border-t border-white/[0.06] bg-[#090B0E]">
      <div
        class="gallery-container py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#647082]"
      >
        <div class="flex items-center gap-2">
          <span class="font-semibold text-[#9AA4B2]">WallFlow</span>
          <span>·</span>
          <span>4K 高清壁纸画廊与轻社区</span>
        </div>
        <div class="flex items-center gap-4">
          <span
            v-if="USE_MOCK"
            class="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-[#9AA4B2]"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-sky-400" />
            本地演示数据模式（OpenAPI 0.7.0-m7）
          </span>
          <RouterLink to="/" class="hover:text-[#D8DEE9] transition">发现</RouterLink>
          <RouterLink to="/hot" class="hover:text-[#D8DEE9] transition">热门榜</RouterLink>
          <RouterLink to="/upload" class="hover:text-[#D8DEE9] transition">投稿</RouterLink>
        </div>
      </div>
    </footer>

    <ToastContainer />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Compass, Lock, RefreshCw, Users } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import WallpaperGrid from '@/components/wallpaper/WallpaperGrid.vue'
import { USE_MOCK } from '@/services/config'
import { userService } from '@/services/user'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { FollowUserItem, WallpaperSummary } from '@/types/api'

const router = useRouter()
const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const items = ref<WallpaperSummary[]>([])
const followingUsers = ref<FollowUserItem[]>([])
const nextCursor = ref('')
const hasMore = ref(false)
const loading = ref(false)
const loadingMore = ref(false)

async function loadFollowingFeed(): Promise<void> {
  // 规范红线：未登录态不发必然 401 的关注流请求
  if (!authStore.isAuthenticated || !authStore.user) {
    items.value = []
    followingUsers.value = []
    nextCursor.value = ''
    hasMore.value = false
    loading.value = false
    return
  }

  loading.value = true
  nextCursor.value = ''
  try {
    const [feedPage, followingPage] = await Promise.all([
      wallpaperService.listFollowingFeed({ limit: 16 }),
      userService.listUserFollowing(authStore.user.id, { limit: 12 }),
    ])
    items.value = feedPage.items
    nextCursor.value = feedPage.next_cursor
    hasMore.value = feedPage.has_more
    followingUsers.value = followingPage.items
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loading.value = false
  }
}

async function handleLoadMore(): Promise<void> {
  if (loadingMore.value || !hasMore.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await wallpaperService.listFollowingFeed({
      cursor: nextCursor.value,
      limit: 16,
    })
    const seen = new Set(items.value.map((w) => w.id))
    for (const wp of page.items) {
      if (!seen.has(wp.id)) {
        items.value.push(wp)
        seen.add(wp.id)
      }
    }
    nextCursor.value = page.next_cursor
    hasMore.value = page.has_more
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.INVALID_CURSOR) {
      toast.warning('动态游标已失效，正在刷新首屏')
      void loadFollowingFeed()
      return
    }
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

function handleQuickDemoLogin(): void {
  authStore.toggleDemoAuth()
  feedStore.resetHotCache()
  toast.success('已切换至演示登录态，正在加载关注流')
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
}

watch(
  () => authStore.sessionVersion,
  () => {
    void loadFollowingFeed()
  },
)

onMounted(() => {
  void loadFollowingFeed()
})
</script>

<template>
  <section class="gallery-container py-6 sm:py-8">
    <!-- 未登录态：直接展示登录引导空态 -->
    <template v-if="!authStore.isAuthenticated">
      <div class="max-w-2xl mx-auto pt-6 sm:pt-12">
        <EmptyState
          title="登录后查看关注画师的最新作品"
          description="关注你喜爱的 4K 壁纸创作者，这里将按时间顺序为你汇聚他们的最新投稿与精选原图。"
        >
          <template #icon>
            <Lock class="h-6 w-6 text-sky-400" />
          </template>
          <template #action>
            <RouterLink
              :to="{ path: '/login', query: { redirect: '/following' } }"
              class="inline-flex items-center justify-center h-10 rounded-full bg-[#F3F5F8] px-6 text-sm font-medium text-[#0B0D10] hover:bg-white transition"
            >
              立即登录
            </RouterLink>
            <button
              v-if="USE_MOCK"
              type="button"
              class="inline-flex items-center justify-center h-10 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-5 text-sm font-medium text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
              @click="handleQuickDemoLogin"
            >
              一键体验演示登录态
            </button>
          </template>
        </EmptyState>
      </div>
    </template>

    <!-- 已登录态：关注动态流 -->
    <template v-else>
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2.5">
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/25 text-sky-400"
            >
              <Users class="h-4.5 w-4.5" />
            </span>
            <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F5F8]">
              关注动态
            </h1>
          </div>
          <p class="mt-1.5 text-xs sm:text-sm text-[#9AA4B2]">
            来自你关注的 {{ followingUsers.length }} 位创作者的最新高清壁纸投稿
          </p>
        </div>

        <button
          type="button"
          :disabled="loading"
          class="inline-flex items-center gap-2 h-9 rounded-full border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-[#E5E9F0] hover:bg-white/[0.1] transition cursor-pointer disabled:opacity-60"
          @click="loadFollowingFeed"
        >
          <RefreshCw class="h-3.5 w-3.5 text-sky-400" :class="loading ? 'animate-spin' : ''" />
          <span>刷新动态</span>
        </button>
      </div>

      <!-- 已关注画师快捷头像条 -->
      <div
        v-if="followingUsers.length > 0"
        class="mb-6 flex items-center gap-3 overflow-x-auto no-scrollbar rounded-2xl border border-white/[0.06] bg-[#12151B]/70 px-4 py-3"
      >
        <span class="shrink-0 text-xs text-[#647082] pr-1">正在关注</span>
        <RouterLink
          v-for="creator in followingUsers"
          :key="creator.id"
          :to="`/users/${creator.id}`"
          class="group shrink-0 flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] pl-1 pr-3 py-1 hover:border-white/20 hover:bg-white/[0.07] transition"
        >
          <UserAvatar :src="creator.avatar_url" :name="creator.nickname" size="xs" />
          <span class="text-xs font-medium text-[#D8DEE9] group-hover:text-white">
            {{ creator.nickname }}
          </span>
        </RouterLink>
      </div>

      <!-- 空态：尚未关注创作者或暂无新作 -->
      <EmptyState
        v-if="!loading && items.length === 0"
        title="你的关注流还是空的"
        description="去「发现」画廊邂逅风格契合的壁纸创作者并关注他们，新作发布后将第一时间出现在这里。"
      >
        <template #icon>
          <Compass class="h-6 w-6 text-sky-400" />
        </template>
        <template #action>
          <button
            type="button"
            class="h-10 rounded-full bg-[#F3F5F8] px-6 text-sm font-medium text-[#0B0D10] hover:bg-white transition cursor-pointer"
            @click="router.push('/')"
          >
            前往发现画廊
          </button>
        </template>
      </EmptyState>

      <!-- 关注瀑布流 -->
      <WallpaperGrid
        v-else
        :items="items"
        :loading="loading"
        :loading-more="loadingMore"
        :has-more="hasMore"
        end-text="已看完关注画师的全部动态"
        @load-more="handleLoadMore"
        @update-item="handleUpdateItem"
      />
    </template>
  </section>
</template>

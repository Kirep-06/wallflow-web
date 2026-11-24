<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Compass, Lock, RefreshCw } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommunityFeed from '@/components/wallpaper/CommunityFeed.vue'
import CommunityHotSidebar from '@/components/wallpaper/CommunityHotSidebar.vue'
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
const loadError = ref('')

async function loadFollowingFeed(): Promise<void> {
  // 规范红线：未登录态不发必然 401 的关注流请求
  if (!authStore.isAuthenticated || !authStore.user) {
    items.value = []
    followingUsers.value = []
    nextCursor.value = ''
    hasMore.value = false
    loading.value = false
    loadError.value = ''
    return
  }

  loading.value = true
  loadError.value = ''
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
    const msg = getFriendlyErrorMessage(err)
    loadError.value = msg
    toast.error(msg)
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
      toast.warning('列表已更新，正在为你刷新')
      void loadFollowingFeed()
      return
    }
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

async function handleQuickDemoLogin(): Promise<void> {
  await authStore.toggleDemoAuth()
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
  <section class="gallery-container py-5 sm:py-7">
    <!-- 未登录态：直接展示登录引导空态 -->
    <template v-if="!authStore.isAuthenticated">
      <div class="max-w-2xl mx-auto pt-6 sm:pt-12">
        <EmptyState
          title="登录后查看关注创作者的新作"
          description="关注喜欢的壁纸创作者，这里会按发布时间汇总他们的最新作品。"
        >
          <template #icon>
            <Lock class="h-5 w-5 text-ink-muted" />
          </template>
          <template #action>
            <RouterLink
              :to="{ path: '/login', query: { redirect: '/following' } }"
              class="inline-flex items-center justify-center h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors"
            >
              立即登录
            </RouterLink>
            <button
              v-if="USE_MOCK"
              type="button"
              class="inline-flex items-center justify-center h-9 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-4 text-sm font-medium text-emerald-300 hover:bg-emerald-500/18 transition-colors cursor-pointer"
              @click="handleQuickDemoLogin"
            >
              体验预览登录
            </button>
          </template>
        </EmptyState>
      </div>
    </template>

    <!-- 已登录态：关注动态流 -->
    <template v-else>
      <div class="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-3.5">
        <div class="flex items-baseline gap-2.5">
          <h1 class="text-lg sm:text-xl font-medium tracking-tight text-ink">
            关注动态
          </h1>
          <span v-if="followingUsers.length > 0" class="text-xs text-ink-subtle tabular-nums">
            {{ followingUsers.length }} 位创作者
          </span>
        </div>

        <button
          type="button"
          :disabled="loading"
          class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-ink hover:bg-white/[0.09] hover:border-white/20 transition-colors cursor-pointer disabled:opacity-60"
          @click="loadFollowingFeed"
        >
          <RefreshCw class="h-3.5 w-3.5 text-ink-muted" :class="loading ? 'animate-spin' : ''" />
          <span>刷新</span>
        </button>
      </div>

      <!-- 已关注创作者快捷横向条（去嵌套大卡片） -->
      <div
        v-if="followingUsers.length > 0"
        class="mb-5 flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        <span class="shrink-0 text-xs text-ink-subtle mr-1">正在关注</span>
        <RouterLink
          v-for="creator in followingUsers"
          :key="creator.id"
          :to="`/users/${creator.id}`"
          class="group shrink-0 flex items-center gap-2 rounded-full border border-white/[0.08] bg-surface pl-1 pr-3 py-1 hover:border-white/20 hover:bg-surface-hover transition-colors"
        >
          <UserAvatar :src="creator.avatar_url" :name="creator.nickname" size="xs" />
          <span class="text-xs font-medium text-ink-muted group-hover:text-ink transition-colors">
            {{ creator.nickname }}
          </span>
        </RouterLink>
      </div>

      <!-- 加载失败态 -->
      <EmptyState
        v-if="!loading && loadError && items.length === 0"
        title="关注动态加载失败"
        :description="loadError"
      >
        <template #action>
          <button
            type="button"
            class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
            @click="loadFollowingFeed"
          >
            重新加载
          </button>
        </template>
      </EmptyState>

      <!-- 空态：尚未关注创作者或暂无新作 -->
      <EmptyState
        v-else-if="!loading && items.length === 0"
        title="关注流还是空的"
        description="去「发现」画廊关注喜欢的创作者，他们发布新作后会出现在这里。"
      >
        <template #icon>
          <Compass class="h-5 w-5 text-ink-muted" />
        </template>
        <template #action>
          <button
            type="button"
            class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
            @click="router.push('/')"
          >
            前往发现画廊
          </button>
        </template>
      </EmptyState>

      <!-- 关注动态两栏主体（无左侧分类栏：左/中关注帖子流 + 右全站热榜） -->
      <div
        v-else
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_304px] gap-6 items-start max-w-[1120px] mx-auto"
      >
        <div class="min-w-0">
          <CommunityFeed
            :items="items"
            :loading="loading"
            :loading-more="loadingMore"
            :has-more="hasMore"
            end-text="已看完关注创作者的全部帖子"
            @load-more="handleLoadMore"
            @update-item="handleUpdateItem"
          />
        </div>
        <CommunityHotSidebar class="hidden lg:flex lg:sticky lg:top-[72px]" />
      </div>
    </template>
  </section>
</template>

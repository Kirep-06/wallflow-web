<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

defineOptions({ name: 'FollowingView' })
import { useRouter } from 'vue-router'
import { Compass, Lock, RefreshCw, Users } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import PixivArtworkGrid from '@/components/wallpaper/PixivArtworkGrid.vue'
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
      wallpaperService.listFollowingFeed({ limit: 24 }),
      userService.listUserFollowing(authStore.user.id, { limit: 16 }),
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
      limit: 24,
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
  toast.success('已切换至演示登录态')
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  const target = items.value.find((w) => w.id === id)
  if (target) Object.assign(target, patch)
  feedStore.syncHotItem(id, patch)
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
    <!-- 未登录态 -->
    <template v-if="!authStore.isAuthenticated">
      <div class="max-w-xl mx-auto pt-8">
        <EmptyState
          title="登录后查看已关注画师的新作"
          description="关注你喜欢的画师，他们发布的新插画会按时间顺序第一时间出现在这里。"
        >
          <template #icon>
            <Lock class="h-5 w-5 text-ink-muted" />
          </template>
          <template #action>
            <RouterLink
              :to="{ path: '/login', query: { redirect: '/following' } }"
              class="inline-flex items-center justify-center h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors"
            >
              立即登录
            </RouterLink>
            <button
              v-if="USE_MOCK"
              type="button"
              class="inline-flex items-center justify-center h-10 rounded-full bg-surface px-5 text-sm font-bold text-ink hover:bg-surface-hover transition-colors cursor-pointer"
              @click="handleQuickDemoLogin"
            >
              体验预览登录
            </button>
          </template>
        </EmptyState>
      </div>
    </template>

    <!-- 已登录态 -->
    <template v-else>
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div class="flex items-center gap-2.5">
          <Users class="h-5 w-5 text-accent" />
          <h1 class="text-2xl font-extrabold tracking-tight text-ink">已关注用户的作品</h1>
          <span v-if="followingUsers.length > 0" class="text-xs font-medium text-ink-subtle tabular-nums">
            {{ followingUsers.length }} 位画师
          </span>
        </div>

        <button
          type="button"
          :disabled="loading"
          class="inline-flex items-center gap-1.5 h-9 rounded-full bg-surface hover:bg-surface-hover px-4 text-xs font-bold text-ink transition-colors cursor-pointer disabled:opacity-60"
          @click="loadFollowingFeed"
        >
          <RefreshCw class="h-3.5 w-3.5 text-ink-muted" :class="loading ? 'animate-spin' : ''" />
          <span>刷新</span>
        </button>
      </div>

      <!-- 已关注画师头像横向条（Pixiv 风格） -->
      <div
        v-if="followingUsers.length > 0"
        class="mb-7 flex items-center gap-3 overflow-x-auto no-scrollbar pb-1"
      >
        <RouterLink
          v-for="creator in followingUsers"
          :key="creator.id"
          :to="`/users/${creator.id}`"
          class="group shrink-0 flex items-center gap-2 rounded-full border border-line bg-white pl-1.5 pr-3.5 py-1.5 hover:border-accent/40 hover:bg-[#F5FAFF] transition-colors"
        >
          <UserAvatar :src="creator.avatar_url" :name="creator.nickname" size="sm" />
          <span class="text-xs font-bold text-ink-muted group-hover:text-ink transition-colors">
            {{ creator.nickname }}
          </span>
        </RouterLink>
      </div>

      <EmptyState
        v-if="!loading && loadError && items.length === 0"
        title="关注动态加载失败"
        :description="loadError"
      >
        <template #action>
          <button
            type="button"
            class="h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
            @click="loadFollowingFeed"
          >
            重新加载
          </button>
        </template>
      </EmptyState>

      <EmptyState
        v-else-if="!loading && items.length === 0"
        title="关注流还是空的"
        description="去首页发现喜欢的画师并点击关注，他们发布新作后会在这里出现。"
      >
        <template #icon>
          <Compass class="h-5 w-5 text-ink-muted" />
        </template>
        <template #action>
          <button
            type="button"
            class="h-10 rounded-full bg-accent px-6 text-sm font-bold text-white hover:bg-accent-hover transition-colors cursor-pointer"
            @click="router.push('/')"
          >
            去首页发现画师
          </button>
        </template>
      </EmptyState>

      <PixivArtworkGrid
        v-else
        :items="items"
        :loading="loading"
        :loading-more="loadingMore"
        :has-more="hasMore"
        end-text="已看完已关注画师的全部作品"
        @load-more="handleLoadMore"
        @update-item="handleUpdateItem"
      />
    </template>
  </section>
</template>

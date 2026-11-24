<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { Flame, RefreshCw } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import CommunityFeed from '@/components/wallpaper/CommunityFeed.vue'
import { wallpaperService } from '@/services/wallpaper'
import { useAuthStore } from '@/stores/auth'
import { useFeedStore } from '@/stores/feed'
import { useToastStore } from '@/stores/toast'
import type { WallpaperSummary } from '@/types/api'

const THROTTLE_MS = 60_000

const authStore = useAuthStore()
const feedStore = useFeedStore()
const toast = useToastStore()

const loading = ref(false)
const refreshing = ref(false)
const loadingMore = ref(false)
const updatedBanner = ref(false)
const loadError = ref('')

async function fetchFirstPage(options?: { manual?: boolean; forceBump?: boolean }): Promise<void> {
  const hasCache = feedStore.hotItems.length > 0
  loadError.value = ''
  if (options?.manual) {
    refreshing.value = true
  } else if (!hasCache) {
    loading.value = true
  }

  try {
    const res = await wallpaperService.listHotFeed({
      limit: 16,
      ifNoneMatch: feedStore.hotEtag || undefined,
      forceBump: options?.forceBump,
    })

    if (res.notModified) {
      feedStore.hotLastFetchedAt = Date.now()
      if (options?.manual) {
        toast.info('当前已是最新热门榜')
      }
      return
    }

    const scrolledFar = window.scrollY > 420
    feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    if (options?.manual) {
      toast.success('热帖已刷新')
    } else if (hasCache && scrolledFar) {
      updatedBanner.value = true
    }
  } catch (err) {
    const msg = getFriendlyErrorMessage(err)
    loadError.value = msg
    toast.error(msg)
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function handleLoadMore(): Promise<void> {
  if (loadingMore.value || !feedStore.hotHasMore || !feedStore.hotNextCursor) return
  loadingMore.value = true
  try {
    const res = await wallpaperService.listHotFeed({
      cursor: feedStore.hotNextCursor,
      limit: 16,
    })
    if (!res.notModified) {
      feedStore.appendHotPage(res.page.items, res.page.next_cursor, res.page.has_more)
    }
  } catch (err) {
    if (err instanceof ApiError && err.code === ErrorCode.INVALID_CURSOR) {
      toast.warning('热门榜已更新，正在为你加载最新榜单')
      feedStore.resetHotCache()
      void fetchFirstPage()
      return
    }
    toast.error(getFriendlyErrorMessage(err))
  } finally {
    loadingMore.value = false
  }
}

function handleManualRefresh(): void {
  if (refreshing.value) return
  void fetchFirstPage({ manual: true })
}

function scrollToTop(): void {
  updatedBanner.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function handleUpdateItem(id: string, patch: Partial<WallpaperSummary>): void {
  feedStore.syncHotItem(id, patch)
}

watch(
  () => authStore.sessionVersion,
  () => {
    feedStore.resetHotCache()
    void fetchFirstPage()
  },
)

onMounted(() => {
  const isStale = Date.now() - feedStore.hotLastFetchedAt >= THROTTLE_MS
  if (feedStore.hotItems.length === 0 || isStale) {
    void fetchFirstPage()
  }
})
</script>

<template>
  <section class="gallery-container py-5 sm:py-6 max-w-[840px] mx-auto">
    <!-- 顶部标题栏 -->
    <div class="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-3.5">
      <div class="flex items-center gap-2.5">
        <span
          class="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.05] text-amber-300"
        >
          <Flame class="h-4 w-4" />
        </span>
        <div class="flex items-baseline gap-2.5">
          <h1 class="text-lg sm:text-xl font-semibold tracking-tight text-ink">
            热门榜
          </h1>
          <span class="text-xs text-ink-subtle">
            Top 100 · 按近期互动热度排序
          </span>
        </div>
      </div>

      <button
        type="button"
        :disabled="refreshing"
        class="inline-flex items-center gap-1.5 h-8 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-ink hover:bg-white/[0.09] hover:border-white/20 transition-colors cursor-pointer disabled:opacity-60"
        @click="handleManualRefresh"
      >
        <RefreshCw class="h-3.5 w-3.5 text-ink-muted" :class="refreshing ? 'animate-spin' : ''" />
        <span>{{ refreshing ? '刷新中...' : '刷新' }}</span>
      </button>
    </div>

    <!-- 跨期更新回顶提示 -->
    <div
      v-if="updatedBanner"
      class="mb-5 flex items-center justify-between rounded-lg border border-white/[0.12] bg-surface px-4 py-2.5 text-sm text-ink"
    >
      <span>新一期热门榜已更新</span>
      <button
        type="button"
        class="rounded-md bg-ink px-3 py-1 text-xs font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
        @click="scrollToTop"
      >
        回到顶部查看
      </button>
    </div>

    <!-- 加载失败态 -->
    <EmptyState
      v-if="!loading && loadError && feedStore.hotItems.length === 0"
      title="热门榜加载失败"
      :description="loadError"
    >
      <template #action>
        <button
          type="button"
          class="h-9 rounded-md bg-ink px-5 text-sm font-medium text-canvas hover:bg-white transition-colors cursor-pointer"
          @click="fetchFirstPage()"
        >
          重新加载
        </button>
      </template>
    </EmptyState>

    <!-- 空态 -->
    <EmptyState
      v-else-if="!loading && feedStore.hotItems.length === 0"
      title="热门榜暂无上榜作品"
      description="稍后刷新试试，或前往发现页探索更多最新壁纸。"
    />

    <!-- 热帖流 -->
    <CommunityFeed
      v-else
      :items="feedStore.hotItems"
      :loading="loading"
      :loading-more="loadingMore"
      :has-more="feedStore.hotHasMore"
      show-rank
      end-text="已看完近期全部热门榜作品"
      @load-more="handleLoadMore"
      @update-item="handleUpdateItem"
    />
  </section>
</template>

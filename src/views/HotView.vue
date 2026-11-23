<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { Flame, RefreshCw } from 'lucide-vue-next'
import { ApiError, ErrorCode, getFriendlyErrorMessage } from '@/api/errors'
import EmptyState from '@/components/common/EmptyState.vue'
import WallpaperGrid from '@/components/wallpaper/WallpaperGrid.vue'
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

async function fetchFirstPage(options?: { manual?: boolean; forceBump?: boolean }): Promise<void> {
  const hasCache = feedStore.hotItems.length > 0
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
        toast.info('当前已是最新一期热门榜（304 命中）')
      }
      return
    }

    const scrolledFar = window.scrollY > 420
    feedStore.setHotFirstPage(res.page.items, res.page.next_cursor, res.page.has_more, res.etag)
    if (options?.manual) {
      toast.success('热门榜 Top 100 已刷新')
    } else if (hasCache && scrolledFar) {
      updatedBanner.value = true
    }
  } catch (err) {
    toast.error(getFriendlyErrorMessage(err))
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
      toast.warning('热门榜快照已切换，正在加载新一期榜单')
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
  <section class="gallery-container py-6 sm:py-8">
    <!-- 顶部榜单栏 -->
    <div class="mb-6 sm:mb-7 flex flex-wrap items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-2.5">
          <span
            class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-400"
          >
            <Flame class="h-4.5 w-4.5" />
          </span>
          <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[#F3F5F8]">
            热门榜 Top 100
          </h1>
          <span
            class="hidden sm:inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-[#9AA4B2]"
          >
            每 5 分钟原子刷新
          </span>
        </div>
        <p class="mt-1.5 text-xs sm:text-sm text-[#9AA4B2]">
          综合近期点赞、收藏、下载与评论热度并按时间重力衰减排序，支持 ETag 轻量协商更新
        </p>
      </div>

      <button
        type="button"
        :disabled="refreshing"
        class="inline-flex items-center gap-2 h-9 rounded-full border border-white/[0.1] bg-white/[0.05] px-4 text-sm font-medium text-[#E5E9F0] hover:bg-white/[0.1] hover:border-white/20 transition cursor-pointer disabled:opacity-60"
        @click="handleManualRefresh"
      >
        <RefreshCw class="h-3.5 w-3.5 text-amber-400" :class="refreshing ? 'animate-spin' : ''" />
        <span>{{ refreshing ? '检查更新中...' : '刷新榜单' }}</span>
      </button>
    </div>

    <!-- 跨期更新回顶提示 -->
    <div
      v-if="updatedBanner"
      class="mb-5 flex items-center justify-between rounded-xl border border-sky-400/30 bg-sky-400/10 px-4 py-2.5 text-sm text-sky-200"
    >
      <span>新一期热门榜 Top 100 已更新</span>
      <button
        type="button"
        class="rounded-lg bg-sky-400 px-3 py-1 text-xs font-medium text-[#0B0D10] hover:bg-sky-300 transition cursor-pointer"
        @click="scrollToTop"
      >
        回到顶部查看
      </button>
    </div>

    <!-- 空态 -->
    <EmptyState
      v-if="!loading && feedStore.hotItems.length === 0"
      title="热门榜暂无上榜作品"
      description="稍后刷新试试，或前往发现页探索更多最新壁纸。"
    />

    <!-- Top 100 瀑布流 -->
    <WallpaperGrid
      v-else
      :items="feedStore.hotItems"
      :loading="loading"
      :loading-more="loadingMore"
      :has-more="feedStore.hotHasMore"
      :show-rank="true"
      end-text="已看完本期 Top 100 热门壁纸"
      @load-more="handleLoadMore"
      @update-item="handleUpdateItem"
    />
  </section>
</template>
